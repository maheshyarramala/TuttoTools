import { AlertTriangle, CheckCircle2, Info, Play, Square, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatMediaTime, type TrimRangeValidation } from '../../services/media/codecSupportService';

export interface MediaMetadataItem {
  label: string;
  value: string;
}

export function MediaCapabilityBanner({
  title,
  items,
  warning,
}: {
  title: string;
  items: { label: string; supported: boolean; detail?: string }[];
  warning?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300">
        <Info className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
        <span>{title}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {items.map((item) => (
          <span
            key={item.label}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium ${
              item.supported
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
            }`}
          >
            {item.supported ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {item.label}
              {item.detail ? ` (${item.detail})` : ''}
            </span>
          </span>
        ))}
      </div>
      {warning && (
        <p className="mt-2.5 text-xs leading-relaxed text-amber-800 dark:text-amber-300">{warning}</p>
      )}
    </div>
  );
}

export function MediaMetadataPanel({ items }: { items: MediaMetadataItem[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900/70">
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {item.label}
          </dt>
          <dd className="mt-1 truncate font-mono text-xs font-semibold text-slate-900 tabular-nums sm:text-sm dark:text-slate-100">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function MediaProgressBar({
  percent,
  message,
  onCancel,
}: {
  percent: number;
  message: string;
  onCancel?: () => void;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">{message}</p>
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-bold text-indigo-700 tabular-nums dark:text-indigo-300">
            {clamped}%
          </span>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-10 items-center gap-1 rounded-md border border-indigo-300 bg-white px-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-200"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </button>
          )}
        </div>
      </div>
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-indigo-200/80 dark:bg-indigo-950">
        <div
          className="h-full rounded-full bg-indigo-600 transition-all duration-150 dark:bg-indigo-400"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function MediaTimelineControls({
  duration,
  startSec,
  endSec,
  onStartChange,
  onEndChange,
  validation,
  isPreviewing,
  onTogglePreview,
  maxSegmentHint,
  extraControls,
}: {
  duration: number;
  startSec: number;
  endSec: number;
  onStartChange: (next: number) => void;
  onEndChange: (next: number) => void;
  validation: TrimRangeValidation;
  isPreviewing?: boolean;
  onTogglePreview?: () => void;
  maxSegmentHint?: string;
  extraControls?: ReactNode;
}) {
  const safeDuration = Math.max(0.1, duration);
  const startPct = Math.max(0, Math.min(100, (startSec / safeDuration) * 100));
  const endPct = Math.max(startPct, Math.min(100, (endSec / safeDuration) * 100));

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Segment Selection
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Selected range: <strong className="font-mono text-slate-800 dark:text-slate-200">{formatMediaTime(startSec)}</strong> →{' '}
            <strong className="font-mono text-slate-800 dark:text-slate-200">{formatMediaTime(endSec)}</strong>{' '}
            (Duration: <strong className="font-mono text-indigo-700 dark:text-indigo-400">{formatMediaTime(validation.segmentDuration)}</strong>)
            {maxSegmentHint ? ` · ${maxSegmentHint}` : ''}
          </p>
        </div>
        {onTogglePreview && (
          <button
            type="button"
            disabled={!validation.valid}
            onClick={onTogglePreview}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {isPreviewing ? (
              <>
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                Stop Preview
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Preview Segment
              </>
            )}
          </button>
        )}
      </div>

      {/* Visual timeline bar */}
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div
          className="absolute top-0 bottom-0 rounded-full bg-indigo-600/80 dark:bg-indigo-500/80"
          style={{ left: `${startPct}%`, width: `${Math.max(1, endPct - startPct)}%` }}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="media-start-sec"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Start Time (seconds)
            </label>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {formatMediaTime(startSec)}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <input
              type="range"
              aria-label="Start time slider"
              min={0}
              max={safeDuration}
              step={0.1}
              value={Math.min(startSec, safeDuration)}
              onChange={(e) => onStartChange(Number(e.target.value))}
              className="h-11 w-full touch-pan-y accent-indigo-600"
            />
            <input
              id="media-start-sec"
              type="number"
              min={0}
              max={safeDuration}
              step={0.1}
              value={Number(startSec.toFixed(2))}
              onChange={(e) => onStartChange(Number(e.target.value))}
              className="min-h-11 w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label
              htmlFor="media-end-sec"
              className="text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              End Time (seconds)
            </label>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {formatMediaTime(endSec)}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <input
              type="range"
              aria-label="End time slider"
              min={0}
              max={safeDuration}
              step={0.1}
              value={Math.min(endSec, safeDuration)}
              onChange={(e) => onEndChange(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
            <input
              id="media-end-sec"
              type="number"
              min={0}
              max={safeDuration}
              step={0.1}
              value={Number(endSec.toFixed(2))}
              onChange={(e) => onEndChange(Number(e.target.value))}
              className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {!validation.valid && validation.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{validation.error}</span>
        </div>
      )}

      {extraControls}
    </div>
  );
}

export function AudioWaveformView({
  peaks,
  duration,
  startSec,
  endSec,
  playheadSec,
}: {
  peaks: number[];
  duration: number;
  startSec: number;
  endSec: number;
  playheadSec?: number | null;
}) {
  if (peaks.length === 0 || duration <= 0) return null;

  const startRatio = Math.max(0, Math.min(1, startSec / duration));
  const endRatio = Math.max(startRatio, Math.min(1, endSec / duration));
  const playRatio =
    typeof playheadSec === 'number' && Number.isFinite(playheadSec)
      ? Math.max(0, Math.min(1, playheadSec / duration))
      : null;

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 p-3 dark:border-slate-800"
      aria-label="Audio waveform visualization"
    >
      <svg
        viewBox={`0 0 ${peaks.length * 4} 80`}
        className="h-24 w-full"
        preserveAspectRatio="none"
        role="img"
        aria-label="Decoded audio amplitude waveform"
      >
        {/* Highlighted selection window */}
        <rect
          x={startRatio * peaks.length * 4}
          y={0}
          width={Math.max(2, (endRatio - startRatio) * peaks.length * 4)}
          height={80}
          fill="rgba(99, 102, 241, 0.22)"
        />
        {peaks.map((peak, idx) => {
          const barHeight = Math.max(4, Math.round(peak * 68));
          const y = (80 - barHeight) / 2;
          const posRatio = idx / peaks.length;
          const inRange = posRatio >= startRatio && posRatio <= endRatio;
          return (
            <rect
              key={idx}
              x={idx * 4 + 0.5}
              y={y}
              width={2.5}
              height={barHeight}
              rx={1}
              fill={inRange ? '#818cf8' : '#475569'}
            />
          );
        })}
        {playRatio !== null && (
          <line
            x1={playRatio * peaks.length * 4}
            y1={0}
            x2={playRatio * peaks.length * 4}
            y2={80}
            stroke="#34d399"
            strokeWidth={2}
          />
        )}
      </svg>
    </div>
  );
}
