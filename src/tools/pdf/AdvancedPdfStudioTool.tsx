import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CopyPlus,
  Download,
  FileImage,
  FilePlus2,
  FileText,
  LoaderCircle,
  MessageSquarePlus,
  RotateCw,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { FileUploader } from '../../components/engine';
import { PdfPageCanvas } from '../../components/pdf/PdfPageCanvas';
import { PdfThumbnailGrid, type PdfThumbnailItem } from '../../components/pdf/PdfThumbnailGrid';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import {
  downloadBlob,
  formatFileSize,
  generateOutputFilename,
  readFileAsArrayBuffer,
} from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import {
  destroyPdfJsDocument,
  loadPdfJsDocument,
  searchPdfDocumentText,
  type PdfTextSearchMatch,
} from '../../services/pdf/pdfJsService';
import {
  computeVisualPixelDiff,
  createSearchablePdfFromOcr,
  exportPdfStudioDocument,
  getPdfVisualDiffScale,
  extractPdfStudioPageRange,
  parsePdfPageSelection,
  extractPdfText,
  inspectPdfStudioFormFields,
  optimizePdfStudioBytes,
  recognizePdfTextDetailed,
  validatePdfStudioFormValues,
  type PdfOcrPageResult,
  type PdfStudioFormField,
  type PdfStudioMetadata,
  type PdfStudioOptimizationPreset,
  type PdfStudioPagePlanItem,
  type PdfStudioStickyNote,
} from '../../services/pdf/pdfStudioService';
import type { ToolDefinition } from '../../types/tool';

type AnnotationMode = 'select' | 'highlight' | 'underline' | 'strike' | 'draw' | 'text' | 'image' | 'note';

const LANGUAGES = [
  { code: 'eng', name: 'English' },
  { code: 'spa', name: 'Spanish' },
  { code: 'fra', name: 'French' },
  { code: 'deu', name: 'German' },
  { code: 'ita', name: 'Italian' },
  { code: 'por', name: 'Portuguese' },
  { code: 'hin', name: 'Hindi' },
  { code: 'jpn', name: 'Japanese' },
];

const ANNOTATION_MODES: Array<{ value: AnnotationMode; label: string }> = [
  { value: 'select', label: 'Select' },
  { value: 'highlight', label: 'Highlight' },
  { value: 'underline', label: 'Underline' },
  { value: 'strike', label: 'Strike-through' },
  { value: 'draw', label: 'Draw' },
  { value: 'text', label: 'Add text' },
  { value: 'note', label: 'Sticky note' },
  { value: 'image', label: 'Add image' },
];

const EMPTY_METADATA: PdfStudioMetadata = {
  title: '',
  author: '',
  subject: '',
  keywords: '',
  creator: '',
  producer: '',
};

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : 'The PDF operation failed.';
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blobPromise = new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('Could not encode the annotation layer.'));
    }, 'image/png');
  });
  return blobPromise.then(async (blob) => new Uint8Array(await blob.arrayBuffer()));
}

function cloneCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const clone = document.createElement('canvas');
  clone.width = source.width;
  clone.height = source.height;
  const context = clone.getContext('2d');
  if (!context) throw new Error('Could not preserve the annotation layer.');
  context.drawImage(source, 0, 0);
  return clone;
}

export default function AdvancedPdfStudioTool({ tool }: { tool: ToolDefinition }) {
  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });
  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile, { includeMetadata: true });

  const [activePage, setActivePage] = useState(1);
  const [pageSelection, setPageSelection] = useState('1');
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [pagePlan, setPagePlan] = useState<PdfStudioPagePlanItem[]>([]);
  const [metadata, setMetadata] = useState<PdfStudioMetadata>(EMPTY_METADATA);
  const [formFields, setFormFields] = useState<PdfStudioFormField[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [flattenForm, setFlattenForm] = useState(false);

  const [annotationMode, setAnnotationMode] = useState<AnnotationMode>('select');
  const [annotationColor, setAnnotationColor] = useState('#facc15');
  const [annotationText, setAnnotationText] = useState('');
  const [noteAuthor, setNoteAuthor] = useState('Reviewer');
  const [stickyNotes, setStickyNotes] = useState<PdfStudioStickyNote[]>([]);
  const [annotationImage, setAnnotationImage] = useState<ImageBitmap | null>(null);
  const [annotationSize, setAnnotationSize] = useState(22);
  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number } | null>(null);

  // Header, Footer & Watermark
  const [hfEnabled, setHfEnabled] = useState(false);
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('Page {page} of {total}');
  const [watermarkEnabled, setWatermarkEnabled] = useState(false);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.22);
  const [watermarkAngle, setWatermarkAngle] = useState(35);

  // Optimization
  const [optimizationPreset, setOptimizationPreset] = useState<PdfStudioOptimizationPreset>('standard');
  const [optimizationReport, setOptimizationReport] = useState<{
    originalBytes: number;
    outputBytes: number;
    deltaPercent: number;
  } | null>(null);

  // Search & OCR
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<PdfTextSearchMatch[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [ocrLanguage, setOcrLanguage] = useState('eng');
  const [ocrScope, setOcrScope] = useState<'all' | 'current'>('all');
  const [ocrProgress, setOcrProgress] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [ocrPages, setOcrPages] = useState<PdfOcrPageResult[]>([]);
  const [ocrConfidence, setOcrConfidence] = useState<number | null>(null);
  const [isOcrRunning, setIsOcrRunning] = useState(false);

  // Compare & visual diff
  const [compareBytes, setCompareBytes] = useState<Uint8Array | null>(null);
  const [compareName, setCompareName] = useState('');
  const [comparePageCount, setComparePageCount] = useState(0);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [visualDiffUrl, setVisualDiffUrl] = useState<string | null>(null);
  const [visualDiffPercent, setVisualDiffPercent] = useState<number | null>(null);
  const [isComparingDiff, setIsComparingDiff] = useState(false);

  // Crop & Export
  const [cropEnabled, setCropEnabled] = useState(false);
  const [cropValues, setCropValues] = useState({ left: '0', top: '0', width: '100', height: '100' });
  const [operationError, setOperationError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const annotationCanvasRef = useRef<HTMLCanvasElement>(null);
  const annotationLayersRef = useRef(new Map<number, HTMLCanvasElement>());
  const annotatedPagesRef = useRef(new Set<number>());
  const renderedAnnotationPageRef = useRef(1);
  const drawingRef = useRef<{ x: number; y: number } | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const compareInputRef = useRef<HTMLInputElement>(null);
  const nextPageIdRef = useRef(1);

  const sourceTotalPages = pdfDocument?.numPages ?? pdfSource.pageCount;
  const effectivePlan = useMemo<PdfStudioPagePlanItem[]>(() => {
    if (pagePlan.length > 0) return pagePlan;
    return Array.from({ length: sourceTotalPages }, (_, index) => ({
      id: `studio-page-${index + 1}`,
      kind: 'source' as const,
      sourcePageNumber: index + 1,
      rotationDelta: 0,
    }));
  }, [pagePlan, sourceTotalPages]);

  const totalPages = effectivePlan.length;
  const safePage = Math.max(1, Math.min(Math.max(1, totalPages), activePage));
  const activePlanItem = effectivePlan[safePage - 1];

  const thumbnailItems = useMemo<PdfThumbnailItem[]>(
    () =>
      effectivePlan
        .filter((item): item is Extract<PdfStudioPagePlanItem, { kind: 'source' }> => item.kind === 'source')
        .map((item) => ({
          id: item.id,
          sourcePageNumber: item.sourcePageNumber,
          rotationDelta: item.rotationDelta,
        })),
    [effectivePlan],
  );

  const formValidation = useMemo(
    () => validatePdfStudioFormValues(formFields, formValues),
    [formFields, formValues],
  );

  useEffect(() => {
    if (!pdfSource.bytes) return;

    let cancelled = false;
    let openedDocument: PDFDocumentProxy | null = null;
    const bytes = pdfSource.bytes;
    const sourceMetadata = pdfSource.metadata;
    const open = async () => {
      try {
        openedDocument = await loadPdfJsDocument(bytes);
        if (sourceMetadata && !cancelled) {
          setMetadata({
            title: sourceMetadata.title ?? '',
            author: sourceMetadata.author ?? '',
            subject: sourceMetadata.subject ?? '',
            keywords: sourceMetadata.keywords ?? '',
            creator: sourceMetadata.creator ?? '',
            producer: sourceMetadata.producer ?? '',
          });
        }
        let fields: PdfStudioFormField[] = [];
        try {
          fields = await inspectPdfStudioFormFields(bytes);
        } catch (error) {
          if (!cancelled) {
            setOperationError(`PDF opened, but form field detection was unavailable: ${messageFromError(error)}`);
          }
        }
        if (cancelled) {
          await destroyPdfJsDocument(openedDocument);
          return;
        }
        setPdfDocument(openedDocument);
        setPagePlan(
          Array.from({ length: openedDocument.numPages }, (_, index) => ({
            id: `studio-page-${index + 1}`,
            kind: 'source' as const,
            sourcePageNumber: index + 1,
            rotationDelta: 0,
          })),
        );
        setFormFields(fields);
        setFormValues(Object.fromEntries(fields.map((field) => [field.name, field.value])));
      } catch (error) {
        if (!cancelled) setOperationError(messageFromError(error));
      }
    };

    void open();
    return () => {
      cancelled = true;
      if (openedDocument) void destroyPdfJsDocument(openedDocument);
    };
  }, [pdfSource.bytes, pdfSource.metadata]);

  useEffect(
    () => () => {
      ocrAbortRef.current?.abort();
      searchAbortRef.current?.abort();
    },
    [],
  );

  useEffect(() => () => annotationImage?.close(), [annotationImage]);

  useEffect(() => {
    const canvas = annotationCanvasRef.current;
    if (!canvas || !pageDimensions) return;
    if (
      renderedAnnotationPageRef.current === safePage &&
      annotatedPagesRef.current.has(safePage)
    ) {
      annotationLayersRef.current.set(safePage, cloneCanvas(canvas));
    }
    canvas.width = pageDimensions.width;
    canvas.height = pageDimensions.height;
    const context = canvas.getContext('2d');
    const savedLayer = annotationLayersRef.current.get(safePage);
    if (context && savedLayer) {
      context.drawImage(savedLayer, 0, 0, canvas.width, canvas.height);
    }
    renderedAnnotationPageRef.current = safePage;
  }, [pageDimensions, safePage]);

  const clearAnnotations = useCallback(() => {
    const canvas = annotationCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    annotationLayersRef.current.delete(safePage);
    annotatedPagesRef.current.delete(safePage);
    setStickyNotes((prev) => prev.filter((note) => note.pageNumber !== safePage));
  }, [safePage]);

  const saveAnnotationLayer = useCallback(
    (pageNumber = safePage) => {
      const canvas = annotationCanvasRef.current;
      if (!canvas || !annotatedPagesRef.current.has(pageNumber)) return;
      annotationLayersRef.current.set(pageNumber, cloneCanvas(canvas));
    },
    [safePage],
  );

  const goToPage = useCallback(
    (pageNumber: number) => {
      saveAnnotationLayer();
      setVisualDiffUrl(null);
      setVisualDiffPercent(null);
      setActivePage(Math.max(1, Math.min(Math.max(1, totalPages), pageNumber)));
    },
    [saveAnnotationLayer, totalPages],
  );

  // Page organizer operations
  const insertBlankPageAfterCurrent = () => {
    nextPageIdRef.current += 1;
    const blank: PdfStudioPagePlanItem = {
      id: `blank-${nextPageIdRef.current}`,
      kind: 'blank',
      width: 595,
      height: 842,
    };
    const next = [...effectivePlan];
    next.splice(safePage, 0, blank);
    setPagePlan(next);
    setActivePage(safePage + 1);
    setStatusMessage(`Inserted a blank A4 page after page ${safePage}.`);
  };

  const duplicateCurrentPage = () => {
    if (!activePlanItem) return;
    nextPageIdRef.current += 1;
    const duplicate: PdfStudioPagePlanItem = {
      ...activePlanItem,
      id: `dup-${nextPageIdRef.current}`,
    };
    const next = [...effectivePlan];
    next.splice(safePage, 0, duplicate);
    setPagePlan(next);
    setActivePage(safePage + 1);
    setStatusMessage(`Duplicated page ${safePage}.`);
  };

  const rotateCurrentPage = (delta: number) => {
    const next = effectivePlan.map((item, idx) => {
      if (idx !== safePage - 1 || item.kind !== 'source') return item;
      return { ...item, rotationDelta: ((item.rotationDelta ?? 0) + delta + 360) % 360 };
    });
    setPagePlan(next);
    setStatusMessage(`Rotated page ${safePage} by ${delta}°.`);
  };

  const moveCurrentPage = (direction: -1 | 1) => {
    const targetIdx = safePage - 1 + direction;
    if (targetIdx < 0 || targetIdx >= effectivePlan.length) return;
    const next = [...effectivePlan];
    const [moved] = next.splice(safePage - 1, 1);
    next.splice(targetIdx, 0, moved);
    setPagePlan(next);
    setActivePage(targetIdx + 1);
  };

  const deleteCurrentPage = () => {
    if (effectivePlan.length <= 1) {
      setOperationError('A PDF must retain at least one page.');
      return;
    }
    const next = effectivePlan.filter((_, idx) => idx !== safePage - 1);
    setPagePlan(next);
    setActivePage(Math.min(safePage, next.length));
    setStatusMessage(`Removed page ${safePage} from export plan.`);
  };

  const handleExtractSelectedPages = async () => {
    if (!pdfSource.bytes || !activeFile) return;
    setOperationError(null);
    try {
      const selectedPages = parsePdfPageSelection(pageSelection, pdfSource.pageCount || sourceTotalPages);
      const extracted = await extractPdfStudioPageRange(pdfSource.bytes, selectedPages);
      downloadBlob(new Blob([extracted.slice().buffer], { type: 'application/pdf' }), generateOutputFilename(activeFile.name, 'selected-pages-' + selectedPages.length, '.pdf'));
      setStatusMessage('Extracted ' + selectedPages.length + ' selected page(s) in the requested order.');
    } catch (error) { setOperationError(messageFromError(error)); }
  };

  const handleExtractCurrentPage = async () => {
    if (!pdfSource.bytes || !activeFile || !activePlanItem || activePlanItem.kind !== 'source') return;
    setOperationError(null);
    try {
      const extracted = await extractPdfStudioPageRange(pdfSource.bytes, [
        activePlanItem.sourcePageNumber,
      ]);
      downloadBlob(
        new Blob([extracted.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, `page-${activePlanItem.sourcePageNumber}`, '.pdf'),
      );
      setStatusMessage(`Extracted page ${activePlanItem.sourcePageNumber} as a standalone PDF.`);
    } catch (error) {
      setOperationError(messageFromError(error));
    }
  };

  const getCanvasPoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((event.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
      xPercent: ((event.clientX - rect.left) / Math.max(1, rect.width)) * 100,
      yPercent: ((event.clientY - rect.top) / Math.max(1, rect.height)) * 100,
    };
  };

  const handleAnnotationPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (annotationMode === 'select') return;
    const canvas = event.currentTarget;
    const context = canvas.getContext('2d');
    if (!context) return;
    const point = getCanvasPoint(event);
    canvas.setPointerCapture(event.pointerId);
    drawingRef.current = point;

    if (annotationMode === 'note') {
      const comment = annotationText.trim() || 'Review comment';
      setStickyNotes((prev) => [
        ...prev,
        {
          id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          pageNumber: safePage,
          xPercent: Math.max(2, Math.min(72, point.xPercent)),
          yPercent: Math.max(2, Math.min(82, point.yPercent)),
          author: noteAuthor.trim() || 'Reviewer',
          comment,
          colorHex: annotationColor,
        },
      ]);
      drawingRef.current = null;
      return;
    }

    if (annotationMode === 'draw') {
      context.strokeStyle = annotationColor;
      context.lineWidth = Math.max(1, (annotationSize * (canvas.width / Math.max(1, canvas.clientWidth))) / 5);
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.beginPath();
      context.moveTo(point.x, point.y);
    } else if (annotationMode === 'text' && annotationText.trim()) {
      context.fillStyle = annotationColor;
      context.font = `${Math.max(12, annotationSize * (canvas.width / Math.max(1, canvas.clientWidth)))}px sans-serif`;
      context.fillText(annotationText.trim(), point.x, point.y);
      drawingRef.current = null;
      annotatedPagesRef.current.add(safePage);
    } else if (annotationMode === 'image' && annotationImage) {
      const maxWidth = canvas.width * 0.35;
      const scale = Math.min(1, maxWidth / annotationImage.width);
      context.drawImage(
        annotationImage,
        point.x,
        point.y,
        annotationImage.width * scale,
        annotationImage.height * scale,
      );
      drawingRef.current = null;
      annotatedPagesRef.current.add(safePage);
    }
  };

  const handleAnnotationPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = drawingRef.current;
    const canvas = event.currentTarget;
    const context = canvas.getContext('2d');
    if (!start || !context || annotationMode !== 'draw') return;
    const point = getCanvasPoint(event);
    context.lineTo(point.x, point.y);
    context.stroke();
    annotatedPagesRef.current.add(safePage);
  };

  const handleAnnotationPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const start = drawingRef.current;
    const canvas = event.currentTarget;
    const context = canvas.getContext('2d');
    if (!start || !context) return;
    const point = getCanvasPoint(event);
    if (annotationMode === 'highlight') {
      context.globalAlpha = 0.35;
      context.fillStyle = annotationColor;
      context.fillRect(start.x, start.y, point.x - start.x, Math.max(14, point.y - start.y));
      context.globalAlpha = 1;
    } else if (annotationMode === 'underline' || annotationMode === 'strike') {
      context.strokeStyle = annotationColor;
      context.lineWidth = Math.max(2, (annotationSize * (canvas.width / Math.max(1, canvas.clientWidth))) / 8);
      context.beginPath();
      context.moveTo(start.x, start.y);
      context.lineTo(point.x, start.y);
      context.stroke();
    }
    annotatedPagesRef.current.add(safePage);
    drawingRef.current = null;
  };

  const handleImageSelection = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      setOperationError('Choose an image file smaller than 10 MB.');
      return;
    }
    try {
      const next = await createImageBitmap(file);
      annotationImage?.close();
      setAnnotationImage(next);
      setAnnotationMode('image');
      setOperationError(null);
    } catch (error) {
      setOperationError(`Could not load this image: ${messageFromError(error)}`);
    }
  };

  const handleSearch = async () => {
    if (!pdfDocument || !searchQuery.trim()) {
      setSearchMatches([]);
      setSearchError(null);
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setIsSearching(true);
    setSearchError(null);
    try {
      const results = await searchPdfDocumentText(pdfDocument, searchQuery, controller.signal);
      if (!controller.signal.aborted) {
        setSearchMatches(results);
        if (results[0]) goToPage(results[0].pageNumber);
      }
    } catch (error) {
      if (!controller.signal.aborted) setSearchError(messageFromError(error));
    } finally {
      if (!controller.signal.aborted) setIsSearching(false);
    }
  };

  const handleExtractText = async () => {
    if (!pdfSource.bytes) return;
    setOperationError(null);
    setIsSearching(true);
    try {
      const text = await extractPdfText(pdfSource.bytes);
      if (!text.trim()) {
        setOcrText('');
        setOperationError('No selectable text was found. Use OCR for scanned pages.');
      } else {
        setOcrText(text);
        setOcrConfidence(null);
      }
    } catch (error) {
      setOperationError(messageFromError(error));
    } finally {
      setIsSearching(false);
    }
  };

  const handleOcr = async () => {
    if (!pdfSource.bytes) return;
    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setIsOcrRunning(true);
    setOcrProgress('Starting local OCR worker…');
    setOcrText('');
    setOcrPages([]);
    setOcrConfidence(null);
    setOperationError(null);
    try {
      const targetPages =
        ocrScope === 'current' && activePlanItem?.kind === 'source'
          ? [activePlanItem.sourcePageNumber]
          : undefined;
      const detailed = await recognizePdfTextDetailed(pdfSource.bytes, ocrLanguage, {
        pageNumbers: targetPages,
        signal: controller.signal,
        onProgress: (_page, _total, message) => setOcrProgress(message),
      });
      if (!controller.signal.aborted) {
        setOcrText(detailed.combinedText);
        setOcrPages(detailed.pages);
        setOcrConfidence(detailed.averageConfidence);
      }
    } catch (error) {
      if (!controller.signal.aborted) setOperationError(messageFromError(error));
    } finally {
      if (ocrAbortRef.current === controller) ocrAbortRef.current = null;
      setIsOcrRunning(false);
      setOcrProgress('');
    }
  };

  const handleExportSearchablePdf = async () => {
    if (!pdfSource.bytes || !activeFile || !ocrText.trim()) return;
    setIsExporting(true);
    setOperationError(null);
    try {
      const pagesPayload =
        ocrPages.length > 0
          ? ocrPages.map((entry, idx) => ({
              pageNumber: entry.pageNumber,
              text: ocrPages.length === 1 ? ocrText : ocrText.split('\n\n')[idx] ?? entry.text,
            }))
          : [{ pageNumber: safePage, text: ocrText }];
      const searchable = await createSearchablePdfFromOcr(pdfSource.bytes, pagesPayload);
      downloadBlob(
        new Blob([searchable.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, 'searchable-ocr', '.pdf'),
      );
      setStatusMessage('Exported searchable PDF with embedded invisible OCR text layer.');
    } catch (error) {
      setOperationError(messageFromError(error));
    } finally {
      setIsExporting(false);
    }
  };

  const handleCompareSelection = async (file?: File) => {
    if (!file) return;
    setCompareError(null);
    setVisualDiffUrl(null);
    setVisualDiffPercent(null);
    const validation = await validateFiles([file], [], SINGLE_PDF_VALIDATION);
    if (!validation.accepted.length) {
      setCompareError(validation.errors[0]?.message ?? 'Choose a valid PDF smaller than 50 MB.');
      return;
    }
    try {
      const bytes = new Uint8Array(await readFileAsArrayBuffer(file));
      const document = await loadPdfJsDocument(bytes);
      setComparePageCount(document.numPages);
      setCompareBytes(bytes);
      setCompareName(file.name);
      setCompareError(null);
      await destroyPdfJsDocument(document);
    } catch (error) {
      setCompareError(messageFromError(error));
    }
  };

  const handleComputeVisualDiff = async () => {
    if (!pdfDocument || !compareBytes || !activePlanItem || activePlanItem.kind !== 'source') return;
    setIsComparingDiff(true);
    setCompareError(null);
    let compareDoc: PDFDocumentProxy | null = null;
    const cleanupPages: Array<() => void> = [];
    const canvases: HTMLCanvasElement[] = [];
    try {
      compareDoc = await loadPdfJsDocument(compareBytes);
      const leftPage = await pdfDocument.getPage(activePlanItem.sourcePageNumber);
      cleanupPages.push(() => leftPage.cleanup());
      const rightPage = await compareDoc.getPage(Math.min(activePlanItem.sourcePageNumber, compareDoc.numPages));
      cleanupPages.push(() => rightPage.cleanup());
      const leftBase = leftPage.getViewport({ scale: 1 });
      const rightBase = rightPage.getViewport({ scale: 1 });
      const scale = getPdfVisualDiffScale(
        Math.max(leftBase.width, rightBase.width),
        Math.max(leftBase.height, rightBase.height),
      );
      const vpA = leftPage.getViewport({ scale });
      const vpB = rightPage.getViewport({ scale });
      const w = Math.max(Math.ceil(vpA.width), Math.ceil(vpB.width));
      const h = Math.max(Math.ceil(vpA.height), Math.ceil(vpB.height));

      const canvasA = document.createElement('canvas');
      const canvasB = document.createElement('canvas');
      const canvasOut = document.createElement('canvas');
      canvases.push(canvasA, canvasB, canvasOut);
      canvasA.width = canvasB.width = canvasOut.width = w;
      canvasA.height = canvasB.height = canvasOut.height = h;
      const ctxA = canvasA.getContext('2d');
      const ctxB = canvasB.getContext('2d');
      const ctxOut = canvasOut.getContext('2d');
      if (!ctxA || !ctxB || !ctxOut) throw new Error('Canvas context unavailable for visual diff.');

      ctxA.fillStyle = '#ffffff';
      ctxA.fillRect(0, 0, w, h);
      ctxB.fillStyle = '#ffffff';
      ctxB.fillRect(0, 0, w, h);
      await leftPage.render({ canvasContext: ctxA, viewport: vpA, canvas: canvasA }).promise;
      await rightPage.render({ canvasContext: ctxB, viewport: vpB, canvas: canvasB }).promise;

      const dataA = ctxA.getImageData(0, 0, w, h).data;
      const dataB = ctxB.getImageData(0, 0, w, h).data;
      const diff = computeVisualPixelDiff(dataA, dataB, w, h);
      ctxOut.putImageData(new ImageData(new Uint8ClampedArray(diff.diffImageData), w, h), 0, 0);
      setVisualDiffUrl(canvasOut.toDataURL('image/png'));
      setVisualDiffPercent(diff.diffPercent);
    } catch (error) {
      setCompareError(messageFromError(error));
    } finally {
      cleanupPages.forEach((cleanup) => cleanup());
      canvases.forEach((canvas) => {
        canvas.width = 0;
        canvas.height = 0;
      });
      if (compareDoc) await destroyPdfJsDocument(compareDoc);
      setIsComparingDiff(false);
    }
  };

  const handleAnalyzeOptimization = async () => {
    if (!pdfSource.bytes) return;
    setOperationError(null);
    try {
      const report = await optimizePdfStudioBytes(pdfSource.bytes, optimizationPreset);
      setOptimizationReport({
        originalBytes: report.originalBytes,
        outputBytes: report.outputBytes,
        deltaPercent: report.deltaPercent,
      });
    } catch (error) {
      setOperationError(messageFromError(error));
    }
  };

  const handleExport = async () => {
    if (!pdfSource.bytes || !activeFile) return;
    setIsExporting(true);
    setOperationError(null);
    setStatusMessage(null);
    try {
      saveAnnotationLayer();
      const annotationLayers = [];
      for (const pageNumber of annotatedPagesRef.current) {
        const canvas = annotationLayersRef.current.get(pageNumber);
        if (canvas) {
          annotationLayers.push({ pageNumber, png: await canvasToPngBytes(canvas) });
        }
      }
      const crop = cropEnabled
        ? {
            pageNumber: safePage,
            leftPercent: Number(cropValues.left),
            topPercent: Number(cropValues.top),
            widthPercent: Number(cropValues.width),
            heightPercent: Number(cropValues.height),
          }
        : undefined;
      if (crop && Object.values(cropValues).some((value) => !Number.isFinite(Number(value)))) {
        throw new Error('Crop values must be valid percentages.');
      }
      const output = await exportPdfStudioDocument(pdfSource.bytes, {
        metadata,
        formValues,
        flattenForm,
        annotationLayers,
        stickyNotes,
        pagePlan: effectivePlan,
        headerFooter: hfEnabled
          ? { enabled: true, headerText, footerText }
          : undefined,
        watermark: watermarkEnabled
          ? {
              enabled: true,
              text: watermarkText,
              opacity: watermarkOpacity,
              rotationDeg: watermarkAngle,
            }
          : undefined,
        optimization: optimizationPreset,
        crop,
      });
      downloadBlob(
        new Blob([output.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, 'studio-edited', '.pdf'),
      );
      setStatusMessage(
        `Exported studio PDF (${formatFileSize(output.byteLength)}, ${effectivePlan.length} page${effectivePlan.length === 1 ? '' : 's'}).`,
      );
    } catch (error) {
      setOperationError(messageFromError(error));
    } finally {
      setIsExporting(false);
    }
  };

  const handleReset = () => {
    ocrAbortRef.current?.abort();
    searchAbortRef.current?.abort();
    setPdfDocument(null);
    setPagePlan([]);
    setCompareBytes(null);
    setCompareName('');
    setComparePageCount(0);
    setCompareError(null);
    setVisualDiffUrl(null);
    setVisualDiffPercent(null);
    setSearchQuery('');
    setSearchMatches([]);
    setOcrText('');
    setOcrPages([]);
    setOcrConfidence(null);
    setFormFields([]);
    setFormValues({});
    setFlattenForm(false);
    setStickyNotes([]);
    setOptimizationReport(null);
    setStatusMessage(null);
    setActivePage(1);
    clearAnnotations();
    annotationLayersRef.current.clear();
    annotatedPagesRef.current.clear();
    renderedAnnotationPageRef.current = 1;
    setMetadata(EMPTY_METADATA);
    lifecycle.resetWorkspace();
  };

  const handleSourceChange = (files: FileList | File[]) => {
    setOperationError(null);
    setStatusMessage(null);
    setPdfDocument(null);
    setPagePlan([]);
    setActivePage(1);
    setSearchMatches([]);
    setOcrText('');
    setOcrPages([]);
    setOcrConfidence(null);
    setFormFields([]);
    setFormValues({});
    setStickyNotes([]);
    setOptimizationReport(null);
    setMetadata(EMPTY_METADATA);
    clearAnnotations();
    annotationLayersRef.current.clear();
    annotatedPagesRef.current.clear();
    renderedAnnotationPageRef.current = 1;
    void lifecycle.addFiles(files);
  };

  const renderFormField = (field: PdfStudioFormField) => {
    const value = formValues[field.name] ?? '';
    if (field.type === 'unsupported') {
      return <p className="text-xs text-slate-500">Unsupported field type</p>;
    }
    if (field.type === 'checkbox') {
      return (
        <input
          type="checkbox"
          checked={value === 'true'}
          onChange={(event) =>
            setFormValues((previous) => ({
              ...previous,
              [field.name]: event.target.checked ? 'true' : 'false',
            }))
          }
          aria-label={field.name}
          className="h-4 w-4 accent-indigo-600"
        />
      );
    }
    if (field.type === 'dropdown' || field.type === 'radio' || field.type === 'option-list') {
      return (
        <select
          value={value}
          onChange={(event) => setFormValues((previous) => ({ ...previous, [field.name]: event.target.value }))}
          aria-label={field.name}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="">Select…</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      );
    }
    return (
      <input
        value={value}
        onChange={(event) => setFormValues((previous) => ({ ...previous, [field.name]: event.target.value }))}
        aria-label={field.name}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
      />
    );
  };

  const currentPageNotes = stickyNotes.filter((note) => note.pageNumber === safePage);

  return (
    <div className="toolora-pdf-studio space-y-5">
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/70 dark:bg-indigo-950/30">
        <div className="flex items-start gap-3">
          <FileText className="mt-0.5 h-5 w-5 shrink-0 text-indigo-700 dark:text-indigo-300" aria-hidden="true" />
          <div>
            <h2 className="font-semibold text-slate-950 dark:text-white">{tool.name}</h2>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
              Files remain on this device. Organize pages, apply headers/footers/watermarks, annotate with sticky notes, visually diff PDFs, validate/flatten AcroForms, and run local OCR with searchable PDF export.
            </p>
          </div>
        </div>
      </div>

      <FileUploader
        files={lifecycle.files}
        onFilesSelected={handleSourceChange}
        onRemoveFile={handleReset}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Open a PDF in Advanced PDF Studio"
      />

      {pdfSource.error && (
        <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          {pdfSource.error}
        </div>
      )}
      {operationError && (
        <div role="alert" className="flex items-start gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{operationError}</span>
        </div>
      )}
      {statusMessage && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          {statusMessage}
        </div>
      )}

      {activeFile && pdfSource.bytes && (
        <div className="space-y-3">
          {activeFile.size > 25 * 1024 * 1024 && (
            <p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Large file: rendering, OCR and editing may use substantial memory. The upload limit is 50 MB.
            </p>
          )}

          {/* Primary Studio Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <span className="max-w-full truncate text-sm font-semibold text-slate-800 tabular-nums dark:text-slate-200">
              {activeFile.name} · {totalPages} pages
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => compareInputRef.current?.click()}
                className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold whitespace-nowrap shrink-0 dark:border-slate-700"
              >
                Compare PDF
              </button>
              <input
                ref={compareInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                aria-label="Choose comparison PDF"
                onChange={(event) => {
                  void handleCompareSelection(event.target.files?.[0]);
                  event.target.value = '';
                }}
              />
              {compareBytes && (
                <>
                  <button
                    type="button"
                    disabled={isComparingDiff}
                    onClick={() => void handleComputeVisualDiff()}
                    className="min-h-9 rounded-lg border border-indigo-300 bg-indigo-50 px-3 text-xs font-semibold text-indigo-800 whitespace-nowrap shrink-0 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                  >
                    {isComparingDiff ? 'Comparing…' : 'Highlight Visual Diff'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareBytes(null);
                      setCompareName('');
                      setComparePageCount(0);
                      setVisualDiffUrl(null);
                      setVisualDiffPercent(null);
                    }}
                    className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs whitespace-nowrap shrink-0 dark:border-slate-700"
                  >
                    Remove {compareName} <X className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => downloadBlob(activeFile.file, activeFile.name)}
                className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold whitespace-nowrap shrink-0 dark:border-slate-700"
              >
                Download original
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExport()}
                className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-indigo-700 px-3 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isExporting && <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Export edited PDF
              </button>
            </div>
          </div>

          {compareError && (
            <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
              {compareError}
            </p>
          )}

          {/* Markup & Annotation Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <span className="mr-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Markup:</span>
            {ANNOTATION_MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                aria-pressed={annotationMode === mode.value}
                onClick={() => setAnnotationMode(mode.value)}
                className={`min-h-8 rounded-md px-2.5 text-xs font-medium whitespace-nowrap ${
                  annotationMode === mode.value
                    ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
                    : 'border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {mode.label}
              </button>
            ))}
            <label className="flex items-center gap-1 text-xs">
              <span className="sr-only">Annotation color</span>
              <input
                type="color"
                value={annotationColor}
                onChange={(event) => setAnnotationColor(event.target.value)}
                aria-label="Annotation color"
                className="h-8 w-9 cursor-pointer rounded border-0 bg-transparent"
              />
            </label>
            <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
              Size
              <input
                type="number"
                min="8"
                max="72"
                value={annotationSize}
                onChange={(event) => setAnnotationSize(Math.max(8, Math.min(72, Number(event.target.value) || 8)))}
                className="w-14 rounded border border-slate-300 px-1.5 py-1 dark:border-slate-700 dark:bg-slate-950"
              />
            </label>
            {(annotationMode === 'text' || annotationMode === 'note') && (
              <input
                value={annotationText}
                onChange={(event) => setAnnotationText(event.target.value)}
                aria-label="Annotation text"
                placeholder={annotationMode === 'note' ? 'Sticky note comment' : 'Text to place'}
                className="min-h-8 min-w-36 rounded border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            )}
            {annotationMode === 'note' && (
              <input
                value={noteAuthor}
                onChange={(event) => setNoteAuthor(event.target.value)}
                aria-label="Sticky note author"
                placeholder="Author"
                className="min-h-8 w-24 rounded border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            )}
            {annotationMode === 'image' && (
              <label className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded border border-slate-300 px-2 text-xs dark:border-slate-700">
                <FileImage className="h-3.5 w-3.5" aria-hidden="true" /> Choose image
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  aria-label="Choose annotation image"
                  onChange={(event) => {
                    void handleImageSelection(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
            )}
            <button
              type="button"
              onClick={clearAnnotations}
              className="ml-auto min-h-8 rounded border border-slate-300 px-2.5 text-xs dark:border-slate-700"
            >
              Clear marks
            </button>
          </div>

          <div
            className={`grid min-w-0 gap-3 ${
              compareBytes
                ? 'xl:grid-cols-[200px_minmax(0,1fr)_minmax(0,1fr)_320px]'
                : 'lg:grid-cols-[200px_minmax(0,1fr)_340px]'
            }`}
          >
            {/* Pages Sidebar + Page Organizer */}
            <aside
              aria-label="PDF pages"
              className="max-h-[780px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950/50"
            >
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">Pages</h3>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">{totalPages}</span>
              </div>

              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={insertBlankPageAfterCurrent}
                  title="Insert blank page"
                  aria-label="Insert blank page"
                  className="inline-flex min-h-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={duplicateCurrentPage}
                  title="Duplicate current page"
                  aria-label="Duplicate current page"
                  className="inline-flex min-h-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => rotateCurrentPage(90)}
                  title="Rotate current page 90°"
                  aria-label="Rotate current page"
                  className="inline-flex min-h-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => moveCurrentPage(-1)}
                  title="Move page up"
                  aria-label="Move page up"
                  className="inline-flex min-h-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => moveCurrentPage(1)}
                  title="Move page down"
                  aria-label="Move page down"
                  className="inline-flex min-h-8 items-center justify-center rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={totalPages <= 1}
                  onClick={deleteCurrentPage}
                  title="Delete current page"
                  aria-label="Delete current page"
                  className="inline-flex min-h-8 items-center justify-center rounded border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-40 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                <label htmlFor="pdf-page-selection" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">Extract selected pages</label>
                <input id="pdf-page-selection" value={pageSelection} onChange={(event) => setPageSelection(event.target.value)} placeholder="Example: 1-3, 5, 8" aria-label="Pages to extract" className="min-h-9 w-full rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                <button type="button" onClick={() => void handleExtractSelectedPages()} className="min-h-9 w-full rounded-md bg-indigo-700 px-2 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600">Extract pages</button>
                <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">Enter page numbers or ranges, separated by commas. Up to 500 pages per export.</p>
              </div>

              {thumbnailItems.length > 0 && (
                <PdfThumbnailGrid
                  pdfBytes={pdfSource.bytes}
                  items={thumbnailItems}
                  activePageNumber={
                    activePlanItem?.kind === 'source' ? activePlanItem.sourcePageNumber : safePage
                  }
                  maxThumbnailsToRender={Math.min(200, Math.max(60, totalPages))}
                  onPageClick={(sourceNum) => {
                    const idx = effectivePlan.findIndex(
                      (item) => item.kind === 'source' && item.sourcePageNumber === sourceNum,
                    );
                    goToPage(idx >= 0 ? idx + 1 : sourceNum);
                  }}
                />
              )}

              {effectivePlan.some((item) => item.kind === 'blank') && (
                <div className="space-y-1 border-t border-slate-200 pt-2 dark:border-slate-800">
                  <p className="px-1 text-[10px] font-semibold uppercase text-slate-500">
                    Inserted Blank Pages
                  </p>
                  {effectivePlan.map((item, idx) =>
                    item.kind === 'blank' ? (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => goToPage(idx + 1)}
                        className={`block w-full rounded px-2 py-1 text-left text-xs ${
                          safePage === idx + 1
                            ? 'bg-indigo-100 font-semibold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'
                            : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-400'
                        }`}
                      >
                        Page {idx + 1} (Blank A4)
                      </button>
                    ) : null,
                  )}
                </div>
              )}
            </aside>

            {/* Main PDF Canvas */}
            <main aria-label="PDF preview" className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => goToPage(safePage - 1)}
                    className="min-h-9 rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-40 dark:border-slate-700"
                  >
                    Previous
                  </button>
                  <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300">
                    Page {safePage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => goToPage(safePage + 1)}
                    className="min-h-9 rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-40 dark:border-slate-700"
                  >
                    Next
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activePlanItem?.kind === 'source' && (
                    <button
                      type="button"
                      onClick={() => void handleExtractCurrentPage()}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700"
                    >
                      <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                      Extract page
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleExtractText()}
                    disabled={isSearching}
                    className="min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50 dark:border-slate-700"
                  >
                    Extract selectable text
                  </button>
                </div>
              </div>

              {visualDiffUrl && visualDiffPercent !== null && (
                <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3 dark:border-rose-900/50 dark:bg-rose-950/20">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-rose-900 dark:text-rose-200">
                      Visual Pixel Diff Overlay — {visualDiffPercent.toFixed(2)}% pixels differ
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setVisualDiffUrl(null);
                        setVisualDiffPercent(null);
                      }}
                      className="rounded border border-rose-300 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:text-rose-200"
                    >
                      Close diff
                    </button>
                  </div>
                  <img
                    src={visualDiffUrl}
                    alt="Pixel-level visual difference highlight between original and comparison PDF page"
                    className="mx-auto max-h-[540px] rounded border border-slate-200 dark:border-slate-700"
                  />
                </div>
              )}

              <div className={compareBytes ? 'grid min-w-0 gap-3 2xl:grid-cols-2' : ''}>
                {activePlanItem?.kind === 'blank' ? (
                  <div className="flex min-h-[540px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                    <FilePlus2 className="mb-2 h-8 w-8 text-indigo-600" aria-hidden="true" />
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      Inserted Blank Page (A4 · 595 × 842 pt)
                    </p>
                    <p className="mt-1 text-xs">Will be included at position {safePage} when exported.</p>
                  </div>
                ) : (
                  <PdfPageCanvas
                    pdfDoc={pdfDocument}
                    pageNumber={activePlanItem?.kind === 'source' ? activePlanItem.sourcePageNumber : safePage}
                    rotationOffset={activePlanItem?.kind === 'source' ? activePlanItem.rotationDelta : 0}
                    fitMode="width"
                    maxWidthPx={compareBytes ? 680 : 900}
                    maxHeightPx={760}
                    onPageDimensions={setPageDimensions}
                    overlay={
                      <>
                        <canvas
                          ref={annotationCanvasRef}
                          aria-label="PDF annotation canvas"
                          className={`absolute inset-0 h-full w-full ${
                            annotationMode === 'select' ? 'pointer-events-none' : 'touch-none cursor-crosshair'
                          }`}
                          onPointerDown={handleAnnotationPointerDown}
                          onPointerMove={handleAnnotationPointerMove}
                          onPointerUp={handleAnnotationPointerUp}
                          onPointerCancel={handleAnnotationPointerUp}
                        />
                        {currentPageNotes.map((note) => (
                          <div
                            key={note.id}
                            style={{
                              left: `${note.xPercent}%`,
                              top: `${note.yPercent}%`,
                              borderColor: note.colorHex,
                            }}
                            className="absolute z-10 max-w-[180px] rounded-lg border-2 bg-amber-50/95 p-2 text-[11px] text-slate-900 shadow-md"
                          >
                            <div className="flex items-center justify-between gap-2 font-bold">
                              <span className="inline-flex items-center gap-1 truncate">
                                <MessageSquarePlus className="h-3 w-3 shrink-0" aria-hidden="true" />
                                {note.author}
                              </span>
                              <button
                                type="button"
                                aria-label={`Delete sticky note ${note.comment}`}
                                onClick={() =>
                                  setStickyNotes((prev) => prev.filter((item) => item.id !== note.id))
                                }
                                className="text-slate-500 hover:text-rose-600"
                              >
                                <X className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                            <p className="mt-1 break-words leading-snug">{note.comment}</p>
                          </div>
                        ))}
                      </>
                    }
                  />
                )}

                {compareBytes && (
                  <section aria-label={`Comparison preview ${compareName}`} className="min-w-0">
                    <h3 className="mb-1 truncate text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {compareName} · page {Math.min(safePage, comparePageCount)}
                    </h3>
                    <PdfPageCanvas
                      pdfBytes={compareBytes}
                      pageNumber={Math.min(safePage, comparePageCount)}
                      fitMode="width"
                      maxWidthPx={680}
                      maxHeightPx={760}
                    />
                  </section>
                )}
              </div>
            </main>

            {/* Right Inspector Sidebar */}
            <aside
              aria-label="PDF properties and tools"
              className="max-h-[860px] space-y-4 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              {/* Search */}
              <section className="space-y-2">
                <h3 className="text-sm font-bold">Search text</h3>
                <div className="flex gap-1.5">
                  <input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void handleSearch();
                    }}
                    aria-label="Search PDF text"
                    placeholder="Search document"
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSearch()}
                    aria-label="Search PDF"
                    className="rounded-lg bg-indigo-700 px-2.5 text-white"
                  >
                    <Search className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {searchError && (
                  <p role="alert" className="text-xs text-rose-700">
                    {searchError}
                  </p>
                )}
                {searchMatches.map((match) => (
                  <button
                    key={match.pageNumber}
                    type="button"
                    onClick={() => goToPage(match.pageNumber)}
                    className="block w-full rounded-md bg-slate-50 p-2 text-left text-xs dark:bg-slate-950"
                  >
                    <span className="font-semibold">
                      Page {match.pageNumber} · {match.matchCount} match(es)
                    </span>
                    <span className="mt-1 block text-slate-600 dark:text-slate-400">{match.snippet}</span>
                  </button>
                ))}
                {searchMatches.length === 0 && searchQuery && !isSearching && (
                  <p className="text-xs text-slate-500">
                    No selectable text matches. Scanned pages require OCR.
                  </p>
                )}
              </section>

              {/* OCR & Searchable PDF */}
              <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="text-sm font-bold">OCR &amp; searchable PDF</h3>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={ocrLanguage}
                    onChange={(event) => setOcrLanguage(event.target.value)}
                    aria-label="OCR language"
                    className="min-h-9 rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {LANGUAGES.map((language) => (
                      <option key={language.code} value={language.code}>
                        {language.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={ocrScope}
                    onChange={(event) => setOcrScope(event.target.value as 'all' | 'current')}
                    aria-label="OCR page scope"
                    className="min-h-9 rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="all">All pages</option>
                    <option value="current">Current page</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  {isOcrRunning ? (
                    <button
                      type="button"
                      onClick={() => ocrAbortRef.current?.abort()}
                      className="min-h-9 w-full rounded-lg border border-rose-300 px-2 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:text-rose-300"
                    >
                      Cancel OCR
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleOcr()}
                      className="min-h-9 w-full rounded-lg bg-indigo-700 px-2.5 text-xs font-semibold text-white"
                    >
                      Run OCR
                    </button>
                  )}
                </div>
                {ocrProgress && (
                  <p role="status" className="text-xs text-slate-500">
                    {ocrProgress}
                  </p>
                )}
                {ocrConfidence !== null && (
                  <p className="font-mono text-[11px] font-semibold text-emerald-700 tabular-nums dark:text-emerald-400">
                    Average OCR confidence: {ocrConfidence}%
                  </p>
                )}
                {ocrText && (
                  <>
                    <textarea
                      value={ocrText}
                      onChange={(event) => setOcrText(event.target.value)}
                      aria-label="Extracted or OCR text"
                      rows={6}
                      className="w-full rounded-lg border border-slate-300 p-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(
                            new Blob([ocrText], { type: 'text/plain;charset=utf-8' }),
                            generateOutputFilename(activeFile.name, 'extracted-text', '.txt'),
                          )
                        }
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download .txt
                      </button>
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => void handleExportSearchablePdf()}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Searchable PDF
                      </button>
                    </div>
                  </>
                )}
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Edit recognized text before exporting. Searchable PDF embeds an invisible selectable text overlay (approximate line placement, not exact glyph bounding boxes).
                </p>
              </section>

              {/* Header, Footer & Watermark */}
              <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="text-sm font-bold">Headers, footers &amp; watermark</h3>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={hfEnabled}
                    onChange={(event) => setHfEnabled(event.target.checked)}
                    className="accent-indigo-600"
                  />
                  Add header / footer
                </label>
                {hfEnabled && (
                  <div className="space-y-1.5">
                    <input
                      value={headerText}
                      onChange={(event) => setHeaderText(event.target.value)}
                      aria-label="Header text"
                      placeholder="Header (optional)"
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <input
                      value={footerText}
                      onChange={(event) => setFooterText(event.target.value)}
                      aria-label="Footer text"
                      placeholder="Footer (use {page} and {total})"
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={watermarkEnabled}
                    onChange={(event) => setWatermarkEnabled(event.target.checked)}
                    className="accent-indigo-600"
                  />
                  Apply text watermark
                </label>
                {watermarkEnabled && (
                  <div className="space-y-1.5">
                    <input
                      value={watermarkText}
                      onChange={(event) => setWatermarkText(event.target.value)}
                      aria-label="Watermark text"
                      placeholder="CONFIDENTIAL"
                      className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="text-[11px] text-slate-600 dark:text-slate-400">
                        Opacity ({Math.round(watermarkOpacity * 100)}%)
                        <input
                          type="range"
                          min="0.05"
                          max="0.8"
                          step="0.05"
                          value={watermarkOpacity}
                          onChange={(event) => setWatermarkOpacity(Number(event.target.value))}
                          className="w-full accent-indigo-600"
                        />
                      </label>
                      <label className="text-[11px] text-slate-600 dark:text-slate-400">
                        Angle ({watermarkAngle}°)
                        <input
                          type="number"
                          min="-90"
                          max="90"
                          value={watermarkAngle}
                          onChange={(event) => setWatermarkAngle(Number(event.target.value) || 0)}
                          className="mt-0.5 w-full rounded border border-slate-300 px-1.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </section>

              {/* Optimization */}
              <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="text-sm font-bold">Optimization preset</h3>
                <select
                  aria-label="PDF optimization preset"
                  value={optimizationPreset}
                  onChange={(event) =>
                    setOptimizationPreset(event.target.value as PdfStudioOptimizationPreset)
                  }
                  className="min-h-9 w-full rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="standard">Lossless structural packing (preserve metadata)</option>
                  <option value="strip-metadata">Lossless packing + strip document metadata</option>
                </select>
                <button
                  type="button"
                  onClick={() => void handleAnalyzeOptimization()}
                  className="min-h-8 w-full rounded-lg border border-slate-300 px-2.5 text-xs font-semibold dark:border-slate-700"
                >
                  Measure size impact
                </button>
                {optimizationReport && (
                  <p className="font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                    {formatFileSize(optimizationReport.originalBytes)} →{' '}
                    {formatFileSize(optimizationReport.outputBytes)} ({optimizationReport.deltaPercent >= 0 ? `-${optimizationReport.deltaPercent}%` : `+${Math.abs(optimizationReport.deltaPercent)}%`})
                  </p>
                )}
              </section>

              {/* Document Metadata */}
              <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="text-sm font-bold">Document metadata</h3>
                {(
                  [
                    ['title', 'Title'],
                    ['author', 'Author'],
                    ['subject', 'Subject'],
                    ['keywords', 'Keywords (comma-separated)'],
                    ['creator', 'Creator'],
                    ['producer', 'Producer'],
                  ] as Array<[keyof PdfStudioMetadata, string]>
                ).map(([key, label]) => (
                  <label key={key} className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    {label}
                    <input
                      value={metadata[key]}
                      onChange={(event) =>
                        setMetadata((previous) => ({ ...previous, [key]: event.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                ))}
              </section>

              {/* AcroForm Fields */}
              <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="text-sm font-bold">PDF form fields</h3>
                {formFields.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No AcroForm fields detected. XFA forms and some custom widgets are not supported.
                  </p>
                ) : (
                  <>
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={flattenForm}
                        onChange={(event) => setFlattenForm(event.target.checked)}
                        className="accent-indigo-600"
                      />
                      Flatten form fields on export (read-only)
                    </label>
                    {!formValidation.valid && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                        {formValidation.issues.map((issue) => (
                          <p key={issue.fieldName}>{issue.message}</p>
                        ))}
                      </div>
                    )}
                    {formFields.map((field) => (
                      <label
                        key={field.name}
                        className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-400"
                      >
                        {field.name}
                        {field.required ? ' *' : ''}
                        {renderFormField(field)}
                      </label>
                    ))}
                  </>
                )}
              </section>

              {/* Crop */}
              <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <label className="flex items-center gap-2 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={cropEnabled}
                    onChange={(event) => setCropEnabled(event.target.checked)}
                    className="accent-indigo-600"
                  />
                  Crop current page
                </label>
                {cropEnabled && (
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['left', 'Left %'],
                        ['top', 'Top %'],
                        ['width', 'Width %'],
                        ['height', 'Height %'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="text-[11px] text-slate-600 dark:text-slate-400">
                        {label}
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={cropValues[key]}
                          onChange={(event) =>
                            setCropValues((previous) => ({ ...previous, [key]: event.target.value }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </label>
                    ))}
                  </div>
                )}
                <p className="text-[11px] text-slate-500">
                  PDF crop boxes hide content outside the selected bounds; they do not erase it.
                </p>
              </section>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
