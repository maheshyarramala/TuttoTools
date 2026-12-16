import { ArrowLeftRight, Check, Copy, HardDrive, Wifi } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  convertBytesValue,
  DATA_STORAGE_UNITS,
  estimateTransferSeconds,
  formatDurationSecondsHuman,
} from '../../services/productivity/converterToolsService';
import { formatUnitNumber } from '../../services/productivity/productivityService';
import type { ToolDefinition } from '../../types/tool';

const QUICK_PRESETS = [
  { label: '100 MB', val: '100', unit: 'mb' },
  { label: '1 GiB', val: '1', unit: 'gib' },
  { label: '1 TB Drive', val: '1', unit: 'tb' },
  { label: '4.7 GB DVD', val: '4.7', unit: 'gb' },
  { label: '100 Mbps', val: '100', unit: 'mbit' },
];

export default function BytesConverterTool({ tool }: { tool: ToolDefinition }) {
  const [value, setValue] = useState('1');
  const [fromUnit, setFromUnit] = useState('tb');
  const [toUnit, setToUnit] = useState('gib');
  const [speedMbps, setSpeedMbps] = useState('100');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const numericValue = Number(value);
  const converted = useMemo(
    () => (value.trim() ? convertBytesValue(numericValue, fromUnit, toUnit) : NaN),
    [value, numericValue, fromUnit, toUnit],
  );

  const totalBytes = useMemo(
    () => (value.trim() ? convertBytesValue(numericValue, fromUnit, 'byte') : NaN),
    [value, numericValue, fromUnit],
  );

  const transferSec = useMemo(
    () => estimateTransferSeconds(totalBytes, Number(speedMbps)),
    [totalBytes, speedMbps],
  );

  const fromMeta = DATA_STORAGE_UNITS.find((u) => u.id === fromUnit);
  const toMeta = DATA_STORAGE_UNITS.find((u) => u.id === toUnit);

  const allEquivalents = useMemo(
    () =>
      DATA_STORAGE_UNITS.map((u) => ({
        unit: u,
        val: value.trim() ? convertBytesValue(numericValue, fromUnit, u.id) : NaN,
      })),
    [value, numericValue, fromUnit],
  );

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
        setValue('1');
        setFromUnit('tb');
        setToUnit('gib');
        setSpeedMbps('100');
      }}
    >
      <div className="space-y-4">
        {/* Preset Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
          <span className="text-xs font-semibold text-zinc-500 dark:text-slate-400">Quick values:</span>
          {QUICK_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setValue(p.val);
                setFromUnit(p.unit);
              }}
              className="min-h-[30px] rounded-lg border border-zinc-200 bg-[#FAFAF8] px-2.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Main 2-Column Cockpit */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <div className="space-y-3.5 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div>
                <label htmlFor="bytes-value" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                  Input Size / Data Value
                </label>
                <input
                  id="bytes-value"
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
                  <label htmlFor="bytes-from" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    From Unit
                  </label>
                  <select
                    id="bytes-from"
                    value={fromUnit}
                    onChange={(e) => setFromUnit(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {DATA_STORAGE_UNITS.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.symbol} — {u.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  aria-label="Swap byte units"
                  onClick={() => {
                    setFromUnit(toUnit);
                    setToUnit(fromUnit);
                  }}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 bg-[#FAFAF8] text-zinc-700 hover:bg-zinc-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </button>

                <div>
                  <label htmlFor="bytes-to" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    To Unit
                  </label>
                  <select
                    id="bytes-to"
                    value={toUnit}
                    onChange={(e) => setToUnit(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-2.5 text-xs font-medium dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {DATA_STORAGE_UNITS.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.symbol} — {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-blue-700 dark:text-blue-300">
                    Converted Result ({toMeta?.standard})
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
                <p data-testid="bytes-primary-result" className="mt-1 font-mono text-2xl font-extrabold tabular-nums text-blue-950 dark:text-white">
                  {formatUnitNumber(converted)} {toMeta?.symbol}
                </p>
                {Number.isFinite(converted) && fromMeta && toMeta && (
                  <p className="mt-1 text-[11px] text-blue-800/80 dark:text-blue-200/80">
                    {formatUnitNumber(numericValue)} {fromMeta.label} = {formatUnitNumber(converted)} {toMeta.label}
                  </p>
                )}
              </div>
            </div>

            {/* Download / Transfer Time Estimator */}
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                <Wifi className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Transfer Time Estimator
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="bytes-speed" className="block text-xs font-semibold text-zinc-700 dark:text-slate-300">
                    Network Speed (Mbps)
                  </label>
                  <input
                    id="bytes-speed"
                    type="number"
                    min="0.1"
                    step="any"
                    value={speedMbps}
                    onChange={(e) => setSpeedMbps(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-lg border border-zinc-300 bg-[#FAFAF9] px-3 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div className="rounded-lg border border-zinc-200 bg-[#FAFAF8] p-2.5 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="text-[11px] font-medium text-zinc-500 dark:text-slate-400">
                    Estimated Download Time
                  </p>
                  <p className="mt-0.5 font-mono text-base font-bold text-zinc-900 dark:text-white">
                    {formatDurationSecondsHuman(transferSec)}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-zinc-500 dark:text-slate-400">
                Uses 1 Mbps = 1,000,000 bits/sec (125,000 Bytes/sec). Real-world throughput is typically 80–90% of line rate.
              </p>
            </div>
          </div>

          {/* Right: Complete SI, IEC & Bit Matrix */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-slate-400">
                  <HardDrive className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  All Binary (IEC), Decimal (SI) &amp; Bit Equivalents
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {allEquivalents.map(({ unit, val }) => (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => void handleCopy(unit.id, `${formatUnitNumber(val)} ${unit.symbol}`)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      unit.id === toUnit
                        ? 'border-blue-300 bg-blue-50/50 dark:border-blue-800 dark:bg-blue-950/30'
                        : 'border-zinc-200 bg-[#FAFAF8] hover:bg-zinc-100 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-zinc-600 dark:text-slate-300">{unit.label}</span>
                      <span className="rounded bg-zinc-200/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-700 dark:bg-slate-800 dark:text-slate-300">
                        {unit.standard}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-sm font-bold text-zinc-950 tabular-nums dark:text-white">
                        {formatUnitNumber(val)} {unit.symbol}
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                        {copiedId === unit.id ? 'Copied' : 'Copy'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </ToolWorkspace>
  );
}
