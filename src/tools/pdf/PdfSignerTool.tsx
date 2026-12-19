import {
  BookmarkPlus,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Info,
  PenTool,
  Plus,
  Trash2,
  Type,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfInlineUnlockBanner } from '../../components/pdf/PdfInlineUnlockBanner';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfPageCanvas } from '../../components/pdf/PdfPageCanvas';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput, generateOutputFilename } from '../../services/fileService';
import {
  signPdfDocumentMulti,
  type SignPdfPlacementItem,
} from '../../services/pdf/pdfManipulationService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

type SignatureMode = 'draw' | 'type' | 'upload';

interface SignatureAsset {
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  previewDataUrl: string;
  aspectRatio: number;
}

interface SavedSignatureEntry {
  id: string;
  label: string;
  dataUrl: string;
  aspectRatio: number;
}

interface PlacedItem {
  id: string;
  kind: 'image' | 'text';
  label: string;
  pageNumber: number | 'all';
  xRatio: number;
  yRatio: number;
  widthRatio: number;
  asset?: SignatureAsset;
  text?: string;
  fontSizePt?: number;
  colorHex?: string;
}

const VAULT_STORAGE_KEY = 'tuttotools_saved_pdf_signatures_v1';

const HANDWRITING_STYLES = [
  { id: 'script', label: 'Classic Script', font: 'italic 64px "Brush Script MT", "Segoe Script", cursive' },
  { id: 'calligraphy', label: 'Calligraphy', font: 'italic 58px "Snell Roundhand", "Apple Chancery", cursive' },
  { id: 'editorial', label: 'Editorial Serif', font: 'italic 56px Georgia, "Times New Roman", serif' },
  { id: 'executive', label: 'Executive Italic', font: 'italic 600 54px "Palatino Linotype", Palatino, serif' },
  { id: 'clean', label: 'Modern Clean', font: '600 50px system-ui, -apple-system, sans-serif' },
] as const;

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function trimAndCleanCanvas(
  sourceCanvas: HTMLCanvasElement,
  removeWhiteBg: boolean,
): { dataUrl: string; bytes: Uint8Array; aspectRatio: number } | null {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const ctx = sourceCanvas.getContext('2d');
  if (!ctx || w === 0 || h === 0) return null;

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;

  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const a = data[idx + 3];

      if (removeWhiteBg && a > 10) {
        const brightness = (r + g + b) / 3;
        if (brightness > 230) {
          data[idx + 3] = 0;
        } else if (brightness > 195) {
          data[idx + 3] = Math.round(((230 - brightness) / 35) * a);
        }
      }

      if (data[idx + 3] > 18) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return null;
  ctx.putImageData(img, 0, 0);

  const pad = 8;
  const sx = Math.max(0, minX - pad);
  const sy = Math.max(0, minY - pad);
  const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
  const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

  const trimmed = document.createElement('canvas');
  trimmed.width = Math.max(2, sw);
  trimmed.height = Math.max(2, sh);
  const tCtx = trimmed.getContext('2d');
  if (!tCtx) return null;
  tCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  const dataUrl = trimmed.toDataURL('image/png');
  trimmed.width = 0;
  trimmed.height = 0;
  return {
    dataUrl,
    bytes: dataUrlToUint8Array(dataUrl),
    aspectRatio: sh / Math.max(1, sw),
  };
}

function loadVault(): SavedSignatureEntry[] {
  try {
    const raw = window.localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
  } catch {
    return [];
  }
}

function saveVault(entries: SavedSignatureEntry[]): void {
  try {
    window.localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(entries.slice(0, 4)));
  } catch {
    // Ignore storage quota issues
  }
}

export default function PdfSignerTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<SignatureMode>('draw');
  const [inkColor, setInkColor] = useState('#0f172a');
  const [penWidth, setPenWidth] = useState(3);
  const [typedText, setTypedText] = useState('');
  const [fontStyleId, setFontStyleId] = useState<(typeof HANDWRITING_STYLES)[number]['id']>('script');
  const [removeWhiteBg, setRemoveWhiteBg] = useState(true);
  const [drawnAsset, setDrawnAsset] = useState<SignatureAsset | null>(null);
  const [uploadedAsset, setUploadedAsset] = useState<SignatureAsset | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [savedVault, setSavedVault] = useState<SavedSignatureEntry[]>(() => loadVault());
  const [placements, setPlacements] = useState<PlacedItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activePage, setActivePage] = useState(1);
  const [applyToAllPages, setApplyToAllPages] = useState(false);
  const [customStampText, setCustomStampText] = useState('');
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);

  const drawCanvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Array<{ color: string; width: number; points: Array<{ x: number; y: number }> }>>([]);
  const activeStrokeRef = useRef<{ color: string; width: number; points: Array<{ x: number; y: number }> } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const didDragRef = useRef(false);
  const dragStateRef = useRef<{
    id: string;
    mode: 'move' | 'resize';
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    actualW: number;
    boundsW: number;
    boundsH: number;
  } | null>(null);
  const idCounterRef = useRef(1);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_PDF_VALIDATION,
    multiple: false,
  });

  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);

  const makeId = () => {
    idCounterRef.current += 1;
    return `sig-el-${Date.now()}-${idCounterRef.current}`;
  };

  // Redraw smooth Bezier strokes on drawing pad
  const redrawPad = useCallback(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const allStrokes = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;

    for (const stroke of allStrokes) {
      if (stroke.points.length < 2) continue;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length - 1; i += 1) {
        const midX = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
        const midY = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
        ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, midX, midY);
      }
      const last = stroke.points[stroke.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
      ctx.restore();
    }
  }, []);

  useEffect(() => {
    if (mode === 'draw') {
      redrawPad();
    }
  }, [mode, redrawPad]);

  const exportDrawnPad = useCallback(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas || strokesRef.current.length === 0) {
      setDrawnAsset(null);
      return;
    }
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    const cCtx = copy.getContext('2d');
    cCtx?.drawImage(canvas, 0, 0);
    const trimmed = trimAndCleanCanvas(copy, false);
    copy.width = 0;
    copy.height = 0;
    if (trimmed) {
      setDrawnAsset({
        bytes: trimmed.bytes,
        mimeType: 'image/png',
        previewDataUrl: trimmed.dataUrl,
        aspectRatio: trimmed.aspectRatio,
      });
    }
  }, []);

  // Derive typed signature PNG synchronously without effect-driven state updates
  const typedAsset = useMemo<SignatureAsset | null>(() => {
    if (mode !== 'type') return null;
    const clean = typedText.trim();
    if (!clean) return null;
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const style = HANDWRITING_STYLES.find((s) => s.id === fontStyleId) ?? HANDWRITING_STYLES[0];
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = inkColor;
    ctx.font = style.font;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(clean, canvas.width / 2, canvas.height / 2 + 4, canvas.width - 40);

    const trimmed = trimAndCleanCanvas(canvas, false);
    canvas.width = 0;
    canvas.height = 0;
    if (!trimmed) return null;
    return {
      bytes: trimmed.bytes,
      mimeType: 'image/png',
      previewDataUrl: trimmed.dataUrl,
      aspectRatio: trimmed.aspectRatio,
    };
  }, [mode, typedText, inkColor, fontStyleId]);

  const activeAsset = mode === 'type' ? typedAsset : mode === 'draw' ? drawnAsset : uploadedAsset;

  const getPadPoint = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * canvas.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * canvas.height,
    };
  };

  const handlePadDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore in jsdom
    }
    const pt = getPadPoint(e);
    activeStrokeRef.current = { color: inkColor, width: penWidth, points: [pt] };
  };

  const handlePadMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    const pt = getPadPoint(e);
    const pts = activeStrokeRef.current.points;
    const prev = pts[pts.length - 1];
    if (Math.hypot(pt.x - prev.x, pt.y - prev.y) >= 1.5) {
      pts.push(pt);
      redrawPad();
    }
  };

  const handlePadUp = () => {
    if (!activeStrokeRef.current) return;
    const finished = activeStrokeRef.current;
    activeStrokeRef.current = null;
    if (finished.points.length >= 2) {
      strokesRef.current = [...strokesRef.current, finished];
      redrawPad();
      exportDrawnPad();
    }
  };

  const handleUndoStroke = () => {
    strokesRef.current = strokesRef.current.slice(0, -1);
    redrawPad();
    exportDrawnPad();
  };

  const clearDrawing = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    redrawPad();
    setDrawnAsset(null);
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    if (!file.type.startsWith('image/')) {
      setUploadError('Please upload a PNG, JPG, or WebP signature image.');
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const maxW = 900;
      const scale = Math.min(1, maxW / Math.max(1, bitmap.width));
      canvas.width = Math.max(4, Math.round(bitmap.width * scale));
      canvas.height = Math.max(4, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();

      const cleaned = trimAndCleanCanvas(canvas, removeWhiteBg);
      canvas.width = 0;
      canvas.height = 0;
      if (!cleaned) {
        setUploadError('Could not detect ink strokes in this image.');
        return;
      }
      setUploadedAsset({
        bytes: cleaned.bytes,
        mimeType: 'image/png',
        previewDataUrl: cleaned.dataUrl,
        aspectRatio: cleaned.aspectRatio,
      });
    } catch {
      setUploadError('Could not read the selected image file.');
    }
  };

  const handleSaveToVault = () => {
    if (!activeAsset) return;
    const defaultLabel =
      mode === 'type' && typedText.trim()
        ? typedText.trim()
        : mode === 'draw'
          ? `Drawn #${savedVault.length + 1}`
          : `Uploaded #${savedVault.length + 1}`;
    const entry: SavedSignatureEntry = {
      id: makeId(),
      label: defaultLabel,
      dataUrl: activeAsset.previewDataUrl,
      aspectRatio: activeAsset.aspectRatio,
    };
    const next = [entry, ...savedVault].slice(0, 4);
    setSavedVault(next);
    saveVault(next);
  };

  const handleLoadFromVault = (entry: SavedSignatureEntry) => {
    setMode('upload');
    setUploadedAsset({
      bytes: dataUrlToUint8Array(entry.dataUrl),
      mimeType: 'image/png',
      previewDataUrl: entry.dataUrl,
      aspectRatio: entry.aspectRatio,
    });
  };

  const handleDeleteVaultEntry = (id: string) => {
    const next = savedVault.filter((e) => e.id !== id);
    setSavedVault(next);
    saveVault(next);
  };

  const safePage = Math.max(1, Math.min(Math.max(1, pdfSource.pageCount), activePage));

  const addSignaturePlacement = (xRatio = 0.56, yRatio = 0.78) => {
    if (!activeAsset) return;
    const newItem: PlacedItem = {
      id: makeId(),
      kind: 'image',
      label: 'Signature',
      pageNumber: applyToAllPages ? 'all' : safePage,
      xRatio: Math.max(0.02, Math.min(0.7, xRatio)),
      yRatio: Math.max(0.02, Math.min(0.85, yRatio)),
      widthRatio: 0.28,
      asset: activeAsset,
    };
    setPlacements((prev) => [...prev, newItem]);
    setSelectedId(newItem.id);
    setPreviewBytes(null);
  };

  const addTextFieldPlacement = (label: string, textValue: string, fontSizePt = 13) => {
    const newItem: PlacedItem = {
      id: makeId(),
      kind: 'text',
      label,
      pageNumber: applyToAllPages ? 'all' : safePage,
      xRatio: 0.14,
      yRatio: 0.82,
      widthRatio: 0.24,
      text: textValue,
      fontSizePt,
      colorHex: inkColor,
    };
    setPlacements((prev) => [...prev, newItem]);
    setSelectedId(newItem.id);
    setPreviewBytes(null);
  };

  const handleItemPointerDown = (
    e: ReactPointerEvent<HTMLElement>,
    item: PlacedItem,
    dragMode: 'move' | 'resize',
  ) => {
    e.stopPropagation();
    setSelectedId(item.id);
    const bounds = overlayRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const boxRect =
      dragMode === 'move'
        ? e.currentTarget.getBoundingClientRect()
        : e.currentTarget.parentElement?.getBoundingClientRect();
    const boundsW = Math.max(1, bounds.width);
    const actualW =
      boxRect && boxRect.width > 0 ? Math.min(0.92, boxRect.width / boundsW) : item.widthRatio;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    didDragRef.current = false;
    dragStateRef.current = {
      id: item.id,
      mode: dragMode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: item.xRatio,
      origY: item.yRatio,
      origW: item.widthRatio,
      actualW,
      boundsW,
      boundsH: Math.max(1, bounds.height),
    };
  };

  const handleItemPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag) return;
    e.stopPropagation();
    if (Math.abs(e.clientX - drag.startClientX) > 3 || Math.abs(e.clientY - drag.startClientY) > 3) {
      didDragRef.current = true;
    }
    const dx = (e.clientX - drag.startClientX) / drag.boundsW;
    const dy = (e.clientY - drag.startClientY) / drag.boundsH;

    setPlacements((prev) =>
      prev.map((item) => {
        if (item.id !== drag.id) return item;
        if (drag.mode === 'move') {
          const clampW = item.kind === 'image' ? item.widthRatio : drag.actualW;
          return {
            ...item,
            xRatio: Math.max(0, Math.min(Math.max(0, 1 - clampW), drag.origX + dx)),
            yRatio: Math.max(0, Math.min(0.95, drag.origY + dy)),
          };
        }
        return {
          ...item,
          widthRatio: Math.max(0.08, Math.min(0.85, drag.origW + dx)),
        };
      }),
    );
    setPreviewBytes(null);
  };

  const handleItemPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    e.stopPropagation();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    dragStateRef.current = null;
    if (didDragRef.current) {
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    }
  };

  const handleApplySignature = () => {
    if (!pdfSource.bytes || !activeFile) return;

    // If user created a signature but hasn't manually clicked "Place on Page" yet, place it automatically!
    let itemsToEmbed = placements;
    if (itemsToEmbed.length === 0 && activeAsset) {
      itemsToEmbed = [
        {
          id: 'auto-primary',
          kind: 'image',
          label: 'Signature',
          pageNumber: applyToAllPages ? 'all' : safePage,
          xRatio: 0.56,
          yRatio: 0.78,
          widthRatio: 0.28,
          asset: activeAsset,
        },
      ];
    }
    if (itemsToEmbed.length === 0) return;

    const sourceBytes = pdfSource.bytes;
    const baseName = activeFile.name;
    const payload: SignPdfPlacementItem[] = itemsToEmbed.map((item) => ({
      kind: item.kind,
      pageNumber: item.pageNumber,
      xRatio: item.xRatio,
      yRatio: item.yRatio,
      widthRatio: item.widthRatio,
      imageBytes: item.asset?.bytes,
      imageMimeType: item.asset?.mimeType,
      text: item.text,
      fontSizePt: item.fontSizePt,
      colorHex: item.colorHex,
    }));

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const signed = await signPdfDocumentMulti(sourceBytes, payload, reportProgress, signal);
      setPreviewBytes(signed.bytes);
      return [
        createBlobOutput(new Uint8Array(signed.bytes), {
          label: 'Signed PDF',
          fileName: generateOutputFilename(baseName, 'signed', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: signed.pageCount,
            'Elements placed': signed.placedCount,
            Type: 'Visual electronic signature',
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPlacements([]);
    setSelectedId(null);
    setPreviewBytes(null);
    setActivePage(1);
    clearDrawing();
    setUploadedAsset(null);
    setUploadError(null);
    setTypedText('');
  };

  const visiblePlacements = placements.filter(
    (p) => p.pageNumber === 'all' || p.pageNumber === safePage,
  );
  const selectedItem = placements.find((p) => p.id === selectedId) ?? null;

  const inputPanel = (
    <div className="space-y-5">
      <div className="flex items-start gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs leading-relaxed text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          <strong>Visual electronic signature only:</strong> Embeds signatures, initials, dates, and
          stamps visually into the PDF pages locally in your browser. Does not apply X.509
          cryptographic certificate signatures.
        </p>
      </div>

      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setPreviewBytes(null);
          setPlacements([]);
          setSelectedId(null);
          setActivePage(1);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setPreviewBytes(null);
          setPlacements([]);
        }}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Select a PDF file to sign"
      />

      <PdfInlineUnlockBanner source={pdfSource} />

      {pdfSource.bytes && pdfSource.pageCount > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                Interactive Signing Canvas — Page {safePage} of {pdfSource.pageCount}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click anywhere to place your active signature, or drag &amp; resize placed elements directly.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setActivePage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 disabled:opacity-40 dark:border-slate-700"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={safePage >= pdfSource.pageCount}
                onClick={() => setActivePage((p) => Math.min(pdfSource.pageCount, p + 1))}
                aria-label="Next page"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 disabled:opacity-40 dark:border-slate-700"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <PdfPageCanvas
            pdfBytes={pdfSource.bytes}
            pageNumber={safePage}
            fitMode="width"
            maxWidthPx={680}
            overlay={
              <div
                ref={overlayRef}
                role="button"
                tabIndex={0}
                aria-label="Click to place signature on this PDF page"
                onClick={(e) => {
                  if (didDragRef.current) {
                    didDragRef.current = false;
                    return;
                  }
                  if (!activeAsset) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
                  const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
                  addSignaturePlacement(nx - 0.14, ny - 0.04);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && activeAsset) addSignaturePlacement();
                }}
                className="relative h-full w-full cursor-crosshair select-none"
              >
                {visiblePlacements.map((item) => {
                  const isSel = item.id === selectedId;
                  return (
                    <div
                      key={item.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedId(item.id);
                      }}
                      onPointerDown={(e) => handleItemPointerDown(e, item, 'move')}
                      onPointerMove={handleItemPointerMove}
                      onPointerUp={handleItemPointerUp}
                      style={{
                        left: `${item.xRatio * 100}%`,
                        top: `${item.yRatio * 100}%`,
                        width: item.kind === 'image' ? `${item.widthRatio * 100}%` : 'auto',
                      }}
                      className={`absolute cursor-move touch-none rounded border-2 p-0.5 transition-shadow ${
                        isSel
                          ? 'border-indigo-600 bg-indigo-50/20 shadow-md ring-2 ring-indigo-500/30'
                          : 'border-dashed border-indigo-400/70 bg-white/10 hover:border-indigo-600'
                      }`}
                    >
                      {item.kind === 'image' && item.asset ? (
                        <img
                          src={item.asset.previewDataUrl}
                          alt={item.label}
                          draggable={false}
                          className="pointer-events-none block w-full object-contain"
                        />
                      ) : (
                        <span
                          className="pointer-events-none block px-1 font-bold whitespace-nowrap"
                          style={{
                            color: item.colorHex ?? '#0f172a',
                            fontSize: `${Math.max(11, (item.fontSizePt ?? 13) * 1.05)}px`,
                          }}
                        >
                          {item.text}
                        </span>
                      )}

                      {isSel && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPlacements((prev) => prev.filter((p) => p.id !== item.id));
                              setSelectedId(null);
                              setPreviewBytes(null);
                            }}
                            aria-label={`Remove ${item.label}`}
                            className="absolute -top-3 -right-3 inline-flex h-6 w-6 items-center justify-center rounded-full bg-rose-600 text-white shadow hover:bg-rose-700"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>

                          {item.kind === 'image' && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              onPointerDown={(e) => handleItemPointerDown(e, item, 'resize')}
                              onPointerMove={handleItemPointerMove}
                              onPointerUp={handleItemPointerUp}
                              title="Drag corner to resize"
                              className="absolute -right-2 -bottom-2 h-4 w-4 cursor-nwse-resize rounded-full border-2 border-white bg-indigo-600 shadow"
                            />
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            }
          />
        </section>
      )}

      {previewBytes && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={pdfSource.pageCount}
          title="Signed PDF Preview"
        />
      )}
    </div>
  );

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Create Signature &amp; Fields
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Draw, type, or upload a signature, save to your local vault, and place multiple fields.
        </p>
      </div>

      {/* Mode Tabs */}
      <div role="tablist" aria-label="Signature creation method" className="grid grid-cols-3 gap-1.5">
        {[
          { id: 'draw' as const, label: 'Draw', icon: PenTool },
          { id: 'type' as const, label: 'Type', icon: Type },
          { id: 'upload' as const, label: 'Upload', icon: Upload },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMode(tab.id)}
              className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                active
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-400'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Mode Body */}
      {mode === 'draw' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <label htmlFor="sig-ink" className="text-slate-600 dark:text-slate-400">
                Ink
              </label>
              <input
                id="sig-ink"
                type="color"
                value={inkColor}
                onChange={(e) => setInkColor(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-slate-300"
              />
              <input
                type="range"
                aria-label="Pen thickness"
                min={1}
                max={7}
                value={penWidth}
                onChange={(e) => setPenWidth(Number(e.target.value))}
                className="w-16 accent-indigo-600"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUndoStroke}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400"
              >
                <Undo2 className="h-3.5 w-3.5" /> Undo
              </button>
              <button
                type="button"
                onClick={clearDrawing}
                className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-rose-600 dark:text-slate-400"
              >
                <Eraser className="h-3.5 w-3.5" /> Clear
              </button>
            </div>
          </div>

          <canvas
            ref={drawCanvasRef}
            width={440}
            height={150}
            aria-label="Signature drawing pad"
            onPointerDown={handlePadDown}
            onPointerMove={handlePadMove}
            onPointerUp={handlePadUp}
            onPointerCancel={handlePadUp}
            className="w-full cursor-crosshair touch-none rounded-lg border border-slate-300 bg-white dark:border-slate-700"
          />
        </div>
      )}

      {mode === 'type' && (
        <div className="space-y-2.5">
          <input
            type="text"
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
            placeholder="Type your full name or initials"
            aria-label="Typed signature text"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <div className="grid grid-cols-2 gap-1.5">
            {HANDWRITING_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setFontStyleId(st.id)}
                className={`rounded-lg border px-2 py-1.5 text-left text-[11px] font-medium transition-colors ${
                  fontStyleId === st.id
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="typed-ink" className="text-slate-600 dark:text-slate-400">
              Ink color
            </label>
            <input
              id="typed-ink"
              type="color"
              value={inkColor}
              onChange={(e) => setInkColor(e.target.value)}
              className="h-6 w-8 cursor-pointer rounded border border-slate-300"
            />
          </div>
        </div>
      )}

      {mode === 'upload' && (
        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={removeWhiteBg}
              onChange={(e) => setRemoveWhiteBg(e.target.checked)}
              className="h-4 w-4 accent-indigo-600"
            />
            Auto-remove white paper background &amp; trim whitespace
          </label>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Upload signature image"
            onChange={(e) => void handleImageUpload(e)}
            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-indigo-700 dark:text-slate-300"
          />
          {uploadError && (
            <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">
              {uploadError}
            </p>
          )}
        </div>
      )}

      {/* Active signature preview + Place & Save Vault buttons */}
      {activeAsset && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          <img
            src={activeAsset.previewDataUrl}
            alt="Prepared signature"
            className="mx-auto max-h-14 rounded bg-white/90 px-2 py-1 object-contain"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={!pdfSource.bytes}
              onClick={() => addSignaturePlacement()}
              className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" /> Place on Page
            </button>
            <button
              type="button"
              onClick={handleSaveToVault}
              className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <BookmarkPlus className="h-3.5 w-3.5" /> Save to Vault
            </button>
          </div>
        </div>
      )}

      {/* Saved Signatures Vault */}
      {savedVault.length > 0 && (
        <div className="space-y-1.5 border-t border-slate-200 pt-3 dark:border-slate-800">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Saved Signatures (Local)
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {savedVault.map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-1 rounded-lg border border-slate-200 bg-white p-1.5 dark:border-slate-800 dark:bg-slate-950"
              >
                <button
                  type="button"
                  onClick={() => handleLoadFromVault(entry)}
                  className="flex-1 overflow-hidden text-left"
                >
                  <img
                    src={entry.dataUrl}
                    alt={entry.label}
                    className="h-7 max-w-full object-contain"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteVaultEntry(entry.id)}
                  aria-label={`Delete saved signature ${entry.label}`}
                  className="rounded p-1 text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Form Field Stamps (Date, Checkmark, Custom Text) */}
      <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
        <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          Quick Stamps &amp; Fields
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!pdfSource.bytes}
            onClick={() => addTextFieldPlacement('Date Stamp', todayFormatted, 12)}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <Calendar className="h-3.5 w-3.5" /> + Today&apos;s Date
          </button>
          <button
            type="button"
            disabled={!pdfSource.bytes}
            onClick={() => addTextFieldPlacement('Checkmark', '✓', 18)}
            className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <Check className="h-3.5 w-3.5" /> + Checkmark
          </button>
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={customStampText}
            onChange={(e) => setCustomStampText(e.target.value)}
            placeholder="Printed name, title, or initials…"
            className="min-h-9 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          <button
            type="button"
            disabled={!pdfSource.bytes || !customStampText.trim()}
            onClick={() => {
              addTextFieldPlacement('Text Field', customStampText.trim(), 13);
              setCustomStampText('');
            }}
            className="min-h-9 rounded-lg border border-indigo-600 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-40 dark:border-indigo-400 dark:text-indigo-300"
          >
            Add
          </button>
        </div>

        <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={applyToAllPages}
            onChange={(e) => setApplyToAllPages(e.target.checked)}
            className="h-4 w-4 accent-indigo-600"
          />
          Apply newly placed elements to <strong>all pages</strong>
        </label>
      </div>

      {/* Selected Element Fine Controls */}
      {selectedItem && (
        <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 text-xs dark:border-indigo-900/50 dark:bg-indigo-950/30">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-indigo-900 dark:text-indigo-200">
              Selected: {selectedItem.label} ({selectedItem.pageNumber === 'all' ? 'All pages' : `Page ${selectedItem.pageNumber}`})
            </span>
            <button
              type="button"
              onClick={() => {
                setPlacements((prev) => prev.filter((p) => p.id !== selectedItem.id));
                setSelectedId(null);
              }}
              className="font-semibold text-rose-600 hover:underline"
            >
              Delete
            </button>
          </div>
          {selectedItem.kind === 'image' ? (
            <div>
              <div className="flex justify-between text-[11px]">
                <span>Size</span>
                <span className="font-mono">{Math.round(selectedItem.widthRatio * 100)}%</span>
              </div>
              <input
                type="range"
                min={8}
                max={75}
                value={Math.round(selectedItem.widthRatio * 100)}
                onChange={(e) =>
                  setPlacements((prev) =>
                    prev.map((p) =>
                      p.id === selectedItem.id
                        ? { ...p, widthRatio: Number(e.target.value) / 100 }
                        : p,
                    ),
                  )
                }
                className="w-full accent-indigo-600"
              />
            </div>
          ) : (
            <div>
              <div className="flex justify-between text-[11px]">
                <span>Font size</span>
                <span className="font-mono">{selectedItem.fontSizePt ?? 13} pt</span>
              </div>
              <input
                type="range"
                min={8}
                max={32}
                value={selectedItem.fontSizePt ?? 13}
                onChange={(e) =>
                  setPlacements((prev) =>
                    prev.map((p) =>
                      p.id === selectedItem.id
                        ? { ...p, fontSizePt: Number(e.target.value) }
                        : p,
                    ),
                  )
                }
                className="w-full accent-indigo-600"
              />
            </div>
          )}
        </div>
      )}

      {placements.length > 0 && (
        <p className="text-xs text-slate-600 tabular-nums dark:text-slate-400">
          {placements.length} element{placements.length === 1 ? '' : 's'} queued on document.
        </p>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      inputPanel={inputPanel}
      configPanel={configPanel}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel="Sign & Export PDF"
      primaryActionDisabled={!pdfSource.bytes || (placements.length === 0 && !activeAsset)}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={handleApplySignature}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleApplySignature}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
