import {
  ArrowDown,
  ArrowUp,
  FileText,
  GripVertical,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
  readFileAsArrayBuffer,
} from '../../services/fileService';
import { inspectPdfSecurity } from '../../services/pdf/pdfCryptoService';
import { mergePdfs } from '../../services/pdf/pdfManipulationService';
import { MULTI_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

export interface PdfToolProps {
  tool: ToolDefinition;
}

interface PdfPageMeta {
  pageCount: number | null;
  error: string | null;
}

export default function PdfMergerTool({ tool }: PdfToolProps) {
  const [pageMetaMap, setPageMetaMap] = useState<Record<string, PdfPageMeta>>({});
  const [outputName, setOutputName] = useState('merged-document.pdf');
  const [insertBlankBetweenFiles, setInsertBlankBetweenFiles] = useState(false);
  const [previewBytes, setPreviewBytes] = useState<Uint8Array | null>(null);
  const [previewPages, setPreviewPages] = useState(0);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const pointerDragRef = useRef<{ pointerId: number; fromIndex: number } | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: MULTI_PDF_VALIDATION,
    multiple: true,
    processor: async ({ files, reportProgress, signal }) => {
      const sources: Array<{ name: string; bytes: Uint8Array }> = [];
      for (let i = 0; i < files.length; i += 1) {
        const buffer = await readFileAsArrayBuffer(files[i].file);
        sources.push({ name: files[i].name, bytes: new Uint8Array(buffer) });
      }

      const merged = await mergePdfs(sources, reportProgress, signal, {
        insertBlankBetweenFiles,
      });
      setPreviewBytes(merged.bytes);
      setPreviewPages(merged.pageCount);

      const desiredName = outputName.trim()
        ? generateOutputFilename(outputName.trim(), '', '.pdf')
        : 'merged-document.pdf';

      return [
        createBlobOutput(new Uint8Array(merged.bytes), {
          label: 'Merged PDF',
          fileName: desiredName,
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: merged.pageCount,
            'Source files': files.length,
          },
        }),
      ];
    },
  });

  // Inspect page counts & encryption status for newly added PDFs
  useEffect(() => {
    let cancelled = false;
    const missing = lifecycle.files.filter((item) => !(item.id in pageMetaMap));
    if (missing.length === 0) return;

    const inspectMissing = async () => {
      for (const item of missing) {
        try {
          const buffer = await readFileAsArrayBuffer(item.file);
          const sec = await inspectPdfSecurity(new Uint8Array(buffer));
          if (!cancelled) {
            if (!sec.isValidPdf || sec.isZeroPage || sec.isEncrypted) {
              setPageMetaMap((prev) => ({
                ...prev,
                [item.id]: { pageCount: null, error: sec.guidance },
              }));
            } else {
              setPageMetaMap((prev) => ({
                ...prev,
                [item.id]: { pageCount: sec.pageCount, error: null },
              }));
            }
          }
        } catch (err) {
          if (!cancelled) {
            setPageMetaMap((prev) => ({
              ...prev,
              [item.id]: {
                pageCount: null,
                error: err instanceof Error ? err.message : 'Unable to read PDF pages.',
              },
            }));
          }
        }
      }
    };

    void inspectMissing();
    return () => {
      cancelled = true;
    };
  }, [lifecycle.files, pageMetaMap]);

  const totalCombinedPages = lifecycle.files.reduce(
    (sum, item) => sum + (pageMetaMap[item.id]?.pageCount ?? 0),
    0,
  );
  const hasFileReadErrors = lifecycle.files.some((item) => Boolean(pageMetaMap[item.id]?.error));
  const canMerge = lifecycle.files.length >= 2 && !hasFileReadErrors;

  const handleDragStart = (index: number) => setDragIndex(index);
  const handleDragOver = (event: DragEvent<HTMLLIElement>, index: number) => {
    event.preventDefault();
    setDragOverIndex(index);
  };
  const handleDrop = (event: DragEvent<HTMLLIElement>, targetIndex: number) => {
    event.preventDefault();
    if (dragIndex !== null && dragIndex !== targetIndex) {
      lifecycle.reorderFiles(dragIndex, targetIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };
  const handleDragEnd = () => {
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleGripPointerDown = (event: ReactPointerEvent<HTMLButtonElement>, index: number) => {
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore in non-supporting environments
    }
    pointerDragRef.current = { pointerId: event.pointerId, fromIndex: index };
    setDragIndex(index);
    setDragOverIndex(index);
  };

  const handleGripPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const active = pointerDragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (typeof document.elementFromPoint !== 'function') return;
    const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>(
      '[data-merge-queue-index]',
    );
    if (!row) return;
    const idx = Number.parseInt(row.dataset.mergeQueueIndex ?? '', 10);
    if (!Number.isNaN(idx) && idx >= 0 && idx < lifecycle.files.length) {
      setDragOverIndex(idx);
    }
  };

  const handleGripPointerUp = (event: ReactPointerEvent<HTMLButtonElement>, commit: boolean) => {
    const active = pointerDragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore in non-supporting environments
    }
    if (commit && dragOverIndex !== null && active.fromIndex !== dragOverIndex) {
      lifecycle.reorderFiles(active.fromIndex, dragOverIndex);
    }
    pointerDragRef.current = null;
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setPageMetaMap({});
    setPreviewBytes(null);
    setPreviewPages(0);
    setOutputName('merged-document.pdf');
    setInsertBlankBetweenFiles(false);
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={[]}
        onFilesSelected={lifecycle.addFiles}
        onRemoveFile={lifecycle.removeFile}
        onClearAll={lifecycle.clearFiles}
        validationRules={MULTI_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple
        isValidating={lifecycle.status === 'validating'}
        title="Add two or more PDF files to merge"
        description="Drop PDFs here or browse from your device. Everything stays locally in your browser."
      />

      {/* Custom Reorderable Merge Queue with Page Counts */}
      {lifecycle.files.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <p className="text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
              {lifecycle.files.length} {lifecycle.files.length === 1 ? 'PDF' : 'PDFs'} queued ·{' '}
              {totalCombinedPages} total {totalCombinedPages === 1 ? 'page' : 'pages'} ·{' '}
              {formatFileSize(lifecycle.files.reduce((s, f) => s + f.size, 0))}
            </p>
            <button
              type="button"
              onClick={() => {
                lifecycle.clearFiles();
                setPageMetaMap({});
                setPreviewBytes(null);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Clear all
            </button>
          </div>

          <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {lifecycle.files.map((item, index) => {
              const meta = pageMetaMap[item.id];
              const isDragTarget = dragOverIndex === index && dragIndex !== index;
              return (
                <li
                  key={item.id}
                  data-merge-queue-index={index}
                  draggable
                  onDragStart={() => handleDragStart(index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDrop={(e) => handleDrop(e, index)}
                  onDragEnd={handleDragEnd}
                  className={`flex items-center justify-between gap-2 px-3 py-3 transition-colors sm:gap-3 sm:px-4 ${
                    isDragTarget ? 'bg-indigo-50/70 dark:bg-indigo-950/40' : ''
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <button
                      type="button"
                      aria-label={`Drag to reorder ${item.name}`}
                      onPointerDown={(e) => handleGripPointerDown(e, index)}
                      onPointerMove={handleGripPointerMove}
                      onPointerUp={(e) => handleGripPointerUp(e, true)}
                      onPointerCancel={(e) => handleGripPointerUp(e, false)}
                      className="inline-flex min-h-11 min-w-9 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <GripVertical className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                      {index + 1}.
                    </span>
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {meta?.error ? (
                          <span className="text-rose-600 dark:text-rose-400">{meta.error}</span>
                        ) : meta && meta.pageCount !== null ? (
                          `${meta.pageCount} ${meta.pageCount === 1 ? 'page' : 'pages'} · ${item.formattedSize}`
                        ) : (
                          `Counting pages... · ${item.formattedSize}`
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => lifecycle.reorderFiles(index, index - 1)}
                      aria-label={`Move ${item.name} up`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={index === lifecycle.files.length - 1}
                      onClick={() => lifecycle.reorderFiles(index, index + 1)}
                      aria-label={`Move ${item.name} down`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                    >
                      <ArrowDown className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => lifecycle.removeFile(item.id)}
                      aria-label={`Remove ${item.name}`}
                      className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {previewBytes && lifecycle.outputs.length > 0 && (
        <PdfOutputPreview
          bytes={previewBytes}
          pageCount={previewPages}
          title="Merged PDF Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Merge Settings
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Drag files in the queue or use the arrow buttons to set exact page order before merging.
        </p>
      </div>

      <div>
        <label
          htmlFor="merge-output-filename"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Output filename
        </label>
        <input
          id="merge-output-filename"
          type="text"
          value={outputName}
          onChange={(e) => setOutputName(e.target.value)}
          placeholder="merged-document.pdf"
          className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
      </div>

      <label className="flex min-h-11 items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
        <input
          type="checkbox"
          checked={insertBlankBetweenFiles}
          onChange={(e) => setInsertBlankBetweenFiles(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-indigo-600"
        />
        <span>
          <strong className="block text-slate-900 dark:text-slate-100">Insert blank separator pages</strong>
          Adds one blank page between each merged PDF (helpful for double-sided printing).
        </span>
      </label>

      <dl className="space-y-2 border-t border-slate-200 pt-4 text-xs tabular-nums dark:border-slate-800">
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Selected PDFs</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">
            {lifecycle.files.length}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Resulting pages</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">
            {totalCombinedPages +
              (insertBlankBetweenFiles && lifecycle.files.length > 1
                ? lifecycle.files.length - 1
                : 0)}
          </dd>
        </div>
      </dl>

      {lifecycle.files.length === 1 && (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          Add at least one more PDF file to enable merging.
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
      primaryActionLabel="Merge PDFs"
      primaryActionDisabled={!canMerge}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={() => void lifecycle.startProcessing()}
      onCancel={lifecycle.cancelProcessing}
      onRetry={lifecycle.retryProcessing}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
