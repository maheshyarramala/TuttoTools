import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  AlertTriangle,
  CopyPlus,
  Download,
  Eye,
  FileImage,
  FilePlus,
  FilePlus2,
  FileText,
  Info,
  LoaderCircle,
  Lock,
  MessageSquarePlus,
  Redo2,
  RotateCw,
  Scissors,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Undo2,
  Unlock,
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
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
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
import { inspectPdfSecurity, unlockPdfWithPassword } from '../../services/pdf/pdfCryptoService';
import {
  destroyPdfJsDocument,
  loadPdfJsDocument,
  searchPdfDocumentText,
  type PdfTextSearchMatch,
} from '../../services/pdf/pdfJsService';
import {
  findPdfTextMatchBoxes,
  type PdfNormalizedTextBox,
} from '../../services/pdf/pdfJsCache';
import { estimatePdfCompression } from '../../services/pdf/pdfManipulationService';
import {
  analyzeOcrPdfUnicodeCompatibility,
  computeVisualPixelDiff,
  createInitialPagePlan,
  createSearchablePdfFromOcr,
  deletePagePlanItems,
  duplicatePagePlanItems,
  exportPdfStudioDocument,
  extractPdfStudioPagePlan,
  extractPdfStudioPageRange,
  extractPdfText,
  getPdfVisualDiffScale,
  insertBlankPageInPlan,
  insertExternalPagesInPlan,
  inspectPdfStudioFormFields,
  optimizePdfStudioBytes,
  parsePdfPageSelection,
  recognizePdfTextDetailed,
  remapPageNumbersForPlanChange,
  reorderPagePlan,
  rotatePagePlanItems,
  selectPlanIdsByRange,
  summarizePagePlanChanges,
  validatePdfStudioFormValues,
  type PdfOcrPageResult,
  type PdfStudioAnnotation,
  type PdfStudioFormField,
  type PdfStudioMetadata,
  type PdfStudioOptimizationPreset,
  type PdfStudioPagePlanItem,
  type PdfStudioStickyNote,
} from '../../services/pdf/pdfStudioService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type AnnotationMode =
  | 'select'
  | 'highlight'
  | 'underline'
  | 'strike'
  | 'draw'
  | 'text'
  | 'image'
  | 'note';

interface StudioHistorySnapshot {
  pagePlan: PdfStudioPagePlanItem[];
  annotations: PdfStudioAnnotation[];
  stickyNotes: PdfStudioStickyNote[];
}

interface PendingImageStamp {
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  width: number;
  height: number;
  previewDataUrl: string;
}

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
  { value: 'select', label: 'Select / Move' },
  { value: 'highlight', label: 'Highlight' },
  { value: 'underline', label: 'Underline' },
  { value: 'strike', label: 'Strike-through' },
  { value: 'draw', label: 'Freehand' },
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

async function normalizeImageForPdf(file: File): Promise<PendingImageStamp> {
  const rawBuffer = await readFileAsArrayBuffer(file);
  const rawBytes = new Uint8Array(rawBuffer);
  const isJpeg = file.type === 'image/jpeg' || file.type === 'image/jpg';
  const isPng = file.type === 'image/png';

  const bitmap = await createImageBitmap(file);
  try {
    if (isPng || isJpeg) {
      const previewCanvas = document.createElement('canvas');
      previewCanvas.width = bitmap.width;
      previewCanvas.height = bitmap.height;
      const ctx = previewCanvas.getContext('2d');
      ctx?.drawImage(bitmap, 0, 0);
      const previewDataUrl = previewCanvas.toDataURL(isJpeg ? 'image/jpeg' : 'image/png');
      previewCanvas.width = 0;
      previewCanvas.height = 0;
      return {
        bytes: rawBytes,
        mimeType: isJpeg ? 'image/jpeg' : 'image/png',
        width: bitmap.width,
        height: bitmap.height,
        previewDataUrl,
      };
    }

    // Convert WebP/GIF/BMP to PNG so pdf-lib can embed it losslessly
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context unavailable to prepare image.');
    ctx.drawImage(bitmap, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not convert image to PNG.'));
      }, 'image/png');
    });
    const previewDataUrl = canvas.toDataURL('image/png');
    canvas.width = 0;
    canvas.height = 0;
    return {
      bytes: new Uint8Array(await pngBlob.arrayBuffer()),
      mimeType: 'image/png',
      width: bitmap.width,
      height: bitmap.height,
      previewDataUrl,
    };
  } finally {
    bitmap.close();
  }
}

export default function AdvancedPdfStudioTool({ tool }: { tool: ToolDefinition }) {
  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });
  const activeFile = lifecycle.files[0];

  // Inline unlock state for RC4-protected PDFs
  const [unlockedBytes, setUnlockedBytes] = useState<Uint8Array | null>(null);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState(false);

  const pdfSource = useSinglePdfSource(activeFile, {
    includeMetadata: true,
    overrideBytes: unlockedBytes,
  });

  const [activePage, setActivePage] = useState(1);
  const [pageSelection, setPageSelection] = useState('1');
  const [selectedPlanIds, setSelectedPlanIds] = useState<string[]>([]);
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [pagePlan, setPagePlan] = useState<PdfStudioPagePlanItem[]>([]);
  const [externalDocs, setExternalDocs] = useState<Record<string, Uint8Array>>({});
  const [metadata, setMetadata] = useState<PdfStudioMetadata>(EMPTY_METADATA);
  const [formFields, setFormFields] = useState<PdfStudioFormField[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const [flattenForm, setFlattenForm] = useState(false);

  // Structured annotations + Undo/Redo history
  const [annotations, setAnnotations] = useState<PdfStudioAnnotation[]>([]);
  const [stickyNotes, setStickyNotes] = useState<PdfStudioStickyNote[]>([]);
  const [undoStack, setUndoStack] = useState<StudioHistorySnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<StudioHistorySnapshot[]>([]);

  const [annotationMode, setAnnotationMode] = useState<AnnotationMode>('select');
  const [annotationColor, setAnnotationColor] = useState('#facc15');
  const [annotationText, setAnnotationText] = useState('');
  const [noteAuthor, setNoteAuthor] = useState('Reviewer');
  const [pendingImage, setPendingImage] = useState<PendingImageStamp | null>(null);
  const [annotationSize, setAnnotationSize] = useState(20);
  const [imageScalePercent, setImageScalePercent] = useState(32);
  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [draftAnnotation, setDraftAnnotation] = useState<PdfStudioAnnotation | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);

  // Before-and-after export preview
  const [exportPreviewBytes, setExportPreviewBytes] = useState<Uint8Array | null>(null);
  const [exportPreviewPages, setExportPreviewPages] = useState(0);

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
  const [targetSizeKb, setTargetSizeKb] = useState(350);
  const [isAnalyzingOpt, setIsAnalyzingOpt] = useState(false);
  const [optimizationReport, setOptimizationReport] = useState<{
    originalBytes: number;
    outputBytes: number;
    deltaPercent: number;
    reduced: boolean;
    rasterized: boolean;
    explanation: string;
    targetMet?: boolean;
  } | null>(null);

  // Search & OCR
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatches, setSearchMatches] = useState<PdfTextSearchMatch[]>([]);
  const [searchHighlightBoxes, setSearchHighlightBoxes] = useState<PdfNormalizedTextBox[]>([]);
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
  const imageCacheRef = useRef(new Map<string, HTMLImageElement>());
  const drawingRef = useRef<{
    startX: number;
    startY: number;
    points: Array<{ x: number; y: number }>;
  } | null>(null);
  const draggingAnnotRef = useRef<{
    id: string;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const compareInputRef = useRef<HTMLInputElement>(null);
  const insertPdfInputRef = useRef<HTMLInputElement>(null);
  const nextIdRef = useRef(1);

  const makeId = useCallback((prefix: string) => {
    nextIdRef.current += 1;
    return `${prefix}-${Date.now()}-${nextIdRef.current}`;
  }, []);

  const sourceTotalPages = pdfDocument?.numPages ?? pdfSource.pageCount;
  const effectivePlan = useMemo<PdfStudioPagePlanItem[]>(() => {
    if (pagePlan.length > 0) return pagePlan;
    return createInitialPagePlan(sourceTotalPages);
  }, [pagePlan, sourceTotalPages]);

  const totalPages = effectivePlan.length;
  const safePage = Math.max(1, Math.min(Math.max(1, totalPages), activePage));
  const activePlanItem = effectivePlan[safePage - 1];

  const planSummary = useMemo(
    () => summarizePagePlanChanges(sourceTotalPages, effectivePlan),
    [sourceTotalPages, effectivePlan],
  );

  const compressionEstimate = useMemo(() => {
    if (!pdfSource.bytes) return null;
    return estimatePdfCompression(
      pdfSource.bytes.byteLength,
      Math.max(1, totalPages),
      optimizationPreset,
      targetSizeKb,
    );
  }, [pdfSource.bytes, totalPages, optimizationPreset, targetSizeKb]);

  const selectedIdSet = useMemo(() => new Set(selectedPlanIds), [selectedPlanIds]);

  const thumbnailItems = useMemo<PdfThumbnailItem[]>(
    () =>
      effectivePlan.map((item) => ({
        id: item.id,
        kind: item.kind,
        sourcePageNumber: item.kind === 'blank' ? 0 : item.sourcePageNumber,
        externalDocName: item.kind === 'external' ? item.externalDocName : undefined,
        rotationDelta: item.kind === 'blank' ? 0 : item.rotationDelta,
        selected: selectedIdSet.has(item.id),
      })),
    [effectivePlan, selectedIdSet],
  );

  const formValidation = useMemo(
    () => validatePdfStudioFormValues(formFields, formValues),
    [formFields, formValues],
  );

  const pushHistory = useCallback(
    (snapshot?: Partial<StudioHistorySnapshot>) => {
      const entry: StudioHistorySnapshot = {
        pagePlan: snapshot?.pagePlan ?? effectivePlan,
        annotations: snapshot?.annotations ?? annotations,
        stickyNotes: snapshot?.stickyNotes ?? stickyNotes,
      };
      setUndoStack((prev) => [...prev.slice(-29), entry]);
      setRedoStack([]);
      setExportPreviewBytes(null);
    },
    [effectivePlan, annotations, stickyNotes],
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setRedoStack((rPrev) => [
        ...rPrev.slice(-29),
        { pagePlan: effectivePlan, annotations, stickyNotes },
      ]);
      setPagePlan(previous.pagePlan);
      setAnnotations(previous.annotations);
      setStickyNotes(previous.stickyNotes);
      setActivePage((p) => Math.max(1, Math.min(Math.max(1, previous.pagePlan.length), p)));
      setExportPreviewBytes(null);
      setStatusMessage('Undid last change.');
      return prev.slice(0, -1);
    });
  }, [effectivePlan, annotations, stickyNotes]);

  const handleRedo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setUndoStack((uPrev) => [
        ...uPrev.slice(-29),
        { pagePlan: effectivePlan, annotations, stickyNotes },
      ]);
      setPagePlan(next.pagePlan);
      setAnnotations(next.annotations);
      setStickyNotes(next.stickyNotes);
      setActivePage((p) => Math.max(1, Math.min(Math.max(1, next.pagePlan.length), p)));
      setExportPreviewBytes(null);
      setStatusMessage('Redid change.');
      return prev.slice(0, -1);
    });
  }, [effectivePlan, annotations, stickyNotes]);

  // Keyboard shortcuts for Undo/Redo
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Load PDF.js proxy + AcroForms when decrypted/valid PDF bytes are ready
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
        setPagePlan(createInitialPagePlan(openedDocument.numPages));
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

  const [overlayImageTick, setOverlayImageTick] = useState(0);

  // Render structured annotations + draft preview onto the interactive canvas overlay
  const drawOverlay = useCallback(() => {
    const canvas = annotationCanvasRef.current;
    if (!canvas || !pageDimensions) return;
    canvas.width = pageDimensions.width;
    canvas.height = pageDimensions.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const visible = annotations.filter((item) => item.pageNumber === safePage);
    if (draftAnnotation && draftAnnotation.pageNumber === safePage) {
      visible.push(draftAnnotation);
    }

    for (const item of visible) {
      ctx.save();
      if (item.kind === 'highlight') {
        ctx.globalAlpha = item.opacity ?? 0.35;
        ctx.fillStyle = item.colorHex;
        ctx.fillRect(
          item.x * canvas.width,
          item.y * canvas.height,
          item.width * canvas.width,
          item.height * canvas.height,
        );
      } else if (item.kind === 'underline' || item.kind === 'strike') {
        ctx.strokeStyle = item.colorHex;
        ctx.lineWidth = Math.max(2, (item.strokeWidth ?? 2.5) * (canvas.width / 595));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(item.x1 * canvas.width, item.y1 * canvas.height);
        ctx.lineTo(item.x2 * canvas.width, item.y1 * canvas.height);
        ctx.stroke();
      } else if (item.kind === 'freehand' && item.points.length >= 2) {
        ctx.strokeStyle = item.colorHex;
        ctx.globalAlpha = item.opacity ?? 1;
        ctx.lineWidth = Math.max(1.5, (item.strokeWidth ?? 2.5) * (canvas.width / 595));
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(item.points[0].x * canvas.width, item.points[0].y * canvas.height);
        for (let i = 1; i < item.points.length; i += 1) {
          ctx.lineTo(item.points[i].x * canvas.width, item.points[i].y * canvas.height);
        }
        ctx.stroke();
      } else if (item.kind === 'text') {
        const pxSize = Math.max(12, item.fontSize * (canvas.width / 595));
        ctx.fillStyle = item.colorHex;
        ctx.font = `600 ${pxSize}px sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(item.text, item.x * canvas.width, item.y * canvas.height);
      } else if (item.kind === 'image' && item.previewDataUrl) {
        const cached = imageCacheRef.current.get(item.id);
        if (cached && cached.complete) {
          ctx.drawImage(
            cached,
            item.x * canvas.width,
            item.y * canvas.height,
            item.width * canvas.width,
            item.height * canvas.height,
          );
        } else if (!cached) {
          const img = new Image();
          img.onload = () => setOverlayImageTick((t) => t + 1);
          img.src = item.previewDataUrl;
          imageCacheRef.current.set(item.id, img);
        }
      }

      if (selectedAnnotationId === item.id && annotationMode === 'select') {
        ctx.strokeStyle = '#4f46e5';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        if (item.kind === 'highlight' || item.kind === 'image') {
          ctx.strokeRect(
            item.x * canvas.width - 2,
            item.y * canvas.height - 2,
            item.width * canvas.width + 4,
            item.height * canvas.height + 4,
          );
        } else if (item.kind === 'text') {
          const pxSize = Math.max(12, item.fontSize * (canvas.width / 595));
          ctx.strokeRect(
            item.x * canvas.width - 3,
            item.y * canvas.height - 3,
            Math.max(40, item.text.length * pxSize * 0.62) + 6,
            pxSize + 8,
          );
        }
      }
      ctx.restore();
    }
  }, [annotations, draftAnnotation, pageDimensions, safePage, selectedAnnotationId, annotationMode]);

  useEffect(() => {
    if (overlayImageTick >= 0) {
      drawOverlay();
    }
  }, [drawOverlay, overlayImageTick]);

  const clearCurrentPageMarks = useCallback(() => {
    const pageHasMarks =
      annotations.some((item) => item.pageNumber === safePage) ||
      stickyNotes.some((note) => note.pageNumber === safePage);
    if (!pageHasMarks) return;
    pushHistory();
    setAnnotations((prev) => prev.filter((item) => item.pageNumber !== safePage));
    setStickyNotes((prev) => prev.filter((note) => note.pageNumber !== safePage));
    setSelectedAnnotationId(null);
    setStatusMessage(`Cleared markup on page ${safePage}. Use Undo if needed.`);
  }, [annotations, stickyNotes, safePage, pushHistory]);

  const goToPage = useCallback(
    (pageNumber: number) => {
      setVisualDiffUrl(null);
      setVisualDiffPercent(null);
      setSelectedAnnotationId(null);
      setActivePage(Math.max(1, Math.min(Math.max(1, totalPages), pageNumber)));
    },
    [totalPages],
  );

  // Inline password unlock for supported RC4-40/128 PDFs
  const handleInlineUnlock = async () => {
    if (!pdfSource.rawBytes || !unlockPassword) return;
    setIsUnlocking(true);
    setUnlockError(null);
    try {
      const result = await unlockPdfWithPassword(pdfSource.rawBytes, unlockPassword);
      if (!result.ok || !result.bytes) {
        setUnlockError(result.message);
        return;
      }
      setUnlockedBytes(result.bytes);
      setUnlockPassword('');
      setStatusMessage('PDF unlocked locally in memory. Your original file on disk is unchanged.');
    } catch (error) {
      setUnlockError(messageFromError(error));
    } finally {
      setIsUnlocking(false);
    }
  };

  // --- Page Management Pro Actions ---
  const targetIdsForBulkAction = useCallback((): string[] => {
    if (selectedPlanIds.length > 0) return selectedPlanIds;
    return activePlanItem ? [activePlanItem.id] : [];
  }, [selectedPlanIds, activePlanItem]);

  const handleToggleSelectPlanItem = (itemId: string) => {
    setSelectedPlanIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId],
    );
  };

  const handleSelectByRange = () => {
    setOperationError(null);
    try {
      const ids = selectPlanIdsByRange(effectivePlan, pageSelection);
      setSelectedPlanIds(ids);
      setStatusMessage(`Selected ${ids.length} page(s) matching "${pageSelection}".`);
    } catch (error) {
      setOperationError(messageFromError(error));
    }
  };

  const applyPlanTransition = (nextPlan: PdfStudioPagePlanItem[]) => {
    setPagePlan(nextPlan);
    setAnnotations((prev) => remapPageNumbersForPlanChange(effectivePlan, nextPlan, prev));
    setStickyNotes((prev) => remapPageNumbersForPlanChange(effectivePlan, nextPlan, prev));
  };

  const handleReorderPlan = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    pushHistory();
    const next = reorderPagePlan(effectivePlan, fromIndex, toIndex);
    applyPlanTransition(next);
    if (safePage - 1 === fromIndex) setActivePage(toIndex + 1);
    setStatusMessage(`Moved page ${fromIndex + 1} to position ${toIndex + 1}.`);
  };

  const handleRotatePlanItems = (ids: string[], delta: number) => {
    if (ids.length === 0) return;
    pushHistory();
    setPagePlan(rotatePagePlanItems(effectivePlan, ids, delta));
    setStatusMessage(`Rotated ${ids.length} page(s) by ${delta}°.`);
  };

  const handleDuplicatePlanItems = (ids: string[]) => {
    if (ids.length === 0) return;
    pushHistory();
    const next = duplicatePagePlanItems(effectivePlan, ids, () => makeId('dup'));
    applyPlanTransition(next);
    setStatusMessage(`Duplicated ${ids.length} page(s).`);
  };

  const handleDeletePlanItems = (ids: string[]) => {
    if (ids.length === 0) return;
    setOperationError(null);
    try {
      const next = deletePagePlanItems(effectivePlan, ids);
      pushHistory();
      applyPlanTransition(next);
      setSelectedPlanIds((prev) => prev.filter((id) => !ids.includes(id)));
      setActivePage((p) => Math.min(p, next.length));
      setStatusMessage(`Removed ${ids.length} page(s) from export plan. Click Undo to restore.`);
    } catch (error) {
      setOperationError(messageFromError(error));
    }
  };

  const handleInsertBlankPage = () => {
    pushHistory();
    const next = insertBlankPageInPlan(effectivePlan, safePage - 1, makeId('blank'));
    applyPlanTransition(next);
    setActivePage(safePage + 1);
    setStatusMessage(`Inserted a blank A4 page after page ${safePage}.`);
  };

  const handleInsertExternalPdf = async (file?: File) => {
    if (!file) return;
    setOperationError(null);
    const validation = await validateFiles([file], [], SINGLE_PDF_VALIDATION);
    if (!validation.accepted.length) {
      setOperationError(validation.errors[0]?.message ?? 'Choose a valid PDF smaller than 50 MB.');
      return;
    }
    try {
      const extBytes = new Uint8Array(await readFileAsArrayBuffer(file));
      const sec = await inspectPdfSecurity(extBytes);
      if (!sec.isValidPdf || sec.isZeroPage || sec.isEncrypted) {
        setOperationError(`Cannot insert "${file.name}": ${sec.guidance}`);
        return;
      }
      const extDocId = makeId('extdoc');
      pushHistory();
      setExternalDocs((prev) => ({ ...prev, [extDocId]: extBytes }));
      const next = insertExternalPagesInPlan(
        effectivePlan,
        safePage - 1,
        extDocId,
        file.name,
        sec.pageCount,
        () => makeId('extpage'),
      );
      applyPlanTransition(next);
      setActivePage(safePage + 1);
      setStatusMessage(
        `Inserted ${sec.pageCount} page(s) from "${file.name}" after page ${safePage}.`,
      );
    } catch (error) {
      setOperationError(messageFromError(error));
    }
  };

  const handleExtractSelectedPages = async () => {
    if (!pdfSource.bytes || !activeFile) return;
    setOperationError(null);
    try {
      let itemsToExtract: PdfStudioPagePlanItem[];
      if (selectedPlanIds.length > 0) {
        itemsToExtract = effectivePlan.filter((item) => selectedIdSet.has(item.id));
      } else {
        const positions = parsePdfPageSelection(pageSelection, effectivePlan.length);
        itemsToExtract = positions.map((pos) => effectivePlan[pos - 1]);
      }

      const extracted = await extractPdfStudioPagePlan(
        pdfSource.bytes,
        itemsToExtract,
        externalDocs,
      );
      downloadBlob(
        new Blob([extracted.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, `selected-pages-${itemsToExtract.length}`, '.pdf'),
      );
      setStatusMessage(`Extracted ${itemsToExtract.length} page(s) into a new standalone PDF.`);
    } catch (error) {
      setOperationError(messageFromError(error));
    }
  };

  const handleExtractCurrentPage = async () => {
    if (!pdfSource.bytes || !activeFile || !activePlanItem) return;
    setOperationError(null);
    try {
      const extracted =
        activePlanItem.kind === 'source' && ((activePlanItem.rotationDelta ?? 0) % 360) === 0
          ? await extractPdfStudioPageRange(pdfSource.bytes, [activePlanItem.sourcePageNumber])
          : await extractPdfStudioPagePlan(pdfSource.bytes, [activePlanItem], externalDocs);
      downloadBlob(
        new Blob([extracted.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, `page-${safePage}`, '.pdf'),
      );
      setStatusMessage(`Extracted page ${safePage} as a standalone PDF.`);
    } catch (error) {
      setOperationError(messageFromError(error));
    }
  };

  // --- Structured Touch-Friendly Annotation Interactions ---
  const getNormalizedPoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / Math.max(1, rect.height)));
    return { x: nx, y: ny };
  };

  const findAnnotationAtPoint = (x: number, y: number): PdfStudioAnnotation | null => {
    const pageAnnots = annotations.filter((item) => item.pageNumber === safePage);
    for (let i = pageAnnots.length - 1; i >= 0; i -= 1) {
      const item = pageAnnots[i];
      if (item.kind === 'highlight' || item.kind === 'image') {
        if (x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height) {
          return item;
        }
      } else if (item.kind === 'text') {
        const approxW = Math.max(0.08, Math.min(0.6, item.text.length * (item.fontSize / 595) * 0.65));
        const approxH = Math.max(0.03, (item.fontSize / 842) * 1.4);
        if (x >= item.x && x <= item.x + approxW && y >= item.y && y <= item.y + approxH) {
          return item;
        }
      }
    }
    return null;
  };

  const handleAnnotationPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const point = getNormalizedPoint(event);

    if (annotationMode === 'select') {
      const hit = findAnnotationAtPoint(point.x, point.y);
      setSelectedAnnotationId(hit ? hit.id : null);
      if (hit) {
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch {
          // Ignore in jsdom
        }
        draggingAnnotRef.current = { id: hit.id, lastX: point.x, lastY: point.y, moved: false };
      }
      return;
    }

    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Ignore in jsdom
    }

    if (annotationMode === 'note') {
      const comment = annotationText.trim() || 'Review comment';
      pushHistory();
      setStickyNotes((prev) => [
        ...prev,
        {
          id: makeId('note'),
          pageNumber: safePage,
          xPercent: Math.max(2, Math.min(72, point.x * 100)),
          yPercent: Math.max(2, Math.min(82, point.y * 100)),
          author: noteAuthor.trim() || 'Reviewer',
          comment,
          colorHex: annotationColor,
        },
      ]);
      return;
    }

    if (annotationMode === 'text') {
      const content = annotationText.trim();
      if (!content) {
        setOperationError('Enter text in the markup toolbar before tapping the page to place it.');
        return;
      }
      setOperationError(null);
      pushHistory();
      const created: PdfStudioAnnotation = {
        id: makeId('text'),
        kind: 'text',
        pageNumber: safePage,
        x: Math.min(0.92, point.x),
        y: Math.min(0.95, point.y),
        text: content,
        colorHex: annotationColor,
        fontSize: annotationSize,
      };
      setAnnotations((prev) => [...prev, created]);
      setSelectedAnnotationId(created.id);
      return;
    }

    if (annotationMode === 'image') {
      if (!pendingImage) {
        setOperationError('Choose an image first before tapping the page to place it.');
        return;
      }
      setOperationError(null);
      pushHistory();
      const widthRatio = Math.max(0.08, Math.min(0.85, imageScalePercent / 100));
      const pageAspect = pageDimensions
        ? pageDimensions.width / Math.max(1, pageDimensions.height)
        : 595 / 842;
      const imgAspect = pendingImage.height / Math.max(1, pendingImage.width);
      const heightRatio = Math.max(0.04, Math.min(0.85, widthRatio * imgAspect * pageAspect));
      const created: PdfStudioAnnotation = {
        id: makeId('img'),
        kind: 'image',
        pageNumber: safePage,
        x: Math.max(0, Math.min(1 - widthRatio, point.x - widthRatio / 2)),
        y: Math.max(0, Math.min(1 - heightRatio, point.y - heightRatio / 2)),
        width: widthRatio,
        height: heightRatio,
        imageBytes: pendingImage.bytes,
        imageMimeType: pendingImage.mimeType,
        previewDataUrl: pendingImage.previewDataUrl,
      };
      setAnnotations((prev) => [...prev, created]);
      setSelectedAnnotationId(created.id);
      return;
    }

    drawingRef.current = { startX: point.x, startY: point.y, points: [point] };
  };

  const handleAnnotationPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const point = getNormalizedPoint(event);

    if (annotationMode === 'select' && draggingAnnotRef.current) {
      const drag = draggingAnnotRef.current;
      const dx = point.x - drag.lastX;
      const dy = point.y - drag.lastY;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        if (!drag.moved) {
          pushHistory();
          drag.moved = true;
        }
        drag.lastX = point.x;
        drag.lastY = point.y;
        setAnnotations((prev) =>
          prev.map((item) => {
            if (item.id !== drag.id) return item;
            if (item.kind === 'highlight' || item.kind === 'image') {
              return {
                ...item,
                x: Math.max(0, Math.min(1 - item.width, item.x + dx)),
                y: Math.max(0, Math.min(1 - item.height, item.y + dy)),
              };
            }
            if (item.kind === 'text') {
              return {
                ...item,
                x: Math.max(0, Math.min(0.95, item.x + dx)),
                y: Math.max(0, Math.min(0.96, item.y + dy)),
              };
            }
            return item;
          }),
        );
      }
      return;
    }

    const active = drawingRef.current;
    if (!active) return;

    if (annotationMode === 'draw') {
      const last = active.points[active.points.length - 1];
      if (Math.hypot(point.x - last.x, point.y - last.y) >= 0.003) {
        active.points.push(point);
      }
      setDraftAnnotation({
        id: 'draft-freehand',
        kind: 'freehand',
        pageNumber: safePage,
        points: [...active.points],
        colorHex: annotationColor,
        strokeWidth: Math.max(1.5, annotationSize / 6),
      });
    } else if (annotationMode === 'highlight') {
      setDraftAnnotation({
        id: 'draft-highlight',
        kind: 'highlight',
        pageNumber: safePage,
        x: Math.min(active.startX, point.x),
        y: Math.min(active.startY, point.y),
        width: Math.max(0.01, Math.abs(point.x - active.startX)),
        height: Math.max(0.02, Math.abs(point.y - active.startY)),
        colorHex: annotationColor,
        opacity: 0.35,
      });
    } else if (annotationMode === 'underline' || annotationMode === 'strike') {
      setDraftAnnotation({
        id: 'draft-line',
        kind: annotationMode,
        pageNumber: safePage,
        x1: active.startX,
        y1: active.startY,
        x2: point.x,
        y2: active.startY,
        colorHex: annotationColor,
        strokeWidth: Math.max(1.8, annotationSize / 8),
      });
    }
  };

  const handleAnnotationPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (draggingAnnotRef.current) {
      draggingAnnotRef.current = null;
      return;
    }
    const active = drawingRef.current;
    if (!active) return;
    const point = getNormalizedPoint(event);
    drawingRef.current = null;
    setDraftAnnotation(null);

    if (annotationMode === 'draw') {
      if (active.points.length < 2) active.points.push(point);
      pushHistory();
      setAnnotations((prev) => [
        ...prev,
        {
          id: makeId('draw'),
          kind: 'freehand',
          pageNumber: safePage,
          points: active.points,
          colorHex: annotationColor,
          strokeWidth: Math.max(1.5, annotationSize / 6),
        },
      ]);
    } else if (annotationMode === 'highlight') {
      const w = Math.abs(point.x - active.startX);
      const h = Math.max(0.02, Math.abs(point.y - active.startY));
      if (w >= 0.008) {
        pushHistory();
        setAnnotations((prev) => [
          ...prev,
          {
            id: makeId('hl'),
            kind: 'highlight',
            pageNumber: safePage,
            x: Math.min(active.startX, point.x),
            y: Math.min(active.startY, point.y),
            width: w,
            height: h,
            colorHex: annotationColor,
            opacity: 0.35,
          },
        ]);
      }
    } else if (annotationMode === 'underline' || annotationMode === 'strike') {
      if (Math.abs(point.x - active.startX) >= 0.008) {
        pushHistory();
        setAnnotations((prev) => [
          ...prev,
          {
            id: makeId(annotationMode),
            kind: annotationMode,
            pageNumber: safePage,
            x1: active.startX,
            y1: active.startY,
            x2: point.x,
            y2: active.startY,
            colorHex: annotationColor,
            strokeWidth: Math.max(1.8, annotationSize / 8),
          },
        ]);
      }
    }
  };

  const handleDeleteSelectedAnnotation = () => {
    if (!selectedAnnotationId) return;
    pushHistory();
    setAnnotations((prev) => prev.filter((item) => item.id !== selectedAnnotationId));
    setSelectedAnnotationId(null);
  };

  const handleImageSelection = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 10 * 1024 * 1024) {
      setOperationError('Choose an image file smaller than 10 MB.');
      return;
    }
    try {
      const prepared = await normalizeImageForPdf(file);
      setPendingImage(prepared);
      setAnnotationMode('image');
      setOperationError(null);
      setStatusMessage(`Image "${file.name}" ready. Tap anywhere on the page to place it.`);
    } catch (error) {
      setOperationError(`Could not load this image: ${messageFromError(error)}`);
    }
  };

  const handleSearch = async () => {
    if (!pdfDocument || !searchQuery.trim()) {
      setSearchMatches([]);
      setSearchHighlightBoxes([]);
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
        try {
          const boxes = await findPdfTextMatchBoxes(pdfDocument, searchQuery, {
            pageNumbers: results.map((m) => m.pageNumber),
            signal: controller.signal,
          });
          if (!controller.signal.aborted) {
            setSearchHighlightBoxes(boxes);
          }
        } catch {
          // Graceful fallback when running under simplified PDF.js test mocks
          if (!controller.signal.aborted) setSearchHighlightBoxes([]);
        }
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
      const unicodeCheck = analyzeOcrPdfUnicodeCompatibility(pagesPayload);
      const searchable = await createSearchablePdfFromOcr(pdfSource.bytes, pagesPayload);
      downloadBlob(
        new Blob([searchable.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, 'searchable-ocr', '.pdf'),
      );
      setStatusMessage(
        unicodeCheck.hasNonLatinText
          ? 'Exported searchable PDF. Non-Latin OCR text was preserved in Unicode page annotations and an embedded UTF-8 attachment (ocr-text-utf8.txt).'
          : 'Exported searchable PDF with embedded invisible OCR text layer.',
      );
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
      const sec = await inspectPdfSecurity(bytes);
      if (!sec.isValidPdf || sec.isZeroPage || sec.isEncrypted) {
        setCompareError(sec.guidance);
        return;
      }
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
      const rightPage = await compareDoc.getPage(
        Math.min(activePlanItem.sourcePageNumber, compareDoc.numPages),
      );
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
    setIsAnalyzingOpt(true);
    try {
      const report = await optimizePdfStudioBytes(pdfSource.bytes, optimizationPreset, {
        targetSizeKb: optimizationPreset === 'target-kb' ? targetSizeKb : undefined,
      });
      setOptimizationReport({
        originalBytes: report.originalBytes,
        outputBytes: report.outputBytes,
        deltaPercent: report.deltaPercent,
        reduced: report.reduced,
        rasterized: report.rasterized,
        explanation: report.explanation,
        targetMet: report.targetMet,
      });
    } catch (error) {
      setOperationError(messageFromError(error));
    } finally {
      setIsAnalyzingOpt(false);
    }
  };

  const buildCurrentOutput = async (): Promise<Uint8Array> => {
    if (!pdfSource.bytes) throw new Error('No PDF loaded.');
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
    return exportPdfStudioDocument(pdfSource.bytes, {
      metadata,
      formValues,
      flattenForm,
      annotations,
      stickyNotes,
      pagePlan: effectivePlan,
      externalDocuments: externalDocs,
      headerFooter: hfEnabled ? { enabled: true, headerText, footerText } : undefined,
      watermark: watermarkEnabled
        ? {
            enabled: true,
            text: watermarkText,
            opacity: watermarkOpacity,
            rotationDeg: watermarkAngle,
          }
        : undefined,
      optimization: optimizationPreset,
      targetSizeKb: optimizationPreset === 'target-kb' ? targetSizeKb : undefined,
      crop,
    });
  };

  const handlePreviewOutput = async () => {
    if (!pdfSource.bytes) return;
    setIsExporting(true);
    setOperationError(null);
    try {
      const output = await buildCurrentOutput();
      setExportPreviewBytes(output);
      setExportPreviewPages(effectivePlan.length);
      setStatusMessage(
        `After-edit preview ready (${formatFileSize(output.byteLength)}, ${effectivePlan.length} page${effectivePlan.length === 1 ? '' : 's'}). Original PDF remains untouched.`,
      );
    } catch (error) {
      setOperationError(messageFromError(error));
    } finally {
      setIsExporting(false);
    }
  };

  const handleExport = async () => {
    if (!pdfSource.bytes || !activeFile) return;
    setIsExporting(true);
    setOperationError(null);
    setStatusMessage(null);
    try {
      const output = await buildCurrentOutput();
      setExportPreviewBytes(output);
      setExportPreviewPages(effectivePlan.length);
      downloadBlob(
        new Blob([output.slice().buffer], { type: 'application/pdf' }),
        generateOutputFilename(activeFile.name, 'studio-edited', '.pdf'),
      );
      setStatusMessage(
        `Exported studio PDF (${formatFileSize(output.byteLength)}, ${effectivePlan.length} page${effectivePlan.length === 1 ? '' : 's'}). Original file was preserved untouched.`,
      );
    } catch (error) {
      setOperationError(messageFromError(error));
    } finally {
      setIsExporting(false);
    }
  };

  const resetStudioState = () => {
    ocrAbortRef.current?.abort();
    searchAbortRef.current?.abort();
    setUnlockedBytes(null);
    setUnlockPassword('');
    setUnlockError(null);
    setPdfDocument(null);
    setPagePlan([]);
    setSelectedPlanIds([]);
    setExternalDocs({});
    setAnnotations([]);
    setStickyNotes([]);
    setUndoStack([]);
    setRedoStack([]);
    setDraftAnnotation(null);
    setSelectedAnnotationId(null);
    setPendingImage(null);
    setExportPreviewBytes(null);
    setExportPreviewPages(0);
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
    setOptimizationReport(null);
    setStatusMessage(null);
    setOperationError(null);
    setActivePage(1);
    setMetadata(EMPTY_METADATA);
    imageCacheRef.current.clear();
  };

  const handleReset = () => {
    resetStudioState();
    lifecycle.resetWorkspace();
  };

  const handleSourceChange = (files: FileList | File[]) => {
    resetStudioState();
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
          onChange={(event) =>
            setFormValues((previous) => ({ ...previous, [field.name]: event.target.value }))
          }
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
        onChange={(event) =>
          setFormValues((previous) => ({ ...previous, [field.name]: event.target.value }))
        }
        aria-label={field.name}
        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
      />
    );
  };

  const currentPageNotes = stickyNotes.filter((note) => note.pageNumber === safePage);
  const currentPageAnnotationCount =
    annotations.filter((item) => item.pageNumber === safePage).length + currentPageNotes.length;

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="toolora-pdf-studio space-y-5 pb-[env(safe-area-inset-bottom)]">
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/70 dark:bg-blue-950/30">
            <div className="flex items-start gap-3">
              <FileText className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-300" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="font-semibold text-slate-950 dark:text-white">All-in-One Local PDF Workspace</h2>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
                  100% browser-local PDF workspace. Reorder, rotate, duplicate, insert pages from another PDF, annotate with highlight/underline/strike-through/freehand/text/images with Undo &amp; Redo, optimize file size, and preview before exporting. Your original file stays untouched until export.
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

      {/* Security / Encryption Banner + Inline RC4 Unlock */}
      {pdfSource.security?.isEncrypted && !pdfSource.bytes && (
        <div
          role="alert"
          className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex items-start gap-2.5">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">
                Password-Protected PDF Detected ({pdfSource.security.encryptionLabel})
              </p>
              <p className="text-xs leading-relaxed">{pdfSource.security.guidance}</p>
            </div>
          </div>

          {pdfSource.security.canUnlockLocally ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="password"
                value={unlockPassword}
                onChange={(e) => setUnlockPassword(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleInlineUnlock();
                }}
                aria-label="PDF password to unlock"
                placeholder="Enter authorized PDF password"
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-amber-400 bg-white px-3 text-sm text-slate-900 dark:border-amber-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                disabled={isUnlocking || !unlockPassword}
                onClick={() => void handleInlineUnlock()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white disabled:opacity-50"
              >
                <Unlock className="h-4 w-4" aria-hidden="true" />
                {isUnlocking ? 'Unlocking…' : 'Unlock in Studio'}
              </button>
            </div>
          ) : (
            <p className="text-xs">
              Need to check encryption details or protect a PDF? Open{' '}
              <a href="/tools/pdf-protect-unlock" className="font-semibold underline">
                PDF Protection &amp; Unlocking
              </a>
              .
            </p>
          )}
          {unlockError && (
            <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {unlockError}
            </p>
          )}
        </div>
      )}

      {pdfSource.error && !pdfSource.security?.isEncrypted && (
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
              Large file: rendering, OCR and editing use memory-conscious streaming, but large operations may take a moment. Upload limit: 50 MB.
            </p>
          )}

          {/* Before & After Status Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <p className="max-w-full truncate text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {activeFile.name} · {planSummary.originalCount}{' '}
                  {planSummary.originalCount === 1 ? 'page' : 'pages'}
                </p>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                  Original {planSummary.originalCount} → Plan {planSummary.outputCount}{' '}
                  {planSummary.outputCount === 1 ? 'page' : 'pages'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {planSummary.hasChanges || annotations.length > 0 || stickyNotes.length > 0
                  ? [
                      planSummary.rotatedCount > 0 ? `${planSummary.rotatedCount} rotated` : null,
                      planSummary.blankCount > 0 ? `${planSummary.blankCount} blank added` : null,
                      planSummary.externalCount > 0 ? `${planSummary.externalCount} inserted from PDF` : null,
                      annotations.length > 0 ? `${annotations.length} markup item(s)` : null,
                      stickyNotes.length > 0 ? `${stickyNotes.length} note(s)` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Page order modified'
                  : 'Original PDF untouched in browser memory until you export.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={undoStack.length === 0}
                onClick={handleUndo}
                aria-label="Undo last studio edit"
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-40 dark:border-slate-700"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" /> Undo
              </button>
              <button
                type="button"
                disabled={redoStack.length === 0}
                onClick={handleRedo}
                aria-label="Redo studio edit"
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-40 dark:border-slate-700"
              >
                <Redo2 className="h-4 w-4" aria-hidden="true" /> Redo
              </button>
              <button
                type="button"
                onClick={() => compareInputRef.current?.click()}
                className="min-h-11 rounded-lg border border-slate-300 px-3 text-xs font-semibold whitespace-nowrap dark:border-slate-700"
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
                    className="min-h-11 rounded-lg border border-indigo-300 bg-indigo-50 px-3 text-xs font-semibold text-indigo-800 whitespace-nowrap dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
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
                    className="min-h-11 rounded-lg border border-slate-300 px-3 text-xs whitespace-nowrap dark:border-slate-700"
                  >
                    Remove {compareName} <X className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handlePreviewOutput()}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3 text-xs font-semibold text-indigo-800 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
              >
                <Eye className="h-4 w-4" aria-hidden="true" /> Preview after
              </button>
              <button
                type="button"
                onClick={() => downloadBlob(activeFile.file, activeFile.name)}
                className="min-h-11 rounded-lg border border-slate-300 px-3 text-xs font-semibold whitespace-nowrap dark:border-slate-700"
              >
                Download original
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => void handleExport()}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap"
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

          {/* Markup & Annotation Pro Bar */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold text-slate-600 dark:text-slate-300">Markup:</span>
              {ANNOTATION_MODES.map((mode) => (
                <button
                  key={mode.value}
                  type="button"
                  aria-pressed={annotationMode === mode.value}
                  onClick={() => setAnnotationMode(mode.value)}
                  className={`min-h-10 rounded-lg px-3 text-xs font-medium whitespace-nowrap ${
                    annotationMode === mode.value
                      ? 'bg-indigo-100 text-indigo-900 ring-1 ring-indigo-500 dark:bg-indigo-950 dark:text-indigo-200'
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
                  className="h-10 w-10 cursor-pointer rounded border border-slate-300 bg-transparent p-0.5 dark:border-slate-700"
                />
              </label>
              <label className="flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
                Size
                <input
                  type="number"
                  min="8"
                  max="72"
                  value={annotationSize}
                  onChange={(event) =>
                    setAnnotationSize(Math.max(8, Math.min(72, Number(event.target.value) || 8)))
                  }
                  className="min-h-10 w-16 rounded-lg border border-slate-300 px-2 py-1 dark:border-slate-700 dark:bg-slate-950"
                />
              </label>
              {(annotationMode === 'text' || annotationMode === 'note') && (
                <div className="flex min-w-44 flex-1 flex-wrap items-center gap-1.5">
                  <input
                    value={annotationText}
                    onChange={(event) => setAnnotationText(event.target.value)}
                    aria-label="Annotation text"
                    placeholder={annotationMode === 'note' ? 'Sticky note comment' : 'Text to place on page'}
                    className="min-h-10 min-w-36 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  {annotationMode === 'text' && (
                    <div className="flex flex-wrap items-center gap-1">
                      {[
                        { label: 'APPROVED', color: '#15803d' },
                        { label: 'CONFIDENTIAL', color: '#dc2626' },
                        { label: 'DRAFT', color: '#475569' },
                        { label: 'PAID', color: '#2563eb' },
                      ].map((stamp) => (
                        <button
                          key={stamp.label}
                          type="button"
                          onClick={() => {
                            setAnnotationText(stamp.label);
                            setAnnotationColor(stamp.color);
                          }}
                          className="rounded border border-slate-300 bg-slate-50 px-1.5 py-1 text-[10px] font-bold tracking-wide text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        >
                          {stamp.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {annotationMode === 'note' && (
                <input
                  value={noteAuthor}
                  onChange={(event) => setNoteAuthor(event.target.value)}
                  aria-label="Sticky note author"
                  placeholder="Author"
                  className="min-h-10 w-28 rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              )}
              {annotationMode === 'image' && (
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 px-3 text-xs font-medium dark:border-slate-700">
                    <FileImage className="h-4 w-4" aria-hidden="true" />
                    {pendingImage ? 'Change image' : 'Choose image'}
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
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    Width {imageScalePercent}%
                    <input
                      type="range"
                      min="10"
                      max="80"
                      value={imageScalePercent}
                      onChange={(e) => setImageScalePercent(Number(e.target.value))}
                      className="w-20 accent-indigo-600"
                    />
                  </label>
                </div>
              )}
              {selectedAnnotationId && annotationMode === 'select' && (
                <button
                  type="button"
                  onClick={handleDeleteSelectedAnnotation}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete selected mark
                </button>
              )}
              <button
                type="button"
                disabled={currentPageAnnotationCount === 0}
                onClick={clearCurrentPageMarks}
                className="ml-auto min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-medium disabled:opacity-40 dark:border-slate-700"
              >
                Clear page marks ({currentPageAnnotationCount})
              </button>
            </div>
            <p className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>
                Visual annotations are overlays and do <strong>not</strong> securely erase underlying PDF text. For permanent pixel-flattened redaction, use{' '}
                <a href="/tools/pdf-redaction-studio" className="font-semibold text-indigo-700 underline dark:text-indigo-400">
                  PDF Redaction Studio
                </a>
                .
              </span>
            </p>
          </div>

          {/* Main 3-Column / Responsive Studio Workspace */}
          <div
            className={`grid min-w-0 gap-3 ${
              compareBytes
                ? 'xl:grid-cols-[240px_minmax(0,1fr)_minmax(0,1fr)_320px]'
                : 'lg:grid-cols-[240px_minmax(0,1fr)_340px]'
            }`}
          >
            {/* Pages Sidebar + Touch-Friendly Page Organizer */}
            <aside
              aria-label="PDF pages"
              className="max-h-[820px] space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-950/50"
            >
              <div className="flex items-center justify-between px-1">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Pages ({totalPages})
                </h3>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedPlanIds(effectivePlan.map((i) => i.id))}
                    className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedPlanIds([])}
                    className="font-semibold text-slate-500 hover:underline dark:text-slate-400"
                  >
                    None
                  </button>
                </div>
              </div>

              {/* Bulk / Active Page Action Buttons */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleInsertBlankPage}
                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <FilePlus2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Blank
                </button>
                <button
                  type="button"
                  onClick={() => insertPdfInputRef.current?.click()}
                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <FilePlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Insert PDF
                </button>
                <input
                  ref={insertPdfInputRef}
                  type="file"
                  accept=".pdf,application/pdf"
                  className="sr-only"
                  aria-label="Insert pages from another PDF"
                  onChange={(event) => {
                    void handleInsertExternalPdf(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleRotatePlanItems(targetIdsForBulkAction(), 90)}
                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <RotateCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Rotate
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicatePlanItems(targetIdsForBulkAction())}
                  className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <CopyPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Duplicate
                </button>
                <button
                  type="button"
                  disabled={totalPages <= 1}
                  onClick={() => handleDeletePlanItems(targetIdsForBulkAction())}
                  className="col-span-2 inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Delete {selectedPlanIds.length > 0 ? `${selectedPlanIds.length} selected` : 'current page'}
                </button>
              </div>

              {/* Page-Range Selector & Extractor */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900">
                <label
                  htmlFor="pdf-page-selection"
                  className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                >
                  Page range (select or extract)
                </label>
                <input
                  id="pdf-page-selection"
                  value={pageSelection}
                  onChange={(event) => setPageSelection(event.target.value)}
                  placeholder="Example: 1-3, 5, 8"
                  aria-label="Pages to select or extract"
                  className="min-h-10 w-full rounded-md border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectByRange}
                    className="min-h-10 rounded-md border border-slate-300 px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    Select range
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExtractSelectedPages()}
                    className="min-h-10 rounded-md bg-indigo-700 px-2 text-[11px] font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                  >
                    Extract PDF
                  </button>
                </div>
                <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Drag the grip handle to reorder on touch or desktop. Up to 500 pages per extraction.
                </p>
              </div>

              {thumbnailItems.length > 0 && (
                <PdfThumbnailGrid
                  pdfDoc={pdfDocument}
                  items={thumbnailItems}
                  compact
                  selectable
                  reorderable
                  rotatable
                  duplicatable
                  deletable
                  activeItemId={activePlanItem?.id}
                  maxThumbnailsToRender={Math.min(120, Math.max(40, sourceTotalPages))}
                  onToggleSelect={handleToggleSelectPlanItem}
                  onReorderItems={handleReorderPlan}
                  onRotateItem={(id, deg) => handleRotatePlanItems([id], deg)}
                  onDuplicateItem={(id) => handleDuplicatePlanItems([id])}
                  onDeleteItem={(id) => handleDeletePlanItems([id])}
                  onPageClick={(_sourceNum, itemIndex) => {
                    if (typeof itemIndex === 'number') goToPage(itemIndex + 1);
                  }}
                />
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
                    className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-40 dark:border-slate-700"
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
                    className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm disabled:opacity-40 dark:border-slate-700"
                  >
                    Next
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleExtractCurrentPage()}
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-3 text-xs font-semibold dark:border-slate-700"
                  >
                    <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                    Extract page
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExtractText()}
                    disabled={isSearching}
                    className="min-h-11 rounded-lg border border-slate-300 px-3 text-xs font-semibold disabled:opacity-50 dark:border-slate-700"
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
                      className="min-h-9 rounded border border-rose-300 px-2.5 text-[11px] font-semibold text-rose-800 dark:border-rose-800 dark:text-rose-200"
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
                  <div className="relative flex min-h-[520px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
                    <FilePlus2 className="mb-2 h-8 w-8 text-indigo-600" aria-hidden="true" />
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      Inserted Blank Page (A4 · 595 × 842 pt)
                    </p>
                    <p className="mt-1 text-xs">Will be included at position {safePage} when exported.</p>
                  </div>
                ) : activePlanItem?.kind === 'external' ? (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      Inserted from {activePlanItem.externalDocName} · page {activePlanItem.sourcePageNumber}
                    </p>
                    <PdfPageCanvas
                      pdfBytes={externalDocs[activePlanItem.externalDocId] ?? null}
                      pageNumber={activePlanItem.sourcePageNumber}
                      rotationOffset={activePlanItem.rotationDelta ?? 0}
                      fitMode="width"
                      maxWidthPx={compareBytes ? 680 : 900}
                      maxHeightPx={760}
                      onPageDimensions={setPageDimensions}
                      overlay={
                        <canvas
                          ref={annotationCanvasRef}
                          aria-label="PDF annotation canvas"
                          className={`absolute inset-0 h-full w-full ${
                            annotationMode === 'select'
                              ? 'cursor-default'
                              : 'touch-none cursor-crosshair'
                          }`}
                          onPointerDown={handleAnnotationPointerDown}
                          onPointerMove={handleAnnotationPointerMove}
                          onPointerUp={handleAnnotationPointerUp}
                          onPointerCancel={handleAnnotationPointerUp}
                        />
                      }
                    />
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
                    highlightRects={searchHighlightBoxes.filter(
                      (box) =>
                        box.pageNumber ===
                        (activePlanItem?.kind === 'source' ? activePlanItem.sourcePageNumber : safePage),
                    )}
                    overlay={
                      <>
                        <canvas
                          ref={annotationCanvasRef}
                          aria-label="PDF annotation canvas"
                          className={`absolute inset-0 h-full w-full ${
                            annotationMode === 'select'
                              ? 'cursor-default'
                              : 'touch-none cursor-crosshair'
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
                                onClick={() => {
                                  pushHistory();
                                  setStickyNotes((prev) => prev.filter((item) => item.id !== note.id));
                                }}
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

              {exportPreviewBytes && (
                <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/30 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/20">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-indigo-950 dark:text-indigo-200">
                      After-Edit Output Preview ({formatFileSize(exportPreviewBytes.byteLength)} · {exportPreviewPages} pages)
                    </span>
                    <button
                      type="button"
                      onClick={() => setExportPreviewBytes(null)}
                      className="min-h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      Close preview
                    </button>
                  </div>
                  <PdfOutputPreview
                    bytes={exportPreviewBytes}
                    pageCount={exportPreviewPages}
                    title="Exported Studio PDF Preview"
                  />
                </div>
              )}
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
                    className="min-h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSearch()}
                    aria-label="Search PDF"
                    className="min-h-10 min-w-10 rounded-lg bg-indigo-700 px-2.5 text-white"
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

              {/* Optimization & Size Control */}
              <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="text-sm font-bold">Compression &amp; optimization</h3>
                <select
                  aria-label="PDF optimization preset"
                  value={optimizationPreset}
                  onChange={(event) => {
                    setOptimizationPreset(event.target.value as PdfStudioOptimizationPreset);
                    setOptimizationReport(null);
                  }}
                  className="min-h-10 w-full rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="standard">Lossless structural packing (preserve metadata)</option>
                  <option value="strip-metadata">Lossless packing + strip document metadata</option>
                  <option value="balanced-raster">Balanced image compression (125 DPI JPEG)</option>
                  <option value="extreme-raster">Maximum image compression (88 DPI JPEG)</option>
                  <option value="target-kb">Target file size (KB limit)</option>
                </select>

                {optimizationPreset === 'target-kb' && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="studio-target-kb" className="text-xs text-slate-600 dark:text-slate-300">
                      Target KB:
                    </label>
                    <input
                      id="studio-target-kb"
                      type="number"
                      min={50}
                      max={50000}
                      step={50}
                      value={targetSizeKb}
                      onChange={(e) =>
                        setTargetSizeKb(Math.max(50, Math.min(50000, Number(e.target.value) || 100)))
                      }
                      className="min-h-9 w-24 rounded-lg border border-slate-300 px-2 text-right font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                )}

                {compressionEstimate?.warning && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                    {compressionEstimate.warning}
                  </p>
                )}

                <button
                  type="button"
                  disabled={isAnalyzingOpt}
                  onClick={() => void handleAnalyzeOptimization()}
                  className="min-h-10 w-full rounded-lg border border-slate-300 px-2.5 text-xs font-semibold disabled:opacity-50 dark:border-slate-700"
                >
                  {isAnalyzingOpt ? 'Measuring size impact…' : 'Measure size impact'}
                </button>
                {optimizationReport && (
                  <div className="space-y-1 rounded-lg bg-slate-50 p-2.5 text-[11px] dark:bg-slate-950">
                    <p className="font-mono font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                      {formatFileSize(optimizationReport.originalBytes)} →{' '}
                      {formatFileSize(optimizationReport.outputBytes)} (
                      {optimizationReport.deltaPercent > 0
                        ? `-${optimizationReport.deltaPercent}%`
                        : optimizationReport.deltaPercent < 0
                          ? `+${Math.abs(optimizationReport.deltaPercent)}%`
                          : '0%'}
                      )
                    </p>
                    <p className="flex items-start gap-1 text-slate-600 dark:text-slate-400">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{optimizationReport.explanation}</span>
                    </p>
                  </div>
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
                    className="min-h-10 rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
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
                    className="min-h-10 rounded-lg border border-slate-300 px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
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
                      className="min-h-10 w-full rounded-lg border border-rose-300 px-2 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:text-rose-300"
                    >
                      Cancel OCR
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleOcr()}
                      className="min-h-10 w-full rounded-lg bg-indigo-700 px-2.5 text-xs font-semibold text-white"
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
                      rows={5}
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
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs dark:border-slate-700"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" /> Download .txt
                      </button>
                      <button
                        type="button"
                        disabled={isExporting}
                        onClick={() => void handleExportSearchablePdf()}
                        className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Searchable PDF
                      </button>
                    </div>
                  </>
                )}
              </section>

              {/* Header, Footer & Watermark */}
              <section className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h3 className="text-sm font-bold">Headers, footers &amp; watermark</h3>
                <label className="flex min-h-9 items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={hfEnabled}
                    onChange={(event) => setHfEnabled(event.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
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
                      className="min-h-9 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <input
                      value={footerText}
                      onChange={(event) => setFooterText(event.target.value)}
                      aria-label="Footer text"
                      placeholder="Footer (use {page} and {total})"
                      className="min-h-9 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                )}

                <label className="flex min-h-9 items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={watermarkEnabled}
                    onChange={(event) => setWatermarkEnabled(event.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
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
                      className="min-h-9 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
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
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
                    <label className="flex min-h-9 items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={flattenForm}
                        onChange={(event) => setFlattenForm(event.target.checked)}
                        className="h-4 w-4 accent-indigo-600"
                      />
                      Flatten form fields on export (irreversible read-only)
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
                <label className="flex min-h-9 items-center gap-2 text-sm font-bold">
                  <input
                    type="checkbox"
                    checked={cropEnabled}
                    onChange={(event) => setCropEnabled(event.target.checked)}
                    className="h-4 w-4 accent-indigo-600"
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
                          className="mt-1 min-h-9 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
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
      }
    />
  );
}
