import { ArrowLeftRight, Check, Copy, Download, GitCompare, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DevCodeEditor, DevErrorBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { useToast } from '../../hooks/useToast';
import {
  computeTextDiff,
  SAMPLE_DIFF_MODIFIED,
  SAMPLE_DIFF_ORIGINAL,
  type DiffComputeResult,
} from '../../services/developer/diffService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';
import { WorkerCancelledError } from '../../workers/workerClient';

const MAX_RENDERED_DIFF_ROWS = 2500;

export default function TextDiffCheckerTool({ tool }: { tool: ToolDefinition }) {
  const [originalText, setOriginalText] = useState(SAMPLE_DIFF_ORIGINAL);
  const [modifiedText, setModifiedText] = useState(SAMPLE_DIFF_MODIFIED);
  const [viewMode, setViewMode] = useState<'side-by-side' | 'unified'>('side-by-side');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [diffResult, setDiffResult] = useState<DiffComputeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedPatch, setCopiedPatch] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const handleCompare = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBusy(true);
    setError(null);
    try {
      const result = await computeTextDiff(originalText, modifiedText, {
        ignoreWhitespace,
        ignoreCase,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setDiffResult(result);
      }
    } catch (err) {
      if (err instanceof WorkerCancelledError) {
        setError('Diff computation was cancelled.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to compute text diff.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  };

  const handleCopyPatch = async () => {
    if (!diffResult?.patchText) return;
    try {
      await navigator.clipboard.writeText(diffResult.patchText);
      setCopiedPatch(true);
      showToast({
        title: 'Diff patch copied',
        description: 'Unified diff patch copied to clipboard.',
        variant: 'success',
      });
      window.setTimeout(() => setCopiedPatch(false), 1500);
    } catch {
      showToast({
        title: 'Clipboard unavailable',
        description: 'Use Download .diff to export the patch.',
        variant: 'error',
      });
    }
  };

  const handleDownloadPatch = () => {
    if (!diffResult?.patchText) return;
    const saved = downloadBlob(
      new Blob([diffResult.patchText], { type: 'text/x-diff;charset=utf-8' }),
      'changes.diff',
    );
    showToast({ title: 'Diff downloaded', description: `Saved ${saved}.`, variant: 'success' });
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center gap-4">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setViewMode('side-by-side')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === 'side-by-side'
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Side-by-Side
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('unified')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === 'unified'
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Unified Diff
                </button>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={ignoreWhitespace}
                  onChange={(e) => setIgnoreWhitespace(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Ignore whitespace
              </label>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={ignoreCase}
                  onChange={(e) => setIgnoreCase(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Ignore case
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const prevOriginal = originalText;
                  setOriginalText(modifiedText);
                  setModifiedText(prevOriginal);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                Swap
              </button>

              {busy ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCompare}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                >
                  <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                  Compare Texts
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <DevCodeEditor
              label="Original Text / Code"
              value={originalText}
              onChange={setOriginalText}
              rows={11}
              acceptFileTypes=".txt,.js,.ts,.tsx,.json,.xml,.html,.css,.sql,.yaml,.yml,.md"
              placeholder="Paste original text or source code..."
              onLoadExample={() => setOriginalText(SAMPLE_DIFF_ORIGINAL)}
            />
            <DevCodeEditor
              label="Modified Text / Code"
              value={modifiedText}
              onChange={setModifiedText}
              rows={11}
              acceptFileTypes=".txt,.js,.ts,.tsx,.json,.xml,.html,.css,.sql,.yaml,.yml,.md"
              placeholder="Paste modified text or source code..."
              onLoadExample={() => setModifiedText(SAMPLE_DIFF_MODIFIED)}
            />
          </div>

          {error && <DevErrorBanner title="Diff Error" message={error} />}

          {diffResult && (
            <div className="space-y-4">
              {/* Summary & export bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold tabular-nums">
                  {diffResult.summary.identical ? (
                    <span className="text-emerald-700 dark:text-emerald-400">
                      Files are identical ({diffResult.summary.unchangedLines} unchanged lines)
                    </span>
                  ) : (
                    <>
                      <span className="text-emerald-700 dark:text-emerald-400">
                        +{diffResult.summary.addedLines} added
                      </span>
                      <span className="text-rose-700 dark:text-rose-400">
                        -{diffResult.summary.removedLines} removed
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {diffResult.summary.unchangedLines} unchanged
                      </span>
                    </>
                  )}
                  <span className="font-normal text-slate-400">
                    ({diffResult.elapsedMs.toFixed(1)} ms)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyPatch}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    {copiedPatch ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Copy Patch
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPatch}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download .diff
                  </button>
                </div>
              </div>

              {/* Diff Viewer */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/60">
                <div className="max-h-[540px] overflow-auto font-mono text-xs">
                  {viewMode === 'unified' ? (
                    <table className="w-full border-collapse">
                      <tbody>
                        {diffResult.unifiedLines.slice(0, MAX_RENDERED_DIFF_ROWS).map((line, idx) => {
                          const rowClass =
                            line.type === 'added'
                              ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200'
                              : line.type === 'removed'
                                ? 'bg-rose-50 text-rose-950 dark:bg-rose-950/40 dark:text-rose-200'
                                : 'text-slate-800 dark:text-slate-200';
                          const prefix =
                            line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' ';
                          return (
                            <tr key={idx} className={rowClass}>
                              <td className="w-10 select-none border-r border-slate-200/70 px-2 py-0.5 text-right text-[11px] text-slate-400 tabular-nums dark:border-slate-800">
                                {line.leftLineNumber ?? ''}
                              </td>
                              <td className="w-10 select-none border-r border-slate-200/70 px-2 py-0.5 text-right text-[11px] text-slate-400 tabular-nums dark:border-slate-800">
                                {line.rightLineNumber ?? ''}
                              </td>
                              <td className="w-5 select-none px-1.5 py-0.5 font-bold">{prefix}</td>
                              <td className="whitespace-pre px-2 py-0.5">{line.content}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full min-w-[600px] table-fixed border-collapse">
                      <thead className="sticky top-0 bg-slate-100 text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                        <tr>
                          <th className="w-11 border-b border-r border-slate-200 px-2 py-1.5 text-right dark:border-slate-800">
                            #
                          </th>
                          <th className="w-1/2 border-b border-r border-slate-200 px-2 py-1.5 text-left dark:border-slate-800">
                            Original
                          </th>
                          <th className="w-11 border-b border-r border-slate-200 px-2 py-1.5 text-right dark:border-slate-800">
                            #
                          </th>
                          <th className="w-1/2 border-b border-slate-200 px-2 py-1.5 text-left dark:border-slate-800">
                            Modified
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {diffResult.sideBySideRows
                          .slice(0, MAX_RENDERED_DIFF_ROWS)
                          .map((row, idx) => {
                            const leftClass =
                              row.leftType === 'removed'
                                ? 'bg-rose-50 text-rose-950 dark:bg-rose-950/40 dark:text-rose-200'
                                : row.leftType === 'empty'
                                  ? 'bg-slate-50/80 dark:bg-slate-900/40'
                                  : 'text-slate-800 dark:text-slate-200';
                            const rightClass =
                              row.rightType === 'added'
                                ? 'bg-emerald-50 text-emerald-950 dark:bg-emerald-950/40 dark:text-emerald-200'
                                : row.rightType === 'empty'
                                  ? 'bg-slate-50/80 dark:bg-slate-900/40'
                                  : 'text-slate-800 dark:text-slate-200';
                            return (
                              <tr key={idx}>
                                <td
                                  className={`select-none border-r border-slate-200/70 px-2 py-0.5 text-right text-[11px] text-slate-400 tabular-nums dark:border-slate-800 ${leftClass}`}
                                >
                                  {row.leftLineNumber ?? ''}
                                </td>
                                <td
                                  className={`overflow-x-auto whitespace-pre border-r border-slate-200 px-2 py-0.5 dark:border-slate-800 ${leftClass}`}
                                >
                                  {row.leftContent ?? ''}
                                </td>
                                <td
                                  className={`select-none border-r border-slate-200/70 px-2 py-0.5 text-right text-[11px] text-slate-400 tabular-nums dark:border-slate-800 ${rightClass}`}
                                >
                                  {row.rightLineNumber ?? ''}
                                </td>
                                <td
                                  className={`overflow-x-auto whitespace-pre px-2 py-0.5 ${rightClass}`}
                                >
                                  {row.rightContent ?? ''}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
