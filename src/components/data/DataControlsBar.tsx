import { AlertTriangle, Check, Copy, Info, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import type {
  CsvDelimiterOption,
  ResolvedCsvDelimiter,
} from '../../services/data/csvCoreService';

export function DelimiterSelect({
  id,
  label = 'Delimiter',
  value,
  onChange,
  includeAuto = true,
}: {
  id: string;
  label?: string;
  value: CsvDelimiterOption;
  onChange: (value: CsvDelimiterOption) => void;
  includeAuto?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <label
        htmlFor={id}
        className="text-xs font-semibold text-slate-700 dark:text-slate-300"
      >
        {label}
      </label>
      <select
        id={id}
        value={value === '\t' ? 'tab' : value}
        onChange={(e) => {
          const v = e.target.value;
          if (v === 'tab') onChange('\t');
          else if (v === 'auto' || v === ',' || v === ';' || v === '|') onChange(v);
        }}
        className="min-h-11 max-w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        {includeAuto && <option value="auto">Auto-detect</option>}
        <option value=",">Comma (,)</option>
        <option value=";">Semicolon (;)</option>
        <option value="tab">Tab (\t)</option>
        <option value="|">Pipe (|)</option>
      </select>
    </div>
  );
}

export function ResolvedDelimiterSelect({
  id,
  label = 'Output delimiter',
  value,
  onChange,
}: {
  id: string;
  label?: string;
  value: ResolvedCsvDelimiter;
  onChange: (value: ResolvedCsvDelimiter) => void;
}) {
  return (
    <DelimiterSelect
      id={id}
      label={label}
      value={value}
      includeAuto={false}
      onChange={(next) => {
        if (next !== 'auto') onChange(next);
      }}
    />
  );
}

export function CsvExportSafetyToggles({
  protectFormulaInjection,
  onToggleFormulaProtection,
  includeUtf8Bom,
  onToggleUtf8Bom,
  protectedCellCount,
}: {
  protectFormulaInjection: boolean;
  onToggleFormulaProtection: (next: boolean) => void;
  includeUtf8Bom: boolean;
  onToggleUtf8Bom: (next: boolean) => void;
  protectedCellCount?: number;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/60">
      <label
        className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-200"
        title="Prefixes cells starting with =, +, @, Tab, CR, or formula-style - with a single quote so Excel and Google Sheets cannot execute them as formulas."
      >
        <input
          type="checkbox"
          checked={protectFormulaInjection}
          onChange={(e) => onToggleFormulaProtection(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        <span>Formula-injection protection</span>
        {protectFormulaInjection && typeof protectedCellCount === 'number' && protectedCellCount > 0 && (
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
            {protectedCellCount} {protectedCellCount === 1 ? 'cell' : 'cells'} neutralized
          </span>
        )}
      </label>

      <label
        className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-700 dark:text-slate-200"
        title="Adds a UTF-8 Byte Order Mark (BOM) so Microsoft Excel preserves non-English and Unicode characters when opening the CSV."
      >
        <input
          type="checkbox"
          checked={includeUtf8Bom}
          onChange={(e) => onToggleUtf8Bom(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
        />
        <span>Include UTF-8 BOM (Excel Unicode)</span>
      </label>
    </div>
  );
}

export function CopyTextButton({
  text,
  label = 'Copy',
  disabled = false,
}: {
  text: string;
  label?: string;
  disabled?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!text || disabled) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable in restricted iframe/test environments
    }
  };

  return (
    <button
      type="button"
      disabled={disabled || !text}
      onClick={() => void handleCopy()}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          {label}
        </>
      )}
    </button>
  );
}

export function DataWarningList({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <div
      role="status"
      className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
    >
      <div className="flex items-start gap-2.5">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <ul className="list-disc space-y-1 pl-4">
          {warnings.map((msg, idx) => (
            <li key={idx}>{msg}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function DataErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
    >
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
