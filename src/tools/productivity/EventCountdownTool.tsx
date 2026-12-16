import { Calendar, Check, Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { computeEventCountdownParts } from '../../services/productivity/converterToolsService';
import type { ToolDefinition } from '../../types/tool';

interface SavedEventItem {
  id: string;
  title: string;
  targetIsoLocal: string;
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function getDefaultTargetLocal(): string {
  const now = new Date();
  const nextYear = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0);
  return toDatetimeLocalValue(nextYear);
}

export default function EventCountdownTool({ tool }: { tool: ToolDefinition }) {
  const [eventTitle, setEventTitle] = useState('New Year Countdown');
  const [targetIsoLocal, setTargetIsoLocal] = useState(() => getDefaultTargetLocal());
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [events, setEvents] = useState<SavedEventItem[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = useMemo(() => {
    if (!targetIsoLocal) return NaN;
    const parsed = new Date(targetIsoLocal).getTime();
    return parsed;
  }, [targetIsoLocal]);

  const parts = useMemo(
    () => computeEventCountdownParts(targetMs, nowMs),
    [targetMs, nowMs],
  );

  const applyOffsetDays = (daysToAdd: number, label: string) => {
    const dt = new Date(Date.now() + daysToAdd * 86_400_000);
    dt.setHours(9, 0, 0, 0);
    setTargetIsoLocal(toDatetimeLocalValue(dt));
    setEventTitle(label);
  };

  const handleAddMilestone = () => {
    if (!parts.valid) return;
    setEvents((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: eventTitle.trim() || 'Upcoming Event',
        targetIsoLocal,
      },
      ...prev.slice(0, 11),
    ]);
  };

  const handleCopySummary = async () => {
    if (!parts.valid) return;
    const summary = `${eventTitle.trim() || 'Event'}: ${
      parts.isPast ? 'Elapsed ' : ''
    }${parts.days}d ${parts.hours}h ${parts.minutes}m ${parts.seconds}s ${
      parts.isPast ? 'ago' : 'remaining'
    } (Target: ${new Date(targetMs).toLocaleString()})`;
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setEventTitle('New Year Countdown');
        setTargetIsoLocal(getDefaultTargetLocal());
        setEvents([]);
      }}
    >
      <div className="space-y-4">
        {/* Quick Presets */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">Quick targets:</span>
          <button
            type="button"
            onClick={() => applyOffsetDays(7, '7-Day Sprint Milestone')}
            className="min-h-[30px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            +7 Days
          </button>
          <button
            type="button"
            onClick={() => applyOffsetDays(30, '30-Day Goal')}
            className="min-h-[30px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            +30 Days
          </button>
          <button
            type="button"
            onClick={() => applyOffsetDays(90, 'Quarter Target')}
            className="min-h-[30px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            +90 Days
          </button>
          <button
            type="button"
            onClick={() => {
              setEventTitle('New Year Countdown');
              setTargetIsoLocal(getDefaultTargetLocal());
            }}
            className="min-h-[30px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            Next Jan 1
          </button>
        </div>

        {/* Hero Live Countdown */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 text-center sm:p-8 dark:border-slate-800 dark:bg-slate-900/70">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            {parts.isPast ? 'Time Elapsed Since' : 'Counting Down To'}
          </p>
          <h2 className="mt-1 font-display text-xl font-bold text-zinc-950 sm:text-2xl dark:text-white">
            {eventTitle.trim() || 'Target Event'}
          </h2>

          {parts.valid ? (
            <>
              <div className="mx-auto mt-5 grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Days', value: String(parts.days) },
                  { label: 'Hours', value: String(parts.hours).padStart(2, '0') },
                  { label: 'Minutes', value: String(parts.minutes).padStart(2, '0') },
                  { label: 'Seconds', value: String(parts.seconds).padStart(2, '0') },
                ].map((box) => (
                  <div
                    key={box.label}
                    className="rounded-xl border border-zinc-200 bg-[#FAFAF8] px-3 py-4 dark:border-slate-800 dark:bg-slate-950/70"
                  >
                    <p
                      data-testid={`countdown-${box.label.toLowerCase()}`}
                      className="font-mono text-3xl font-extrabold text-zinc-950 tabular-nums sm:text-4xl dark:text-white"
                    >
                      {box.value}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-slate-400">
                      {box.label}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-zinc-600 dark:text-slate-400">
                <span>
                  {parts.weeks}w {parts.remDays}d
                </span>
                <span>·</span>
                <span className="font-mono tabular-nums">{parts.totalHours.toLocaleString()} total hours</span>
                <span>·</span>
                <span className="font-mono tabular-nums">{parts.totalMinutes.toLocaleString()} total minutes</span>
              </div>
            </>
          ) : (
            <p className="mt-4 text-sm text-amber-700 dark:text-amber-300">
              Select a valid target date and time below.
            </p>
          )}
        </div>

        {/* Configuration & Saved Session List */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="space-y-3.5 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
              <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Event Details
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="countdown-title" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Event Name
                </label>
                <input
                  id="countdown-title"
                  type="text"
                  maxLength={80}
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="countdown-target" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Target Date &amp; Time
                </label>
                <input
                  id="countdown-target"
                  type="datetime-local"
                  value={targetIsoLocal}
                  onChange={(e) => setTargetIsoLocal(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={!parts.valid}
                onClick={handleAddMilestone}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" />
                Track in List
              </button>
              <button
                type="button"
                disabled={!parts.valid}
                onClick={() => void handleCopySummary()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-45 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied Summary' : 'Copy Countdown'}
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
              Tracked Session Events ({events.length})
            </h3>
            {events.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-200 bg-[#FAFAF8] p-4 text-center text-xs text-zinc-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                Click <strong>Track in List</strong> to pin multiple dates side by side in your session.
              </p>
            ) : (
              <ul className="space-y-2">
                {events.map((item) => {
                  const p = computeEventCountdownParts(new Date(item.targetIsoLocal).getTime(), nowMs);
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setEventTitle(item.title);
                          setTargetIsoLocal(item.targetIsoLocal);
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate font-semibold text-zinc-900 dark:text-white">{item.title}</p>
                        <p className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-slate-400">
                          {p.valid
                            ? `${p.days}d ${p.hours}h ${p.minutes}m ${p.seconds}s ${p.isPast ? 'ago' : 'left'}`
                            : 'Invalid date'}
                        </p>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.title}`}
                        onClick={() => setEvents((prev) => prev.filter((x) => x.id !== item.id))}
                        className="rounded p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
