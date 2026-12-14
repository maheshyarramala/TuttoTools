import { useMemo,useState } from 'react';
import { CheckCircle2,Copy,ShieldCheck,XCircle } from 'lucide-react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { validateGstin } from '../../services/business/gstinValidation';
import type { ToolDefinition } from '../../types/tool';
export default function GstinValidatorTool({ tool }: { tool: ToolDefinition }) {
  const [value, setValue] = useState('27AAPFU0939F1ZV');
  const [copied, setCopied] = useState(false);
  const result = useMemo(() => validateGstin(value), [value]);
  const copy = () => {
    if (!result.normalized || !navigator.clipboard?.writeText) return;
    void navigator.clipboard
      .writeText(result.normalized)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => undefined);
  };
  return (
    <ToolWorkspace tool={tool}>
      <div className="mx-auto max-w-3xl space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            GSTIN format validator
          </div>
          <label htmlFor="gstin-value" className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            15-character GSTIN
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="gstin-value"
              value={value}
              onChange={(e) => setValue(e.target.value.toUpperCase())}
              maxLength={20}
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="e.g. 27AAPFU0939F1ZV"
              className="min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm uppercase tracking-wider text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <button
              type="button"
              onClick={copy}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div
            className={`mt-4 flex items-start gap-3 rounded-xl border p-4 text-sm ${
              result.valid
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200'
            }`}
          >
            {result.valid ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <div>
              <strong>{result.valid ? 'Format valid' : 'Needs attention'}</strong>
              <p className="mt-1">{result.message}</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
              <dt className="text-[11px] text-slate-500">State code</dt>
              <dd className="mt-1 font-mono text-sm font-semibold">
                {result.stateCode || '—'}
                {result.stateName ? ' · ' + result.stateName : ''}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
              <dt className="text-[11px] text-slate-500">PAN segment</dt>
              <dd className="mt-1 font-mono text-sm font-semibold">{result.pan || '—'}</dd>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800">
              <dt className="text-[11px] text-slate-500">Checksum</dt>
              <dd className="mt-1 text-sm font-semibold">{result.valid ? 'Passed' : 'Not verified'}</dd>
            </div>
          </dl>
        </section>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <strong>Important:</strong> This checks GSTIN structure, state code, PAN pattern and checksum only. It does not contact GSTN or confirm whether a registration is active, suspended or cancelled. Use the official GST portal for live taxpayer status.
        </div>
        <a
          className="text-sm font-semibold text-indigo-600 underline dark:text-indigo-400"
          href="https://services.gst.gov.in/services/searchtp"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open official GST taxpayer search ↗
        </a>
      </div>
    </ToolWorkspace>
  );
}
