import { Check, Copy, Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  calculateCgpaToPercentage,
  type CgpaFormulaMode,
  type CgpaScalePreset,
  type ClassificationScheme,
} from '../../services/education/academicCalculatorsService';
import type { ToolDefinition } from '../../types/tool';

const SCALE_PRESETS: Array<{ id: CgpaScalePreset; label: string; numeric: number }> = [
  { id: '10', label: '10.0 Scale', numeric: 10 },
  { id: '4', label: '4.0 Scale', numeric: 4 },
  { id: '5', label: '5.0 Scale', numeric: 5 },
  { id: '7', label: '7.0 Scale', numeric: 7 },
  { id: 'custom', label: 'Custom Scale', numeric: 10 },
];

const FORMULA_OPTIONS: Array<{ id: CgpaFormulaMode; label: string; detail: string }> = [
  { id: 'cbse-9.5', label: 'CBSE Formula (CGPA × 9.5)', detail: 'Indicative 10-point CBSE/NCERT rule' },
  { id: 'linear', label: 'Direct Linear ((CGPA / Max) × 100)', detail: 'Proportional scale-to-100 conversion' },
  { id: 'minus-0.5', label: 'VTU / University ((CGPA − 0.5) × 10)', detail: '10-point offset formula' },
  { id: 'minus-0.75', label: 'MAKAUT / Engineering ((CGPA − 0.75) × 10)', detail: '10-point 0.75 offset rule' },
  { id: 'custom', label: 'Custom Formula (CGPA × Multiplier + Offset)', detail: 'Institution-specific coefficients' },
];

export default function CgpaToPercentageTool({ tool }: { tool: ToolDefinition }) {
  const [scalePreset, setScalePreset] = useState<CgpaScalePreset>('10');
  const [customScale, setCustomScale] = useState('10');
  const [cgpaInput, setCgpaInput] = useState('8.6');
  const [mode, setMode] = useState<CgpaFormulaMode>('cbse-9.5');
  const [customMultiplier, setCustomMultiplier] = useState('10');
  const [customOffset, setCustomOffset] = useState('0');
  const [classificationScheme, setClassificationScheme] = useState<ClassificationScheme>('ugc-india');
  const [copied, setCopied] = useState(false);

  const numericMaxScale = useMemo(() => {
    if (scalePreset === 'custom') return Number(customScale);
    return Number(scalePreset);
  }, [scalePreset, customScale]);

  const result = useMemo(
    () =>
      calculateCgpaToPercentage({
        cgpa: Number(cgpaInput),
        maxScale: numericMaxScale,
        mode,
        customMultiplier: Number(customMultiplier),
        customOffset: Number(customOffset),
        classificationScheme,
      }),
    [cgpaInput, numericMaxScale, mode, customMultiplier, customOffset, classificationScheme],
  );

  const handleScaleChange = (nextPreset: CgpaScalePreset) => {
    setScalePreset(nextPreset);
    if (nextPreset !== '10' && (mode === 'cbse-9.5' || mode === 'minus-0.5' || mode === 'minus-0.75')) {
      setMode('linear');
    }
  };

  const handleCopy = async () => {
    if (!result.valid) return;
    const text = [
      `CGPA to Percentage Conversion`,
      `CGPA: ${result.cgpa} / ${result.maxScale}`,
      `Formula Applied: ${result.formulaLabel}`,
      `Converted Percentage: ${result.percentage.toFixed(2)}%`,
      result.classification ? `Indicative Classification: ${result.classification}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted browser contexts
    }
  };

  const pdfLines = result.valid
    ? [
        `Input CGPA: ${result.cgpa} on ${result.maxScale} scale`,
        `Converted Percentage: ${result.percentage.toFixed(2)}%`,
        `Formula Applied: ${result.formulaLabel}`,
        `Multiplier: ${result.multiplier} | Offset: ${result.offset}`,
        ...(result.classification ? [`Indicative Classification: ${result.classification}`] : []),
      ]
    : [];

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setScalePreset('10');
        setCustomScale('10');
        setCgpaInput('8.6');
        setMode('cbse-9.5');
        setCustomMultiplier('10');
        setCustomOffset('0');
        setClassificationScheme('ugc-india');
      }}
    >
      <div className="space-y-4">
        {/* Formula Transparency Notice */}
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <p>
            <strong>Important:</strong> The <code>CGPA × 9.5</code> rule is CBSE-specific and is <strong>not universal</strong>.
            Universities in India and abroad use different rules such as <code>(CGPA − 0.5) × 10</code>,{' '}
            <code>(CGPA − 0.75) × 10</code>, direct linear scaling, or custom multipliers. Always verify your institution’s official transcript conversion rule.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Inputs */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/70">
            <div>
              <span className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Maximum CGPA Scale
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {SCALE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleScaleChange(preset.id)}
                    className={`min-h-10 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      scalePreset === preset.id
                        ? 'border-blue-600 bg-blue-600 text-white'
                        : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
              {scalePreset === 'custom' && (
                <div className="mt-2.5">
                  <label htmlFor="cgpa-custom-scale" className="block text-xs font-medium text-zinc-600 dark:text-slate-400">
                    Custom Max Scale
                  </label>
                  <input
                    id="cgpa-custom-scale"
                    type="number"
                    step="0.1"
                    min="1"
                    max="100"
                    value={customScale}
                    onChange={(e) => setCustomScale(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="cgpa-value-input" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Your CGPA (0 – {Number.isFinite(numericMaxScale) ? numericMaxScale : '?'})
              </label>
              <input
                id="cgpa-value-input"
                type="number"
                step="0.01"
                min="0"
                max={Number.isFinite(numericMaxScale) ? numericMaxScale : 100}
                value={cgpaInput}
                onChange={(e) => setCgpaInput(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 font-mono text-xl font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="cgpa-formula-select" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Conversion Formula
              </label>
              <select
                id="cgpa-formula-select"
                value={mode}
                onChange={(e) => setMode(e.target.value as CgpaFormulaMode)}
                className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {FORMULA_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {mode === 'custom' && (
              <div className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                <div>
                  <label htmlFor="cgpa-custom-mult" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Multiplier
                  </label>
                  <input
                    id="cgpa-custom-mult"
                    type="number"
                    step="0.01"
                    value={customMultiplier}
                    onChange={(e) => setCustomMultiplier(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="cgpa-custom-offset" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Offset (+/-)
                  </label>
                  <input
                    id="cgpa-custom-offset"
                    type="number"
                    step="0.01"
                    value={customOffset}
                    onChange={(e) => setCustomOffset(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="cgpa-class-scheme" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Indicative Division / Classification Display
              </label>
              <select
                id="cgpa-class-scheme"
                value={classificationScheme}
                onChange={(e) => setClassificationScheme(e.target.value as ClassificationScheme)}
                className="mt-1 min-h-11 w-full rounded-lg border border-zinc-300 bg-[#FAFAF8] px-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="ugc-india">UGC / Common Indian Division Bands</option>
                <option value="cbse-grade">CBSE Indicative Band Reference</option>
                <option value="none">Do not display classification</option>
              </select>
            </div>
          </div>

          {/* Results */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/70">
            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                {result.error}
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-5 text-center dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="text-xs font-semibold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                    Equivalent Percentage
                  </p>
                  <p
                    data-testid="cgpa-percentage-output"
                    className="mt-1 font-mono text-5xl font-extrabold tracking-tight text-zinc-900 tabular-nums dark:text-white"
                  >
                    {result.percentage.toFixed(2)}%
                  </p>
                  <p className="mt-2 font-mono text-xs text-zinc-600 dark:text-slate-300">
                    Formula: {result.formulaLabel}
                  </p>
                  {result.classification && (
                    <p className="mt-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
                      {result.classification}
                    </p>
                  )}
                </div>

                {result.warning && (
                  <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    {result.warning}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400">CGPA</p>
                    <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-zinc-900 dark:text-white">
                      {result.cgpa}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400">Scale</p>
                    <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-zinc-900 dark:text-white">
                      {result.maxScale}
                    </p>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400">Multiplier</p>
                    <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-zinc-900 dark:text-white">
                      × {result.multiplier}
                    </p>
                  </div>
                </div>

                {/* Actions */}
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
                    title="CGPA to Percentage Conversion Report"
                    subtitle="ACADEMIC CALCULATION REPORT"
                    fileName="cgpa-to-percentage-report.pdf"
                    formula={result.formulaLabel}
                    disclaimer="Institutional conversion formulas vary across universities and boards. Verify against your official transcript policy."
                    lines={pdfLines}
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
