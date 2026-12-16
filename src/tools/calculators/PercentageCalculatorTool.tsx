import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  calcPercentChange,
  calcPercentDifference,
  calcPercentOf,
  calcWhatPercentOf,
} from '../../services/calculators/financialCalculators';
import type { ToolDefinition } from '../../types/tool';

type PercentageTab = 'percent-of' | 'what-percent' | 'percent-change' | 'percent-diff';

export default function PercentageCalculatorTool({ tool }: { tool: ToolDefinition }) {
  const [tab, setTab] = useState<PercentageTab>('percent-of');
  const [a, setA] = useState('15');
  const [b, setB] = useState('2400');

  const result = useMemo(() => {
    const n1 = Number(a);
    const n2 = Number(b);
    if (a.trim() === '' || b.trim() === '') {
      return { value: 0, formula: '', valid: false, error: 'Enter both numbers to calculate.' };
    }
    switch (tab) {
      case 'percent-of':
        return calcPercentOf(n1, n2);
      case 'what-percent':
        return calcWhatPercentOf(n1, n2);
      case 'percent-change':
        return calcPercentChange(n1, n2);
      case 'percent-diff':
        return calcPercentDifference(n1, n2);
    }
  }, [tab, a, b]);

  const labels: Record<PercentageTab, { title: string; labelA: string; labelB: string; suffix: string }> = {
    'percent-of': {
      title: 'X% of Y',
      labelA: 'Percentage (X %)',
      labelB: 'Base Number (Y)',
      suffix: '',
    },
    'what-percent': {
      title: 'X is what % of Y',
      labelA: 'Part (X)',
      labelB: 'Whole (Y)',
      suffix: '%',
    },
    'percent-change': {
      title: '% Increase / Decrease',
      labelA: 'Starting Value',
      labelB: 'New Value',
      suffix: '%',
    },
    'percent-diff': {
      title: '% Difference',
      labelA: 'Value A',
      labelB: 'Value B',
      suffix: '%',
    },
  };

  const active = labels[tab];

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setTab('percent-of');
        setA('15');
        setB('2400');
      }}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900/70">
          {(Object.keys(labels) as PercentageTab[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-semibold transition ${
                tab === key
                  ? 'border-indigo-500 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
              }`}
            >
              {labels[key].title}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="min-w-0 grid grid-cols-1 gap-3.5 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:col-span-6 dark:border-slate-800 dark:bg-slate-900/70">
            <div>
              <label htmlFor="pct-a" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {active.labelA}
              </label>
              <input
                id="pct-a"
                type="number"
                step="any"
                value={a}
                onChange={(e) => setA(e.target.value)}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="pct-b" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {active.labelB}
              </label>
              <input
                id="pct-b"
                type="number"
                step="any"
                value={b}
                onChange={(e) => setB(e.target.value)}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-sm tabular-nums text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="min-w-0 lg:col-span-6">
            {result.valid ? (
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <p className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  Result
                </p>
                <p
                  data-testid="percentage-result-value"
                  className="mt-1 font-mono text-3xl font-extrabold tabular-nums text-indigo-950 dark:text-white"
                >
                  {tab === 'percent-change' && result.value > 0 ? '+' : ''}
                  {result.value.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                  {active.suffix}
                </p>
                <p className="mt-2 font-mono text-xs text-slate-600 dark:text-slate-300">
                  Formula: {result.formula}
                </p>
              </div>
            ) : (
              <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                {result.error}
              </div>
            )}
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
