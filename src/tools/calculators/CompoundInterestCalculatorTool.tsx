import { Download } from 'lucide-react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatMoneyFromMinor,
  fromMinorUnits,
  type CurrencyCode,
} from '../../services/business/moneyMath';
import {
  calcCompoundInterest,
  calcInflationAdjustedMinor,
  COMPOUND_FREQUENCY_MAP,
  type CompoundFrequency,
} from '../../services/calculators/financialCalculators';
import { serializeCsv } from '../../services/data/csvCoreService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

const INVEST_PRESETS = [
  { label: 'SIP Starter', principal: '2500', contrib: '200', rate: '10', years: '10', frequency: 'monthly' as const },
  { label: 'Long-Term Wealth', principal: '10000', contrib: '500', rate: '9', years: '20', frequency: 'monthly' as const },
  { label: 'Lump-Sum FD', principal: '25000', contrib: '0', rate: '7.2', years: '5', frequency: 'quarterly' as const },
];

export default function CompoundInterestCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [principal, setPrincipal] = useState('10000');
  const [rate, setRate] = useState('8');
  const [years, setYears] = useState('10');
  const [frequency, setFrequency] = useState<CompoundFrequency>('monthly');
  const [monthlyContribution, setMonthlyContribution] = useState('250');
  const [inflationRate, setInflationRate] = useState('3');

  const result = useMemo(
    () =>
      calcCompoundInterest({
        principal: Number(principal) || 0,
        annualRatePercent: Number(rate) || 0,
        years: Number(years) || 0,
        frequency,
        monthlyContribution: Number(monthlyContribution) || 0,
      }),
    [principal, rate, years, frequency, monthlyContribution],
  );

  const realFinalMinor = useMemo(
    () =>
      calcInflationAdjustedMinor(
        result.finalBalanceMinor,
        Number(inflationRate) || 0,
        Number(years) || 0,
      ),
    [result.finalBalanceMinor, inflationRate, years],
  );

  const scenarios = useMemo(() => {
    const baseRate = Number(rate) || 0;
    const list = [
      { label: 'Conservative', delta: -2, rate: Math.max(0, baseRate - 2) },
      { label: 'Expected', delta: 0, rate: baseRate },
      { label: 'Optimistic', delta: 2, rate: Math.min(100, baseRate + 2) },
    ];
    return list.map((s) => ({
      ...s,
      calc: calcCompoundInterest({
        principal: Number(principal) || 0,
        annualRatePercent: s.rate,
        years: Number(years) || 0,
        frequency,
        monthlyContribution: Number(monthlyContribution) || 0,
      }),
    }));
  }, [principal, rate, years, frequency, monthlyContribution]);

  const maxBalance = Math.max(1, result.finalBalanceMinor);

  const exportCsv = () => {
    if (!result.valid) return;
    const inf = Number(inflationRate) || 0;
    const csv = serializeCsv(
      ['Year', 'Contributed', 'Compound Interest', 'Nominal Balance', `Real Value (${inf}% Inflation)`],
      result.yearlyBreakdown.map((pt) => [
        String(pt.year),
        fromMinorUnits(pt.contributedMinor).toFixed(2),
        fromMinorUnits(pt.interestMinor).toFixed(2),
        fromMinorUnits(pt.balanceMinor).toFixed(2),
        fromMinorUnits(calcInflationAdjustedMinor(pt.balanceMinor, inf, pt.year)).toFixed(2),
      ]),
    );
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'compound-interest-projection.csv');
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setCurrency('USD');
        setPrincipal('10000');
        setRate('8');
        setYears('10');
        setFrequency('monthly');
        setMonthlyContribution('250');
        setInflationRate('3');
      }}
    >
      <div className="space-y-4">
        {/* Unified Preset & Export Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500">Presets:</span>
            {INVEST_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setPrincipal(p.principal);
                  setMonthlyContribution(p.contrib);
                  setRate(p.rate);
                  setYears(p.years);
                  setFrequency(p.frequency);
                }}
                className="min-h-[30px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {p.label}
              </button>
            ))}
          </div>
          {result.valid && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          )}
        </div>

        {/* 2-Column Cockpit */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left: Inputs & Scenarios */}
          <div className="min-w-0 space-y-4 lg:col-span-5">
            <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
              <div>
                <label htmlFor="ci-principal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Initial Principal
                </label>
                <input
                  id="ci-principal"
                  type="number"
                  min="0"
                  step="100"
                  value={principal}
                  onChange={(e) => setPrincipal(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="ci-contrib" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Monthly Contribution
                </label>
                <input
                  id="ci-contrib"
                  type="number"
                  min="0"
                  step="10"
                  value={monthlyContribution}
                  onChange={(e) => setMonthlyContribution(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="ci-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Annual Interest Rate (%)
                </label>
                <input
                  id="ci-rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="ci-years" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Duration (Years)
                </label>
                <input
                  id="ci-years"
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  value={years}
                  onChange={(e) => setYears(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="ci-freq" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Compounding Frequency
                </label>
                <select
                  id="ci-freq"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as CompoundFrequency)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {(Object.keys(COMPOUND_FREQUENCY_MAP) as CompoundFrequency[]).map((k) => (
                    <option key={k} value={k}>
                      {COMPOUND_FREQUENCY_MAP[k].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ci-inflation" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Annual Inflation (%)
                </label>
                <input
                  id="ci-inflation"
                  type="number"
                  min="0"
                  max="50"
                  step="0.25"
                  value={inflationRate}
                  onChange={(e) => setInflationRate(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <CurrencySelect id="ci-currency" value={currency} onChange={setCurrency} />
              </div>
            </div>

            {result.valid && (
              <div className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-white p-3.5 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3 dark:border-slate-800 dark:bg-slate-900/70">
                {scenarios.map((sc) => (
                  <div
                    key={sc.label}
                    className={`rounded-lg border p-2.5 ${
                      sc.delta === 0
                        ? 'border-indigo-300 bg-indigo-50/50 dark:border-indigo-800 dark:bg-indigo-950/30'
                        : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/40'
                    }`}
                  >
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {sc.label} ({sc.rate.toFixed(1)}%/yr)
                    </p>
                    <p className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyFromMinor(sc.calc.finalBalanceMinor, currency)}
                    </p>
                    <p className="text-[10px] text-slate-500 tabular-nums">
                      Interest: {formatMoneyFromMinor(sc.calc.totalInterestMinor, currency)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Live KPIs, Chart & Breakdown */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {result.error}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Final Balance</p>
                    <p data-testid="ci-final-balance" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                      {formatMoneyFromMinor(result.finalBalanceMinor, currency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Compound Interest Earned</p>
                    <p data-testid="ci-total-interest" className="mt-1 font-mono text-xl font-extrabold tabular-nums text-emerald-900 dark:text-emerald-100">
                      {formatMoneyFromMinor(result.totalInterestMinor, currency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-slate-500">Total Contributed</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyFromMinor(result.totalContributedMinor, currency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                      Inflation-Adjusted ({Number(inflationRate) || 0}%/yr)
                    </p>
                    <p data-testid="ci-real-balance" className="mt-1 font-mono text-xl font-extrabold tabular-nums text-amber-950 dark:text-amber-100">
                      {formatMoneyFromMinor(realFinalMinor, currency)}
                    </p>
                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300">Today&apos;s purchasing power</p>
                  </div>
                </div>

                {result.yearlyBreakdown.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      Year-by-Year Growth Chart
                    </p>
                    <svg
                      viewBox="0 0 600 165"
                      className="h-36 w-full"
                      role="img"
                      aria-label="Compound interest growth chart over time"
                    >
                      {result.yearlyBreakdown.map((pt, idx) => {
                        const count = result.yearlyBreakdown.length;
                        const slotW = 580 / count;
                        const barW = Math.max(4, slotW * 0.68);
                        const x = 10 + idx * slotW + (slotW - barW) / 2;
                        const totalH = (pt.balanceMinor / maxBalance) * 130;
                        const contribH = (pt.contributedMinor / maxBalance) * 130;
                        const intH = Math.max(0, totalH - contribH);
                        return (
                          <g key={pt.year}>
                            <rect
                              x={x}
                              y={145 - contribH}
                              width={barW}
                              height={contribH}
                              rx="2"
                              fill="#4f46e5"
                            />
                            <rect
                              x={x}
                              y={145 - contribH - intH}
                              width={barW}
                              height={intH}
                              rx="2"
                              fill="#10b981"
                            />
                            {(count <= 15 || idx === 0 || idx === count - 1 || idx % Math.ceil(count / 10) === 0) && (
                              <text
                                x={x + barW / 2}
                                y="160"
                                textAnchor="middle"
                                fontSize="9"
                                fill="#64748b"
                              >
                                Y{pt.year}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                    <div className="mt-1.5 flex gap-4 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" />
                        Contributions
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                        Compound Interest
                      </span>
                    </div>
                  </div>
                )}

                <div className="max-h-60 overflow-auto rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
                    <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                      <tr className="border-b border-slate-200 dark:border-slate-800">
                        <th className="py-2 pr-2">Year</th>
                        <th className="py-2 px-2 text-right">Contributed</th>
                        <th className="py-2 px-2 text-right">Interest</th>
                        <th className="py-2 px-2 text-right">Nominal Balance</th>
                        <th className="py-2 pl-2 text-right">Real Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {result.yearlyBreakdown.map((pt) => {
                        const realVal = calcInflationAdjustedMinor(
                          pt.balanceMinor,
                          Number(inflationRate) || 0,
                          pt.year,
                        );
                        return (
                          <tr key={pt.year}>
                            <td className="py-1.5 pr-2 text-slate-500">Year {pt.year}</td>
                            <td className="py-1.5 px-2 text-right">{formatMoneyFromMinor(pt.contributedMinor, currency)}</td>
                            <td className="py-1.5 px-2 text-right text-emerald-700 dark:text-emerald-300">
                              {formatMoneyFromMinor(pt.interestMinor, currency)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-semibold">
                              {formatMoneyFromMinor(pt.balanceMinor, currency)}
                            </td>
                            <td className="py-1.5 pl-2 text-right text-amber-700 dark:text-amber-300">
                              {formatMoneyFromMinor(realVal, currency)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Save or print this compound projection
                  </span>
                  <CalculatorPdfExportButton
                    title="Compound Interest Projection Report"
                    fileName="compound-interest-projection.pdf"
                    disabled={!result.valid}
                    lines={[
                      'Principal: ' + principal + ' ' + currency,
                      'Monthly contribution: ' + monthlyContribution + ' ' + currency,
                      'Annual interest rate: ' + rate + '%',
                      'Compounding frequency: ' + frequency,
                      'Duration: ' + years + ' years',
                      'Inflation assumption: ' + inflationRate + '%',
                      'Total contributed: ' + fromMinorUnits(result.totalContributedMinor).toFixed(2) + ' ' + currency,
                      'Compound interest earned: ' + fromMinorUnits(result.totalInterestMinor).toFixed(2) + ' ' + currency,
                      'Final projected balance: ' + fromMinorUnits(result.finalBalanceMinor).toFixed(2) + ' ' + currency,
                      'Inflation-adjusted final value: ' + fromMinorUnits(realFinalMinor).toFixed(2) + ' ' + currency,
                      '## Year-by-year projection',
                      ...result.yearlyBreakdown.map(
                        (row) =>
                          'Year ' +
                          row.year +
                          ' | contributed ' +
                          fromMinorUnits(row.contributedMinor).toFixed(2) +
                          ' | interest ' +
                          fromMinorUnits(row.interestMinor).toFixed(2) +
                          ' | balance ' +
                          fromMinorUnits(row.balanceMinor).toFixed(2),
                      ),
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
