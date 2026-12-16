import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { getTodayIsoDate } from '../../services/business/moneyMath';
import { calcAgeDetails } from '../../services/calculators/dateCalculators';
import type { ToolDefinition } from '../../types/tool';

export default function AgeCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const todayIso = getTodayIsoDate();
  const [dob, setDob] = useState('1996-05-14');
  const [targetDate, setTargetDate] = useState(todayIso);

  const result = useMemo(() => calcAgeDetails(dob, targetDate), [dob, targetDate]);

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setDob('1996-05-14');
        setTargetDate(getTodayIsoDate());
      }}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="min-w-0 space-y-3.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
          <div>
            <label htmlFor="age-dob" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Date of Birth
            </label>
            <input
              id="age-dob"
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="age-target" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Age at Date (defaults to today)
            </label>
            <input
              id="age-target"
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="min-w-0 space-y-3 lg:col-span-7">
          {!result.valid ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {result.error}
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Exact Chronological Age
                </p>
                <p data-testid="age-exact-result" className="mt-1 text-2xl font-extrabold text-indigo-950 sm:text-3xl dark:text-white">
                  {result.years} years, {result.months} months, {result.days} days
                </p>
                <p className="mt-1.5 text-xs text-indigo-800 dark:text-indigo-200">
                  {result.isBirthdayToday
                    ? 'Birthday is on this target date!'
                    : `Next birthday: ${result.nextBirthdayIso} (${result.daysUntilNextBirthday} days away)`}
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Total Months Lived</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.totalMonths.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Total Weeks Lived</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.totalWeeks.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Total Days Lived</p>
                  <p data-testid="age-total-days" className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.totalDays.toLocaleString()}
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
