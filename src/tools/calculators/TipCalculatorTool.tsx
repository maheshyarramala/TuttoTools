import { Check, Copy, Percent } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatMoneyFromMinor, toMinorUnits, type CurrencyCode } from '../../services/business/moneyMath';
import {
  calculateTipBreakdown,
  type TipRoundingMode,
} from '../../services/calculators/everydayCalculators';
import type { ToolDefinition } from '../../types/tool';

const TIP_PRESETS = [10, 12, 15, 18, 20, 25];

export default function TipCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [billAmount, setBillAmount] = useState('85');
  const [taxPercent, setTaxPercent] = useState('8');
  const [tipPercent, setTipPercent] = useState('18');
  const [tipOnPreTax, setTipOnPreTax] = useState(true);
  const [peopleCount, setPeopleCount] = useState('2');
  const [rounding, setRounding] = useState<TipRoundingMode>('none');
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () =>
      calculateTipBreakdown({
        billAmount: Number(billAmount) || 0,
        taxPercent: Number(taxPercent) || 0,
        tipPercent: Number(tipPercent) || 0,
        tipOnPreTax,
        peopleCount: Number(peopleCount) || 1,
        rounding,
      }),
    [billAmount, taxPercent, tipPercent, tipOnPreTax, peopleCount, rounding],
  );

  const fmt = (amt: number) => formatMoneyFromMinor(toMinorUnits(amt), currency);

  const handleCopySummary = async () => {
    if (!result.valid) return;
    const text = `Bill: ${fmt(result.subtotal)} | Tax: ${fmt(result.taxAmount)} | Tip (${result.effectiveTipPercent.toFixed(1)}%): ${fmt(result.tipAmount)} | Grand Total: ${fmt(result.totalWithTip)} | Per Person (${Math.max(1, Math.floor(Number(peopleCount) || 1))}): ${fmt(result.perPersonTotal)}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setCurrency('USD');
        setBillAmount('85');
        setTaxPercent('8');
        setTipPercent('18');
        setTipOnPreTax(true);
        setPeopleCount('2');
        setRounding('none');
      }}
    >
      <div className="space-y-4">
        {/* Preset Tip Strip */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">Tip %:</span>
          {TIP_PRESETS.map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => setTipPercent(String(pct))}
              className={`min-h-[30px] rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                Number(tipPercent) === pct
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left: Inputs */}
          <div className="space-y-3.5 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="tip-bill" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Bill Subtotal
                </label>
                <input
                  id="tip-bill"
                  type="number"
                  min="0"
                  step="any"
                  value={billAmount}
                  onChange={(e) => setBillAmount(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="tip-tax" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Sales Tax / GST (%)
                </label>
                <input
                  id="tip-tax"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="tip-pct" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Tip Percentage (%)
                </label>
                <input
                  id="tip-pct"
                  type="number"
                  min="0"
                  max="200"
                  step="1"
                  value={tipPercent}
                  onChange={(e) => setTipPercent(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="tip-people" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Number of People
                </label>
                <input
                  id="tip-people"
                  type="number"
                  min="1"
                  max="100"
                  step="1"
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="tip-rounding" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Rounding Preference
                </label>
                <select
                  id="tip-rounding"
                  value={rounding}
                  onChange={(e) => setRounding(e.target.value as TipRoundingMode)}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="none">Exact (No Rounding)</option>
                  <option value="tip-up">Round Tip Amount Up</option>
                  <option value="total-up">Round Grand Total Up</option>
                  <option value="per-person-up">Round Per-Person Share Up</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <CurrencySelect id="tip-currency" value={currency} onChange={setCurrency} />
              </div>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-zinc-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={tipOnPreTax}
                onChange={(e) => setTipOnPreTax(e.target.checked)}
                className="rounded accent-blue-600"
              />
              Calculate tip on pre-tax subtotal
            </label>
          </div>

          {/* Right: Live Results */}
          <div className="space-y-4 lg:col-span-7">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                  Total Per Person
                </p>
                <p data-testid="tip-per-person" className="mt-1 font-mono text-2xl font-extrabold text-blue-950 tabular-nums dark:text-white">
                  {fmt(result.perPersonTotal)}
                </p>
                <p className="mt-0.5 text-[11px] text-blue-800/80 dark:text-blue-200/80">
                  Includes {fmt(result.perPersonTip)} tip per person
                </p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Grand Total (Bill + Tax + Tip)
                </p>
                <p data-testid="tip-grand-total" className="mt-1 font-mono text-2xl font-extrabold text-emerald-900 tabular-nums dark:text-emerald-100">
                  {fmt(result.totalWithTip)}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                  Tip Amount ({result.effectiveTipPercent.toFixed(1)}%)
                </p>
                <p data-testid="tip-amount" className="mt-1 font-mono text-xl font-bold text-zinc-950 tabular-nums dark:text-white">
                  {fmt(result.tipAmount)}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <p className="text-xs font-semibold text-zinc-500 dark:text-slate-400">
                  Tax Amount ({Number(taxPercent) || 0}%)
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-zinc-950 tabular-nums dark:text-white">
                  {fmt(result.taxAmount)}
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                <Percent className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Quick Tip Comparison
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {TIP_PRESETS.map((pct) => {
                  const row = calculateTipBreakdown({
                    billAmount: Number(billAmount) || 0,
                    taxPercent: Number(taxPercent) || 0,
                    tipPercent: pct,
                    tipOnPreTax,
                    peopleCount: Number(peopleCount) || 1,
                    rounding,
                  });
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setTipPercent(String(pct))}
                      className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2 text-left hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <p className="text-[11px] font-bold text-zinc-600 dark:text-slate-300">{pct}%</p>
                      <p className="mt-0.5 font-mono text-xs font-bold text-zinc-950 tabular-nums dark:text-white">
                        {fmt(row.tipAmount)}
                      </p>
                      <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
                        {fmt(row.totalWithTip)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-[#FAFAF8] px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied Summary' : 'Copy Receipt Breakdown'}
              </button>
              <CalculatorPdfExportButton
                title="Tip Calculation Breakdown"
                fileName="tip-calculation.pdf"
                disabled={!result.valid}
                lines={[
                  `Bill Subtotal: ${fmt(result.subtotal)}`,
                  `Tax (${taxPercent}%): ${fmt(result.taxAmount)}`,
                  `Tip (${result.effectiveTipPercent.toFixed(1)}%): ${fmt(result.tipAmount)}`,
                  `Grand Total: ${fmt(result.totalWithTip)}`,
                  `Split (${Math.max(1, Math.floor(Number(peopleCount) || 1))} people): ${fmt(result.perPersonTotal)} per person`,
                ]}
              />
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
