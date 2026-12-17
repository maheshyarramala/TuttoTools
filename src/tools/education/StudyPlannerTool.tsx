import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle2,
  Circle,
  Download,
  Edit3,
  GripVertical,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { downloadBlob } from '../../services/fileService';
import {
  addDaysIsoDate,
  computeStudyProgress,
  createDefaultStudyPlannerState,
  detectOverlappingStudyTasks,
  getLocalIsoDate,
  getWeekStartIso,
  parseStudyPlanImportJson,
  reorderStudyTasks,
  safeReadStorageJson,
  safeWriteStorageJson,
  STUDY_PLANNER_STORAGE_KEY,
  validateStudyTaskInput,
  type StudyPlannerState,
  type StudyPriority,
  type StudySubject,
  type StudyTask,
  type SubjectColor,
} from '../../services/education/studyToolsService';
import type { ToolDefinition } from '../../types/tool';

const COLOR_STYLES: Record<SubjectColor, { dot: string; tag: string; label: string }> = {
  blue: { dot: 'bg-blue-600', tag: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800', label: 'Blue' },
  emerald: { dot: 'bg-emerald-600', tag: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800', label: 'Emerald' },
  amber: { dot: 'bg-amber-500', tag: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800', label: 'Amber' },
  violet: { dot: 'bg-violet-600', tag: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800', label: 'Violet' },
  rose: { dot: 'bg-rose-600', tag: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800', label: 'Rose' },
  cyan: { dot: 'bg-cyan-600', tag: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800', label: 'Cyan' },
};

function isStudyPlannerState(raw: unknown): raw is StudyPlannerState {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      Array.isArray((raw as StudyPlannerState).subjects) &&
      Array.isArray((raw as StudyPlannerState).tasks),
  );
}

export default function StudyPlannerTool({ tool }: { tool: ToolDefinition }) {
  const todayIso = useMemo(() => getLocalIsoDate(), []);
  const [{ value: initialState, error: loadWarning }] = useState(() =>
    safeReadStorageJson<StudyPlannerState>(
      STUDY_PLANNER_STORAGE_KEY,
      createDefaultStudyPlannerState(todayIso),
      isStudyPlannerState,
    ),
  );

  const [state, setState] = useState<StudyPlannerState>(initialState);
  const [storageError, setStorageError] = useState<string | null>(loadWarning ?? null);
  const [viewMode, setViewMode] = useState<'list' | 'weekly'>('list');

  // Filters
  const [filterSubject, setFilterSubject] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'today' | 'upcoming' | 'pending' | 'completed'>('all');
  const [filterDate, setFilterDate] = useState<string>('');
  const [weekAnchor, setWeekAnchor] = useState<string>(() => getWeekStartIso(todayIso));

  // New subject form
  const [newSubName, setNewSubName] = useState('');
  const [newSubColor, setNewSubColor] = useState<SubjectColor>('blue');
  const [newSubChapter, setNewSubChapter] = useState('');

  // Task form
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState(initialState.subjects[0]?.id ?? '');
  const [chapter, setChapter] = useState('');
  const [topic, setTopic] = useState('');
  const [date, setDate] = useState(todayIso);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [durationMinutes, setDurationMinutes] = useState('60');
  const [priority, setPriority] = useState<StudyPriority>('medium');
  const [formError, setFormError] = useState<string | null>(null);

  // Import / clear feedback
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const res = safeWriteStorageJson(STUDY_PLANNER_STORAGE_KEY, state);
    queueMicrotask(() => {
      if (cancelled) return;
      if (!res.ok) setStorageError(res.error ?? 'Failed to persist study planner.');
      else setStorageError(null);
    });
    return () => {
      cancelled = true;
    };
  }, [state]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, StudySubject>();
    for (const s of state.subjects) map.set(s.id, s);
    return map;
  }, [state.subjects]);

  const overlapInfo = useMemo(() => detectOverlappingStudyTasks(state.tasks), [state.tasks]);
  const progress = useMemo(
    () => computeStudyProgress(state.tasks, todayIso, weekAnchor),
    [state.tasks, todayIso, weekAnchor],
  );

  const filteredTasks = useMemo(() => {
    return [...state.tasks]
      .sort((a, b) => a.order - b.order)
      .filter((t) => {
        if (filterSubject !== 'all' && t.subjectId !== filterSubject) return false;
        if (filterDate && t.date !== filterDate) return false;
        if (filterStatus === 'today' && t.date !== todayIso) return false;
        if (filterStatus === 'upcoming' && !(t.date > todayIso && !t.completed)) return false;
        if (filterStatus === 'pending' && t.completed) return false;
        if (filterStatus === 'completed' && !t.completed) return false;
        return true;
      });
  }, [state.tasks, filterSubject, filterDate, filterStatus, todayIso]);

  const resetTaskForm = () => {
    setEditingTaskId(null);
    setTitle('');
    setChapter('');
    setTopic('');
    setDate(todayIso);
    setStartTime('09:00');
    setEndTime('10:00');
    setDurationMinutes('60');
    setPriority('medium');
    setFormError(null);
  };

  const handleSaveTask = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateStudyTaskInput({
      title,
      date,
      startTime,
      endTime,
      durationMinutes: Number(durationMinutes),
    });
    if (!validation.valid) {
      setFormError(validation.error ?? 'Invalid study task.');
      return;
    }
    setFormError(null);

    if (editingTaskId) {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) =>
          t.id === editingTaskId
            ? {
                ...t,
                title: title.trim(),
                subjectId: subjectId || prev.subjects[0]?.id || 'general',
                chapter: chapter.trim(),
                topic: topic.trim(),
                date,
                startTime,
                endTime,
                durationMinutes: validation.computedDuration,
                priority,
              }
            : t,
        ),
      }));
      setNotice({ kind: 'success', text: 'Study task updated.' });
    } else {
      const nextOrder = state.tasks.reduce((max, t) => Math.max(max, t.order), -1) + 1;
      const newTask: StudyTask = {
        id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: title.trim(),
        subjectId: subjectId || state.subjects[0]?.id || 'general',
        chapter: chapter.trim(),
        topic: topic.trim(),
        date,
        startTime,
        endTime,
        durationMinutes: validation.computedDuration,
        priority,
        completed: false,
        order: nextOrder,
      };
      setState((prev) => ({ ...prev, tasks: [...prev.tasks, newTask] }));
      setNotice({ kind: 'success', text: 'Study task added to schedule.' });
    }
    resetTaskForm();
  };

  const handleEditTask = (t: StudyTask) => {
    setEditingTaskId(t.id);
    setTitle(t.title);
    setSubjectId(t.subjectId);
    setChapter(t.chapter);
    setTopic(t.topic);
    setDate(t.date);
    setStartTime(t.startTime);
    setEndTime(t.endTime);
    setDurationMinutes(String(t.durationMinutes));
    setPriority(t.priority);
    setFormError(null);
  };

  const handleAddSubject = (e: FormEvent) => {
    e.preventDefault();
    const clean = newSubName.trim();
    if (!clean) return;
    const chapters = newSubChapter
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const id = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nextSub: StudySubject = { id, name: clean, color: newSubColor, chapters };
    setState((prev) => ({ ...prev, subjects: [...prev.subjects, nextSub] }));
    if (!subjectId) setSubjectId(id);
    setNewSubName('');
    setNewSubChapter('');
  };

  const handleToggleComplete = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
    }));
  };

  const handleDeleteTask = (id: string) => {
    setState((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== id) }));
    if (editingTaskId === id) resetTaskForm();
  };

  const handleMoveTask = (id: string, dir: -1 | 1) => {
    const ordered = [...state.tasks].sort((a, b) => a.order - b.order);
    const idx = ordered.findIndex((t) => t.id === id);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= ordered.length) return;
    setState((prev) => ({
      ...prev,
      tasks: reorderStudyTasks(prev.tasks, id, ordered[target].id),
    }));
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `tuttotools-study-plan-${todayIso}.json`);
    setNotice({ kind: 'success', text: 'Study plan JSON exported.' });
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseStudyPlanImportJson(text);
      if (!parsed.ok || !parsed.data) {
        setNotice({ kind: 'error', text: parsed.error ?? 'Invalid JSON file.' });
        return;
      }
      setState(parsed.data);
      setSubjectId(parsed.data.subjects[0]?.id ?? '');
      setNotice({
        kind: 'success',
        text: `Imported ${parsed.data.subjects.length} subjects and ${parsed.data.tasks.length} tasks.`,
      });
    } catch {
      setNotice({ kind: 'error', text: 'Could not read the selected file.' });
    }
  };

  const handleClearAllConfirmed = () => {
    setState({ subjects: [], tasks: [] });
    setSubjectId('');
    setConfirmClearAll(false);
    resetTaskForm();
    setNotice({ kind: 'success', text: 'All study planner entries cleared locally.' });
  };

  const activeSubjectChapters = subjectMap.get(subjectId)?.chapters ?? [];

  return (
    <ToolWorkspace
      tool={tool}
      hideResetButton
      headerActions={
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Import study plan JSON file"
            onChange={(e) => {
              void handleImportFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      }
    >
      <div className="space-y-5">
        {storageError && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {storageError}
          </div>
        )}

        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
              notice.kind === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            {notice.text}
          </div>
        )}

        {/* Progress KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Today&apos;s Schedule</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-zinc-950 tabular-nums dark:text-white">
              {progress.todayCompletedCount} / {progress.todayTasksCount}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-slate-400">tasks done today</p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Completed vs Pending</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
              {progress.completedTasks} <span className="text-sm font-normal text-zinc-400">/</span>{' '}
              <span className="text-zinc-900 dark:text-white">{progress.pendingTasks}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-slate-400">
              {progress.upcomingTasksCount} upcoming tasks
            </p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Planned Study Hours</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-zinc-950 tabular-nums dark:text-white">
              {progress.completedHours.toFixed(1)}h{' '}
              <span className="text-sm font-normal text-zinc-500">/ {progress.totalPlannedHours.toFixed(1)}h</span>
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-slate-400">total scheduled time</p>
          </div>
          <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Weekly Progress</p>
            <p className="mt-1 font-mono text-xl font-extrabold text-blue-700 tabular-nums dark:text-blue-400">
              {progress.weeklyCompletionPercent}%
            </p>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-blue-600 transition-all"
                style={{ width: `${progress.weeklyCompletionPercent}%` }}
              />
            </div>
          </div>
        </div>

        {/* Overlap Warnings */}
        {overlapInfo.warnings.length > 0 && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            <div>
              <p className="font-semibold">
                Schedule overlap detected ({overlapInfo.warnings.length}{' '}
                {overlapInfo.warnings.length === 1 ? 'conflict' : 'conflicts'}):
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {overlapInfo.warnings.slice(0, 4).map((w) => (
                  <li key={`${w.taskAId}-${w.taskBId}`}>
                    {w.date}: &ldquo;{w.taskATitle}&rdquo; overlaps with &ldquo;{w.taskBTitle}&rdquo;
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Task & Subject Management */}
          <div className="space-y-4 lg:col-span-5">
            <form
              onSubmit={handleSaveTask}
              className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                  {editingTaskId ? 'Edit Study Task' : 'Add Study Task'}
                </h2>
                {editingTaskId && (
                  <button
                    type="button"
                    onClick={resetTaskForm}
                    className="min-h-8 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    Cancel edit
                  </button>
                )}
              </div>

              {formError && (
                <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {formError}
                </p>
              )}

              <div>
                <label htmlFor="sp-title" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Task Title
                </label>
                <input
                  id="sp-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Solve Electrostatics Chapter 2"
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sp-subject" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Subject
                  </label>
                  <select
                    id="sp-subject"
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {state.subjects.length === 0 ? (
                      <option value="general">General Study</option>
                    ) : (
                      state.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label htmlFor="sp-priority" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Priority
                  </label>
                  <select
                    id="sp-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as StudyPriority)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="high">High Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="low">Low Priority</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="sp-chapter" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Chapter
                  </label>
                  <input
                    id="sp-chapter"
                    type="text"
                    list="sp-chapter-suggestions"
                    value={chapter}
                    onChange={(e) => setChapter(e.target.value)}
                    placeholder="Chapter name"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <datalist id="sp-chapter-suggestions">
                    {activeSubjectChapters.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label htmlFor="sp-topic" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Topic
                  </label>
                  <input
                    id="sp-topic"
                    type="text"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Specific topic"
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="col-span-2">
                  <label htmlFor="sp-date" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Study Date
                  </label>
                  <input
                    id="sp-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm tabular-nums text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="sp-start" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Start
                  </label>
                  <input
                    id="sp-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-sm tabular-nums text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="sp-end" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    End
                  </label>
                  <input
                    id="sp-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-sm tabular-nums text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sp-duration" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Estimated Study Duration (minutes)
                </label>
                <input
                  id="sp-duration"
                  type="number"
                  min="5"
                  max="720"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm tabular-nums text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {editingTaskId ? 'Save Task Changes' : 'Add Study Task'}
              </button>
            </form>

            {/* Subject Manager */}
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                Subjects &amp; Color Labels
              </h2>
              <form onSubmit={handleAddSubject} className="space-y-2.5">
                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label="New subject name"
                    value={newSubName}
                    onChange={(e) => setNewSubName(e.target.value)}
                    placeholder="Subject name (e.g. Organic Chemistry)"
                    className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <select
                    aria-label="Subject color"
                    value={newSubColor}
                    onChange={(e) => setNewSubColor(e.target.value as SubjectColor)}
                    className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {(Object.keys(COLOR_STYLES) as SubjectColor[]).map((c) => (
                      <option key={c} value={c}>
                        {COLOR_STYLES[c].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Initial chapters comma separated"
                    value={newSubChapter}
                    onChange={(e) => setNewSubChapter(e.target.value)}
                    placeholder="Chapters (comma-separated, optional)"
                    className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-xs text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-4 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    Add Subject
                  </button>
                </div>
              </form>

              {state.subjects.length > 0 && (
                <div className="divide-y divide-zinc-100 border-t border-zinc-100 pt-2 dark:divide-slate-800 dark:border-slate-800">
                  {state.subjects.map((sub) => (
                    <div key={sub.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${COLOR_STYLES[sub.color].dot}`} />
                        <span className="truncate font-semibold text-zinc-900 dark:text-slate-100">{sub.name}</span>
                        {sub.chapters.length > 0 && (
                          <span className="truncate text-zinc-500 dark:text-slate-400">
                            · {sub.chapters.length} ch
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete subject ${sub.name}`}
                        onClick={() =>
                          setState((prev) => ({
                            ...prev,
                            subjects: prev.subjects.filter((s) => s.id !== sub.id),
                          }))
                        }
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Schedule Views & Task List */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 pb-3 dark:border-slate-800">
                <div
                  role="tablist"
                  aria-label="Planner view mode"
                  className="inline-flex rounded-lg border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-700 dark:bg-slate-950"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'list'}
                    onClick={() => setViewMode('list')}
                    className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                      viewMode === 'list'
                        ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                    }`}
                  >
                    Task Schedule ({filteredTasks.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={viewMode === 'weekly'}
                    onClick={() => setViewMode('weekly')}
                    className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                      viewMode === 'weekly'
                        ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                    }`}
                  >
                    Weekly Calendar
                  </button>
                </div>

                {!confirmClearAll ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/30"
                  >
                    Clear All
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleClearAllConfirmed}
                      className="min-h-9 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>

              {viewMode === 'list' ? (
                <div className="mt-3 space-y-3">
                  {/* Filters */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      aria-label="Filter by subject"
                      value={filterSubject}
                      onChange={(e) => setFilterSubject(e.target.value)}
                      className="min-h-[44px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="all">All Subjects</option>
                      {state.subjects.map((sub) => (
                        <option key={sub.id} value={sub.id}>
                          {sub.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Filter by status"
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
                      className="min-h-[44px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-medium text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="all">All Statuses</option>
                      <option value="today">Today ({todayIso})</option>
                      <option value="upcoming">Upcoming</option>
                      <option value="pending">Pending Only</option>
                      <option value="completed">Completed Only</option>
                    </select>
                    <div className="flex gap-1.5">
                      <input
                        type="date"
                        aria-label="Filter by specific date"
                        value={filterDate}
                        onChange={(e) => setFilterDate(e.target.value)}
                        className="min-h-[44px] flex-1 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs tabular-nums text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      {filterDate && (
                        <button
                          type="button"
                          onClick={() => setFilterDate('')}
                          className="min-h-[44px] rounded-lg border border-zinc-200 px-2.5 text-xs font-semibold text-zinc-600 dark:border-slate-700 dark:text-slate-300"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-300 px-4 py-8 text-center text-sm text-zinc-500 dark:border-slate-700 dark:text-slate-400">
                      No study tasks match the active filter. Add a task on the left or clear filters.
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {filteredTasks.map((task) => {
                        const sub = subjectMap.get(task.subjectId);
                        const color = sub ? COLOR_STYLES[sub.color] : COLOR_STYLES.blue;
                        const hasOverlap = overlapInfo.overlappingTaskIds.has(task.id);
                        return (
                          <li
                            key={task.id}
                            draggable
                            onDragStart={() => setDragTaskId(task.id)}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={() => {
                              if (dragTaskId && dragTaskId !== task.id) {
                                setState((prev) => ({
                                  ...prev,
                                  tasks: reorderStudyTasks(prev.tasks, dragTaskId, task.id),
                                }));
                              }
                              setDragTaskId(null);
                            }}
                            className={`rounded-xl border p-3 transition-colors ${
                              task.completed
                                ? 'border-zinc-200 bg-zinc-50/70 dark:border-slate-800 dark:bg-slate-950/50'
                                : hasOverlap
                                  ? 'border-amber-300 bg-amber-50/40 dark:border-amber-800 dark:bg-amber-950/20'
                                  : 'border-zinc-200 bg-white dark:border-slate-800 dark:bg-slate-950/80'
                            }`}
                          >
                            <div className="flex items-start gap-2.5">
                              <button
                                type="button"
                                aria-label={task.completed ? `Mark "${task.title}" pending` : `Mark "${task.title}" completed`}
                                onClick={() => handleToggleComplete(task.id)}
                                className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-emerald-700 dark:text-slate-400 dark:hover:bg-slate-800"
                              >
                                {task.completed ? (
                                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Circle className="h-5 w-5" />
                                )}
                              </button>

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span
                                    className={`text-sm font-bold ${
                                      task.completed
                                        ? 'line-through text-zinc-400 dark:text-slate-500'
                                        : 'text-zinc-950 dark:text-white'
                                    }`}
                                  >
                                    {task.title}
                                  </span>
                                  {hasOverlap && (
                                    <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                                      · Time overlap
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600 tabular-nums dark:text-slate-400">
                                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800 dark:text-slate-200">
                                    <span className={`h-2 w-2 rounded-full ${color.dot}`} />
                                    {sub?.name ?? 'General'}
                                  </span>
                                  {(task.chapter || task.topic) && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {[task.chapter, task.topic].filter(Boolean).join(' / ')}
                                      </span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {task.date} ({task.startTime}–{task.endTime}, {task.durationMinutes}m)
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="capitalize">{task.priority} priority</span>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-0.5">
                                <span
                                  className="hidden cursor-grab items-center px-1 text-zinc-400 sm:inline-flex"
                                  title="Drag to reorder"
                                >
                                  <GripVertical className="h-4 w-4" aria-hidden="true" />
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Move ${task.title} up`}
                                  onClick={() => handleMoveTask(task.id, -1)}
                                  className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-slate-800"
                                >
                                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Move ${task.title} down`}
                                  onClick={() => handleMoveTask(task.id, 1)}
                                  className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-slate-800"
                                >
                                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Edit ${task.title}`}
                                  onClick={() => handleEditTask(task)}
                                  className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-blue-700 dark:hover:bg-slate-800"
                                >
                                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${task.title}`}
                                  onClick={() => handleDeleteTask(task.id)}
                                  className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 tabular-nums dark:text-slate-300">
                      <Calendar className="h-4 w-4 text-blue-600" aria-hidden="true" />
                      Week of {weekAnchor} ({Math.round(progress.weeklyPlannedMinutes / 60 * 10) / 10}h planned)
                    </p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setWeekAnchor(addDaysIsoDate(weekAnchor, -7))}
                        className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Prev Week
                      </button>
                      <button
                        type="button"
                        onClick={() => setWeekAnchor(getWeekStartIso(todayIso))}
                        className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        This Week
                      </button>
                      <button
                        type="button"
                        onClick={() => setWeekAnchor(addDaysIsoDate(weekAnchor, 7))}
                        className="min-h-9 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:text-slate-200"
                      >
                        Next Week
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
                    {progress.weekDates.map((wd) => {
                      const dayTasks = state.tasks
                        .filter((t) => t.date === wd.date)
                        .sort((a, b) => a.startTime.localeCompare(b.startTime));
                      const isToday = wd.date === todayIso;
                      return (
                        <div
                          key={wd.date}
                          className={`flex min-h-[140px] flex-col rounded-xl border p-2.5 ${
                            isToday
                              ? 'border-blue-400 bg-blue-50/40 dark:border-blue-700 dark:bg-blue-950/30'
                              : 'border-zinc-200 bg-[#FAFAF8] dark:border-slate-800 dark:bg-slate-950/60'
                          }`}
                        >
                          <div className="border-b border-zinc-200 pb-1.5 dark:border-slate-800">
                            <p className="text-xs font-bold text-zinc-900 dark:text-white">{wd.label}</p>
                            <p className="font-mono text-[11px] text-zinc-500 tabular-nums dark:text-slate-400">
                              {wd.date.slice(5)} · {(wd.plannedMinutes / 60).toFixed(1)}h
                            </p>
                          </div>
                          <div className="mt-2 flex-1 space-y-1.5">
                            {dayTasks.length === 0 ? (
                              <p className="text-[11px] text-zinc-400 dark:text-slate-600">Free</p>
                            ) : (
                              dayTasks.map((t) => {
                                const sub = subjectMap.get(t.subjectId);
                                const dotClass = sub ? COLOR_STYLES[sub.color].dot : 'bg-blue-600';
                                return (
                                  <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => handleToggleComplete(t.id)}
                                    className={`w-full rounded-lg border px-2 py-1.5 text-left text-[11px] transition-colors ${
                                      t.completed
                                        ? 'border-zinc-200 bg-white/60 text-zinc-400 line-through dark:border-slate-800 dark:bg-slate-900/40'
                                        : 'border-zinc-200 bg-white text-zinc-800 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                                    }`}
                                  >
                                    <span className="flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                                      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                                      {t.startTime}
                                    </span>
                                    <span className="mt-0.5 block truncate font-semibold">{t.title}</span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
