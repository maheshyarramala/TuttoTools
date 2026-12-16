import { CalendarDays, Check, Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatCalendarDate,
  getLocalTodayCalendarDate,
} from '../../services/calculators/dateCalculators';
import {
  addBusinessDays,
  addCalendarOffset,
} from '../../services/productivity/productivityService';
import type { ToolDefinition } from '../../types/tool';

const QUICK_DAY_OFFSETS = [
  { label: '+7d', dir: 'add' as const, days: 7 },
  { label: '+14d', dir: 'add' as const, days: 14 },
  { label: '+30d', dir: 'add' as const, days: 30 },
  { label: '+45d', dir: 'add' as const, days: 45 },
  { label: '+60d', dir: 'add' as const, days: 60 },
  { label: '+90d', dir: 'add' as const, days: 90 },
  { label: '+180d', dir: 'add' as const, days: 180 },
  { label: '−7d', dir: 'subtract' as const, days: 7 },
  { label: '−30d', dir: 'subtract' as const, days: 30 },
  { label: '−90d', dir: 'subtract' as const, days: 90 },
];

export default function AddSubtractDaysCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const defaultToday = useMemo(() => formatCalendarDate(getLocalTodayCalendarDate()), []);
  const [startIso, setStartIso] = useState(defaultToday);
  const [mode, setMode] = useState<'calendar' | 'business'>('calendar');
  const [direction, setDirection] = useState<'add' | 'subtract'>('add');
  const [years, setYears] = useState('0');
  const [months, setMonths] = useState('0');
  const [weeks, setWeeks] = useState('0');
  const [days, setDays] = useState('30');
  const [businessDays, setBusinessDays] = useState('15');
  const [holidaysText, setHolidaysText] = useState('');
  const [copied, setCopied] = useState(false);

  const holidayIsos = useMemo(
    () =>
      holidaysText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [holidaysText],
  );

  const calendarRes = useMemo(
    () =>
      addCalendarOffset(startIso, {
        direction,
        years: Number(years) || 0,
        months: Number(months) || 0,
        weeks: Number(weeks) || 0,
        days: Number(days) || 0,
      }),
    [startIso, direction, years, months, weeks, days],
  );

  const businessRes = useMemo(
    () => addBusinessDays(startIso, Number(businessDays) || 0, direction, holidayIsos),
    [startIso, businessDays, direction, holidayIsos],
  );

  const activeResult = mode === 'calendar' ? calendarRes : businessRes;

  const milestones = useMemo(
    () =>
      [7, 15, 30, 60, 90, 180].map((d) => ({
        days: d,
        res: addCalendarOffset(startIso, { direction, years: 0, months: 0, weeks: 0, days: d }),
      })),
    [startIso, direction],
  );

  const handleCopy = async () => {
    if (!activeResult.valid || !activeResult.isoDate) return;
    try {
      await navigator.clipboard.writeText(`${activeResult.isoDate} (${activeResult.weekday})`);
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
        setStartIso(defaultToday);
        setMode('calendar');
        setDirection('add');
        setYears('0');
        setMonths('0');
        setWeeks('0');
        setDays('30');
        setBusinessDays('15');
        setHolidaysText('');
      }}
    >
      <div className="space-y-4">
        {/* Quick Day Offset Strip */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">Quick days:</span>
          {QUICK_DAY_OFFSETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setMode('calendar');
                setDirection(preset.dir);
                setYears('0');
                setMonths('0');
                setWeeks('0');
                setDays(String(preset.days));
              }}
              className="min-h-[28px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2 font-mono text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left: Configuration */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/70">
            <div
              role="tablist"
              aria-label="Day counting mode"
              className="inline-flex w-full rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-700 dark:bg-slate-950"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'calendar'}
                onClick={() => setMode('calendar')}
                className={`min-h-9 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  mode === 'calendar'
                    ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                }`}
              >
                Calendar Days
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'business'}
                onClick={() => setMode('business')}
                className={`min-h-9 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
                  mode === 'business'
                    ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                }`}
              >
                Business Days (Mon–Fri)
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="asd-start" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Start Date
                </label>
                <input
                  id="asd-start"
                  type="date"
                  value={startIso}
                  onChange={(e) => setStartIso(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Direction
                </span>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDirection('add')}
                    className={`min-h-[40px] rounded-lg border text-xs font-semibold transition-colors ${
                      direction === 'add'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    + Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirection('subtract')}
                    className={`min-h-[40px] rounded-lg border text-xs font-semibold transition-colors ${
                      direction === 'subtract'
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    − Subtract
                  </button>
                </div>
              </div>
            </div>

            {mode === 'calendar' ? (
              <div className="grid grid-cols-2 gap-3 border-t border-zinc-200 pt-3 sm:grid-cols-4 dark:border-slate-800">
                <div>
                  <label htmlFor="asd-days" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Days
                  </label>
                  <input
                    id="asd-days"
                    type="number"
                    min="0"
                    max="50000"
                    value={days}
                    onChange={(e) => setDays(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="asd-weeks" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Weeks
                  </label>
                  <input
                    id="asd-weeks"
                    type="number"
                    min="0"
                    max="10000"
                    value={weeks}
                    onChange={(e) => setWeeks(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="asd-months" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Months
                  </label>
                  <input
                    id="asd-months"
                    type="number"
                    min="0"
                    max="6000"
                    value={months}
                    onChange={(e) => setMonths(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="asd-years" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Years
                  </label>
                  <input
                    id="asd-years"
                    type="number"
                    min="0"
                    max="500"
                    value={years}
                    onChange={(e) => setYears(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 border-t border-zinc-200 pt-3 dark:border-slate-800">
                <div>
                  <label htmlFor="asd-biz-days" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Business Days (Skips Sat/Sun)
                  </label>
                  <input
                    id="asd-biz-days"
                    type="number"
                    min="0"
                    max="10000"
                    value={businessDays}
                    onChange={(e) => setBusinessDays(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="asd-holidays" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Optional Holiday Dates to Skip (YYYY-MM-DD, comma separated)
                  </label>
                  <input
                    id="asd-holidays"
                    type="text"
                    value={holidaysText}
                    onChange={(e) => setHolidaysText(e.target.value)}
                    placeholder="2026-12-25, 2027-01-01"
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right: Resulting Date & Milestone Board */}
          <div className="space-y-4 lg:col-span-6">
            {activeResult.valid ? (
              <>
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300">
                      <CalendarDays className="h-4 w-4" />
                      Resulting Date
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-300"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                  <p data-testid="asd-result-date" className="mt-1 font-display text-2xl font-extrabold text-blue-950 dark:text-white">
                    {activeResult.readableDate}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-blue-800/80 dark:text-blue-200/80">
                    ISO: {activeResult.isoDate} · Delta: {(activeResult.totalDayDelta ?? 0) >= 0 ? '+' : ''}
                    {activeResult.totalDayDelta} days
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                    {direction === 'add' ? 'Upcoming' : 'Previous'} Day Milestones from {startIso}
                  </h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {milestones.map((m) => (
                      <div
                        key={m.days}
                        className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 dark:border-slate-800 dark:bg-slate-950/50"
                      >
                        <p className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
                          {direction === 'add' ? '+' : '−'}
                          {m.days} Days
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-bold text-zinc-900 dark:text-white">
                          {m.res.isoDate ?? '—'}
                        </p>
                        <p className="text-[10px] text-zinc-500 dark:text-slate-400">{m.res.weekday}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <CalculatorPdfExportButton
                    title="Add / Subtract Days Date Schedule"
                    fileName="date-offset-schedule.pdf"
                    lines={[
                      `Start Date: ${startIso}`,
                      `Mode: ${mode === 'calendar' ? 'Calendar Units' : 'Business Days'} (${direction})`,
                      `Result Date: ${activeResult.readableDate} (${activeResult.isoDate})`,
                      `Total Day Delta: ${activeResult.totalDayDelta} days`,
                      '## Quick Milestones',
                      ...milestones.map(
                        (m) => `${direction === 'add' ? '+' : '-'}${m.days} days: ${m.res.isoDate} (${m.res.weekday})`,
                      ),
                    ]}
                  />
                </div>
              </>
            ) : (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {activeResult.error}
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
