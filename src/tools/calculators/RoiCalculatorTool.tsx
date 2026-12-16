import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatMoneyFromMinor, toMinorUnits, type CurrencyCode } from '../../services/business/moneyMath';
import { calculateRoi } from '../../services/calculators/everydayCalculators';
import type { ToolDefinition } from '../../types/tool';

const ROI_PRESETS = [
  { label: 'Marketing Campaign', init: '5000', costs: '1200', ret: '11500', yrs: '1' },
  { label: 'Equipment Upgrade', init: '25000', costs: '3000', ret: '46000', yrs: '3' },
  { label: 'Rental Property', init: '120000', costs: '15000', ret: '215000', yrs: '5' },
];

export default function RoiCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [initialInvestment, setInitialInvestment] = useState('10000');
  const [additionalCosts, setAdditionalCosts] = useState('1500');
  const [returnedValue, setReturnedValue] = useState('18500');
  const [years, setYears] = useState('3');
  const [inflationPercent, setInflationPercent] = useState('3');

  const [compareMode, setCompareMode] = useState(false);
  const [bInitial, setBInitial] = useState('10000');
  const [bCosts, setBCosts] = useState('500');
  const [bReturned, setBReturned] = useState('16000');
  const [bYears, setBYears] = useState('2');

  const result = useMemo(
    () =>
      calculateRoi({
        initialInvestment: Number(initialInvestment) || 0,
        additionalCosts: Number(additionalCosts) || 0,
        returnedValue: Number(returnedValue) || 0,
        years: Number(years) || 1,
        inflationPercent: Number(inflationPercent) || 0,
      }),
    [initialInvestment, additionalCosts, returnedValue, years, inflationPercent],
  );

  const resultB = useMemo(
    () =>
      calculateRoi({
        initialInvestment: Number(bInitial) || 0,
        additionalCosts: Number(bCosts) || 0,
        returnedValue: Number(bReturned) || 0,
        years: Number(bYears) || 1,
        inflationPercent: Number(inflationPercent) || 0,
      }),
    [bInitial, bCosts, bReturned, bYears, inflationPercent],
  );

  const fmt = (amt: number) => formatMoneyFromMinor(toMinorUnits(amt), currency);

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setCurrency('USD');
        setInitialInvestment('10000');
        setAdditionalCosts('1500');
        setReturnedValue('18500');
        setYears('3');
        setInflationPercent('3');
        setCompareMode(false);
      }}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">Presets:</span>
            {ROI_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setInitialInvestment(p.init);
                  setAdditionalCosts(p.costs);
                  setReturnedValue(p.ret);
                  setYears(p.yrs);
                }}
                className="min-h-[30px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={compareMode}
            onClick={() => setCompareMode((prev) => !prev)}
            className={`min-h-[32px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
              compareMode
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {compareMode ? 'Comparing A vs B' : 'Compare Scenario B'}
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left Inputs */}
          <div className="space-y-4 lg:col-span-5">
            <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
              <div>
                <label htmlFor="roi-init" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Initial Investment
                </label>
                <input
                  id="roi-init"
                  type="number"
                  min="0"
                  step="any"
                  value={initialInvestment}
                  onChange={(e) => setInitialInvestment(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="roi-costs" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Additional Costs / Fees
                </label>
                <input
                  id="roi-costs"
                  type="number"
                  min="0"
                  step="any"
                  value={additionalCosts}
                  onChange={(e) => setAdditionalCosts(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="roi-ret" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Amount Returned / Final Value
                </label>
                <input
                  id="roi-ret"
                  type="number"
                  min="0"
                  step="any"
                  value={returnedValue}
                  onChange={(e) => setReturnedValue(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="roi-yrs" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Holding Duration (Years)
                </label>
                <input
                  id="roi-yrs"
                  type="number"
                  min="0.1"
                  max="100"
                  step="0.25"
                  value={years}
                  onChange={(e) => setYears(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="roi-inf" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Annual Inflation (%)
                </label>
                <input
                  id="roi-inf"
                  type="number"
                  min="0"
                  max="50"
                  step="0.25"
                  value={inflationPercent}
                  onChange={(e) => setInflationPercent(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <CurrencySelect id="roi-currency" value={currency} onChange={setCurrency} />
              </div>
            </div>

            {compareMode && (
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-900/60 dark:bg-blue-950/20">
                <p className="col-span-2 text-xs font-bold text-blue-700 dark:text-blue-300">
                  Scenario B Comparison
                </p>
                <div>
                  <label htmlFor="roi-b-init" className="block text-[11px] font-semibold text-zinc-700 dark:text-slate-300">
                    Initial Invest B
                  </label>
                  <input
                    id="roi-b-init"
                    type="number"
                    value={bInitial}
                    onChange={(e) => setBInitial(e.target.value)}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="roi-b-cost" className="block text-[11px] font-semibold text-zinc-700 dark:text-slate-300">
                    Costs B
                  </label>
                  <input
                    id="roi-b-cost"
                    type="number"
                    value={bCosts}
                    onChange={(e) => setBCosts(e.target.value)}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="roi-b-ret" className="block text-[11px] font-semibold text-zinc-700 dark:text-slate-300">
                    Returned Value B
                  </label>
                  <input
                    id="roi-b-ret"
                    type="number"
                    value={bReturned}
                    onChange={(e) => setBReturned(e.target.value)}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="roi-b-yrs" className="block text-[11px] font-semibold text-zinc-700 dark:text-slate-300">
                    Duration (Years) B
                  </label>
                  <input
                    id="roi-b-yrs"
                    type="number"
                    min="0.1"
                    step="0.25"
                    value={bYears}
                    onChange={(e) => setBYears(e.target.value)}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-zinc-300 bg-white px-2.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right KPIs */}
          <div className="space-y-4 lg:col-span-7">
            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {result.error}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">Total ROI</p>
                    <p data-testid="roi-percent" className="mt-1 font-mono text-2xl font-extrabold text-blue-950 tabular-nums dark:text-white">
                      {result.roiPercent.toFixed(2)}%
                    </p>
                    <p className="mt-0.5 text-[11px] text-blue-800/80 dark:text-blue-200/80">
                      Capital Multiple: {result.multiple.toFixed(2)}×
                    </p>
                  </div>

                  <div
                    className={`rounded-xl border p-4 ${
                      result.netProfit >= 0
                        ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                        : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
                    }`}
                  >
                    <p className="text-xs font-semibold opacity-80">Net Profit / Loss</p>
                    <p data-testid="roi-net-profit" className="mt-1 font-mono text-2xl font-extrabold tabular-nums">
                      {fmt(result.netProfit)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                      Annualized ROI (CAGR)
                    </p>
                    <p data-testid="roi-annualized" className="mt-1 font-mono text-xl font-bold text-zinc-950 tabular-nums dark:text-white">
                      {result.annualizedRoiPercent.toFixed(2)}% / yr
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                      Real (inflation-adj): {result.realAnnualizedRoiPercent.toFixed(2)}% / yr
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                      Total Capital Invested
                    </p>
                    <p className="mt-1 font-mono text-xl font-bold text-zinc-950 tabular-nums dark:text-white">
                      {fmt(result.totalInvested)}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                      Simple Payback:{' '}
                      {result.paybackYears !== null ? `${result.paybackYears.toFixed(2)} yrs` : 'N/A (no net gain)'}
                    </p>
                  </div>
                </div>

                {compareMode && resultB.valid && (
                  <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                      Scenario A vs Scenario B Comparison
                    </h3>
                    <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                      <div className="font-sans font-semibold text-zinc-500">Metric</div>
                      <div className="font-sans font-bold text-zinc-900 dark:text-white">Scenario A</div>
                      <div className="font-sans font-bold text-blue-700 dark:text-blue-300">Scenario B</div>
                      <div className="font-sans text-zinc-600 dark:text-slate-300">Net Gain</div>
                      <div>{fmt(result.netProfit)}</div>
                      <div>{fmt(resultB.netProfit)}</div>
                      <div className="font-sans text-zinc-600 dark:text-slate-300">Simple ROI</div>
                      <div>{result.roiPercent.toFixed(2)}%</div>
                      <div>{resultB.roiPercent.toFixed(2)}%</div>
                      <div className="font-sans text-zinc-600 dark:text-slate-300">Annualized (CAGR)</div>
                      <div>{result.annualizedRoiPercent.toFixed(2)}%</div>
                      <div>{resultB.annualizedRoiPercent.toFixed(2)}%</div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <CalculatorPdfExportButton
                    title="ROI Analysis Report"
                    fileName="roi-analysis.pdf"
                    lines={[
                      `Total Capital Invested: ${fmt(result.totalInvested)}`,
                      `Final Returned Value: ${fmt(result.finalValue)}`,
                      `Duration: ${years} years (Inflation: ${inflationPercent}%)`,
                      `Net Profit / Loss: ${fmt(result.netProfit)}`,
                      `Total ROI: ${result.roiPercent.toFixed(2)}% (${result.multiple.toFixed(2)}x)`,
                      `Annualized ROI (CAGR): ${result.annualizedRoiPercent.toFixed(2)}%`,
                      `Real Inflation-Adjusted Annualized ROI: ${result.realAnnualizedRoiPercent.toFixed(2)}%`,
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
