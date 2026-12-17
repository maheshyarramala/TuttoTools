import { Check, Copy, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  calculateStudentGrade,
  DEFAULT_GRADE_BOUNDARIES,
  GRADE_CONFIG_STORAGE_KEY,
  validateGradeBoundaries,
  type AssessmentItem,
  type GradeBoundary,
  type GradeCalculationMode,
} from '../../services/education/academicCalculatorsService';
import { safeReadStorageJson, safeWriteStorageJson } from '../../services/education/studyToolsService';
import type { ToolDefinition } from '../../types/tool';

const ASSESSMENT_CATEGORIES = [
  'Assignments',
  'Internal Exam',
  'Midterm',
  'Practical / Lab',
  'Project',
  'Final Exam',
  'Attendance',
  'Custom',
];

const INITIAL_ASSESSMENTS: AssessmentItem[] = [
  { id: 'as-1', name: 'Assignments & Quizzes', category: 'Assignments', obtainedMarks: '18', maxMarks: '20', weightPercent: '20' },
  { id: 'as-2', name: 'Midterm Examination', category: 'Midterm', obtainedMarks: '25', maxMarks: '30', weightPercent: '30' },
  { id: 'as-3', name: 'Lab & Practical Work', category: 'Practical / Lab', obtainedMarks: '17', maxMarks: '20', weightPercent: '10' },
  { id: 'as-4', name: 'Final Semester Exam', category: 'Final Exam', obtainedMarks: '33', maxMarks: '40', weightPercent: '40' },
];

interface PersistedGradeConfig {
  mode: GradeCalculationMode;
  boundaries: GradeBoundary[];
}

function isPersistedGradeConfig(raw: unknown): raw is PersistedGradeConfig {
  return Boolean(
    raw &&
      typeof raw === 'object' &&
      Array.isArray((raw as PersistedGradeConfig).boundaries),
  );
}

export default function StudentGradeCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [{ value: savedConfig }] = useState(() =>
    safeReadStorageJson<PersistedGradeConfig>(
      GRADE_CONFIG_STORAGE_KEY,
      { mode: 'weighted', boundaries: DEFAULT_GRADE_BOUNDARIES },
      isPersistedGradeConfig,
    ),
  );

  const [mode, setMode] = useState<GradeCalculationMode>(savedConfig.mode);
  const [boundaries, setBoundaries] = useState<GradeBoundary[]>(savedConfig.boundaries);
  const [assessments, setAssessments] = useState<AssessmentItem[]>(INITIAL_ASSESSMENTS);
  const [targetGradeId, setTargetGradeId] = useState<string>(savedConfig.boundaries[0]?.id ?? 'gb-ap');
  const [showBoundariesEditor, setShowBoundariesEditor] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    safeWriteStorageJson(GRADE_CONFIG_STORAGE_KEY, { mode, boundaries });
  }, [mode, boundaries]);

  const boundaryValidation = useMemo(() => validateGradeBoundaries(boundaries), [boundaries]);

  const result = useMemo(
    () =>
      calculateStudentGrade({
        assessments,
        mode,
        boundaries,
        targetGradeId,
      }),
    [assessments, mode, boundaries, targetGradeId],
  );

  const liveWeightTotal = useMemo(
    () => assessments.reduce((sum, a) => sum + (Number(a.weightPercent) || 0), 0),
    [assessments],
  );

  const handleAddAssessment = () => {
    setAssessments((prev) => [
      ...prev,
      {
        id: `as-${Date.now()}-${prev.length}`,
        name: `Component ${prev.length + 1}`,
        category: 'Custom',
        obtainedMarks: '0',
        maxMarks: '20',
        weightPercent: '0',
      },
    ]);
  };

  const handleUpdateAssessment = (id: string, patch: Partial<AssessmentItem>) => {
    setAssessments((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  };

  const handleAddBoundary = () => {
    setBoundaries((prev) => [
      ...prev,
      { id: `gb-${Date.now()}`, label: 'New', minPercent: 0, maxPercent: 0 },
    ]);
  };

  const handleCopy = async () => {
    if (!result.valid) return;
    const text = [
      `Student Grade Calculation (${mode === 'weighted' ? 'Weighted Average' : 'Total Marks'})`,
      `Overall Score: ${result.percentage.toFixed(2)}% | Final Grade: ${result.finalGrade}`,
      `Total Marks: ${result.totalObtained} / ${result.totalMax}`,
      result.targetDeltaPercent !== null
        ? result.targetAchieved
          ? 'Target grade achieved!'
          : `Needed for target grade: +${result.targetDeltaPercent.toFixed(2)}%`
        : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const pdfLines = result.valid
    ? [
        `Calculation Mode: ${mode === 'weighted' ? 'Weighted Average' : 'Total Marks'}`,
        `Overall Percentage: ${result.percentage.toFixed(2)}%`,
        `Final Letter / Band Grade: ${result.finalGrade}`,
        `Aggregate Marks: ${result.totalObtained} / ${result.totalMax}`,
        ...(result.highestAssessment
          ? [`Highest Assessment: ${result.highestAssessment.name} (${result.highestAssessment.percent}%)`]
          : []),
        ...(result.lowestAssessment
          ? [`Lowest Assessment: ${result.lowestAssessment.name} (${result.lowestAssessment.percent}%)`]
          : []),
      ]
    : [];

  const pdfTables = result.valid
    ? [
        {
          title: 'Assessment Breakdown',
          headers: ['Assessment', 'Category', 'Marks', 'Score %', 'Weight %'],
          rows: result.assessmentsBreakdown.map((r) => [
            r.name,
            r.category,
            `${r.obtained} / ${r.max}`,
            `${r.percent.toFixed(2)}%`,
            mode === 'weighted' ? `${r.weight}%` : '—',
          ]),
        },
      ]
    : undefined;

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setMode('weighted');
        setAssessments(INITIAL_ASSESSMENTS);
        setBoundaries(DEFAULT_GRADE_BOUNDARIES);
        setTargetGradeId(DEFAULT_GRADE_BOUNDARIES[0].id);
      }}
    >
      <div className="space-y-4">
        {/* Top Mode & Config Controls */}
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900/70">
          <div role="tablist" aria-label="Grade calculation mode" className="inline-flex rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'weighted'}
              onClick={() => setMode('weighted')}
              className={`min-h-10 rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === 'weighted'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
              }`}
            >
              Weighted Average
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'total'}
              onClick={() => setMode('total')}
              className={`min-h-10 rounded-lg px-3 text-xs font-semibold transition-colors ${
                mode === 'total'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
              }`}
            >
              Total Marks
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="target-grade-select" className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
              Target Grade:
            </label>
            <select
              id="target-grade-select"
              value={targetGradeId}
              onChange={(e) => setTargetGradeId(e.target.value)}
              className="min-h-10 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {boundaries.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label} (≥ {b.minPercent}%)
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setShowBoundariesEditor((v) => !v)}
              className="min-h-10 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {showBoundariesEditor ? 'Hide Grade Scale' : 'Customize Grade Scale'}
            </button>
          </div>
        </div>

        {/* Editable Grade Boundaries Drawer */}
        {showBoundariesEditor && (
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Editable Grade Boundaries (Generic Default — Customize to Your Institution)
                </h3>
                <p className="text-xs text-zinc-500 dark:text-slate-400">
                  Saved automatically in this browser. Bands must cover 0%–100% without overlaps or gaps.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleAddBoundary}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add Band
                </button>
                <button
                  type="button"
                  onClick={() => setBoundaries(DEFAULT_GRADE_BOUNDARIES)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:text-slate-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore Defaults
                </button>
              </div>
            </div>

            {!boundaryValidation.valid && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                {boundaryValidation.error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {boundaries.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2 dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <input
                    type="text"
                    aria-label="Grade label"
                    value={b.label}
                    onChange={(e) =>
                      setBoundaries((prev) =>
                        prev.map((item) => (item.id === b.id ? { ...item, label: e.target.value } : item)),
                      )
                    }
                    className="min-h-9 w-16 rounded border border-zinc-300 bg-white px-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="number"
                    step="0.01"
                    aria-label={`${b.label} min percent`}
                    value={b.minPercent}
                    onChange={(e) =>
                      setBoundaries((prev) =>
                        prev.map((item) =>
                          item.id === b.id ? { ...item, minPercent: Number(e.target.value) } : item,
                        ),
                      )
                    }
                    className="min-h-9 w-20 rounded border border-zinc-300 bg-white px-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="text-xs text-zinc-400">–</span>
                  <input
                    type="number"
                    step="0.01"
                    aria-label={`${b.label} max percent`}
                    value={b.maxPercent}
                    onChange={(e) =>
                      setBoundaries((prev) =>
                        prev.map((item) =>
                          item.id === b.id ? { ...item, maxPercent: Number(e.target.value) } : item,
                        ),
                      )
                    }
                    className="min-h-9 w-20 rounded border border-zinc-300 bg-white px-2 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setBoundaries((prev) => prev.filter((item) => item.id !== b.id))}
                    disabled={boundaries.length <= 1}
                    aria-label={`Delete grade band ${b.label}`}
                    className="min-h-9 min-w-9 rounded text-zinc-400 hover:text-rose-600 disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Assessments Table */}
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Course Assessments ({assessments.length})
                </h2>
                {mode === 'weighted' && (
                  <p
                    className={`text-xs font-medium tabular-nums ${
                      Math.abs(liveWeightTotal - 100) <= 0.05
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    Total Weight: {liveWeightTotal.toFixed(1)}% / 100%
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleAddAssessment}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Component
              </button>
            </div>

            <div className="space-y-2">
              {assessments.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 sm:grid-cols-12 sm:items-end dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="sm:col-span-4">
                    <label htmlFor={`as-name-${item.id}`} className="block text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      Assessment Name
                    </label>
                    <input
                      id={`as-name-${item.id}`}
                      type="text"
                      value={item.name}
                      onChange={(e) => handleUpdateAssessment(item.id, { name: e.target.value })}
                      className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`as-cat-${item.id}`} className="block text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      Type
                    </label>
                    <select
                      id={`as-cat-${item.id}`}
                      value={item.category}
                      onChange={(e) => handleUpdateAssessment(item.id, { category: e.target.value })}
                      className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {ASSESSMENT_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`as-ob-${item.id}`} className="block text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      Obtained
                    </label>
                    <input
                      id={`as-ob-${item.id}`}
                      type="number"
                      step="0.5"
                      min="0"
                      value={item.obtainedMarks}
                      onChange={(e) => handleUpdateAssessment(item.id, { obtainedMarks: e.target.value })}
                      className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 font-mono text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`as-max-${item.id}`} className="block text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      Max
                    </label>
                    <input
                      id={`as-max-${item.id}`}
                      type="number"
                      step="0.5"
                      min="1"
                      value={item.maxMarks}
                      onChange={(e) => handleUpdateAssessment(item.id, { maxMarks: e.target.value })}
                      className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2 font-mono text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  {mode === 'weighted' && (
                    <div className="sm:col-span-1">
                      <label htmlFor={`as-wt-${item.id}`} className="block text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                        Wt %
                      </label>
                      <input
                        id={`as-wt-${item.id}`}
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={item.weightPercent}
                        onChange={(e) => handleUpdateAssessment(item.id, { weightPercent: e.target.value })}
                        className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-1.5 font-mono text-xs font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </div>
                  )}
                  <div className="flex justify-end sm:col-span-1">
                    <button
                      type="button"
                      onClick={() => setAssessments((prev) => prev.filter((a) => a.id !== item.id))}
                      disabled={assessments.length <= 1}
                      aria-label={`Remove ${item.name}`}
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Results Card */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                {result.error}
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-5 text-center dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Final Grade & Percentage
                  </p>
                  <div className="mt-2 flex items-baseline justify-center gap-3">
                    <span
                      data-testid="grade-letter-output"
                      className="font-mono text-5xl font-extrabold text-blue-700 dark:text-blue-400"
                    >
                      {result.finalGrade}
                    </span>
                    <span
                      data-testid="grade-percent-output"
                      className="font-mono text-3xl font-bold text-zinc-900 tabular-nums dark:text-white"
                    >
                      {result.percentage.toFixed(2)}%
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-zinc-600 dark:text-slate-300">
                    Aggregate Marks: <strong className="font-mono tabular-nums">{result.totalObtained} / {result.totalMax}</strong>
                  </p>
                </div>

                {result.targetDeltaPercent !== null && (
                  <div
                    className={`rounded-lg border p-3 text-xs font-medium ${
                      result.targetAchieved
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                        : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
                    }`}
                  >
                    {result.targetAchieved
                      ? 'Target grade achieved at your current score.'
                      : `You need +${result.targetDeltaPercent.toFixed(2)}% higher overall score to reach your selected target grade.`}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  {result.highestAssessment && (
                    <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-[11px] text-zinc-500 dark:text-slate-400">Highest Component</p>
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        {result.highestAssessment.name} ({result.highestAssessment.percent.toFixed(1)}%)
                      </p>
                    </div>
                  )}
                  {result.lowestAssessment && (
                    <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-[11px] text-zinc-500 dark:text-slate-400">Lowest Component</p>
                      <p className="text-xs font-bold text-amber-700 dark:text-amber-400">
                        {result.lowestAssessment.name} ({result.lowestAssessment.percent.toFixed(1)}%)
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copied ? 'Copied!' : 'Copy Result'}
                  </button>
                  <CalculatorPdfExportButton
                    title="Student Grade Calculation Report"
                    subtitle="COURSE ASSESSMENT & GRADE SUMMARY"
                    fileName="student-grade-report.pdf"
                    disclaimer="Default grading bands are customizable examples. Always follow your institution's official syllabus scale."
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
