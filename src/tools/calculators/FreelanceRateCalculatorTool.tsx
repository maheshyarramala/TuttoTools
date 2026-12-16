import { Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatMoneyFromMinor, toMinorUnits, type CurrencyCode } from '../../services/business/moneyMath';
import { calculateFreelanceRates } from '../../services/calculators/everydayCalculators';
import type { ToolDefinition } from '../../types/tool';

export default function FreelanceRateCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [targetIncome, setTargetIncome] = useState('80000');
  const [annualExpenses, setAnnualExpenses] = useState('6000');
  const [taxRatePercent, setTaxRatePercent] = useState('22');
  const [hoursPerWeek, setHoursPerWeek] = useState('40');
  const [vacationWeeks, setVacationWeeks] = useState('4');
  const [billableUtilization, setBillableUtilization] = useState('65');
  const [profitBuffer, setProfitBuffer] = useState('15');
  const [sampleProjectHours, setSampleProjectHours] = useState('40');

  const result = useMemo(
    () =>
      calculateFreelanceRates({
        targetNetAnnualIncome: Number(targetIncome) || 0,
        annualExpenses: Number(annualExpenses) || 0,
        taxRatePercent: Number(taxRatePercent) || 0,
        hoursPerWeek: Number(hoursPerWeek) || 40,
        vacationWeeks: Number(vacationWeeks) || 0,
        billableUtilizationPercent: Number(billableUtilization) || 65,
        profitBufferPercent: Number(profitBuffer) || 0,
        sampleProjectHours: Number(sampleProjectHours) || 0,
      }),
    [
      targetIncome,
      annualExpenses,
      taxRatePercent,
      hoursPerWeek,
      vacationWeeks,
      billableUtilization,
      profitBuffer,
      sampleProjectHours,
    ],
  );

  const fmt = (amt: number) => formatMoneyFromMinor(toMinorUnits(amt), currency);

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setCurrency('USD');
        setTargetIncome('80000');
        setAnnualExpenses('6000');
        setTaxRatePercent('22');
        setHoursPerWeek('40');
        setVacationWeeks('4');
        setBillableUtilization('65');
        setProfitBuffer('15');
        setSampleProjectHours('40');
      }}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left Inputs */}
        <div className="space-y-4 lg:col-span-5">
          <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
            <div>
              <label htmlFor="fl-income" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Target Annual Take-Home
              </label>
              <input
                id="fl-income"
                type="number"
                min="0"
                step="1000"
                value={targetIncome}
                onChange={(e) => setTargetIncome(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fl-expenses" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Annual Business Expenses
              </label>
              <input
                id="fl-expenses"
                type="number"
                min="0"
                step="250"
                value={annualExpenses}
                onChange={(e) => setAnnualExpenses(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fl-tax" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Estimated Tax Rate (%)
              </label>
              <input
                id="fl-tax"
                type="number"
                min="0"
                max="70"
                step="1"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fl-hours" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Work Hours / Week
              </label>
              <input
                id="fl-hours"
                type="number"
                min="1"
                max="90"
                step="1"
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fl-vac" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Time Off / Holidays (Weeks)
              </label>
              <input
                id="fl-vac"
                type="number"
                min="0"
                max="40"
                step="1"
                value={vacationWeeks}
                onChange={(e) => setVacationWeeks(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fl-util" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Billable Time (%)
              </label>
              <input
                id="fl-util"
                type="number"
                min="15"
                max="100"
                step="5"
                value={billableUtilization}
                onChange={(e) => setBillableUtilization(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="fl-buf" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Margin / Risk Buffer (%)
              </label>
              <input
                id="fl-buf"
                type="number"
                min="0"
                max="100"
                step="5"
                value={profitBuffer}
                onChange={(e) => setProfitBuffer(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <CurrencySelect id="fl-currency" value={currency} onChange={setCurrency} />
            </div>
          </div>
        </div>

        {/* Right Rate Card */}
        <div className="space-y-4 lg:col-span-7">
          {!result.valid ? (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              {result.error}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Recommended Hourly Rate
                  </p>
                  <p data-testid="fl-recommended-hourly" className="mt-1 font-mono text-2xl font-extrabold text-blue-950 tabular-nums dark:text-white">
                    {fmt(result.recommendedHourlyRate)}/hr
                  </p>
                  <p className="mt-0.5 text-[11px] text-blue-800/80 dark:text-blue-200/80">
                    Minimum break-even rate: {fmt(result.minHourlyRate)}/hr
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Day Rate (8h Billable)
                  </p>
                  <p data-testid="fl-day-rate" className="mt-1 font-mono text-2xl font-extrabold text-emerald-900 tabular-nums dark:text-emerald-100">
                    {fmt(result.dayRate)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-800/80 dark:text-emerald-200/80">
                    Monthly retainer target: {fmt(result.monthlyRetainer)}/mo
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                    Required Annual Gross Revenue
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-zinc-950 tabular-nums dark:text-white">
                    {fmt(result.requiredGrossRevenue)}
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                    Est. taxes set aside: {fmt(result.estimatedTaxAmount)}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                    Billable Capacity
                  </p>
                  <p className="mt-1 font-mono text-xl font-bold text-zinc-950 tabular-nums dark:text-white">
                    {Math.round(result.billableHoursPerYear).toLocaleString()} hrs / yr
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                    Out of {Math.round(result.totalWorkingHoursPerYear).toLocaleString()} total work hours
                  </p>
                </div>
              </div>

              {/* Quick Project Quote Estimator */}
              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                  <Wallet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  Fixed-Scope Project Quote Estimator
                </div>
                <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="fl-proj-hours" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                      Estimated Project Hours
                    </label>
                    <input
                      id="fl-proj-hours"
                      type="number"
                      min="1"
                      step="1"
                      value={sampleProjectHours}
                      onChange={(e) => setSampleProjectHours(e.target.value)}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 dark:border-slate-800 dark:bg-slate-950/50">
                    <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                      Recommended Client Quote
                    </p>
                    <p data-testid="fl-project-quote" className="mt-0.5 font-mono text-xl font-extrabold text-blue-700 tabular-nums dark:text-blue-300">
                      {fmt(result.projectQuote)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                <CalculatorPdfExportButton
                  title="Freelance Rate Card Summary"
                  fileName="freelance-rate-card.pdf"
                  lines={[
                    `Target Net Annual Income: ${fmt(Number(targetIncome) || 0)}`,
                    `Annual Expenses: ${fmt(Number(annualExpenses) || 0)} | Est. Tax: ${taxRatePercent}%`,
                    `Billable Hours/Year: ${Math.round(result.billableHoursPerYear)} (${billableUtilization}% utilization)`,
                    `Minimum Break-Even Hourly Rate: ${fmt(result.minHourlyRate)}/hr`,
                    `Recommended Hourly Rate (+${profitBuffer}% buffer): ${fmt(result.recommendedHourlyRate)}/hr`,
                    `Day Rate (8h): ${fmt(result.dayRate)} | Weekly: ${fmt(result.weeklyRate)} | Monthly: ${fmt(result.monthlyRetainer)}`,
                    `Sample ${sampleProjectHours}h Project Quote: ${fmt(result.projectQuote)}`,
                  ]}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </ToolWorkspace>
  );
}
