import {
  Bell,
  BellOff,
  CheckCircle2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  computeFocusStatistics,
  computeRemainingMsFromEpoch,
  DEFAULT_FOCUS_SETTINGS,
  FOCUS_TIMER_STORAGE_KEY,
  getLocalIsoDate,
  getNextFocusPhase,
  getPhaseDurationMs,
  safeReadStorageJson,
  safeWriteStorageJson,
  type FocusPhase,
  type FocusSessionEntry,
  type FocusTimerPersistedState,
  type FocusTimerSettings,
} from '../../services/education/studyToolsService';
import { playWebAudioChime } from '../../services/productivity/productivityService';
import type { ToolDefinition } from '../../types/tool';

function formatTimerClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function createDefaultPersistedFocusState(): FocusTimerPersistedState {
  return {
    settings: { ...DEFAULT_FOCUS_SETTINGS },
    subjects: ['Mathematics', 'Physics', 'Computer Science', 'Reading & Notes'],
    selectedSubject: 'Mathematics',
    studyGoal: 'Complete 2 focused problem-solving blocks',
    phase: 'focus',
    isRunning: false,
    endEpochMs: null,
    remainingMs: DEFAULT_FOCUS_SETTINGS.focusMinutes * 60_000,
    completedFocusInCycle: 0,
    history: [],
  };
}

function isPersistedFocusState(raw: unknown): raw is FocusTimerPersistedState {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      (raw as FocusTimerPersistedState).settings &&
      Array.isArray((raw as FocusTimerPersistedState).subjects) &&
      Array.isArray((raw as FocusTimerPersistedState).history),
  );
}

const PHASE_LABELS: Record<FocusPhase, string> = {
  focus: 'Focus Session',
  'short-break': 'Short Break',
  'long-break': 'Long Break',
};

function resolveInitialFocusBoot(raw: FocusTimerPersistedState): {
  phase: FocusPhase;
  completedFocusInCycle: number;
  history: FocusSessionEntry[];
  isRunning: boolean;
  endEpochMs: number | null;
  remainingMs: number;
  settledNotice: string | null;
} {
  const now = Date.now();
  if (raw.isRunning && raw.endEpochMs !== null) {
    const rem = computeRemainingMsFromEpoch(raw.endEpochMs, now);
    if (rem > 0) {
      return {
        phase: raw.phase,
        completedFocusInCycle: raw.completedFocusInCycle || 0,
        history: raw.history,
        isRunning: true,
        endEpochMs: raw.endEpochMs,
        remainingMs: rem,
        settledNotice: null,
      };
    }

    const phaseDurationMins = Math.round(getPhaseDurationMs(raw.phase, raw.settings) / 60_000);
    const entry: FocusSessionEntry = {
      id: `fs-${now}-${Math.random().toString(36).slice(2, 6)}`,
      subject: raw.selectedSubject || 'General Study',
      goal: raw.studyGoal.trim(),
      phase: raw.phase,
      minutes: phaseDurationMins,
      completedAt: new Date(raw.endEpochMs).toISOString(),
      date: getLocalIsoDate(),
    };
    const { nextPhase, nextCompletedFocusInCycle } = getNextFocusPhase(
      raw.phase,
      raw.completedFocusInCycle || 0,
      raw.settings.sessionsBeforeLongBreak,
    );
    const nextDur = getPhaseDurationMs(nextPhase, raw.settings);
    return {
      phase: nextPhase,
      completedFocusInCycle: nextCompletedFocusInCycle,
      history: [entry, ...raw.history].slice(0, 200),
      isRunning: false,
      endEpochMs: null,
      remainingMs: nextDur,
      settledNotice: `${PHASE_LABELS[raw.phase]} completed while away! Switched to ${PHASE_LABELS[nextPhase]}.`,
    };
  }

  return {
    phase: raw.phase,
    completedFocusInCycle: raw.completedFocusInCycle || 0,
    history: raw.history,
    isRunning: false,
    endEpochMs: null,
    remainingMs: Math.max(0, raw.remainingMs ?? getPhaseDurationMs(raw.phase, raw.settings)),
    settledNotice: null,
  };
}

export default function StudyFocusTimerTool({ tool }: { tool: ToolDefinition }) {
  const todayIso = useMemo(() => getLocalIsoDate(), []);

  const [{ initialRaw, loadWarning, boot }] = useState(() => {
    const read = safeReadStorageJson<FocusTimerPersistedState>(
      FOCUS_TIMER_STORAGE_KEY,
      createDefaultPersistedFocusState(),
      isPersistedFocusState,
    );
    return {
      initialRaw: read.value,
      loadWarning: read.error,
      boot: resolveInitialFocusBoot(read.value),
    };
  });

  // Reconcile timestamp-based countdown immediately on mount if saved while running
  const [settings, setSettings] = useState<FocusTimerSettings>(initialRaw.settings);
  const [subjects, setSubjects] = useState<string[]>(initialRaw.subjects);
  const [selectedSubject, setSelectedSubject] = useState<string>(initialRaw.selectedSubject);
  const [studyGoal, setStudyGoal] = useState<string>(initialRaw.studyGoal);
  const [phase, setPhase] = useState<FocusPhase>(boot.phase);
  const [completedFocusInCycle, setCompletedFocusInCycle] = useState<number>(boot.completedFocusInCycle);
  const [history, setHistory] = useState<FocusSessionEntry[]>(boot.history);

  const [isRunning, setIsRunning] = useState<boolean>(boot.isRunning);
  const [endEpochMs, setEndEpochMs] = useState<number | null>(boot.endEpochMs);
  const [remainingMs, setRemainingMs] = useState<number>(boot.remainingMs);

  const [newSubjectInput, setNewSubjectInput] = useState('');
  const [storageError, setStorageError] = useState<string | null>(loadWarning ?? null);
  const [notice, setNotice] = useState<string | null>(boot.settledNotice);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  const completingLockRef = useRef<number | null>(null);

  // Persist state cleanly
  useEffect(() => {
    let cancelled = false;
    const payload: FocusTimerPersistedState = {
      settings,
      subjects,
      selectedSubject,
      studyGoal,
      phase,
      isRunning,
      endEpochMs,
      remainingMs,
      completedFocusInCycle,
      history,
    };
    const res = safeWriteStorageJson(FOCUS_TIMER_STORAGE_KEY, payload);
    queueMicrotask(() => {
      if (cancelled) return;
      if (!res.ok) setStorageError(res.error ?? 'Failed to save focus timer state.');
      else setStorageError(null);
    });
    return () => {
      cancelled = true;
    };
  }, [
    settings,
    subjects,
    selectedSubject,
    studyGoal,
    phase,
    isRunning,
    endEpochMs,
    remainingMs,
    completedFocusInCycle,
    history,
  ]);

  const notifyPhaseFinished = useCallback(
    (finishedPhase: FocusPhase) => {
      if (settings.soundEnabled) {
        playWebAudioChime();
      }
      if (
        settings.notificationsEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          new window.Notification(`${PHASE_LABELS[finishedPhase]} Complete`, {
            body:
              finishedPhase === 'focus'
                ? `Completed ${settings.focusMinutes} min focus session on ${selectedSubject}.`
                : 'Break complete — ready for your next focus session.',
          });
        } catch {
          // Notification construction may fail in restricted webviews
        }
      }
    },
    [settings.soundEnabled, settings.notificationsEnabled, settings.focusMinutes, selectedSubject],
  );

  const handlePhaseComplete = useCallback(
    (completedEpochMarker: number) => {
      if (completingLockRef.current === completedEpochMarker) return;
      completingLockRef.current = completedEpochMarker;

      const phaseDurationMins = Math.round(getPhaseDurationMs(phase, settings) / 60_000);
      const entry: FocusSessionEntry = {
        id: `fs-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        subject: selectedSubject || 'General Study',
        goal: studyGoal.trim(),
        phase,
        minutes: phaseDurationMins,
        completedAt: new Date().toISOString(),
        date: getLocalIsoDate(),
      };
      setHistory((prev) => [entry, ...prev].slice(0, 200));

      notifyPhaseFinished(phase);

      const { nextPhase, nextCompletedFocusInCycle } = getNextFocusPhase(
        phase,
        completedFocusInCycle,
        settings.sessionsBeforeLongBreak,
      );
      const nextDur = getPhaseDurationMs(nextPhase, settings);
      setPhase(nextPhase);
      setCompletedFocusInCycle(nextCompletedFocusInCycle);
      setNotice(`${PHASE_LABELS[phase]} completed! Switched to ${PHASE_LABELS[nextPhase]}.`);

      if (settings.autoAdvance) {
        const nextEnd = Date.now() + nextDur;
        setRemainingMs(nextDur);
        setEndEpochMs(nextEnd);
        setIsRunning(true);
      } else {
        setRemainingMs(nextDur);
        setEndEpochMs(null);
        setIsRunning(false);
      }
    },
    [
      phase,
      settings,
      selectedSubject,
      studyGoal,
      completedFocusInCycle,
      notifyPhaseFinished,
    ],
  );

  // Timestamp-driven ticker + visibilitychange reconciliation (strict cleanup, zero duplicates)
  useEffect(() => {
    if (!isRunning || endEpochMs === null) return;

    const syncFromClock = () => {
      const left = computeRemainingMsFromEpoch(endEpochMs, Date.now());
      if (left <= 0) {
        setRemainingMs(0);
        handlePhaseComplete(endEpochMs);
      } else {
        setRemainingMs(left);
      }
    };

    syncFromClock();
    const intervalId = window.setInterval(syncFromClock, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncFromClock();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isRunning, endEpochMs, handlePhaseComplete]);

  const handleStartOrResume = () => {
    const startMs = remainingMs > 0 ? remainingMs : getPhaseDurationMs(phase, settings);
    setRemainingMs(startMs);
    setEndEpochMs(Date.now() + startMs);
    setIsRunning(true);
    setNotice(null);
  };

  const handlePause = () => {
    if (!isRunning || endEpochMs === null) return;
    const left = computeRemainingMsFromEpoch(endEpochMs, Date.now());
    setRemainingMs(left);
    setEndEpochMs(null);
    setIsRunning(false);
  };

  const handleResetTimer = () => {
    const full = getPhaseDurationMs(phase, settings);
    setIsRunning(false);
    setEndEpochMs(null);
    setRemainingMs(full);
  };

  const handleSwitchPhase = (target: FocusPhase) => {
    const full = getPhaseDurationMs(target, settings);
    setIsRunning(false);
    setEndEpochMs(null);
    setPhase(target);
    setRemainingMs(full);
  };

  const handleSkipPhase = () => {
    const { nextPhase, nextCompletedFocusInCycle } = getNextFocusPhase(
      phase,
      completedFocusInCycle,
      settings.sessionsBeforeLongBreak,
    );
    setCompletedFocusInCycle(nextCompletedFocusInCycle);
    handleSwitchPhase(nextPhase);
  };

  const handleSettingChange = (patch: Partial<FocusTimerSettings>) => {
    const updated = { ...settings, ...patch };
    setSettings(updated);
    if (!isRunning) {
      setRemainingMs(getPhaseDurationMs(phase, updated));
      setEndEpochMs(null);
    }
  };

  const handleToggleNotifications = async () => {
    if (settings.notificationsEnabled) {
      setSettings((s) => ({ ...s, notificationsEnabled: false }));
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotice('Browser desktop notifications are not supported in this browser.');
      return;
    }
    if (window.Notification.permission === 'granted') {
      setSettings((s) => ({ ...s, notificationsEnabled: true }));
      return;
    }
    if (window.Notification.permission === 'denied') {
      setNotice('Notification permission was previously blocked in browser settings.');
      return;
    }
    try {
      const permission = await window.Notification.requestPermission();
      if (permission === 'granted') {
        setSettings((s) => ({ ...s, notificationsEnabled: true }));
      } else {
        setNotice('Notification permission was declined; timer chime and banner still alert you.');
      }
    } catch {
      setNotice('Unable to request notification permission.');
    }
  };

  const handleAddSubject = () => {
    const name = newSubjectInput.trim();
    if (!name) return;
    if (!subjects.includes(name)) {
      setSubjects((prev) => [...prev, name.slice(0, 60)]);
    }
    setSelectedSubject(name.slice(0, 60));
    setNewSubjectInput('');
  };

  const stats = useMemo(() => computeFocusStatistics(history, todayIso), [history, todayIso]);
  const totalPhaseMs = getPhaseDurationMs(phase, settings);
  const progressFraction = totalPhaseMs > 0 ? Math.max(0, Math.min(1, 1 - remainingMs / totalPhaseMs)) : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressFraction);
  const maxWeeklyMinutes = Math.max(25, ...stats.weeklySeries.map((d) => d.minutes));

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        const fresh = createDefaultPersistedFocusState();
        setSettings(fresh.settings);
        setPhase('focus');
        setIsRunning(false);
        setEndEpochMs(null);
        setRemainingMs(fresh.remainingMs);
        setCompletedFocusInCycle(0);
        setNotice('Focus timer settings reset to Pomodoro defaults (25 / 5 / 15 min).');
      }}
    >
      <div className="space-y-4">
        {storageError && (
          <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {storageError}
          </div>
        )}
        {notice && (
          <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {notice}
            </span>
            <button type="button" onClick={() => setNotice(null)} className="underline">
              Dismiss
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Timer Stage */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/70">
            {/* Phase Switcher */}
            <div role="tablist" aria-label="Study timer phase" className="grid grid-cols-3 rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-800 dark:bg-slate-900">
              {(['focus', 'short-break', 'long-break'] as FocusPhase[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={phase === p}
                  onClick={() => handleSwitchPhase(p)}
                  className={`min-h-10 rounded-lg px-2 text-xs font-semibold transition-colors ${
                    phase === p
                      ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                  }`}
                >
                  {PHASE_LABELS[p]}
                </button>
              ))}
            </div>

            {/* SVG Clock & Countdown */}
            <div className="flex flex-col items-center justify-center py-3">
              <div className="relative flex items-center justify-center">
                <svg width="204" height="204" viewBox="0 0 204 204" aria-hidden="true" className="-rotate-90">
                  <circle
                    cx="102"
                    cy="102"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    className="text-zinc-200 dark:text-slate-800"
                  />
                  <circle
                    cx="102"
                    cy="102"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeDashoffset}
                    className={
                      phase === 'focus'
                        ? 'text-blue-600 transition-all duration-300'
                        : phase === 'short-break'
                          ? 'text-emerald-600 transition-all duration-300'
                          : 'text-amber-500 transition-all duration-300'
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-slate-400">
                    {PHASE_LABELS[phase]}
                  </span>
                  <span
                    data-testid="focus-timer-display"
                    className="mt-1 font-mono text-4xl font-bold tracking-tight text-zinc-900 tabular-nums dark:text-white"
                  >
                    {formatTimerClock(remainingMs)}
                  </span>
                  <span className="mt-1 text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                    Cycle {completedFocusInCycle}/{settings.sessionsBeforeLongBreak}
                  </span>
                </div>
              </div>

              {/* Primary Controls (minimum 44px height) */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                {!isRunning ? (
                  <button
                    type="button"
                    onClick={handleStartOrResume}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    {remainingMs < totalPhaseMs && remainingMs > 0 ? 'Resume' : 'Start Focus'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handlePause}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-amber-600 px-6 text-sm font-semibold text-white hover:bg-amber-700"
                  >
                    <Pause className="h-4 w-4" aria-hidden="true" />
                    Pause
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleResetTimer}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-[#FAFAF8] px-4 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Reset
                </button>

                <button
                  type="button"
                  onClick={handleSkipPhase}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-zinc-200 bg-[#FAFAF8] px-4 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <SkipForward className="h-4 w-4" aria-hidden="true" />
                  Skip Phase
                </button>
              </div>
            </div>

            {/* Subject & Goal */}
            <div className="grid grid-cols-1 gap-3 border-t border-zinc-100 pt-4 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <label htmlFor="focus-subject" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Study Subject
                </label>
                <select
                  id="focus-subject"
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {subjects.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    placeholder="Add subject..."
                    aria-label="Custom study subject"
                    value={newSubjectInput}
                    onChange={(e) => setNewSubjectInput(e.target.value)}
                    className="min-h-10 flex-1 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubject}
                    className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="focus-goal" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Session Study Goal (Optional)
                </label>
                <input
                  id="focus-goal"
                  type="text"
                  placeholder="e.g., Finish Chapter 4 practice problems"
                  value={studyGoal}
                  onChange={(e) => setStudyGoal(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleSettingChange({ soundEnabled: !settings.soundEnabled })}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {settings.soundEnabled ? <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> : <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />}
                    {settings.soundEnabled ? 'Chime On' : 'Chime Off'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleNotifications()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {settings.notificationsEnabled ? <Bell className="h-3.5 w-3.5" aria-hidden="true" /> : <BellOff className="h-3.5 w-3.5" aria-hidden="true" />}
                    {settings.notificationsEnabled ? 'Alerts On' : 'Browser Alerts'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Settings & Daily/Weekly Stats */}
          <div className="space-y-4 lg:col-span-5">
            {/* KPI Summary */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">Today</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                  {stats.todayFocusMinutes}m
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-slate-400">{stats.todaySessions} sessions</p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">7-Day Total</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-900 dark:text-white">
                  {stats.weekFocusMinutes}m
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">Completed</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {stats.completedFocusSessions}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-slate-400">{stats.totalFocusMinutes}m all-time</p>
              </div>
            </div>

            {/* Duration Customization */}
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Timer Intervals (Minutes)</h3>
                <button
                  type="button"
                  onClick={() => handleSettingChange({ ...DEFAULT_FOCUS_SETTINGS })}
                  className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400"
                >
                  Pomodoro 25/5/15
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div>
                  <label htmlFor="ft-focus-min" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                    Focus
                  </label>
                  <input
                    id="ft-focus-min"
                    type="number"
                    min="1"
                    max="180"
                    value={settings.focusMinutes}
                    onChange={(e) => handleSettingChange({ focusMinutes: Math.max(1, Number(e.target.value) || 25) })}
                    className="mt-1 min-h-10 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ft-short-min" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                    Short Break
                  </label>
                  <input
                    id="ft-short-min"
                    type="number"
                    min="1"
                    max="60"
                    value={settings.shortBreakMinutes}
                    onChange={(e) => handleSettingChange({ shortBreakMinutes: Math.max(1, Number(e.target.value) || 5) })}
                    className="mt-1 min-h-10 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ft-long-min" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                    Long Break
                  </label>
                  <input
                    id="ft-long-min"
                    type="number"
                    min="1"
                    max="90"
                    value={settings.longBreakMinutes}
                    onChange={(e) => handleSettingChange({ longBreakMinutes: Math.max(1, Number(e.target.value) || 15) })}
                    className="mt-1 min-h-10 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="ft-cycles" className="block text-[11px] font-semibold text-zinc-600 dark:text-slate-400">
                    Cycle Length
                  </label>
                  <input
                    id="ft-cycles"
                    type="number"
                    min="1"
                    max="10"
                    value={settings.sessionsBeforeLongBreak}
                    onChange={(e) =>
                      handleSettingChange({ sessionsBeforeLongBreak: Math.max(1, Number(e.target.value) || 4) })
                    }
                    className="mt-1 min-h-10 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={settings.autoAdvance}
                  onChange={(e) => handleSettingChange({ autoAdvance: e.target.checked })}
                  className="rounded accent-blue-600"
                />
                Auto-start next focus/break session when timer finishes
              </label>
            </div>

            {/* 7-Day Bar Chart */}
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Weekly Study Trend (Minutes)</h3>
              <div className="mt-3 grid h-28 grid-cols-7 items-end gap-2">
                {stats.weeklySeries.map((day) => {
                  const pct = Math.max(6, Math.round((day.minutes / maxWeeklyMinutes) * 100));
                  return (
                    <div key={day.date} className="flex h-full flex-col items-center justify-end gap-1">
                      <span className="font-mono text-[10px] text-zinc-500 tabular-nums dark:text-slate-400">
                        {day.minutes > 0 ? `${day.minutes}` : ''}
                      </span>
                      <div
                        className="w-full rounded-t-md bg-blue-600/85 dark:bg-blue-500/80"
                        style={{ height: `${day.minutes > 0 ? pct : 4}%` }}
                        title={`${day.date}: ${day.minutes} min`}
                      />
                      <span className="text-[10px] font-medium text-zinc-500 dark:text-slate-400">{day.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Session Log History */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              Completed Study Session Log ({history.length})
            </h3>
            {history.length > 0 &&
              (!confirmClearHistory ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearHistory(true)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear Log
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setHistory([]);
                      setConfirmClearHistory(false);
                    }}
                    className="min-h-9 rounded-lg bg-rose-600 px-2.5 text-xs font-semibold text-white"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(false)}
                    className="min-h-9 rounded-lg border border-zinc-200 px-2 text-xs text-zinc-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              ))}
          </div>
          {history.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500 dark:text-slate-400">
              Complete a focus or break timer to record it automatically in your local study log.
            </p>
          ) : (
            <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
              {history.slice(0, 25).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-100 bg-[#FAFAF8] px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-zinc-900 dark:text-white">{entry.subject}</span>
                    <span className="mx-1.5 text-zinc-400">·</span>
                    <span className="text-zinc-600 dark:text-slate-300">{PHASE_LABELS[entry.phase]}</span>
                    {entry.goal && (
                      <span className="ml-2 text-zinc-500 dark:text-slate-400">({entry.goal})</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-zinc-600 tabular-nums dark:text-slate-400">
                    <span>{entry.minutes} min</span>
                    <span>{entry.date}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </ToolWorkspace>
  );
}
