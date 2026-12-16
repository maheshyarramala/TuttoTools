import { Plus, Trash2 } from 'lucide-react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { useMemo, useState } from 'react';
import {
  BusinessDisclaimerBanner,
  CurrencySelect,
} from '../../components/business/BusinessDocShared';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  formatMoneyFromMinor,
  type CurrencyCode,
} from '../../services/business/moneyMath';
import {
  calcStockAverage,
  calcStockCagr,
  calcStockPositionSize,
  calcStockTradePnl,
  type StockTranche,
} from '../../services/calculators/investmentCalculators';
import type { ToolDefinition } from '../../types/tool';

type StockMode = 'average' | 'pnl' | 'cagr' | 'position';

const INITIAL_TRANCHES: StockTranche[] = [
  { id: 't-1', shares: 100, buyPrice: 250 },
  { id: 't-2', shares: 150, buyPrice: 210 },
];

export default function StockMarketCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<StockMode>('average');
  const [currency, setCurrency] = useState<CurrencyCode>('INR');

  // 1. Stock Average Price state
  const [tranches, setTranches] = useState<StockTranche[]>(INITIAL_TRANCHES);
  const [targetOrCurrentPrice, setTargetOrCurrentPrice] = useState('240');

  // 2. Trade P&L + Brokerage state
  const [buyPrice, setBuyPrice] = useState('500');
  const [sellPrice, setSellPrice] = useState('585');
  const [quantity, setQuantity] = useState('100');
  const [brokerageMode, setBrokerageMode] = useState<'percent' | 'flat-per-order'>('flat-per-order');
  const [brokerageValue, setBrokerageValue] = useState('20');
  const [taxesPercent, setTaxesPercent] = useState('0.12');

  // 3. CAGR state
  const [initialValue, setInitialValue] = useState('100000');
  const [finalValue, setFinalValue] = useState('245000');
  const [cagrYears, setCagrYears] = useState('5');

  // 4. Position Sizing state
  const [capital, setCapital] = useState('500000');
  const [riskPercent, setRiskPercent] = useState('1.5');
  const [entryPrice, setEntryPrice] = useState('420');
  const [stopLossPrice, setStopLossPrice] = useState('395');
  const [targetPrice, setTargetPrice] = useState('485');

  const avgResult = useMemo(
    () => calcStockAverage(tranches, Number(targetOrCurrentPrice) || undefined),
    [tranches, targetOrCurrentPrice],
  );

  const pnlResult = useMemo(
    () =>
      calcStockTradePnl({
        buyPrice: Number(buyPrice) || 0,
        sellPrice: Number(sellPrice) || 0,
        quantity: Number(quantity) || 0,
        brokerageMode,
        brokerageValue: Number(brokerageValue) || 0,
        taxesPercent: Number(taxesPercent) || 0,
      }),
    [buyPrice, sellPrice, quantity, brokerageMode, brokerageValue, taxesPercent],
  );

  const cagrResult = useMemo(
    () =>
      calcStockCagr({
        initialValue: Number(initialValue) || 0,
        finalValue: Number(finalValue) || 0,
        years: Number(cagrYears) || 0,
      }),
    [initialValue, finalValue, cagrYears],
  );

  const positionResult = useMemo(
    () =>
      calcStockPositionSize({
        capital: Number(capital) || 0,
        riskPercent: Number(riskPercent) || 0,
        entryPrice: Number(entryPrice) || 0,
        stopLossPrice: Number(stopLossPrice) || 0,
        targetPrice: Number(targetPrice) || 0,
      }),
    [capital, riskPercent, entryPrice, stopLossPrice, targetPrice],
  );

  const handleAddTranche = () => {
    setTranches((prev) => [
      ...prev,
      { id: `t-${Date.now()}-${prev.length}`, shares: 50, buyPrice: 200 },
    ]);
  };

  const handleUpdateTranche = (id: string, field: 'shares' | 'buyPrice', value: number) => {
    setTranches((prev) =>
      prev.map((t) => (t.id === id ? { ...t, [field]: value } : t)),
    );
  };

  const handleRemoveTranche = (id: string) => {
    if (tranches.length <= 1) return;
    setTranches((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setMode('average');
        setCurrency('INR');
        setTranches(INITIAL_TRANCHES);
        setTargetOrCurrentPrice('240');
        setBuyPrice('500');
        setSellPrice('585');
        setQuantity('100');
        setBrokerageMode('flat-per-order');
        setBrokerageValue('20');
        setTaxesPercent('0.12');
        setInitialValue('100000');
        setFinalValue('245000');
        setCagrYears('5');
        setCapital('500000');
        setRiskPercent('1.5');
        setEntryPrice('420');
        setStopLossPrice('395');
        setTargetPrice('485');
      }}
    >
      <div className="space-y-4">
        {/* Unified Compact Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <div className="inline-flex flex-wrap rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-800 dark:bg-slate-950">
            {(
              [
                { id: 'average', label: 'Stock Average Price' },
                { id: 'pnl', label: 'Profit / Loss & Brokerage' },
                { id: 'cagr', label: 'CAGR & Doubling' },
                { id: 'position', label: 'Position Sizing & R:R' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={mode === tab.id}
                onClick={() => setMode(tab.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                  mode === tab.id
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="w-40">
            <CurrencySelect id="stock-currency" value={currency} onChange={setCurrency} />
          </div>
        </div>

        {/* Mode 1: Stock Average Price */}
        {mode === 'average' && (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <div className="min-w-0 space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Buy Tranches (Scale In)
                </h2>
                <button
                  type="button"
                  onClick={handleAddTranche}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Buy Tranche
                </button>
              </div>

              <div className="space-y-2">
                {tranches.map((tranche, idx) => (
                  <div
                    key={tranche.id}
                    className="grid grid-cols-1 items-end gap-2.5 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="sm:col-span-2">
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                        Buy #{idx + 1}
                      </span>
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Quantity (Shares)
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={tranche.shares}
                          onChange={(e) =>
                            handleUpdateTranche(tranche.id, 'shares', Number(e.target.value) || 0)
                          }
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </label>
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                        Buy Price / Share
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={tranche.buyPrice}
                          onChange={(e) =>
                            handleUpdateTranche(tranche.id, 'buyPrice', Number(e.target.value) || 0)
                          }
                          className="mt-1 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-xs tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </label>
                    </div>
                    <div className="flex justify-end sm:col-span-2">
                      <button
                        type="button"
                        disabled={tranches.length <= 1}
                        onClick={() => handleRemoveTranche(tranche.id)}
                        aria-label={`Remove tranche ${idx + 1}`}
                        className="rounded-lg p-2 text-rose-500 hover:bg-rose-50 disabled:opacity-30 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-1">
                <label htmlFor="stock-target-price" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Current / Target Market Price (Optional P&amp;L Preview)
                </label>
                <input
                  id="stock-target-price"
                  type="number"
                  min="0"
                  step="0.5"
                  value={targetOrCurrentPrice}
                  onChange={(e) => setTargetOrCurrentPrice(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="min-w-0 lg:col-span-6">
              {avgResult.valid && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Weighted Average Price</p>
                    <p data-testid="stock-avg-price" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                      {avgResult.averagePrice.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">
                      Across {avgResult.totalShares} total shares
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-slate-500">Total Capital Invested</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyFromMinor(avgResult.totalInvestedMinor, currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">Cost basis</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-slate-500">Value at Target Price</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyFromMinor(avgResult.currentValueMinor, currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">At {targetOrCurrentPrice || avgResult.averagePrice}/share</p>
                  </div>
                  <div
                    className={`rounded-xl border p-4 ${
                      avgResult.unrealizedPnlMinor >= 0
                        ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                        : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Unrealized P&amp;L</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {avgResult.unrealizedPnlMinor >= 0 ? '+' : ''}
                      {formatMoneyFromMinor(avgResult.unrealizedPnlMinor, currency)}
                    </p>
                    <p className="text-[11px] font-semibold tabular-nums">
                      {avgResult.unrealizedPnlPercent >= 0 ? '+' : ''}
                      {avgResult.unrealizedPnlPercent}%
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mode 2: Trade P&L + Brokerage */}
        {mode === 'pnl' && (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <div className="min-w-0 grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
              <div>
                <label htmlFor="stock-buy-price" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Buy Price
                </label>
                <input
                  id="stock-buy-price"
                  type="number"
                  min="0"
                  step="0.5"
                  value={buyPrice}
                  onChange={(e) => setBuyPrice(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="stock-sell-price" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Sell Price
                </label>
                <input
                  id="stock-sell-price"
                  type="number"
                  min="0"
                  step="0.5"
                  value={sellPrice}
                  onChange={(e) => setSellPrice(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="stock-qty" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Quantity (Shares)
                </label>
                <input
                  id="stock-qty"
                  type="number"
                  min="1"
                  step="1"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="stock-brokerage-mode" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Brokerage Model
                </label>
                <select
                  id="stock-brokerage-mode"
                  value={brokerageMode}
                  onChange={(e) => setBrokerageMode(e.target.value as 'percent' | 'flat-per-order')}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="flat-per-order">Flat Fee per Order</option>
                  <option value="percent">% of Turnover</option>
                </select>
              </div>
              <div>
                <label htmlFor="stock-brokerage-val" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {brokerageMode === 'flat-per-order' ? 'Flat Brokerage / Order' : 'Brokerage (%)'}
                </label>
                <input
                  id="stock-brokerage-val"
                  type="number"
                  min="0"
                  step="0.05"
                  value={brokerageValue}
                  onChange={(e) => setBrokerageValue(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="stock-taxes-pct" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  STT / Exchange Taxes (%)
                </label>
                <input
                  id="stock-taxes-pct"
                  type="number"
                  min="0"
                  step="0.01"
                  value={taxesPercent}
                  onChange={(e) => setTaxesPercent(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="min-w-0 lg:col-span-7">
              {pnlResult.valid && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div
                    className={`rounded-xl border p-4 ${
                      pnlResult.netPnlMinor >= 0
                        ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                        : 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Net Profit / Loss</p>
                    <p data-testid="stock-net-pnl" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-slate-950 dark:text-white">
                      {pnlResult.netPnlMinor >= 0 ? '+' : ''}
                      {formatMoneyFromMinor(pnlResult.netPnlMinor, currency)}
                    </p>
                    <p className="text-[11px] font-semibold tabular-nums">Net ROI: {pnlResult.netRoiPercent}%</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-slate-500">Gross P&amp;L</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {formatMoneyFromMinor(pnlResult.grossPnlMinor, currency)}
                    </p>
                    <p className="text-[11px] text-slate-500">Before fees &amp; taxes</p>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                    <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Total Charges</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-950 dark:text-amber-100">
                      {formatMoneyFromMinor(pnlResult.totalChargesMinor, currency)}
                    </p>
                    <p className="text-[11px] text-amber-800/80 dark:text-amber-300">
                      Brokerage {formatMoneyFromMinor(pnlResult.brokerageMinor, currency)} + Taxes {formatMoneyFromMinor(pnlResult.taxesChargesMinor, currency)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Breakeven Sell Price</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-indigo-950 dark:text-white">
                      {pnlResult.breakevenSellPrice.toFixed(2)}
                    </p>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">Per share to cover all charges</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mode 3: CAGR */}
        {mode === 'cagr' && (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <div className="min-w-0 space-y-3.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
              <div>
                <label htmlFor="cagr-initial" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Initial Investment / Price
                </label>
                <input
                  id="cagr-initial"
                  type="number"
                  min="0"
                  step="100"
                  value={initialValue}
                  onChange={(e) => setInitialValue(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="cagr-final" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Final Portfolio Value / Price
                </label>
                <input
                  id="cagr-final"
                  type="number"
                  min="0"
                  step="100"
                  value={finalValue}
                  onChange={(e) => setFinalValue(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="cagr-years" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Holding Period (Years)
                </label>
                <input
                  id="cagr-years"
                  type="number"
                  min="0.1"
                  max="100"
                  step="0.5"
                  value={cagrYears}
                  onChange={(e) => setCagrYears(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="min-w-0 lg:col-span-7">
              {cagrResult.valid ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Annualized CAGR</p>
                    <p data-testid="stock-cagr-percent" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                      {cagrResult.cagrPercent}%
                    </p>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">Compound Annual Growth Rate</p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Absolute Gain</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-950 dark:text-emerald-100">
                      {formatMoneyFromMinor(cagrResult.netGainMinor, currency)}
                    </p>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300 tabular-nums">
                      {cagrResult.absoluteReturnPercent >= 0 ? '+' : ''}
                      {cagrResult.absoluteReturnPercent}% total return
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-slate-500">Rule-of-72 Doubling Time</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {cagrResult.doublingYears !== null ? `${cagrResult.doublingYears} yrs` : '—'}
                    </p>
                    <p className="text-[11px] text-slate-500">Estimated years to 2× at this CAGR</p>
                  </div>
                </div>
              ) : (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  {cagrResult.error}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mode 4: Position Sizing & Risk-Reward */}
        {mode === 'position' && (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <div className="min-w-0 grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
              <div className="sm:col-span-2">
                <label htmlFor="pos-capital" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Account Capital
                </label>
                <input
                  id="pos-capital"
                  type="number"
                  min="0"
                  step="5000"
                  value={capital}
                  onChange={(e) => setCapital(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="pos-risk" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Risk per Trade (%)
                </label>
                <input
                  id="pos-risk"
                  type="number"
                  min="0.1"
                  max="100"
                  step="0.25"
                  value={riskPercent}
                  onChange={(e) => setRiskPercent(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="pos-entry" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Entry Price
                </label>
                <input
                  id="pos-entry"
                  type="number"
                  min="0"
                  step="0.5"
                  value={entryPrice}
                  onChange={(e) => setEntryPrice(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="pos-stop" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Stop-Loss Price
                </label>
                <input
                  id="pos-stop"
                  type="number"
                  min="0"
                  step="0.5"
                  value={stopLossPrice}
                  onChange={(e) => setStopLossPrice(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="pos-target" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Target Price
                </label>
                <input
                  id="pos-target"
                  type="number"
                  min="0"
                  step="0.5"
                  value={targetPrice}
                  onChange={(e) => setTargetPrice(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="min-w-0 lg:col-span-7">
              {positionResult.valid ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                    <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">Recommended Shares</p>
                    <p data-testid="pos-recommended-shares" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                      {positionResult.recommendedShares}
                    </p>
                    <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300">
                      Position size: {formatMoneyFromMinor(positionResult.positionValueMinor, currency)} ({positionResult.capitalAllocatedPercent}% of capital)
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900/60 dark:bg-rose-950/30">
                    <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">Max Risk Amount</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-rose-950 dark:text-rose-100">
                      {formatMoneyFromMinor(positionResult.maxRiskMinor, currency)}
                    </p>
                    <p className="text-[11px] text-rose-700/80 dark:text-rose-300 tabular-nums">
                      Risk/share: {positionResult.riskPerShare.toFixed(2)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Potential Target Profit</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-950 dark:text-emerald-100">
                      {formatMoneyFromMinor(positionResult.potentialProfitMinor, currency)}
                    </p>
                    <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300">If target {targetPrice} is hit</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <p className="text-xs font-semibold text-slate-500">Risk : Reward Ratio</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      1 : {positionResult.riskRewardRatio}
                    </p>
                    <p className="text-[11px] text-slate-500">Higher than 1:2 is generally preferred</p>
                  </div>
                </div>
              ) : (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  {positionResult.error}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Save or print this calculation report
          </span>
          <CalculatorPdfExportButton
            title="Stock Market Calculation Report"
            fileName="stock-market-calculation.pdf"
            disabled={!(mode === 'average' ? avgResult.valid : mode === 'pnl' ? pnlResult.valid : mode === 'cagr' ? cagrResult.valid : positionResult.valid)}
            lines={
              mode === 'average'
                ? [
                    'Calculation: Weighted stock average price',
                    'Currency: ' + currency,
                    'Total shares: ' + avgResult.totalShares,
                    'Total invested: ' + formatMoneyFromMinor(avgResult.totalInvestedMinor, currency),
                    'Average buy price: ' + avgResult.averagePrice,
                    'Reference price: ' + targetOrCurrentPrice,
                    'Reference market value: ' + formatMoneyFromMinor(avgResult.currentValueMinor, currency),
                    'Unrealized profit / loss: ' + formatMoneyFromMinor(avgResult.unrealizedPnlMinor, currency),
                    'Unrealized return: ' + avgResult.unrealizedPnlPercent + '%',
                    'Buy tranches: ' + tranches.length,
                  ]
                : mode === 'pnl'
                  ? [
                      'Calculation: Trade profit / loss',
                      'Buy price: ' + buyPrice,
                      'Sell price: ' + sellPrice,
                      'Quantity: ' + quantity,
                      'Brokerage mode: ' + brokerageMode,
                      'Brokerage input: ' + brokerageValue,
                      'Other charges: ' + taxesPercent + '%',
                      'Gross profit / loss: ' + formatMoneyFromMinor(pnlResult.grossPnlMinor, currency),
                      'Total brokerage and charges: ' + formatMoneyFromMinor(pnlResult.totalChargesMinor, currency),
                      'Net profit / loss: ' + formatMoneyFromMinor(pnlResult.netPnlMinor, currency),
                      'Net ROI: ' + pnlResult.netRoiPercent + '%',
                      'Breakeven sell price: ' + pnlResult.breakevenSellPrice,
                    ]
                  : mode === 'cagr'
                    ? [
                        'Calculation: CAGR and doubling time',
                        'Initial value: ' + initialValue + ' ' + currency,
                        'Final value: ' + finalValue + ' ' + currency,
                        'Duration: ' + cagrYears + ' years',
                        'CAGR: ' + cagrResult.cagrPercent + '%',
                        'Absolute return: ' + cagrResult.absoluteReturnPercent + '%',
                        'Net gain: ' + formatMoneyFromMinor(cagrResult.netGainMinor, currency),
                        'Estimated doubling time: ' + (cagrResult.doublingYears ?? 'Not applicable') + ' years',
                      ]
                    : [
                        'Calculation: Position sizing and risk / reward',
                        'Available capital: ' + capital + ' ' + currency,
                        'Risk allocation: ' + riskPercent + '%',
                        'Entry price: ' + entryPrice,
                        'Stop-loss price: ' + stopLossPrice,
                        'Target price: ' + targetPrice,
                        'Recommended shares: ' + positionResult.recommendedShares,
                        'Position value: ' + formatMoneyFromMinor(positionResult.positionValueMinor, currency),
                        'Maximum risk: ' + formatMoneyFromMinor(positionResult.maxRiskMinor, currency),
                        'Potential target profit: ' + formatMoneyFromMinor(positionResult.potentialProfitMinor, currency),
                        'Risk / reward ratio: 1 : ' + positionResult.riskRewardRatio,
                      ]
            }
          />
        </div>

        <BusinessDisclaimerBanner text="100% browser-local stock market math toolkit for educational and planning use only — not financial advice and does not fetch live market quotes. Verify exchange levies and broker fee schedules on your broker contract note." />
      </div>
    </ToolWorkspace>
  );
}
