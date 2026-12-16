import { useMemo, useState } from 'react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatMoneyFromMinor, type CurrencyCode } from '../../services/business/moneyMath';
import { calcSimpleInterest } from '../../services/calculators/financialCalculators';
import type { ToolDefinition } from '../../types/tool';

export default function SimpleInterestCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [principal, setPrincipal] = useState('5000');
  const [rate, setRate] = useState('6.5');
  const [duration, setDuration] = useState('3');
  const [unit, setUnit] = useState<'years' | 'months'>('years');

  const result = useMemo(
    () =>
      calcSimpleInterest({
        principal: Number(principal) || 0,
        annualRatePercent: Number(rate) || 0,
        durationValue: Number(duration) || 0,
        durationUnit: unit,
      }),
    [principal, rate, duration, unit],
  );

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setCurrency('USD');
        setPrincipal('5000');
        setRate('6.5');
        setDuration('3');
        setUnit('years');
      }}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left: Inputs */}
        <div className="min-w-0 grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
          <div>
            <label htmlFor="si-principal" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Principal Amount (P)
            </label>
            <input
              id="si-principal"
              type="number"
              min="0"
              step="100"
              value={principal}
              onChange={(e) => setPrincipal(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="si-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Annual Rate % (R)
            </label>
            <input
              id="si-rate"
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
            <label htmlFor="si-time" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Time Period (T)
            </label>
            <div className="mt-1 flex gap-1.5">
              <input
                id="si-time"
                type="number"
                min="0"
                step="any"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
              <select
                aria-label="Time unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as 'years' | 'months')}
                className="min-h-[38px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="years">Years</option>
                <option value="months">Months</option>
              </select>
            </div>
          </div>
          <CurrencySelect id="si-currency" value={currency} onChange={setCurrency} />
        </div>

        {/* Right: KPIs & Formula */}
        <div className="min-w-0 space-y-3 lg:col-span-7">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xs font-semibold text-slate-500">Principal</p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoneyFromMinor(result.principalMinor, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Simple Interest</p>
              <p data-testid="si-interest-amount" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-emerald-900 dark:text-emerald-100">
                {formatMoneyFromMinor(result.interestMinor, currency)}
              </p>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
              <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Total Amount</p>
              <p data-testid="si-total-amount" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                {formatMoneyFromMinor(result.totalAmountMinor, currency)}
              </p>
            </div>
          </div>

          <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
            {result.formula}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Save or print this interest summary
            </span>
            <CalculatorPdfExportButton
              title="Simple Interest Calculation Report"
              fileName="simple-interest-calculation.pdf"
              disabled={Number(principal) <= 0 || Number(duration) <= 0}
              lines={[
                'Principal: ' + principal + ' ' + currency,
                'Annual interest rate: ' + rate + '%',
                'Duration: ' + duration + ' ' + unit,
                'Duration in years: ' + result.yearsEquivalent,
                'Simple interest earned: ' + formatMoneyFromMinor(result.interestMinor, currency),
                'Total maturity amount: ' + formatMoneyFromMinor(result.totalAmountMinor, currency),
                'Formula: ' + result.formula,
              ]}
            />
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
