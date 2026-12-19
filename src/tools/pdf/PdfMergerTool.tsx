import { ArrowDown, ArrowUp, FileText, GripVertical, Lock, Trash2, Unlock } from 'lucide-react';
import { useEffect, useState, type DragEvent } from 'react';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PdfOutputPreview } from '../../components/pdf/PdfOutputPreview';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import {
  createBlobOutput,
  formatFileSize,
  generateOutputFilename,
  readFileAsArrayBuffer,
} from '../../services/fileService';
import { inspectPdfSecurity, unlockPdfWithPassword } from '../../services/pdf/pdfCryptoService';
import { acquireCachedPdfDocument, releaseCachedPdfDocument } from '../../services/pdf/pdfJsCache';
import { renderPdfPageToDataUrl } from '../../services/pdf/pdfJsService';
import {
  getPdfPageCount,
  mergePdfs,
  type MergePageSizeNormalization,
} from '../../services/pdf/pdfManipulationService';
import { parseOrderedPageSelection } from '../../services/pdf/pdfPageRange';
import { MULTI_PDF_VALIDATION } from '../../services/pdf/pdfValidationPreset';
import type { ToolDefinition } from '../../types/tool';

interface PdfQueueMeta {
  pageCount: number | null;
  error?: string;
  thumbUrl?: string;
  lockedBytes?: Uint8Array;
  unlockedBytes?: Uint8Array;
  encryptionLabel?: string;
  canUnlockLocally?: boolean;
  unlockError?: string;
  isUnlocking?: boolean;
}

export default function PdfMergerTool({ tool }: { tool: ToolDefinition }) {
  const [fileMeta, setFileMeta] = useState<Record<string, PdfQueueMeta>>({});
  const [perFileRanges, setPerFileRanges] = useState<Record<string, string>>({});
  const [perFilePasswords, setPerFilePasswords] = useState<Record<string, string>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [insertBlankBetweenFiles, setInsertBlankBetweenFiles] = useState(false);
  const [padOddFilesToEven, setPadOddFilesToEven] = useState(false);
  const [addBookmarksFromFilenames, setAddBookmarksFromFilenames] = useState(true);
  const [normalizePageSize, setNormalizePageSize] = useState<MergePageSizeNormalization>('none');
  const [mergedPreviewBytes, setMergedPreviewBytes] = useState<Uint8Array | null>(null);
  const [mergedPageCount, setMergedPageCount] = useState(0);

  const lifecycle = useProcessingLifecycle({
    validation: MULTI_PDF_VALIDATION,
    multiple: true,
  });

  // Inspect page counts + generate first-page thumbnails for newly added PDFs
  useEffect(() => {
    let cancelled = false;
    const missing = lifecycle.files.filter((f) => !(f.id in fileMeta));
    if (missing.length === 0) return;

    const inspectAll = async () => {
      const updates: Record<string, PdfQueueMeta> = {};
      for (const item of missing) {
        try {
          const bytes = new Uint8Array(await readFileAsArrayBuffer(item.file));
          const count = await getPdfPageCount(bytes);
          let thumbUrl: string | undefined;
          try {
            const doc = await acquireCachedPdfDocument(bytes);
            try {
              const rendered = await renderPdfPageToDataUrl(doc, 1, {
                scale: 0.2,
                format: 'image/jpeg',
                quality: 0.7,
              });
              thumbUrl = rendered.dataUrl;
            } finally {
              releaseCachedPdfDocument(bytes);
            }
          } catch {
            // Keep icon fallback if preview cannot render
          }
          updates[item.id] = { pageCount: count, thumbUrl };
        } catch (err) {
          try {
            const bytes = new Uint8Array(await readFileAsArrayBuffer(item.file));
            const sec = await inspectPdfSecurity(bytes);
            if (sec.isEncrypted) {
              updates[item.id] = {
                pageCount: null,
                error: sec.canUnlockLocally
                  ? `Locked (${sec.encryptionLabel}). Enter password below to include.`
                  : sec.guidance,
                lockedBytes: sec.canUnlockLocally ? bytes : undefined,
                encryptionLabel: sec.encryptionLabel,
                canUnlockLocally: sec.canUnlockLocally,
              };
              continue;
            }
          } catch {
            // Fall through to default error message
          }
          updates[item.id] = {
            pageCount: null,
            error: err instanceof Error ? err.message : 'Unable to read PDF.',
          };
        }
      }
      if (!cancelled) {
        setFileMeta((prev) => ({ ...prev, ...updates }));
      }
    };

    void inspectAll();
    return () => {
      cancelled = true;
    };
  }, [lifecycle.files, fileMeta]);

  const handleUnlockQueuedFile = async (fileId: string) => {
    const meta = fileMeta[fileId];
    const pwd = perFilePasswords[fileId] ?? '';
    if (!meta?.lockedBytes || !pwd) return;

    setFileMeta((prev) => ({
      ...prev,
      [fileId]: { ...prev[fileId], isUnlocking: true, unlockError: undefined },
    }));

    try {
      const unlocked = await unlockPdfWithPassword(meta.lockedBytes, pwd);
      if (!unlocked.ok || !unlocked.bytes) {
        setFileMeta((prev) => ({
          ...prev,
          [fileId]: {
            ...prev[fileId],
            isUnlocking: false,
            unlockError: unlocked.message || 'Incorrect password.',
          },
        }));
        return;
      }

      const count = unlocked.pageCount ?? (await getPdfPageCount(unlocked.bytes));
      let thumbUrl: string | undefined;
      try {
        const doc = await acquireCachedPdfDocument(unlocked.bytes);
        try {
          const rendered = await renderPdfPageToDataUrl(doc, 1, {
            scale: 0.2,
            format: 'image/jpeg',
            quality: 0.7,
          });
          thumbUrl = rendered.dataUrl;
        } finally {
          releaseCachedPdfDocument(unlocked.bytes);
        }
      } catch {
        // Optional thumbnail
      }

      setFileMeta((prev) => ({
        ...prev,
        [fileId]: {
          pageCount: count,
          thumbUrl,
          unlockedBytes: unlocked.bytes,
          isUnlocking: false,
        },
      }));
      setPerFilePasswords((prev) => {
        const next = { ...prev };
        delete next[fileId];
        return next;
      });
    } catch (err) {
      setFileMeta((prev) => ({
        ...prev,
        [fileId]: {
          ...prev[fileId],
          isUnlocking: false,
          unlockError: err instanceof Error ? err.message : 'Unable to unlock PDF.',
        },
      }));
    }
  };

  const parsedRangesByFile = lifecycle.files.reduce<
    Record<string, { valid: boolean; pages?: number[]; error?: string }>
  >((acc, f) => {
    const raw = (perFileRanges[f.id] ?? '').trim();
    const count = fileMeta[f.id]?.pageCount;
    if (!raw || !count) {
      acc[f.id] = { valid: true };
    } else {
      acc[f.id] = parseOrderedPageSelection(raw, count);
    }
    return acc;
  }, {});

  const hasRangeError = Object.values(parsedRangesByFile).some((r) => !r.valid);

  const totalPagesKnown = lifecycle.files.reduce((sum, f) => {
    const range = parsedRangesByFile[f.id];
    if (range?.pages) return sum + range.pages.length;
    return sum + (fileMeta[f.id]?.pageCount ?? 0);
  }, 0);

  const hasUnreadableFile = lifecycle.files.some((f) => Boolean(fileMeta[f.id]?.error));

  const handleMerge = () => {
    if (lifecycle.files.length < 2 || hasUnreadableFile || hasRangeError) return;
    const filesSnapshot = [...lifecycle.files];
    const rangesSnapshot = { ...parsedRangesByFile };
    const metaSnapshot = { ...fileMeta };

    void lifecycle.startProcessing(async ({ reportProgress, signal }) => {
      const sources: Array<{ name: string; bytes: Uint8Array; pageNumbers?: number[] }> = [];
      for (const item of filesSnapshot) {
        const preUnlocked = metaSnapshot[item.id]?.unlockedBytes;
        const bytes = preUnlocked ?? new Uint8Array(await readFileAsArrayBuffer(item.file));
        sources.push({
          name: item.name,
          bytes,
          pageNumbers: rangesSnapshot[item.id]?.pages,
        });
      }

      const result = await mergePdfs(sources, reportProgress, signal, {
        insertBlankBetweenFiles,
        padOddFilesToEven,
        normalizePageSize,
        addBookmarksFromFilenames,
      });

      setMergedPreviewBytes(result.bytes);
      setMergedPageCount(result.pageCount);

      return [
        createBlobOutput(new Uint8Array(result.bytes), {
          label: 'Merged PDF',
          fileName: generateOutputFilename(filesSnapshot[0].name, 'merged', '.pdf'),
          mimeType: 'application/pdf',
          kind: 'file',
          metadata: {
            Pages: result.pageCount,
            'Source files': filesSnapshot.length,
            Bookmarks: addBookmarksFromFilenames ? 'Included' : 'None',
          },
        }),
      ];
    });
  };

  const handleReset = () => {
    lifecycle.resetWorkspace();
    setFileMeta({});
    setPerFileRanges({});
    setPerFilePasswords({});
    setMergedPreviewBytes(null);
    setMergedPageCount(0);
    setInsertBlankBetweenFiles(false);
    setPadOddFilesToEven(false);
    setNormalizePageSize('none');
    setAddBookmarksFromFilenames(true);
  };

  const handleDragStart = (index: number) => setDragIndex(index);
  const handleDragOver = (event: DragEvent<HTMLLIElement>) => event.preventDefault();
  const handleDrop = (event: DragEvent<HTMLLIElement>, targetIndex: number) => {
    event.preventDefault();
    if (dragIndex !== null && dragIndex !== targetIndex) {
      lifecycle.reorderFiles(dragIndex, targetIndex);
    }
    setDragIndex(null);
  };

  const inputPanel = (
    <div className="space-y-5">
      <FileUploader
        files={lifecycle.files}
        onFilesSelected={(incoming) => {
          setMergedPreviewBytes(null);
          void lifecycle.addFiles(incoming);
        }}
        onRemoveFile={(id) => {
          lifecycle.removeFile(id);
          setMergedPreviewBytes(null);
        }}
        onClearAll={handleReset}
        validationRules={MULTI_PDF_VALIDATION}
        validationErrors={lifecycle.validationErrors}
        validationWarnings={lifecycle.validationWarnings}
        multiple
        hideFileList
        isValidating={lifecycle.status === 'validating'}
        title="Drop two or more PDF files to merge"
        description="Drag files in the queue below to reorder, or specify page ranges per PDF."
      />

      {lifecycle.files.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Merge Order ({lifecycle.files.length} {lifecycle.files.length === 1 ? 'file' : 'files'})
            </h2>
            <div className="flex items-center gap-3">
              <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                {totalPagesKnown} total pages
              </span>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear all
              </button>
            </div>
          </div>

          <ol className="space-y-2.5">
            {lifecycle.files.map((item, idx) => {
              const meta = fileMeta[item.id];
              const rangeState = parsedRangesByFile[item.id];
              return (
                <li
                  key={item.id}
                  draggable
                  onDragStart={() => handleDragStart(idx)}
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, idx)}
                  onDragEnd={() => setDragIndex(null)}
                  className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex items-center gap-3">
                    <GripVertical
                      className="h-4 w-4 shrink-0 cursor-grab text-slate-400"
                      aria-hidden="true"
                    />
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-100 font-mono text-xs font-bold text-indigo-700 tabular-nums dark:bg-indigo-950 dark:text-indigo-300">
                      {idx + 1}
                    </span>
                    {meta?.thumbUrl ? (
                      <img
                        src={meta.thumbUrl}
                        alt={`First page of ${item.name}`}
                        className="h-11 w-9 shrink-0 rounded border border-slate-200 bg-white object-contain dark:border-slate-700"
                      />
                    ) : (
                      <FileText
                        className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400"
                        aria-hidden="true"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.name}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {formatFileSize(item.size)} ·{' '}
                        {meta?.error ? (
                          <span className="font-medium text-rose-600 dark:text-rose-400">
                            {meta.error}
                          </span>
                        ) : meta?.pageCount !== null && meta?.pageCount !== undefined ? (
                          `${meta.pageCount} ${meta.pageCount === 1 ? 'page' : 'pages'}`
                        ) : (
                          'Reading pages...'
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => lifecycle.reorderFiles(idx, idx - 1)}
                        aria-label={`Move ${item.name} up`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === lifecycle.files.length - 1}
                        onClick={() => lifecycle.reorderFiles(idx, idx + 1)}
                        aria-label={`Move ${item.name} down`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          lifecycle.removeFile(item.id);
                          setMergedPreviewBytes(null);
                        }}
                        aria-label={`Remove ${item.name}`}
                        className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Per-file inline password unlock when encrypted */}
                  {meta?.canUnlockLocally && (
                    <div className="space-y-1.5 rounded-md border border-amber-300 bg-amber-50/90 p-2.5 pl-9 dark:border-amber-800/60 dark:bg-amber-950/30">
                      <div className="flex flex-wrap items-center gap-2">
                        <Lock className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                        <input
                          type="password"
                          aria-label={`Password for ${item.name}`}
                          value={perFilePasswords[item.id] ?? ''}
                          onChange={(e) =>
                            setPerFilePasswords((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleUnlockQueuedFile(item.id);
                            }
                          }}
                          placeholder="Enter PDF password…"
                          className="min-w-[160px] flex-1 rounded border border-amber-300 bg-white px-2 py-1 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-amber-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          disabled={!perFilePasswords[item.id] || meta.isUnlocking}
                          onClick={() => void handleUnlockQueuedFile(item.id)}
                          className="inline-flex items-center gap-1 rounded bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          <Unlock className="h-3 w-3" aria-hidden="true" />
                          {meta.isUnlocking ? 'Unlocking…' : 'Unlock'}
                        </button>
                      </div>
                      {meta.unlockError && (
                        <p role="alert" className="text-[11px] font-medium text-rose-700 dark:text-rose-400">
                          {meta.unlockError}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Per-file optional page range input */}
                  {meta?.pageCount && meta.pageCount > 1 && (
                    <div className="flex flex-wrap items-center gap-2 pl-9">
                      <label
                        htmlFor={`merge-range-${item.id}`}
                        className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
                      >
                        Pages (optional):
                      </label>
                      <input
                        id={`merge-range-${item.id}`}
                        type="text"
                        value={perFileRanges[item.id] ?? ''}
                        onChange={(e) =>
                          setPerFileRanges((prev) => ({ ...prev, [item.id]: e.target.value }))
                        }
                        placeholder={`All (1-${meta.pageCount})`}
                        className="h-7 w-40 rounded border border-slate-300 bg-white px-2 font-mono text-[11px] text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      />
                      {rangeState && !rangeState.valid && rangeState.error && (
                        <span className="text-[11px] text-rose-600 dark:text-rose-400">
                          {rangeState.error}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}

      {mergedPreviewBytes && (
        <PdfOutputPreview
          bytes={mergedPreviewBytes}
          pageCount={mergedPageCount}
          title="Merged PDF Preview"
        />
      )}
    </div>
  );

  const configPanel = (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
          Merge Options
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          Combine PDFs locally with optional bookmarks, page-size normalization, and duplex padding.
        </p>
      </div>

      <div>
        <label
          htmlFor="merge-page-size"
          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
        >
          Page size normalization
        </label>
        <select
          id="merge-page-size"
          value={normalizePageSize}
          onChange={(e) => setNormalizePageSize(e.target.value as MergePageSizeNormalization)}
          className="mt-1 min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="none">Keep original page sizes (lossless)</option>
          <option value="a4">Fit all pages to A4 (portrait/landscape preserved)</option>
          <option value="letter">Fit all pages to US Letter</option>
        </select>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
        <input
          type="checkbox"
          checked={addBookmarksFromFilenames}
          onChange={(e) => setAddBookmarksFromFilenames(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-indigo-600"
        />
        <span>
          <strong className="text-slate-900 dark:text-slate-100">
            Auto-create PDF bookmarks from filenames
          </strong>
          <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
            Adds a clickable Table of Contents outline pointing to the start of each merged file.
          </span>
        </span>
      </label>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
        <input
          type="checkbox"
          checked={padOddFilesToEven}
          onChange={(e) => {
            setPadOddFilesToEven(e.target.checked);
            if (e.target.checked) setInsertBlankBetweenFiles(false);
          }}
          className="mt-0.5 h-4 w-4 accent-indigo-600"
        />
        <span>
          <strong className="text-slate-900 dark:text-slate-100">
            Duplex even-page padding
          </strong>
          <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
            Inserts a blank page only after odd-page PDFs so each document begins on a fresh front sheet.
          </span>
        </span>
      </label>

      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
        <input
          type="checkbox"
          checked={insertBlankBetweenFiles}
          onChange={(e) => {
            setInsertBlankBetweenFiles(e.target.checked);
            if (e.target.checked) setPadOddFilesToEven(false);
          }}
          className="mt-0.5 h-4 w-4 accent-indigo-600"
        />
        <span>
          <strong className="text-slate-900 dark:text-slate-100">
            Insert blank divider page between all files
          </strong>
          <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">
            Always adds one blank separator page between every merged document.
          </span>
        </span>
      </label>

      <dl className="space-y-2 border-t border-slate-200 pt-4 text-xs tabular-nums dark:border-slate-800">
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Queued PDFs</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">
            {lifecycle.files.length}
          </dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-slate-500 dark:text-slate-400">Combined pages</dt>
          <dd className="font-semibold text-slate-900 dark:text-slate-100">
            {totalPagesKnown}
          </dd>
        </div>
      </dl>

      {lifecycle.files.length === 1 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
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
      primaryActionDisabled={lifecycle.files.length < 2 || hasUnreadableFile || hasRangeError}
      supportsCancel
      supportsZipDownload={false}
      onPrimaryAction={handleMerge}
      onCancel={lifecycle.cancelProcessing}
      onRetry={handleMerge}
      onReset={handleReset}
      onRemoveOutput={lifecycle.removeOutput}
    />
  );
}
