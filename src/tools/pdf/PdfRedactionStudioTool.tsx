import { ArrowLeft, ArrowRight, Eraser, Redo2, RotateCcw, ShieldCheck, Undo2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { PdfPageCanvas } from '../../components/pdf/PdfPageCanvas';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useSinglePdfSource } from '../../hooks/useSinglePdfSource';
import { createBlobOutput } from '../../services/fileService';
import {
  createRedactedPdf,
  validateRedactionRectangles,
  type PdfRedactionDpi,
  type PdfRedactionMode,
  type PdfRedactionRectangle,
} from '../../services/pdf/pdfRedactionService';
import { SINGLE_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

interface Point {
  x: number;
  y: number;
}

export default function PdfRedactionStudioTool({ tool }: { tool: ToolDefinition }) {
  const lifecycle = useProcessingLifecycle({ validation: SINGLE_PDF_VALIDATION, multiple: false });
  const activeFile = lifecycle.files[0];
  const pdfSource = useSinglePdfSource(activeFile);
  const [pageNumber, setPageNumber] = useState(1);
  const [dpi, setDpi] = useState<PdfRedactionDpi>(200);
  const [redactionMode, setRedactionMode] = useState<PdfRedactionMode>('selective');
  const [rectangles, setRectangles] = useState<PdfRedactionRectangle[]>([]);
  const [redoRectangles, setRedoRectangles] = useState<PdfRedactionRectangle[]>([]);
  const [draft, setDraft] = useState<{ start: Point; end: Point } | null>(null);
  const [pageDimensions, setPageDimensions] = useState<{ width: number; height: number } | null>(null);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPages, setPreviewPages] = useState(0);
  const [confirmation, setConfirmation] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const pageRects = useMemo(
    () => rectangles.filter((rect) => rect.pageNumber === pageNumber),
    [rectangles, pageNumber],
  );
  const validationError = validateRedactionRectangles(rectangles, pdfSource.pageCount);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !pageDimensions) return;
    canvas.width = pageDimensions.width;
    canvas.height = pageDimensions.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const visible = [...pageRects];
    if (draft) {
      visible.push({
        pageNumber,
        x: Math.min(draft.start.x, draft.end.x),
        y: Math.min(draft.start.y, draft.end.y),
        width: Math.abs(draft.end.x - draft.start.x),
        height: Math.abs(draft.end.y - draft.start.y),
      });
    }
    for (const rect of visible) {
      const x = rect.x * canvas.width;
      const y = rect.y * canvas.height;
      const width = rect.width * canvas.width;
      const height = rect.height * canvas.height;
      context.fillStyle = '#000000';
      context.fillRect(x, y, width, height);
      context.strokeStyle = '#ef4444';
      context.lineWidth = Math.max(2, canvas.width / 500);
      context.strokeRect(x, y, width, height);
    }
  }, [pageDimensions, pageRects, draft, pageNumber]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / Math.max(1, bounds.width))),
      y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / Math.max(1, bounds.height))),
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (lifecycle.status === 'processing') return;
    const point = pointFromEvent(event);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore in jsdom
    }
    setDraft({ start: point, end: point });
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (draft) {
      setDraft((current) => (current ? { ...current, end: pointFromEvent(event) } : null));
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const end = pointFromEvent(event);
    const x = Math.min(draft.start.x, end.x);
    const y = Math.min(draft.start.y, end.y);
    const width = Math.abs(end.x - draft.start.x);
    const height = Math.abs(end.y - draft.start.y);
    if (width >= 0.004 && height >= 0.004) {
      setRectangles((current) => [...current, { pageNumber, x, y, width, height }]);
      setRedoRectangles([]);
      setPreviewBytes(null);
    }
    setDraft(null);
  };

  const handleUndoBox = () => {
    setRectangles((current) => {
      if (current.length === 0) return current;
      const popped = current[current.length - 1];
      setRedoRectangles((prev) => [...prev.slice(-24), popped]);
      setPreviewBytes(null);
      return current.slice(0, -1);
    });
  };

  const handleRedoBox = () => {
    setRedoRectangles((current) => {
      if (current.length === 0) return current;
      const restored = current[current.length - 1];
      setRectangles((prev) => [...prev, restored]);
      setPreviewBytes(null);
      return current.slice(0, -1);
    });
  };

  const resetAll = () => {
    setRectangles([]);
    setRedoRectangles([]);
    setDraft(null);
    setPreviewBytes(null);
    setConfirmation(false);
  };

  const handleExport = () => {
    if (!pdfSource.bytes || !activeFile || validationError) return;
    const bytes = pdfSource.bytes;
    const name = activeFile.name;
    const marked = [...rectangles];
    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const result = await createRedactedPdf(bytes, marked, dpi, reportProgress, signal, redactionMode);
      setPreviewBytes(result.bytes);
      setPreviewPages(result.pageCount);
      return [
        createBlobOutput(new Uint8Array(result.bytes), {
          label: 'Securely redacted PDF',
          fileName: name.replace(/\.pdf$/i, '') + '-redacted.pdf',
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            'Pages flattened': result.rasterizedPageCount,
            'Untouched vector pages': result.preservedPageCount,
            'Redaction areas applied': result.redactionCount,
            'Render quality': `${result.dpi} DPI (maximum 20 megapixels per page)`,
            'Output content':
              result.preservedPageCount > 0
                ? 'Redacted pages permanently rasterized; untouched pages preserved as vector'
                : 'Raster-only pages; selectable text and interactive objects removed',
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    resetAll();
    setPageNumber(1);
    setPageDimensions(null);
    setPreviewPages(0);
  };

  const inputPanel = (
    <div className="space-y-4">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(files) => {
          resetAll();
          setPageNumber(1);
          void lifecycle.addFiles(files);
        }}
        onRemoveFile={handleReset}
        onClearAll={handleReset}
        validationRules={SINGLE_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple={false}
        isValidating={lifecycle.status === 'validating'}
        title="Choose a PDF to redact"
      />
      {pdfSource.error && (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">
          {pdfSource.error}
        </p>
      )}
      {pdfSource.bytes && pdfSource.pageCount > 0 && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">
              Redaction canvas · Page {pageNumber} of {pdfSource.pageCount}
            </h3>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Previous page"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((v) => Math.max(1, v - 1))}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-3 disabled:opacity-40"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next page"
                disabled={pageNumber >= pdfSource.pageCount}
                onClick={() => setPageNumber((v) => Math.min(pdfSource.pageCount, v + 1))}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border px-3 disabled:opacity-40"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
          <PdfPageCanvas
            pdfBytes={pdfSource.bytes}
            pageNumber={pageNumber}
            fitMode="width"
            maxWidthPx={900}
            maxHeightPx={850}
            onPageDimensions={setPageDimensions}
            overlay={
              <canvas
                ref={canvasRef}
                aria-label={`Redaction overlay for page ${pageNumber}`}
                className="h-full w-full touch-none cursor-crosshair"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => setDraft(null)}
              />
            }
          />
          <p className="text-xs text-slate-500">
            Drag over every area that must be permanently removed. Your original file is unchanged until export; black boxes are burned into flattened page pixels during export.
          </p>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              {pageRects.length} area(s) on this page · {rectangles.length} total
            </span>
            <button
              type="button"
              onClick={() => {
                setRectangles((v) => v.filter((r) => r.pageNumber !== pageNumber));
                setPreviewBytes(null);
              }}
              disabled={pageRects.length === 0}
              className="min-h-11 rounded-lg border px-3 py-2 disabled:opacity-40"
            >
              <Eraser className="mr-1 inline h-3.5 w-3.5" />
              Clear this page
            </button>
          </div>
        </section>
      )}
      {previewBytes && <PdfOutputPreview bytes={previewBytes} pageCount={previewPages} title="Redacted PDF preview" />}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-emerald-600" />
        <h2 className="font-display text-base font-bold">Secure redaction</h2>
      </div>
      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        Export rebuilds every page as a flat raster image after applying opaque black pixels and strips document metadata. Original text objects and hidden PDF objects are not copied.
      </p>
      <label className="block text-xs font-semibold">
        Sanitization mode
        <select
          aria-label="Redaction sanitization mode"
          value={redactionMode}
          onChange={(event) => {
            setRedactionMode(event.target.value as PdfRedactionMode);
            setPreviewBytes(null);
          }}
          className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
        >
          <option value="selective">Selective · Flatten redacted pages only (smaller &amp; crisper)</option>
          <option value="full">Full document · Rasterize every page (max sanitization)</option>
        </select>
      </label>
      <label className="block text-xs font-semibold">
        Render quality
        <select
          value={dpi}
          onChange={(event) => {
            setDpi(Number(event.target.value) as PdfRedactionDpi);
            setPreviewBytes(null);
          }}
          className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-950"
        >
          <option value={150}>150 DPI · smaller file</option>
          <option value={200}>200 DPI · balanced</option>
          <option value={300}>300 DPI · higher detail</option>
        </select>
      </label>
      <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950">
        <div className="flex justify-between">
          <span>Marked areas</span>
          <strong>{rectangles.length}</strong>
        </div>
        <div className="mt-1 flex justify-between">
          <span>Pages in source</span>
          <strong>{pdfSource.pageCount}</strong>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleUndoBox}
          disabled={rectangles.length === 0}
          className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold disabled:opacity-40"
        >
          <Undo2 className="h-4 w-4" /> Undo
        </button>
        <button
          type="button"
          onClick={handleRedoBox}
          disabled={redoRectangles.length === 0}
          className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold disabled:opacity-40"
        >
          <Redo2 className="h-4 w-4" /> Redo
        </button>
      </div>
      <button
        type="button"
        onClick={resetAll}
        disabled={rectangles.length === 0}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border px-3 text-xs font-semibold disabled:opacity-40"
      >
        <RotateCcw className="h-4 w-4" />
        Clear all redaction boxes
      </button>
      {validationError && (
        <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">
          {validationError}
        </p>
      )}
      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
        <strong>Important (Destructive Export):</strong> Every page becomes a raster image. Selectable text, forms, links, comments, bookmarks, attachments and digital signatures are permanently removed. Inspect every redaction at high zoom before sharing.
      </div>
      <label className="flex min-h-11 items-start gap-2.5 text-xs leading-relaxed">
        <input
          type="checkbox"
          checked={confirmation}
          onChange={(event) => setConfirmation(event.target.checked)}
          className="mt-0.5 h-4 w-4 accent-indigo-600"
        />
        I reviewed all marked areas and understand the output is flattened and irreversible.
      </label>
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
      primaryActionLabel="Apply Redactions & Export"
      primaryActionDisabled={!pdfSource.bytes || Boolean(validationError) || !confirmation}
      supportsCancel
      onPrimaryAction={handleExport}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleExport}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
