import { ArrowLeftRight, Info, RotateCcw } from 'lucide-react';
import { CalculatorPdfExportButton } from '../../components/engine/CalculatorPdfExportButton';
import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  calcForexConversion,
  FX_CURRENCIES,
  FX_CURRENCY_MAP,
  getCrossRate,
} from '../../services/calculators/investmentCalculators';
import type { ToolDefinition } from '../../types/tool';

const COMPARISON_CODES = ['USD', 'INR', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD', 'JPY'];

export default function MultiCurrencyForexCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [amount, setAmount] = useState('1000');
  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState('INR');
  const [customRateOverride, setCustomRateOverride] = useState('');
  const [bankMarkupPercent, setBankMarkupPercent] = useState('2.5');
  const [flatFeeInSource, setFlatFeeInSource] = useState('0');

  const referenceRate = useMemo(() => getCrossRate(fromCode, toCode), [fromCode, toCode]);
  const activeMidRate = useMemo(() => {
    const parsed = Number(customRateOverride);
    return customRateOverride.trim() !== '' && Number.isFinite(parsed) && parsed > 0
      ? parsed
      : referenceRate;
  }, [customRateOverride, referenceRate]);

  const conversion = useMemo(
    () =>
      calcForexConversion({
        amount: Number(amount) || 0,
        midMarketRate: activeMidRate,
        bankMarkupPercent: Number(bankMarkupPercent) || 0,
        flatFeeInSource: Number(flatFeeInSource) || 0,
      }),
    [amount, activeMidRate, bankMarkupPercent, flatFeeInSource],
  );

  const comparisonRows = useMemo(() => {
    const amt = Math.max(0, Number(amount) || 0);
    const markup = Math.max(0, Number(bankMarkupPercent) || 0);
    return COMPARISON_CODES.filter((code) => code !== fromCode).map((code) => {
      const rate = getCrossRate(fromCode, code);
      const midVal = amt * rate;
      const bankVal = midVal * (1 - markup / 100);
      return {
        currency: FX_CURRENCY_MAP[code],
        rate,
        midVal,
        bankVal,
      };
    });
  }, [amount, fromCode, bankMarkupPercent]);

  const fromMeta = FX_CURRENCY_MAP[fromCode] ?? FX_CURRENCIES[0];
  const toMeta = FX_CURRENCY_MAP[toCode] ?? FX_CURRENCIES[1];

  const handleSwap = () => {
    setFromCode(toCode);
    setToCode(fromCode);
    setCustomRateOverride('');
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setAmount('1000');
        setFromCode('USD');
        setToCode('INR');
        setCustomRateOverride('');
        setBankMarkupPercent('2.5');
        setFlatFeeInSource('0');
      }}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left: Converter & Fee Inputs */}
          <div className="min-w-0 space-y-3.5 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70 lg:col-span-5">
            <div>
              <label htmlFor="fx-amount" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Amount ({fromCode})
              </label>
              <input
                id="fx-amount"
                type="number"
                min="0"
                step="10"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <div className="min-w-0">
                <label htmlFor="fx-from" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  From
                </label>
                <select
                  id="fx-from"
                  value={fromCode}
                  onChange={(e) => {
                    setFromCode(e.target.value);
                    setCustomRateOverride('');
                  }}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {FX_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleSwap}
                aria-label="Swap currencies"
                className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>

              <div className="min-w-0">
                <label htmlFor="fx-to" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  To
                </label>
                <select
                  id="fx-to"
                  value={toCode}
                  onChange={(e) => {
                    setToCode(e.target.value);
                    setCustomRateOverride('');
                  }}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {FX_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-3 dark:border-slate-800">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="fx-custom-rate" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Custom Rate (1 {fromCode} = ? {toCode})
                  </label>
                  {customRateOverride && (
                    <button
                      type="button"
                      onClick={() => setCustomRateOverride('')}
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                </div>
                <input
                  id="fx-custom-rate"
                  type="number"
                  min="0"
                  step="0.0001"
                  placeholder={referenceRate.toFixed(4)}
                  value={customRateOverride}
                  onChange={(e) => setCustomRateOverride(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label htmlFor="fx-markup" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Bank / Card Forex Markup (%)
                </label>
                <div className="mt-1 flex items-center gap-1.5">
                  <input
                    id="fx-markup"
                    type="number"
                    min="0"
                    max="25"
                    step="0.25"
                    value={bankMarkupPercent}
                    onChange={(e) => setBankMarkupPercent(e.target.value)}
                    className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  {(['0', '1.5', '3.5'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBankMarkupPercent(preset)}
                      className="min-h-[38px] shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-2 font-mono text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="fx-flat-fee" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Flat Transfer Fee ({fromCode})
                </label>
                <input
                  id="fx-flat-fee"
                  type="number"
                  min="0"
                  step="1"
                  value={flatFeeInSource}
                  onChange={(e) => setFlatFeeInSource(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Right: KPIs & Multi-Currency Quick Board */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            {conversion.valid && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    Mid-Market Converted ({toCode})
                  </p>
                  <p data-testid="fx-mid-converted" className="mt-1 font-mono text-xl font-extrabold tabular-nums text-indigo-950 dark:text-white">
                    {toMeta.symbol}
                    {conversion.midMarketConverted.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-indigo-700/80 dark:text-indigo-300">
                    1 {fromCode} = {conversion.midMarketRate} {toCode}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Net After Markup
                  </p>
                  <p data-testid="fx-net-received" className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-950 dark:text-emerald-100">
                    {toMeta.symbol}
                    {conversion.netReceived.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-emerald-700/80 dark:text-emerald-300">
                    Effective: {conversion.effectiveRate} {toCode}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
                  <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                    Spread &amp; Fee Cost
                  </p>
                  <p data-testid="fx-markup-loss" className="mt-1 font-mono text-xl font-bold tabular-nums text-amber-950 dark:text-amber-100">
                    {toMeta.symbol}
                    {conversion.markupLossInTarget.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-[11px] tabular-nums text-amber-800/80 dark:text-amber-300">
                    Total impact: {conversion.totalCostPercent}%
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Multi-Currency Quick Board ({fromMeta.symbol}
                  {(Number(amount) || 0).toLocaleString()} {fromCode})
                </h2>
                <span className="text-[11px] text-slate-500">
                  Mid-market vs. {bankMarkupPercent}% markup
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
                  <thead className="bg-slate-50 text-[10px] uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                    <tr className="border-b border-slate-200 dark:border-slate-800">
                      <th className="py-2 pr-2">Currency</th>
                      <th className="py-2 px-2 text-right">Ref Rate (1 {fromCode})</th>
                      <th className="py-2 px-2 text-right">Mid-Market Value</th>
                      <th className="py-2 pl-2 text-right">After {bankMarkupPercent}% Markup</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {comparisonRows.map((row) => (
                      <tr key={row.currency.code}>
                        <td className="py-2 pr-2 font-sans font-semibold text-slate-800 dark:text-slate-200">
                          {row.currency.code}{' '}
                          <span className="font-normal text-slate-500">— {row.currency.name}</span>
                        </td>
                        <td className="py-2 px-2 text-right text-slate-600 dark:text-slate-400">
                          {row.rate.toFixed(4)}
                        </td>
                        <td className="py-2 px-2 text-right font-semibold text-slate-900 dark:text-slate-100">
                          {row.currency.symbol}
                          {row.midVal.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="py-2 pl-2 text-right text-emerald-700 dark:text-emerald-300">
                          {row.currency.symbol}
                          {row.bankVal.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Save or print this forex breakdown
              </span>
              <CalculatorPdfExportButton
                title="Currency Conversion & Forex Fee Report"
                fileName="currency-forex-conversion.pdf"
                disabled={!conversion.valid}
                lines={[
                  'Amount: ' + amount + ' ' + fromCode,
                  'From currency: ' + fromCode + ' (' + fromMeta.name + ')',
                  'To currency: ' + toCode + ' (' + toMeta.name + ')',
                  'Exchange rate used: ' + activeMidRate,
                  'Rate source: ' + (customRateOverride.trim() ? 'Custom rate entered by user' : 'Offline approximate reference rate'),
                  'Bank / card markup: ' + bankMarkupPercent + '%',
                  'Flat transfer fee: ' + flatFeeInSource + ' ' + fromCode,
                  'Mid-market converted value: ' + conversion.midMarketConverted.toFixed(2) + ' ' + toCode,
                  'Net received after fees: ' + conversion.netReceived.toFixed(2) + ' ' + toCode,
                  'Effective exchange rate: ' + conversion.effectiveRate,
                  'Estimated total fee impact: ' + conversion.markupLossInTarget.toFixed(2) + ' ' + toCode,
                  'Total cost percentage: ' + conversion.totalCostPercent + '%',
                  '## Multi-currency comparison',
                  ...comparisonRows.map(
                    (row) =>
                      row.currency.code +
                      ' | rate ' +
                      row.rate.toFixed(4) +
                      ' | mid ' +
                      row.midVal.toFixed(2) +
                      ' | after markup ' +
                      row.bankVal.toFixed(2),
                  ),
                ]}
              />
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <p>
            <strong>Offline Editable Reference Rates:</strong> TuttoTools runs 100% locally in your browser without external exchange-rate API calls. Built-in reference rates are approximate baselines — enter your bank or live market rate in the <em>Custom Rate</em> box for exact quotes.
          </p>
        </div>
      </div>
    </ToolWorkspace>
  );
}
