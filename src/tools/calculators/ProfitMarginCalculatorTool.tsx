import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatMoneyFromMinor, type CurrencyCode } from '../../services/business/moneyMath';
import {
  calcProfitMarginFromPrices,
  calcSellingPriceForTargetMargin,
} from '../../services/calculators/financialCalculators';
import type { ToolDefinition } from '../../types/tool';

export default function ProfitMarginCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<'from-prices' | 'target-margin'>('from-prices');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [cost, setCost] = useState('60');
  const [sellingPrice, setSellingPrice] = useState('100');
  const [targetMargin, setTargetMargin] = useState('40');

  const result = useMemo(() => {
    if (mode === 'from-prices') {
      return calcProfitMarginFromPrices(Number(cost) || 0, Number(sellingPrice) || 0);
    }
    return calcSellingPriceForTargetMargin(Number(cost) || 0, Number(targetMargin));
  }, [mode, cost, sellingPrice, targetMargin]);

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setMode('from-prices');
        setCurrency('USD');
        setCost('60');
        setSellingPrice('100');
        setTargetMargin('40');
      }}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setMode('from-prices')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'from-prices'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Calculate Margin from Cost &amp; Price
            </button>
            <button
              type="button"
              onClick={() => setMode('target-margin')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'target-margin'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Find Price for Target Margin %
            </button>
          </div>
          <div className="w-36">
            <CurrencySelect id="pm-currency" value={currency} onChange={setCurrency} />
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="min-w-0 space-y-3.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
            <div>
              <label htmlFor="pm-cost" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Cost Price
              </label>
              <input
                id="pm-cost"
                type="number"
                min="0"
                step="0.01"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            {mode === 'from-prices' ? (
              <div>
                <label htmlFor="pm-sell" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Selling Price / Revenue
                </label>
                <input
                  id="pm-sell"
                  type="number"
                  min="0"
                  step="0.01"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="pm-target" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Target Gross Margin (%)
                </label>
                <input
                  id="pm-target"
                  type="number"
                  min="0"
                  max="99.99"
                  step="0.1"
                  value={targetMargin}
                  onChange={(e) => setTargetMargin(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-3 lg:col-span-7">
            {!result.valid ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                {result.error}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Profit Margin</p>
                  <p data-testid="margin-percent" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                    {result.marginPercent.toFixed(2)}%
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Markup on Cost</p>
                  <p data-testid="markup-percent" className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {result.markupPercent.toFixed(2)}%
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Gross Profit</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-900 dark:text-emerald-100">
                    {formatMoneyFromMinor(result.profitMinor, currency)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Selling Price</p>
                  <p data-testid="margin-selling-price" className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoneyFromMinor(result.revenueMinor, currency)}
                  </p>
                </div>
              </div>
            )}

            <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
              Margin = (Selling Price − Cost) ÷ Selling Price × 100 · Markup = (Selling Price − Cost) ÷ Cost × 100
            </p>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
