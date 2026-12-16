import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  Download,
  FileSpreadsheet,
  FileText,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { ToolWorkspace } from '../../components/engine';
import type { ToolWorkspaceProps } from '../../types/tool';
import { downloadBlob, formatFileSize } from '../../services/fileService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import { DOCX_THEMES, type DocxThemeId } from '../../services/documents/docxService';
import {
  SAMPLE_SPREADSHEET_CSV,
  convertWorkbookToWordDocx,
  loadSpreadsheetOrCsvFile,
  unifiedFromCsvText,
  type UnifiedTabularData,
} from '../../services/documents/excelConvertService';

const THEME_LIST = Object.values(DOCX_THEMES);

const ExcelToWordTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {

  const [data, setData] = useState<UnifiedTabularData | null>(null);
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [activePreviewSheet, setActivePreviewSheet] = useState<string>('');
  const [documentTitle, setDocumentTitle] = useState<string>('');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [theme, setTheme] = useState<DocxThemeId>('blue');
  const [firstRowAsHeader, setFirstRowAsHeader] = useState<boolean>(true);
  const [repeatHeader, setRepeatHeader] = useState<boolean>(true);
  const [stripedRows, setStripedRows] = useState<boolean>(true);
  const [pageBreakBetweenSheets, setPageBreakBetweenSheets] = useState<boolean>(true);
  const [includeSheetHeadings, setIncludeSheetHeadings] = useState<boolean>(true);
  const [valueMode, setValueMode] = useState<'values' | 'formulas'>('values');
  const [sourceFile, setSourceFile] = useState<File | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyLoadedData = useCallback((loaded: UnifiedTabularData, file: File | null) => {
    setData(loaded);
    setSourceFile(file);
    const names = loaded.sheets.map((s) => s.name);
    setSelectedSheets(names);
    setActivePreviewSheet(names[0] ?? '');
    setDocumentTitle(loaded.fileName.replace(/\.(xlsx|xls|csv|tsv)$/i, ''));
    const maxCols = loaded.sheets.reduce((m, s) => Math.max(m, s.columnCount), 0);
    setOrientation(maxCols > 5 ? 'landscape' : 'portrait');
    setStatusMessage(
      `Loaded "${loaded.fileName}" (${loaded.sheets.length} ${loaded.sheets.length === 1 ? 'worksheet' : 'worksheets'}).`,
    );
  }, []);

  const handleLoadFile = useCallback(
    async (file: File, mode: 'values' | 'formulas' = valueMode) => {
      setIsLoading(true);
      setError(null);
      setStatusMessage(null);
      try {
        const loaded = await loadSpreadsheetOrCsvFile(file, mode);
        applyLoadedData(loaded, file);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to parse spreadsheet file.');
      } finally {
        setIsLoading(false);
      }
    },
    [valueMode, applyLoadedData],
  );

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (handoff) {
      queueMicrotask(() => void handleLoadFile(handoff.file));
    }
  }, [tool.slug, handleLoadFile]);

  const handleLoadSample = useCallback(() => {
    setError(null);
    const sample = unifiedFromCsvText(SAMPLE_SPREADSHEET_CSV, 'quarterly-sales-report.csv', 'csv');
    applyLoadedData(sample, null);
  }, [applyLoadedData]);

  const handleToggleSheet = (name: string) => {
    setSelectedSheets((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name],
    );
  };

  const handleSwitchValueMode = async (nextMode: 'values' | 'formulas') => {
    setValueMode(nextMode);
    if (sourceFile) {
      await handleLoadFile(sourceFile, nextMode);
    }
  };

  const handleConvertAndDownload = async () => {
    if (!data) return;
    setIsExporting(true);
    setError(null);
    setStatusMessage(null);
    try {
      const result = await convertWorkbookToWordDocx(data, {
        documentTitle,
        selectedSheetNames: selectedSheets,
        orientation,
        theme,
        firstRowAsHeader,
        repeatHeader,
        stripedRows,
        pageBreakBetweenSheets,
        includeSheetHeadings,
      });
      downloadBlob(result.blob, result.fileName);
      setStatusMessage(
        `Downloaded ${result.fileName} (${result.exportedSheets} ${result.exportedSheets === 1 ? 'sheet' : 'sheets'} · ${result.exportedRows.toLocaleString()} rows · ${formatFileSize(result.blob.size)}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build Word (.docx) document.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleClear = () => {
    setData(null);
    setSourceFile(null);
    setSelectedSheets([]);
    setActivePreviewSheet('');
    setDocumentTitle('');
    setError(null);
    setStatusMessage(null);
  };

  const previewSheet =
    data?.sheets.find((s) => s.name === activePreviewSheet) ?? data?.sheets[0] ?? null;
  const activePalette = DOCX_THEMES[theme];
  const previewRows = previewSheet ? previewSheet.matrix.slice(0, 40) : [];

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) void handleLoadFile(file);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
            : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          aria-label="Upload Excel or CSV file"
          accept=".xlsx,.xls,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void handleLoadFile(file);
            e.target.value = '';
          }}
        />
        <div className="mx-auto flex max-w-xl flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
            <FileSpreadsheet className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Drop an Excel (.xlsx / .xls) or CSV file here
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Converts spreadsheets into formatted Microsoft Word (.docx) tables locally in your browser (up to 25 MB).
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={isLoading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{isLoading ? 'Reading Workbook…' : 'Choose Excel / CSV File'}</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Load Sample Sheet</span>
            </button>
            {data && (
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {statusMessage}
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Settings Panel */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Word (.docx) Settings
                </h2>
              </div>
              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {selectedSheets.length}/{data.sheets.length} sheets
              </span>
            </div>

            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">Document Title</span>
              <input
                type="text"
                aria-label="Word document title"
                value={documentTitle}
                onChange={(e) => setDocumentTitle(e.target.value)}
                placeholder="Optional report heading"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-950"
              />
            </label>

            {/* Worksheet selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Worksheets to Export</span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSheets(
                      selectedSheets.length === data.sheets.length
                        ? []
                        : data.sheets.map((s) => s.name),
                    )
                  }
                  className="text-[11px] font-medium text-blue-600 hover:underline dark:text-blue-400"
                >
                  {selectedSheets.length === data.sheets.length ? 'Unselect All' : 'Select All'}
                </button>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                {data.sheets.map((sheet) => {
                  const checked = selectedSheets.includes(sheet.name);
                  return (
                    <button
                      key={sheet.name}
                      type="button"
                      onClick={() => handleToggleSheet(sheet.name)}
                      className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <span className="flex items-center gap-2 truncate text-slate-800 dark:text-slate-200">
                        {checked ? (
                          <CheckSquare className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
                        ) : (
                          <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className="truncate">{sheet.name}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-500">
                        {sheet.rowCount}×{sheet.columnCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Orientation & Theme */}
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Orientation</span>
                <select
                  aria-label="Page orientation"
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="portrait">Portrait (A4)</option>
                  <option value="landscape">Landscape (Wide)</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Table Theme</span>
                <select
                  aria-label="Word table theme"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value as DocxThemeId)}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {THEME_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {data.sourceKind === 'excel' && (
              <label className="block space-y-1 text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">Cell Output</span>
                <select
                  aria-label="Cell value mode"
                  value={valueMode}
                  onChange={(e) => void handleSwitchValueMode(e.target.value as 'values' | 'formulas')}
                  className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="values">Formatted Display Values</option>
                  <option value="formulas">Raw Excel Formulas (=SUM...)</option>
                </select>
              </label>
            )}

            <div className="space-y-2 border-t border-slate-100 pt-3 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={firstRowAsHeader}
                  onChange={(e) => setFirstRowAsHeader(e.target.checked)}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                <span>Style first row as bold table header</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={repeatHeader}
                  disabled={!firstRowAsHeader}
                  onChange={(e) => setRepeatHeader(e.target.checked)}
                  className="h-4 w-4 rounded accent-blue-600 disabled:opacity-40"
                />
                <span>Repeat header row across page breaks</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={stripedRows}
                  onChange={(e) => setStripedRows(e.target.checked)}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                <span>Alternating zebra row shading</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeSheetHeadings}
                  onChange={(e) => setIncludeSheetHeadings(e.target.checked)}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                <span>Include worksheet name headings</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={pageBreakBetweenSheets}
                  onChange={(e) => setPageBreakBetweenSheets(e.target.checked)}
                  className="h-4 w-4 rounded accent-blue-600"
                />
                <span>Page break between worksheets</span>
              </label>
            </div>

            <button
              type="button"
              disabled={isExporting || selectedSheets.length === 0}
              onClick={() => void handleConvertAndDownload()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              <span>{isExporting ? 'Building Word (.docx)…' : 'Download Word (.docx)'}</span>
            </button>
          </div>

          {/* Right Live Word Document Preview */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-slate-100/80 dark:border-slate-800 dark:bg-slate-950/60 lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-2.5 rounded-t-2xl dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-1.5">
                {data.sheets.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setActivePreviewSheet(s.name)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      previewSheet?.name === s.name
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
              {previewSheet && (
                <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  Showing {Math.min(40, previewSheet.rowCount)} of {previewSheet.rowCount.toLocaleString()} rows ·{' '}
                  {orientation}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-auto p-4 sm:p-6">
              <div className="mx-auto max-w-4xl rounded-lg border border-slate-200 bg-white p-6 shadow-md">
                {documentTitle.trim() && (
                  <h3
                    className="mb-1 text-lg font-bold"
                    style={{ color: `#${activePalette.headingColor}` }}
                  >
                    {documentTitle.trim()}
                  </h3>
                )}
                {includeSheetHeadings && previewSheet && (
                  <h4
                    className="mb-3 text-sm font-semibold"
                    style={{ color: `#${activePalette.headingColor}` }}
                  >
                    {previewSheet.name}
                  </h4>
                )}

                {previewRows.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      {firstRowAsHeader && (
                        <thead>
                          <tr>
                            {previewRows[0].map((cell, cIdx) => (
                              <th
                                key={cIdx}
                                className="border px-2.5 py-2 text-left font-semibold"
                                style={{
                                  backgroundColor: `#${activePalette.headerBg}`,
                                  color: `#${activePalette.headerText}`,
                                  borderColor: `#${activePalette.borderColor}`,
                                }}
                              >
                                {cell || '\u00A0'}
                              </th>
                            ))}
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {(firstRowAsHeader ? previewRows.slice(1) : previewRows).map((row, rIdx) => (
                          <tr
                            key={rIdx}
                            style={{
                              backgroundColor:
                                stripedRows && rIdx % 2 === 1
                                  ? `#${activePalette.stripeBg}`
                                  : '#ffffff',
                            }}
                          >
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className="border px-2.5 py-1.5 text-slate-800"
                                style={{ borderColor: `#${activePalette.borderColor}` }}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="py-8 text-center text-xs text-slate-500">
                    This worksheet contains no cells.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
        </div>
      }
    />
  );
};

export default ExcelToWordTool;
