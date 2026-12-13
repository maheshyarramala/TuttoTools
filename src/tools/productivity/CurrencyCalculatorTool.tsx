import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Copy, Info } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  calculateManualCurrency,
  CURRENCY_CALCULATOR_OPTIONS,
} from '../../services/productivity/productivityService';
import type { ToolWorkspaceProps } from '../../types/tool';

export const CurrencyCalculatorTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {
  const [fromCode, setFromCode] = useState('USD');
  const [toCode, setToCode] = useState('EUR');
  const [amountStr, setAmountStr] = useState('100');
  const [rateStr, setRateStr] = useState('0.92');
  const [copied, setCopied] = useState(false);

  const fromCurrency =
    CURRENCY_CALCULATOR_OPTIONS.find((c) => c.code === fromCode) ?? CURRENCY_CALCULATOR_OPTIONS[0];
  const toCurrency =
    CURRENCY_CALCULATOR_OPTIONS.find((c) => c.code === toCode) ?? CURRENCY_CALCULATOR_OPTIONS[1];

  const calc = useMemo(() => {
    const amount = Number(amountStr);
    const rate = Number(rateStr);
    return calculateManualCurrency(amount, rate);
  }, [amountStr, rateStr]);

  const handleSwap = () => {
    setFromCode(toCode);
    setToCode(fromCode);
    const parsedRate = Number(rateStr);
    if (Number.isFinite(parsedRate) && parsedRate > 0) {
      setRateStr((1 / parsedRate).toFixed(6).replace(/\.?0+$/, ''));
    }
  };

  const handleCopy = async () => {
    if (!calc.valid) return;
    const formatted = `${calc.converted.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    })} ${toCode}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleReset = () => {
    setFromCode('USD');
    setToCode('EUR');
    setAmountStr('100');
    setRateStr('0.92');
  };

  return (
    <ToolWorkspace tool={tool} onReset={handleReset}>
      <div className="space-y-6">
        {/* Honest Manual Rate Notice */}
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/20 p-3.5 flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
          <p>
            <strong>Offline Manual-Rate Mode:</strong> TuttoTools runs 100% locally in your browser
            with no external FX API calls and never displays fabricated live market rates. Enter the
            exact exchange rate from your bank, card, or financial provider below.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-3 items-end">
              <div>
                <label
                  htmlFor="curr-from"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  From Currency
                </label>
                <select
                  id="curr-from"
                  value={fromCode}
                  onChange={(e) => setFromCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {CURRENCY_CALCULATOR_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label="Swap currencies and invert rate"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label
                  htmlFor="curr-to"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  To Currency
                </label>
                <select
                  id="curr-to"
                  value={toCode}
                  onChange={(e) => setToCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
                >
                  {CURRENCY_CALCULATOR_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="curr-amount"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Amount ({fromCode})
                </label>
                <input
                  id="curr-amount"
                  type="number"
                  min={0}
                  step="any"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-base font-mono font-semibold text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="curr-rate"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1"
                >
                  Custom Exchange Rate (1 {fromCode} = ? {toCode})
                </label>
                <input
                  id="curr-rate"
                  type="number"
                  min={0}
                  step="any"
                  value={rateStr}
                  onChange={(e) => setRateStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2.5 text-base font-mono font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {calc.valid ? (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Converted Amount
                  </span>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="text-2xl sm:text-3xl font-mono font-bold text-slate-900 dark:text-white">
                  {toCurrency.symbol}
                  {calc.converted.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 4,
                  })}{' '}
                  <span className="text-base font-semibold text-slate-500 dark:text-slate-400">
                    {toCode}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Inverse rate: 1 {toCode} ={' '}
                  <span className="font-mono font-semibold">{calc.inverseRate.toFixed(6)}</span>{' '}
                  {fromCode}
                </p>
              </div>
            ) : (
              <div
                role="alert"
                className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300"
              >
                {calc.error}
              </div>
            )}
          </div>

          {/* Quick Reference Table */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Quick Reference Table ({fromCode} → {toCode})
            </h3>
            <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="text-left font-semibold px-3 py-2">{fromCode}</th>
                    <th className="text-right font-semibold px-3 py-2">{toCode}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {calc.referenceRows.map((row) => (
                    <tr key={row.source} className="bg-white dark:bg-slate-900">
                      <td className="px-3 py-2 font-mono text-slate-700 dark:text-slate-300">
                        {fromCurrency.symbol}
                        {row.source.toLocaleString('en-US')}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-right text-slate-900 dark:text-white">
                        {toCurrency.symbol}
                        {row.target.toLocaleString('en-US', {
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
        </div>
      </div>
    </ToolWorkspace>
  );
};

export default CurrencyCalculatorTool;
