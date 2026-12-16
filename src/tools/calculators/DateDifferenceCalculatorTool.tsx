import { Plus, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { addDaysToIsoDate, getTodayIsoDate } from '../../services/business/moneyMath';
import { calcDateDifference } from '../../services/calculators/dateCalculators';
import type { ToolDefinition } from '../../types/tool';

export default function DateDifferenceCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const today = getTodayIsoDate();
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(() => addDaysToIsoDate(today, 30));
  const [includeEndDate, setIncludeEndDate] = useState(false);
  const [holidayInput, setHolidayInput] = useState('');
  const [holidays, setHolidays] = useState<string[]>([]);

  const result = useMemo(
    () =>
      calcDateDifference({
        startIso: startDate,
        endIso: endDate,
        includeEndDate,
        holidayIsos: holidays,
      }),
    [startDate, endDate, includeEndDate, holidays],
  );

  const handleAddHoliday = () => {
    if (!holidayInput || holidays.includes(holidayInput)) return;
    setHolidays((prev) => [...prev, holidayInput].sort());
    setHolidayInput('');
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        const now = getTodayIsoDate();
        setStartDate(now);
        setEndDate(addDaysToIsoDate(now, 30));
        setIncludeEndDate(false);
        setHolidays([]);
        setHolidayInput('');
      }}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left: Dates & Holiday Exclusions */}
        <div className="min-w-0 space-y-3.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <label htmlFor="dd-start" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Start Date
              </label>
              <input
                id="dd-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="dd-end" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                End Date
              </label>
              <input
                id="dd-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeEndDate}
                onChange={(e) => setIncludeEndDate(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Include end date in count (+1 day)
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                aria-label="Optional holiday date"
                value={holidayInput}
                onChange={(e) => setHolidayInput(e.target.value)}
                className="min-h-[34px] flex-1 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddHoliday}
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Exclude Holiday
              </button>
            </div>
          </div>

          {holidays.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {holidays.map((h) => (
                <span
                  key={h}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  {h}
                  <button
                    type="button"
                    aria-label={`Remove holiday ${h}`}
                    onClick={() => setHolidays((prev) => prev.filter((item) => item !== h))}
                    className="rounded hover:text-rose-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Right: Calendar Breakdown & Counts */}
        <div className="min-w-0 space-y-3 lg:col-span-7">
          {!result.valid ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {result.error}
            </div>
          ) : (
            <>
              {result.isReversed && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  Note: Start date is after end date — showing absolute calendar difference.
                </p>
              )}

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Calendar Breakdown
                </p>
                <p data-testid="datediff-calendar" className="mt-1 text-2xl font-extrabold text-indigo-950 dark:text-white">
                  {result.years} years, {result.months} months, {result.days} days
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Total Days</p>
                  <p data-testid="datediff-total-days" className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.totalDays.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Weeks</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.totalWeeks.toLocaleString()}w {result.remainderDaysAfterWeeks}d
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Working Days</p>
                  <p data-testid="datediff-working-days" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-emerald-900 dark:text-emerald-100">
                    {result.workingDays.toLocaleString()}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300">
                    Excl. weekends{result.excludedHolidaysCount > 0 ? ` & ${result.excludedHolidaysCount} holiday(s)` : ''}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Weekend Days</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.weekendDays.toLocaleString()}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </ToolWorkspace>
  );
}
