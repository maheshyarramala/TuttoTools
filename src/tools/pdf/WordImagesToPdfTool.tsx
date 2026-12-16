import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileText,
  GripVertical,
  Image as ImageIcon,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { SendToToolMenu, ToolWorkspace } from '../../components/engine';
import type { ToolWorkspaceProps } from '../../types/tool';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { downloadBlob, formatFileSize } from '../../services/fileService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import {
  convertWordAndImagesToPdf,
  detectQueueItemKind,
  type PdfImageFitMode,
  type PdfMarginPreset,
  type PdfPageSizeId,
  type WordOrImageQueueItem,
} from '../../services/documents/wordImagesToPdfService';

const WordImagesToPdfTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {

  const [queue, setQueue] = useState<WordOrImageQueueItem[]>([]);
  const [pageSize, setPageSize] = useState<PdfPageSizeId>('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [margin, setMargin] = useState<PdfMarginPreset>('normal');
  const [imageFit, setImageFit] = useState<PdfImageFitMode>('contain');
  const [imagesPerPage, setImagesPerPage] = useState<1 | 2 | 4>(1);
  const [imageQuality, setImageQuality] = useState<number>(88);
  const [fontSize, setFontSize] = useState<number>(11);
  const [includePageNumbers, setIncludePageNumbers] = useState<boolean>(true);
  const [documentTitle, setDocumentTitle] = useState<string>('');

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPages, setPreviewPages] = useState<number>(0);

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isConverting, setIsConverting] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ percent: number; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const createdUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      urls.clear();
    };
  }, []);

  const addFilesToQueue = useCallback((files: FileList | File[]) => {
    setError(null);
    setStatusMessage(null);
    const list = Array.from(files);
    const nextItems: WordOrImageQueueItem[] = [];
    const rejected: string[] = [];

    for (const file of list) {
      if (file.size === 0) {
        rejected.push(`${file.name} (empty file)`);
        continue;
      }
      if (file.size > 40 * 1024 * 1024) {
        rejected.push(`${file.name} (exceeds 40 MB limit)`);
        continue;
      }
      const kind = detectQueueItemKind(file);
      if (!kind) {
        rejected.push(`${file.name} (unsupported format — use .docx, PNG/JPG/WebP, or .txt/.md)`);
        continue;
      }
      let previewUrl: string | undefined;
      if (kind === 'image') {
        previewUrl = URL.createObjectURL(file);
        createdUrlsRef.current.add(previewUrl);
      }
      nextItems.push({
        id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        kind,
        name: file.name,
        sizeBytes: file.size,
        rotation: 0,
        previewUrl,
      });
    }

    if (nextItems.length > 0) {
      setQueue((prev) => [...prev, ...nextItems]);
    }
    if (rejected.length > 0) {
      setError(`Skipped ${rejected.length} file(s): ${rejected.join('; ')}`);
    }
  }, []);

  // Support Ctrl+V pasting screenshots/images straight into the queue
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? []);
      if (files.length > 0) {
        addFilesToQueue(files);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFilesToQueue]);

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (handoff) {
      queueMicrotask(() => addFilesToQueue([handoff.file]));
    }
  }, [tool.slug, addFilesToQueue]);

  const handleMoveItem = (index: number, delta: -1 | 1) => {
    setQueue((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[target];
      copy[target] = temp;
      return copy;
    });
  };

  const handleReorderDrag = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setQueue((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleRotateImage = (id: string) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, rotation: (((item.rotation + 90) % 360) as 0 | 90 | 180 | 270) }
          : item,
      ),
    );
  };

  const handleRemoveItem = (id: string) => {
    setQueue((prev) => {
      const found = prev.find((i) => i.id === id);
      if (found?.previewUrl && createdUrlsRef.current.has(found.previewUrl)) {
        URL.revokeObjectURL(found.previewUrl);
        createdUrlsRef.current.delete(found.previewUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
  };

  const handleClearAll = () => {
    for (const u of createdUrlsRef.current) {
      URL.revokeObjectURL(u);
    }
    createdUrlsRef.current.clear();
    setQueue([]);
    setPreviewBytes(null);
    setPreviewPages(0);
    setError(null);
    setStatusMessage(null);
  };

  const handleConvertToPdf = async () => {
    if (queue.length === 0) return;
    setIsConverting(true);
    setError(null);
    setStatusMessage(null);
    setProgress({ percent: 4, message: 'Starting local PDF conversion…' });

    try {
      const result = await convertWordAndImagesToPdf(queue, {
        pageSize,
        orientation,
        margin,
        imageFit,
        imageQuality: imageQuality / 100,
        imagesPerPage,
        fontSize,
        includePageNumbers,
        documentTitle,
        onProgress: (percent, message) => setProgress({ percent, message }),
      });
      setPreviewBytes(result.bytes);
      setPreviewPages(result.pageCount);
      downloadBlob(result.blob, result.fileName);
      setStatusMessage(
        `Downloaded ${result.fileName} (${result.pageCount} ${result.pageCount === 1 ? 'page' : 'pages'} · ${formatFileSize(result.sizeBytes)}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to convert files to PDF.');
    } finally {
      setIsConverting(false);
      setProgress(null);
    }
  };

  const hasImages = queue.some((item) => item.kind === 'image');

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            addFilesToQueue(e.dataTransfer.files);
          }
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          aria-label="Upload Word documents, images, or text files"
          accept=".docx,.png,.jpg,.jpeg,.webp,.gif,.bmp,.txt,.md,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) addFilesToQueue(e.target.files);
            e.target.value = '';
          }}
        />
        <div className="mx-auto flex max-w-xl flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-300">
            <FileText className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Drop Word (.docx), Images (PNG, JPG, WebP), or Text files here — or press Ctrl+V to paste screenshots
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Combine documents and photos into a single print-ready PDF locally on your device, with drag-and-drop ordering and 1-up/2-up/4-up photo sheets.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Add Word / Image Files</span>
            </button>
            {queue.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {progress && (
        <div
          role="status"
          className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 dark:border-blue-900/60 dark:bg-blue-950/30"
        >
          <div className="flex items-center justify-between text-xs font-medium text-blue-800 dark:text-blue-200">
            <span>{progress.message}</span>
            <span className="font-mono tabular-nums">{progress.percent}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-blue-200 dark:bg-blue-900/60">
            <div
              className="h-full rounded-full bg-blue-600 transition-all"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {statusMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Document &amp; Image Queue ({queue.length})
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Drag rows or use arrows to reorder
            </span>
          </div>

          {queue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              No files added yet. Upload a <strong>.docx</strong> Word file, multiple photos
              (JPG/PNG/WebP), or paste screenshots with <kbd className="rounded bg-slate-100 px-1 font-mono dark:bg-slate-800">Ctrl+V</kbd>.
            </div>
          ) : (
            <div className="space-y-2">
              {queue.map((item, idx) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverIndex(idx);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIndex !== null) handleReorderDrag(dragIndex, idx);
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  onDragEnd={() => {
                    setDragIndex(null);
                    setDragOverIndex(null);
                  }}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-2.5 transition-colors ${
                    dragOverIndex === idx && dragIndex !== idx
                      ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/40'
                      : 'border-slate-200 bg-slate-50/70 dark:border-slate-700/80 dark:bg-slate-800/50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <GripVertical
                      className="h-4 w-4 shrink-0 cursor-grab text-slate-400"
                      aria-hidden="true"
                    />
                    {item.previewUrl ? (
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                        style={{ transform: `rotate(${item.rotation}deg)` }}
                      />
                    ) : (
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                        <FileText className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {idx + 1}. {item.name}
                      </p>
                      <p className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="uppercase">{item.kind}</span>
                        <span>·</span>
                        <span>{formatFileSize(item.sizeBytes)}</span>
                        {item.kind === 'image' && item.rotation > 0 && (
                          <>
                            <span>·</span>
                            <span>{item.rotation}°</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {item.kind === 'image' && (
                      <button
                        type="button"
                        aria-label={`Rotate ${item.name}`}
                        title="Rotate 90°"
                        onClick={() => handleRotateImage(item.id)}
                        className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      aria-label={`Move ${item.name} up`}
                      onClick={() => handleMoveItem(idx, -1)}
                      className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === queue.length - 1}
                      aria-label={`Move ${item.name} down`}
                      onClick={() => handleMoveItem(idx, 1)}
                      className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${item.name}`}
                      onClick={() => handleRemoveItem(item.id)}
                      className="rounded-md border border-slate-200 bg-white p-1.5 text-red-500 hover:bg-red-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
            <ImageIcon className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              PDF Output Settings
            </h2>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              PDF Document Title (Optional)
            </span>
            <input
              type="text"
              aria-label="PDF document title"
              value={documentTitle}
              onChange={(e) => setDocumentTitle(e.target.value)}
              placeholder="e.g. Project Proposal 2026"
              className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-950"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Page Size</span>
              <select
                aria-label="PDF page size"
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as PdfPageSizeId)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="a4">A4 (Standard)</option>
                <option value="letter">US Letter</option>
                <option value="legal">US Legal</option>
                <option value="fit-image">Fit to Image Size</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Orientation</span>
              <select
                aria-label="PDF orientation"
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Page Margins</span>
              <select
                aria-label="PDF margins"
                value={margin}
                onChange={(e) => setMargin(e.target.value as PdfMarginPreset)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="none">None (0 pt)</option>
                <option value="small">Small (24 pt)</option>
                <option value="normal">Normal (44 pt)</option>
                <option value="wide">Wide (68 pt)</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Image Scaling</span>
              <select
                aria-label="Image fit mode"
                value={imageFit}
                onChange={(e) => setImageFit(e.target.value as PdfImageFitMode)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="contain">Fit Inside Page</option>
                <option value="fill-width">Fill Page Width</option>
                <option value="original">Keep Original Size</option>
              </select>
            </label>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50">
            <div>
              <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Photo Sheet Layout (for consecutive images)
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {([1, 2, 4] as const).map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setImagesPerPage(count)}
                    className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                      imagesPerPage === count
                        ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-400 dark:bg-blue-950/50 dark:text-blue-200'
                        : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    {count === 1 ? '1 / page' : `${count}-up grid`}
                  </button>
                ))}
              </div>
            </div>

            {hasImages && (
              <label className="block space-y-1 text-xs">
                <span className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
                  <span>Photo Compression Quality</span>
                  <span className="font-mono tabular-nums">
                    {imageQuality === 100 ? 'Original' : `${imageQuality}%`}
                  </span>
                </span>
                <input
                  type="range"
                  aria-label="Image quality"
                  min={55}
                  max={100}
                  step={5}
                  value={imageQuality}
                  onChange={(e) => setImageQuality(Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
            )}
          </div>

          <label className="block space-y-1 text-xs">
            <span className="flex justify-between font-medium text-slate-700 dark:text-slate-300">
              <span>Word / Text Font Size</span>
              <span className="font-mono tabular-nums">{fontSize} pt</span>
            </span>
            <input
              type="range"
              aria-label="Word document font size"
              min={9}
              max={16}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={includePageNumbers}
              onChange={(e) => setIncludePageNumbers(e.target.checked)}
              className="h-4 w-4 rounded accent-blue-600"
            />
            <span>Add subtle page numbers (1 / N) in footer</span>
          </label>

          <button
            type="button"
            disabled={queue.length === 0 || isConverting}
            onClick={() => void handleConvertToPdf()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            <span>{isConverting ? 'Building PDF…' : 'Convert & Download PDF'}</span>
          </button>
        </div>
      </div>

      {previewBytes && previewPages > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Continue working with this PDF ({previewPages} {previewPages === 1 ? 'page' : 'pages'}):
            </span>
            <SendToToolMenu
              getFilePayload={() => {
                if (!previewBytes) return null;
                const copy = new Uint8Array(previewBytes);
                return {
                  blob: new Blob([copy], { type: 'application/pdf' }),
                  fileName: `${documentTitle.trim() || 'converted-document'}.pdf`,
                  mimeType: 'application/pdf',
                };
              }}
              mimeType="application/pdf"
              fileName={`${documentTitle.trim() || 'converted-document'}.pdf`}
              currentSlug={tool.slug}
              inlineCount={3}
              compact
            />
          </div>
          <PdfOutputPreview
            bytes={previewBytes}
            pageCount={previewPages}
            title="Generated PDF Preview"
          />
        </div>
      )}
        </div>
      }
    />
  );
};

export default WordImagesToPdfTool;
