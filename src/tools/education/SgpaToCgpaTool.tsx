import { Check, Copy, Download, Plus, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  calculateSgpaToCgpa,
  type SemesterEntry,
  type SgpaMethod,
} from '../../services/education/academicCalculatorsService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

const INITIAL_SEMESTERS: SemesterEntry[] = [
  { id: 'sem-1', name: 'Semester 1', sgpa: '8.4', credits: '22' },
  { id: 'sem-2', name: 'Semester 2', sgpa: '8.8', credits: '24' },
  { id: 'sem-3', name: 'Semester 3', sgpa: '9.1', credits: '22' },
  { id: 'sem-4', name: 'Semester 4', sgpa: '8.9', credits: '24' },
];

export default function SgpaToCgpaTool({ tool }: { tool: ToolDefinition }) {
  const [semesters, setSemesters] = useState<SemesterEntry[]>(INITIAL_SEMESTERS);
  const [maxScale, setMaxScale] = useState('10');
  const [method, setMethod] = useState<SgpaMethod>('weighted');
  const [enablePctConversion, setEnablePctConversion] = useState(false);
  const [pctMultiplier, setPctMultiplier] = useState('9.5');
  const [pctOffset, setPctOffset] = useState('0');
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const numericScale = Number(maxScale);

  const result = useMemo(
    () =>
      calculateSgpaToCgpa({
        semesters,
        maxScale: numericScale,
        method,
        percentageMultiplier: enablePctConversion ? Number(pctMultiplier) : null,
        percentageOffset: enablePctConversion ? Number(pctOffset) || 0 : 0,
      }),
    [semesters, numericScale, method, enablePctConversion, pctMultiplier, pctOffset],
  );

  const handleAddSemester = () => {
    setSemesters((prev) => [
      ...prev,
      {
        id: `sem-${Date.now()}-${prev.length + 1}`,
        name: `Semester ${prev.length + 1}`,
        sgpa: '8.5',
        credits: '20',
      },
    ]);
  };

  const handleUpdateSemester = (id: string, patch: Partial<SemesterEntry>) => {
    setSemesters((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleRemoveSemester = (id: string) => {
    setSemesters((prev) => prev.filter((s) => s.id !== id));
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ maxScale, method, semesters }, null, 2)], {
      type: 'application/json',
    });
    downloadBlob(blob, 'tuttotools-sgpa-semesters.json');
  };

  const handleImportJson = async (file: File) => {
    setImportError(null);
    try {
      const parsed: unknown = JSON.parse(await file.text());
      const rowsRaw =
        parsed && typeof parsed === 'object' && Array.isArray((parsed as { semesters?: unknown }).semesters)
          ? (parsed as { semesters: unknown[] }).semesters
          : Array.isArray(parsed)
            ? parsed
            : null;
      if (!rowsRaw) {
        setImportError('JSON must contain a "semesters" array.');
        return;
      }
      const next: SemesterEntry[] = [];
      rowsRaw.forEach((item, idx) => {
        if (!item || typeof item !== 'object') return;
        const r = item as Record<string, unknown>;
        next.push({
          id: typeof r.id === 'string' && r.id ? r.id : `imp-sem-${Date.now()}-${idx}`,
          name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : `Semester ${idx + 1}`,
          sgpa: String(r.sgpa ?? ''),
          credits: String(r.credits ?? ''),
        });
      });
      if (next.length === 0) {
        setImportError('No valid semester entries found.');
        return;
      }
      setSemesters(next);
    } catch {
      setImportError('Malformed JSON file.');
    }
  };

  const handleCopy = async () => {
    if (!result.valid) return;
    const text = [
      `SGPA to CGPA Report (${method === 'weighted' ? 'Credit-Weighted' : 'Simple Average'})`,
      `Overall CGPA: ${result.overallCgpa.toFixed(2)} / ${numericScale}`,
      `Total Semesters: ${result.totalSemesters} | Total Credits: ${result.totalCredits}`,
      result.convertedPercentage !== null ? `Converted Percentage: ${result.convertedPercentage.toFixed(2)}%` : '',
      `Formula: ${result.formulaDescription}`,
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
        `Overall CGPA: ${result.overallCgpa.toFixed(2)} / ${numericScale}`,
        `Method: ${method === 'weighted' ? 'Credit-Weighted CGPA (Recommended)' : 'Simple Unweighted Average'}`,
        `Total Semesters: ${result.totalSemesters} | Total Credits: ${result.totalCredits}`,
        ...(result.highestSgpa
          ? [`Highest SGPA: ${result.highestSgpa.sgpa} (${result.highestSgpa.name})`]
          : []),
        ...(result.lowestSgpa
          ? [`Lowest SGPA: ${result.lowestSgpa.sgpa} (${result.lowestSgpa.name})`]
          : []),
        ...(result.convertedPercentage !== null
          ? [`Converted Percentage: ${result.convertedPercentage.toFixed(2)}%`]
          : []),
      ]
    : [];

  const pdfTables = result.valid
    ? [
        {
          title: 'Semester-Wise SGPA & Credit Breakdown',
          headers: ['Semester', 'SGPA', 'Credits', 'Weighted Points'],
          rows: result.semesterBreakdown.map((row) => [
            row.name,
            row.sgpa.toFixed(2),
            row.credits !== null ? String(row.credits) : '—',
            row.weightedPoints !== null ? row.weightedPoints.toFixed(2) : '—',
          ]),
        },
      ]
    : undefined;

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setSemesters(INITIAL_SEMESTERS);
        setMaxScale('10');
        setMethod('weighted');
        setEnablePctConversion(false);
        setImportError(null);
      }}
    >
      <div className="space-y-4">
        {/* Controls Header */}
        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between dark:border-slate-800 dark:bg-slate-900/70">
          <div role="tablist" aria-label="CGPA calculation method" className="inline-flex rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              role="tab"
              aria-selected={method === 'weighted'}
              onClick={() => setMethod('weighted')}
              className={`min-h-10 rounded-lg px-3 text-xs font-semibold transition-colors ${
                method === 'weighted'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
              }`}
            >
              Credit-Weighted (Recommended)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={method === 'simple'}
              onClick={() => setMethod('simple')}
              className={`min-h-10 rounded-lg px-3 text-xs font-semibold transition-colors ${
                method === 'simple'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
              }`}
            >
              Simple Average (Equal Weight)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="sgpa-max-scale" className="text-xs font-semibold text-zinc-700 dark:text-slate-300">
              Max Scale:
            </label>
            <input
              id="sgpa-max-scale"
              type="number"
              min="1"
              max="100"
              step="0.5"
              value={maxScale}
              onChange={(e) => setMaxScale(e.target.value)}
              className="min-h-10 w-20 rounded-lg border border-zinc-300 bg-[#FAFAF8] px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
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

        {importError && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
            {importError}
          </div>
        )}

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Semester Rows */}
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                Semesters ({semesters.length})
              </h2>
              <button
                type="button"
                onClick={handleAddSemester}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Semester
              </button>
            </div>

            <div className="space-y-2">
              {semesters.map((sem, idx) => (
                <div
                  key={sem.id}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 sm:grid-cols-12 sm:items-center dark:border-slate-800 dark:bg-slate-950/60"
                >
                  <div className="sm:col-span-5">
                    <label htmlFor={`sem-name-${sem.id}`} className="block text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      Semester Name
                    </label>
                    <input
                      id={`sem-name-${sem.id}`}
                      type="text"
                      value={sem.name}
                      onChange={(e) => handleUpdateSemester(sem.id, { name: e.target.value })}
                      className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor={`sem-sgpa-${sem.id}`} className="block text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      SGPA (#{idx + 1})
                    </label>
                    <input
                      id={`sem-sgpa-${sem.id}`}
                      type="number"
                      step="0.01"
                      min="0"
                      max={numericScale || 100}
                      value={sem.sgpa}
                      onChange={(e) => handleUpdateSemester(sem.id, { sgpa: e.target.value })}
                      className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor={`sem-cred-${sem.id}`} className="block text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      Credits {method === 'weighted' ? '*' : '(Optional)'}
                    </label>
                    <input
                      id={`sem-cred-${sem.id}`}
                      type="number"
                      step="0.5"
                      min="0"
                      value={sem.credits}
                      onChange={(e) => handleUpdateSemester(sem.id, { credits: e.target.value })}
                      className="mt-0.5 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="flex justify-end sm:col-span-1 sm:pt-4">
                    <button
                      type="button"
                      onClick={() => handleRemoveSemester(sem.id)}
                      disabled={semesters.length <= 1}
                      aria-label={`Remove ${sem.name}`}
                      className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Optional Institution-Specific % Conversion */}
            <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-800 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={enablePctConversion}
                  onChange={(e) => setEnablePctConversion(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                Apply optional institution-specific CGPA → Percentage conversion
              </label>
              {enablePctConversion && (
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="sgpa-pct-mult" className="block text-[11px] text-zinc-600 dark:text-slate-400">
                      Multiplier (e.g., 9.5 or 10)
                    </label>
                    <input
                      id="sgpa-pct-mult"
                      type="number"
                      step="0.01"
                      value={pctMultiplier}
                      onChange={(e) => setPctMultiplier(e.target.value)}
                      className="mt-1 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="sgpa-pct-offset" className="block text-[11px] text-zinc-600 dark:text-slate-400">
                      Offset (e.g., 0 or -7.5)
                    </label>
                    <input
                      id="sgpa-pct-offset"
                      type="number"
                      step="0.01"
                      value={pctOffset}
                      onChange={(e) => setPctOffset(e.target.value)}
                      className="mt-1 min-h-10 w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                {result.error}
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-center dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Cumulative GPA (CGPA)
                  </p>
                  <p
                    data-testid="sgpa-overall-cgpa"
                    className="mt-1 font-mono text-4xl font-extrabold text-zinc-900 tabular-nums dark:text-white"
                  >
                    {result.overallCgpa.toFixed(2)}
                    <span className="text-lg font-semibold text-zinc-500 dark:text-slate-400">
                      {' '}/ {numericScale}
                    </span>
                  </p>
                  <p className="mt-1.5 font-mono text-[11px] text-zinc-600 dark:text-slate-400">
                    {result.formulaDescription}
                  </p>
                  {result.convertedPercentage !== null && (
                    <p className="mt-2 text-sm font-bold text-emerald-700 tabular-nums dark:text-emerald-300">
                      Converted Percentage: {result.convertedPercentage.toFixed(2)}%
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400">Total Credits</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-white">
                      {result.totalCredits}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400">Semesters</p>
                    <p className="font-mono text-lg font-bold tabular-nums text-zinc-900 dark:text-white">
                      {result.totalSemesters}
                    </p>
                  </div>
                  {result.highestSgpa && (
                    <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-[11px] text-zinc-500 dark:text-slate-400">Highest SGPA</p>
                      <p className="font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {result.highestSgpa.sgpa.toFixed(2)} ({result.highestSgpa.name})
                      </p>
                    </div>
                  )}
                  {result.lowestSgpa && (
                    <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                      <p className="text-[11px] text-zinc-500 dark:text-slate-400">Lowest SGPA</p>
                      <p className="font-mono text-sm font-bold tabular-nums text-amber-700 dark:text-amber-400">
                        {result.lowestSgpa.sgpa.toFixed(2)} ({result.lowestSgpa.name})
                      </p>
                    </div>
                  )}
                </div>

                {/* Semester Performance Visual Chart */}
                <div>
                  <p className="text-xs font-semibold text-zinc-700 dark:text-slate-300">Semester SGPA Comparison</p>
                  <div className="mt-2 space-y-2">
                    {result.semesterBreakdown.map((row) => {
                      const widthPct = Math.max(4, Math.min(100, (row.sgpa / numericScale) * 100));
                      return (
                        <div key={row.id} className="space-y-1 text-xs">
                          <div className="flex justify-between font-medium text-zinc-800 dark:text-slate-200">
                            <span>{row.name}</span>
                            <span className="font-mono tabular-nums">
                              {row.sgpa.toFixed(2)}
                              {row.credits !== null ? ` (${row.credits} cr)` : ''}
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-blue-600"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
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
                    title="SGPA to CGPA Academic Report"
                    subtitle="SEMESTER CREDIT TRANSCRIPT SUMMARY"
                    fileName="sgpa-to-cgpa-report.pdf"
                    formula={result.formulaDescription}
                    disclaimer="Credit-weighted CGPA follows university transcript credit rules; confirm institution-specific percentage conversions."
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
