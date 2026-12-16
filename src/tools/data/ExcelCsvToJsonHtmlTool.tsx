import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileJson,
  FileSpreadsheet,
  Sparkles,
  Table2,
  Upload,
} from 'lucide-react';
import { SendToToolMenu, ToolWorkspace } from '../../components/engine';
import type { ToolWorkspaceProps } from '../../types/tool';
import { downloadBlob, sanitizeFilename } from '../../services/fileService';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import {
  SAMPLE_SPREADSHEET_CSV,
  convertSheetToHtmlTable,
  convertTabularToJson,
  loadSpreadsheetOrCsvFile,
  unifiedFromCsvText,
  type ExcelToHtmlOptions,
  type ExcelToJsonOptions,
  type UnifiedTabularData,
} from '../../services/documents/excelConvertService';

const ExcelCsvToJsonHtmlTool: React.FC<ToolWorkspaceProps> = ({ tool }) => {

  const [data, setData] = useState<UnifiedTabularData>(() =>
    unifiedFromCsvText(SAMPLE_SPREADSHEET_CSV, 'sample-products.csv', 'pasted'),
  );
  const [rawCsvInput, setRawCsvInput] = useState<string>(SAMPLE_SPREADSHEET_CSV);
  const [activeSheetIdx, setActiveSheetIdx] = useState<number>(0);
  const [outputMode, setOutputMode] = useState<'json' | 'html'>('json');
  const [htmlViewMode, setHtmlViewMode] = useState<'preview' | 'code'>('preview');

  // JSON options
  const [jsonShape, setJsonShape] = useState<ExcelToJsonOptions['shape']>('objects');
  const [firstRowAsHeader, setFirstRowAsHeader] = useState<boolean>(true);
  const [parseTypes, setParseTypes] = useState<boolean>(true);
  const [trimValues, setTrimValues] = useState<boolean>(true);
  const [keyColumnIndex, setKeyColumnIndex] = useState<number>(0);
  const [indent, setIndent] = useState<0 | 2 | 4>(2);

  // HTML Table options
  const [htmlPreset, setHtmlPreset] = useState<ExcelToHtmlOptions['stylePreset']>('styled');
  const [stripedRows, setStripedRows] = useState<boolean>(true);
  const [responsiveWrapper, setResponsiveWrapper] = useState<boolean>(true);
  const [tableCaption, setTableCaption] = useState<string>('');
  const [accentColor, setAccentColor] = useState<string>('#1e40af');

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleLoadFile = useCallback(async (file: File) => {
    setIsLoading(true);
    setError(null);
    setStatusMessage(null);
    try {
      const loaded = await loadSpreadsheetOrCsvFile(file, 'values');
      setData(loaded);
      setActiveSheetIdx(0);
      setKeyColumnIndex(0);
      if (loaded.sourceKind === 'csv') {
        setRawCsvInput(
          loaded.sheets[0]?.matrix.map((r) => r.join(',')).join('\n') ?? '',
        );
      }
      setStatusMessage(
        `Loaded "${loaded.fileName}" (${loaded.sheets.length} ${loaded.sheets.length === 1 ? 'sheet' : 'sheets'}).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to parse spreadsheet or CSV file.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (handoff) {
      queueMicrotask(() => void handleLoadFile(handoff.file));
    }
  }, [tool.slug, handleLoadFile]);

  const handlePasteCsvChange = (text: string) => {
    setRawCsvInput(text);
    setError(null);
    const parsed = unifiedFromCsvText(text, 'pasted-data.csv', 'pasted');
    setData(parsed);
    setActiveSheetIdx(0);
  };

  const handleLoadSample = () => {
    setRawCsvInput(SAMPLE_SPREADSHEET_CSV);
    setData(unifiedFromCsvText(SAMPLE_SPREADSHEET_CSV, 'sample-products.csv', 'pasted'));
    setActiveSheetIdx(0);
    setError(null);
    setStatusMessage('Loaded sample spreadsheet dataset.');
  };

  const activeSheet = data.sheets[activeSheetIdx] ?? data.sheets[0];

  const headerOptions = useMemo(() => {
    if (!activeSheet || activeSheet.matrix.length === 0) return [];
    const first = activeSheet.matrix[0];
    return first.map((h, i) => ({
      index: i,
      label: firstRowAsHeader && h.trim() ? h.trim() : `Column ${i + 1}`,
    }));
  }, [activeSheet, firstRowAsHeader]);

  const jsonOutput = useMemo(
    () =>
      convertTabularToJson(data, activeSheetIdx, {
        shape: jsonShape,
        firstRowAsHeader,
        parseTypes,
        trimValues,
        keyColumnIndex,
        indent,
      }),
    [data, activeSheetIdx, jsonShape, firstRowAsHeader, parseTypes, trimValues, keyColumnIndex, indent],
  );

  const htmlOutput = useMemo(
    () =>
      activeSheet
        ? convertSheetToHtmlTable(activeSheet, {
            stylePreset: htmlPreset,
            firstRowAsHeader,
            stripedRows,
            responsiveWrapper,
            caption: tableCaption,
            accentColor,
            title: data.fileName,
          })
        : { htmlText: '<table><tbody></tbody></table>', rowCount: 0 },
    [
      activeSheet,
      htmlPreset,
      firstRowAsHeader,
      stripedRows,
      responsiveWrapper,
      tableCaption,
      accentColor,
      data.fileName,
    ],
  );

  const activeOutputText = outputMode === 'json' ? jsonOutput.jsonText : htmlOutput.htmlText;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeOutputText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard access was denied. Select the output text and copy manually.');
    }
  };

  const handleDownload = () => {
    const stem = sanitizeFilename(
      data.fileName.replace(/\.(xlsx|xls|csv|tsv)$/i, ''),
      'spreadsheet',
    );
    const isJson = outputMode === 'json';
    const blob = new Blob([activeOutputText], {
      type: isJson ? 'application/json;charset=utf-8' : 'text/html;charset=utf-8',
    });
    const fileName = `${stem}${isJson ? '.json' : '-table.html'}`;
    downloadBlob(blob, fileName);
    setStatusMessage(`Downloaded ${fileName}.`);
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
      {/* Top Bar: Upload + Mode Switcher + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Output format switcher"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            <button
              type="button"
              aria-pressed={outputMode === 'json'}
              onClick={() => setOutputMode('json')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                outputMode === 'json'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>JSON Output</span>
            </button>
            <button
              type="button"
              aria-pressed={outputMode === 'html'}
              onClick={() => setOutputMode('html')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                outputMode === 'html'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>HTML Table</span>
            </button>
          </div>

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
          <button
            type="button"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{isLoading ? 'Loading…' : 'Upload Excel / CSV'}</span>
          </button>

          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Sample</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span>{copied ? 'Copied' : `Copy ${outputMode === 'json' ? 'JSON' : 'HTML'}`}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download {outputMode === 'json' ? '.json' : '.html'}</span>
          </button>
          {outputMode === 'json' && (
            <SendToToolMenu
              getFilePayload={() => {
                const stem = sanitizeFilename(
                  data.fileName.replace(/\.(xlsx|xls|csv|tsv)$/i, ''),
                  'spreadsheet',
                );
                return {
                  blob: new Blob([jsonOutput.jsonText], {
                    type: 'application/json;charset=utf-8',
                  }),
                  fileName: `${stem}.json`,
                  mimeType: 'application/json',
                };
              }}
              mimeType="application/json"
              fileName="output.json"
              currentSlug={tool.slug}
              compact
            />
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
        >
          {statusMessage}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: Input & Conversion Options */}
        <div className="space-y-4 lg:col-span-5">
          {/* File Drop + Paste CSV */}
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
            className={`space-y-2.5 rounded-2xl border p-4 transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30'
                : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>{data.fileName}</span>
              </span>
              {activeSheet && (
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {activeSheet.rowCount} rows × {activeSheet.columnCount} cols
                </span>
              )}
            </div>

            {data.sheets.length > 1 && (
              <div className="flex flex-wrap gap-1">
                {data.sheets.map((s, idx) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => setActiveSheetIdx(idx)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      idx === activeSheetIdx
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}

            {data.sourceKind !== 'excel' ? (
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Paste CSV / TSV or drop an Excel (.xlsx / .xls) file here
                </span>
                <textarea
                  rows={8}
                  aria-label="CSV input text"
                  value={rawCsvInput}
                  onChange={(e) => handlePasteCsvChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:text-slate-900 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-950 dark:focus:text-slate-100"
                />
              </label>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                Excel workbook loaded with <strong>{data.sheets.length}</strong>{' '}
                {data.sheets.length === 1 ? 'worksheet' : 'worksheets'}. Select a worksheet tab above or drop another file to replace it.
              </div>
            )}
          </div>

          {/* Format-Specific Options */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {outputMode === 'json' ? 'JSON Conversion Options' : 'HTML Table Options'}
            </h3>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={firstRowAsHeader}
                onChange={(e) => setFirstRowAsHeader(e.target.checked)}
                className="h-4 w-4 rounded accent-blue-600"
              />
              <span>Treat first row as column headers</span>
            </label>

            {outputMode === 'json' ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">JSON Structure</span>
                    <select
                      aria-label="JSON output structure"
                      value={jsonShape}
                      onChange={(e) => setJsonShape(e.target.value as ExcelToJsonOptions['shape'])}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="objects">Array of Objects</option>
                      <option value="arrays">2D Array (Rows)</option>
                      <option value="keyed">Keyed Object Map</option>
                      {data.sheets.length > 1 && <option value="workbook">All Sheets Workbook</option>}
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Indentation</span>
                    <select
                      aria-label="JSON indentation"
                      value={indent}
                      onChange={(e) => setIndent(Number(e.target.value) as 0 | 2 | 4)}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value={2}>Pretty (2 spaces)</option>
                      <option value={4}>Pretty (4 spaces)</option>
                      <option value={0}>Minified (1 line)</option>
                    </select>
                  </label>
                </div>

                {jsonShape === 'keyed' && headerOptions.length > 0 && (
                  <label className="block space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Key Column</span>
                    <select
                      aria-label="Key column for keyed JSON"
                      value={keyColumnIndex}
                      onChange={(e) => setKeyColumnIndex(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {headerOptions.map((opt) => (
                        <option key={opt.index} value={opt.index}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="space-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={parseTypes}
                      onChange={(e) => setParseTypes(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span>Auto-convert numbers, booleans &amp; null</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={trimValues}
                      onChange={(e) => setTrimValues(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span>Trim surrounding whitespace</span>
                  </label>
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">HTML Style</span>
                    <select
                      aria-label="HTML table style preset"
                      value={htmlPreset}
                      onChange={(e) => setHtmlPreset(e.target.value as ExcelToHtmlOptions['stylePreset'])}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="styled">Styled Inline Table</option>
                      <option value="semantic">Clean Raw &lt;table&gt;</option>
                      <option value="standalone">Full HTML5 Page</option>
                    </select>
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-300">Header Color</span>
                    <input
                      type="color"
                      aria-label="HTML table header accent color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="h-8 w-full cursor-pointer rounded-lg border border-slate-300 bg-transparent dark:border-slate-700"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">Table Caption (Optional)</span>
                  <input
                    type="text"
                    aria-label="HTML table caption"
                    value={tableCaption}
                    onChange={(e) => setTableCaption(e.target.value)}
                    placeholder="e.g. Quarterly Sales Breakdown"
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:bg-slate-950"
                  />
                </label>

                <div className="space-y-2 pt-1 text-xs text-slate-700 dark:text-slate-300">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={stripedRows}
                      onChange={(e) => setStripedRows(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span>Alternating striped rows</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={responsiveWrapper}
                      onChange={(e) => setResponsiveWrapper(e.target.checked)}
                      className="h-4 w-4 rounded accent-blue-600"
                    />
                    <span>Wrap in horizontal scroll container</span>
                  </label>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right: Output Code / Live Rendered HTML Table Preview */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {outputMode === 'json'
                ? `JSON Output (${jsonOutput.recordCount.toLocaleString()} records)`
                : `HTML Table (${htmlOutput.rowCount.toLocaleString()} rows)`}
            </span>

            {outputMode === 'html' && (
              <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setHtmlViewMode('preview')}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                    htmlViewMode === 'preview'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span>Preview</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHtmlViewMode('code')}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                    htmlViewMode === 'code'
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  <Code2 className="h-3 w-3" />
                  <span>HTML Code</span>
                </button>
              </div>
            )}
          </div>

          <div className="max-h-[560px] flex-1 overflow-auto p-4">
            {outputMode === 'html' && htmlViewMode === 'preview' && activeSheet ? (
              <div className="overflow-x-auto rounded-lg bg-white p-3">
                <table className="w-full border-collapse text-xs">
                  {tableCaption.trim() && (
                    <caption className="pb-2 text-left text-sm font-bold text-slate-900">
                      {tableCaption.trim()}
                    </caption>
                  )}
                  {firstRowAsHeader && activeSheet.matrix[0] && (
                    <thead>
                      <tr>
                        {activeSheet.matrix[0].map((cell, cIdx) => (
                          <th
                            key={cIdx}
                            className="border border-slate-300 px-3 py-2 text-left font-semibold text-white"
                            style={{ backgroundColor: accentColor }}
                          >
                            {cell}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {(firstRowAsHeader ? activeSheet.matrix.slice(1) : activeSheet.matrix)
                      .slice(0, 100)
                      .map((row, rIdx) => (
                        <tr
                          key={rIdx}
                          className={stripedRows && rIdx % 2 === 1 ? 'bg-slate-50' : 'bg-white'}
                        >
                          {row.map((cell, cIdx) => (
                            <td key={cIdx} className="border border-slate-200 px-3 py-2 text-slate-900">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <pre
                aria-label={outputMode === 'json' ? 'Generated JSON output' : 'Generated HTML output'}
                className="whitespace-pre-wrap break-all rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100"
              >
                {activeOutputText}
              </pre>
            )}
          </div>
        </div>
      </div>
        </div>
      }
    />
  );
};

export default ExcelCsvToJsonHtmlTool;
