import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Download,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { downloadBlob } from '../../services/fileService';
import {
  addDaysIsoDate,
  computeExamDaysRemaining,
  computeExamProgress,
  createDefaultExamRecords,
  EXAM_TRACKER_STORAGE_KEY,
  getLocalIsoDate,
  markTopicRevisionCompleted,
  parseExamTrackerImportJson,
  safeReadStorageJson,
  safeWriteStorageJson,
  type ExamRecord,
  type TopicCompletionStatus,
  type TopicImportance,
} from '../../services/education/studyToolsService';
import type { ToolDefinition } from '../../types/tool';
import { triggerSafePrint } from '../../utils/print';

function isExamRecordsArray(raw: unknown): raw is ExamRecord[] {
  return Array.isArray(raw);
}

const STATUS_META: Record<
  TopicCompletionStatus,
  { label: string; badgeClass: string }
> = {
  'not-started': {
    label: 'Not Started',
    badgeClass: 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
  'in-progress': {
    label: 'In Progress',
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300',
  },
  completed: {
    label: 'Completed',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300',
  },
  'needs-revision': {
    label: 'Needs Revision',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300',
  },
};

const IMPORTANCE_OPTIONS: Array<{ value: TopicImportance; label: string }> = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export default function ExamPreparationTrackerTool({ tool }: { tool: ToolDefinition }) {
  const todayIso = useMemo(() => getLocalIsoDate(), []);
  const [{ value: initialExams, error: loadWarning }] = useState(() =>
    safeReadStorageJson<ExamRecord[]>(
      EXAM_TRACKER_STORAGE_KEY,
      createDefaultExamRecords(todayIso),
      isExamRecordsArray,
    ),
  );

  const [exams, setExams] = useState<ExamRecord[]>(initialExams);
  const [selectedExamId, setSelectedExamId] = useState<string>(initialExams[0]?.id ?? '');
  const [activeTab, setActiveTab] = useState<'syllabus' | 'revisions' | 'analytics'>('syllabus');
  const [storageError, setStorageError] = useState<string | null>(loadWarning ?? null);
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  // Add exam form
  const [newExamName, setNewExamName] = useState('');
  const [newExamDate, setNewExamDate] = useState(() => addDaysIsoDate(todayIso, 30));

  // Add subject / chapter / topic drafts
  const [newSubjectName, setNewSubjectName] = useState('');
  const [chapterDrafts, setChapterDrafts] = useState<Record<string, string>>({});
  const [topicDrafts, setTopicDrafts] = useState<
    Record<
      string,
      {
        title: string;
        importance: TopicImportance;
        repeatDays: string;
      }
    >
  >({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const res = safeWriteStorageJson(EXAM_TRACKER_STORAGE_KEY, exams);
    queueMicrotask(() => {
      if (cancelled) return;
      if (!res.ok) setStorageError(res.error ?? 'Failed to save exam tracker data locally.');
      else setStorageError(null);
    });
    return () => {
      cancelled = true;
    };
  }, [exams]);

  const activeExam = useMemo(
    () => exams.find((e) => e.id === selectedExamId) ?? exams[0] ?? null,
    [exams, selectedExamId],
  );

  const countdown = useMemo(
    () => (activeExam ? computeExamDaysRemaining(activeExam.examDate, todayIso) : null),
    [activeExam, todayIso],
  );

  const progress = useMemo(
    () => (activeExam ? computeExamProgress(activeExam, todayIso) : null),
    [activeExam, todayIso],
  );

  const updateActiveExam = (updater: (exam: ExamRecord) => ExamRecord) => {
    if (!activeExam) return;
    setExams((prev) => prev.map((e) => (e.id === activeExam.id ? updater(e) : e)));
  };

  const handleCreateExam = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newExamName.trim();
    if (!trimmed) {
      setNotice({ kind: 'error', text: 'Enter an exam name before creating an exam.' });
      return;
    }
    const cd = computeExamDaysRemaining(newExamDate, todayIso);
    if (!cd.valid) {
      setNotice({ kind: 'error', text: cd.label });
      return;
    }
    const created: ExamRecord = {
      id: `exam-${Date.now()}`,
      name: trimmed.slice(0, 120),
      examDate: newExamDate,
      subjects: [],
      dailyLog: {},
    };
    setExams((prev) => [...prev, created]);
    setSelectedExamId(created.id);
    setNewExamName('');
    setNotice({ kind: 'success', text: `Created exam "${created.name}".` });
  };

  const handleDeleteActiveExam = () => {
    if (!activeExam) return;
    const remaining = exams.filter((e) => e.id !== activeExam.id);
    setExams(remaining);
    setSelectedExamId(remaining[0]?.id ?? '');
    setNotice({ kind: 'success', text: `Removed exam "${activeExam.name}".` });
  };

  const handleAddSubject = (e: FormEvent) => {
    e.preventDefault();
    if (!activeExam) return;
    const name = newSubjectName.trim();
    if (!name) return;
    updateActiveExam((exam) => ({
      ...exam,
      subjects: [
        ...exam.subjects,
        { id: `es-${Date.now()}`, name: name.slice(0, 100), chapters: [] },
      ],
    }));
    setNewSubjectName('');
  };

  const handleAddChapter = (subjectId: string) => {
    const name = (chapterDrafts[subjectId] ?? '').trim();
    if (!name) return;
    updateActiveExam((exam) => ({
      ...exam,
      subjects: exam.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: [
                ...sub.chapters,
                { id: `ec-${Date.now()}`, name: name.slice(0, 100), topics: [] },
              ],
            }
          : sub,
      ),
    }));
    setChapterDrafts((prev) => ({ ...prev, [subjectId]: '' }));
  };

  const handleAddTopic = (subjectId: string, chapterId: string) => {
    const draft = topicDrafts[chapterId] ?? { title: '', importance: 'medium', repeatDays: '' };
    const title = draft.title.trim();
    if (!title) return;
    const repeat = Number(draft.repeatDays);
    const hasRepeat = Number.isFinite(repeat) && repeat > 0;

    updateActiveExam((exam) => ({
      ...exam,
      subjects: exam.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === chapterId
                  ? {
                      ...ch,
                      topics: [
                        ...ch.topics,
                        {
                          id: `et-${Date.now()}`,
                          title: title.slice(0, 140),
                          status: 'not-started',
                          importance: draft.importance,
                          revisionsCompleted: 0,
                          revisionRepeatDays: hasRepeat ? Math.round(repeat) : undefined,
                          nextRevisionDate: hasRepeat ? addDaysIsoDate(todayIso, Math.round(repeat)) : undefined,
                          lastUpdated: todayIso,
                        },
                      ],
                    }
                  : ch,
              ),
            }
          : sub,
      ),
    }));
    setTopicDrafts((prev) => ({
      ...prev,
      [chapterId]: { title: '', importance: draft.importance, repeatDays: draft.repeatDays },
    }));
  };

  const handleTopicStatusChange = (
    subjectId: string,
    chapterId: string,
    topicId: string,
    nextStatus: TopicCompletionStatus,
  ) => {
    updateActiveExam((exam) => {
      let becameCompleted = false;
      const nextSubjects = exam.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === chapterId
                  ? {
                      ...ch,
                      topics: ch.topics.map((tp) => {
                        if (tp.id !== topicId) return tp;
                        if (tp.status !== 'completed' && nextStatus === 'completed') {
                          becameCompleted = true;
                        }
                        return { ...tp, status: nextStatus, lastUpdated: todayIso };
                      }),
                    }
                  : ch,
              ),
            }
          : sub,
      );
      const nextDaily = { ...exam.dailyLog };
      if (becameCompleted) {
        nextDaily[todayIso] = (nextDaily[todayIso] || 0) + 1;
      }
      return { ...exam, subjects: nextSubjects, dailyLog: nextDaily };
    });
  };

  const handleTopicScheduleUpdate = (
    subjectId: string,
    chapterId: string,
    topicId: string,
    nextRevisionDate: string,
    repeatDaysRaw: string,
  ) => {
    const repeat = Number(repeatDaysRaw);
    updateActiveExam((exam) => ({
      ...exam,
      subjects: exam.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === chapterId
                  ? {
                      ...ch,
                      topics: ch.topics.map((tp) =>
                        tp.id === topicId
                          ? {
                              ...tp,
                              nextRevisionDate: nextRevisionDate || undefined,
                              revisionRepeatDays:
                                Number.isFinite(repeat) && repeat > 0 ? Math.round(repeat) : undefined,
                            }
                          : tp,
                      ),
                    }
                  : ch,
              ),
            }
          : sub,
      ),
    }));
  };

  const handleCompleteRevision = (subjectId: string, chapterId: string, topicId: string) => {
    updateActiveExam((exam) => ({
      ...exam,
      dailyLog: {
        ...exam.dailyLog,
        [todayIso]: (exam.dailyLog[todayIso] || 0) + 1,
      },
      subjects: exam.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === chapterId
                  ? {
                      ...ch,
                      topics: ch.topics.map((tp) =>
                        tp.id === topicId ? markTopicRevisionCompleted(tp, todayIso) : tp,
                      ),
                    }
                  : ch,
              ),
            }
          : sub,
      ),
    }));
    setNotice({ kind: 'success', text: 'Revision logged for today.' });
  };

  const handleDeleteTopic = (subjectId: string, chapterId: string, topicId: string) => {
    updateActiveExam((exam) => ({
      ...exam,
      subjects: exam.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: sub.chapters.map((ch) =>
                ch.id === chapterId
                  ? { ...ch, topics: ch.topics.filter((tp) => tp.id !== topicId) }
                  : ch,
              ),
            }
          : sub,
      ),
    }));
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ exams }, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `tuttotools-exam-tracker-${todayIso}.json`);
    setNotice({ kind: 'success', text: 'Exported exam preparation JSON backup.' });
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = parseExamTrackerImportJson(text);
      if (!parsed.ok || !parsed.exams) {
        setNotice({ kind: 'error', text: parsed.error ?? 'Failed to import JSON.' });
        return;
      }
      setExams(parsed.exams);
      setSelectedExamId(parsed.exams[0]?.id ?? '');
      setNotice({ kind: 'success', text: `Imported ${parsed.exams.length} exam plan(s).` });
    } catch {
      setNotice({ kind: 'error', text: 'Unable to read selected JSON file.' });
    }
  };

  const pdfLines = useMemo(() => {
    if (!activeExam || !progress || !countdown) return [];
    return [
      `Exam: ${activeExam.name}`,
      `Exam Date: ${activeExam.examDate || 'Not set'} (${countdown.label})`,
      `Overall Syllabus Completion: ${progress.overallCompletionPercent}% (${progress.completedTopics}/${progress.totalTopics} topics)`,
      `Chapters Completed: ${progress.completedChapters} of ${progress.totalChapters}`,
      `Topics Requiring Revision: ${progress.topicsRequiringRevision.length} | Overdue Revisions: ${progress.overdueRevisions.length}`,
      `Total Revisions Completed: ${progress.totalRevisionsCompleted}`,
      `Today's Prep Activity Count (${todayIso}): ${activeExam.dailyLog[todayIso] || 0}`,
    ];
  }, [activeExam, progress, countdown, todayIso]);

  const pdfTables = useMemo(() => {
    if (!progress || progress.subjectProgress.length === 0) return undefined;
    return [
      {
        title: 'Subject-Wise Syllabus Breakdown',
        headers: ['Subject', 'Completed Topics', 'Total Topics', 'Completion %'],
        rows: progress.subjectProgress.map((s) => [
          s.name,
          String(s.completedTopics),
          String(s.totalTopics),
          `${s.completionPercent}%`,
        ]),
      },
    ];
  }, [progress]);

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        const seed = createDefaultExamRecords(todayIso);
        setExams(seed);
        setSelectedExamId(seed[0].id);
        setNotice({ kind: 'success', text: 'Restored sample exam preparation syllabus.' });
      }}
    >
      <div className="space-y-4">
        {storageError && (
          <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {storageError}
          </div>
        )}
        {notice && (
          <div
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
              notice.kind === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-xs underline">
              Dismiss
            </button>
          </div>
        )}

        {/* Top Exam Bar */}
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
              <div>
                <label htmlFor="exam-selector" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Active Exam
                </label>
                <select
                  id="exam-selector"
                  value={activeExam?.id ?? ''}
                  onChange={(e) => setSelectedExamId(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm font-medium text-zinc-900 sm:w-64 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {exams.length === 0 ? (
                    <option value="">No exams created</option>
                  ) : (
                    exams.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.examDate || 'No date'})
                      </option>
                    ))
                  )}
                </select>
              </div>

              {activeExam && (
                <div>
                  <label htmlFor="active-exam-date" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Exam Date
                  </label>
                  <input
                    id="active-exam-date"
                    type="date"
                    value={activeExam.examDate}
                    onChange={(e) =>
                      updateActiveExam((exam) => ({ ...exam, examDate: e.target.value }))
                    }
                    className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeExam && (
                <>
                  <CalculatorPdfExportButton
                    title={`${activeExam.name} — Exam Prep Report`}
                    subtitle="SYLLABUS & REVISION PROGRESS"
                    fileName={`${activeExam.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-prep-report.pdf`}
                    lines={pdfLines}
                    tables={pdfTables}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = triggerSafePrint('Download PDF');
                      if (res.notice) setNotice({ kind: 'error', text: res.notice });
                    }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Print Summary
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImportJson(file);
                  e.target.value = '';
                }}
              />
              {!confirmClearAll ? (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  Clear All
                </button>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setExams([]);
                      setSelectedExamId('');
                      setConfirmClearAll(false);
                      setNotice({ kind: 'success', text: 'All exams cleared.' });
                    }}
                    className="min-h-10 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="min-h-10 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Add New Exam Row */}
          <form onSubmit={handleCreateExam} className="mt-4 grid grid-cols-1 gap-2.5 border-t border-zinc-100 pt-3 sm:grid-cols-12 dark:border-slate-800">
            <div className="sm:col-span-6">
              <label htmlFor="new-exam-name" className="sr-only">New exam name</label>
              <input
                id="new-exam-name"
                type="text"
                placeholder="New exam name (e.g., GATE CSE, NEET UG, Semester 4 Finals)..."
                value={newExamName}
                onChange={(e) => setNewExamName(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="new-exam-date" className="sr-only">New exam date</label>
              <input
                id="new-exam-date"
                type="date"
                value={newExamDate}
                onChange={(e) => setNewExamDate(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="flex gap-2 sm:col-span-3">
              <button
                type="submit"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Exam
              </button>
              {activeExam && (
                <button
                  type="button"
                  onClick={handleDeleteActiveExam}
                  aria-label="Delete selected exam"
                  className="inline-flex min-h-11 items-center justify-center rounded-lg border border-zinc-200 px-3 text-xs text-zinc-600 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </form>
        </div>

        {!activeExam || !progress || !countdown ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-8 text-center text-sm text-zinc-600 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
            Create an exam above to track syllabus chapters, topics, and scheduled revisions.
          </div>
        ) : (
          <>
            {/* Summary KPI Cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Exam Countdown</p>
                <p
                  className={`mt-1 text-lg font-bold tabular-nums ${
                    countdown.status === 'expired'
                      ? 'text-rose-600 dark:text-rose-400'
                      : countdown.status === 'today'
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-zinc-900 dark:text-white'
                  }`}
                >
                  {countdown.label}
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Syllabus Completion</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                  {progress.overallCompletionPercent}%
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                  {progress.completedTopics}/{progress.totalTopics} topics completed
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Revisions Due / Needs Review</p>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-zinc-900 dark:text-white">
                  {progress.overdueRevisions.length + progress.topicsRequiringRevision.length}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                  {progress.overdueRevisions.length} overdue · {progress.totalRevisionsCompleted} completed
                </p>
              </div>
              <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-xs font-medium text-zinc-500 dark:text-slate-400">Today’s Prep Actions</p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <p className="font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {activeExam.dailyLog[todayIso] || 0}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveExam((exam) => ({
                        ...exam,
                        dailyLog: { ...exam.dailyLog, [todayIso]: (exam.dailyLog[todayIso] || 0) + 1 },
                      }))
                    }
                    className="min-h-9 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    +1 Study Log
                  </button>
                </div>
              </div>
            </div>

            {/* Section Tabs */}
            <div role="tablist" aria-label="Exam tracker views" className="inline-flex rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-800 dark:bg-slate-900">
              {(
                [
                  { id: 'syllabus', label: 'Syllabus & Topics' },
                  {
                    id: 'revisions',
                    label: `Revision Planner (${progress.overdueRevisions.length + progress.upcomingRevisions.length + progress.topicsRequiringRevision.length})`,
                  },
                  { id: 'analytics', label: 'Subject & Chapter Progress' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-10 rounded-lg px-3 text-xs font-semibold transition-colors ${
                    activeTab === tab.id
                      ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                      : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'syllabus' && (
              <div className="space-y-4">
                {/* Add Subject */}
                <form onSubmit={handleAddSubject} className="flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-3.5 sm:flex-row dark:border-slate-800 dark:bg-slate-900/70">
                  <label htmlFor="new-exam-subject" className="sr-only">Add subject</label>
                  <input
                    id="new-exam-subject"
                    type="text"
                    placeholder="Add subject to syllabus (e.g., Organic Chemistry)..."
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    className="min-h-11 flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Add Subject
                  </button>
                </form>

                {activeExam.subjects.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-6 text-center text-sm text-zinc-500 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-400">
                    No subjects yet. Add your first subject above.
                  </div>
                ) : (
                  activeExam.subjects.map((subject, subIdx) => {
                    const subSummary = progress.subjectProgress[subIdx];
                    return (
                      <section
                        key={subject.id}
                        className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 dark:border-slate-800">
                          <div>
                            <h3 className="flex items-center gap-2 text-base font-bold text-zinc-900 dark:text-white">
                              <BookOpen className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                              {subject.name}
                            </h3>
                            <p className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
                              {subSummary?.completedTopics ?? 0}/{subSummary?.totalTopics ?? 0} topics completed (
                              {subSummary?.completionPercent ?? 0}%)
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveExam((exam) => ({
                                ...exam,
                                subjects: exam.subjects.filter((s) => s.id !== subject.id),
                              }))
                            }
                            aria-label={`Delete subject ${subject.name}`}
                            className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-zinc-200 px-2.5 text-xs text-zinc-600 hover:bg-rose-50 hover:text-rose-700 dark:border-slate-700 dark:text-slate-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete Subject
                          </button>
                        </div>

                        {/* Chapters */}
                        <div className="mt-3 space-y-3">
                          {subject.chapters.map((chapter) => {
                            const tDraft = topicDrafts[chapter.id] ?? {
                              title: '',
                              importance: 'medium' as TopicImportance,
                              repeatDays: '7',
                            };
                            return (
                              <div
                                key={chapter.id}
                                className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-white">
                                    {chapter.name}
                                  </h4>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateActiveExam((exam) => ({
                                        ...exam,
                                        subjects: exam.subjects.map((s) =>
                                          s.id === subject.id
                                            ? { ...s, chapters: s.chapters.filter((c) => c.id !== chapter.id) }
                                            : s,
                                        ),
                                      }))
                                    }
                                    className="text-xs text-zinc-500 hover:text-rose-600 dark:text-slate-400"
                                  >
                                    Remove Chapter
                                  </button>
                                </div>

                                {/* Topics list */}
                                <div className="mt-2.5 space-y-2">
                                  {chapter.topics.map((topic) => (
                                    <div
                                      key={topic.id}
                                      className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-white p-2.5 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900"
                                    >
                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-zinc-900 dark:text-white">
                                          {topic.title}
                                        </p>
                                        <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-slate-400">
                                          Importance: <span className="font-semibold capitalize">{topic.importance}</span> · Revisions:{' '}
                                          <span className="font-mono tabular-nums">{topic.revisionsCompleted}</span>
                                          {topic.nextRevisionDate && (
                                            <> · Next rev: <span className="font-mono">{topic.nextRevisionDate}</span></>
                                          )}
                                        </p>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        <select
                                          aria-label={`Status for ${topic.title}`}
                                          value={topic.status}
                                          onChange={(e) =>
                                            handleTopicStatusChange(
                                              subject.id,
                                              chapter.id,
                                              topic.id,
                                              e.target.value as TopicCompletionStatus,
                                            )
                                          }
                                          className={`min-h-10 rounded-lg border px-2.5 text-xs font-semibold ${STATUS_META[topic.status].badgeClass}`}
                                        >
                                          <option value="not-started">Not Started</option>
                                          <option value="in-progress">In Progress</option>
                                          <option value="completed">Completed</option>
                                          <option value="needs-revision">Needs Revision</option>
                                        </select>

                                        <input
                                          type="date"
                                          aria-label={`Next revision date for ${topic.title}`}
                                          value={topic.nextRevisionDate ?? ''}
                                          onChange={(e) =>
                                            handleTopicScheduleUpdate(
                                              subject.id,
                                              chapter.id,
                                              topic.id,
                                              e.target.value,
                                              String(topic.revisionRepeatDays ?? ''),
                                            )
                                          }
                                          className="min-h-10 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                        />

                                        <button
                                          type="button"
                                          onClick={() => handleCompleteRevision(subject.id, chapter.id, topic.id)}
                                          title="Mark revision completed"
                                          className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                                        >
                                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                          Revise Done
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleDeleteTopic(subject.id, chapter.id, topic.id)}
                                          aria-label={`Delete topic ${topic.title}`}
                                          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {/* Add Topic Row */}
                                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-12">
                                  <input
                                    type="text"
                                    placeholder="Add topic title..."
                                    aria-label={`New topic for ${chapter.name}`}
                                    value={tDraft.title}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [chapter.id]: { ...tDraft, title: e.target.value },
                                      }))
                                    }
                                    className="min-h-10 rounded-lg border border-zinc-300 bg-white px-3 text-xs sm:col-span-5 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                  />
                                  <select
                                    aria-label={`Importance for new topic in ${chapter.name}`}
                                    value={tDraft.importance}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [chapter.id]: { ...tDraft, importance: e.target.value as TopicImportance },
                                      }))
                                    }
                                    className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                  >
                                    {IMPORTANCE_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="number"
                                    min="0"
                                    max="90"
                                    placeholder="Repeat days"
                                    aria-label="Revision interval days"
                                    value={tDraft.repeatDays}
                                    onChange={(e) =>
                                      setTopicDrafts((prev) => ({
                                        ...prev,
                                        [chapter.id]: { ...tDraft, repeatDays: e.target.value },
                                      }))
                                    }
                                    className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2 text-xs tabular-nums sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleAddTopic(subject.id, chapter.id)}
                                    className="min-h-10 rounded-lg bg-zinc-900 px-3 text-xs font-semibold text-white hover:bg-zinc-800 sm:col-span-2 dark:bg-blue-600 dark:hover:bg-blue-700"
                                  >
                                    + Topic
                                  </button>
                                </div>
                              </div>
                            );
                          })}

                          {/* Add Chapter Row */}
                          <div className="flex flex-col gap-2 sm:flex-row">
                            <input
                              type="text"
                              placeholder={`Add chapter to ${subject.name}...`}
                              aria-label={`New chapter in ${subject.name}`}
                              value={chapterDrafts[subject.id] ?? ''}
                              onChange={(e) =>
                                setChapterDrafts((prev) => ({ ...prev, [subject.id]: e.target.value }))
                              }
                              className="min-h-10 flex-1 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddChapter(subject.id)}
                              className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              Add Chapter
                            </button>
                          </div>
                        </div>
                      </section>
                    );
                  })
                )}
              </div>
            )}

            {activeTab === 'revisions' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Overdue Revisions */}
                <div className="rounded-xl border border-rose-200 bg-white p-4 dark:border-rose-900/50 dark:bg-slate-900/70">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-rose-800 dark:text-rose-300">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    Overdue Revisions ({progress.overdueRevisions.length})
                  </h3>
                  <div className="mt-3 space-y-2">
                    {progress.overdueRevisions.length === 0 ? (
                      <p className="text-xs text-zinc-500 dark:text-slate-400">No overdue revisions.</p>
                    ) : (
                      progress.overdueRevisions.map((item) => (
                        <div
                          key={item.topic.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-900/40 dark:bg-rose-950/30"
                        >
                          <div>
                            <p className="text-sm font-semibold text-zinc-900 dark:text-white">{item.topic.title}</p>
                            <p className="text-xs text-rose-700 dark:text-rose-300">
                              {item.subjectName} · {item.chapterName} · Due {item.topic.nextRevisionDate}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCompleteRevision(item.subjectId, item.chapterId, item.topic.id)}
                            className="min-h-10 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            Complete
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Upcoming & Flagged Revisions */}
                <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-900 dark:text-white">
                    <CalendarClock className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    Upcoming & Flagged Revisions ({progress.upcomingRevisions.length + progress.topicsRequiringRevision.length})
                  </h3>
                  <div className="mt-3 space-y-2">
                    {progress.topicsRequiringRevision.map((item) => (
                      <div
                        key={`flag-${item.topic.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 dark:border-amber-900/50 dark:bg-amber-950/30"
                      >
                        <div>
                          <p className="text-sm font-semibold text-zinc-900 dark:text-white">{item.topic.title}</p>
                          <p className="text-xs text-amber-800 dark:text-amber-300">
                            {item.subjectName} · Marked Needs Revision
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCompleteRevision(item.subjectId, item.chapterId, item.topic.id)}
                          className="min-h-10 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Mark Revised
                        </button>
                      </div>
                    ))}
                    {progress.upcomingRevisions.map((item) => (
                      <div
                        key={`up-${item.topic.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div>
                          <p className="text-sm font-semibold text-zinc-900 dark:text-white">{item.topic.title}</p>
                          <p className="text-xs text-zinc-500 dark:text-slate-400">
                            {item.subjectName} · Scheduled {item.topic.nextRevisionDate}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCompleteRevision(item.subjectId, item.chapterId, item.topic.id)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Done
                        </button>
                      </div>
                    ))}
                    {progress.upcomingRevisions.length === 0 && progress.topicsRequiringRevision.length === 0 && (
                      <p className="text-xs text-zinc-500 dark:text-slate-400">
                        No upcoming scheduled revisions. Set a revision date on any topic in the Syllabus tab.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'analytics' && (
              <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Subject & Chapter Completion Breakdown
                </h3>
                {progress.subjectProgress.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-slate-400">Add subjects and topics to view progress analytics.</p>
                ) : (
                  <div className="space-y-4">
                    {progress.subjectProgress.map((sub) => (
                      <div key={sub.subjectId} className="space-y-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/50">
                        <div className="flex items-center justify-between text-sm font-bold text-zinc-900 dark:text-white">
                          <span>{sub.name}</span>
                          <span className="font-mono tabular-nums">
                            {sub.completedTopics}/{sub.totalTopics} ({sub.completionPercent}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-blue-600 transition-all"
                            style={{ width: `${sub.completionPercent}%` }}
                          />
                        </div>
                        {sub.chapters.length > 0 && (
                          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {sub.chapters.map((ch) => (
                              <div key={ch.chapterId} className="rounded-lg border border-zinc-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                                <div className="flex items-center justify-between font-medium text-zinc-800 dark:text-slate-200">
                                  <span>{ch.name}</span>
                                  <span className="font-mono tabular-nums">{ch.completionPercent}%</span>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-slate-800">
                                  <div
                                    className="h-full rounded-full bg-emerald-600"
                                    style={{ width: `${ch.completionPercent}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </ToolWorkspace>
  );
}
