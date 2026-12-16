import { AlertTriangle, ArrowDown, ArrowUp, Download, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  CopyTextButton,
  CsvExportSafetyToggles,
  DataErrorBanner,
  DataWarningList,
  ResolvedDelimiterSelect,
} from '../../components/data/DataControlsBar';
import { DataTablePreview } from '../../components/data/DataTablePreview';
import { FileUploader } from '../../components/engine/FileUploader';
import { SendToToolMenu } from '../../components/engine/SendToToolMenu';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import {
  createCsvBlob,
  CSV_FILE_VALIDATION_RULES,
  CSV_MAX_FILE_SIZE_BYTES,
  parseCsvText,
  SAMPLE_CSV_ORDERS_A,
  SAMPLE_CSV_ORDERS_B,
  type ResolvedCsvDelimiter,
} from '../../services/data/csvCoreService';
import {
  mergeCsvDatasets,
  type CsvMergeMode,
  type NamedCsvDataset,
} from '../../services/data/csvOperationsService';
import { downloadBlob, readFileAsText } from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import type { FileValidationError, ValidatedFileItem } from '../../types/engine';
import type { ToolDefinition } from '../../types/tool';

export default function CsvMergerTool({ tool }: { tool: ToolDefinition }) {
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [datasets, setDatasets] = useState<NamedCsvDataset[]>([]);
  const [validationErrors, setValidationErrors] = useState<FileValidationError[]>([]);
  const [mergeMode, setMergeMode] = useState<CsvMergeMode>('flexible');
  const [ignoreHeaderCase, setIgnoreHeaderCase] = useState(false);
  const [removeDuplicates, setRemoveDuplicates] = useState(false);
  const [outputDelimiter, setOutputDelimiter] = useState<ResolvedCsvDelimiter>(',');
  const [protectFormulaInjection, setProtectFormulaInjection] = useState(true);
  const [includeUtf8Bom, setIncludeUtf8Bom] = useState(true);

  const handleFilesSelected = async (incoming: FileList | File[]) => {
    setValidationErrors([]);
    const list = Array.from(incoming);
    const result = await validateFiles(list, files, {
      ...CSV_FILE_VALIDATION_RULES,
      maxFiles: 25,
      maxTotalSizeBytes: CSV_MAX_FILE_SIZE_BYTES * 2,
    });

    if (result.errors.length > 0) {
      setValidationErrors(result.errors);
    }

    if (result.accepted.length === 0) return;

    const newDatasets: NamedCsvDataset[] = [];
    for (const item of result.accepted) {
      const text = await readFileAsText(item.file);
      const table = parseCsvText(text, { delimiter: 'auto', hasHeaderRow: true });
      newDatasets.push({
        id: item.id,
        fileName: item.name,
        table,
      });
    }

    setFiles((prev) => [...prev, ...result.accepted]);
    setDatasets((prev) => [...prev, ...newDatasets]);
  };

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (handoff) {
      queueMicrotask(() => void handleFilesSelected([handoff.file]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.slug]);

  const handleLoadExamplePair = () => {
    setValidationErrors([]);
    setFiles([]);
    const tableA = parseCsvText(SAMPLE_CSV_ORDERS_A, { delimiter: ',', hasHeaderRow: true });
    const tableB = parseCsvText(SAMPLE_CSV_ORDERS_B, { delimiter: ',', hasHeaderRow: true });
    setDatasets([
      { id: 'sample-a', fileName: 'orders-jan-part1.csv', table: tableA },
      { id: 'sample-b', fileName: 'orders-jan-part2.csv', table: tableB },
    ]);
  };

  const handleMoveDataset = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= datasets.length) return;
    setDatasets((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setFiles((prev) => {
      if (prev.length !== datasets.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleRemoveDataset = (id: string) => {
    setDatasets((prev) => prev.filter((d) => d.id !== id));
    setFiles((prev) => prev.filter((f) => f.id !== id));
  };

  const handleClearAll = () => {
    setFiles([]);
    setDatasets([]);
    setValidationErrors([]);
  };

  const mergeResult = useMemo(() => {
    if (datasets.length < 2) return null;
    return mergeCsvDatasets(datasets, {
      mode: mergeMode,
      ignoreHeaderCase,
      removeDuplicates,
      delimiter: outputDelimiter,
      protectFormulaInjection,
      includeUtf8Bom,
    });
  }, [
    datasets,
    mergeMode,
    ignoreHeaderCase,
    removeDuplicates,
    outputDelimiter,
    protectFormulaInjection,
    includeUtf8Bom,
  ]);

  const handleDownloadMerged = () => {
    if (!mergeResult?.ok || !mergeResult.csvText) return;
    downloadBlob(createCsvBlob(mergeResult.csvText), 'merged-data.csv');
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          <div className="space-y-3">
            <FileUploader
              files={files}
              multiple
              validationRules={{ ...CSV_FILE_VALIDATION_RULES, maxFiles: 25, maxTotalSizeBytes: CSV_MAX_FILE_SIZE_BYTES * 2 }}
              validationErrors={validationErrors}
              onFilesSelected={handleFilesSelected}
              onRemoveFile={handleRemoveDataset}
              onClearAll={handleClearAll}
              onReorderFiles={handleMoveDataset}
              title="Upload two or more CSV files to merge"
              description="Files are merged vertically in the exact order shown below. Original files are never altered."
            />

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleLoadExamplePair}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Load Example CSV Pair
              </button>
              {datasets.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear All
                </button>
              )}
            </div>
          </div>

          {/* Merge Queue & Order */}
          {datasets.length > 0 && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Merge Order ({datasets.length} {datasets.length === 1 ? 'file' : 'files'})
                </h2>
                {datasets.length < 2 && (
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
                    Add at least one more CSV file to merge.
                  </span>
                )}
              </div>

              <ol className="space-y-2">
                {datasets.map((ds, idx) => (
                  <li
                    key={ds.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-indigo-100 font-mono text-[11px] font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                        {idx + 1}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {ds.fileName}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {ds.table.rowCount.toLocaleString()} rows · {ds.table.columnCount} columns
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveDataset(idx, idx - 1)}
                        aria-label={`Move ${ds.fileName} up`}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 dark:hover:bg-slate-800"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === datasets.length - 1}
                        onClick={() => handleMoveDataset(idx, idx + 1)}
                        aria-label={`Move ${ds.fileName} down`}
                        className="rounded p-1 text-slate-500 hover:bg-slate-200/70 disabled:opacity-30 dark:hover:bg-slate-800"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveDataset(ds.id)}
                        aria-label={`Remove ${ds.fileName}`}
                        className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>

              {/* Merge Settings */}
              <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="csv-merge-mode"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Header matching
                  </label>
                  <select
                    id="csv-merge-mode"
                    value={mergeMode}
                    onChange={(e) => setMergeMode(e.target.value as CsvMergeMode)}
                    className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <option value="flexible">Flexible union (keep all columns)</option>
                    <option value="strict">Strict match (require identical headers)</option>
                  </select>
                </div>

                <ResolvedDelimiterSelect
                  id="csv-merge-delimiter"
                  label="Output delimiter"
                  value={outputDelimiter}
                  onChange={setOutputDelimiter}
                />

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={ignoreHeaderCase}
                    onChange={(e) => setIgnoreHeaderCase(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  Ignore header case
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={removeDuplicates}
                    onChange={(e) => setRemoveDuplicates(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  Remove exact duplicate rows
                </label>
              </div>

              {mergeResult?.ok && mergeResult.duplicateCountDetected > 0 && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                  <span>
                    {removeDuplicates
                      ? `Warning: ${mergeResult.duplicateCountRemoved.toLocaleString()} exact duplicate ${
                          mergeResult.duplicateCountRemoved === 1 ? 'row will be' : 'rows will be'
                        } excluded from the merged download. Your original files remain untouched.`
                      : `${mergeResult.duplicateCountDetected.toLocaleString()} exact duplicate ${
                          mergeResult.duplicateCountDetected === 1 ? 'row was' : 'rows were'
                        } detected across your files and are currently preserved. Enable "Remove exact duplicate rows" only if you intend to drop them.`}
                  </span>
                </div>
              )}

              <CsvExportSafetyToggles
                protectFormulaInjection={protectFormulaInjection}
                onToggleFormulaProtection={setProtectFormulaInjection}
                includeUtf8Bom={includeUtf8Bom}
                onToggleUtf8Bom={setIncludeUtf8Bom}
                protectedCellCount={mergeResult?.protectedFormulaCells}
              />
            </div>
          )}

          {mergeResult && !mergeResult.ok && <DataErrorBanner message={mergeResult.error ?? null} />}
          {mergeResult?.ok && <DataWarningList warnings={mergeResult.warnings} />}

          {/* Merged Result & Preview */}
          {mergeResult?.ok && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Merged: {mergeResult.mergedRowCount.toLocaleString()} rows ·{' '}
                    {mergeResult.headers.length} columns
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    ({mergeResult.totalInputRows.toLocaleString()} input rows combined
                    {mergeResult.duplicateCountRemoved > 0
                      ? `, ${mergeResult.duplicateCountRemoved} duplicate rows removed`
                      : ''}
                    )
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <CopyTextButton text={mergeResult.csvText} label="Copy Merged CSV" />
                  <button
                    type="button"
                    onClick={handleDownloadMerged}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download Merged CSV
                  </button>
                  <SendToToolMenu
                    getFilePayload={() => {
                      if (!mergeResult?.ok || !mergeResult.csvText) return null;
                      return {
                        blob: createCsvBlob(mergeResult.csvText),
                        fileName: 'merged-data.csv',
                        mimeType: 'text/csv',
                      };
                    }}
                    mimeType="text/csv"
                    fileName="merged-data.csv"
                    currentSlug={tool.slug}
                  />
                </div>
              </div>

              <DataTablePreview
                caption="Merged CSV Preview"
                headers={mergeResult.headers}
                rows={mergeResult.rows}
              />
            </div>
          )}
        </div>
      }
    />
  );
}
