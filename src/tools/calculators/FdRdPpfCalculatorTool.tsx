import { Download, Landmark } from 'lucide-react';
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
  calcFixedDeposit,
  calcPpfInvestment,
  calcRecurringDeposit,
  type DepositCompounding,
  type FdPayoutMode,
} from '../../services/calculators/investmentCalculators';
import { serializeCsv } from '../../services/data/csvCoreService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

type DepositMode = 'fd' | 'rd' | 'ppf';

export default function FdRdPpfCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<DepositMode>('fd');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');

  // FD state
  const [fdPrincipal, setFdPrincipal] = useState('500000');
  const [fdRate, setFdRate] = useState('7.25');
  const [fdTenureValue, setFdTenureValue] = useState('5');
  const [fdTenureUnit, setFdTenureUnit] = useState<'years' | 'months'>('years');
  const [fdCompounding, setFdCompounding] = useState<DepositCompounding>('quarterly');
  const [fdPayoutMode, setFdPayoutMode] = useState<FdPayoutMode>('cumulative');
  const [seniorCitizen, setSeniorCitizen] = useState(false);

  // RD state
  const [rdMonthly, setRdMonthly] = useState('10000');
  const [rdRate, setRdRate] = useState('7.0');
  const [rdMonths, setRdMonths] = useState('60');

  // PPF state
  const [ppfAnnual, setPpfAnnual] = useState('150000');
  const [ppfRate, setPpfRate] = useState('7.1');
  const [ppfYears, setPpfYears] = useState('15');

  const fdTenureMonths = useMemo(() => {
    const val = Number(fdTenureValue) || 0;
    return fdTenureUnit === 'years' ? Math.round(val * 12) : Math.round(val);
  }, [fdTenureValue, fdTenureUnit]);

  const fdResult = useMemo(
    () =>
      calcFixedDeposit({
        principal: Number(fdPrincipal) || 0,
        annualRatePercent: Number(fdRate) || 0,
        tenureMonths: fdTenureMonths,
        compounding: fdCompounding,
        payoutMode: fdPayoutMode,
        seniorCitizen,
      }),
    [fdPrincipal, fdRate, fdTenureMonths, fdCompounding, fdPayoutMode, seniorCitizen],
  );

  const rdResult = useMemo(
    () =>
      calcRecurringDeposit({
        monthlyDeposit: Number(rdMonthly) || 0,
        annualRatePercent: Number(rdRate) || 0,
        tenureMonths: Number(rdMonths) || 0,
        seniorCitizen,
      }),
    [rdMonthly, rdRate, rdMonths, seniorCitizen],
  );

  const ppfResult = useMemo(
    () =>
      calcPpfInvestment({
        annualContribution: Number(ppfAnnual) || 0,
        annualRatePercent: Number(ppfRate) || 7.1,
        years: Number(ppfYears) || 15,
      }),
    [ppfAnnual, ppfRate, ppfYears],
  );

  const activeSchedule =
    mode === 'fd'
      ? fdResult.yearlySchedule
      : mode === 'rd'
        ? rdResult.yearlySchedule
        : ppfResult.yearlySchedule;

  const handleExportCsv = () => {
    if (activeSchedule.length === 0) return;
    const csv = serializeCsv(
      ['Year', 'Total Deposited', 'Interest Earned', 'Maturity Balance'],
      activeSchedule.map((row) => [
        String(row.year),
        fromMinorUnits(row.depositedMinor).toFixed(2),
        fromMinorUnits(row.interestMinor).toFixed(2),
        fromMinorUnits(row.balanceMinor).toFixed(2),
      ]),
    );
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${mode}-interest-schedule.csv`);
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setMode('fd');
        setCurrency('INR');
        setFdPrincipal('500000');
        setFdRate('7.25');
        setFdTenureValue('5');
        setFdTenureUnit('years');
        setFdCompounding('quarterly');
        setFdPayoutMode('cumulative');
        setSeniorCitizen(false);
        setRdMonthly('10000');
        setRdRate('7.0');
        setRdMonths('60');
        setPpfAnnual('150000');
        setPpfRate('7.1');
        setPpfYears('15');
      }}
    >
      <div className="space-y-4">
        {/* Unified Compact Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
            {(
              [
                { id: 'fd', label: 'Fixed Deposit (FD)' },
                { id: 'rd', label: 'Recurring Deposit (RD)' },
                { id: 'ppf', label: 'PPF (15+ Yrs)' },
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

          <div className="flex flex-wrap items-center gap-3">
            {mode !== 'ppf' && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={seniorCitizen}
                  onChange={(e) => setSeniorCitizen(e.target.checked)}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                <span>Senior Citizen (+0.50%)</span>
              </label>
            )}
            <div className="w-40">
              <CurrencySelect id="deposit-currency" value={currency} onChange={setCurrency} />
            </div>
          </div>
        </div>

        {/* 2-Column Cockpit */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left Column: Inputs */}
          <div className="min-w-0 lg:col-span-5">
            {mode === 'fd' && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="sm:col-span-2">
                  <label htmlFor="fd-principal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Deposit Amount
                  </label>
                  <input
                    id="fd-principal"
                    type="number"
                    min="0"
                    step="1000"
                    value={fdPrincipal}
                    onChange={(e) => setFdPrincipal(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="fd-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Interest Rate (% p.a.)
                  </label>
                  <input
                    id="fd-rate"
                    type="number"
                    min="0"
                    max="30"
                    step="0.05"
                    value={fdRate}
                    onChange={(e) => setFdRate(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="fd-tenure" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tenure
                  </label>
                  <div className="mt-1 flex gap-1.5">
                    <input
                      id="fd-tenure"
                      type="number"
                      min="1"
                      step="1"
                      value={fdTenureValue}
                      onChange={(e) => setFdTenureValue(e.target.value)}
                      className="min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <select
                      aria-label="FD tenure unit"
                      value={fdTenureUnit}
                      onChange={(e) => setFdTenureUnit(e.target.value as 'years' | 'months')}
                      className="min-h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="years">Years</option>
                      <option value="months">Months</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="fd-payout" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Payout Type
                  </label>
                  <select
                    id="fd-payout"
                    value={fdPayoutMode}
                    onChange={(e) => setFdPayoutMode(e.target.value as FdPayoutMode)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="cumulative">Cumulative (At Maturity)</option>
                    <option value="quarterly-payout">Quarterly Payout</option>
                    <option value="monthly-payout">Monthly Payout</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="fd-compounding" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Compounding
                  </label>
                  <select
                    id="fd-compounding"
                    disabled={fdPayoutMode !== 'cumulative'}
                    value={fdCompounding}
                    onChange={(e) => setFdCompounding(e.target.value as DepositCompounding)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="quarterly">Quarterly (Standard)</option>
                    <option value="monthly">Monthly</option>
                    <option value="half-yearly">Half-Yearly</option>
                    <option value="annually">Annually</option>
                  </select>
                </div>
              </div>
            )}

            {mode === 'rd' && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="sm:col-span-2">
                  <label htmlFor="rd-monthly" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Monthly Deposit
                  </label>
                  <input
                    id="rd-monthly"
                    type="number"
                    min="0"
                    step="500"
                    value={rdMonthly}
                    onChange={(e) => setRdMonthly(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="rd-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Interest Rate (% p.a.)
                  </label>
                  <input
                    id="rd-rate"
                    type="number"
                    min="0"
                    max="30"
                    step="0.05"
                    value={rdRate}
                    onChange={(e) => setRdRate(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label htmlFor="rd-months" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Tenure (Months)
                  </label>
                  <input
                    id="rd-months"
                    type="number"
                    min="3"
                    max="240"
                    step="3"
                    value={rdMonths}
                    onChange={(e) => setRdMonths(e.target.value)}
                    className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
            )}

            {mode === 'ppf' && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="ppf-annual" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Annual Contribution (Max ₹1,50,000/yr)
                    </label>
                    <input
                      id="ppf-annual"
                      type="number"
                      min="500"
                      step="5000"
                      value={ppfAnnual}
                      onChange={(e) => setPpfAnnual(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="ppf-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      PPF Rate (% p.a.)
                    </label>
                    <input
                      id="ppf-rate"
                      type="number"
                      min="0"
                      max="20"
                      step="0.1"
                      value={ppfRate}
                      onChange={(e) => setPpfRate(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label htmlFor="ppf-years" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Duration
                    </label>
                    <select
                      id="ppf-years"
                      value={ppfYears}
                      onChange={(e) => setPpfYears(e.target.value)}
                      className="mt-1 min-h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="15">15 Years (Lock-in)</option>
                      <option value="20">20 Years (+1 Ext)</option>
                      <option value="25">25 Years (+2 Ext)</option>
                      <option value="30">30 Years (+3 Ext)</option>
                    </select>
                  </div>
                </div>
                {ppfResult.exceedsAnnualCap && (
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                    Note: Standard Indian PPF accounts cap annual deposits at ₹1,50,000 per financial year.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Right Column: Summary KPIs & Growth Table */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            {mode === 'fd' && fdResult.valid && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {fdPayoutMode === 'cumulative' ? 'FD Maturity Amount' : 'Periodic Interest Payout'}
                  </p>
                  <p data-testid="fd-maturity-amount" className="mt-1 font-mono text-xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                    {formatMoneyFromMinor(
                      fdPayoutMode === 'cumulative' ? fdResult.maturityMinor : fdResult.periodicPayoutMinor,
                      currency,
                    )}
                  </p>
                  <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">
                    {fdResult.appliedRatePercent}% · Yield {fdResult.effectiveAnnualYieldPercent}%
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Total Interest Earned</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-950 dark:text-emerald-100">
                    {formatMoneyFromMinor(fdResult.totalInterestMinor, currency)}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300">
                    Over {fdTenureMonths} months
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Principal Deposited</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoneyFromMinor(fdResult.principalMinor, currency)}
                  </p>
                  <p className="text-[11px] text-slate-500">Returned intact</p>
                </div>
              </div>
            )}

            {mode === 'rd' && rdResult.valid && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">RD Maturity Value</p>
                  <p data-testid="rd-maturity-amount" className="mt-1 font-mono text-xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                    {formatMoneyFromMinor(rdResult.maturityMinor, currency)}
                  </p>
                  <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">
                    At {rdResult.appliedRatePercent}% quarterly
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Total Interest Earned</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-950 dark:text-emerald-100">
                    {formatMoneyFromMinor(rdResult.totalInterestMinor, currency)}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300">{rdMonths} monthly deposits</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Total Deposited</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoneyFromMinor(rdResult.totalDepositedMinor, currency)}
                  </p>
                  <p className="text-[11px] text-slate-500">{formatMoneyFromMinor(rdResult.monthlyDepositMinor, currency)}/mo</p>
                </div>
              </div>
            )}

            {mode === 'ppf' && ppfResult.valid && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">PPF Maturity (EEE)</p>
                  <p data-testid="ppf-maturity-amount" className="mt-1 font-mono text-xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                    {formatMoneyFromMinor(ppfResult.maturityMinor, currency)}
                  </p>
                  <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">
                    {ppfYears} yrs at {ppfRate}%
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Tax-Free Interest</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-950 dark:text-emerald-100">
                    {formatMoneyFromMinor(ppfResult.totalInterestMinor, currency)}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300">Compounded annually</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Total Invested</p>
                  <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoneyFromMinor(ppfResult.totalInvestedMinor, currency)}
                  </p>
                  <p className="text-[11px] text-slate-500">{formatMoneyFromMinor(ppfResult.annualContributionMinor, currency)}/yr</p>
                </div>
              </div>
            )}

            {activeSchedule.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                    <Landmark className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                    Yearly Maturity Growth Schedule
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
                        <th className="py-2 px-2 text-right">Deposited</th>
                        <th className="py-2 px-2 text-right">Interest Earned</th>
                        <th className="py-2 pl-2 text-right">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {activeSchedule.map((row) => (
                        <tr key={row.year}>
                          <td className="py-1.5 pr-2 text-slate-500">Year {row.year}</td>
                          <td className="py-1.5 px-2 text-right">{formatMoneyFromMinor(row.depositedMinor, currency)}</td>
                          <td className="py-1.5 px-2 text-right text-emerald-700 dark:text-emerald-300">
                            {formatMoneyFromMinor(row.interestMinor, currency)}
                          </td>
                          <td className="py-1.5 pl-2 text-right font-semibold">
                            {formatMoneyFromMinor(row.balanceMinor, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Save or print this deposit report
              </span>
              <CalculatorPdfExportButton
                title="FD, RD & PPF Interest Report"
                fileName="fd-rd-ppf-interest-report.pdf"
                disabled={activeSchedule.length === 0}
                lines={
                  mode === 'fd'
                    ? [
                        'Plan: Fixed Deposit (FD)',
                        'Principal: ' + fdPrincipal + ' ' + currency,
                        'Annual interest rate: ' + fdRate + '%',
                        'Tenure: ' + fdTenureMonths + ' months',
                        'Compounding: ' + fdCompounding,
                        'Payout mode: ' + fdPayoutMode,
                        'Senior citizen rate: ' + (seniorCitizen ? 'Yes (+0.50%)' : 'No'),
                        'Applied rate: ' + fdResult.appliedRatePercent + '%',
                        'Maturity value: ' + fromMinorUnits(fdResult.maturityMinor).toFixed(2) + ' ' + currency,
                        'Interest earned: ' + fromMinorUnits(fdResult.totalInterestMinor).toFixed(2) + ' ' + currency,
                        'Periodic payout: ' + fromMinorUnits(fdResult.periodicPayoutMinor).toFixed(2) + ' ' + currency,
                      ]
                    : mode === 'rd'
                      ? [
                          'Plan: Recurring Deposit (RD)',
                          'Monthly deposit: ' + rdMonthly + ' ' + currency,
                          'Annual interest rate: ' + rdRate + '%',
                          'Tenure: ' + rdMonths + ' months',
                          'Senior citizen rate: ' + (seniorCitizen ? 'Yes (+0.50%)' : 'No'),
                          'Total deposited: ' + fromMinorUnits(rdResult.totalDepositedMinor).toFixed(2) + ' ' + currency,
                          'Interest earned: ' + fromMinorUnits(rdResult.totalInterestMinor).toFixed(2) + ' ' + currency,
                          'Maturity value: ' + fromMinorUnits(rdResult.maturityMinor).toFixed(2) + ' ' + currency,
                        ]
                      : [
                          'Plan: Public Provident Fund (PPF)',
                          'Annual contribution: ' + ppfAnnual + ' ' + currency,
                          'Annual interest rate: ' + ppfRate + '%',
                          'Duration: ' + ppfYears + ' years',
                          'Total invested: ' + fromMinorUnits(ppfResult.totalInvestedMinor).toFixed(2) + ' ' + currency,
                          'Interest earned: ' + fromMinorUnits(ppfResult.totalInterestMinor).toFixed(2) + ' ' + currency,
                          'Maturity value: ' + fromMinorUnits(ppfResult.maturityMinor).toFixed(2) + ' ' + currency,
                          'Annual contribution cap exceeded: ' + (ppfResult.exceedsAnnualCap ? 'Yes' : 'No'),
                        ]
                }
              />
            </div>
          </div>
        </div>

        <BusinessDisclaimerBanner text="Fixed Deposit, Recurring Deposit, and PPF estimates are calculated locally using standard bank compounding formulas. Actual bank maturity values may differ slightly based on TDS deduction and exact day-count conventions." />
      </div>
    </ToolWorkspace>
  );
}
