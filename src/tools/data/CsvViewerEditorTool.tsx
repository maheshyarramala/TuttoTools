import {
  Download,
  FileSpreadsheet,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  CopyTextButton,
  CsvExportSafetyToggles,
  DataErrorBanner,
  DataWarningList,
  DelimiterSelect,
} from '../../components/data/DataControlsBar';
import { DataTablePreview } from '../../components/data/DataTablePreview';
import { SendToToolMenu } from '../../components/engine/SendToToolMenu';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { consumeToolHandoff } from '../../services/toolHandoffService';
import {
  countFormulaTriggerCells,
  CSV_MAX_FILE_SIZE_BYTES,
  createCsvBlob,
  formatDelimiterLabel,
  parseCsvText,
  SAMPLE_CSV_EMPLOYEES,
  serializeCsv,
  validateAndReadCsvFile,
  type CsvDelimiterOption,
  type ResolvedCsvDelimiter,
} from '../../services/data/csvCoreService';
import { decodeBytesWithEncoding, type CsvEncoding } from '../../services/data/advancedDataService';
import { exportMatrixToXlsxBlob } from '../../services/data/excelService';
import { downloadBlob, generateOutputFilename } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';

interface OriginalCsvSnapshot {
  sourceName: string;
  rawText: string;
  headers: string[];
  rows: string[][];
  delimiter: ResolvedCsvDelimiter;
}

export default function CsvViewerEditorTool({ tool }: { tool: ToolDefinition }) {
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [pasteText, setPasteText] = useState('');
  const [delimiterOption, setDelimiterOption] = useState<CsvDelimiterOption>('auto');
  const [hasHeaderRow, setHasHeaderRow] = useState(true);
  const [sourceName, setSourceName] = useState('data.csv');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [resolvedDelimiter, setResolvedDelimiter] = useState<ResolvedCsvDelimiter>(',');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [originalSnapshot, setOriginalSnapshot] = useState<OriginalCsvSnapshot | null>(null);
  const [isModified, setIsModified] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [protectFormulaInjection, setProtectFormulaInjection] = useState(true);
  const [includeUtf8Bom, setIncludeUtf8Bom] = useState(true);
  const [encoding, setEncoding] = useState<CsvEncoding>('utf-8');
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFromCsvText = (
    rawText: string,
    fileName: string,
    nextDelimiter: CsvDelimiterOption = delimiterOption,
    nextHasHeader: boolean = hasHeaderRow,
  ) => {
    setErrorMessage(null);
    // File uploads are validated before reading, but pasted text bypasses that
    // path. Guard here as well so every entry route has the same memory ceiling.
    if (rawText.length > CSV_MAX_FILE_SIZE_BYTES) {
      setErrorMessage('This CSV text is too large for safe browser editing (25 MB limit). Split it into smaller files and try again.');
      return;
    }
    const parsed = parseCsvText(rawText, {
      delimiter: nextDelimiter,
      hasHeaderRow: nextHasHeader,
    });

    if (parsed.headers.length === 0 && parsed.rows.length === 0) {
      setErrorMessage('No CSV rows were detected in the provided input.');
      setHeaders([]);
      setRows([]);
      setWarnings([]);
      setParseErrors([]);
      return;
    }

    setSourceName(fileName);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
    setResolvedDelimiter(parsed.delimiter);
    setWarnings(parsed.warnings);
    setParseErrors(parsed.errors.map((e) => `Row ${e.row}: ${e.message}`));
    setOriginalSnapshot({
      sourceName: fileName,
      rawText,
      headers: [...parsed.headers],
      rows: parsed.rows.map((r) => [...r]),
      delimiter: parsed.delimiter,
    });
    setIsModified(false);
  };

  const handleFile = async (file: File) => {
    setErrorMessage(null);
    setCleanupNotice(null);
    const read = await validateAndReadCsvFile(file);
    if (!read.ok) {
      setErrorMessage(read.error);
      return;
    }
    let decodedText = read.text;
    if (encoding !== 'utf-8') {
      const buf = await file.arrayBuffer();
      decodedText = decodeBytesWithEncoding(buf, encoding);
    }
    setPasteText(decodedText);
    loadFromCsvText(decodedText, read.fileName);
  };

  useEffect(() => {
    const handoff = consumeToolHandoff(tool.slug);
    if (handoff) {
      queueMicrotask(() => void handleFile(handoff.file));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.slug]);

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void handleFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const handleReparse = (nextDelimiter: CsvDelimiterOption, nextHasHeader: boolean) => {
    setDelimiterOption(nextDelimiter);
    setHasHeaderRow(nextHasHeader);
    if (originalSnapshot) {
      loadFromCsvText(
        originalSnapshot.rawText,
        originalSnapshot.sourceName,
        nextDelimiter,
        nextHasHeader,
      );
    }
  };

  const handleCellChange = (rowIndex: number, colIndex: number, value: string) => {
    setRows((prev) =>
      prev.map((row, rIdx) => {
        if (rIdx !== rowIndex) return row;
        const copy = [...row];
        copy[colIndex] = value;
        return copy;
      }),
    );
    setIsModified(true);
  };

  const handleHeaderChange = (colIndex: number, value: string) => {
    setHeaders((prev) => prev.map((h, idx) => (idx === colIndex ? value : h)));
    setIsModified(true);
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, Array<string>(headers.length).fill('')]);
    setIsModified(true);
  };

  const handleDeleteRow = (rowIndex: number) => {
    setRows((prev) => prev.filter((_, idx) => idx !== rowIndex));
    setIsModified(true);
  };

  const handleAddColumn = () => {
    const nextName = `column_${headers.length + 1}`;
    setHeaders((prev) => [...prev, nextName]);
    setRows((prev) => prev.map((row) => [...row, '']));
    setIsModified(true);
  };

  const handleDeleteColumn = (colIndex: number) => {
    if (headers.length <= 1) return;
    setHeaders((prev) => prev.filter((_, idx) => idx !== colIndex));
    setRows((prev) => prev.map((row) => row.filter((_, idx) => idx !== colIndex)));
    setIsModified(true);
  };

  const handleResetEdits = () => {
    if (!originalSnapshot) return;
    setHeaders([...originalSnapshot.headers]);
    setRows(originalSnapshot.rows.map((r) => [...r]));
    setIsModified(false);
  };

  const handleClearAll = () => {
    setPasteText('');
    setHeaders([]);
    setRows([]);
    setWarnings([]);
    setParseErrors([]);
    setErrorMessage(null);
    setOriginalSnapshot(null);
    setIsModified(false);
  };

  const protectedCellCount = useMemo(
    () => (protectFormulaInjection ? countFormulaTriggerCells(headers, rows) : 0),
    [headers, rows, protectFormulaInjection],
  );

  const exportCsvText = useMemo(() => {
    if (headers.length === 0) return '';
    return serializeCsv(headers, rows, {
      delimiter: resolvedDelimiter,
      protectFormulaInjection,
      includeUtf8Bom,
    });
  }, [headers, rows, resolvedDelimiter, protectFormulaInjection, includeUtf8Bom]);

  const handleDownload = () => {
    if (!exportCsvText) return;
    const fileName = generateOutputFilename(sourceName, isModified ? 'edited' : 'export', '.csv');
    downloadBlob(createCsvBlob(exportCsvText), fileName);
  };

  const handleDownloadXlsx = async () => {
    if (headers.length === 0) return;
    const blob = await exportMatrixToXlsxBlob(headers, rows, 'CSV_Data');
    const fileName = generateOutputFilename(sourceName, isModified ? 'edited' : 'export', '.xlsx');
    downloadBlob(blob, fileName);
  };

  const handleRemoveDuplicates = () => {
    const seen = new Set<string>();
    const unique: string[][] = [];
    for (const row of rows) {
      const key = JSON.stringify(row);
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(row);
      }
    }
    const removed = rows.length - unique.length;
    setRows(unique);
    if (removed > 0) setIsModified(true);
    setCleanupNotice(removed > 0 ? `Removed ${removed} duplicate row(s).` : 'No duplicate rows found.');
  };

  const handleTrimAndDropEmpty = () => {
    const cleaned = rows
      .map((row) => row.map((c) => c.trim()))
      .filter((row) => row.some((c) => c !== ''));
    const dropped = rows.length - cleaned.length;
    setRows(cleaned);
    setIsModified(true);
    setCleanupNotice(`Trimmed cells and removed ${dropped} empty row(s).`);
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          {/* Input Mode & Controls */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-950">
                <button
                  type="button"
                  onClick={() => setInputMode('upload')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    inputMode === 'upload'
                      ? 'bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Upload CSV File
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('paste')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                    inputMode === 'paste'
                      ? 'bg-white text-indigo-600 shadow-xs dark:bg-slate-800 dark:text-indigo-400'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Paste CSV Text
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <DelimiterSelect
                  id="csv-editor-delimiter"
                  value={delimiterOption}
                  onChange={(next) => handleReparse(next, hasHeaderRow)}
                />

                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                  Encoding
                  <select
                    aria-label="CSV file encoding"
                    value={encoding}
                    onChange={(e) => setEncoding(e.target.value as CsvEncoding)}
                    className="min-h-10 rounded-lg border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <option value="utf-8">UTF-8</option>
                    <option value="windows-1252">Windows-1252</option>
                    <option value="iso-8859-1">ISO-8859-1</option>
                    <option value="utf-16le">UTF-16 LE</option>
                  </select>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={hasHeaderRow}
                    onChange={(e) => handleReparse(delimiterOption, e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  First row is header
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setPasteText(SAMPLE_CSV_EMPLOYEES);
                    loadFromCsvText(SAMPLE_CSV_EMPLOYEES, 'employees-sample.csv');
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/50 dark:text-indigo-300 dark:hover:bg-indigo-950/80"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Load Example
                </button>

                {headers.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                )}
              </div>
            </div>

            {inputMode === 'upload' ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition ${
                  isDragging
                    ? 'border-indigo-500 bg-indigo-50/70 dark:border-indigo-400 dark:bg-indigo-950/30'
                    : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-950/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                  onChange={handleFileInputChange}
                  className="sr-only"
                  aria-label="Upload CSV file"
                />
                <FileSpreadsheet
                  className="mb-2 h-8 w-8 text-indigo-500 dark:text-indigo-400"
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Drop a CSV or TSV file here, or click to browse
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Processed 100% locally in memory (up to 25 MB). Leading zeros and exact text are preserved.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Select CSV File
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5">
                <label htmlFor="csv-paste-input" className="sr-only">
                  Paste CSV text
                </label>
                <textarea
                  id="csv-paste-input"
                  rows={6}
                  maxLength={CSV_MAX_FILE_SIZE_BYTES}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={'id,name,email\n001,Aarav Patel,aarav@example.com'}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/60 p-3 font-mono text-xs text-slate-800 focus:border-indigo-500 focus:bg-white focus:text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-indigo-400 dark:focus:bg-slate-900 dark:focus:text-slate-100"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => loadFromCsvText(pasteText, 'pasted-data.csv')}
                    disabled={!pasteText.trim()}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Load into Spreadsheet Grid
                  </button>
                </div>
              </div>
            )}
          </div>

          <DataErrorBanner message={errorMessage} />
          <DataWarningList warnings={[...warnings, ...parseErrors]} />

          {/* Interactive Spreadsheet Grid + Export Actions */}
          {headers.length > 0 && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {sourceName}
                  </span>
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    Delimiter: {formatDelimiterLabel(resolvedDelimiter)}
                  </span>
                  {isModified && (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Edited
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRemoveDuplicates}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Remove Duplicates
                  </button>
                  <button
                    type="button"
                    onClick={handleTrimAndDropEmpty}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Trim &amp; Drop Empty
                  </button>
                  {isModified && originalSnapshot && (
                    <button
                      type="button"
                      onClick={() => {
                        handleResetEdits();
                        setCleanupNotice(null);
                      }}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset Edits
                    </button>
                  )}
                  <CopyTextButton text={exportCsvText} label="Copy CSV" />
                  <button
                    type="button"
                    onClick={() => void handleDownloadXlsx()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export Excel (.xlsx)
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download CSV
                  </button>
                  <SendToToolMenu
                    getFilePayload={() => {
                      if (!exportCsvText) return null;
                      const outName = generateOutputFilename(
                        sourceName,
                        isModified ? 'cleaned' : 'export',
                        '.csv',
                      );
                      return {
                        blob: createCsvBlob(exportCsvText),
                        fileName: outName,
                        mimeType: 'text/csv',
                      };
                    }}
                    mimeType="text/csv"
                    fileName={sourceName}
                    currentSlug={tool.slug}
                  />
                </div>
              </div>

              {cleanupNotice && (
                <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                  {cleanupNotice}
                </p>
              )}

              <CsvExportSafetyToggles
                protectFormulaInjection={protectFormulaInjection}
                onToggleFormulaProtection={setProtectFormulaInjection}
                includeUtf8Bom={includeUtf8Bom}
                onToggleUtf8Bom={setIncludeUtf8Bom}
                protectedCellCount={protectedCellCount}
              />

              <DataTablePreview
                headers={headers}
                rows={rows}
                editable
                searchable
                sortable
                onCellChange={handleCellChange}
                onHeaderChange={handleHeaderChange}
                onAddRow={handleAddRow}
                onDeleteRow={handleDeleteRow}
                onAddColumn={handleAddColumn}
                onDeleteColumn={handleDeleteColumn}
              />
            </div>
          )}
        </div>
      }
    />
  );
}
