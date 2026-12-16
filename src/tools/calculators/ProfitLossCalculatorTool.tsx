import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { formatMoneyFromMinor, type CurrencyCode } from '../../services/business/moneyMath';
import { calcProfitAndLoss } from '../../services/calculators/financialCalculators';
import type { ToolDefinition } from '../../types/tool';

export default function ProfitLossCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [costPrice, setCostPrice] = useState('45');
  const [sellingPrice, setSellingPrice] = useState('62.5');
  const [quantity, setQuantity] = useState('10');

  const result = useMemo(
    () =>
      calcProfitAndLoss({
        costPrice: Number(costPrice) || 0,
        sellingPrice: Number(sellingPrice) || 0,
        quantity: Number(quantity) || 0,
      }),
    [costPrice, sellingPrice, quantity],
  );

  const statusLabel = result.isBreakEven ? 'Break-Even' : result.isProfit ? 'Profit' : 'Loss';

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setCurrency('USD');
        setCostPrice('45');
        setSellingPrice('62.5');
        setQuantity('10');
      }}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="min-w-0 grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
          <div>
            <label htmlFor="pl-cost" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Unit Cost Price
            </label>
            <input
              id="pl-cost"
              type="number"
              min="0"
              step="0.01"
              value={costPrice}
              onChange={(e) => setCostPrice(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="pl-sell" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Unit Selling Price
            </label>
            <input
              id="pl-sell"
              type="number"
              min="0"
              step="0.01"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="pl-qty" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Quantity (Units)
            </label>
            <input
              id="pl-qty"
              type="number"
              min="0"
              step="any"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <CurrencySelect id="pl-currency" value={currency} onChange={setCurrency} />
        </div>

        <div className="min-w-0 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-7">
          <div
            className={`rounded-xl border p-4 ${
              result.isBreakEven
                ? 'border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900'
                : result.isProfit
                  ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                  : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
            }`}
          >
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Net {statusLabel}
            </p>
            <p data-testid="pl-net-amount" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">
              {formatMoneyFromMinor(result.netMinor, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
            <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              {statusLabel} % on Cost
            </p>
            <p data-testid="pl-percent-cost" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
              {result.percentOnCost.toFixed(2)}%
            </p>
            <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300 tabular-nums">
              On revenue: {result.percentOnRevenue.toFixed(2)}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-xs font-semibold text-slate-500">Total Cost</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatMoneyFromMinor(result.totalCostMinor, currency)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-xs font-semibold text-slate-500">Total Revenue</p>
            <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
              {formatMoneyFromMinor(result.totalRevenueMinor, currency)}
            </p>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
