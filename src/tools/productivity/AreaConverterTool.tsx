import { ArrowLeftRight, Check, Copy, Maximize2, Ruler } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { AREA_UNITS, convertAreaValue } from '../../services/productivity/converterToolsService';
import { formatUnitNumber } from '../../services/productivity/productivityService';
import type { ToolDefinition } from '../../types/tool';

type AreaMode = 'convert' | 'dimensions';

export default function AreaConverterTool({ tool }: { tool: ToolDefinition }) {
  const [mode, setMode] = useState<AreaMode>('convert');
  const [value, setValue] = useState('1000');
  const [fromUnit, setFromUnit] = useState('ft2');
  const [toUnit, setToUnit] = useState('m2');

  const [dimLength, setDimLength] = useState('40');
  const [dimWidth, setDimWidth] = useState('30');
  const [dimLinearUnit, setDimLinearUnit] = useState<'ft' | 'm' | 'yd'>('ft');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeNumericAndFrom = useMemo(() => {
    if (mode === 'dimensions') {
      const l = Number(dimLength);
      const w = Number(dimWidth);
      const areaVal = Number.isFinite(l) && Number.isFinite(w) && l >= 0 && w >= 0 ? l * w : NaN;
      const unitId = dimLinearUnit === 'ft' ? 'ft2' : dimLinearUnit === 'yd' ? 'yd2' : 'm2';
      return { val: areaVal, unit: unitId };
    }
    return { val: value.trim() ? Number(value) : NaN, unit: fromUnit };
  }, [mode, dimLength, dimWidth, dimLinearUnit, value, fromUnit]);

  const converted = useMemo(
    () => convertAreaValue(activeNumericAndFrom.val, activeNumericAndFrom.unit, toUnit),
    [activeNumericAndFrom, toUnit],
  );

  const standardUnits = useMemo(
    () => AREA_UNITS.filter((u) => u.group === 'Metric & Imperial'),
    [],
  );
  const landUnits = useMemo(
    () => AREA_UNITS.filter((u) => u.group === 'Real Estate & Land'),
    [],
  );

  const toMeta = AREA_UNITS.find((u) => u.id === toUnit);
  const fromMeta = AREA_UNITS.find((u) => u.id === activeNumericAndFrom.unit);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      onReset={() => {
        setMode('convert');
        setValue('1000');
        setFromUnit('ft2');
        setToUnit('m2');
        setDimLength('40');
        setDimWidth('30');
        setDimLinearUnit('ft');
      }}
    >
      <div className="space-y-4">
        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Area converter mode"
          className="inline-flex w-full max-w-md rounded-xl border border-zinc-200 bg-[#EFECE6] p-1 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'convert'}
            onClick={() => setMode('convert')}
            className={`min-h-10 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
              mode === 'convert'
                ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Convert Area Units
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'dimensions'}
            onClick={() => setMode('dimensions')}
            className={`min-h-10 flex-1 rounded-lg px-3 text-xs font-semibold transition-colors ${
              mode === 'dimensions'
                ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-800 dark:text-blue-300'
                : 'text-zinc-600 hover:text-zinc-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Room / Plot (L × W)
          </button>
        </div>

        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Left: Inputs + Highlighted Result */}
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-3.5 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              {mode === 'convert' ? (
                <>
                  <div>
                    <label htmlFor="area-value" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                      Area Value
                    </label>
                    <input
                      id="area-value"
                      type="number"
                      min="0"
                      step="any"
                      value={value}
                      onChange={(e) => setValue(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-base font-bold tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                    <div>
                      <label htmlFor="area-from" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                        From
                      </label>
                      <select
                        id="area-from"
                        value={fromUnit}
                        onChange={(e) => setFromUnit(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {AREA_UNITS.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.label} ({u.symbol})
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      aria-label="Swap area units"
                      onClick={() => {
                        setFromUnit(toUnit);
                        setToUnit(fromUnit);
                      }}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-[#FAFAF8] text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                    </button>
                    <div>
                      <label htmlFor="area-to" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                        To
                      </label>
                      <select
                        id="area-to"
                        value={toUnit}
                        onChange={(e) => setToUnit(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {AREA_UNITS.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.label} ({u.symbol})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                    <Ruler className="h-4 w-4 text-blue-600" />
                    Rectangular Room or Plot Dimensions
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label htmlFor="area-len" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                        Length
                      </label>
                      <input
                        id="area-len"
                        type="number"
                        min="0"
                        step="any"
                        value={dimLength}
                        onChange={(e) => setDimLength(e.target.value)}
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="area-wid" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                        Width
                      </label>
                      <input
                        id="area-wid"
                        type="number"
                        min="0"
                        step="any"
                        value={dimWidth}
                        onChange={(e) => setDimWidth(e.target.value)}
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label htmlFor="area-dim-unit" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                        Unit
                      </label>
                      <select
                        id="area-dim-unit"
                        value={dimLinearUnit}
                        onChange={(e) => setDimLinearUnit(e.target.value as 'ft' | 'm' | 'yd')}
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        <option value="ft">Feet (ft)</option>
                        <option value="m">Meters (m)</option>
                        <option value="yd">Yards / Gaj</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="area-dim-to" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                      Target Display Unit
                    </label>
                    <select
                      id="area-dim-to"
                      value={toUnit}
                      onChange={(e) => setToUnit(e.target.value)}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {AREA_UNITS.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.label} ({u.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Converted Area
                  </span>
                  <button
                    type="button"
                    disabled={!Number.isFinite(converted)}
                    onClick={() =>
                      void handleCopy('primary', `${formatUnitNumber(converted)} ${toMeta?.symbol ?? ''}`)
                    }
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline disabled:opacity-40 dark:text-blue-300"
                  >
                    {copiedId === 'primary' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedId === 'primary' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <p data-testid="area-primary-result" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-blue-950 dark:text-white">
                  {formatUnitNumber(converted)} {toMeta?.symbol}
                </p>
                {Number.isFinite(converted) && fromMeta && toMeta && (
                  <p className="mt-1 text-[11px] text-blue-800/80 dark:text-blue-200/80">
                    {formatUnitNumber(activeNumericAndFrom.val)} {fromMeta.symbol} = {formatUnitNumber(converted)} {toMeta.symbol}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Right: Metric/Imperial + Real Estate Matrices */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <h2 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                <Maximize2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Metric &amp; Imperial Units
              </h2>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {standardUnits.map((u) => {
                  const val = convertAreaValue(activeNumericAndFrom.val, activeNumericAndFrom.unit, u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => void handleCopy(u.id, `${formatUnitNumber(val)} ${u.symbol}`)}
                      className={`rounded-lg border p-2.5 text-left transition-colors ${
                        u.id === toUnit
                          ? 'border-blue-300 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/30'
                          : 'border-zinc-200 bg-[#FAFAF8] hover:bg-zinc-100 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-slate-400">
                        <span>{u.label}</span>
                        <span className="font-mono font-semibold">{u.symbol}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-sm font-bold text-zinc-950 tabular-nums dark:text-white">
                          {formatUnitNumber(val)}
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                          {copiedId === u.id ? 'Copied' : 'Copy'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                  Real Estate &amp; Regional Land Units
                </h2>
                <span className="text-[11px] text-zinc-500 dark:text-slate-400">
                  Bigha/Katha vary by state; standard values shown
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {landUnits.map((u) => {
                  const val = convertAreaValue(activeNumericAndFrom.val, activeNumericAndFrom.unit, u.id);
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => void handleCopy(u.id, `${formatUnitNumber(val)} ${u.symbol}`)}
                      className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 text-left transition-colors hover:bg-zinc-100 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:bg-slate-800"
                    >
                      <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-slate-400">
                        <span>{u.label}</span>
                        <span className="font-mono">{u.note}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-sm font-bold text-zinc-950 tabular-nums dark:text-white">
                          {formatUnitNumber(val)} {u.symbol}
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                          {copiedId === u.id ? 'Copied' : 'Copy'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
