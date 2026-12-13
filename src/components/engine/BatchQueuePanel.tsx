import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Download,
  LoaderCircle,
  Play,
  RotateCcw,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import type { BatchQueueItem } from '../../hooks/useBatchProcessor';
import { formatFileSize } from '../../services/fileService';

export interface BatchQueuePanelProps {
  items: BatchQueueItem[];
  summary: {
    total: number;
    queued: number;
    processing: number;
    completed: number;
    failed: number;
    cancelled: number;
    overallPercent: number;
  };
  isRunning: boolean;
  isZipping?: boolean;
  batchError?: string | null;
  actionLabel?: string;
  zipLabel?: string;
  onRun: () => void;
  onRunAll?: () => void;
  onCancel: () => void;
  onCancelItem?: (id: string) => void;
  onRetryItem: (id: string) => void;
  onRetryFailed: () => void;
  onRemoveItem: (id: string) => void;
  onMoveItem?: (id: string, direction: -1 | 1) => void;
  onClearAll: () => void;
  onDownloadItem: (id: string) => void;
  onDownloadAllZip: () => void;
}

export function BatchQueuePanel({
  items,
  summary,
  isRunning,
  isZipping = false,
  batchError,
  actionLabel = 'Run Batch Queue',
  zipLabel = 'Download All (ZIP)',
  onRun,
  onRunAll,
  onCancel,
  onCancelItem,
  onRetryItem,
  onRetryFailed,
  onRemoveItem,
  onMoveItem,
  onClearAll,
  onDownloadItem,
  onDownloadAllZip,
}: BatchQueuePanelProps) {
  if (items.length === 0) return null;

  const hasPending = summary.queued > 0 || summary.failed > 0 || summary.cancelled > 0;
  const hasRetryable = summary.failed > 0 || summary.cancelled > 0;

  return (
    <section
      aria-label="Batch processing queue"
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
    >
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
            Batch Queue ({summary.total} {summary.total === 1 ? 'file' : 'files'})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {summary.completed} completed · {summary.queued} queued · {summary.failed} failed
            {summary.cancelled > 0 ? ` · ${summary.cancelled} cancelled` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRunning ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 whitespace-nowrap shrink-0"
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel Queue
            </button>
          ) : (
            <>
              {hasPending && (
                <button
                  type="button"
                  onClick={onRun}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-800 whitespace-nowrap shrink-0 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  {actionLabel}
                </button>
              )}
              {!hasPending && onRunAll && (
                <button
                  type="button"
                  onClick={onRunAll}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Re-run All
                </button>
              )}
              {hasRetryable && (
                <button
                  type="button"
                  onClick={onRetryFailed}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap shrink-0 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry Failed ({summary.failed + summary.cancelled})
                </button>
              )}
            </>
          )}

          {summary.completed > 0 && (
            <button
              type="button"
              disabled={isZipping || isRunning}
              onClick={onDownloadAllZip}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              {isZipping ? 'Packing ZIP...' : `${zipLabel} (${summary.completed})`}
            </button>
          )}

          <button
            type="button"
            disabled={isRunning}
            onClick={onClearAll}
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        </div>
      </div>

      {/* Overall Progress */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums dark:text-slate-300">
          <span>
            {isRunning
              ? `Processing batch (${summary.completed}/${summary.total} done)...`
              : summary.completed === summary.total
                ? 'All queued files completed.'
                : 'Queue ready'}
          </span>
          <span className="font-mono font-semibold">{summary.overallPercent}%</span>
        </div>
        <div
          role="progressbar"
          aria-label="Overall batch progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={summary.overallPercent}
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        >
          <div
            className="h-full bg-indigo-600 transition-all duration-200"
            style={{ width: `${summary.overallPercent}%` }}
          />
        </div>
      </div>

      {batchError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          {batchError}
        </div>
      )}

      {/* Per-File Table */}
      <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800">
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {items.map((item, index) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-xs"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                {item.status === 'completed' ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : item.status === 'processing' ? (
                  <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                ) : item.status === 'failed' ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                ) : (
                  <Clock className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                    {item.fileItem.name}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {formatFileSize(item.fileItem.size)}
                    {item.output ? ` → ${item.output.fileName} (${formatFileSize(item.output.sizeBytes)})` : ''}
                    {item.statusMessage && !item.error ? ` · ${item.statusMessage}` : ''}
                  </p>
                  {item.error && (
                    <p role="alert" className="mt-0.5 text-[11px] font-medium text-rose-700 dark:text-rose-300">
                      {item.error}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {onMoveItem && (
                  <div className="flex items-center">
                    <button type="button" disabled={isRunning || index === 0} onClick={() => onMoveItem(item.id, -1)} aria-label={"Move " + item.fileItem.name + " up"} className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"><ArrowUp className="h-3.5 w-3.5" aria-hidden="true" /></button>
                    <button type="button" disabled={isRunning || index === items.length - 1} onClick={() => onMoveItem(item.id, 1)} aria-label={"Move " + item.fileItem.name + " down"} className="inline-flex min-h-8 min-w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:text-slate-400 dark:hover:bg-slate-800"><ArrowDown className="h-3.5 w-3.5" aria-hidden="true" /></button>
                  </div>
                )}
                {item.status === 'processing' && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-semibold text-indigo-700 tabular-nums dark:text-indigo-300">
                      {item.progressPercent}%
                    </span>
                    {onCancelItem && (
                      <button
                        type="button"
                        onClick={() => onCancelItem(item.id)}
                        aria-label={`Cancel ${item.fileItem.name}`}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-rose-300 bg-rose-50 px-2 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                      >
                        <Square className="h-3 w-3" aria-hidden="true" />
                        Cancel
                      </button>
                    )}
                  </div>
                )}
                {item.status === 'completed' && item.output && (
                  <button
                    type="button"
                    onClick={() => onDownloadItem(item.id)}
                    aria-label={`Download ${item.output.fileName}`}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    Download
                  </button>
                )}
                {(item.status === 'failed' || item.status === 'cancelled') && !isRunning && (
                  <button
                    type="button"
                    onClick={() => onRetryItem(item.id)}
                    aria-label={`Retry ${item.fileItem.name}`}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  disabled={isRunning && item.status === 'processing'}
                  onClick={() => onRemoveItem(item.id)}
                  aria-label={`Remove ${item.fileItem.name}`}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-slate-800"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
