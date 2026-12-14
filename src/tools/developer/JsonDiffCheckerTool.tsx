import { useState } from 'react';
import { DevCodeEditor, DevCodeOutput, DevErrorBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { parseAndCompareJson, type JsonStructuralDiffEntry } from '../../services/developer/jsonDiffService';
import type { ToolDefinition } from '../../types/tool';

const LEFT_EXAMPLE = JSON.stringify({ name: 'TuttoTools', version: 1, features: ['format', 'convert'], config: { theme: 'dark' } }, null, 2);
const RIGHT_EXAMPLE = JSON.stringify({ name: 'TuttoTools', version: 2, features: ['format', 'convert', 'compare'], config: { theme: 'light' }, active: true }, null, 2);

export default function JsonDiffCheckerTool({ tool }: { tool: ToolDefinition }) {
  const [left, setLeft] = useState(LEFT_EXAMPLE);
  const [right, setRight] = useState(RIGHT_EXAMPLE);
  const [entries, setEntries] = useState<JsonStructuralDiffEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const compare = () => {
    setError(null);
    try {
      setEntries(parseAndCompareJson(left, right));
    } catch (cause) {
      setEntries(null);
      setError(cause instanceof Error ? cause.message : 'Unable to compare these JSON documents.');
    }
  };

  const exported = entries ? JSON.stringify(entries, null, 2) : '';
  const counts = entries?.reduce((acc, entry) => {
    acc[entry.kind] += 1;
    return acc;
  }, { added: 0, removed: 0, changed: 0 }) ?? { added: 0, removed: 0, changed: 0 };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <DevCodeEditor label="Original JSON" value={left} onChange={setLeft} rows={16} acceptFileTypes=".json,application/json" onLoadExample={() => setLeft(LEFT_EXAMPLE)} />
            <DevCodeEditor label="Updated JSON" value={right} onChange={setRight} rows={16} acceptFileTypes=".json,application/json" onLoadExample={() => setRight(RIGHT_EXAMPLE)} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <p className="text-xs text-slate-600 dark:text-slate-300">Compares JSON values by structure. Object key order and whitespace do not affect the result; array positions do.</p>
            <button type="button" onClick={compare} className="inline-flex min-h-11 items-center justify-center rounded-lg bg-indigo-700 px-5 text-sm font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600">Compare JSON</button>
          </div>
          {error && <DevErrorBanner message={error} />}
          {entries && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70" aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{entries.length === 0 ? 'No differences found' : entries.length + ' structural differences'}</h2>
                  <p className="mt-1 text-xs text-slate-500">{counts.added} added · {counts.removed} removed · {counts.changed} changed</p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">{entries.length === 0 ? 'Identical values' : 'Review changes'}</span>
              </div>
              {entries.length === 0 ? (
                <p className="p-5 text-sm text-emerald-700 dark:text-emerald-300">Both JSON documents contain the same data, regardless of object key order or whitespace.</p>
              ) : (
                <div className="max-h-[34rem] overflow-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-950">
                      <tr><th className="px-3 py-3">JSON path</th><th className="px-3 py-3">Change</th><th className="px-3 py-3">Original</th><th className="px-3 py-3">Updated</th></tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {entries.slice(0, 1000).map((entry, index) => (
                        <tr key={entry.path + '-' + index}>
                          <td className="max-w-[240px] break-all px-3 py-2 font-mono text-slate-800 dark:text-slate-200">{entry.path}</td>
                          <td className="px-3 py-2"><span className={'rounded px-2 py-1 font-semibold ' + (entry.kind === 'added' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : entry.kind === 'removed' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300')}>{entry.kind}</span></td>
                          <td className="max-w-[220px] break-all px-3 py-2 font-mono text-slate-600 dark:text-slate-400">{entry.leftValue === undefined ? '—' : JSON.stringify(entry.leftValue)}</td>
                          <td className="max-w-[220px] break-all px-3 py-2 font-mono text-slate-700 dark:text-slate-300">{entry.rightValue === undefined ? '—' : JSON.stringify(entry.rightValue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {entries.length > 1000 && <p className="p-3 text-xs text-slate-500">Showing the first 1,000 differences. Export includes all differences.</p>}
                </div>
              )}
            </section>
          )}
          {entries && entries.length > 0 && <DevCodeOutput label="Export structural diff" value={exported} downloadFileName="json-diff.json" downloadMimeType="application/json" rows={10} metadataText={entries.length + ' differences · JSON export'} />}
          <p className="text-xs leading-relaxed text-slate-500">Inputs are processed only in this browser tab. Each input is limited to 1 MB; comparisons stop at 100 nesting levels or 5,000 differences.</p>
        </div>
      }
    />
  );
}
