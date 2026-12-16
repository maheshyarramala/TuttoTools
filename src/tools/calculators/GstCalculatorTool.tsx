import { Download, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CurrencySelect } from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatMoneyFromMinor,
  fromMinorUnits,
  type CurrencyCode,
} from '../../services/business/moneyMath';
import {
  calcIndianGst,
  calcMultiItemGstBreakdown,
  type GstCalculationMode,
  type GstSupplyType,
  type MultiItemGstInput,
} from '../../services/calculators/financialCalculators';
import { serializeCsv } from '../../services/data/csvCoreService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

const GST_SLABS = [0, 5, 12, 18, 28];

const INITIAL_MULTI_ITEMS: MultiItemGstInput[] = [
  { id: 'item-1', label: 'Essential Supplies (5%)', amount: 4000, ratePercent: 5 },
  { id: 'item-2', label: 'Software & Services (18%)', amount: 12000, ratePercent: 18 },
  { id: 'item-3', label: 'Premium Hardware (28%)', amount: 6000, ratePercent: 28 },
];

export default function GstCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [viewMode, setViewMode] = useState<'single' | 'multi'>('single');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [amount, setAmount] = useState('10000');
  const [rate, setRate] = useState('18');
  const [mode, setMode] = useState<GstCalculationMode>('exclusive');
  const [supplyType, setSupplyType] = useState<GstSupplyType>('intra-state');
  const [multiItems, setMultiItems] = useState<MultiItemGstInput[]>(INITIAL_MULTI_ITEMS);

  const result = useMemo(
    () =>
      calcIndianGst({
        amount: Number(amount) || 0,
        ratePercent: Number(rate) || 0,
        mode,
        supplyType,
      }),
    [amount, rate, mode, supplyType],
  );

  const multiResult = useMemo(
    () => calcMultiItemGstBreakdown(multiItems, mode, supplyType),
    [multiItems, mode, supplyType],
  );

  const exportMultiCsv = () => {
    const csv = serializeCsv(
      ['Item', 'Rate (%)', 'Taxable Base', 'CGST', 'SGST', 'IGST', 'Total'],
      multiResult.items.map((item) => [
        item.label,
        String(item.ratePercent),
        fromMinorUnits(item.baseAmountMinor).toFixed(2),
        fromMinorUnits(item.cgstMinor).toFixed(2),
        fromMinorUnits(item.sgstMinor).toFixed(2),
        fromMinorUnits(item.igstMinor).toFixed(2),
        fromMinorUnits(item.totalAmountMinor).toFixed(2),
      ]),
    );
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'gst-multi-item-breakdown.csv');
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setViewMode('single');
        setCurrency('INR');
        setAmount('10000');
        setRate('18');
        setMode('exclusive');
        setSupplyType('intra-state');
        setMultiItems(INITIAL_MULTI_ITEMS);
      }}
    >
      <div className="space-y-4">
        {/* Unified Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center gap-2">
            <div role="tablist" aria-label="GST calculator mode" className="inline-flex flex-wrap gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'single'}
                onClick={() => setViewMode('single')}
                className={`min-h-[30px] rounded-md px-2.5 text-xs font-semibold transition ${
                  viewMode === 'single'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Single Amount
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'multi'}
                onClick={() => setViewMode('multi')}
                className={`min-h-[30px] rounded-md px-2.5 text-xs font-semibold transition ${
                  viewMode === 'multi'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                Multi-Item Slab Breakdown
              </button>
            </div>

            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setSupplyType('intra-state')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  supplyType === 'intra-state'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Intra-state (CGST + SGST)
              </button>
              <button
                type="button"
                onClick={() => setSupplyType('inter-state')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  supplyType === 'inter-state'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Inter-state (IGST)
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {viewMode === 'multi' && (
              <button
                type="button"
                onClick={exportMultiCsv}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                Export Breakdown CSV
              </button>
            )}
            <div className="w-36">
              <CurrencySelect id={viewMode === 'single' ? 'gst-currency' : 'gst-multi-currency'} value={currency} onChange={setCurrency} />
            </div>
          </div>
        </div>

        {viewMode === 'single' ? (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            {/* Left: Single Amount Inputs */}
            <div className="min-w-0 space-y-3.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
              <div>
                <label htmlFor="gst-amount" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {mode === 'exclusive' ? 'Base Amount (Excl. GST)' : 'Total Amount (Incl. GST)'}
                </label>
                <input
                  id="gst-amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="gst-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    GST Rate (%)
                  </label>
                  <input
                    id="gst-rate"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label htmlFor="gst-mode" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Calculation Mode
                  </label>
                  <select
                    id="gst-mode"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as GstCalculationMode)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="exclusive">Add GST (Exclusive)</option>
                    <option value="inclusive">Remove GST (Inclusive)</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <span className="mb-2 block text-xs font-semibold text-slate-500">Indian GST Slabs</span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {GST_SLABS.map((slab) => (
                    <button
                      key={slab}
                      type="button"
                      onClick={() => setRate(String(slab))}
                      className={`min-h-[32px] rounded-lg border px-2.5 font-mono text-xs font-semibold transition ${
                        Number(rate) === slab
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {slab}%
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Tax KPIs & Formula */}
            <div className="min-w-0 space-y-3 lg:col-span-7">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    Final Total (Incl. GST)
                  </p>
                  <p data-testid="gst-total-amount" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                    {formatMoneyFromMinor(result.totalAmountMinor, currency)}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Total GST ({result.ratePercent}%)
                  </p>
                  <p data-testid="gst-tax-amount" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-amber-950 dark:text-amber-100">
                    {formatMoneyFromMinor(result.gstAmountMinor, currency)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <p className="text-xs font-semibold text-slate-500">Taxable Base Amount</p>
                  <p data-testid="gst-base-amount" className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {formatMoneyFromMinor(result.baseAmountMinor, currency)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  {supplyType === 'intra-state' ? (
                    <>
                      <p className="text-xs font-semibold text-slate-500">
                        CGST ({result.ratePercent / 2}%) + SGST ({result.ratePercent / 2}%)
                      </p>
                      <p data-testid="gst-split-amount" className="mt-1 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatMoneyFromMinor(result.cgstMinor, currency)} +{' '}
                        {formatMoneyFromMinor(result.sgstMinor, currency)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs font-semibold text-slate-500">IGST ({result.ratePercent}%)</p>
                      <p data-testid="gst-split-amount" className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-white">
                        {formatMoneyFromMinor(result.igstMinor, currency)}
                      </p>
                    </>
                  )}
                </div>
              </div>

              <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 font-mono text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300">
                Formula: {result.formula}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            {/* Left: Line Items & Mode */}
            <div className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-6">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <label htmlFor="gst-multi-mode" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Calculation Mode
                  </label>
                  <select
                    id="gst-multi-mode"
                    value={mode}
                    onChange={(e) => setMode(e.target.value as GstCalculationMode)}
                    className="mt-1 min-h-[34px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="exclusive">Add GST (Exclusive)</option>
                    <option value="inclusive">Remove GST (Inclusive)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setMultiItems((prev) => [
                      ...prev,
                      {
                        id: `item-${Date.now()}`,
                        label: `Line Item ${prev.length + 1}`,
                        amount: 1000,
                        ratePercent: 18,
                      },
                    ])
                  }
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Item
                </button>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                {multiItems.map((item) => (
                  <div key={item.id} className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                    <input
                      aria-label="Item description"
                      type="text"
                      value={item.label}
                      onChange={(e) =>
                        setMultiItems((prev) =>
                          prev.map((row) => (row.id === item.id ? { ...row, label: e.target.value } : row)),
                        )
                      }
                      className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs sm:col-span-5 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      aria-label="Item amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.amount}
                      onChange={(e) =>
                        setMultiItems((prev) =>
                          prev.map((row) =>
                            row.id === item.id ? { ...row, amount: Math.max(0, Number(e.target.value) || 0) } : row,
                          ),
                        )
                      }
                      className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums sm:col-span-3 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <select
                      aria-label="Item GST slab"
                      value={item.ratePercent}
                      onChange={(e) =>
                        setMultiItems((prev) =>
                          prev.map((row) =>
                            row.id === item.id ? { ...row, ratePercent: Number(e.target.value) } : row,
                          ),
                        )
                      }
                      className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs sm:col-span-3 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {GST_SLABS.map((slab) => (
                        <option key={slab} value={slab}>
                          {slab}% GST
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-label="Remove item"
                      disabled={multiItems.length <= 1}
                      onClick={() => setMultiItems((prev) => prev.filter((row) => row.id !== item.id))}
                      className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 sm:col-span-1 dark:border-slate-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Summary by GST Slab */}
            <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-6">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Summary by GST Slab
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 text-[10px] uppercase text-slate-500 dark:border-slate-800">
                      <th className="py-2 pr-2">GST Slab</th>
                      <th className="py-2 px-2 text-right">Taxable Base</th>
                      <th className="py-2 px-2 text-right">GST Amount</th>
                      <th className="py-2 pl-2 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {multiResult.slabSummary.map((slab) => (
                      <tr key={slab.ratePercent}>
                        <td className="py-1.5 pr-2 font-semibold">{slab.ratePercent}%</td>
                        <td className="py-1.5 px-2 text-right">{formatMoneyFromMinor(slab.baseMinor, currency)}</td>
                        <td className="py-1.5 px-2 text-right text-amber-700 dark:text-amber-300">
                          {formatMoneyFromMinor(slab.gstMinor, currency)}
                        </td>
                        <td className="py-1.5 pl-2 text-right font-semibold">
                          {formatMoneyFromMinor(slab.totalMinor, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 font-bold dark:border-slate-700">
                      <td className="py-2 pr-2">Grand Total</td>
                      <td className="py-2 px-2 text-right">{formatMoneyFromMinor(multiResult.totalBaseMinor, currency)}</td>
                      <td className="py-2 px-2 text-right text-amber-800 dark:text-amber-200">
                        {formatMoneyFromMinor(multiResult.totalGstMinor, currency)}
                      </td>
                      <td data-testid="gst-multi-grand-total" className="py-2 pl-2 text-right text-indigo-700 dark:text-indigo-300">
                        {formatMoneyFromMinor(multiResult.grandTotalMinor, currency)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {supplyType === 'intra-state'
                  ? `Split: CGST ${formatMoneyFromMinor(multiResult.totalCgstMinor, currency)} + SGST ${formatMoneyFromMinor(multiResult.totalSgstMinor, currency)}`
                  : `IGST Total: ${formatMoneyFromMinor(multiResult.totalIgstMinor, currency)}`}
              </p>
            </div>
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
