import { ArrowLeftRight, Download, FileSpreadsheet, Loader2, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CsvExportSafetyToggles,
  DataErrorBanner,
  DataWarningList,
} from '../../components/data/DataControlsBar';
import { DataTablePreview } from '../../components/data/DataTablePreview';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { createCsvBlob, serializeCsv } from '../../services/data/csvCoreService';
import {
  cleanExcelSheetMatrix,
  compareExcelSheets,
  EXCEL_FILE_VALIDATION_RULES,
  exportMatrixToXlsxBlob,
  getExcelSheetStringMatrix,
  parseExcelWorkbook,
  type ParsedExcelWorkbook,
} from '../../services/data/excelService';
import { downloadBlob, formatFileSize, generateOutputFilename } from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import type { FileValidationError, ValidatedFileItem } from '../../types/engine';
import type { ToolDefinition } from '../../types/tool';

export default function ExcelViewerTool({ tool }: { tool: ToolDefinition }) {
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<FileValidationError[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [workbook, setWorkbook] = useState<ParsedExcelWorkbook | null>(null);
  const [activeSheetIndex, setActiveSheetIndex] = useState(0);
  const [valueMode, setValueMode] = useState<'values' | 'formulas'>('values');
  const [protectFormulaInjection, setProtectFormulaInjection] = useState(true);
  const [includeUtf8Bom, setIncludeUtf8Bom] = useState(true);

  // Stage 24 sheet cleanup & intra-workbook comparison
  const [removeEmptyRows, setRemoveEmptyRows] = useState(false);
  const [removeEmptyCols, setRemoveEmptyCols] = useState(false);
  const [removeDuplicates, setRemoveDuplicates] = useState(false);
  const [showCompare, setShowCompare] = useState(false);
  const [compareLeftIdx, setCompareLeftIdx] = useState(0);
  const [compareRightIdx, setCompareRightIdx] = useState(1);

  const handleFilesSelected = async (incoming: FileList | File[]) => {
    setParseError(null);
    setValidationErrors([]);
    const list = Array.from(incoming).slice(0, 1);
    const result = await validateFiles(list, [], {
      ...EXCEL_FILE_VALIDATION_RULES,
      maxFiles: 1,
    });

    if (result.errors.length > 0) {
      setValidationErrors(result.errors);
      return;
    }

    const picked = result.accepted[0];
    if (!picked) return;

    setFiles([picked]);
    setIsLoading(true);
    try {
      const parsed = await parseExcelWorkbook(picked.file);
      setWorkbook(parsed);
      setActiveSheetIndex(0);
      setCompareLeftIdx(0);
      setCompareRightIdx(Math.min(1, Math.max(0, parsed.sheets.length - 1)));
      setValueMode('values');
      setRemoveEmptyRows(false);
      setRemoveEmptyCols(false);
      setRemoveDuplicates(false);
      setShowCompare(false);
    } catch (err) {
      setWorkbook(null);
      setParseError(err instanceof Error ? err.message : 'Unable to inspect Excel file.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    setFiles([]);
    setWorkbook(null);
    setValidationErrors([]);
    setParseError(null);
    setActiveSheetIndex(0);
    setShowCompare(false);
  };

  const activeSheet = workbook?.sheets[activeSheetIndex] ?? null;

  const rawMatrix = useMemo(() => {
    if (!activeSheet) return [];
    return getExcelSheetStringMatrix(activeSheet, valueMode);
  }, [activeSheet, valueMode]);

  const cleanupResult = useMemo(() => {
    if (!removeEmptyRows && !removeEmptyCols && !removeDuplicates) {
      return { rows: rawMatrix, removedRows: 0, removedCols: 0, removedDuplicates: 0 };
    }
    return cleanExcelSheetMatrix(rawMatrix, {
      removeEmptyRows,
      removeEmptyCols,
      removeDuplicates,
    });
  }, [rawMatrix, removeEmptyRows, removeEmptyCols, removeDuplicates]);

  const activeHeaders = useMemo(() => {
    if (!activeSheet) return [];
    const maxCols = cleanupResult.rows.reduce((m, r) => Math.max(m, r.length), 0);
    if (!removeEmptyCols) return activeSheet.headers;
    return activeSheet.headers.slice(0, maxCols);
  }, [activeSheet, cleanupResult.rows, removeEmptyCols]);

  const formulaMatrix = useMemo(() => {
    if (!activeSheet || removeEmptyRows || removeEmptyCols || removeDuplicates) return undefined;
    return activeSheet.rows.map((row) => row.map((cell) => cell.formula));
  }, [activeSheet, removeEmptyRows, removeEmptyCols, removeDuplicates]);

  const sheetDiff = useMemo(() => {
    if (!showCompare || !workbook || workbook.sheets.length < 2) return null;
    const left = workbook.sheets[compareLeftIdx];
    const right = workbook.sheets[compareRightIdx];
    if (!left || !right) return null;
    return compareExcelSheets(
      { name: left.name, rows: getExcelSheetStringMatrix(left, valueMode) },
      { name: right.name, rows: getExcelSheetStringMatrix(right, valueMode) },
    );
  }, [showCompare, workbook, compareLeftIdx, compareRightIdx, valueMode]);

  const handleExportActiveSheetCsv = () => {
    if (!workbook || !activeSheet) return;
    const rowsToExport = cleanupResult.rows;
    const [hdr = [], ...body] = rowsToExport;
    const csvText = serializeCsv(hdr, body, {
      delimiter: ',',
      protectFormulaInjection,
      includeUtf8Bom,
    });
    const fileName = generateOutputFilename(workbook.fileName, activeSheet.name, '.csv');
    downloadBlob(createCsvBlob(csvText), fileName);
  };

  const handleExportActiveSheetXlsx = async () => {
    if (!workbook || !activeSheet) return;
    const [hdr = [], ...body] = cleanupResult.rows;
    const blob = await exportMatrixToXlsxBlob(hdr, body, activeSheet.name);
    const fileName = generateOutputFilename(workbook.fileName, `${activeSheet.name}-cleaned`, '.xlsx');
    downloadBlob(blob, fileName);
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <FileUploader
            files={files}
            multiple={false}
            validationRules={{ ...EXCEL_FILE_VALIDATION_RULES, maxFiles: 1 }}
            validationErrors={validationErrors}
            onFilesSelected={handleFilesSelected}
            onRemoveFile={handleClear}
            onClearAll={handleClear}
            title="Upload an Excel workbook (.xlsx or .xls)"
            description="Inspect multiple worksheets, compare sheets, remove empty rows/columns or duplicates, and export to CSV or XLSX locally."
          />

          {isLoading && (
            <div className="flex items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-8 text-sm font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden="true" />
              Loading Excel engine and parsing worksheets locally…
            </div>
          )}

          <DataErrorBanner message={parseError} />

          {workbook && activeSheet && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              {/* Workbook Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {workbook.fileName}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {formatFileSize(workbook.fileSizeBytes)} · {workbook.sheetNames.length}{' '}
                      {workbook.sheetNames.length === 1 ? 'worksheet' : 'worksheets'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeSheet.hasFormulas && (
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => setValueMode('values')}
                        className={`min-h-9 rounded-md px-2.5 py-1 font-semibold transition ${
                          valueMode === 'values'
                            ? 'bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Values
                      </button>
                      <button
                        type="button"
                        onClick={() => setValueMode('formulas')}
                        className={`min-h-9 rounded-md px-2.5 py-1 font-semibold transition ${
                          valueMode === 'formulas'
                            ? 'bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-400'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Formulas
                      </button>
                    </div>
                  )}

                  {workbook.sheets.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => setShowCompare((v) => !v)}
                      className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
                        showCompare
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                      }`}
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
                      Compare Sheets
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleExportActiveSheetCsv}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export Sheet as CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExportActiveSheetXlsx()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export Cleaned XLSX
                  </button>
                </div>
              </div>

              {/* Mobile-friendly scrollable Sheet Tabs */}
              <div
                role="tablist"
                aria-label="Excel worksheets"
                className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 pb-3 dark:border-slate-800"
              >
                {workbook.sheets.map((sheet, idx) => {
                  const isActive = idx === activeSheetIndex;
                  return (
                    <button
                      key={sheet.name}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveSheetIndex(idx)}
                      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-900'
                      }`}
                    >
                      <span>{sheet.name}</span>
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {sheet.rowCount}×{sheet.columnCount}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Cleanup Controls */}
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                  <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                  Sheet Cleanup:
                </span>
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={removeEmptyRows}
                    onChange={(e) => setRemoveEmptyRows(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Remove empty rows
                </label>
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={removeEmptyCols}
                    onChange={(e) => setRemoveEmptyCols(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Remove empty columns
                </label>
                <label className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={removeDuplicates}
                    onChange={(e) => setRemoveDuplicates(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Remove duplicate rows
                </label>
                {(cleanupResult.removedRows > 0 ||
                  cleanupResult.removedCols > 0 ||
                  cleanupResult.removedDuplicates > 0) && (
                  <span className="rounded bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Cleaned: -{cleanupResult.removedRows} empty rows, -{cleanupResult.removedCols} empty cols, -
                    {cleanupResult.removedDuplicates} duplicates
                  </span>
                )}
              </div>

              {/* Intra-Workbook Sheet Comparison */}
              {showCompare && sheetDiff && (
                <div className="space-y-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 dark:border-indigo-900/50 dark:bg-indigo-950/20">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">Compare:</span>
                    <select
                      aria-label="Left sheet to compare"
                      value={compareLeftIdx}
                      onChange={(e) => setCompareLeftIdx(Number(e.target.value))}
                      className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      {workbook.sheets.map((s, i) => (
                        <option key={s.name} value={i}>{s.name}</option>
                      ))}
                    </select>
                    <span className="text-slate-500">vs</span>
                    <select
                      aria-label="Right sheet to compare"
                      value={compareRightIdx}
                      onChange={(e) => setCompareRightIdx(Number(e.target.value))}
                      className="min-h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                    >
                      {workbook.sheets.map((s, i) => (
                        <option key={s.name} value={i}>{s.name}</option>
                      ))}
                    </select>
                    <span className="rounded bg-white px-2 py-1 font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      {sheetDiff.differenceCount.toLocaleString()} differing cell{sheetDiff.differenceCount === 1 ? '' : 's'}
                    </span>
                  </div>
                  {sheetDiff.differences.length > 0 ? (
                    <div className="max-h-52 overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900">
                          <tr>
                            <th className="px-2.5 py-1.5">Cell</th>
                            <th className="px-2.5 py-1.5">{sheetDiff.leftName}</th>
                            <th className="px-2.5 py-1.5">{sheetDiff.rightName}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {sheetDiff.differences.map((d) => (
                            <tr key={`${d.row}-${d.column}`}>
                              <td className="px-2.5 py-1 font-mono font-semibold">{d.address}</td>
                              <td className="px-2.5 py-1 font-mono text-rose-700 dark:text-rose-300">{d.leftValue || '(empty)'}</td>
                              <td className="px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-300">{d.rightValue || '(empty)'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      Both worksheets have identical cell values.
                    </p>
                  )}
                </div>
              )}

              <DataWarningList
                warnings={[
                  ...workbook.warnings,
                  'Cleaned XLSX exports preserve tabular values only; original macros, formulas, and styling are not re-written.',
                ]}
              />

              <CsvExportSafetyToggles
                protectFormulaInjection={protectFormulaInjection}
                onToggleFormulaProtection={setProtectFormulaInjection}
                includeUtf8Bom={includeUtf8Bom}
                onToggleUtf8Bom={setIncludeUtf8Bom}
              />

              <DataTablePreview
                caption={`Worksheet: ${activeSheet.name}`}
                headers={activeHeaders}
                rows={cleanupResult.rows}
                cellFormulas={formulaMatrix}
                emptyMessage={`Worksheet "${activeSheet.name}" is empty.`}
              />
            </div>
          )}
        </div>
      }
    />
  );
}
