import { useMemo, useState, type ReactNode } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  balanceChemicalEquation,
  calculateMolarMass,
  calculatePhysics,
  evaluateGraphExpression,
  matrixOperation,
  PERIODIC_ELEMENTS,
  PHYSICS_FORMULAS,
  solveLinearEquation,
  solveLinearSystem,
  solveQuadratic,
  type Matrix,
} from '../../services/education/scienceMathService';
import type { ToolDefinition } from '../../types/tool';

const inputClass =
  'w-full min-h-11 rounded-xl border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white';
const buttonClass =
  'inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50';
const panelClass =
  'rounded-2xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900';

function Field({
  label,
  value,
  onChange,
  placeholder = '',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block space-y-1.5 text-sm font-medium text-zinc-700 dark:text-slate-200">
      <span>{label}</span>
      <input
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}

function Result({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
    >
      {children}
    </div>
  );
}

function parseMatrix(raw: string): Matrix {
  return raw
    .trim()
    .split(/\n/)
    .map((line) => line.trim().split(/[,\s]+/).filter(Boolean).map(Number));
}

interface MolarContribution {
  symbol: string;
  count: number;
  atomicMass: number;
  mass: number;
}

export default function ScienceMathTool({ tool }: { tool: ToolDefinition }) {
  const [equation, setEquation] = useState('2x + 3 = 11');
  const [linear, setLinear] = useState('');
  const [a, setA] = useState('1');
  const [b, setB] = useState('-3');
  const [c, setC] = useState('2');
  const [matrixA, setMatrixA] = useState('1 2\n3 4');
  const [matrixB, setMatrixB] = useState('5 6\n7 8');
  const [matrixOp, setMatrixOp] = useState<
    'add' | 'subtract' | 'multiply' | 'transpose' | 'determinant' | 'inverse' | 'trace' | 'scalar'
  >('multiply');
  const [matrixResult, setMatrixResult] = useState('');
  const [scalar, setScalar] = useState('2');

  const [formula, setFormula] = useState('H2O');
  const [molarOutput, setMolarOutput] = useState<{
    total: number;
    contributions: MolarContribution[];
  } | null>(null);
  const [molarError, setMolarError] = useState('');

  const [chemical, setChemical] = useState('H2 + O2 -> H2O');
  const [balanceResult, setBalanceResult] = useState('');
  const [search, setSearch] = useState('');
  const [selectedElement, setSelectedElement] = useState(PERIODIC_ELEMENTS[0]);
  const [physicsId, setPhysicsId] = useState<string>('speed');
  const [physicsValues, setPhysicsValues] = useState<string[]>(['100', '20', '']);
  const [graphExpr, setGraphExpr] = useState('x*x - 4');
  const [notice, setNotice] = useState('');

  const elementList = useMemo(
    () =>
      PERIODIC_ELEMENTS.filter((e) =>
        `${e.name} ${e.symbol} ${e.atomicNumber}`.toLowerCase().includes(search.toLowerCase()),
      ),
    [search],
  );

  const physics = PHYSICS_FORMULAS.find((f) => f.id === physicsId) ?? PHYSICS_FORMULAS[0];

  const { graphPath, graphError } = useMemo(() => {
    const commands: string[] = [];
    let drawing = false;
    let prevValue: number | null = null;
    let anyValid = false;
    let lastError = '';

    for (let x = -10; x <= 10 + 1e-9; x += 0.2) {
      const clampedX = Math.round(x * 100) / 100;
      try {
        const value = evaluateGraphExpression(graphExpr, clampedX);
        if (Number.isFinite(value) && Math.abs(value) <= 20) {
          anyValid = true;
          const px = (clampedX * 20 + 200).toFixed(2);
          const py = (200 - value * 12).toFixed(2);
          const hasDiscontinuity = prevValue !== null && Math.abs(value - prevValue) > 15;
          commands.push(`${drawing && !hasDiscontinuity ? 'L' : 'M'}${px} ${py}`);
          drawing = true;
          prevValue = value;
        } else {
          drawing = false;
          prevValue = null;
        }
      } catch (err) {
        drawing = false;
        prevValue = null;
        if (!lastError && err instanceof Error) {
          lastError = err.message;
        }
      }
    }

    return {
      graphPath: commands.join(' '),
      graphError: !anyValid && lastError ? lastError : '',
    };
  }, [graphExpr]);

  const runLinear = () => {
    const lines = equation
      .split('\n')
      .map((v) => v.trim())
      .filter(Boolean);
    const r = lines.length > 1 ? solveLinearSystem(lines) : solveLinearEquation(equation);
    setLinear(r.valid ? r.result || '' : r.error || 'Could not solve.');
  };

  const runMatrix = () => {
    try {
      const ma = parseMatrix(matrixA);
      const mb = ['add', 'subtract', 'multiply'].includes(matrixOp) ? parseMatrix(matrixB) : null;
      const r = matrixOperation(ma, mb, matrixOp, Number(scalar));
      setMatrixResult(
        Array.isArray(r)
          ? (r as number[][])
              .map((row) => row.map((v) => Number(v.toPrecision(8))).join('   '))
              .join('\n')
          : String(r),
      );
    } catch (e) {
      setMatrixResult(e instanceof Error ? e.message : 'Matrix operation failed.');
    }
  };

  const runMolar = () => {
    const r = calculateMolarMass(formula);
    if (r.valid && 'total' in r && typeof r.total === 'number' && Array.isArray(r.contributions)) {
      setMolarOutput({ total: r.total, contributions: r.contributions });
      setMolarError('');
    } else {
      setMolarOutput(null);
      setMolarError(r.error || 'Invalid chemical formula.');
    }
  };

  const runBalance = () => {
    const r = balanceChemicalEquation(chemical);
    setBalanceResult(r.valid ? r.balanced || '' : r.error || 'Could not balance.');
  };

  const runPhysics = () => {
    const rawInputs = physicsValues.slice(0, physics.vars.length);
    if (rawInputs.length < physics.vars.length || rawInputs.some((v) => !v || !v.trim())) {
      setNotice('Enter a valid number for every input.');
      return;
    }
    const parsedValues = rawInputs.map((v) => Number(v));
    const r = calculatePhysics(physicsId, parsedValues);
    setNotice(
      r.valid
        ? `${String(r.value)} ${r.unit} (${r.substitution})`
        : r.error || 'Calculation failed.',
    );
  };

  const isPeriodic = tool.slug === 'periodic-table-explorer';
  const isGraph = tool.slug === 'graph-plotter';
  const isQuadratic = tool.slug === 'quadratic-equation-solver';
  const isMatrix = tool.slug === 'matrix-calculator';
  const isMolar = tool.slug === 'chemistry-molar-mass-calculator';
  const isBalancer = tool.slug === 'chemical-equation-balancer';
  const isPhysics = tool.slug === 'physics-formula-calculator';

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setLinear('');
        setMatrixResult('');
        setMolarOutput(null);
        setMolarError('');
        setBalanceResult('');
        setNotice('');
      }}
    >
      <div className="space-y-4">
        {tool.slug === 'equation-solver' && (
          <div className={panelClass}>
            <h2 className="mb-3 text-lg font-bold">Solve a linear equation or system</h2>
            <label className="block space-y-1.5 text-sm font-medium text-zinc-700 dark:text-slate-200">
              <span>Equation or system (one equation per line)</span>
              <textarea
                className={`${inputClass} min-h-24`}
                value={equation}
                onChange={(e) => setEquation(e.target.value)}
                placeholder={'2x + 3 = 11\nx + y = 5\nx - y = 1'}
              />
            </label>
            <button type="button" className={`${buttonClass} mt-3`} onClick={runLinear}>
              Solve equation
            </button>
            {linear && (
              <div className="mt-3">
                <Result>{linear}</Result>
              </div>
            )}
            <p className="mt-3 text-xs text-zinc-500 dark:text-slate-400">
              Supported: single-variable equations in x and 2–3 variable linear systems (x, y, z).
              Products of variables and nonlinear expressions are not supported in this tool.
            </p>
          </div>
        )}

        {isQuadratic && (
          <div className={panelClass}>
            <h2 className="mb-3 text-lg font-bold">Quadratic equation ax² + bx + c = 0</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="a" value={a} onChange={setA} />
              <Field label="b" value={b} onChange={setB} />
              <Field label="c" value={c} onChange={setC} />
            </div>
            <button
              type="button"
              className={`${buttonClass} mt-3`}
              onClick={() => {
                if (!a.trim() || !b.trim() || !c.trim()) {
                  setNotice('Enter finite numeric values for a, b, and c.');
                  return;
                }
                const r = solveQuadratic(Number(a), Number(b), Number(c));
                setNotice(
                  r.valid && 'roots' in r && r.roots
                    ? `${r.nature} | roots: ${r.roots
                        .map((v) =>
                          typeof v === 'number'
                            ? v.toPrecision(8)
                            : `${v.re.toFixed(4)}${v.im < 0 ? ' - ' : ' + '}${Math.abs(v.im).toFixed(4)}i`,
                        )
                        .join(', ')} | discriminant: ${r.discriminant}`
                    : r.error || 'Invalid input.',
                );
              }}
            >
              Solve quadratic
            </button>
            {notice && (
              <div className="mt-3">
                <Result>{notice}</Result>
              </div>
            )}
          </div>
        )}

        {isGraph && (
          <div className={panelClass}>
            <h2 className="mb-2 text-lg font-bold">Function graph</h2>
            <Field
              label="Expression in x"
              value={graphExpr}
              onChange={setGraphExpr}
              placeholder="sin(x) + 0.2*x^2"
            />
            <p className="my-2 text-xs text-zinc-500 dark:text-slate-400">
              Supports <code>x</code>, <code>pi</code>, <code>e</code>, implicit multiplication (
              <code>2x</code>, <code>2sin(x)</code>), powers, and{' '}
              <code>sin, cos, tan, sqrt, cbrt, ln, log, log2, abs, exp</code> over{' '}
              <code>-10 ≤ x ≤ 10</code>.
            </p>
            {graphError && (
              <p role="status" className="mb-2 text-xs font-medium text-red-600 dark:text-red-400">
                {graphError}
              </p>
            )}
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-slate-700 dark:bg-slate-950">
              <svg viewBox="0 0 400 400" role="img" aria-label="Function graph" className="w-full">
                <path d="M0 200H400 M200 0V400" stroke="currentColor" opacity=".5" />
                {Array.from({ length: 21 }, (_, i) => (
                  <g key={i}>
                    <path
                      d={`M${i * 20} 0V400 M0 ${i * 20}H400`}
                      stroke="currentColor"
                      opacity=".08"
                    />
                  </g>
                ))}
                {graphPath && (
                  <path
                    d={graphPath}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
              </svg>
            </div>
            <p className="mt-2 text-xs text-zinc-500 dark:text-slate-400">
              Illustrative sampled plot (step 0.2 on x ∈ [-10, 10]); segments break automatically at
              domain boundaries and steep vertical asymptotes.
            </p>
          </div>
        )}

        {isMatrix && (
          <div className={panelClass}>
            <h2 className="mb-3 text-lg font-bold">Matrix calculator</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-sm font-medium">
                <span>Matrix A</span>
                <textarea
                  className={`${inputClass} mt-1 min-h-24 font-mono`}
                  value={matrixA}
                  onChange={(e) => setMatrixA(e.target.value)}
                />
              </label>
              {!['transpose', 'determinant', 'inverse', 'trace', 'scalar'].includes(matrixOp) && (
                <label className="text-sm font-medium">
                  <span>Matrix B</span>
                  <textarea
                    className={`${inputClass} mt-1 min-h-24 font-mono`}
                    value={matrixB}
                    onChange={(e) => setMatrixB(e.target.value)}
                  />
                </label>
              )}
            </div>
            <label className="mt-3 block text-sm font-medium">
              <span>Operation</span>
              <select
                className={`${inputClass} mt-1`}
                value={matrixOp}
                onChange={(e) => setMatrixOp(e.target.value as typeof matrixOp)}
              >
                {['add', 'subtract', 'multiply', 'transpose', 'determinant', 'inverse', 'trace', 'scalar'].map(
                  (v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ),
                )}
              </select>
            </label>
            {matrixOp === 'scalar' && (
              <div className="mt-3">
                <Field label="Scalar" value={scalar} onChange={setScalar} />
              </div>
            )}
            <button type="button" className={`${buttonClass} mt-3`} onClick={runMatrix}>
              Calculate
            </button>
            {matrixResult && (
              <pre
                role="status"
                className="mt-3 overflow-auto whitespace-pre-wrap rounded-xl bg-zinc-100 p-3 text-sm dark:bg-slate-950"
              >
                {matrixResult}
              </pre>
            )}
          </div>
        )}

        {isMolar && (
          <div className={panelClass}>
            <h2 className="mb-3 text-lg font-bold">Molar mass calculator</h2>
            <Field
              label="Chemical formula"
              value={formula}
              onChange={setFormula}
              placeholder="Ca(OH)2"
            />
            <button type="button" className={`${buttonClass} mt-3`} onClick={runMolar}>
              Calculate molar mass
            </button>
            {molarError && (
              <p role="status" className="mt-3 text-sm font-medium text-red-600 dark:text-red-400">
                {molarError}
              </p>
            )}
            {molarOutput && (
              <div className="mt-3 space-y-3">
                <Result>Total molar mass: {molarOutput.total.toFixed(4)} g/mol</Result>
                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-slate-700">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="bg-zinc-50 dark:bg-slate-950">
                      <tr>
                        <th className="border-b border-zinc-200 p-2 font-semibold dark:border-slate-800">
                          Element
                        </th>
                        <th className="border-b border-zinc-200 p-2 font-semibold dark:border-slate-800">
                          Atoms
                        </th>
                        <th className="border-b border-zinc-200 p-2 font-semibold dark:border-slate-800">
                          Atomic Mass (u)
                        </th>
                        <th className="border-b border-zinc-200 p-2 font-semibold dark:border-slate-800">
                          Subtotal (g/mol)
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {molarOutput.contributions.map((item) => (
                        <tr
                          key={item.symbol}
                          className="border-b border-zinc-100 last:border-b-0 dark:border-slate-800"
                        >
                          <td className="p-2 font-semibold">{item.symbol}</td>
                          <td className="p-2">{item.count}</td>
                          <td className="p-2">{item.atomicMass}</td>
                          <td className="p-2">{item.mass.toFixed(4)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {isBalancer && (
          <div className={panelClass}>
            <h2 className="mb-3 text-lg font-bold">Chemical equation balancer</h2>
            <Field
              label="Unbalanced equation"
              value={chemical}
              onChange={setChemical}
              placeholder="H2 + O2 -> H2O"
            />
            <button type="button" className={`${buttonClass} mt-3`} onClick={runBalance}>
              Balance equation
            </button>
            {balanceResult && (
              <div className="mt-3">
                <Result>{balanceResult}</Result>
              </div>
            )}
            <p className="mt-2 text-xs text-zinc-500 dark:text-slate-400">
              Uses an exact rational algebraic matrix solver (up to 12 total compounds and 16
              distinct elements) to find minimal positive integer coefficients.
            </p>
          </div>
        )}

        {isPeriodic && (
          <div className={panelClass}>
            <h2 className="mb-3 text-lg font-bold">
              Periodic table explorer{' '}
              <span className="text-sm font-normal text-zinc-500">118 elements</span>
            </h2>
            <Field
              label="Search elements"
              value={search}
              onChange={setSearch}
              placeholder="Search name, symbol or atomic number"
            />
            <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
              {elementList.map((el) => (
                <button
                  type="button"
                  key={el.symbol}
                  onClick={() => setSelectedElement(el)}
                  className={`min-h-16 rounded-lg border p-2 text-left ${
                    selectedElement.symbol === el.symbol
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50'
                      : 'border-zinc-200 dark:border-slate-700'
                  }`}
                >
                  <span className="block text-[10px] text-zinc-500">{el.atomicNumber}</span>
                  <strong className="text-lg">{el.symbol}</strong>
                  <span className="block truncate text-[10px]">{el.name}</span>
                </button>
              ))}
            </div>
            <div className="mt-3 rounded-xl bg-zinc-100 p-4 dark:bg-slate-950">
              <div className="text-3xl font-bold">{selectedElement.symbol}</div>
              <div className="font-semibold">{selectedElement.name}</div>
              <p className="mt-1 text-sm">
                Atomic number: {selectedElement.atomicNumber} · Atomic mass:{' '}
                {selectedElement.atomicMass} u · Category: {selectedElement.category}
              </p>
              <p className="mt-2 text-xs text-zinc-500">
                Atomic masses are standard abridged values; selected radioactive/synthetic element
                masses use representative mass numbers.
              </p>
            </div>
          </div>
        )}

        {isPhysics && (
          <div className={panelClass}>
            <h2 className="mb-3 text-lg font-bold">Physics formula calculator</h2>
            <label className="block text-sm font-medium">
              <span>Formula</span>
              <select
                className={`${inputClass} mt-1`}
                value={physicsId}
                onChange={(e) => {
                  const f = PHYSICS_FORMULAS.find((x) => x.id === e.target.value);
                  if (f) {
                    setPhysicsId(f.id);
                    setPhysicsValues(new Array(f.vars.length).fill(''));
                    setNotice('');
                  }
                }}
              >
                {PHYSICS_FORMULAS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.group} — {f.label} ({f.formula})
                  </option>
                ))}
              </select>
            </label>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {physics.vars.map((v, i) => (
                <Field
                  key={v}
                  label={v}
                  value={physicsValues[i] || ''}
                  onChange={(value) =>
                    setPhysicsValues((prev) => {
                      const next = [...prev];
                      next[i] = value;
                      return next;
                    })
                  }
                />
              ))}
            </div>
            <button type="button" className={`${buttonClass} mt-3`} onClick={runPhysics}>
              Calculate
            </button>
            {notice && (
              <div className="mt-3">
                <Result>{notice}</Result>
              </div>
            )}
            <p className="mt-2 text-xs text-zinc-500 dark:text-slate-400">
              Enter values in the SI units shown. This is a curated set of introductory formulas; it
              does not infer arbitrary missing variables.
            </p>
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
