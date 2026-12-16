import { Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatMoneyFromMinor, type CurrencyCode } from '../../services/business/moneyMath';
import { calcDiscount } from '../../services/calculators/financialCalculators';
import type { ToolDefinition } from '../../types/tool';

export default function DiscountCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [price, setPrice] = useState('250');
  const [discounts, setDiscounts] = useState<number[]>([20]);
  const [taxPercent, setTaxPercent] = useState('0');

  const result = useMemo(
    () =>
      calcDiscount({
        originalPrice: Number(price) || 0,
        discountsPercent: discounts,
        taxPercent: Number(taxPercent) || 0,
      }),
    [price, discounts, taxPercent],
  );

  const updateDiscount = (idx: number, val: number) => {
    setDiscounts((prev) => prev.map((d, i) => (i === idx ? Math.min(100, Math.max(0, val)) : d)));
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setCurrency('USD');
        setPrice('250');
        setDiscounts([20]);
        setTaxPercent('0');
      }}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left: Price, Tax & Stacked Discounts */}
        <div className="min-w-0 space-y-4 lg:col-span-5">
          <div className="grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70">
            <div>
              <label htmlFor="disc-price" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Original Price
              </label>
              <input
                id="disc-price"
                type="number"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="disc-tax" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Tax After Discount (%)
              </label>
              <input
                id="disc-tax"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div className="sm:col-span-2">
              <CurrencySelect id="disc-currency" value={currency} onChange={setCurrency} />
            </div>
          </div>

          <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Discounts (Stack Multiple)
              </h2>
              <button
                type="button"
                disabled={discounts.length >= 5}
                onClick={() => setDiscounts((prev) => [...prev, 10])}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-40 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Stacked Discount
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {discounts.map((pct, idx) => (
                <div
                  key={`discount-slot-${idx}`}
                  className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <span className="text-xs font-semibold text-slate-500">#{idx + 1}</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.1"
                    aria-label={`Discount ${idx + 1} percent`}
                    value={pct}
                    onChange={(e) => updateDiscount(idx, Number(e.target.value) || 0)}
                    className="min-h-[34px] flex-1 rounded-md border border-slate-200 bg-white px-2 text-right font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <span className="text-xs font-semibold text-slate-500">%</span>
                  {discounts.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove discount ${idx + 1}`}
                      onClick={() => setDiscounts((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: KPIs & Steps */}
        <div className="min-w-0 space-y-4 lg:col-span-7">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
              <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Final Payable Price</p>
              <p data-testid="discount-final-price" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                {formatMoneyFromMinor(result.finalMinor, currency)}
              </p>
              <p className="mt-0.5 text-xs text-indigo-700/80 dark:text-indigo-300 tabular-nums">
                Original: {formatMoneyFromMinor(result.originalMinor, currency)}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">You Save</p>
              <p data-testid="discount-savings" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-emerald-900 dark:text-emerald-100">
                {formatMoneyFromMinor(result.totalDiscountMinor, currency)}
              </p>
              <p className="mt-0.5 text-xs text-emerald-700/90 dark:text-emerald-300 tabular-nums">
                Effective discount: {result.effectiveDiscountPercent}%
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <p className="text-xs font-semibold text-slate-500">Tax Added</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {formatMoneyFromMinor(result.taxMinor, currency)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                Pre-tax price: {formatMoneyFromMinor(result.discountedMinor, currency)}
              </p>
            </div>
          </div>

          {result.steps.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
              <p className="mb-1.5 font-semibold uppercase tracking-wide text-slate-500">
                Calculation Breakdown
              </p>
              <ul className="space-y-1 font-mono tabular-nums">
                {result.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </ToolWorkspace>
  );
}
