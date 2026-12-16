import { useMemo, useState } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { calculateBmi } from '../../services/calculators/everydayCalculators';
import type { ToolDefinition } from '../../types/tool';

type BmiUnitSystem = 'metric' | 'imperial';

export default function BmiCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [unitSystem, setUnitSystem] = useState<BmiUnitSystem>('metric');
  const [asianCutoffs, setAsianCutoffs] = useState(false);

  // Metric inputs
  const [weightKg, setWeightKg] = useState('70');
  const [heightCm, setHeightCm] = useState('175');

  // Imperial inputs
  const [weightLbs, setWeightLbs] = useState('154');
  const [heightFeet, setHeightFeet] = useState('5');
  const [heightInches, setHeightInches] = useState('9');

  const computedWeightKg = useMemo(
    () => (unitSystem === 'metric' ? Number(weightKg) : Number(weightLbs) * 0.45359237),
    [unitSystem, weightKg, weightLbs],
  );

  const computedHeightM = useMemo(() => {
    if (unitSystem === 'metric') return Number(heightCm) / 100;
    const totalInches = (Number(heightFeet) || 0) * 12 + (Number(heightInches) || 0);
    return totalInches * 0.0254;
  }, [unitSystem, heightCm, heightFeet, heightInches]);

  const result = useMemo(
    () =>
      calculateBmi({
        weightKg: computedWeightKg,
        heightMeters: computedHeightM,
        asianCutoffs,
      }),
    [computedWeightKg, computedHeightM, asianCutoffs],
  );

  const markerPercent = useMemo(() => {
    if (!result.valid) return 50;
    return Math.max(2, Math.min(98, ((result.bmi - 14) / (42 - 14)) * 100));
  }, [result]);

  const badgeToneClass =
    result.tone === 'emerald'
      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-100'
      : result.tone === 'sky'
        ? 'border-sky-200 bg-sky-50/70 text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/30 dark:text-sky-100'
        : result.tone === 'amber'
          ? 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100'
          : 'border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-100';

  const formatWeightDisplay = (kg: number) =>
    unitSystem === 'metric'
      ? `${kg.toFixed(1)} kg`
      : `${(kg / 0.45359237).toFixed(1)} lbs`;

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setUnitSystem('metric');
        setAsianCutoffs(false);
        setWeightKg('70');
        setHeightCm('175');
        setWeightLbs('154');
        setHeightFeet('5');
        setHeightInches('9');
      }}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="BMI measurement units"
            className="inline-flex rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={unitSystem === 'metric'}
              onClick={() => setUnitSystem('metric')}
              className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${
                unitSystem === 'metric'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
              }`}
            >
              Metric (kg / cm)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={unitSystem === 'imperial'}
              onClick={() => setUnitSystem('imperial')}
              className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${
                unitSystem === 'imperial'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400'
              }`}
            >
              Imperial (lbs / ft-in)
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={asianCutoffs}
              onChange={(e) => setAsianCutoffs(e.target.checked)}
              className="rounded accent-blue-600"
            />
            Use WHO Asian-Pacific thresholds (Overweight ≥ 23)
          </label>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Inputs */}
          <div className="space-y-3.5 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
            {unitSystem === 'metric' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="bmi-kg" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Weight (kg)
                  </label>
                  <input
                    id="bmi-kg"
                    type="number"
                    min="10"
                    max="400"
                    step="0.5"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="bmi-cm" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Height (cm)
                  </label>
                  <input
                    id="bmi-cm"
                    type="number"
                    min="50"
                    max="280"
                    step="0.5"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label htmlFor="bmi-lbs" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Weight (lbs)
                  </label>
                  <input
                    id="bmi-lbs"
                    type="number"
                    min="20"
                    max="900"
                    step="1"
                    value={weightLbs}
                    onChange={(e) => setWeightLbs(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="bmi-ft" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Height (ft)
                  </label>
                  <input
                    id="bmi-ft"
                    type="number"
                    min="1"
                    max="8"
                    value={heightFeet}
                    onChange={(e) => setHeightFeet(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="bmi-in" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Height (in)
                  </label>
                  <input
                    id="bmi-in"
                    type="number"
                    min="0"
                    max="11"
                    step="0.5"
                    value={heightInches}
                    onChange={(e) => setHeightInches(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
            )}

            <p className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 text-[11px] leading-relaxed text-zinc-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
              BMI is a screening metric only and does not distinguish muscle mass from body fat or reflect individual health status.
            </p>
          </div>

          {/* Outputs & Gauge */}
          <div className="space-y-4 lg:col-span-7">
            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {result.error}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className={`rounded-xl border p-4 ${badgeToneClass}`}>
                    <p className="text-xs font-semibold opacity-80">Your BMI Score</p>
                    <p data-testid="bmi-score" className="mt-1 font-mono text-3xl font-extrabold tabular-nums">
                      {result.bmi.toFixed(1)}
                    </p>
                    <p data-testid="bmi-category" className="mt-0.5 text-xs font-bold">
                      {result.category}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                      Healthy Weight Range (for Height)
                    </p>
                    <p className="mt-1 font-mono text-lg font-bold text-zinc-950 tabular-nums dark:text-white">
                      {formatWeightDisplay(result.healthyMinKg)} – {formatWeightDisplay(result.healthyMaxKg)}
                    </p>
                    <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-slate-400">
                      {Math.abs(result.deltaToNormalKg) < 0.1
                        ? 'Within healthy BMI range'
                        : result.deltaToNormalKg > 0
                          ? `+${formatWeightDisplay(result.deltaToNormalKg)} to reach normal range`
                          : `−${formatWeightDisplay(Math.abs(result.deltaToNormalKg))} to reach normal range`}
                    </p>
                  </div>
                </div>

                {/* Visual Spectrum Bar */}
                <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-600 dark:text-slate-400">
                    <span>BMI Spectrum (14 – 42)</span>
                    <span className="font-mono">
                      BMI Prime: {result.bmiPrime.toFixed(2)} · Ponderal: {result.ponderalIndex.toFixed(1)}
                    </span>
                  </div>
                  <div className="relative h-4 w-full overflow-hidden rounded-full bg-gradient-to-r from-sky-400 via-emerald-500 via-40% to-rose-500">
                    <div
                      className="absolute top-0 bottom-0 w-1 -translate-x-1/2 bg-zinc-950 ring-2 ring-white dark:bg-white dark:ring-slate-950"
                      style={{ left: `${markerPercent}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex justify-between font-mono text-[10px] text-zinc-500 dark:text-slate-400">
                    <span>14</span>
                    <span>18.5</span>
                    <span>{asianCutoffs ? '23.0' : '25.0'}</span>
                    <span>30.0</span>
                    <span>42</span>
                  </div>
                </div>

                <div className="flex items-center justify-end rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <CalculatorPdfExportButton
                    title="BMI Health Screening Report"
                    fileName="bmi-report.pdf"
                    lines={[
                      `Weight: ${computedWeightKg.toFixed(1)} kg | Height: ${(computedHeightM * 100).toFixed(1)} cm`,
                      `BMI Score: ${result.bmi.toFixed(1)} (${result.category})`,
                      `Thresholds: ${asianCutoffs ? 'WHO Asian-Pacific' : 'WHO Standard'}`,
                      `Healthy Weight Range: ${formatWeightDisplay(result.healthyMinKg)} - ${formatWeightDisplay(result.healthyMaxKg)}`,
                      `BMI Prime: ${result.bmiPrime.toFixed(2)} | Ponderal Index: ${result.ponderalIndex.toFixed(1)}`,
                    ]}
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
