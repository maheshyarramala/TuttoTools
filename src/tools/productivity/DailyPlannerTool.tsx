import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  Plus,
  Printer,
  ShieldCheck,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatCalendarDate,
  getLocalTodayCalendarDate,
} from '../../services/calculators/dateCalculators';
import {
  createDefaultDailyPlan,
  DAILY_PLANNER_STORAGE_KEY,
  parseImportedDailyPlan,
  PLANNER_HOURS,
  type DailyPlanData,
} from '../../services/productivity/productivityService';
import { downloadBlob } from '../../services/fileService';
import type { ToolWorkspaceProps } from '../../types/tool';
import { triggerSafePrint } from '../../utils/print';

function readOptInSavedPlan(): DailyPlanData | null {
  try {
    const raw = window.localStorage.getItem(DAILY_PLANNER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = parseImportedDailyPlan(raw);
    return parsed.ok ? parsed.plan : null;
  } catch {
    return null;
  }
}

export const DailyPlannerTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const defaultToday = useMemo(() => formatCalendarDate(getLocalTodayCalendarDate()), []);

  // Load saved plan ONLY if the user previously opted in and saved one
  const [initialState] = useState(() => {
    const saved = readOptInSavedPlan();
    return {
      plan: saved ?? createDefaultDailyPlan(defaultToday),
      optInSaved: Boolean(saved),
    };
  });

  const [plan, setPlan] = useState<DailyPlanData>(initialState.plan);
  const [saveLocally, setSaveLocally] = useState<boolean>(initialState.optInSaved);
  const [newTaskText, setNewTaskText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  const taskCounterRef = useRef(initialState.plan.tasks.length + 1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      if (saveLocally) {
        window.localStorage.setItem(DAILY_PLANNER_STORAGE_KEY, JSON.stringify(plan));
      } else {
        window.localStorage.removeItem(DAILY_PLANNER_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }, [plan, saveLocally]);

  const updatePriority = (index: 0 | 1 | 2, value: string) => {
    setPlan((prev) => {
      const next: [string, string, string] = [...prev.priorities];
      next[index] = value;
      return { ...prev, priorities: next };
    });
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newTaskText.trim();
    if (!text) return;
    const id = `task-${taskCounterRef.current}`;
    taskCounterRef.current += 1;
    setPlan((prev) => ({
      ...prev,
      tasks: [...prev.tasks, { id, text, done: false }],
    }));
    setNewTaskText('');
  };

  const handleToggleTask = (id: string) => {
    setPlan((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    }));
  };

  const handleDeleteTask = (id: string) => {
    setPlan((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== id),
    }));
  };

  const handleUpdateTimeBlock = (hour: string, value: string) => {
    setPlan((prev) => {
      const nextBlocks = { ...prev.timeBlocks };
      if (value) {
        nextBlocks[hour] = value;
      } else {
        delete nextBlocks[hour];
      }
      return { ...prev, timeBlocks: nextBlocks };
    });
  };

  const handleExportJson = () => {
    const json = JSON.stringify(plan, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    downloadBlob(blob, `tuttotools-daily-plan-${plan.dateIso}.json`);
  };

  const handleImportJsonFile = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    setImportSuccess(null);
    try {
      const text = await file.text();
      const result = parseImportedDailyPlan(text);
      if (result.ok) {
        setPlan(result.plan);
        taskCounterRef.current = result.plan.tasks.length + 1;
        setImportSuccess(`Imported plan for ${result.plan.dateIso}.`);
      } else {
        setImportError(result.error);
      }
    } catch {
      setImportError('Unable to read the selected JSON file.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleClearSavedBrowserData = () => {
    setSaveLocally(false);
    try {
      window.localStorage.removeItem(DAILY_PLANNER_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const handleReset = () => {
    setPlan(createDefaultDailyPlan(defaultToday));
    setNewTaskText('');
    setImportError(null);
    setImportSuccess(null);
  };

  const completedTasks = plan.tasks.filter((t) => t.done).length;
  const progressPct =
    plan.tasks.length > 0 ? Math.round((completedTasks / plan.tasks.length) * 100) : 0;

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-5">
        {/* Privacy & Opt-In Persistence Controls */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <span>Date:</span>
              <input
                type="date"
                value={plan.dateIso}
                onChange={(e) => setPlan((prev) => ({ ...prev, dateIso: e.target.value }))}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-white"
              />
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={saveLocally}
                onChange={(e) => setSaveLocally(e.target.checked)}
                className="rounded border-slate-300 accent-blue-600"
              />
              Save plan in this browser (opt-in)
            </label>

            {saveLocally && (
              <button
                type="button"
                onClick={handleClearSavedBrowserData}
                className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
              >
                Clear Saved Data
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>

            <input
              ref={fileInputRef}
              id="planner-json-import"
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportJsonFile(e.target.files?.[0])}
              className="sr-only"
            />
            <label
              htmlFor="planner-json-import"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold px-3 py-1.5 cursor-pointer transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Import JSON
            </label>

            <button
              type="button"
              onClick={() => {
                const res = triggerSafePrint('Export JSON');
                setPrintNotice(res.notice ?? null);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Plan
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

        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-3 flex items-start gap-2 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
          <span>
            {saveLocally
              ? 'Opt-in browser storage is active on this device only. Uncheck or click "Clear Saved Data" anytime to remove it.'
              : 'Session-only mode active: nothing is written to localStorage unless you enable the opt-in checkbox above.'}
          </span>
        </div>

        {importError && (
          <div
            role="alert"
            className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300"
          >
            {importError}
          </div>
        )}
        {importSuccess && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-3 text-xs text-emerald-800 dark:text-emerald-300"
          >
            {importSuccess}
          </div>
        )}

        {/* Printable Planner Workspace */}
        <div className="toolora-print-sheet grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Priorities, Checklist & Notes */}
          <div className="lg:col-span-6 space-y-5">
            {/* Top 3 Priorities */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Top 3 Priorities ({plan.dateIso})
              </h3>
              {([0, 1, 2] as const).map((idx) => (
                <div key={idx} className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-xs font-bold flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    aria-label={`Priority ${idx + 1}`}
                    value={plan.priorities[idx]}
                    onChange={(e) => updatePriority(idx, e.target.value)}
                    placeholder={`Key outcome #${idx + 1}...`}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}
            </div>

            {/* Task Checklist */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Task Checklist ({completedTasks}/{plan.tasks.length})
                </h3>
                <span className="text-xs font-mono font-semibold text-blue-600 dark:text-blue-400">
                  {progressPct}%
                </span>
              </div>

              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-[width] duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <form onSubmit={handleAddTask} className="flex gap-2 print:hidden">
                <input
                  type="text"
                  aria-label="New task"
                  value={newTaskText}
                  onChange={(e) => setNewTaskText(e.target.value)}
                  placeholder="Add a task and press Enter..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-3.5 py-2 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>

              {plan.tasks.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  No tasks added yet. Capture your action items above.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {plan.tasks.map((task) => (
                    <li key={task.id} className="py-2 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleTask(task.id)}
                        className="flex items-center gap-2.5 text-left flex-1 min-w-0"
                      >
                        {task.done ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span
                          className={`text-sm break-words ${
                            task.done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {task.text}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete task ${task.text}`}
                        onClick={() => handleDeleteTask(task.id)}
                        className="p-1 text-slate-400 hover:text-rose-600 print:hidden"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Notes */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
              <label
                htmlFor="planner-notes"
                className="block text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400"
              >
                Daily Notes & Reflections
              </label>
              <textarea
                id="planner-notes"
                rows={4}
                value={plan.notes}
                onChange={(e) => setPlan((prev) => ({ ...prev, notes: e.target.value }))}
                placeholder="Meeting takeaways, reminders, or end-of-day wrap-up..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Right Column: Hourly Time Blocks */}
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Hourly Time Blocks (06:00 – 22:00)
            </h3>
            <div className="space-y-1.5">
              {PLANNER_HOURS.map((hour) => (
                <div key={hour} className="flex items-center gap-2.5">
                  <span className="w-14 text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 shrink-0">
                    {hour}
                  </span>
                  <input
                    type="text"
                    aria-label={`Time block ${hour}`}
                    value={plan.timeBlocks[hour] ?? ''}
                    onChange={(e) => handleUpdateTimeBlock(hour, e.target.value)}
                    placeholder="—"
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-950"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default DailyPlannerTool;
