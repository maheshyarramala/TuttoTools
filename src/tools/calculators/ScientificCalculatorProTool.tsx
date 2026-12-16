import { Check, Copy, Delete, History, Trash2 } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  evaluateScientificExpression,
  formatScientificNumber,
  type AngleUnit,
} from '../../services/calculators/everydayCalculators';
import type { ToolDefinition } from '../../types/tool';

interface HistoryEntry {
  id: string;
  expression: string;
  result: string;
  angleUnit: AngleUnit;
}

export default function ScientificCalculatorProTool({ tool }: { tool: ToolDefinition }) {
  const [expression, setExpression] = useState('sin(30) + sqrt(144) * 2');
  const [angleUnit, setAngleUnit] = useState<AngleUnit>('deg');
  const [secondMode, setSecondMode] = useState(false);
  const [ansValue, setAnsValue] = useState(24.5);
  const [memory, setMemory] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [lastResult, setLastResult] = useState<string>('24.5');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const runEvaluate = () => {
    const res = evaluateScientificExpression(expression, angleUnit, ansValue);
    if (!res.valid || res.value === undefined || !res.formatted) {
      setErrorMsg(res.error ?? 'Invalid expression.');
      return;
    }
    setErrorMsg(null);
    setAnsValue(res.value);
    setLastResult(res.formatted);
    setHistory((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        expression: expression.trim(),
        result: res.formatted!,
        angleUnit,
      },
      ...prev.slice(0, 24),
    ]);
  };

  const appendToken = (tok: string) => {
    setErrorMsg(null);
    setExpression((prev) => prev + tok);
  };

  const handleBackspace = () => {
    setErrorMsg(null);
    setExpression((prev) => prev.slice(0, -1));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      runEvaluate();
    }
  };

  const handleMemoryOp = (op: 'MC' | 'MR' | 'M+' | 'M-') => {
    if (op === 'MC') {
      setMemory(0);
      return;
    }
    if (op === 'MR') {
      appendToken(formatScientificNumber(memory));
      return;
    }
    const evaluated = evaluateScientificExpression(expression, angleUnit, ansValue);
    const val = evaluated.valid && evaluated.value !== undefined ? evaluated.value : ansValue;
    setMemory((prev) => (op === 'M+' ? prev + val : prev - val));
  };

  const handleCopyResult = async () => {
    try {
      await navigator.clipboard.writeText(lastResult);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  const sciButtons = [
    { label: secondMode ? 'asin' : 'sin', insert: secondMode ? 'asin(' : 'sin(' },
    { label: secondMode ? 'acos' : 'cos', insert: secondMode ? 'acos(' : 'cos(' },
    { label: secondMode ? 'atan' : 'tan', insert: secondMode ? 'atan(' : 'tan(' },
    { label: secondMode ? 'eˣ' : 'ln', insert: secondMode ? 'exp(' : 'ln(' },
    { label: secondMode ? '10ˣ' : 'log', insert: secondMode ? '10^' : 'log(' },

    { label: secondMode ? 'sinh' : '√x', insert: secondMode ? 'sinh(' : 'sqrt(' },
    { label: secondMode ? 'cosh' : '∛x', insert: secondMode ? 'cosh(' : 'cbrt(' },
    { label: secondMode ? 'tanh' : 'x²', insert: secondMode ? 'tanh(' : '^2' },
    { label: 'xʸ', insert: '^' },
    { label: 'n!', insert: '!' },

    { label: 'π', insert: 'pi' },
    { label: 'e', insert: 'e' },
    { label: 'φ', insert: 'phi' },
    { label: 'mod', insert: ' mod ' },
    { label: 'Ans', insert: 'Ans' },
  ];

  const mainButtons = [
    { label: '(', insert: '(' },
    { label: ')', insert: ')' },
    { label: '%', insert: '%' },
    { label: '÷', insert: ' / ' },

    { label: '7', insert: '7' },
    { label: '8', insert: '8' },
    { label: '9', insert: '9' },
    { label: '×', insert: ' * ' },

    { label: '4', insert: '4' },
    { label: '5', insert: '5' },
    { label: '6', insert: '6' },
    { label: '−', insert: ' - ' },

    { label: '1', insert: '1' },
    { label: '2', insert: '2' },
    { label: '3', insert: '3' },
    { label: '+', insert: ' + ' },

    { label: '0', insert: '0' },
    { label: '.', insert: '.' },
    { label: 'EE', insert: 'e' },
  ];

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setExpression('sin(30) + sqrt(144) * 2');
        setAngleUnit('deg');
        setSecondMode(false);
        setAnsValue(24.5);
        setLastResult('24.5');
        setMemory(0);
        setHistory([]);
        setErrorMsg(null);
      }}
    >
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        {/* Left: Display & Keypad */}
        <div className="space-y-3 lg:col-span-8">
          <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/80">
            {/* Top Mode & Memory Strip */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Angle mode"
                className="inline-flex rounded-lg border border-zinc-200 bg-[#EFECE6] p-0.5 dark:border-slate-700 dark:bg-slate-950"
              >
                {(['deg', 'rad', 'grad'] as AngleUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    role="tab"
                    aria-selected={angleUnit === u}
                    onClick={() => setAngleUnit(u)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase transition-colors ${
                      angleUnit === u
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-300'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  aria-pressed={secondMode}
                  onClick={() => setSecondMode((prev) => !prev)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-colors ${
                    secondMode
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-zinc-200 bg-[#FAFAF8] text-zinc-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  2nd
                </button>
                {(['MC', 'MR', 'M+', 'M-'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleMemoryOp(m)}
                    className="rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2 py-1 font-mono text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {m}
                  </button>
                ))}
                {memory !== 0 && (
                  <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    M={formatScientificNumber(memory)}
                  </span>
                )}
              </div>
            </div>

            {/* Expression Input & Result Readout */}
            <div className="space-y-2 rounded-xl border border-zinc-200 bg-[#FAFAF8] p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <label htmlFor="sci-expression" className="sr-only">
                Scientific expression
              </label>
              <input
                id="sci-expression"
                type="text"
                value={expression}
                onChange={(e) => {
                  setErrorMsg(null);
                  setExpression(e.target.value);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Type e.g. 2*pi*sqrt(9) + sin(45)"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-sm text-zinc-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="min-w-0">
                  {errorMsg ? (
                    <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      {errorMsg}
                    </p>
                  ) : (
                    <p
                      data-testid="sci-result"
                      aria-live="polite"
                      className="truncate font-mono text-2xl font-extrabold text-zinc-950 tabular-nums sm:text-3xl dark:text-white"
                    >
                      = {lastResult}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyResult()}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Scientific Functions Grid */}
            <div className="mt-3 grid grid-cols-5 gap-1.5">
              {sciButtons.map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => appendToken(btn.insert)}
                  className="min-h-[40px] rounded-lg border border-zinc-200 bg-[#F3F2EE] text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-200/70 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-700"
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {/* Primary Keypad */}
            <div className="mt-2 grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => {
                  setExpression('');
                  setErrorMsg(null);
                }}
                className="min-h-[44px] rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
              >
                AC
              </button>
              <button
                type="button"
                aria-label="Backspace"
                onClick={handleBackspace}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-zinc-200 bg-[#FAFAF8] text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Delete className="h-4 w-4" />
              </button>
              {mainButtons.map((btn) => {
                const isOp = ['÷', '×', '−', '+'].includes(btn.label);
                return (
                  <button
                    key={btn.label}
                    type="button"
                    onClick={() => appendToken(btn.insert)}
                    className={`min-h-[44px] rounded-xl border text-sm font-bold transition-colors ${
                      isOp
                        ? 'border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800'
                    }`}
                  >
                    {btn.label}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={runEvaluate}
                className="col-span-3 min-h-[44px] rounded-xl bg-blue-600 text-sm font-bold text-white transition-colors hover:bg-blue-700 sm:col-span-1"
              >
                =
              </button>
            </div>
          </div>
        </div>

        {/* Right: Tape History */}
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
              <History className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Calculation Tape
            </h2>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => setHistory([])}
                className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline dark:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 bg-[#FAFAF8] p-5 text-center text-xs text-zinc-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
              Press <strong>=</strong> or <strong>Enter</strong> to evaluate expressions and log them to your session tape.
            </div>
          ) : (
            <ul className="max-h-[420px] space-y-2 overflow-y-auto">
              {history.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setExpression(item.expression)}
                    className="w-full rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 text-left transition-colors hover:border-blue-400 dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] text-zinc-500 dark:text-slate-400">
                      <span className="truncate font-mono">{item.expression}</span>
                      <span className="uppercase">{item.angleUnit}</span>
                    </div>
                    <p className="mt-1 font-mono text-sm font-bold text-zinc-950 tabular-nums dark:text-white">
                      = {item.result}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ToolWorkspace>
  );
}
