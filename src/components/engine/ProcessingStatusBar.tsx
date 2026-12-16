import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Square,
  XCircle,
} from 'lucide-react';
import type {
  ProcessingError,
  ProcessingProgress,
  ProcessingStatus,
} from '../../types/engine';

export interface ProcessingStatusBarProps {
  status: ProcessingStatus;
  progress: ProcessingProgress | null;
  error: ProcessingError | null;
  supportsCancel?: boolean;
  onCancel?: () => void;
  onRetry?: () => void;
}

const STATUS_LABELS: Record<ProcessingStatus, string> = {
  idle: 'Idle',
  'files-selected': 'Files selected',
  validating: 'Validating files',
  ready: 'Ready to process',
  processing: 'Processing locally',
  completed: 'Completed',
  failed: 'Processing failed',
  cancelled: 'Cancelled',
};

export function ProcessingStatusBar({
  status,
  progress,
  error,
  supportsCancel = false,
  onCancel,
  onRetry,
}: ProcessingStatusBarProps) {
  if (status === 'idle') {
    return null;
  }

  const hasMeasuredPercent =
    status === 'processing' && progress !== null && typeof progress.percent === 'number';

  return (
    <div
      role={status === 'failed' ? 'alert' : 'status'}
      aria-live="polite"
      className={`rounded-xl border p-4 ${
        status === 'failed'
          ? 'border-rose-200 bg-rose-50/80 dark:border-rose-900/60 dark:bg-rose-950/40'
          : status === 'completed'
            ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
            : status === 'cancelled'
              ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30'
              : 'border-zinc-200 bg-[#FAFAF8] dark:border-slate-800 dark:bg-slate-900/60'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {(status === 'processing' || status === 'validating') && (
            <Loader2
              className="h-4 w-4 shrink-0 animate-spin text-blue-600 dark:text-blue-400"
              aria-hidden="true"
            />
          )}
          {status === 'completed' && (
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
          )}
          {status === 'failed' && (
            <AlertCircle
              className="h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400"
              aria-hidden="true"
            />
          )}
          {status === 'cancelled' && (
            <XCircle
              className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
              aria-hidden="true"
            />
          )}

          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {STATUS_LABELS[status]}
              {hasMeasuredPercent && (
                <span className="ml-2 font-mono text-xs text-blue-600 tabular-nums dark:text-blue-400">
                  {progress.percent}%
                </span>
              )}
            </p>
            {status === 'processing' && progress?.message && (
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {progress.message}
              </p>
            )}
            {status === 'failed' && error && (
              <p className="mt-0.5 text-xs text-rose-800 dark:text-rose-200">
                {error.message}
                {error.detail ? ` — ${error.detail}` : ''}
              </p>
            )}
            {status === 'cancelled' && (
              <p className="mt-0.5 text-xs text-amber-900 dark:text-amber-200">
                Operation stopped before completion. Your original files remain untouched.
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {status === 'processing' && supportsCancel && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Square className="h-3 w-3" aria-hidden="true" />
              Cancel
            </button>
          )}
          {(status === 'failed' || status === 'cancelled') &&
            (error?.recoverable ?? true) &&
            onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700 whitespace-nowrap shrink-0 dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            )}
        </div>
      </div>

      {/* Render numeric progress bar ONLY when progress percentage is genuinely measurable */}
      {hasMeasuredPercent && (
        <div
          role="progressbar"
          aria-valuenow={progress.percent ?? 0}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Processing progress"
          className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
        >
          <div
            className="h-full rounded-full bg-blue-600 transition-all duration-150 dark:bg-blue-500"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      )}
    </div>
  );
}
