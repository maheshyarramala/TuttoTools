import Papa from 'papaparse';
import { Check, Copy, Download, Plus, Printer, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  calculateExamMarksPercentage,
  EXAM_MARKS_STORAGE_KEY,
  type ExamSubjectMarkInput,
} from '../../services/education/academicCalculatorsService';
import { safeReadStorageJson, safeWriteStorageJson } from '../../services/education/studyToolsService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';
import { triggerSafePrint } from '../../utils/print';

const INITIAL_SUBJECTS: ExamSubjectMarkInput[] = [
  {
    id: 'em-1',
    name: 'English Core',
    useTheoryPractical: false,
    obtainedMarks: '86',
    maxMarks: '100',
    theoryObtained: '66',
    theoryMax: '80',
    practicalObtained: '20',
    practicalMax: '20',
    weight: '1',
  },
  {
    id: 'em-2',
    name: 'Mathematics',
    useTheoryPractical: false,
    obtainedMarks: '92',
    maxMarks: '100',
    theoryObtained: '72',
    theoryMax: '80',
    practicalObtained: '20',
    practicalMax: '20',
    weight: '1',
  },
  {
    id: 'em-3',
    name: 'Physics',
    useTheoryPractical: true,
    obtainedMarks: '84',
    maxMarks: '100',
    theoryObtained: '56',
    theoryMax: '70',
    practicalObtained: '28',
    practicalMax: '30',
    weight: '1',
  },
  {
    id: 'em-4',
    name: 'Chemistry',
    useTheoryPractical: true,
    obtainedMarks: '81',
    maxMarks: '100',
    theoryObtained: '53',
    theoryMax: '70',
    practicalObtained: '28',
    practicalMax: '30',
    weight: '1',
  },
  {
    id: 'em-5',
    name: 'Computer Science',
    useTheoryPractical: true,
    obtainedMarks: '95',
    maxMarks: '100',
    theoryObtained: '66',
    theoryMax: '70',
    practicalObtained: '29',
    practicalMax: '30',
    weight: '1',
  },
];

interface PersistedExamMarksState {
  subjects: ExamSubjectMarkInput[];
  overallPassPercent: string;
  requireSubjectPass: boolean;
  subjectPassPercent: string;
  useWeights: boolean;
}

function isPersistedExamMarks(raw: unknown): raw is PersistedExamMarksState {
  return Boolean(raw && typeof raw === 'object' && Array.isArray((raw as PersistedExamMarksState).subjects));
}

export default function ExamMarksPercentageTool({ tool }: { tool: ToolDefinition }) {
  const [{ value: initial }] = useState(() =>
    safeReadStorageJson<PersistedExamMarksState>(
      EXAM_MARKS_STORAGE_KEY,
      {
        subjects: INITIAL_SUBJECTS,
        overallPassPercent: '35',
        requireSubjectPass: true,
        subjectPassPercent: '33',
        useWeights: false,
      },
      isPersistedExamMarks,
    ),
  );

  const [subjects, setSubjects] = useState<ExamSubjectMarkInput[]>(initial.subjects);
  const [overallPassPercent, setOverallPassPercent] = useState(initial.overallPassPercent);
  const [requireSubjectPass, setRequireSubjectPass] = useState(initial.requireSubjectPass);
  const [subjectPassPercent, setSubjectPassPercent] = useState(initial.subjectPassPercent);
  const [useWeights, setUseWeights] = useState(initial.useWeights);
  const [copied, setCopied] = useState(false);
  const [printNotice, setPrintNotice] = useState<string | null>(null);

  useEffect(() => {
    safeWriteStorageJson(EXAM_MARKS_STORAGE_KEY, {
      subjects,
      overallPassPercent,
      requireSubjectPass,
      subjectPassPercent,
      useWeights,
    });
  }, [subjects, overallPassPercent, requireSubjectPass, subjectPassPercent, useWeights]);

  const result = useMemo(
    () =>
      calculateExamMarksPercentage({
        subjects,
        overallPassPercent: Number(overallPassPercent) || 35,
        requireSubjectPass,
        subjectPassPercent: Number(subjectPassPercent) || 33,
        useWeights,
      }),
    [subjects, overallPassPercent, requireSubjectPass, subjectPassPercent, useWeights],
  );

  const handleAddSubject = () => {
    setSubjects((prev) => [
      ...prev,
      {
        id: `em-${Date.now()}-${prev.length}`,
        name: `Subject ${prev.length + 1}`,
        useTheoryPractical: false,
        obtainedMarks: '',
        maxMarks: '100',
        theoryObtained: '',
        theoryMax: '70',
        practicalObtained: '',
        practicalMax: '30',
        weight: '1',
      },
    ]);
  };

  const updateSubject = (id: string, patch: Partial<ExamSubjectMarkInput>) => {
    setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleExportCsv = () => {
    if (!result.valid) return;
    const csv = Papa.unparse(
      result.subjects.map((s) => ({
        Subject: s.name,
        Obtained: s.obtained,
        Maximum: s.max,
        Percentage: `${s.percent.toFixed(2)}%`,
        Status: s.passed ? 'PASS' : 'FAIL',
        ShortfallMarks: s.marksShortfallToPass,
      })),
    );
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), 'exam-marksheet.csv');
  };

  const handleCopy = async () => {
    if (!result.valid) return;
    const lines = [
      `Exam Marks Marksheet Summary`,
      `Total Marks: ${result.totalObtained} / ${result.totalMax}`,
      `Overall Percentage: ${result.overallPercentage.toFixed(2)}%`,
      `Status: ${result.overallPassed ? 'PASS' : 'NEEDS IMPROVEMENT'}`,
      `Passed Subjects: ${result.passedSubjectsCount}/${result.subjects.length}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const pdfLines = result.valid
    ? [
        `Total Marks Obtained: ${result.totalObtained} / ${result.totalMax}`,
        `Aggregate Percentage: ${result.overallPercentage.toFixed(2)}%`,
        ...(useWeights ? [`Weighted Percentage: ${result.weightedPercentage.toFixed(2)}%`] : []),
        `Overall Result Status: ${result.overallPassed ? 'PASSED' : 'FAILED'} (Threshold ${overallPassPercent}%)`,
        `Subjects Passed: ${result.passedSubjectsCount} | Failed: ${result.failedSubjectsCount}`,
        ...(result.highestSubject
          ? [`Highest Scoring Subject: ${result.highestSubject.name} (${result.highestSubject.percent.toFixed(2)}%)`]
          : []),
        ...(result.lowestSubject
          ? [`Lowest Scoring Subject: ${result.lowestSubject.name} (${result.lowestSubject.percent.toFixed(2)}%)`]
          : []),
      ]
    : [];

  const pdfTables = result.valid
    ? [
        {
          title: 'Subject-Wise Marksheet',
          headers: ['Subject', 'Obtained', 'Max', 'Percentage', 'Status'],
          rows: result.subjects.map((s) => [
            s.name,
            String(s.obtained),
            String(s.max),
            `${s.percent.toFixed(2)}%`,
            s.passed ? 'Pass' : `Fail (-${s.marksShortfallToPass})`,
          ]),
        },
      ]
    : undefined;

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setSubjects(INITIAL_SUBJECTS);
        setOverallPassPercent('35');
        setRequireSubjectPass(true);
        setSubjectPassPercent('33');
        setUseWeights(false);
        setPrintNotice(null);
      }}
    >
      <div className="space-y-4">
        {/* Pass Threshold & Settings */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="overall-pass-pct" className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Overall Pass %:
              </label>
              <input
                id="overall-pass-pct"
                type="number"
                min="1"
                max="100"
                value={overallPassPercent}
                onChange={(e) => setOverallPassPercent(e.target.value)}
                className="min-h-10 w-20 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={requireSubjectPass}
                onChange={(e) => setRequireSubjectPass(e.target.checked)}
                className="rounded accent-blue-600"
              />
              Subject pass cutoff:
            </label>
            {requireSubjectPass && (
              <input
                type="number"
                aria-label="Per-subject pass percentage"
                min="1"
                max="100"
                value={subjectPassPercent}
                onChange={(e) => setSubjectPassPercent(e.target.value)}
                className="min-h-10 w-20 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            )}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={useWeights}
              onChange={(e) => setUseWeights(e.target.checked)}
              className="rounded accent-blue-600"
            />
            Enable Subject Credits / Weights
          </label>
        </div>

        {printNotice && (
          <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            {printNotice}
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Subjects Input List */}
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                Subjects ({subjects.length})
              </h2>
              <button
                type="button"
                onClick={handleAddSubject}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Subject
              </button>
            </div>

            <div className="space-y-2.5">
              {subjects.map((sub, idx) => (
                <div
                  key={sub.id}
                  className="space-y-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      aria-label={`Subject #${idx + 1} name`}
                      placeholder={`Subject #${idx + 1}`}
                      value={sub.name}
                      onChange={(e) => updateSubject(sub.id, { name: e.target.value })}
                      className="min-h-10 flex-1 rounded-lg border border-zinc-300 bg-white px-2.5 text-sm font-medium dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={sub.useTheoryPractical}
                        onChange={(e) => updateSubject(sub.id, { useTheoryPractical: e.target.checked })}
                        className="rounded accent-blue-600"
                      />
                      Theory + Practical
                    </label>
                    <button
                      type="button"
                      onClick={() => setSubjects((prev) => prev.filter((s) => s.id !== sub.id))}
                      disabled={subjects.length <= 1}
                      aria-label={`Delete ${sub.name || `Subject ${idx + 1}`}`}
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {!sub.useTheoryPractical ? (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      <div>
                        <label className="block text-[11px] text-zinc-500 dark:text-slate-400">Obtained Marks</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          aria-label={`${sub.name} obtained marks`}
                          value={sub.obtainedMarks}
                          onChange={(e) => updateSubject(sub.id, { obtainedMarks: e.target.value })}
                          className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-500 dark:text-slate-400">Max Marks</label>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          aria-label={`${sub.name} max marks`}
                          value={sub.maxMarks}
                          onChange={(e) => updateSubject(sub.id, { maxMarks: e.target.value })}
                          className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      {useWeights && (
                        <div>
                          <label className="block text-[11px] text-zinc-500 dark:text-slate-400">Weight</label>
                          <input
                            type="number"
                            step="0.5"
                            min="0.1"
                            value={sub.weight}
                            onChange={(e) => updateSubject(sub.id, { weight: e.target.value })}
                            className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <div>
                        <label className="block text-[11px] text-zinc-500 dark:text-slate-400">Theory Scored</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={sub.theoryObtained}
                          onChange={(e) => updateSubject(sub.id, { theoryObtained: e.target.value })}
                          className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 font-mono text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-500 dark:text-slate-400">Theory Max</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={sub.theoryMax}
                          onChange={(e) => updateSubject(sub.id, { theoryMax: e.target.value })}
                          className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 font-mono text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-500 dark:text-slate-400">Practical Scored</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={sub.practicalObtained}
                          onChange={(e) => updateSubject(sub.id, { practicalObtained: e.target.value })}
                          className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 font-mono text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-zinc-500 dark:text-slate-400">Practical Max</label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={sub.practicalMax}
                          onChange={(e) => updateSubject(sub.id, { practicalMax: e.target.value })}
                          className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 font-mono text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Results & Marksheet Summary */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
            {result.invalidSubjectNames.length > 0 && (
              <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-950 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                Invalid or incomplete marks skipped for: <strong>{result.invalidSubjectNames.join(', ')}</strong> (obtained marks must be ≤ max marks).
              </div>
            )}

            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                {result.error}
              </div>
            ) : (
              <>
                <div
                  className={`rounded-xl border p-5 text-center ${
                    result.overallPassed
                      ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                      : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
                    Overall Exam Percentage
                  </p>
                  <p
                    data-testid="exam-overall-percentage"
                    className="mt-1 font-mono text-5xl font-extrabold text-zinc-900 tabular-nums dark:text-white"
                  >
                    {result.overallPercentage.toFixed(2)}%
                  </p>
                  <p className="mt-1 font-mono text-sm font-bold text-zinc-700 tabular-nums dark:text-slate-200">
                    {result.totalObtained} / {result.totalMax} Marks
                  </p>
                  {useWeights && (
                    <p className="mt-1 text-xs font-semibold text-blue-700 dark:text-blue-300">
                      Weighted Average: {result.weightedPercentage.toFixed(2)}%
                    </p>
                  )}
                  <p
                    className={`mt-2 text-sm font-bold ${
                      result.overallPassed ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-800 dark:text-rose-300'
                    }`}
                  >
                    {result.overallPassed
                      ? `PASSED (${result.passedSubjectsCount}/${result.subjects.length} subjects cleared)`
                      : `FAIL / SHORTFALL (${result.failedSubjectsCount} failed · ${result.overallShortfallMarks > 0 ? `Need +${result.overallShortfallMarks} overall marks` : 'Check failed subject'})`}
                  </p>
                </div>

                {/* Subject Percentage Bars */}
                <div className="space-y-2">
                  {result.subjects.map((sub) => (
                    <div key={sub.id} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-zinc-900 dark:text-white">{sub.name}</span>
                        <span className="font-mono tabular-nums text-zinc-700 dark:text-slate-300">
                          {sub.obtained}/{sub.max} ({sub.percent.toFixed(1)}%){' '}
                          <span className={sub.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                            {sub.passed ? 'PASS' : `-${sub.marksShortfallToPass}`}
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${sub.passed ? 'bg-blue-600' : 'bg-rose-600'}`}
                          style={{ width: `${Math.max(2, Math.min(100, sub.percent))}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {result.highestSubject && (
                    <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-zinc-500 dark:text-slate-400">Highest Subject</p>
                      <p className="font-bold text-emerald-700 dark:text-emerald-400">
                        {result.highestSubject.name} ({result.highestSubject.percent.toFixed(1)}%)
                      </p>
                    </div>
                  )}
                  {result.lowestSubject && (
                    <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-zinc-500 dark:text-slate-400">Lowest Subject</p>
                      <p className="font-bold text-amber-700 dark:text-amber-400">
                        {result.lowestSubject.name} ({result.lowestSubject.percent.toFixed(1)}%)
                      </p>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copied ? 'Copied!' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = triggerSafePrint('Download PDF');
                      if (res.notice) setPrintNotice(res.notice);
                    }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                    Print
                  </button>
                  <CalculatorPdfExportButton
                    title="Exam Marks Percentage Marksheet"
                    subtitle="SUBJECT-WISE ACADEMIC REPORT"
                    fileName="exam-marks-percentage-report.pdf"
                    disclaimer="Verify board-specific pass rules and subject normalization with your official institution guidelines."
                    lines={pdfLines}
                    tables={pdfTables}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
