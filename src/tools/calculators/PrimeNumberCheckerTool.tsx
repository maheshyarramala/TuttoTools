import { Check, Copy, Hash } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  analyzePrimeInteger,
  listPrimesInRange,
} from '../../services/calculators/everydayCalculators';
import type { ToolDefinition } from '../../types/tool';

type PrimeTab = 'check' | 'range';

const SAMPLE_NUMBERS = ['2', '97', '360', '7919', '104729', '2147483647'];

export default function PrimeNumberCheckerTool({ tool }: { tool: ToolDefinition }) {
  const [tab, setTab] = useState<PrimeTab>('check');
  const [inputNumber, setInputNumber] = useState('7919');
  const [rangeStart, setRangeStart] = useState('1');
  const [rangeEnd, setRangeEnd] = useState('100');
  const [copied, setCopied] = useState(false);

  const analysis = useMemo(() => analyzePrimeInteger(inputNumber), [inputNumber]);
  const rangeResult = useMemo(
    () => listPrimesInRange(Number(rangeStart), Number(rangeEnd)),
    [rangeStart, rangeEnd],
  );

  const handleCopyRange = async () => {
    if (!rangeResult.valid || rangeResult.primes.length === 0) return;
    try {
      await navigator.clipboard.writeText(rangeResult.primes.join(', '));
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
        setTab('check');
        setInputNumber('7919');
        setRangeStart('1');
        setRangeEnd('100');
      }}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div
            role="tablist"
            aria-label="Prime tool mode"
            className="inline-flex rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'check'}
              onClick={() => setTab('check')}
              className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${
                tab === 'check'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Check &amp; Factorize Number
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'range'}
              onClick={() => setTab('range')}
              className={`min-h-9 rounded-lg px-3 text-xs font-semibold transition-colors ${
                tab === 'range'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                  : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              Find Primes in Range
            </button>
          </div>

          {tab === 'check' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">Try:</span>
              {SAMPLE_NUMBERS.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setInputNumber(num)}
                  className="min-h-[28px] rounded-lg border border-zinc-200 bg-white px-2 font-mono text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {num}
                </button>
              ))}
            </div>
          )}
        </div>

        {tab === 'check' ? (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-5 dark:border-slate-800 dark:bg-slate-900/70">
              <label htmlFor="prime-input" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                Enter Integer (Up to 18 Digits)
              </label>
              <input
                id="prime-input"
                type="text"
                inputMode="numeric"
                value={inputNumber}
                onChange={(e) => setInputNumber(e.target.value)}
                placeholder="e.g. 7919 or 2147483647"
                className="min-h-[44px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-lg font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                Uses deterministic BigInt Miller-Rabin primality testing plus prime factorization.
              </p>
            </div>

            <div className="space-y-4 lg:col-span-7">
              {!analysis.valid ? (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                  {analysis.error}
                </div>
              ) : (
                <>
                  <div
                    className={`rounded-xl border p-4 ${
                      analysis.isPrime
                        ? 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/60 dark:bg-emerald-950/30'
                        : 'border-amber-200 bg-amber-50/70 dark:border-amber-900/60 dark:bg-amber-950/30'
                    }`}
                  >
                    <p
                      data-testid="prime-verdict"
                      className={`font-display text-2xl font-extrabold ${
                        analysis.isPrime
                          ? 'text-emerald-900 dark:text-emerald-100'
                          : 'text-amber-950 dark:text-amber-100'
                      }`}
                    >
                      {analysis.inputStr} is {analysis.classification}
                    </p>
                    <p className="mt-1 font-mono text-xs text-zinc-700 dark:text-slate-300">
                      Prime Factorization: <strong>{analysis.factorizationText}</strong>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                      <p className="text-[11px] font-semibold text-zinc-500 dark:text-slate-400">
                        Previous Prime
                      </p>
                      <p className="mt-0.5 font-mono text-base font-bold text-zinc-950 tabular-nums dark:text-white">
                        {analysis.prevPrime ?? 'None'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                      <p className="text-[11px] font-semibold text-zinc-500 dark:text-slate-400">
                        Next Prime
                      </p>
                      <p className="mt-0.5 font-mono text-base font-bold text-zinc-950 tabular-nums dark:text-white">
                        {analysis.nextPrime ?? '—'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                      <p className="text-[11px] font-semibold text-zinc-500 dark:text-slate-400">
                        Total Positive Divisors
                      </p>
                      <p className="mt-0.5 font-mono text-base font-bold text-zinc-950 tabular-nums dark:text-white">
                        {analysis.totalDivisorsEstimate ?? '—'}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                      <Hash className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      Number Properties
                    </h3>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <span className="rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 py-1 font-medium text-zinc-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                        Twin Prime: <strong>{analysis.isTwinPrime ? 'Yes' : 'No'}</strong>
                      </span>
                      <span className="rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 py-1 font-medium text-zinc-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                        Safe Prime: <strong>{analysis.isSafePrime ? 'Yes' : 'No'}</strong>
                      </span>
                      <span className="rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 py-1 font-medium text-zinc-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                        Palindromic: <strong>{analysis.isPalindrome ? 'Yes' : 'No'}</strong>
                      </span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="prime-range-start" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Start Integer
                </label>
                <input
                  id="prime-range-start"
                  type="number"
                  min="0"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="prime-range-end" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  End Integer
                </label>
                <input
                  id="prime-range-end"
                  type="number"
                  min="0"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  disabled={!rangeResult.valid || rangeResult.primes.length === 0}
                  onClick={() => void handleCopyRange()}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-45"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied List' : `Copy ${rangeResult.primes.length} Primes`}
                </button>
              </div>
            </div>

            {!rangeResult.valid ? (
              <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                {rangeResult.error}
              </p>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-zinc-600 dark:text-slate-400">
                  Found <strong className="text-zinc-950 dark:text-white">{rangeResult.primes.length}</strong>{' '}
                  prime numbers between {rangeStart} and {rangeEnd}
                  {rangeResult.primes.length > 500 ? ' (showing first 500 below; Copy exports all).' : '.'}
                </p>
                <div className="max-h-72 overflow-y-auto rounded-lg border border-zinc-200 bg-[#FAFAF8] p-3 font-mono text-xs leading-relaxed text-zinc-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                  {rangeResult.primes.length > 0
                    ? rangeResult.primes.slice(0, 500).join(', ')
                    : 'No prime numbers found in this range.'}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
