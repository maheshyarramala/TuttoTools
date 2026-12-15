import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CopyPlus,
  FilePlus2,
  FileText,
  GripVertical,
  RotateCcw,
  RotateCw,
  Scissors,
  Trash2,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  acquireCachedPdfDocument,
  releaseCachedPdfDocument,
} from '../../services/pdf/pdfJsCache';
import { renderPdfPageToDataUrl, yieldToMainThread } from '../../services/pdf/pdfJsService';

export interface PdfThumbnailItem {
  id: string;
  kind?: 'source' | 'blank' | 'external';
  sourcePageNumber: number;
  externalDocName?: string;
  rotationDelta?: number;
  selected?: boolean;
}

export interface PdfThumbnailGridProps {
  pdfDoc?: PDFDocumentProxy | null;
  pdfBytes?: Uint8Array | null;
  password?: string;
  items: PdfThumbnailItem[];
  selectable?: boolean;
  rotatable?: boolean;
  reorderable?: boolean;
  duplicatable?: boolean;
  deletable?: boolean;
  compact?: boolean;
  activeItemId?: string;
  activePageNumber?: number;
  /** Optional visual split-cut markers between pages (1-based page numbers after which a cut occurs). */
  showCutButtons?: boolean;
  cutAfterPages?: number[];
  onToggleCutAfterPage?: (pageNumber: number) => void;
  /** Optional legacy cap; defaults to rendering all visible pages lazily via IntersectionObserver. */
  maxThumbnailsToRender?: number;
  onToggleSelect?: (itemId: string) => void;
  onRotateItem?: (itemId: string, deltaDegrees: number) => void;
  onReorderItems?: (fromIndex: number, toIndex: number) => void;
  onDuplicateItem?: (itemId: string) => void;
  onDeleteItem?: (itemId: string) => void;
  onPageClick?: (sourcePageNumber: number, itemIndex?: number) => void;
}

export function PdfThumbnailGrid({
  pdfDoc,
  pdfBytes,
  password,
  items,
  selectable = false,
  rotatable = false,
  reorderable = false,
  duplicatable = false,
  deletable = false,
  compact = false,
  activeItemId,
  activePageNumber,
  showCutButtons = false,
  cutAfterPages,
  onToggleCutAfterPage,
  maxThumbnailsToRender = 500,
  onToggleSelect,
  onRotateItem,
  onReorderItems,
  onDuplicateItem,
  onDeleteItem,
  onPageClick,
}: PdfThumbnailGridProps) {
  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const pointerDragRef = useRef<{ pointerId: number; fromIndex: number } | null>(null);

  // Lazy-render queue driven by IntersectionObserver so 500+ page PDFs render smoothly without blocking
  const activeDocRef = useRef<PDFDocumentProxy | null>(null);
  const renderedSetRef = useRef<Set<number>>(new Set());
  const queuedSetRef = useRef<Set<number>>(new Set());
  const queueRef = useRef<number[]>([]);
  const pumpingRef = useRef(false);
  const unmountedRef = useRef(false);
  const cardNodesRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const observerRef = useRef<IntersectionObserver | null>(null);

  const pumpQueue = useCallback(async () => {
    if (pumpingRef.current) return;
    pumpingRef.current = true;
    try {
      while (queueRef.current.length > 0 && !unmountedRef.current) {
        const doc = activeDocRef.current;
        if (!doc) break;
        const pageNum = queueRef.current.shift()!;
        queuedSetRef.current.delete(pageNum);
        if (renderedSetRef.current.has(pageNum)) continue;
        if (pageNum < 1 || pageNum > doc.numPages || pageNum > maxThumbnailsToRender) continue;

        renderedSetRef.current.add(pageNum);
        try {
          const { dataUrl } = await renderPdfPageToDataUrl(doc, pageNum, {
            scale: compact ? 0.28 : 0.36,
            format: 'image/jpeg',
            quality: 0.72,
          });
          if (!unmountedRef.current && activeDocRef.current === doc) {
            setThumbnails((prev) => ({ ...prev, [pageNum]: dataUrl }));
          }
        } catch {
          // Leave fallback placeholder if page cannot render
        }
        await yieldToMainThread();
      }
    } finally {
      pumpingRef.current = false;
    }
  }, [compact, maxThumbnailsToRender]);

  const enqueuePage = useCallback(
    (pageNum: number) => {
      if (
        pageNum < 1 ||
        pageNum > maxThumbnailsToRender ||
        renderedSetRef.current.has(pageNum) ||
        queuedSetRef.current.has(pageNum)
      ) {
        return;
      }
      queuedSetRef.current.add(pageNum);
      queueRef.current.push(pageNum);
      if (activeDocRef.current) {
        void pumpQueue();
      }
    },
    [maxThumbnailsToRender, pumpQueue],
  );

  // Acquire cached PDF.js doc and eagerly enqueue initial visible pages
  useEffect(() => {
    const queuedSet = queuedSetRef.current;
    unmountedRef.current = false;
    renderedSetRef.current.clear();
    queuedSet.clear();
    queueRef.current = [];
    activeDocRef.current = null;

    if (!pdfDoc && !pdfBytes) {
      return;
    }

    let cancelled = false;
    const cachedBytesRef = !pdfDoc && pdfBytes ? pdfBytes : null;
    let acquiredCache = false;

    const initDoc = async () => {
      setThumbnails({});
      try {
        let doc = pdfDoc ?? null;
        if (!doc && cachedBytesRef) {
          doc = await acquireCachedPdfDocument(cachedBytesRef, password);
          acquiredCache = true;
        }
        if (cancelled || !doc) return;
        activeDocRef.current = doc;

        // Immediately queue the first 16 pages so above-the-fold renders with zero delay
        const initialCount = Math.min(doc.numPages, 16, maxThumbnailsToRender);
        for (let p = 1; p <= initialCount; p += 1) {
          enqueuePage(p);
        }
        void pumpQueue();
      } catch {
        // Fallback placeholders remain visible without crashing
      }
    };

    void initDoc();

    return () => {
      cancelled = true;
      unmountedRef.current = true;
      activeDocRef.current = null;
      queueRef.current = [];
      queuedSet.clear();
      if (acquiredCache && cachedBytesRef) {
        releaseCachedPdfDocument(cachedBytesRef, password);
      }
    };
  }, [pdfDoc, pdfBytes, password, maxThumbnailsToRender, enqueuePage, pumpQueue]);

  // Attach IntersectionObserver for lazy thumbnail rendering beyond initial fold
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      // Fallback for jsdom / older environments: queue up to 24 pages
      for (const item of items.slice(0, 24)) {
        if ((item.kind ?? 'source') === 'source') enqueuePage(item.sourcePageNumber);
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const rawPage = Number.parseInt(
            (entry.target as HTMLElement).dataset.pdfSourcePage ?? '',
            10,
          );
          if (!Number.isNaN(rawPage) && rawPage >= 1) {
            enqueuePage(rawPage);
          }
        }
      },
      { rootMargin: '260px 0px' },
    );
    observerRef.current = observer;

    for (const node of cardNodesRef.current.values()) {
      observer.observe(node);
    }

    return () => {
      observer.disconnect();
      observerRef.current = null;
    };
  }, [items, enqueuePage]);

  // Desktop HTML5 drag-and-drop handlers
  const handleDragStart = (index: number) => {
    if (!reorderable) return;
    setDragIndex(index);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>, index: number) => {
    if (!reorderable) return;
    event.preventDefault();
    setDragOverIndex(index);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, targetIndex: number) => {
    if (!reorderable) return;
    event.preventDefault();
    if (dragIndex !== null && dragIndex !== targetIndex) {
      onReorderItems?.(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  // Touch & Pointer drag-and-drop on dedicated drag handles
  const handleHandlePointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (!reorderable) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore in jsdom
    }
    pointerDragRef.current = { pointerId: event.pointerId, fromIndex: index };
    setDragIndex(index);
    setDragOverIndex(index);
  };

  const handleHandlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const active = pointerDragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    event.preventDefault();
    if (typeof document.elementFromPoint !== 'function') return;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const card = hit?.closest<HTMLElement>('[data-pdf-thumb-index]');
    if (!card) return;
    const rawIdx = Number.parseInt(card.dataset.pdfThumbIndex ?? '', 10);
    if (!Number.isNaN(rawIdx) && rawIdx >= 0 && rawIdx < items.length) {
      setDragOverIndex(rawIdx);
    }
  };

  const finishPointerDrag = (event: ReactPointerEvent<HTMLButtonElement>, commit: boolean) => {
    const active = pointerDragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore
    }
    if (commit && dragOverIndex !== null && active.fromIndex !== dragOverIndex) {
      onReorderItems?.(active.fromIndex, dragOverIndex);
    }
    pointerDragRef.current = null;
    setDragIndex(null);
    setDragOverIndex(null);
  };

  if (items.length === 0) {
    return null;
  }

  const cutSet = new Set(cutAfterPages ?? []);

  return (
    <div
      className={
        compact
          ? 'grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1'
          : 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4'
      }
    >
      {items.map((item, index) => {
        const kind = item.kind ?? 'source';
        const thumbUrl = kind === 'source' ? thumbnails[item.sourcePageNumber] : undefined;
        const rotation = ((item.rotationDelta ?? 0) % 360 + 360) % 360;
        const isSelected = Boolean(item.selected);
        const isActive = activeItemId
          ? activeItemId === item.id
          : kind === 'source' && activePageNumber === item.sourcePageNumber;
        const isDragOver = dragOverIndex === index && dragIndex !== index;
        const isDragging = dragIndex === index;
        const hasCutAfter = showCutButtons && cutSet.has(item.sourcePageNumber);

        const pageTitle =
          kind === 'blank'
            ? `Blank #${index + 1}`
            : kind === 'external'
              ? `Ext p.${item.sourcePageNumber}`
              : `Page ${item.sourcePageNumber}`;

        return (
          <div
            key={item.id}
            ref={(el) => {
              if (el && kind === 'source') {
                cardNodesRef.current.set(index, el);
                observerRef.current?.observe(el);
              } else {
                const prev = cardNodesRef.current.get(index);
                if (prev) observerRef.current?.unobserve(prev);
                cardNodesRef.current.delete(index);
              }
            }}
            data-pdf-thumb-index={index}
            data-pdf-source-page={kind === 'source' ? item.sourcePageNumber : undefined}
            draggable={reorderable}
            onDragStart={() => handleDragStart(index)}
            onDragOver={(e) => handleDragOver(e, index)}
            onDrop={(e) => handleDrop(e, index)}
            onDragEnd={handleDragEnd}
            className={`group relative flex flex-col rounded-xl border bg-white p-2 transition-all dark:bg-slate-900/80 ${
              isDragging
                ? 'scale-[0.98] border-indigo-500 opacity-75 shadow-md'
                : isDragOver
                  ? 'border-indigo-500 ring-2 ring-indigo-500/40'
                  : isSelected || isActive
                    ? 'border-indigo-600 ring-1 ring-indigo-600/30 dark:border-indigo-400'
                    : hasCutAfter
                      ? 'border-r-4 border-slate-200 border-r-rose-500 dark:border-slate-800 dark:border-r-rose-500'
                      : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
            }`}
          >
            {/* Card Header */}
            <div className="mb-1.5 flex items-center justify-between gap-1 text-xs">
              <div className="flex min-w-0 items-center gap-1">
                {reorderable && (
                  <button
                    type="button"
                    aria-label={`Drag to reorder ${pageTitle}`}
                    onPointerDown={(e) => handleHandlePointerDown(e, index)}
                    onPointerMove={handleHandlePointerMove}
                    onPointerUp={(e) => finishPointerDrag(e, true)}
                    onPointerCancel={(e) => finishPointerDrag(e, false)}
                    className="inline-flex min-h-9 min-w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <GripVertical className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
                <span className="truncate font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                  {pageTitle}
                  {reorderable && (kind !== 'source' || index + 1 !== item.sourcePageNumber) && (
                    <span className="ml-1 font-normal text-indigo-600 dark:text-indigo-400">
                      (#{index + 1})
                    </span>
                  )}
                </span>
              </div>

              {rotation !== 0 && (
                <span className="shrink-0 font-mono text-[11px] font-semibold text-indigo-700 tabular-nums dark:text-indigo-400">
                  +{rotation}°
                </span>
              )}
            </div>

            {/* Thumbnail Preview Button */}
            <button
              type="button"
              onClick={() => {
                if (selectable && !onPageClick) onToggleSelect?.(item.id);
                else if (onPageClick) onPageClick(item.sourcePageNumber, index);
                else if (selectable) onToggleSelect?.(item.id);
              }}
              aria-pressed={selectable && !onPageClick ? isSelected : undefined}
              aria-label={
                selectable && !onPageClick
                  ? `${isSelected ? 'Deselect' : 'Select'} ${pageTitle}`
                  : `View ${pageTitle}`
              }
              className="relative flex aspect-[3/4] w-full items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-800 dark:bg-slate-950"
            >
              {kind === 'blank' ? (
                <div className="flex flex-col items-center justify-center px-2 text-center text-slate-500">
                  <FilePlus2 className="h-6 w-6 text-indigo-500" aria-hidden="true" />
                  <span className="mt-1 text-[11px] font-medium">Blank A4</span>
                </div>
              ) : kind === 'external' ? (
                <div
                  className="flex flex-col items-center justify-center px-2 text-center text-emerald-700 dark:text-emerald-300"
                  style={rotation !== 0 ? { transform: `rotate(${rotation}deg)` } : undefined}
                >
                  <FileText className="h-6 w-6" aria-hidden="true" />
                  <span className="mt-1 line-clamp-2 text-[10px] font-semibold">
                    {item.externalDocName ?? 'Inserted PDF'}
                  </span>
                  <span className="text-[10px] opacity-80">Page {item.sourcePageNumber}</span>
                </div>
              ) : thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt={`Thumbnail of page ${item.sourcePageNumber}`}
                  className="max-h-full max-w-full rounded object-contain transition-transform duration-150"
                  style={rotation !== 0 ? { transform: `rotate(${rotation}deg)` } : undefined}
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400">
                  <FileText className="h-7 w-7" aria-hidden="true" />
                  <span className="mt-1 text-[11px] tabular-nums">Page {item.sourcePageNumber}</span>
                </div>
              )}

              {selectable && !onPageClick && (
                <span
                  aria-hidden="true"
                  className={`absolute top-2 right-2 flex h-5 w-5 items-center justify-center rounded border text-xs transition-colors ${
                    isSelected
                      ? 'border-indigo-700 bg-indigo-700 text-white dark:border-indigo-500 dark:bg-indigo-500'
                      : 'border-slate-300 bg-white/90 text-transparent dark:border-slate-600 dark:bg-slate-900/90'
                  }`}
                >
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
            </button>

            {/* Optional Visual Scissors Cut Button (used in PDF Splitter) */}
            {showCutButtons && index < items.length - 1 && (
              <button
                type="button"
                onClick={() => onToggleCutAfterPage?.(item.sourcePageNumber)}
                aria-pressed={hasCutAfter}
                aria-label={`${hasCutAfter ? 'Remove' : 'Add'} split cut after page ${item.sourcePageNumber}`}
                className={`mt-1.5 inline-flex min-h-8 w-full items-center justify-center gap-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                  hasCutAfter
                    ? 'border-rose-500 bg-rose-600 text-white'
                    : 'border-dashed border-slate-300 bg-slate-50 text-slate-600 hover:border-rose-400 hover:text-rose-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400'
                }`}
              >
                <Scissors className="h-3 w-3" aria-hidden="true" />
                {hasCutAfter ? 'Split Here' : 'Cut After'}
              </button>
            )}

            {/* Separate Selection Toggle when BOTH clickable preview and multi-select are enabled */}
            {selectable && onPageClick && (
              <button
                type="button"
                aria-pressed={isSelected}
                aria-label={`${isSelected ? 'Deselect' : 'Select'} ${pageTitle}`}
                onClick={() => onToggleSelect?.(item.id)}
                className={`mt-1.5 inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                  isSelected
                    ? 'border-indigo-600 bg-indigo-600 text-white dark:border-indigo-500 dark:bg-indigo-500'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                }`}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {isSelected ? 'Selected' : 'Select'}
              </button>
            )}

            {/* Optional Action Controls */}
            {(rotatable || reorderable || duplicatable || deletable) && (
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 border-t border-slate-100 pt-1.5 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-0.5">
                  {reorderable && (
                    <>
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onReorderItems?.(index, index - 1)}
                        aria-label={`Move ${pageTitle} earlier`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={index === items.length - 1}
                        onClick={() => onReorderItems?.(index, index + 1)}
                        aria-label={`Move ${pageTitle} later`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                  {rotatable && kind !== 'blank' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onRotateItem?.(item.id, -90)}
                        aria-label={`Rotate ${pageTitle} 90 degrees counter-clockwise`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotateItem?.(item.id, 90)}
                        aria-label={`Rotate ${pageTitle} 90 degrees clockwise`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                  {duplicatable && (
                    <button
                      type="button"
                      onClick={() => onDuplicateItem?.(item.id)}
                      aria-label={`Duplicate ${pageTitle}`}
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-indigo-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-indigo-300"
                    >
                      <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {deletable && (
                  <button
                    type="button"
                    disabled={items.length <= 1}
                    onClick={() => onDeleteItem?.(item.id)}
                    aria-label={`Delete ${pageTitle}`}
                    className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
