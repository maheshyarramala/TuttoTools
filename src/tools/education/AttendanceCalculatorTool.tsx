import { Check, Copy, Download, Info, Plus, Trash2, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  ATTENDANCE_STORAGE_KEY,
  calculateAttendanceMetrics,
} from '../../services/education/academicCalculatorsService';
import {
  getLocalIsoDate,
  safeReadStorageJson,
  safeWriteStorageJson,
} from '../../services/education/studyToolsService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

interface SubjectAttendanceRecord {
  id: string;
  subject: string;
  semesterOrMonth: string;
  totalClasses: number;
  attendedClasses: number;
  updatedAt: string;
}

interface PersistedAttendanceState {
  totalClasses: string;
  attendedClasses: string;
  targetPreset: string;
  customTarget: string;
  subjects: SubjectAttendanceRecord[];
}

const DEFAULT_ATTENDANCE_SUBJECTS = (todayIso: string): SubjectAttendanceRecord[] => [
  { id: 'att-1', subject: 'Data Structures & Algorithms', semesterOrMonth: 'Semester 4', totalClasses: 32, attendedClasses: 22, updatedAt: todayIso },
  { id: 'att-2', subject: 'Operating Systems', semesterOrMonth: 'Semester 4', totalClasses: 28, attendedClasses: 24, updatedAt: todayIso },
];

function isPersistedAttendance(raw: unknown): raw is PersistedAttendanceState {
  return Boolean(raw && typeof raw === 'object' && Array.isArray((raw as PersistedAttendanceState).subjects));
}

const TARGET_PRESETS = ['65', '70', '75', '80', '85', 'custom'];

export default function AttendanceCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const todayIso = useMemo(() => getLocalIsoDate(), []);
  const [{ value: initial }] = useState(() =>
    safeReadStorageJson<PersistedAttendanceState>(
      ATTENDANCE_STORAGE_KEY,
      {
        totalClasses: '40',
        attendedClasses: '26',
        targetPreset: '75',
        customTarget: '75',
        subjects: DEFAULT_ATTENDANCE_SUBJECTS(todayIso),
      },
      isPersistedAttendance,
    ),
  );

  const [totalClassesInput, setTotalClassesInput] = useState(initial.totalClasses);
  const [attendedClassesInput, setAttendedClassesInput] = useState(initial.attendedClasses);
  const [targetPreset, setTargetPreset] = useState(initial.targetPreset);
  const [customTarget, setCustomTarget] = useState(initial.customTarget);
  const [subjects, setSubjects] = useState<SubjectAttendanceRecord[]>(initial.subjects);

  // Add subject tracker form
  const [newSubName, setNewSubName] = useState('');
  const [newSubPeriod, setNewSubPeriod] = useState('Current Month');
  const [newSubTotal, setNewSubTotal] = useState('20');
  const [newSubAttended, setNewSubAttended] = useState('15');
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    safeWriteStorageJson(ATTENDANCE_STORAGE_KEY, {
      totalClasses: totalClassesInput,
      attendedClasses: attendedClassesInput,
      targetPreset,
      customTarget,
      subjects,
    });
  }, [totalClassesInput, attendedClassesInput, targetPreset, customTarget, subjects]);

  const numericTotal = Number(totalClassesInput);
  const numericAttended = Number(attendedClassesInput);
  const numericTarget = targetPreset === 'custom' ? Number(customTarget) : Number(targetPreset);

  const absentValue = useMemo(() => {
    if (!Number.isInteger(numericTotal) || !Number.isInteger(numericAttended)) return '';
    return String(Math.max(0, numericTotal - numericAttended));
  }, [numericTotal, numericAttended]);

  const handleAbsentChange = (rawAbsent: string) => {
    const absNum = Number(rawAbsent);
    if (!Number.isInteger(numericTotal) || !Number.isFinite(absNum) || absNum < 0) return;
    const clampedAbs = Math.min(numericTotal, Math.round(absNum));
    setAttendedClassesInput(String(Math.max(0, numericTotal - clampedAbs)));
  };

  const result = useMemo(
    () =>
      calculateAttendanceMetrics({
        totalClasses: numericTotal,
        attendedClasses: numericAttended,
        requiredPercent: numericTarget,
      }),
    [numericTotal, numericAttended, numericTarget],
  );

  const combinedSubjectMetrics = useMemo(() => {
    const tot = subjects.reduce((s, r) => s + r.totalClasses, 0);
    const att = subjects.reduce((s, r) => s + r.attendedClasses, 0);
    return calculateAttendanceMetrics({
      totalClasses: tot,
      attendedClasses: att,
      requiredPercent: Number.isFinite(numericTarget) && numericTarget > 0 ? numericTarget : 75,
    });
  }, [subjects, numericTarget]);

  const handleAddSubject = () => {
    const name = newSubName.trim();
    const tot = Number(newSubTotal);
    const att = Number(newSubAttended);
    if (!name) {
      setNotice('Enter a subject name to add to your tracker.');
      return;
    }
    if (!Number.isInteger(tot) || !Number.isInteger(att) || tot < 0 || att < 0 || att > tot) {
      setNotice('Enter valid non-negative integers with attended ≤ total classes.');
      return;
    }
    setSubjects((prev) => [
      ...prev,
      {
        id: `att-${Date.now()}`,
        subject: name.slice(0, 80),
        semesterOrMonth: newSubPeriod.trim() || 'Current Semester',
        totalClasses: tot,
        attendedClasses: att,
        updatedAt: todayIso,
      },
    ]);
    setNewSubName('');
    setNotice(null);
  };

  const handleMarkClass = (id: string, attended: boolean) => {
    setSubjects((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              totalClasses: s.totalClasses + 1,
              attendedClasses: s.attendedClasses + (attended ? 1 : 0),
              updatedAt: todayIso,
            }
          : s,
      ),
    );
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ requiredPercent: numericTarget, subjects }, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, `tuttotools-attendance-${todayIso}.json`);
  };

  const handleImportJson = async (file: File) => {
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const rows =
        parsed && typeof parsed === 'object' && Array.isArray((parsed as { subjects?: unknown }).subjects)
          ? (parsed as { subjects: unknown[] }).subjects
          : null;
      if (!rows) {
        setNotice('JSON file must include a "subjects" array.');
        return;
      }
      const next: SubjectAttendanceRecord[] = [];
      rows.forEach((r, idx) => {
        if (!r || typeof r !== 'object') return;
        const item = r as Record<string, unknown>;
        const tot = Number(item.totalClasses);
        const att = Number(item.attendedClasses);
        if (typeof item.subject !== 'string' || !Number.isInteger(tot) || !Number.isInteger(att) || att > tot || att < 0) {
          return;
        }
        next.push({
          id: typeof item.id === 'string' && item.id ? item.id : `att-imp-${Date.now()}-${idx}`,
          subject: item.subject.trim(),
          semesterOrMonth: typeof item.semesterOrMonth === 'string' ? item.semesterOrMonth : 'Imported',
          totalClasses: tot,
          attendedClasses: att,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : todayIso,
        });
      });
      if (next.length === 0) {
        setNotice('No valid subject attendance records found.');
        return;
      }
      setSubjects(next);
      setNotice(`Imported ${next.length} subject attendance records.`);
    } catch {
      setNotice('Invalid JSON file.');
    }
  };

  const handleCopy = async () => {
    if (!result.valid) return;
    const text = [
      `Attendance Percentage Report`,
      `Attended: ${result.attendedClasses} / ${result.totalClasses} (${result.currentPercent.toFixed(2)}%)`,
      `Target Threshold: ${result.requiredPercent}%`,
      result.meetsTarget
        ? `Status: On Track — Max safe additional absences: ${result.maxAdditionalAbsences}`
        : result.classesNeededToReachTarget !== null
          ? `Status: Below Target — Need ${result.classesNeededToReachTarget} consecutive classes`
          : `Status: ${result.statusLabel}`,
    ].join('\n');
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
        `Classes Conducted: ${result.totalClasses} | Attended: ${result.attendedClasses} | Absent: ${result.absentClasses}`,
        `Current Attendance Percentage: ${result.currentPercent.toFixed(2)}%`,
        `Required Attendance Target: ${result.requiredPercent}%`,
        `Status: ${result.statusLabel}`,
        result.meetsTarget
          ? `Safe Absence Margin: ${result.maxAdditionalAbsences} class(es)`
          : result.classesNeededToReachTarget !== null
            ? `Consecutive Classes Needed to Reach ${result.requiredPercent}%: ${result.classesNeededToReachTarget}`
            : 'Target unreachable without extra credit',
        `Formula Verification: ${result.projectionFormula}`,
      ]
    : [];

  const pdfTables =
    subjects.length > 0
      ? [
          {
            title: 'Subject-Wise Saved Attendance Log',
            headers: ['Subject', 'Term / Period', 'Attended', 'Total', 'Current %'],
            rows: subjects.map((s) => [
              s.subject,
              s.semesterOrMonth,
              String(s.attendedClasses),
              String(s.totalClasses),
              s.totalClasses > 0 ? `${((s.attendedClasses / s.totalClasses) * 100).toFixed(2)}%` : '0.00%',
            ]),
          },
        ]
      : undefined;

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setTotalClassesInput('40');
        setAttendedClassesInput('26');
        setTargetPreset('75');
        setCustomTarget('75');
        setNotice(null);
      }}
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <p>
            While <strong>75%</strong> is common across Indian colleges and CBSE schools, attendance cutoffs (65%, 75%, 80%, 85%) vary by institution, lab vs theory rules, and medical condonation policies.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Quick Single-Course Attendance Calculator */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/70">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Attendance Target & Bunk / Recovery Calculator
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="att-total" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Classes Conducted
                </label>
                <input
                  id="att-total"
                  type="number"
                  min="0"
                  step="1"
                  value={totalClassesInput}
                  onChange={(e) => setTotalClassesInput(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 font-mono text-base font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="att-attended" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Classes Attended
                </label>
                <input
                  id="att-attended"
                  type="number"
                  min="0"
                  step="1"
                  value={attendedClassesInput}
                  onChange={(e) => setAttendedClassesInput(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 font-mono text-base font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="att-absent" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Classes Missed
                </label>
                <input
                  id="att-absent"
                  type="number"
                  min="0"
                  step="1"
                  value={absentValue}
                  onChange={(e) => handleAbsentChange(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 font-mono text-base font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Required Attendance Target
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {TARGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setTargetPreset(preset)}
                    className={`min-h-10 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      targetPreset === preset
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {preset === 'custom' ? 'Custom' : `${preset}%`}
                  </button>
                ))}
              </div>
              {targetPreset === 'custom' && (
                <div className="mt-2">
                  <label htmlFor="att-custom-target" className="block text-xs text-zinc-600 dark:text-slate-400">
                    Custom Target Percentage (1–100%)
                  </label>
                  <input
                    id="att-custom-target"
                    type="number"
                    min="1"
                    max="100"
                    step="0.5"
                    value={customTarget}
                    onChange={(e) => setCustomTarget(e.target.value)}
                    className="mt-1 min-h-10 w-36 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Result Card */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/70">
            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                {result.error}
              </div>
            ) : (
              <>
                <div
                  className={`rounded-xl border p-5 text-center ${
                    result.isZeroClasses
                      ? 'border-zinc-200 bg-[#FAFAF8] dark:border-slate-800 dark:bg-slate-950/50'
                      : result.meetsTarget
                        ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                        : 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30'
                  }`}
                >
                  <p className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-slate-300">
                    Current Attendance
                  </p>
                  <p
                    data-testid="attendance-percent-output"
                    className="mt-1 font-mono text-5xl font-extrabold text-zinc-900 tabular-nums dark:text-white"
                  >
                    {result.currentPercent.toFixed(2)}%
                  </p>

                  <p
                    data-testid="attendance-projection-output"
                    className={`mt-2 text-sm font-bold ${
                      result.meetsTarget
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'text-amber-900 dark:text-amber-300'
                    }`}
                  >
                    {result.isZeroClasses
                      ? 'No classes conducted yet — attend your first class to reach 100%.'
                      : result.meetsTarget
                        ? result.maxAdditionalAbsences === 0
                          ? `Right on ${result.requiredPercent}% threshold — you cannot miss the next class.`
                          : `You can miss up to ${result.maxAdditionalAbsences} upcoming class${result.maxAdditionalAbsences === 1 ? '' : 'es'} and stay ≥ ${result.requiredPercent}%.`
                        : result.classesNeededToReachTarget !== null
                          ? `Attend the next ${result.classesNeededToReachTarget} consecutive class${result.classesNeededToReachTarget === 1 ? '' : 'es'} to reach ${result.requiredPercent}%.`
                          : result.statusLabel}
                  </p>
                  <p className="mt-1.5 font-mono text-[11px] text-zinc-600 dark:text-slate-400">
                    {result.projectionFormula}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-3 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                    {copied ? 'Copied!' : 'Copy Summary'}
                  </button>
                  <CalculatorPdfExportButton
                    title="Student Attendance Percentage Report"
                    subtitle="ATTENDANCE STANDING & PROJECTION"
                    fileName="attendance-percentage-report.pdf"
                    formula={result.projectionFormula}
                    disclaimer="Institutions enforce different minimum attendance cutoffs and medical condonation policies."
                    lines={pdfLines}
                    tables={pdfTables}
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {/* Saved Subject-Wise & Monthly/Semester Tracker */}
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                Subject-Wise & Semester Attendance Tracker ({subjects.length})
              </h3>
              <p className="text-xs text-zinc-500 dark:text-slate-400 tabular-nums">
                Combined across saved subjects: <strong>{combinedSubjectMetrics.currentPercent.toFixed(2)}%</strong> ({combinedSubjectMetrics.attendedClasses}/{combinedSubjectMetrics.totalClasses} classes)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
                  const f = e.target.files?.[0];
                  if (f) void handleImportJson(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          {notice && (
            <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              {notice}
            </div>
          )}

          {/* Add Subject Row */}
          <div className="grid grid-cols-1 gap-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/60">
            <input
              type="text"
              placeholder="Subject name (e.g., DBMS)"
              aria-label="New subject name"
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs sm:col-span-4 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="text"
              placeholder="Term / Month"
              aria-label="Semester or month"
              value={newSubPeriod}
              onChange={(e) => setNewSubPeriod(e.target.value)}
              className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="number"
              min="0"
              placeholder="Attended"
              aria-label="New subject attended classes"
              value={newSubAttended}
              onChange={(e) => setNewSubAttended(e.target.value)}
              className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2 font-mono text-xs font-bold tabular-nums sm:col-span-1 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <input
              type="number"
              min="0"
              placeholder="Total"
              aria-label="New subject total classes"
              value={newSubTotal}
              onChange={(e) => setNewSubTotal(e.target.value)}
              className="min-h-10 rounded-lg border border-zinc-300 bg-white px-2 font-mono text-xs font-bold tabular-nums sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddSubject}
              className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Subject
            </button>
          </div>

          <div className="space-y-2">
            {subjects.map((sub) => {
              const metrics = calculateAttendanceMetrics({
                totalClasses: sub.totalClasses,
                attendedClasses: sub.attendedClasses,
                requiredPercent: Number.isFinite(numericTarget) && numericTarget > 0 ? numericTarget : 75,
              });
              return (
                <div
                  key={sub.id}
                  className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div>
                    <p className="text-sm font-bold text-zinc-900 dark:text-white">{sub.subject}</p>
                    <p className="text-xs text-zinc-500 dark:text-slate-400">
                      {sub.semesterOrMonth} ·{' '}
                      <span className="font-mono tabular-nums">
                        {sub.attendedClasses}/{sub.totalClasses} ({metrics.currentPercent.toFixed(1)}%)
                      </span>{' '}
                      ·{' '}
                      <span className={metrics.meetsTarget ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'font-semibold text-amber-700 dark:text-amber-400'}>
                        {metrics.meetsTarget
                          ? `Safe margin: ${metrics.maxAdditionalAbsences}`
                          : metrics.classesNeededToReachTarget !== null
                            ? `Need ${metrics.classesNeededToReachTarget} classes`
                            : metrics.statusLabel}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleMarkClass(sub.id, true)}
                      className="min-h-10 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                    >
                      +1 Present
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMarkClass(sub.id, false)}
                      className="min-h-10 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                    >
                      +1 Absent
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubjects((prev) => prev.filter((item) => item.id !== sub.id))}
                      aria-label={`Remove ${sub.subject}`}
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
