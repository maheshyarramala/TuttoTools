import type { PDFDocumentProxy } from 'pdfjs-dist';
import { FileText, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  acquireCachedPdfDocument,
  extractPageTextSpans,
  releaseCachedPdfDocument,
  type PdfTextSpanOverlayItem,
} from '../../services/pdf/pdfJsCache';
import { renderPdfPageToCanvas } from '../../services/pdf/pdfJsService';

export type PdfFitMode = 'custom' | 'width' | 'page';

export interface PdfHighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfPageCanvasProps {
  /** Either an already-open PDF.js proxy OR raw PDF bytes. */
  pdfDoc?: PDFDocumentProxy | null;
  pdfBytes?: Uint8Array | null;
  password?: string;
  pageNumber: number;
  scale?: number;
  fitMode?: PdfFitMode;
  rotationOffset?: number;
  maxWidthPx?: number;
  maxHeightPx?: number;
  className?: string;
  /** Optional overlay rendered directly over the rendered page bounds (e.g. signature placement). */
  overlay?: ReactNode;
  /** Optional normalized [0..1] highlight rectangles (e.g. search results). */
  highlightRects?: PdfHighlightRect[];
  /** Enable a transparent selectable text layer over the canvas so users can highlight & copy text. */
  selectableText?: boolean;
  onPageDimensions?: (dims: { width: number; height: number }) => void;
}

export function PdfPageCanvas({
  pdfDoc,
  pdfBytes,
  password,
  pageNumber,
  scale = 1,
  fitMode = 'width',
  rotationOffset = 0,
  maxWidthPx = 760,
  maxHeightPx = 640,
  className = '',
  overlay,
  highlightRects,
  selectableText = false,
  onPageDimensions,
}: PdfPageCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  const [textSpans, setTextSpans] = useState<PdfTextSpanOverlayItem[]>([]);
  const onDimsRef = useRef(onPageDimensions);

  useEffect(() => {
    onDimsRef.current = onPageDimensions;
  });

  useEffect(() => {
    if (!pdfDoc && !pdfBytes) return;

    let cancelled = false;
    const renderAbort = new AbortController();
    const cachedBytesRef = !pdfDoc && pdfBytes ? pdfBytes : null;
    let acquiredCache = false;

    const runRender = async () => {
      setRendering(true);
      setRenderError(null);

      try {
        let activeDoc = pdfDoc ?? null;
        if (!activeDoc && cachedBytesRef) {
          activeDoc = await acquireCachedPdfDocument(cachedBytesRef, password);
          acquiredCache = true;
        }
        if (cancelled || !activeDoc) return;

        const safePageNum = Math.max(1, Math.min(activeDoc.numPages, pageNumber));
        const page = await activeDoc.getPage(safePageNum);
        const totalRotation = (page.rotate + rotationOffset + 360) % 360;
        const baseViewport = page.getViewport({ scale: 1, rotation: totalRotation });
        page.cleanup();

        if (cancelled) return;

        let effectiveScale = scale;
        const containerWidth = containerRef.current?.clientWidth || maxWidthPx;
        const availableWidth = Math.max(240, Math.min(containerWidth - 16, maxWidthPx));

        if (fitMode === 'width') {
          effectiveScale = availableWidth / Math.max(1, baseViewport.width);
        } else if (fitMode === 'page') {
          const widthScale = availableWidth / Math.max(1, baseViewport.width);
          const heightScale = Math.max(240, maxHeightPx) / Math.max(1, baseViewport.height);
          effectiveScale = Math.min(widthScale, heightScale);
        }

        effectiveScale = Math.max(0.25, Math.min(3, effectiveScale));

        const canvas = canvasRef.current;
        if (!canvas) return;

        const rendered = await renderPdfPageToCanvas(
          activeDoc,
          safePageNum,
          canvas,
          effectiveScale,
          rotationOffset,
          { signal: renderAbort.signal },
        );

        if (!cancelled) {
          setDims(rendered);
          onDimsRef.current?.(rendered);
          if (selectableText) {
            try {
              const spans = await extractPageTextSpans(
                activeDoc,
                safePageNum,
                rendered.width,
                rendered.height,
                rotationOffset,
              );
              if (!cancelled) setTextSpans(spans);
            } catch {
              if (!cancelled) setTextSpans([]);
            }
          } else {
            setTextSpans([]);
          }
        }
      } catch (err) {
        if (!cancelled && !(err instanceof DOMException && err.name === 'AbortError')) {
          const msg = err instanceof Error ? err.message : 'Preview unavailable in this browser.';
          setRenderError(msg);
        }
      } finally {
        if (!cancelled) {
          setRendering(false);
        }
      }
    };

    void runRender();

    return () => {
      cancelled = true;
      renderAbort.abort();
      if (acquiredCache && cachedBytesRef) {
        releaseCachedPdfDocument(cachedBytesRef, password);
      }
    };
  }, [
    pdfDoc,
    pdfBytes,
    password,
    pageNumber,
    scale,
    fitMode,
    rotationOffset,
    maxWidthPx,
    maxHeightPx,
    selectableText,
  ]);

  return (
    <div
      ref={containerRef}
      className={`relative flex min-h-[220px] items-center justify-center overflow-auto rounded-lg border border-slate-200 bg-slate-100/80 p-3 dark:border-slate-800 dark:bg-slate-950/70 ${className}`}
    >
      {renderError ? (
        <div className="flex max-w-sm flex-col items-center py-8 text-center">
          <FileText className="h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
            Page {pageNumber} preview unavailable
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{renderError}</p>
        </div>
      ) : (
        <div
          className="relative inline-block bg-white shadow-sm ring-1 ring-slate-200 dark:ring-slate-700"
          style={dims ? { width: dims.width, height: dims.height } : undefined}
        >
          <canvas
            ref={canvasRef}
            aria-label={`Preview of PDF page ${pageNumber}`}
            className="block max-w-full"
          />

          {/* Search match highlights */}
          {highlightRects && highlightRects.length > 0 && (
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              {highlightRects.map((rect, idx) => (
                <div
                  key={`${rect.x}-${rect.y}-${idx}`}
                  className="absolute rounded-[2px] bg-amber-400/45 ring-1 ring-amber-500/80"
                  style={{
                    left: `${rect.x * 100}%`,
                    top: `${rect.y * 100}%`,
                    width: `${rect.width * 100}%`,
                    height: `${rect.height * 100}%`,
                  }}
                />
              ))}
            </div>
          )}

          {/* Optional selectable/copyable text layer */}
          {selectableText && textSpans.length > 0 && (
            <div
              aria-label={`Selectable text layer for page ${pageNumber}`}
              className="absolute inset-0 overflow-hidden select-text"
            >
              {textSpans.map((span, idx) => (
                <span
                  key={idx}
                  className="absolute leading-none whitespace-pre text-transparent selection:bg-indigo-500/35"
                  style={{
                    left: `${span.leftPercent}%`,
                    top: `${span.topPercent}%`,
                    width: `${span.widthPercent}%`,
                    height: `${span.heightPercent}%`,
                    fontSize: `${span.fontSizePx}px`,
                  }}
                >
                  {span.str}
                </span>
              ))}
            </div>
          )}

          {overlay && <div className="absolute inset-0">{overlay}</div>}
        </div>
      )}

      {rendering && (
        <div
          aria-live="polite"
          className="absolute inset-0 flex items-center justify-center bg-slate-900/10 backdrop-blur-[1px] dark:bg-slate-950/30"
        >
          <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" aria-hidden="true" />
            Rendering page {pageNumber}...
          </span>
        </div>
      )}
    </div>
  );
}
