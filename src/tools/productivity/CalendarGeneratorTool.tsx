import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatCalendarDate,
  getLocalTodayCalendarDate,
} from '../../services/calculators/dateCalculators';
import {
  buildCalendarMonthSvg,
  buildMonthCalendarMatrix,
  getMonthName,
  type WeekStartDay,
} from '../../services/productivity/productivityService';
import { downloadBlob } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';
import { triggerSafePrint } from '../../utils/print';

type CalendarViewMode = 'month' | 'year';

export const CalendarGeneratorTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const today = useMemo(() => getLocalTodayCalendarDate(), []);
  const todayIso = useMemo(() => formatCalendarDate(today), [today]);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [year, setYear] = useState(today.year);
  const [month, setMonth] = useState(today.month);
  const [weekStart, setWeekStart] = useState<WeekStartDay>('sunday');
  const [showWeekNumbers, setShowWeekNumbers] = useState(false);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const weekdayHeaders =
    weekStart === 'monday'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const monthMatrix = useMemo(
    () => buildMonthCalendarMatrix(year, month, weekStart),
    [year, month, weekStart],
  );

  const yearMatrices = useMemo(() => {
    if (viewMode !== 'year') return [];
    return Array.from({ length: 12 }, (_, idx) => ({
      monthNumber: idx + 1,
      rows: buildMonthCalendarMatrix(year, idx + 1, weekStart),
    }));
  }, [viewMode, year, weekStart]);

  const handleStepMonth = (delta: number) => {
    const next = month + delta;
    if (next < 1) {
      setMonth(12);
      setYear((y) => Math.max(1900, y - 1));
    } else if (next > 12) {
      setMonth(1);
      setYear((y) => Math.min(2200, y + 1));
    } else {
      setMonth(next);
    }
  };

  const handleDownloadSvg = () => {
    const svg = buildCalendarMonthSvg(year, month, weekStart, showWeekNumbers);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(
      blob,
      `tuttotools-calendar-${year}-${String(month).padStart(2, '0')}.svg`,
    );
  };

  const handleReset = () => {
    setViewMode('month');
    setYear(today.year);
    setMonth(today.month);
    setWeekStart('sunday');
    setShowWeekNumbers(false);
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-5">
        {/* Controls Toolbar */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'month'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setViewMode('year')}
                className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                  viewMode === 'year'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                Full Year
              </button>
            </div>

            {viewMode === 'month' && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => handleStepMonth(-1)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  aria-label="Select month"
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  {Array.from({ length: 12 }, (_, idx) => (
                    <option key={idx + 1} value={idx + 1}>
                      {getMonthName(idx + 1)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => handleStepMonth(1)}
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <input
              type="number"
              aria-label="Year"
              min={1900}
              max={2200}
              value={year}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (val >= 1900 && val <= 2200) setYear(val);
              }}
              className="w-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 dark:text-white"
            />

            <select
              aria-label="Week start day"
              value={weekStart}
              onChange={(e) => setWeekStart(e.target.value as WeekStartDay)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="sunday">Start: Sunday</option>
              <option value="monday">Start: Monday</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer pl-1">
              <input
                type="checkbox"
                checked={showWeekNumbers}
                onChange={(e) => setShowWeekNumbers(e.target.checked)}
                className="rounded border-slate-300 accent-blue-600"
              />
              ISO Week #
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'month' && (
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download SVG
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const res = triggerSafePrint('Download SVG');
                setPrintNotice(res.notice ?? null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
          </div>
        </div>

        {printNotice && (
          <div
            role="status"
            className="print:hidden rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
          >
            {printNotice}
          </div>
        )}

        {/* Printable Calendar Sheet */}
        <div className="toolora-print-sheet rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6">
          {viewMode === 'month' ? (
            <div className="space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {getMonthName(month)} {year}
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Week starts on {weekStart === 'monday' ? 'Monday' : 'Sunday'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse table-fixed min-w-[540px]">
                  <thead>
                    <tr>
                      {showWeekNumbers && (
                        <th className="w-12 py-2 text-center text-[11px] font-bold uppercase text-slate-400 border-b border-slate-200 dark:border-slate-800">
                          Wk
                        </th>
                      )}
                      {weekdayHeaders.map((dayName) => (
                        <th
                          key={dayName}
                          className="py-2 text-center text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800"
                        >
                          {dayName}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {monthMatrix.map((row, rowIdx) => (
                      <tr key={rowIdx}>
                        {showWeekNumbers && (
                          <td className="border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-center font-mono text-[11px] text-slate-400">
                            W{String(row.isoWeek).padStart(2, '0')}
                          </td>
                        )}
                        {row.cells.map((cell) => {
                          const isToday = cell.iso === todayIso;
                          return (
                            <td
                              key={cell.iso}
                              className={`h-20 sm:h-24 align-top p-2 border border-slate-200 dark:border-slate-800 ${
                                !cell.inCurrentMonth
                                  ? 'bg-slate-50/70 dark:bg-slate-950/60 text-slate-400 dark:text-slate-600'
                                  : cell.isWeekend
                                    ? 'bg-blue-50/40 dark:bg-blue-950/10 text-slate-900 dark:text-slate-100'
                                    : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              <span
                                className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold ${
                                  isToday
                                    ? 'bg-blue-600 text-white'
                                    : ''
                                }`}
                              >
                                {cell.date.day}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-baseline justify-between">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {year} Annual Calendar
                </h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">12-Month Overview</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {yearMatrices.map(({ monthNumber, rows }) => (
                  <div
                    key={monthNumber}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {getMonthName(monthNumber)}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setMonth(monthNumber);
                          setViewMode('month');
                        }}
                        className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline print:hidden"
                      >
                        Open
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="text-slate-500 dark:text-slate-400">
                          {showWeekNumbers && <th className="py-1 text-center font-mono">W</th>}
                          {weekdayHeaders.map((h) => (
                            <th key={h} className="py-1 text-center font-semibold">
                              {h.slice(0, 2)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {showWeekNumbers && (
                              <td className="py-0.5 text-center font-mono text-[10px] text-slate-400">
                                {row.isoWeek}
                              </td>
                            )}
                            {row.cells.map((cell) => {
                              const isToday = cell.iso === todayIso;
                              return (
                                <td
                                  key={cell.iso}
                                  className={`py-0.5 text-center rounded ${
                                    isToday
                                      ? 'bg-blue-600 text-white font-bold'
                                      : !cell.inCurrentMonth
                                        ? 'text-slate-300 dark:text-slate-700'
                                        : cell.isWeekend
                                          ? 'text-blue-600 dark:text-blue-400 font-medium'
                                          : 'text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {cell.date.day}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default CalendarGeneratorTool;
