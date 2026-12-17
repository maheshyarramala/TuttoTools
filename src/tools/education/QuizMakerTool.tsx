import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { downloadBlob } from '../../services/fileService';
import {
  computeRemainingMsFromEpoch,
  createDefaultQuizzes,
  parseQuizQuestionsCsvImport,
  parseQuizzesJsonImport,
  prepareQuizSessionQuestions,
  QUIZ_MAKER_STORAGE_KEY,
  safeReadStorageJson,
  safeWriteStorageJson,
  scoreQuizAttempt,
  validateQuizQuestion,
  type PreparedQuizQuestion,
  type QuizAttemptRecord,
  type QuizDefinition,
  type QuizDifficulty,
  type QuizFeedbackTiming,
  type QuizMode,
  type QuizQuestion,
  type QuizScoreReport,
} from '../../services/education/studyToolsService';
import type { ToolDefinition } from '../../types/tool';

interface PersistedQuizStore {
  quizzes: QuizDefinition[];
  attempts: QuizAttemptRecord[];
}

function isQuizStore(raw: unknown): raw is PersistedQuizStore {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      Array.isArray((raw as PersistedQuizStore).quizzes) &&
      Array.isArray((raw as PersistedQuizStore).attempts),
  );
}

function formatMmSs(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export default function QuizMakerTool({ tool }: { tool: ToolDefinition }) {
  const [{ value: initialStore, error: loadWarning }] = useState(() =>
    safeReadStorageJson<PersistedQuizStore>(
      QUIZ_MAKER_STORAGE_KEY,
      { quizzes: createDefaultQuizzes(), attempts: [] },
      isQuizStore,
    ),
  );

  const [store, setStore] = useState<PersistedQuizStore>(initialStore);
  const [activeQuizId, setActiveQuizId] = useState<string>(initialStore.quizzes[0]?.id ?? '');
  const [tab, setTab] = useState<'take' | 'build' | 'history'>('take');

  // New quiz form
  const [showNewQuiz, setShowNewQuiz] = useState(false);
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQuizDesc, setNewQuizDesc] = useState('');
  const [newQuizPassPct, setNewQuizPassPct] = useState('50');

  // Quiz question editor
  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qDifficulty, setQDifficulty] = useState<QuizDifficulty>('medium');
  const [qSubject, setQSubject] = useState('General');
  const [qTopic, setQTopic] = useState('');
  const [qError, setQError] = useState<string | null>(null);

  // Quiz runner config
  const [quizMode, setQuizMode] = useState<QuizMode>('practice');
  const [feedbackTiming, setFeedbackTiming] = useState<QuizFeedbackTiming>('instant');
  const [questionCountByQuiz, setQuestionCountByQuiz] = useState<Record<string, number>>({});
  const [timeLimitMinutes, setTimeLimitMinutes] = useState<number>(0); // 0 = untimed
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);

  // Active session state
  const [sessionState, setSessionState] = useState<'idle' | 'active' | 'submitted'>('idle');
  const [sessionQuestions, setSessionQuestions] = useState<PreparedQuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [report, setReport] = useState<QuizScoreReport | null>(null);
  const [timeTakenSec, setTimeTakenSec] = useState(0);
  const [remainingSec, setRemainingSec] = useState(0);

  const startedEpochRef = useRef<number>(0);
  const deadlineEpochRef = useRef<number | null>(null);
  const submittedGuardRef = useRef<boolean>(false);

  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(
    loadWarning ? { kind: 'error', text: loadWarning } : null,
  );
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const res = safeWriteStorageJson(QUIZ_MAKER_STORAGE_KEY, store);
    if (!res.ok) {
      queueMicrotask(() => {
        if (!cancelled) {
          setNotice({ kind: 'error', text: res.error ?? 'Storage quota reached.' });
        }
      });
    }
    return () => {
      cancelled = true;
    };
  }, [store]);

  const activeQuiz = useMemo(
    () => store.quizzes.find((q) => q.id === activeQuizId) ?? store.quizzes[0] ?? null,
    [store.quizzes, activeQuizId],
  );

  const questionCount = activeQuiz
    ? Math.max(
        1,
        Math.min(
          Math.max(1, activeQuiz.questions.length),
          questionCountByQuiz[activeQuiz.id] ?? activeQuiz.questions.length,
        ),
      )
    : 1;

  const finalizeSubmission = useCallback(
    (autoExpired = false) => {
      if (!activeQuiz || submittedGuardRef.current || sessionState !== 'active') return;
      submittedGuardRef.current = true;
      const elapsedSec = Math.max(1, Math.round((Date.now() - startedEpochRef.current) / 1000));
      const scored = scoreQuizAttempt(sessionQuestions, answers, activeQuiz.passThresholdPercent);
      setReport(scored);
      setTimeTakenSec(elapsedSec);
      setSessionState('submitted');
      setConfirmSubmit(false);
      deadlineEpochRef.current = null;

      const attempt: QuizAttemptRecord = {
        id: `att-${Date.now()}`,
        quizId: activeQuiz.id,
        quizTitle: activeQuiz.title,
        completedAt: new Date().toISOString(),
        mode: quizMode,
        totalQuestions: scored.totalQuestions,
        correctCount: scored.correctCount,
        incorrectCount: scored.incorrectCount,
        unansweredCount: scored.unansweredCount,
        scorePercent: scored.scorePercent,
        passed: scored.passed,
        timeTakenSeconds: elapsedSec,
      };
      setStore((prev) => ({ ...prev, attempts: [attempt, ...prev.attempts.slice(0, 49)] }));
      if (autoExpired) {
        setNotice({ kind: 'error', text: 'Time limit reached. Quiz was submitted automatically.' });
      }
    },
    [activeQuiz, answers, quizMode, sessionQuestions, sessionState],
  );

  // Timestamp-driven countdown timer when timed quiz is active
  useEffect(() => {
    if (sessionState !== 'active' || deadlineEpochRef.current === null) return;
    const tick = () => {
      if (deadlineEpochRef.current === null) return;
      const leftMs = computeRemainingMsFromEpoch(deadlineEpochRef.current, Date.now());
      setRemainingSec(Math.ceil(leftMs / 1000));
      if (leftMs <= 0) {
        finalizeSubmission(true);
      }
    };
    tick();
    const timerId = window.setInterval(tick, 250);
    return () => window.clearInterval(timerId);
  }, [sessionState, finalizeSubmission]);

  const startQuiz = () => {
    if (!activeQuiz || activeQuiz.questions.length === 0) return;
    const prepared = prepareQuizSessionQuestions(activeQuiz.questions, {
      questionCount: Math.max(1, Math.min(activeQuiz.questions.length, questionCount || activeQuiz.questions.length)),
      shuffleQuestions,
      shuffleOptions,
    });
    submittedGuardRef.current = false;
    startedEpochRef.current = Date.now();
    if (timeLimitMinutes > 0) {
      deadlineEpochRef.current = startedEpochRef.current + timeLimitMinutes * 60_000;
      setRemainingSec(timeLimitMinutes * 60);
    } else {
      deadlineEpochRef.current = null;
      setRemainingSec(0);
    }
    setSessionQuestions(prepared);
    setAnswers({});
    setCurrentIdx(0);
    setConfirmSubmit(false);
    setReport(null);
    setNotice(null);
    setSessionState('active');
  };

  const handleSaveQuestion = (e: FormEvent) => {
    e.preventDefault();
    if (!activeQuiz) return;
    const trimmedOpts = qOptions.map((o) => o.trim()).filter(Boolean);
    const check = validateQuizQuestion({ prompt: qPrompt, options: trimmedOpts, correctIndex: qCorrectIdx });
    if (!check.valid) {
      setQError(check.error ?? 'Invalid question.');
      return;
    }
    setQError(null);

    const nextQ: QuizQuestion = {
      id: editingQId ?? `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      prompt: qPrompt.trim(),
      options: trimmedOpts,
      correctIndex: qCorrectIdx,
      explanation: qExplanation.trim(),
      difficulty: qDifficulty,
      subject: qSubject.trim() || 'General',
      topic: qTopic.trim(),
    };

    setStore((prev) => ({
      ...prev,
      quizzes: prev.quizzes.map((qz) =>
        qz.id === activeQuiz.id
          ? {
              ...qz,
              questions: editingQId
                ? qz.questions.map((item) => (item.id === editingQId ? nextQ : item))
                : [...qz.questions, nextQ],
            }
          : qz,
      ),
    }));

    setEditingQId(null);
    setQPrompt('');
    setQOptions(['', '', '', '']);
    setQCorrectIdx(0);
    setQExplanation('');
    setQTopic('');
    setNotice({ kind: 'success', text: editingQId ? 'Question updated.' : 'Question added to quiz.' });
  };

  const handleMoveQuestion = (qId: string, dir: -1 | 1) => {
    if (!activeQuiz) return;
    const arr = [...activeQuiz.questions];
    const idx = arr.findIndex((q) => q.id === qId);
    const target = idx + dir;
    if (idx === -1 || target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    setStore((prev) => ({
      ...prev,
      quizzes: prev.quizzes.map((qz) => (qz.id === activeQuiz.id ? { ...qz, questions: arr } : qz)),
    }));
  };

  const handleCreateQuiz = (e: FormEvent) => {
    e.preventDefault();
    const title = newQuizTitle.trim();
    if (!title) return;
    const id = `quiz-${Date.now()}`;
    const nextQuiz: QuizDefinition = {
      id,
      title,
      description: newQuizDesc.trim(),
      passThresholdPercent: Math.max(0, Math.min(100, Number(newQuizPassPct) || 50)),
      questions: [],
    };
    setStore((prev) => ({ ...prev, quizzes: [...prev.quizzes, nextQuiz] }));
    setActiveQuizId(id);
    setNewQuizTitle('');
    setNewQuizDesc('');
    setShowNewQuiz(false);
    setTab('build');
    setSessionState('idle');
  };

  const handleExportJson = () => {
    const payload = activeQuiz ? [activeQuiz] : store.quizzes;
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      `quizzes-${activeQuiz?.id ?? 'all'}.json`,
    );
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const res = parseQuizzesJsonImport(text);
    if (!res.ok || !res.quizzes) {
      setNotice({ kind: 'error', text: res.error ?? 'Invalid JSON quiz file.' });
      return;
    }
    setStore((prev) => ({ ...prev, quizzes: [...prev.quizzes, ...res.quizzes!] }));
    setActiveQuizId(res.quizzes[0].id);
    setSessionState('idle');
    setNotice({ kind: 'success', text: `Imported ${res.quizzes.length} quiz(zes).` });
  };

  const handleImportCsv = async (file: File | undefined) => {
    if (!file || !activeQuiz) return;
    const text = await file.text();
    const res = parseQuizQuestionsCsvImport(text);
    if (!res.ok || !res.questions) {
      setNotice({ kind: 'error', text: res.error ?? 'Invalid CSV questions.' });
      return;
    }
    setStore((prev) => ({
      ...prev,
      quizzes: prev.quizzes.map((qz) =>
        qz.id === activeQuiz.id ? { ...qz, questions: [...qz.questions, ...res.questions!] } : qz,
      ),
    }));
    setNotice({ kind: 'success', text: `Imported ${res.questions.length} MCQ questions from CSV.` });
  };

  const currentQuestion = sessionQuestions[currentIdx] ?? null;
  const selectedAnswerForCurrent = currentQuestion ? answers[currentQuestion.id] : undefined;
  const showInstantResult =
    quizMode === 'practice' &&
    feedbackTiming === 'instant' &&
    typeof selectedAnswerForCurrent === 'number';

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
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Import quizzes JSON"
            onChange={(e) => {
              void handleImportJson(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-label="Import quiz questions CSV"
            onChange={(e) => {
              void handleImportCsv(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
      }
    >
      <div className="space-y-5">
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

        {/* Top Quiz Switcher & Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="qz-select" className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
              Quiz:
            </label>
            <select
              id="qz-select"
              value={activeQuiz?.id ?? ''}
              onChange={(e) => {
                setActiveQuizId(e.target.value);
                setSessionState('idle');
                setReport(null);
              }}
              className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm font-semibold text-zinc-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {store.quizzes.map((qz) => (
                <option key={qz.id} value={qz.id}>
                  {qz.title} ({qz.questions.length} Qs)
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowNewQuiz((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Quiz
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Quiz Maker views"
            className="inline-flex rounded-lg border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-700 dark:bg-slate-950"
          >
            {(
              [
                { id: 'take', label: 'Take Quiz' },
                { id: 'build', label: `Questions (${activeQuiz?.questions.length ?? 0})` },
                { id: 'history', label: `History (${store.attempts.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`min-h-9 rounded-md px-3 text-xs font-semibold transition-colors ${
                  tab === t.id
                    ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                    : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {showNewQuiz && (
          <form
            onSubmit={handleCreateQuiz}
            className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200 bg-white p-4 sm:grid-cols-3 dark:border-blue-900 dark:bg-slate-900"
          >
            <div>
              <label htmlFor="qz-new-title" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Quiz Title
              </label>
              <input
                id="qz-new-title"
                type="text"
                required
                value={newQuizTitle}
                onChange={(e) => setNewQuizTitle(e.target.value)}
                placeholder="e.g. Organic Chemistry Mock Test"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="qz-new-desc" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Description
              </label>
              <input
                id="qz-new-desc"
                type="text"
                value={newQuizDesc}
                onChange={(e) => setNewQuizDesc(e.target.value)}
                placeholder="Chapters or instructions"
                className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="qz-new-pass" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Passing Score (%)
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  id="qz-new-pass"
                  type="number"
                  min="0"
                  max="100"
                  value={newQuizPassPct}
                  onChange={(e) => setNewQuizPassPct(e.target.value)}
                  className="min-h-[44px] w-24 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <button
                  type="submit"
                  className="min-h-[44px] flex-1 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Create Quiz
                </button>
              </div>
            </div>
          </form>
        )}

        {tab === 'take' && (
          <div>
            {sessionState === 'idle' && (
              <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                  {activeQuiz?.title ?? 'Select a Quiz'}
                </h2>
                {activeQuiz?.description && (
                  <p className="mt-1 text-sm text-zinc-600 dark:text-slate-400">{activeQuiz.description}</p>
                )}

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label htmlFor="qz-cfg-mode" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                      Quiz Mode
                    </label>
                    <select
                      id="qz-cfg-mode"
                      value={quizMode}
                      onChange={(e) => {
                        const m = e.target.value as QuizMode;
                        setQuizMode(m);
                        if (m === 'exam') setFeedbackTiming('end');
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="practice">Practice Mode</option>
                      <option value="exam">Exam Mode</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="qz-cfg-feedback" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                      Feedback Timing
                    </label>
                    <select
                      id="qz-cfg-feedback"
                      value={quizMode === 'exam' ? 'end' : feedbackTiming}
                      disabled={quizMode === 'exam'}
                      onChange={(e) => setFeedbackTiming(e.target.value as QuizFeedbackTiming)}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="instant">Instant Feedback</option>
                      <option value="end">Feedback at End</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="qz-cfg-count" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                      Questions (max {activeQuiz?.questions.length ?? 0})
                    </label>
                    <input
                      id="qz-cfg-count"
                      type="number"
                      min="1"
                      max={Math.max(1, activeQuiz?.questions.length ?? 1)}
                      value={questionCount}
                      onChange={(e) => {
                        if (!activeQuiz) return;
                        const val = Math.max(1, Number(e.target.value) || 1);
                        setQuestionCountByQuiz((prev) => ({ ...prev, [activeQuiz.id]: val }));
                      }}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  <div>
                    <label htmlFor="qz-cfg-timer" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                      Time Limit (minutes, 0 = off)
                    </label>
                    <input
                      id="qz-cfg-timer"
                      type="number"
                      min="0"
                      max="180"
                      value={timeLimitMinutes}
                      onChange={(e) => setTimeLimitMinutes(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-zinc-700 dark:text-slate-300">
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={shuffleQuestions}
                      onChange={(e) => setShuffleQuestions(e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                    />
                    Shuffle Questions
                  </label>
                  <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={shuffleOptions}
                      onChange={(e) => setShuffleOptions(e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-300 text-blue-600"
                    />
                    Shuffle Answer Options
                  </label>
                </div>

                <div className="mt-5">
                  <button
                    type="button"
                    disabled={!activeQuiz || activeQuiz.questions.length === 0}
                    onClick={startQuiz}
                    className="min-h-[44px] rounded-lg bg-blue-600 px-6 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-45"
                  >
                    Start Quiz ({activeQuiz?.questions.length ?? 0} Questions Available)
                  </button>
                </div>
              </div>
            )}

            {sessionState === 'active' && currentQuestion && (
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-slate-800">
                  <span className="font-mono text-xs font-bold text-zinc-700 tabular-nums dark:text-slate-300">
                    Question {currentIdx + 1} of {sessionQuestions.length} ·{' '}
                    {currentQuestion.subject} ({currentQuestion.difficulty})
                  </span>
                  {timeLimitMinutes > 0 && (
                    <span
                      data-testid="quiz-timer"
                      className={`inline-flex items-center gap-1.5 font-mono text-sm font-bold tabular-nums ${
                        remainingSec <= 30 ? 'text-rose-600 dark:text-rose-400' : 'text-blue-700 dark:text-blue-400'
                      }`}
                    >
                      <Clock className="h-4 w-4" aria-hidden="true" />
                      {formatMmSs(remainingSec)}
                    </span>
                  )}
                </div>

                <p className="text-base font-bold text-zinc-950 sm:text-lg dark:text-white">
                  {currentQuestion.prompt}
                </p>

                <div className="space-y-2">
                  {currentQuestion.options.map((opt, optIdx) => {
                    const selected = selectedAnswerForCurrent === optIdx;
                    const isRight = optIdx === currentQuestion.correctIndex;
                    let cls =
                      'border-zinc-200 bg-[#FAFAF8] text-zinc-900 hover:border-blue-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
                    if (showInstantResult) {
                      if (isRight) {
                        cls = 'border-emerald-400 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100';
                      } else if (selected) {
                        cls = 'border-rose-400 bg-rose-50 text-rose-950 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-100';
                      }
                    } else if (selected) {
                      cls = 'border-blue-600 bg-blue-50 text-blue-950 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-100';
                    }

                    return (
                      <button
                        key={`${currentQuestion.id}-${optIdx}`}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optIdx }))}
                        className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-sm font-medium transition-colors ${cls}`}
                      >
                        <span className="font-mono text-xs font-bold">{String.fromCharCode(65 + optIdx)}.</span>
                        <span className="flex-1">{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {showInstantResult && currentQuestion.explanation && (
                  <div className="rounded-xl border border-zinc-200 bg-[#FAFAF8] px-4 py-3 text-xs text-zinc-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                    <strong>Explanation:</strong> {currentQuestion.explanation}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={currentIdx === 0}
                      onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                      className="min-h-[44px] rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 disabled:opacity-45 dark:border-slate-700 dark:text-slate-200"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={currentIdx >= sessionQuestions.length - 1}
                      onClick={() => setCurrentIdx((i) => Math.min(sessionQuestions.length - 1, i + 1))}
                      className="min-h-[44px] rounded-lg border border-zinc-200 px-4 text-xs font-semibold text-zinc-700 disabled:opacity-45 dark:border-slate-700 dark:text-slate-200"
                    >
                      Next
                    </button>
                  </div>

                  {!confirmSubmit ? (
                    <button
                      type="button"
                      onClick={() => setConfirmSubmit(true)}
                      className="min-h-[44px] rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Submit Quiz
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium text-zinc-600 dark:text-slate-300">
                        {Object.keys(answers).length}/{sessionQuestions.length} answered. Submit now?
                      </span>
                      <button
                        type="button"
                        onClick={() => finalizeSubmission(false)}
                        className="min-h-[44px] rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Confirm Submit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmSubmit(false)}
                        className="min-h-[44px] rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {sessionState === 'submitted' && report && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-medium text-zinc-500">Score</p>
                    <p className="mt-1 font-mono text-2xl font-extrabold text-zinc-950 tabular-nums dark:text-white">
                      {report.scorePercent}%
                    </p>
                    <p className={`mt-0.5 text-xs font-bold ${report.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                      {report.passed ? 'Passed' : 'Not Passed'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-medium text-zinc-500">Total Questions</p>
                    <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">{report.totalQuestions}</p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-medium text-zinc-500">Correct</p>
                    <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700 tabular-nums dark:text-emerald-400">
                      {report.correctCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-medium text-zinc-500">Incorrect / Skipped</p>
                    <p className="mt-1 font-mono text-2xl font-extrabold text-rose-700 tabular-nums dark:text-rose-400">
                      {report.incorrectCount} / {report.unansweredCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-medium text-zinc-500">Time Taken</p>
                    <p className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                      {formatMmSs(timeTakenSec)}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={startQuiz}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => setSessionState('idle')}
                    className="min-h-[44px] rounded-lg border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Change Settings
                  </button>
                </div>

                <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                    Answer Review
                  </h3>
                  {report.reviews.map((rev, i) => (
                    <div
                      key={rev.questionId}
                      className="rounded-xl border border-zinc-200 bg-[#FAFAF8] p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-bold text-zinc-950 dark:text-white">
                          {i + 1}. {rev.prompt}
                        </p>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 text-xs font-bold ${
                            rev.status === 'correct'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {rev.status === 'correct' ? (
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                          )}
                          {rev.status === 'correct'
                            ? 'Correct'
                            : rev.status === 'incorrect'
                              ? 'Incorrect'
                              : 'Unanswered'}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-zinc-600 dark:text-slate-300">
                        Your answer:{' '}
                        <strong>
                          {rev.selectedIndex !== null ? rev.options[rev.selectedIndex] : 'None'}
                        </strong>{' '}
                        · Correct answer:{' '}
                        <strong className="text-emerald-700 dark:text-emerald-400">
                          {rev.options[rev.correctIndex]}
                        </strong>
                      </p>
                      {rev.explanation && (
                        <p className="mt-1 text-xs text-zinc-500 dark:text-slate-400">
                          Explanation: {rev.explanation}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'build' && activeQuiz && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <form
              onSubmit={handleSaveQuestion}
              className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                  {editingQId ? 'Edit Question' : 'Add MCQ Question'}
                </h2>
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="min-h-8 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                >
                  Import CSV Questions
                </button>
              </div>

              {qError && (
                <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
                  {qError}
                </p>
              )}

              <div>
                <label htmlFor="qz-prompt" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Question Prompt
                </label>
                <textarea
                  id="qz-prompt"
                  rows={2}
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder="Enter multiple-choice question..."
                  className="mt-1 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] p-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Options (2–6, select correct answer)
                  </span>
                  {qOptions.length < 6 && (
                    <button
                      type="button"
                      onClick={() => setQOptions((prev) => [...prev, ''])}
                      className="text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      + Add Option
                    </button>
                  )}
                </div>
                {qOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="qz-correct-opt"
                      checked={qCorrectIdx === idx}
                      onChange={() => setQCorrectIdx(idx)}
                      aria-label={`Mark option ${idx + 1} correct`}
                      className="h-4 w-4 text-blue-600"
                    />
                    <input
                      type="text"
                      aria-label={`Option ${idx + 1}`}
                      value={opt}
                      onChange={(e) =>
                        setQOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                      className="min-h-[44px] flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    {qOptions.length > 2 && (
                      <button
                        type="button"
                        aria-label={`Remove option ${idx + 1}`}
                        onClick={() => {
                          setQOptions((prev) => prev.filter((_, i) => i !== idx));
                          if (qCorrectIdx >= idx && qCorrectIdx > 0) setQCorrectIdx(qCorrectIdx - 1);
                        }}
                        className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <select
                  aria-label="Difficulty level"
                  value={qDifficulty}
                  onChange={(e) => setQDifficulty(e.target.value as QuizDifficulty)}
                  className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
                <input
                  type="text"
                  aria-label="Question subject"
                  value={qSubject}
                  onChange={(e) => setQSubject(e.target.value)}
                  placeholder="Subject"
                  className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <input
                  type="text"
                  aria-label="Question topic"
                  value={qTopic}
                  onChange={(e) => setQTopic(e.target.value)}
                  placeholder="Topic"
                  className="min-h-[44px] rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="qz-expl" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Explanation (shown during review / instant feedback)
                </label>
                <input
                  id="qz-expl"
                  type="text"
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  placeholder="Why the correct option is right..."
                  className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="min-h-[44px] w-full rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {editingQId ? 'Update Question' : 'Add Question'}
              </button>
            </form>

            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/70">
              <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                Questions in &ldquo;{activeQuiz.title}&rdquo; ({activeQuiz.questions.length})
              </h2>
              {activeQuiz.questions.length === 0 ? (
                <p className="py-8 text-center text-sm text-zinc-500">
                  No questions yet. Create one using the form or import CSV.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {activeQuiz.questions.map((q, idx) => (
                    <li
                      key={q.id}
                      className="rounded-xl border border-zinc-200 bg-[#FAFAF8] p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-zinc-500">
                            Q{idx + 1} · {q.subject} · {q.difficulty}
                          </p>
                          <p className="mt-0.5 text-sm font-bold text-zinc-950 dark:text-white">
                            {q.prompt}
                          </p>
                          <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">
                            Correct: {q.options[q.correctIndex]}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Move question ${idx + 1} up`}
                            onClick={() => handleMoveQuestion(q.id, -1)}
                            className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-slate-800"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move question ${idx + 1} down`}
                            onClick={() => handleMoveQuestion(q.id, 1)}
                            className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:hover:bg-slate-800"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Edit question ${idx + 1}`}
                            onClick={() => {
                              setEditingQId(q.id);
                              setQPrompt(q.prompt);
                              setQOptions([...q.options]);
                              setQCorrectIdx(q.correctIndex);
                              setQExplanation(q.explanation);
                              setQDifficulty(q.difficulty);
                              setQSubject(q.subject);
                              setQTopic(q.topic);
                            }}
                            className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 hover:text-blue-700 dark:hover:bg-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete question ${idx + 1}`}
                            onClick={() =>
                              setStore((prev) => ({
                                ...prev,
                                quizzes: prev.quizzes.map((qz) =>
                                  qz.id === activeQuiz.id
                                    ? { ...qz, questions: qz.questions.filter((item) => item.id !== q.id) }
                                    : qz,
                                ),
                              }))
                            }
                            className="inline-flex h-10 w-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-white">
                Attempt History &amp; Score Trends
              </h2>
              {store.attempts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStore((prev) => ({ ...prev, attempts: [] }))}
                  className="min-h-9 text-xs font-semibold text-rose-700 hover:underline dark:text-rose-400"
                >
                  Clear History
                </button>
              )}
            </div>

            {store.attempts.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-500">
                Complete a quiz attempt to view saved scores and trends here.
              </p>
            ) : (
              <>
                <div className="flex items-end gap-2 rounded-xl border border-zinc-200 bg-[#FAFAF8] p-4 dark:border-slate-800 dark:bg-slate-950">
                  {store.attempts
                    .slice(0, 12)
                    .reverse()
                    .map((att) => (
                      <div key={att.id} className="flex flex-1 flex-col items-center gap-1">
                        <span className="font-mono text-[10px] font-bold tabular-nums text-zinc-600 dark:text-slate-400">
                          {att.scorePercent}%
                        </span>
                        <div className="flex h-20 w-full items-end rounded bg-zinc-200 dark:bg-slate-800">
                          <div
                            className={`w-full rounded ${att.passed ? 'bg-emerald-600' : 'bg-amber-500'}`}
                            style={{ height: `${Math.max(6, att.scorePercent)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-zinc-200 text-zinc-500 dark:border-slate-800 dark:text-slate-400">
                        <th className="py-2 pr-3 font-semibold">Quiz</th>
                        <th className="py-2 pr-3 font-semibold">Mode</th>
                        <th className="py-2 pr-3 font-semibold">Score</th>
                        <th className="py-2 pr-3 font-semibold">Correct</th>
                        <th className="py-2 pr-3 font-semibold">Time</th>
                        <th className="py-2 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 tabular-nums dark:divide-slate-800">
                      {store.attempts.map((att) => (
                        <tr key={att.id}>
                          <td className="py-2.5 pr-3 font-semibold text-zinc-900 dark:text-white">{att.quizTitle}</td>
                          <td className="py-2.5 pr-3 capitalize text-zinc-600 dark:text-slate-300">{att.mode}</td>
                          <td className="py-2.5 pr-3 font-mono font-bold">{att.scorePercent}%</td>
                          <td className="py-2.5 pr-3 font-mono">
                            {att.correctCount}/{att.totalQuestions}
                          </td>
                          <td className="py-2.5 pr-3 font-mono">{formatMmSs(att.timeTakenSeconds)}</td>
                          <td className={`py-2.5 font-semibold ${att.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                            {att.passed ? 'Passed' : 'Not Passed'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
