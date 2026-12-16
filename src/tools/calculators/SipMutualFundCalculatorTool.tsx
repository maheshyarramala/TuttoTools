import { Download, TrendingUp } from 'lucide-react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { useMemo, useState } from 'react';
import {
  BusinessDisclaimerBanner,
  CurrencySelect,
} from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatMoneyFromMinor,
  fromMinorUnits,
  type CurrencyCode,
} from '../../services/business/moneyMath';
import {
  calcLumpsumMutualFund,
  calcSipMutualFund,
  calcSwpPlan,
} from '../../services/calculators/investmentCalculators';
import { serializeCsv } from '../../services/data/csvCoreService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

type MutualFundMode = 'sip' | 'lumpsum' | 'swp';

export default function SipMutualFundCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<MutualFundMode>('sip');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');

  // SIP / Lumpsum inputs
  const [monthlySip, setMonthlySip] = useState('15000');
  const [stepUpPercent, setStepUpPercent] = useState('10');
  const [lumpsumAmount, setLumpsumAmount] = useState('500000');
  const [expectedReturn, setExpectedReturn] = useState('12');
  const [years, setYears] = useState('15');
  const [expenseRatio, setExpenseRatio] = useState('0.5');
  const [inflationRate, setInflationRate] = useState('6');

  // SWP inputs
  const [swpCorpus, setSwpCorpus] = useState('5000000');
  const [swpMonthlyWithdrawal, setSwpMonthlyWithdrawal] = useState('35000');
  const [swpWithdrawalStepUp, setSwpWithdrawalStepUp] = useState('5');
  const [swpReturn, setSwpReturn] = useState('9');
  const [swpYears, setSwpYears] = useState('20');

  const sipResult = useMemo(
    () =>
      calcSipMutualFund({
        monthlySip: Number(monthlySip) || 0,
        expectedAnnualReturnPercent: Number(expectedReturn) || 0,
        years: Number(years) || 0,
        annualStepUpPercent: Number(stepUpPercent) || 0,
        expenseRatioPercent: Number(expenseRatio) || 0,
        inflationPercent: Number(inflationRate) || 0,
      }),
    [monthlySip, expectedReturn, years, stepUpPercent, expenseRatio, inflationRate],
  );

  const lumpsumResult = useMemo(
    () =>
      calcLumpsumMutualFund({
        investmentAmount: Number(lumpsumAmount) || 0,
        expectedAnnualReturnPercent: Number(expectedReturn) || 0,
        years: Number(years) || 0,
        expenseRatioPercent: Number(expenseRatio) || 0,
        inflationPercent: Number(inflationRate) || 0,
      }),
    [lumpsumAmount, expectedReturn, years, expenseRatio, inflationRate],
  );

  const swpResult = useMemo(
    () =>
      calcSwpPlan({
        initialCorpus: Number(swpCorpus) || 0,
        monthlyWithdrawal: Number(swpMonthlyWithdrawal) || 0,
        expectedAnnualReturnPercent: Number(swpReturn) || 0,
        years: Number(swpYears) || 0,
        annualWithdrawalStepUpPercent: Number(swpWithdrawalStepUp) || 0,
      }),
    [swpCorpus, swpMonthlyWithdrawal, swpReturn, swpYears, swpWithdrawalStepUp],
  );

  const activeGrowth = mode === 'sip' ? sipResult : lumpsumResult;
  const investedRatio =
    activeGrowth.valid && activeGrowth.maturityValueMinor > 0
      ? Math.min(100, Math.max(0, (activeGrowth.totalInvestedMinor / activeGrowth.maturityValueMinor) * 100))
      : 100;
  const gainRatio = 100 - investedRatio;

  const handleExportCsv = () => {
    if (mode === 'swp') {
      if (!swpResult.valid) return;
      const csv = serializeCsv(
        ['Year', 'Annual Withdrawn', 'Cumulative Interest', 'Remaining Corpus'],
        swpResult.yearlySchedule.map((r) => [
          String(r.year),
          fromMinorUnits(r.withdrawnMinor ?? 0).toFixed(2),
          fromMinorUnits(r.gainMinor).toFixed(2),
          fromMinorUnits(r.corpusMinor).toFixed(2),
        ]),
      );
      downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'mutual-fund-swp-schedule.csv');
      return;
    }
    if (!activeGrowth.valid) return;
    const csv = serializeCsv(
      ['Year', 'Total Invested', 'Estimated Gain', 'Portfolio Value'],
      activeGrowth.yearlySchedule.map((r) => [
        String(r.year),
        fromMinorUnits(r.investedMinor).toFixed(2),
        fromMinorUnits(r.gainMinor).toFixed(2),
        fromMinorUnits(r.corpusMinor).toFixed(2),
      ]),
    );
    downloadBlob(
      new Blob([csv], { type: 'text/csv;charset=utf-8' }),
      `mutual-fund-${mode}-projection.csv`,
    );
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setMode('sip');
        setCurrency('INR');
        setMonthlySip('15000');
        setStepUpPercent('10');
        setLumpsumAmount('500000');
        setExpectedReturn('12');
        setYears('15');
        setExpenseRatio('0.5');
        setInflationRate('6');
        setSwpCorpus('5000000');
        setSwpMonthlyWithdrawal('35000');
        setSwpWithdrawalStepUp('5');
        setSwpReturn('9');
        setSwpYears('20');
      }}
    >
      <div className="space-y-4">
        {/* Unified Compact Mode + Currency Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
            {(
              [
                { id: 'sip', label: 'SIP & Step-Up SIP' },
                { id: 'lumpsum', label: 'Lumpsum' },
                { id: 'swp', label: 'SWP (Withdrawal)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={mode === tab.id}
                onClick={() => setMode(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-semibold whitespace-nowrap transition ${
                  mode === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="w-40">
            <CurrencySelect id="mf-currency" value={currency} onChange={setCurrency} />
          </div>
        </div>

        {/* 2-Column Cockpit: Left Inputs / Right Live Projection & Schedule */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-5">
            {mode !== 'swp' ? (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
                {mode === 'sip' ? (
                  <>
                    <div>
                      <label htmlFor="mf-sip-amount" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Monthly SIP Amount
                      </label>
                      <input
                        id="mf-sip-amount"
                        type="number"
                        min="0"
                        step="500"
                        value={monthlySip}
                        onChange={(e) => setMonthlySip(e.target.value)}
                        className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label htmlFor="mf-step-up" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Annual Step-Up (% / yr)
                      </label>
                      <input
                        id="mf-step-up"
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        value={stepUpPercent}
                        onChange={(e) => setStepUpPercent(e.target.value)}
                        className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-2">
                    <label htmlFor="mf-lumpsum-amount" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      One-Time Lumpsum Investment
                    </label>
                    <input
                      id="mf-lumpsum-amount"
                      type="number"
                      min="0"
                      step="5000"
                      value={lumpsumAmount}
                      onChange={(e) => setLumpsumAmount(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="mf-return" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Expected Return (% p.a.)
                  </label>
                  <input
                    id="mf-return"
                    type="number"
                    min="-30"
                    max="50"
                    step="0.5"
                    value={expectedReturn}
                    onChange={(e) => setExpectedReturn(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="mf-years" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Duration (Years)
                  </label>
                  <input
                    id="mf-years"
                    type="number"
                    min="1"
                    max="50"
                    step="1"
                    value={years}
                    onChange={(e) => setYears(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="mf-expense" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Expense Ratio (% p.a.)
                  </label>
                  <input
                    id="mf-expense"
                    type="number"
                    min="0"
                    max="5"
                    step="0.05"
                    value={expenseRatio}
                    onChange={(e) => setExpenseRatio(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="mf-inflation" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Inflation Rate (%)
                  </label>
                  <input
                    id="mf-inflation"
                    type="number"
                    min="0"
                    max="30"
                    step="0.5"
                    value={inflationRate}
                    onChange={(e) => setInflationRate(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="sm:col-span-2">
                  <label htmlFor="swp-corpus" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Initial Corpus
                  </label>
                  <input
                    id="swp-corpus"
                    type="number"
                    min="0"
                    step="10000"
                    value={swpCorpus}
                    onChange={(e) => setSwpCorpus(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="swp-withdrawal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Monthly Withdrawal
                  </label>
                  <input
                    id="swp-withdrawal"
                    type="number"
                    min="0"
                    step="1000"
                    value={swpMonthlyWithdrawal}
                    onChange={(e) => setSwpMonthlyWithdrawal(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="swp-step-up" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Annual Increase (%)
                  </label>
                  <input
                    id="swp-step-up"
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={swpWithdrawalStepUp}
                    onChange={(e) => setSwpWithdrawalStepUp(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="swp-return" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Expected Return (% p.a.)
                  </label>
                  <input
                    id="swp-return"
                    type="number"
                    min="0"
                    max="30"
                    step="0.5"
                    value={swpReturn}
                    onChange={(e) => setSwpReturn(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="swp-years" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Period (Years)
                  </label>
                  <input
                    id="swp-years"
                    type="number"
                    min="1"
                    max="50"
                    step="1"
                    value={swpYears}
                    onChange={(e) => setSwpYears(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Results & Schedule */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            {mode !== 'swp' ? (
              activeGrowth.valid ? (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                      <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Estimated Maturity Value</p>
                      <p data-testid="mf-maturity-value" className="mt-1 font-mono text-lg font-extrabold tabular-nums text-indigo-950 sm:text-xl dark:text-white">
                        {formatMoneyFromMinor(activeGrowth.maturityValueMinor, currency)}
                      </p>
                      <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">
                        +{activeGrowth.absoluteReturnPercent}% total gain
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Wealth Gained</p>
                      <p data-testid="mf-wealth-gained" className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-950 sm:text-xl dark:text-emerald-100">
                        {formatMoneyFromMinor(activeGrowth.wealthGainedMinor, currency)}
                      </p>
                      <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300">
                        Expense drag: {formatMoneyFromMinor(activeGrowth.expenseDragMinor, currency)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                      <p className="text-xs font-semibold text-slate-500">Total Invested</p>
                      <p data-testid="mf-total-invested" className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 sm:text-xl dark:text-white">
                        {formatMoneyFromMinor(activeGrowth.totalInvestedMinor, currency)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {investedRatio.toFixed(1)}% of final value
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/60 dark:bg-amber-950/30">
                      <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Inflation-Adjusted Value</p>
                      <p className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-950 sm:text-xl dark:text-amber-100">
                        {formatMoneyFromMinor(activeGrowth.realValueMinor, currency)}
                      </p>
                      <p className="text-[11px] text-amber-800/80 dark:text-amber-300">
                        At {inflationRate}% inflation
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                        Invested vs. Compounded Wealth
                      </p>
                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-indigo-600" />
                          Invested ({investedRatio.toFixed(1)}%)
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                          Gains ({gainRatio.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                    <svg
                      viewBox="0 0 600 22"
                      className="h-5 w-full overflow-hidden rounded-md"
                      role="img"
                      aria-label={`Invested ${investedRatio.toFixed(1)}%, Gains ${gainRatio.toFixed(1)}%`}
                    >
                      <rect x="0" y="0" width={investedRatio * 6} height="22" fill="#4f46e5" />
                      <rect x={investedRatio * 6} y="0" width={gainRatio * 6} height="22" fill="#10b981" />
                    </svg>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                        <TrendingUp className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                        Year-by-Year Growth Schedule
                      </h2>
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Export CSV
                      </button>
                    </div>
                    <div className="max-h-72 overflow-auto">
                      <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
                        <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                          <tr className="border-b border-slate-200 dark:border-slate-800">
                            <th className="py-2 pr-2">Year</th>
                            <th className="py-2 px-2 text-right">Invested</th>
                            <th className="py-2 px-2 text-right">Est. Gain</th>
                            <th className="py-2 pl-2 text-right">Portfolio Value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                          {activeGrowth.yearlySchedule.map((row) => (
                            <tr key={row.year}>
                              <td className="py-1.5 pr-2 text-slate-500">Year {row.year}</td>
                              <td className="py-1.5 px-2 text-right">{formatMoneyFromMinor(row.investedMinor, currency)}</td>
                              <td className="py-1.5 px-2 text-right text-emerald-700 dark:text-emerald-300">
                                {formatMoneyFromMinor(row.gainMinor, currency)}
                              </td>
                              <td className="py-1.5 pl-2 text-right font-semibold">
                                {formatMoneyFromMinor(row.corpusMinor, currency)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              ) : (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  {activeGrowth.error}
                </div>
              )
            ) : swpResult.valid ? (
              <>
                {swpResult.depletedEarly && (
                  <div role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                    Corpus depleted early at month {swpResult.monthsSustained} ({(swpResult.monthsSustained / 12).toFixed(1)} years). Consider lowering monthly withdrawals or annual step-up.
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Total Withdrawn</p>
                    <p data-testid="swp-total-withdrawn" className="mt-1 font-mono text-xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                      {formatMoneyFromMinor(swpResult.totalWithdrawnMinor, currency)}
                    </p>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">
                      {swpResult.monthsSustained} months
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Remaining Corpus</p>
                    <p data-testid="swp-final-balance" className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-950 dark:text-emerald-100">
                      {formatMoneyFromMinor(swpResult.finalBalanceMinor, currency)}
                    </p>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300">
                      After {swpYears} years
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-slate-500">Returns Generated</p>
                    <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyFromMinor(swpResult.totalInterestEarnedMinor, currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">On remaining corpus</p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                      Yearly SWP Cashflow Schedule
                    </h2>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export CSV
                    </button>
                  </div>
                  <div className="max-h-72 overflow-auto">
                    <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
                      <thead className="sticky top-0 bg-slate-50 text-[10px] uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                        <tr className="border-b border-slate-200 dark:border-slate-800">
                          <th className="py-2 pr-2">Year</th>
                          <th className="py-2 px-2 text-right">Withdrawn (Year)</th>
                          <th className="py-2 pl-2 text-right">Closing Corpus</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                        {swpResult.yearlySchedule.map((row) => (
                          <tr key={row.year}>
                            <td className="py-1.5 pr-2 text-slate-500">Year {row.year}</td>
                            <td className="py-1.5 px-2 text-right text-indigo-700 dark:text-indigo-300">
                              {formatMoneyFromMinor(row.withdrawnMinor ?? 0, currency)}
                            </td>
                            <td className="py-1.5 pl-2 text-right font-semibold">
                              {formatMoneyFromMinor(row.corpusMinor, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {swpResult.error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Save or print this projection summary
              </span>
              <CalculatorPdfExportButton
                title="SIP & Mutual Fund Projection Report"
                fileName="mutual-fund-projection.pdf"
                disabled={mode === 'swp' ? !swpResult.valid : !activeGrowth.valid}
                lines={
                  mode === 'swp'
                    ? [
                        'Plan: Systematic Withdrawal Plan (SWP)',
                        'Starting corpus: ' + swpCorpus + ' ' + currency,
                        'Monthly withdrawal: ' + swpMonthlyWithdrawal + ' ' + currency,
                        'Annual withdrawal step-up: ' + swpWithdrawalStepUp + '%',
                        'Expected annual return: ' + swpReturn + '%',
                        'Duration: ' + swpYears + ' years',
                        'Total withdrawn: ' + fromMinorUnits(swpResult.totalWithdrawnMinor).toFixed(2) + ' ' + currency,
                        'Remaining corpus: ' + fromMinorUnits(swpResult.finalBalanceMinor).toFixed(2) + ' ' + currency,
                        'Returns generated: ' + fromMinorUnits(swpResult.totalInterestEarnedMinor).toFixed(2) + ' ' + currency,
                        'Months sustained: ' + swpResult.monthsSustained,
                        'Corpus depleted early: ' + (swpResult.depletedEarly ? 'Yes' : 'No'),
                      ]
                    : [
                        'Plan: ' + (mode === 'sip' ? 'SIP / Step-Up SIP' : 'Lumpsum investment'),
                        'Monthly SIP: ' + monthlySip + ' ' + currency,
                        'Annual SIP step-up: ' + stepUpPercent + '%',
                        'Lumpsum investment: ' + lumpsumAmount + ' ' + currency,
                        'Expected annual return: ' + expectedReturn + '%',
                        'Duration: ' + years + ' years',
                        'Expense ratio: ' + expenseRatio + '%',
                        'Inflation assumption: ' + inflationRate + '%',
                        'Total invested: ' + fromMinorUnits(activeGrowth.totalInvestedMinor).toFixed(2) + ' ' + currency,
                        'Estimated maturity value: ' + fromMinorUnits(activeGrowth.maturityValueMinor).toFixed(2) + ' ' + currency,
                        'Estimated wealth gained: ' + fromMinorUnits(activeGrowth.wealthGainedMinor).toFixed(2) + ' ' + currency,
                        'Inflation-adjusted value: ' + fromMinorUnits(activeGrowth.realValueMinor).toFixed(2) + ' ' + currency,
                        'Expense ratio impact: ' + fromMinorUnits(activeGrowth.expenseDragMinor).toFixed(2) + ' ' + currency,
                      ]
                }
              />
            </div>
          </div>
        </div>

        <BusinessDisclaimerBanner text="Mutual fund projections use assumed constant annual return rates for educational planning. Actual market returns fluctuate and do not guarantee future performance; exit loads and capital gains taxes are not deducted." />
      </div>
    </ToolWorkspace>
  );
}
