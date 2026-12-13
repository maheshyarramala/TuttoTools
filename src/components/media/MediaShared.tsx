import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Info, Play, Square, X } from 'lucide-react';
import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { formatMediaTime, type TrimRangeValidation } from '../../services/media/codecSupportService';
import type { AudioSilenceRegion } from '../../services/media/audioEngineService';
import type { VideoTimelineThumbnail } from '../../services/media/videoEngineService';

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
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
        <Info className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
        <span>{title}</span>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
        {items.map((item) => (
          <span
            key={item.label}
            className={`inline-flex items-center gap-1.5 font-medium ${
              item.supported
                ? 'text-emerald-800 dark:text-emerald-300'
                : 'text-amber-800 dark:text-amber-300'
            }`}
          >
            {item.supported ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {item.label}
              {item.detail ? ` · ${item.detail}` : ''}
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
          <dt className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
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
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-indigo-300 bg-white px-3 text-xs font-semibold text-indigo-800 hover:bg-indigo-50 whitespace-nowrap shrink-0 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-200"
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

/**
 * Collapsible settings container that stays expanded on desktop and toggles cleanly on mobile.
 */
export function CollapsibleMediaPanel({
  title,
  summary,
  defaultOpenMobile = false,
  children,
}: {
  title: string;
  summary?: string;
  defaultOpenMobile?: boolean;
  children: ReactNode;
}) {
  const [openMobile, setOpenMobile] = useState(defaultOpenMobile);

  return (
    <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:border-b sm:border-slate-100 sm:dark:border-slate-800">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
          {summary && (
            <p className="truncate text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {summary}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpenMobile((v) => !v)}
          aria-expanded={openMobile}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 sm:hidden dark:border-slate-700 dark:text-slate-200"
        >
          {openMobile ? (
            <>
              Hide <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </>
          ) : (
            <>
              Controls <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </>
          )}
        </button>
      </div>
      <div className={`${openMobile ? 'block' : 'hidden'} p-4 pt-2 sm:block sm:pt-4`}>
        {children}
      </div>
    </section>
  );
}

function ratioFromPointer(
  event: ReactPointerEvent<HTMLElement>,
  container: HTMLElement | null,
): number | null {
  if (!container) return null;
  const rect = container.getBoundingClientRect();
  if (rect.width <= 0) return null;
  return Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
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
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragModeRef = useRef<'start' | 'end' | null>(null);

  const handleTrackPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    handle: 'start' | 'end',
  ) => {
    event.preventDefault();
    dragModeRef.current = handle;
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore in JSDOM
      }
    }
  };

  const handleTrackPointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!dragModeRef.current) return;
    const ratio = ratioFromPointer(event, trackRef.current);
    if (ratio === null) return;
    const sec = Number((ratio * safeDuration).toFixed(2));
    if (dragModeRef.current === 'start') {
      onStartChange(Math.min(sec, Math.max(0, endSec - 0.1)));
    } else {
      onEndChange(Math.max(sec, Math.min(safeDuration, startSec + 0.1)));
    }
  };

  const handleTrackPointerUp = () => {
    dragModeRef.current = null;
  };

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Segment Selection
          </h3>
          <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Selected range:{' '}
            <strong className="font-mono text-slate-800 dark:text-slate-200">
              {formatMediaTime(startSec)}
            </strong>{' '}
            →{' '}
            <strong className="font-mono text-slate-800 dark:text-slate-200">
              {formatMediaTime(endSec)}
            </strong>{' '}
            (Duration:{' '}
            <strong className="font-mono text-indigo-700 dark:text-indigo-400">
              {formatMediaTime(validation.segmentDuration)}
            </strong>
            ){maxSegmentHint ? ` · ${maxSegmentHint}` : ''}
          </p>
        </div>
        {onTogglePreview && (
          <button
            type="button"
            disabled={!validation.valid}
            onClick={onTogglePreview}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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

      {/* Touch-friendly draggable range bar */}
      <div
        ref={trackRef}
        className="relative flex h-11 w-full touch-none items-center select-none"
      >
        <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <div
            className="absolute top-0 bottom-0 rounded-full bg-indigo-600/80 dark:bg-indigo-500/80"
            style={{ left: `${startPct}%`, width: `${Math.max(1, endPct - startPct)}%` }}
          />
        </div>
        <button
          type="button"
          aria-label="Drag start trim handle"
          onPointerDown={(e) => handleTrackPointerDown(e, 'start')}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerCancel={handleTrackPointerUp}
          style={{ left: `calc(${startPct}% - 14px)` }}
          className="absolute top-1/2 flex h-9 w-7 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-md border-2 border-indigo-700 bg-white shadow-sm focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-indigo-400 dark:bg-slate-900"
        >
          <span className="h-4 w-0.5 rounded bg-indigo-600 dark:bg-indigo-300" />
        </button>
        <button
          type="button"
          aria-label="Drag end trim handle"
          onPointerDown={(e) => handleTrackPointerDown(e, 'end')}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerCancel={handleTrackPointerUp}
          style={{ left: `calc(${endPct}% - 14px)` }}
          className="absolute top-1/2 flex h-9 w-7 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-md border-2 border-indigo-700 bg-white shadow-sm focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-indigo-400 dark:bg-slate-900"
        >
          <span className="h-4 w-0.5 rounded bg-indigo-600 dark:bg-indigo-300" />
        </button>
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
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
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
              className="min-h-11 w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
            <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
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
              className="h-11 w-full touch-pan-y accent-indigo-600"
            />
            <input
              id="media-end-sec"
              type="number"
              min={0}
              max={safeDuration}
              step={0.1}
              value={Number(endSec.toFixed(2))}
              onChange={(e) => onEndChange(Number(e.target.value))}
              className="min-h-11 w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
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
  splitPointsSec,
  silenceRegions,
  onStartChange,
  onEndChange,
  onSeek,
}: {
  peaks: number[];
  duration: number;
  startSec: number;
  endSec: number;
  playheadSec?: number | null;
  splitPointsSec?: number[];
  silenceRegions?: AudioSilenceRegion[];
  onStartChange?: (next: number) => void;
  onEndChange?: (next: number) => void;
  onSeek?: (sec: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<'start' | 'end' | null>(null);

  if (peaks.length === 0 || duration <= 0) return null;

  const startRatio = Math.max(0, Math.min(1, startSec / duration));
  const endRatio = Math.max(startRatio, Math.min(1, endSec / duration));
  const playRatio =
    typeof playheadSec === 'number' && Number.isFinite(playheadSec)
      ? Math.max(0, Math.min(1, playheadSec / duration))
      : null;
  const interactive = Boolean(onStartChange && onEndChange);

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    handle: 'start' | 'end',
  ) => {
    event.preventDefault();
    event.stopPropagation();
    draggingRef.current = handle;
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore in JSDOM
      }
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current || !onStartChange || !onEndChange) return;
    const ratio = ratioFromPointer(event, containerRef.current);
    if (ratio === null) return;
    const sec = Number((ratio * duration).toFixed(2));
    if (draggingRef.current === 'start') {
      onStartChange(Math.min(sec, Math.max(0, endSec - 0.1)));
    } else {
      onEndChange(Math.max(sec, Math.min(duration, startSec + 0.1)));
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleSurfaceClick = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!onSeek || draggingRef.current) return;
    const ratio = ratioFromPointer(event, containerRef.current);
    if (ratio !== null) {
      onSeek(Number((ratio * duration).toFixed(2)));
    }
  };

  const widthUnits = peaks.length * 4;

  return (
    <div
      ref={containerRef}
      onPointerDown={handleSurfaceClick}
      className="relative touch-none overflow-hidden rounded-xl border border-slate-200 bg-slate-950 p-3 select-none dark:border-slate-800"
      aria-label="Audio waveform visualization"
    >
      <svg
        viewBox={`0 0 ${widthUnits} 80`}
        className="h-24 w-full sm:h-28"
        preserveAspectRatio="none"
        role="img"
        aria-label="Decoded audio amplitude waveform"
      >
        {/* Detected silence shading */}
        {silenceRegions?.map((region, idx) => {
          const x = Math.max(0, Math.min(1, region.startSec / duration)) * widthUnits;
          const w = Math.max(2, ((region.endSec - region.startSec) / duration) * widthUnits);
          return (
            <rect
              key={`silence-${idx}`}
              x={x}
              y={0}
              width={w}
              height={80}
              fill="rgba(245, 158, 11, 0.25)"
            />
          );
        })}

        {/* Highlighted selection window */}
        <rect
          x={startRatio * widthUnits}
          y={0}
          width={Math.max(2, (endRatio - startRatio) * widthUnits)}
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

        {/* Split markers */}
        {splitPointsSec?.map((pt, idx) => {
          const x = Math.max(0, Math.min(1, pt / duration)) * widthUnits;
          return (
            <line
              key={`split-${idx}`}
              x1={x}
              y1={0}
              x2={x}
              y2={80}
              stroke="#f97316"
              strokeWidth={2.5}
              strokeDasharray="4 3"
            />
          );
        })}

        {playRatio !== null && (
          <line
            x1={playRatio * widthUnits}
            y1={0}
            x2={playRatio * widthUnits}
            y2={80}
            stroke="#34d399"
            strokeWidth={2}
          />
        )}
      </svg>

      {/* Direct touch trim handles on waveform */}
      {interactive && (
        <>
          <button
            type="button"
            aria-label="Waveform start trim handle"
            onPointerDown={(e) => handlePointerDown(e, 'start')}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ left: `calc(${startRatio * 100}% - 12px)` }}
            className="absolute top-2 bottom-2 flex w-6 cursor-ew-resize touch-none items-center justify-center rounded bg-indigo-500/90 text-white shadow focus-visible:outline-2 focus-visible:outline-white"
          >
            <span className="h-6 w-0.5 rounded bg-white" />
          </button>
          <button
            type="button"
            aria-label="Waveform end trim handle"
            onPointerDown={(e) => handlePointerDown(e, 'end')}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ left: `calc(${endRatio * 100}% - 12px)` }}
            className="absolute top-2 bottom-2 flex w-6 cursor-ew-resize touch-none items-center justify-center rounded bg-indigo-500/90 text-white shadow focus-visible:outline-2 focus-visible:outline-white"
          >
            <span className="h-6 w-0.5 rounded bg-white" />
          </button>
        </>
      )}
    </div>
  );
}

/**
 * Interactive video filmstrip timeline with thumbnail frames and direct touch trim handles.
 */
export function VideoThumbnailTimeline({
  thumbnails,
  loading,
  duration,
  startSec,
  endSec,
  playheadSec,
  splitPointSec,
  onStartChange,
  onEndChange,
  onSeek,
}: {
  thumbnails: VideoTimelineThumbnail[];
  loading?: boolean;
  duration: number;
  startSec: number;
  endSec: number;
  playheadSec?: number | null;
  splitPointSec?: number | null;
  onStartChange: (next: number) => void;
  onEndChange: (next: number) => void;
  onSeek?: (sec: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef<'start' | 'end' | null>(null);

  if (duration <= 0) return null;

  const startRatio = Math.max(0, Math.min(1, startSec / duration));
  const endRatio = Math.max(startRatio, Math.min(1, endSec / duration));
  const playRatio =
    typeof playheadSec === 'number' && Number.isFinite(playheadSec)
      ? Math.max(0, Math.min(1, playheadSec / duration))
      : null;
  const splitRatio =
    typeof splitPointSec === 'number' && Number.isFinite(splitPointSec)
      ? Math.max(0, Math.min(1, splitPointSec / duration))
      : null;

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
    handle: 'start' | 'end',
  ) => {
    event.preventDefault();
    event.stopPropagation();
    draggingRef.current = handle;
    if (typeof event.currentTarget.setPointerCapture === 'function') {
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore in JSDOM
      }
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!draggingRef.current) return;
    const ratio = ratioFromPointer(event, trackRef.current);
    if (ratio === null) return;
    const sec = Number((ratio * duration).toFixed(2));
    if (draggingRef.current === 'start') {
      onStartChange(Math.min(sec, Math.max(0, endSec - 0.2)));
    } else {
      onEndChange(Math.max(sec, Math.min(duration, startSec + 0.2)));
    }
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleStripSeek = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!onSeek || draggingRef.current) return;
    const ratio = ratioFromPointer(event, trackRef.current);
    if (ratio !== null) {
      onSeek(Number((ratio * duration).toFixed(2)));
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums dark:text-slate-400">
        <span>Video Timeline Preview (drag handles to trim)</span>
        <span className="font-mono">
          {formatMediaTime(startSec)} – {formatMediaTime(endSec)}
        </span>
      </div>
      <div
        ref={trackRef}
        onPointerDown={handleStripSeek}
        aria-label="Video thumbnail timeline"
        className="relative h-16 w-full touch-none overflow-hidden rounded-xl border border-slate-200 bg-slate-950 select-none sm:h-20 dark:border-slate-800"
      >
        {loading ? (
          <div className="grid h-full grid-cols-6 gap-0.5 p-0.5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-full animate-pulse rounded-sm bg-slate-800"
              />
            ))}
          </div>
        ) : thumbnails.length > 0 ? (
          <div
            className="grid h-full w-full"
            style={{ gridTemplateColumns: `repeat(${thumbnails.length}, minmax(0, 1fr))` }}
          >
            {thumbnails.map((thumb, i) => (
              <img
                key={`${thumb.timeSec}-${i}`}
                src={thumb.url}
                alt={`Frame at ${formatMediaTime(thumb.timeSec)}`}
                referrerPolicy="no-referrer"
                draggable={false}
                className="h-full w-full object-cover"
              />
            ))}
          </div>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-slate-400">
            Timeline ready · {formatMediaTime(duration)}
          </div>
        )}

        {/* Dimmed outside-selection masks */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 left-0 bg-slate-950/70"
          style={{ width: `${startRatio * 100}%` }}
        />
        <div
          className="pointer-events-none absolute top-0 right-0 bottom-0 bg-slate-950/70"
          style={{ width: `${Math.max(0, (1 - endRatio) * 100)}%` }}
        />

        {/* Active window border */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 border-y-2 border-indigo-400"
          style={{
            left: `${startRatio * 100}%`,
            width: `${Math.max(1, (endRatio - startRatio) * 100)}%`,
          }}
        />

        {splitRatio !== null && (
          <div
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-orange-400"
            style={{ left: `${splitRatio * 100}%` }}
          />
        )}

        {playRatio !== null && (
          <div
            className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-emerald-400"
            style={{ left: `${playRatio * 100}%` }}
          />
        )}

        <button
          type="button"
          aria-label="Video timeline start handle"
          onPointerDown={(e) => handlePointerDown(e, 'start')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ left: `calc(${startRatio * 100}% - 12px)` }}
          className="absolute top-0 bottom-0 flex w-6 cursor-ew-resize touch-none items-center justify-center bg-indigo-600/95 text-white shadow focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className="h-7 w-0.5 rounded bg-white" />
        </button>

        <button
          type="button"
          aria-label="Video timeline end handle"
          onPointerDown={(e) => handlePointerDown(e, 'end')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{ left: `calc(${endRatio * 100}% - 12px)` }}
          className="absolute top-0 bottom-0 flex w-6 cursor-ew-resize touch-none items-center justify-center bg-indigo-600/95 text-white shadow focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className="h-7 w-0.5 rounded bg-white" />
        </button>
      </div>
    </div>
  );
}
