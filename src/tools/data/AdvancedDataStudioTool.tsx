import { useEffect, useMemo, useRef, useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { DataTablePreview } from '../../components/data/DataTablePreview';
import {
  BatchDataConvertPanel,
  CollapsibleDataPanel,
  DataQualityValidationPanel,
  SyntaxHighlightedCode,
} from '../../components/data/DataStudioPanels';
import {
  ADVANCED_CSV_MAX_BYTES,
  ADVANCED_CSV_MAX_ROWS,
  ADVANCED_CSV_MAX_COLUMNS,
  ADVANCED_CSV_MAX_CELLS,
  getAdvancedCsvRowLimit,
  ADVANCED_EXCEL_MAX_CELLS,
  ADVANCED_EXCEL_MAX_SHEETS,
  limitAdvancedExcelRange,
  addComputedColumn,
  aggregateDatasetForChart,
  applyMultiFiltersAndSort,
  cleanDataset,
  cleanupEmptyCells,
  decodeBytesWithEncoding,
  exportDatasetCsv,
  exportDatasetSql,
  findDuplicateRowsByColumns,
  findReplaceDataset,
  mergeDatasetColumns,
  normalizeColumnValues,
  normalizeDataset,
  pivotDataset,
  profileDatasetExtended,
  selectAndReorderColumns,
  splitDatasetColumn,
  type AdvancedDataset,
  type ChartAggregation,
  type CsvEncoding,
  type EmptyCellCleanupMode,
  type FilterCondition,
  type FilterOperator,
  type NormalizationMode,
  type SortRule,
} from '../../services/data/advancedDataService';
import {
  cleanExcelSheetMatrix,
  compareExcelSheets,
  exportMatrixToXlsxBlob,
} from '../../services/data/excelService';
import { buildChartSvg, exportSvgToPngBlob, type ChartKind } from '../../services/data/dataChartService';
import {
  diffJsonValues,
  diffXmlDocuments,
  evaluateJsonPath,
  evaluateXmlXPath,
  formatXmlSafely,
  generateTypeScriptFromJson,
  jsonToTabularDataset,
  jsonToXml,
  minifyXmlSafely,
  parseJsonWithLocation,
  searchReplaceText,
  validateJsonAgainstSchema,
  validateXmlWithLocation,
  xmlToJson,
} from '../../services/data/jsonXmlQueryService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';
import { JsonTreeEditor, XmlTreeEditor } from './DataTreeEditors';
import { parseXmlTree, serializeXmlTree, type JsonValue, type XmlNode } from './dataTreeHelpers';
import {
  openSqliteReadOnly,
  quoteSqliteIdentifier,
  runReadOnlySql,
  SQLITE_DEFAULT_MAX_ROWS,
  type SqliteQueryResult,
  type SqliteSession,
} from '../../services/data/sqliteWasmService';

type Mode = 'profile' | 'pivot' | 'chart' | 'duplicates' | 'clean' | 'quality' | 'json' | 'xml' | 'excel' | 'sqlite';

const buttonClass =
  'min-h-11 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 whitespace-nowrap shrink-0';

export default function AdvancedDataStudioTool({ tool }: { tool: ToolDefinition }) {
  const [dataset, setDataset] = useState<AdvancedDataset | null>(null);
  const [originalDataset, setOriginalDataset] = useState<AdvancedDataset | null>(null);
  const [fileName, setFileName] = useState('');
  const [mode, setMode] = useState<Mode>('profile');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // CSV encoding, delimiter & cancellation
  const [csvEncoding, setCsvEncoding] = useState<CsvEncoding>('utf-8');
  const [csvImportDelimiter, setCsvImportDelimiter] = useState<'' | ',' | ';' | '\t' | '|'>('');
  const [csvExportDelimiter, setCsvExportDelimiter] = useState<',' | ';' | '\t' | '|'>(',');
  const [csvImporting, setCsvImporting] = useState(false);
  const csvParserRef = useRef<Papa.Parser | null>(null);
  const csvCancelledRef = useRef(false);

  // Multi-condition filters & multi-column sort
  const [conditions, setConditions] = useState<FilterCondition[]>([{ column: -1, operator: 'contains', value: '' }]);
  const [sortRules, setSortRules] = useState<SortRule[]>([{ column: -1, direction: 'asc' }]);

  // Data cleaning, column selection/reorder, empty cells & transforms
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [transformCol, setTransformCol] = useState(0);
  const [mergeColB, setMergeColB] = useState(0);
  const [delimiter, setDelimiter] = useState(' ');
  const [computedName, setComputedName] = useState('total');
  const [computedFormula, setComputedFormula] = useState('');
  const [normMode, setNormMode] = useState<NormalizationMode>('trim');
  const [emptyMode, setEmptyMode] = useState<EmptyCellCleanupMode>('fill-value');
  const [emptyFillValue, setEmptyFillValue] = useState('N/A');
  const [emptyCol, setEmptyCol] = useState(-1);
  const [columnConfig, setColumnConfig] = useState<Array<{ index: number; visible: boolean; label: string }>>([]);

  // Key-column deduplication
  const [dedupeColumns, setDedupeColumns] = useState<number[]>([]);

  // Pivot & Chart
  const [groupCol, setGroupCol] = useState(0);
  const [valueCol, setValueCol] = useState(0);
  const [chartKind, setChartKind] = useState<ChartKind>('bar');
  const [chartAgg, setChartAgg] = useState<ChartAggregation>('sum');
  const [chartTitle, setChartTitle] = useState('Dataset Summary');
  const chartXLabel = '';
  const [chartYLabel, setChartYLabel] = useState('');

  // JSON & XML advanced workbench
  const [jsonText, setJsonText] = useState('{"customers":[{"id":"001","name":"Aarav","spend":1250},{"id":"002","name":"Diya","spend":2400}]}');
  const [jsonSchemaText, setJsonSchemaText] = useState('{"type":"object","required":["customers"],"properties":{"customers":{"type":"array"}}}');
  const [jsonPathExpr, setJsonPathExpr] = useState('$.customers[*].name');
  const [jsonDiffRight, setJsonDiffRight] = useState('');
  const [jsonFind, setJsonFind] = useState('');
  const [jsonReplace, setJsonReplace] = useState('');
  const [jsonCaseSensitive, setJsonCaseSensitive] = useState(false);
  const [showJsonHighlight, setShowJsonHighlight] = useState(false);
  const [jsonLargeNotice, setJsonLargeNotice] = useState('');
  const [jsonErrorSnippet, setJsonErrorSnippet] = useState('');

  const [xmlText, setXmlText] = useState('<customers><customer id="001">Aarav</customer><customer id="002">Diya</customer></customers>');
  const [xmlDiffRight, setXmlDiffRight] = useState('');
  const [xmlFind, setXmlFind] = useState('');
  const [xmlReplace, setXmlReplace] = useState('');
  const [xmlCaseSensitive, setXmlCaseSensitive] = useState(false);
  const [showXmlHighlight, setShowXmlHighlight] = useState(false);
  const [xpathExpr, setXpathExpr] = useState('//customer');
  const [resultText, setResultText] = useState('');
  const [jsonTreeValue, setJsonTreeValue] = useState<JsonValue | null>(null);
  const [jsonTreeLoaded, setJsonTreeLoaded] = useState(false);
  const [xmlTreeValue, setXmlTreeValue] = useState<XmlNode | null>(null);

  // Excel studio
  const [excelSummary, setExcelSummary] = useState('');
  const [excelSheets, setExcelSheets] = useState<
    Array<{
      name: string;
      rows: unknown[][];
      formulas: Array<{ cell: string; formula: string; value: string; numFmt: string }>;
    }>
  >([]);
  const [activeExcelSheetIdx, setActiveExcelSheetIdx] = useState(0);
  const [excelCompareLeft, setExcelCompareLeft] = useState(0);
  const [excelCompareRight, setExcelCompareRight] = useState(1);
  const [excelComparison, setExcelComparison] = useState('');
  const [excelCellDiffs, setExcelCellDiffs] = useState<Array<{ sheet: string; cell: string; left: string; right: string }>>([]);

  // SQLite studio
  const [sqliteSummary, setSqliteSummary] = useState('');
  const [sqliteDatabase, setSqliteDatabase] = useState<SqliteSession | null>(null);
  const [sqliteTables, setSqliteTables] = useState<string[]>([]);
  const [sqlQuery, setSqlQuery] = useState("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name;");
  const [sqlRowLimit, setSqlRowLimit] = useState<number>(SQLITE_DEFAULT_MAX_ROWS);
  const [sqlHistory, setSqlHistory] = useState<string[]>([]);
  const [sqlDurationMs, setSqlDurationMs] = useState<number | null>(null);
  const [sqlResults, setSqlResults] = useState<SqliteQueryResult>([]);
  const [sqlError, setSqlError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { sqliteDatabase?.worker.terminate(); }, [sqliteDatabase]);

  const initializeDataset = (next: AdvancedDataset, recordOriginal = true) => {
    setDataset(next);
    if (recordOriginal) {
      setOriginalDataset({
        ...next,
        headers: [...next.headers],
        rows: next.rows.map((r) => [...r]),
      });
    }
    setColumnConfig(next.headers.map((label, index) => ({ index, visible: true, label })));
    setConditions([{ column: -1, operator: 'contains', value: '' }]);
    setSortRules([{ column: -1, direction: 'asc' }]);
    setDedupeColumns([]);
    setTransformCol(0);
    setMergeColB(Math.min(1, Math.max(0, next.headers.length - 1)));
    setGroupCol(0);
    setValueCol(Math.min(1, Math.max(0, next.headers.length - 1)));
    setEmptyCol(-1);
  };

  const activeColumnConfig = useMemo(() => {
    if (!dataset) return [];
    if (columnConfig.length === dataset.headers.length) return columnConfig;
    return dataset.headers.map((label, index) => ({ index, visible: true, label }));
  }, [dataset, columnConfig]);

  const profile = useMemo(() => (dataset ? profileDatasetExtended(dataset) : []), [dataset]);
  const totalEmptyCells = useMemo(
    () => profile.reduce((sum, col) => sum + col.empty, 0),
    [profile],
  );
  const duplicates = useMemo(
    () => (dataset ? findDuplicateRowsByColumns(dataset, dedupeColumns) : { duplicateIndexes: [], duplicateCount: 0 }),
    [dataset, dedupeColumns],
  );
  const filteredRows = useMemo(() => {
    if (!dataset) return [];
    const activeConds = conditions.filter((c) => c.operator === 'isEmpty' || c.operator === 'notEmpty' || c.value.trim() !== '');
    const activeSorts = sortRules.filter((s) => s.column >= 0);
    return applyMultiFiltersAndSort(dataset, activeConds, activeSorts);
  }, [dataset, conditions, sortRules]);
  const pivot = useMemo(() => (dataset ? pivotDataset(dataset, groupCol, valueCol) : []), [dataset, groupCol, valueCol]);
  const aggregatedChartData = useMemo(
    () => (dataset ? aggregateDatasetForChart(dataset, groupCol, valueCol, chartAgg) : []),
    [dataset, groupCol, valueCol, chartAgg],
  );

  const chartSvg = useMemo(() => {
    if (!dataset) return '';
    const rawData =
      chartKind === 'scatter' || chartKind === 'histogram'
        ? dataset.rows.slice(0, 500).map((row, idx) => ({
            label: row[groupCol] || `#${idx + 1}`,
            value: Number((row[valueCol] ?? '').replace(/[,$%\s]/g, '')) || 0,
            xValue: Number((row[groupCol] ?? '').replace(/[,$%\s]/g, '')),
          }))
        : aggregatedChartData.map((p) => ({ label: p.label, value: p.value }));
    return buildChartSvg(rawData, {
      kind: chartKind,
      title: chartTitle,
      xLabel: chartXLabel || dataset.headers[groupCol],
      yLabel: chartYLabel || `${chartAgg.toUpperCase()}(${dataset.headers[valueCol] ?? 'value'})`,
    });
  }, [dataset, chartKind, chartAgg, chartTitle, chartXLabel, chartYLabel, groupCol, valueCol, aggregatedChartData]);

  const chartSvgUri = useMemo(
    () => (chartSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(chartSvg)}` : ''),
    [chartSvg],
  );

  const loadCsv = async (file: File) => {
    setError('');
    setNotice('');
    setBusy(true);
    setCsvImporting(true);
    csvCancelledRef.current = false;
    try {
      if (file.size > ADVANCED_CSV_MAX_BYTES) throw new Error('This CSV exceeds the 50 MB safety limit. Split it into smaller files.');
      const parseSource: File | string =
        csvEncoding === 'utf-8'
          ? file
          : decodeBytesWithEncoding(await file.arrayBuffer(), csvEncoding);

      const parsed = await new Promise<{ rows: string[][]; truncated: boolean; cancelled: boolean }>((resolve, reject) => {
        const retained: string[][] = [];
        let maxDataRows = ADVANCED_CSV_MAX_ROWS;
        let retainedCells = 0;
        let truncated = false;
        let validationError: Error | null = null;
        Papa.parse<string[]>(parseSource as File, {
          worker: false,
          chunkSize: 512 * 1024,
          delimiter: csvImportDelimiter || undefined,
          skipEmptyLines: 'greedy',
          dynamicTyping: false,
          step: (result, parser) => {
            csvParserRef.current = parser;
            if (csvCancelledRef.current) {
              parser.abort();
              return;
            }
            const row = result.data;
            if (row.length > ADVANCED_CSV_MAX_COLUMNS) {
              validationError = new Error(`This CSV has more than ${ADVANCED_CSV_MAX_COLUMNS} columns in a row. Split or simplify the file and try again.`);
              parser.abort();
              return;
            }
            if (retained.length === 0) {
              if (row.length === 0) {
                validationError = new Error('No columns were detected in this file.');
                parser.abort();
                return;
              }
              maxDataRows = getAdvancedCsvRowLimit(row.length);
            } else if (retained.length - 1 >= maxDataRows || retainedCells + row.length > ADVANCED_CSV_MAX_CELLS) {
              truncated = true;
              parser.abort();
              return;
            }
            retained.push(row);
            retainedCells += row.length;
          },
          complete: () => {
            csvParserRef.current = null;
            if (csvCancelledRef.current) {
              resolve({ rows: [], truncated: false, cancelled: true });
            } else if (validationError) {
              reject(validationError);
            } else {
              resolve({ rows: retained, truncated, cancelled: false });
            }
          },
          error: (err) => {
            csvParserRef.current = null;
            reject(err);
          },
        });
      });

      if (parsed.cancelled) {
        setNotice('CSV import cancelled.');
        return;
      }

      const next = normalizeDataset(parsed.rows, ADVANCED_CSV_MAX_ROWS);
      if (parsed.truncated) {
        next.truncated = true;
        setNotice(`Preview limited to ${next.rows.length.toLocaleString()} rows / ${ADVANCED_CSV_MAX_CELLS.toLocaleString()} cells to protect browser memory. Use a smaller file to work with the complete dataset.`);
      }
      if (!next.headers.length) throw new Error('No columns were detected in this file.');
      initializeDataset(next, true);
      setFileName(file.name);
      setMode('profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read this file.');
    } finally {
      csvParserRef.current = null;
      setCsvImporting(false);
      setBusy(false);
    }
  };

  const loadExcel = async (file: File) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (file.size > ADVANCED_CSV_MAX_BYTES) throw new Error('Workbook exceeds the 50 MB safety limit.');
      const bytes = await file.arrayBuffer();
      const workbook = XLSX.read(bytes, { type: 'array', bookVBA: false, cellFormula: true, cellHTML: false, cellNF: true });
      let remainingCells = ADVANCED_EXCEL_MAX_CELLS;
      const selectedSheetNames = workbook.SheetNames.slice(0, ADVANCED_EXCEL_MAX_SHEETS);
      const report = selectedSheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        const sourceRange = sheet?.['!ref'] ? XLSX.utils.decode_range(sheet['!ref']) : null;
        if (!sourceRange || remainingCells <= 0) {
          return { name, rows: [] as unknown[][], formulas: [] as Array<{ cell: string; formula: string; value: string; numFmt: string }>, truncatedRows: 0, truncatedColumns: 0 };
        }
        const bounded = limitAdvancedExcelRange(sourceRange, remainingCells);
        remainingCells -= bounded.retainedCells;
        const rows = bounded.retainedCells > 0
          ? XLSX.utils.sheet_to_json<unknown[]>(sheet, {
              header: 1,
              raw: false,
              defval: '',
              range: bounded.range,
            })
          : [];
        const formulas: Array<{ cell: string; formula: string; value: string; numFmt: string }> = [];
        for (let row = bounded.range.s.r; row <= bounded.range.e.r; row += 1) {
          for (let column = bounded.range.s.c; column <= bounded.range.e.c; column += 1) {
            const cell = XLSX.utils.encode_cell({ r: row, c: column });
            const value = sheet[cell] as XLSX.CellObject | undefined;
            if (!value || (!value.f && !value.z)) continue;
            formulas.push({
              cell,
              formula: String(value.f ?? ''),
              value: String(value.v ?? ''),
              numFmt: String(value.z ?? 'General'),
            });
          }
        }
        return {
          name,
          rows,
          formulas,
          truncatedRows: bounded.truncatedRows,
          truncatedColumns: bounded.truncatedColumns,
        };
      });
      setExcelSheets(report);
      setActiveExcelSheetIdx(0);
      setExcelCompareLeft(0);
      setExcelCompareRight(Math.min(1, Math.max(0, report.length - 1)));
      const excelSummaryLines = report.map((sheet) => {
        const truncation = sheet.truncatedRows || sheet.truncatedColumns
          ? ` · limited for browser memory (omitted ${sheet.truncatedRows.toLocaleString()} rows, ${sheet.truncatedColumns} columns)`
          : '';
        return `${sheet.name}: ${sheet.rows.length} rows · ${sheet.formulas.filter((f) => f.formula).length} formulas · ${sheet.formulas.length} formatted/formula cells${truncation}`;
      });
      if (workbook.SheetNames.length > ADVANCED_EXCEL_MAX_SHEETS) {
        excelSummaryLines.push(`Only the first ${ADVANCED_EXCEL_MAX_SHEETS} worksheets are shown.`);
      }
      excelSummaryLines.push(`Workbook preview is capped at ${ADVANCED_EXCEL_MAX_CELLS.toLocaleString()} cells total to protect browser memory.`);
      setExcelSummary(excelSummaryLines.join('\n'));
      const first = report[0];
      if (first && first.rows.length > 0) {
        const normalized = normalizeDataset(first.rows);
        initializeDataset(normalized, true);
      }
      setFileName(file.name);
      setMode('excel');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect workbook.');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = (file?: File) => {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.tsv') || name.endsWith('.txt')) void loadCsv(file);
    else if (name.endsWith('.xlsx') || name.endsWith('.xls')) void loadExcel(file);
    else if (name.endsWith('.json')) {
      if (file.size > ADVANCED_CSV_MAX_BYTES) {
        setError('JSON file exceeds the 50 MB safety limit.');
        return;
      }
      void file.text().then((text) => {
        setJsonText(text);
        setMode('json');
        setFileName(file.name);
      });
    } else if (name.endsWith('.xml')) {
      if (file.size > ADVANCED_CSV_MAX_BYTES) {
        setError('XML file exceeds the 50 MB safety limit.');
        return;
      }
      void file.text().then((text) => {
        setXmlText(text);
        setMode('xml');
        setFileName(file.name);
      });
    } else if (name.endsWith('.db') || name.endsWith('.sqlite') || name.endsWith('.sqlite3')) {
      setBusy(true);
      setSqlError('');
      setSqlResults([]);
      void openSqliteReadOnly(file)
        .then((session) => {
          setSqliteDatabase(session);
          setSqliteTables(session.tables);
          setSqliteSummary(`Opened SQLite 3 database in read-only workspace · ${session.tables.length} tables found.`);
          setMode('sqlite');
          setFileName(file.name);
        })
        .catch((err) => setError(err instanceof Error ? err.message : 'Unable to open SQLite database.'))
        .finally(() => setBusy(false));
    } else {
      setError('Unsupported file type. Choose CSV, TSV, JSON, XML, XLSX, XLS, or SQLite.');
    }
  };

  const download = (content: string, name: string, mime: string) => {
    downloadBlob(new Blob([content], { type: mime }), name);
  };

  const executeSql = (queryToRun: string) => {
    if (!sqliteDatabase) return;
    setBusy(true);
    setSqlError('');
    const started = performance.now();
    void runReadOnlySql(sqliteDatabase, queryToRun, { maxRows: sqlRowLimit })
      .then((results) => {
        setSqlDurationMs(Math.round((performance.now() - started) * 10) / 10);
        setSqlResults(results);
        setSqlHistory((prev) => [queryToRun, ...prev.filter((q) => q !== queryToRun)].slice(0, 12));
      })
      .catch((err) => {
        setSqlError(err instanceof Error ? err.message : 'Query failed.');
        setSqlResults([]);
      })
      .finally(() => setBusy(false));
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-white">Advanced Data Studio</h2>
                <p className="text-sm text-slate-500">
                  Local data workspace · CSV/Excel cleaning, validation &amp; batch convert, 7 SVG/PNG chart types, JSON/XML workbench, Excel sheet diff &amp; read-only SQLite.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="CSV import encoding"
                  value={csvEncoding}
                  onChange={(e) => setCsvEncoding(e.target.value as CsvEncoding)}
                  className="min-h-11 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="utf-8">UTF-8</option>
                  <option value="windows-1252">Windows-1252</option>
                  <option value="iso-8859-1">ISO-8859-1</option>
                  <option value="utf-16le">UTF-16 LE</option>
                </select>
                <select
                  aria-label="CSV import delimiter"
                  value={csvImportDelimiter}
                  onChange={(e) => setCsvImportDelimiter(e.target.value as '' | ',' | ';' | '\t' | '|')}
                  className="min-h-11 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="">Delimiter: Auto</option>
                  <option value=",">Comma (,)</option>
                  <option value=";">Semicolon (;)</option>
                  <option value={'\t'}>Tab (TSV)</option>
                  <option value="|">Pipe (|)</option>
                </select>
                <label className={`${buttonClass} inline-flex cursor-pointer items-center bg-indigo-600 text-white hover:bg-indigo-700 border-indigo-600`}>
                  Open data file
                  <input
                    className="hidden"
                    type="file"
                    accept=".csv,.tsv,.txt,.json,.xml,.xlsx,.xls,.db,.sqlite,.sqlite3"
                    onChange={(event) => handleFile(event.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
            {fileName && <p className="mt-3 text-xs text-slate-500">Loaded: {fileName}</p>}
            {busy && (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-indigo-600">
                <span>Processing in the background…</span>
                {csvImporting && (
                  <button
                    type="button"
                    onClick={() => {
                      csvCancelledRef.current = true;
                      csvParserRef.current?.abort();
                    }}
                    className="min-h-9 rounded-lg border border-rose-300 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700"
                  >
                    Cancel Import
                  </button>
                )}
              </div>
            )}
            {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p>}
            {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
          </section>

          <nav aria-label="Data Studio modes" className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
            {(['profile', 'pivot', 'chart', 'duplicates', 'clean', 'quality', 'json', 'xml', 'excel', 'sqlite'] as Mode[]).map((item) => (
              <button
                key={item}
                type="button"
                className={buttonClass + (mode === item ? ' border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200' : '')}
                onClick={() => setMode(item)}
              >
                {({
                  profile: 'Profiler & stats',
                  pivot: 'Pivot analysis',
                  chart: 'Charts (SVG/PNG)',
                  duplicates: 'Duplicates',
                  clean: 'Filter, clean & transform',
                  quality: 'Quality & Batch',
                  json: 'JSON workbench',
                  xml: 'XML & XPath',
                  excel: 'Excel studio',
                  sqlite: 'SQLite viewer',
                })[item]}
              </button>
            ))}
          </nav>

          {dataset && ['profile', 'pivot', 'chart', 'duplicates', 'clean', 'quality', 'excel'].includes(mode) && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Export CSV delimiter"
                value={csvExportDelimiter}
                onChange={(e) => setCsvExportDelimiter(e.target.value as ',' | ';' | '\t' | '|')}
                className="min-h-11 rounded-lg border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value=",">CSV (,)</option>
                <option value=";">CSV (;)</option>
                <option value={'\t'}>TSV (Tab)</option>
                <option value="|">Pipe (|)</option>
              </select>
              <button
                type="button"
                className={buttonClass}
                onClick={() =>
                  download(
                    exportDatasetCsv(dataset, { delimiter: csvExportDelimiter, includeUtf8Bom: true }),
                    'cleaned-data.csv',
                    'text/csv;charset=utf-8',
                  )
                }
              >
                Export safe CSV
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() =>
                  download(
                    exportDatasetCsv(dataset, {
                      delimiter: csvExportDelimiter,
                      includeUtf8Bom: true,
                      rowsOverride: filteredRows,
                    }),
                    'filtered-data.csv',
                    'text/csv;charset=utf-8',
                  )
                }
              >
                Export Filtered CSV ({filteredRows.length.toLocaleString()})
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  void exportMatrixToXlsxBlob(dataset.headers, dataset.rows, 'Data')
                    .then((blob) => downloadBlob(blob, 'cleaned-data.xlsx'))
                    .catch((err) => setError(err instanceof Error ? err.message : 'Excel export failed.'));
                }}
              >
                Export Excel (.xlsx)
              </button>
              <button type="button" className={buttonClass} onClick={() => download(exportDatasetSql(dataset), 'data-export.sql', 'application/sql')}>
                Export SQL
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() =>
                  download(
                    JSON.stringify(
                      dataset.rows.map((row) => Object.fromEntries(dataset.headers.map((header, i) => [header, row[i]]))),
                      null,
                      2,
                    ),
                    'data.json',
                    'application/json',
                  )
                }
              >
                Export JSON
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() => {
                  const objs = dataset.rows.map((row) =>
                    Object.fromEntries(dataset.headers.map((header, i) => [header, row[i] ?? ''])),
                  );
                  setJsonText(JSON.stringify(objs, null, 2));
                  setJsonTreeLoaded(false);
                  setMode('json');
                  setNotice(`Loaded ${objs.length.toLocaleString()} dataset rows into JSON workbench.`);
                }}
              >
                Open in JSON Studio
              </button>
              <span className="text-xs text-slate-500">
                {dataset.totalRows.toLocaleString()} source rows · {dataset.rows.length.toLocaleString()} loaded · {dataset.headers.length} columns
              </span>
            </div>
          )}

          {mode === 'profile' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">Column profile, data-type detection &amp; missing-value analysis</h3>
                {dataset && (
                  <span className="text-xs text-slate-500">
                    {totalEmptyCells.toLocaleString()} empty cells across {dataset.headers.length} columns
                  </span>
                )}
              </div>
              {dataset ? (
                <>
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900">
                        <tr>
                          {['Column', 'Detected Type', 'Completeness', 'Filled', 'Empty', 'Unique', 'Min', 'Max', 'Average', 'Median', 'Std Dev'].map((h) => (
                            <th key={h} className="whitespace-nowrap p-2 font-semibold">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {profile.map((p) => {
                          const completeness = Math.max(0, Math.min(100, 100 - p.missingPercent));
                          return (
                            <tr key={p.name} className="border-t border-slate-100 tabular-nums dark:border-slate-800">
                              <td className="whitespace-nowrap p-2 font-semibold">{p.name}</td>
                              <td className="whitespace-nowrap p-2">
                                <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                                  {p.detectedType}
                                </span>
                                <span className="ml-1 text-[10px] text-slate-400">{p.typeConfidence}%</span>
                              </td>
                              <td className="min-w-28 p-2">
                                <div className="flex items-center gap-1.5">
                                  <div className="h-2 flex-1 rounded-full bg-slate-200 dark:bg-slate-800">
                                    <div
                                      className={`h-2 rounded-full ${completeness >= 95 ? 'bg-emerald-500' : completeness >= 70 ? 'bg-amber-500' : 'bg-rose-500'}`}
                                      style={{ width: `${completeness}%` }}
                                    />
                                  </div>
                                  <span className="text-[10px] text-slate-500">{p.missingPercent}% miss</span>
                                </div>
                              </td>
                              <td className="p-2">{p.nonEmpty}</td>
                              <td className="p-2">{p.empty}</td>
                              <td className="p-2">{p.unique}</td>
                              <td className="p-2">{p.min ?? '—'}</td>
                              <td className="p-2">{p.max ?? '—'}</td>
                              <td className="p-2">{p.average !== null ? p.average.toFixed(2) : '—'}</td>
                              <td className="p-2">{p.median !== null ? p.median.toFixed(2) : '—'}</td>
                              <td className="p-2">{p.stdDev !== null ? p.stdDev.toFixed(2) : '—'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Top-value distribution breakdown */}
                  <CollapsibleDataPanel
                    title="Top Values & Category Distribution"
                    subtitle="Most frequent non-empty values in each column"
                    defaultOpen={false}
                  >
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {profile.slice(0, 18).map((p) => (
                        <div key={p.name} className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
                          <div className="font-semibold text-slate-800 dark:text-slate-100">{p.name}</div>
                          <div className="mt-1.5 space-y-1">
                            {p.topValues.length === 0 ? (
                              <span className="text-slate-400">All values empty</span>
                            ) : (
                              p.topValues.map((tv) => (
                                <div key={tv.value} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="truncate font-mono text-slate-600 dark:text-slate-300">{tv.value}</span>
                                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {tv.count}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CollapsibleDataPanel>
                </>
              ) : (
                <p className="text-sm text-slate-500">Open a CSV or Excel file to profile its columns.</p>
              )}
            </section>
          )}

          {mode === 'pivot' && (
            <section className="space-y-3">
              <h3 className="font-semibold">Pivot-style summary</h3>
              {dataset ? (
                <>
                  <div className="flex flex-wrap gap-3">
                    <label className="text-xs font-semibold">
                      Group by
                      <select className="ml-2 rounded border p-2 text-xs dark:bg-slate-900" value={groupCol} onChange={(e) => setGroupCol(Number(e.target.value))}>
                        {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      Sum values
                      <select className="ml-2 rounded border p-2 text-xs dark:bg-slate-900" value={valueCol} onChange={(e) => setValueCol(Number(e.target.value))}>
                        {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </select>
                    </label>
                  </div>
                  <div className="space-y-2">
                    {pivot.map((p) => (
                      <div key={p.label} className="rounded-lg border p-3 text-sm dark:border-slate-700">
                        <b>{p.label}</b>
                        <span className="ml-3 text-slate-500">{p.count} rows · sum {p.sum.toLocaleString()}</span>
                        <div className="mt-2 h-2 rounded bg-slate-100 dark:bg-slate-800">
                          <div className="h-2 rounded bg-indigo-500" style={{ width: `${Math.max(2, Math.min(100, (p.count / Math.max(1, dataset.rows.length)) * 100))}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500">Load a dataset first.</p>
              )}
            </section>
          )}

          {mode === 'chart' && (
            <section className="space-y-4">
              <h3 className="font-semibold">Interactive Chart Builder (Real Uploaded Data · SVG &amp; PNG Export)</h3>
              {dataset ? (
                <>
                  <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6 dark:border-slate-800 dark:bg-slate-900">
                    <label className="text-xs font-semibold">
                      Chart Type
                      <select aria-label="Chart type" value={chartKind} onChange={(e) => setChartKind(e.target.value as ChartKind)} className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                        <option value="bar">Bar Chart</option>
                        <option value="line">Line Chart</option>
                        <option value="area">Area Chart</option>
                        <option value="pie">Pie Chart</option>
                        <option value="donut">Donut Chart</option>
                        <option value="scatter">Scatter Plot</option>
                        <option value="histogram">Histogram</option>
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      Aggregation
                      <select aria-label="Chart aggregation" value={chartAgg} onChange={(e) => setChartAgg(e.target.value as ChartAggregation)} className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                        <option value="sum">Sum</option>
                        <option value="avg">Average</option>
                        <option value="count">Row Count</option>
                        <option value="min">Minimum</option>
                        <option value="max">Maximum</option>
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      Category / X Column
                      <select value={groupCol} onChange={(e) => setGroupCol(Number(e.target.value))} className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                        {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      Value / Y Column
                      <select value={valueCol} onChange={(e) => setValueCol(Number(e.target.value))} className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                        {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      Chart Title
                      <input value={chartTitle} onChange={(e) => setChartTitle(e.target.value)} className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                    <label className="text-xs font-semibold">
                      Y Axis Label
                      <input value={chartYLabel} onChange={(e) => setChartYLabel(e.target.value)} placeholder={dataset.headers[valueCol]} className="mt-1 min-h-10 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={buttonClass} onClick={() => download(chartSvg, `tuttotools-${chartKind}-chart.svg`, 'image/svg+xml;charset=utf-8')}>
                      Download SVG
                    </button>
                    <button
                      type="button"
                      className={buttonClass}
                      onClick={() => {
                        void exportSvgToPngBlob(chartSvg)
                          .then((blob) => downloadBlob(blob, `tuttotools-${chartKind}-chart.png`))
                          .catch((err) => setError(err instanceof Error ? err.message : 'PNG export failed.'));
                      }}
                    >
                      Download PNG
                    </button>
                    <button
                      type="button"
                      className={buttonClass}
                      onClick={() => {
                        const csv = exportDatasetCsv({
                          headers: [dataset.headers[groupCol] ?? 'Category', `${chartAgg}(${dataset.headers[valueCol] ?? 'Value'})`, 'RowCount'],
                          rows: aggregatedChartData.map((d) => [d.label, String(d.value), String(d.count)]),
                          totalRows: aggregatedChartData.length,
                          truncated: false,
                        });
                        download(csv, `tuttotools-chart-data.csv`, 'text/csv;charset=utf-8');
                      }}
                    >
                      Export Chart Data CSV
                    </button>
                  </div>
                  {chartSvgUri && (
                    <div className="overflow-auto rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800">
                      <img src={chartSvgUri} alt={`${chartTitle} ${chartKind} chart`} className="mx-auto max-w-full" />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-500">Load a dataset first.</p>
              )}
            </section>
          )}

          {mode === 'duplicates' && (
            <section className="space-y-3">
              <h3 className="font-semibold">Duplicate row detection (full row or key columns)</h3>
              {dataset && (
                <div className="flex flex-wrap gap-2">
                  {dataset.headers.map((header, idx) => {
                    const selected = dedupeColumns.includes(idx);
                    return (
                      <button
                        key={header}
                        type="button"
                        onClick={() => setDedupeColumns((prev) => (selected ? prev.filter((c) => c !== idx) : [...prev, idx]))}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium ${selected ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200' : 'border-slate-300 dark:border-slate-700'}`}
                      >
                        {header}
                      </button>
                    );
                  })}
                  <span className="self-center text-[11px] text-slate-500">
                    {dedupeColumns.length === 0 ? '(checking all columns)' : `(checking ${dedupeColumns.length} key column(s))`}
                  </span>
                </div>
              )}
              <p className="text-sm text-slate-600 dark:text-slate-300">{duplicates.duplicateCount.toLocaleString()} duplicate rows found.</p>
              {dataset && (
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const dup = new Set(duplicates.duplicateIndexes);
                    setDataset({
                      ...dataset,
                      rows: dataset.rows.filter((_, i) => !dup.has(i)),
                      totalRows: dataset.rows.length - dup.size,
                    });
                    setNotice(`Removed ${dup.size} duplicate row(s).`);
                  }}
                >
                  Remove duplicates
                </button>
              )}
            </section>
          )}

          {mode === 'clean' && (
            <section className="space-y-4">
              <h3 className="font-semibold">Multi-condition Filter, Multi-Sort, Clean &amp; Computed Columns</h3>
              {dataset && (
                <>
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Filter Conditions (AND)</p>
                      <button
                        type="button"
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                        onClick={() => setConditions((prev) => [...prev, { column: 0, operator: 'contains', value: '' }])}
                      >
                        + Add Condition
                      </button>
                    </div>
                    {conditions.map((cond, idx) => (
                      <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_140px_1fr_auto]">
                        <select
                          aria-label={`Filter column ${idx + 1}`}
                          value={cond.column}
                          onChange={(e) => setConditions((prev) => prev.map((c, i) => (i === idx ? { ...c, column: Number(e.target.value) } : c)))}
                          className="rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          <option value={-1}>Any / skip</option>
                          {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                        </select>
                        <select
                          aria-label={`Filter operator ${idx + 1}`}
                          value={cond.operator}
                          onChange={(e) => setConditions((prev) => prev.map((c, i) => (i === idx ? { ...c, operator: e.target.value as FilterOperator } : c)))}
                          className="rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          <option value="contains">Contains</option>
                          <option value="equals">Equals</option>
                          <option value="notEquals">Not Equals</option>
                          <option value="startsWith">Starts With</option>
                          <option value="gt">Greater Than (&gt;)</option>
                          <option value="lt">Less Than (&lt;)</option>
                          <option value="isEmpty">Is Empty</option>
                          <option value="notEmpty">Not Empty</option>
                        </select>
                        <input
                          placeholder="Value…"
                          value={cond.value}
                          disabled={cond.operator === 'isEmpty' || cond.operator === 'notEmpty'}
                          onChange={(e) => setConditions((prev) => prev.map((c, i) => (i === idx ? { ...c, value: e.target.value } : c)))}
                          className="rounded border border-slate-300 bg-white p-2 text-xs disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950"
                        />
                        {conditions.length > 1 && (
                          <button type="button" className={buttonClass} onClick={() => setConditions((prev) => prev.filter((_, i) => i !== idx))}>
                            Remove
                          </button>
                        )}
                      </div>
                    ))}

                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                      <span className="text-xs font-semibold text-slate-500">Sort rules:</span>
                      {sortRules.map((rule, idx) => (
                        <div key={idx} className="inline-flex items-center gap-1">
                          <select
                            aria-label={`Sort column ${idx + 1}`}
                            value={rule.column}
                            onChange={(e) => setSortRules((prev) => prev.map((r, i) => (i === idx ? { ...r, column: Number(e.target.value) } : r)))}
                            className="rounded border border-slate-300 bg-white p-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value={-1}>Original</option>
                            {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                          </select>
                          <select
                            aria-label={`Sort direction ${idx + 1}`}
                            value={rule.direction}
                            onChange={(e) => setSortRules((prev) => prev.map((r, i) => (i === idx ? { ...r, direction: e.target.value as 'asc' | 'desc' } : r)))}
                            className="rounded border border-slate-300 bg-white p-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value="asc">Asc</option>
                            <option value="desc">Desc</option>
                          </select>
                        </div>
                      ))}
                      <button type="button" className="text-xs font-semibold text-indigo-600 hover:underline" onClick={() => setSortRules((prev) => [...prev, { column: 0, direction: 'asc' }])}>
                        + Sort Level
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Clean, Find/Replace &amp; Normalize</p>
                      <div className="flex flex-wrap gap-2">
                        <input placeholder="Find text" value={findText} onChange={(e) => setFindText(e.target.value)} className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <input placeholder="Replace with" value={replaceText} onChange={(e) => setReplaceText(e.target.value)} className="flex-1 rounded border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() => {
                            const res = findReplaceDataset(dataset, findText, replaceText);
                            setDataset(res.dataset);
                            setNotice(`Replaced ${res.replacements} occurrence(s).`);
                          }}
                        >
                          Replace All
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select value={transformCol} onChange={(e) => setTransformCol(Number(e.target.value))} className="rounded border border-slate-300 bg-white p-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                          {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                        </select>
                        <select value={normMode} onChange={(e) => setNormMode(e.target.value as NormalizationMode)} className="min-h-10 rounded border border-slate-300 bg-white p-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                          <option value="trim">Trim whitespace</option>
                          <option value="collapse-spaces">Collapse extra spaces</option>
                          <option value="uppercase">UPPERCASE</option>
                          <option value="lowercase">lowercase</option>
                          <option value="title-case">Title Case</option>
                          <option value="number">Normalize Number</option>
                          <option value="fixed-2">Number (2 Decimals)</option>
                          <option value="thousands">Number (1,234.5)</option>
                          <option value="iso-date">ISO Date (YYYY-MM-DD)</option>
                          <option value="us-date">US Date (MM/DD/YYYY)</option>
                          <option value="eu-date">EU Date (DD/MM/YYYY)</option>
                        </select>
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() => {
                            setDataset(normalizeColumnValues(dataset, transformCol, normMode));
                            setNotice(`Formatted "${dataset.headers[transformCol]}" with ${normMode}.`);
                          }}
                        >
                          Normalize
                        </button>
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() => {
                            setDataset(cleanDataset(dataset));
                            setNotice('Trimmed cells and removed blank rows.');
                          }}
                        >
                          Trim &amp; Drop Empty Rows
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Split, Merge &amp; Computed Column</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input placeholder="Delimiter" value={delimiter} onChange={(e) => setDelimiter(e.target.value)} className="min-h-10 w-20 rounded border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <button type="button" className={buttonClass} onClick={() => setDataset(splitDatasetColumn(dataset, transformCol, delimiter))}>
                          Split Selected Col
                        </button>
                        <select value={mergeColB} onChange={(e) => setMergeColB(Number(e.target.value))} className="min-h-10 rounded border border-slate-300 bg-white p-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                          {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                        </select>
                        <button type="button" className={buttonClass} onClick={() => setDataset(mergeDatasetColumns(dataset, transformCol, mergeColB, delimiter, `${dataset.headers[transformCol]}_${dataset.headers[mergeColB]}`))}>
                          Merge Cols
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input placeholder="New column name" value={computedName} onChange={(e) => setComputedName(e.target.value)} className="min-h-10 w-32 rounded border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <input placeholder="e.g. {price} * {qty} * 1.18" value={computedFormula} onChange={(e) => setComputedFormula(e.target.value)} className="min-h-10 flex-1 rounded border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() => {
                            try {
                              setDataset(addComputedColumn(dataset, computedName, computedFormula));
                              setError('');
                              setNotice(`Added computed column "${computedName}".`);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Invalid formula.');
                            }
                          }}
                        >
                          Add Computed
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Empty-Cell Detection & Cleanup */}
                  <CollapsibleDataPanel
                    title="Empty-Cell Detection & Cleanup"
                    subtitle="Fill missing cells with a value, column mean/median, or remove empty rows/columns"
                    badge={`${totalEmptyCells.toLocaleString()} empty`}
                    defaultOpen={false}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Empty cell cleanup action"
                        value={emptyMode}
                        onChange={(e) => setEmptyMode(e.target.value as EmptyCellCleanupMode)}
                        className="min-h-10 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value="fill-value">Fill empty cells with value</option>
                        <option value="fill-mean">Fill numeric empty cells with column mean</option>
                        <option value="fill-median">Fill numeric empty cells with column median</option>
                        <option value="drop-rows-any">Drop rows containing any empty cell</option>
                        <option value="drop-rows-all">Drop completely empty rows</option>
                        <option value="drop-empty-cols">Drop completely empty columns</option>
                      </select>
                      {emptyMode !== 'drop-rows-all' && emptyMode !== 'drop-empty-cols' && (
                        <select
                          aria-label="Empty cell target column"
                          value={emptyCol}
                          onChange={(e) => setEmptyCol(Number(e.target.value))}
                          className="min-h-10 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          <option value={-1}>All columns</option>
                          {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                        </select>
                      )}
                      {emptyMode === 'fill-value' && (
                        <input
                          aria-label="Fill replacement value"
                          placeholder="Replacement value"
                          value={emptyFillValue}
                          onChange={(e) => setEmptyFillValue(e.target.value)}
                          className="min-h-10 w-36 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      )}
                      <button
                        type="button"
                        className={buttonClass}
                        onClick={() => {
                          try {
                            const res = cleanupEmptyCells(dataset, {
                              mode: emptyMode,
                              columnIndex: emptyCol,
                              fillValue: emptyFillValue,
                            });
                            setDataset(res.dataset);
                            setError('');
                            setNotice(
                              `Empty-cell cleanup done: ${res.cellsFilled} filled, ${res.rowsDropped} rows dropped, ${res.colsDropped} columns dropped.`,
                            );
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Cleanup failed.');
                          }
                        }}
                      >
                        Apply Cleanup
                      </button>
                    </div>
                  </CollapsibleDataPanel>

                  {/* Column Selection, Reordering & Rename Mapping */}
                  <CollapsibleDataPanel
                    title="Column Selection, Reordering & Rename Mapping"
                    subtitle="Choose which columns to keep, reorder them, or rename headers before export"
                    badge={`${activeColumnConfig.filter((c) => c.visible).length}/${dataset.headers.length} active`}
                    defaultOpen={false}
                  >
                    <div className="space-y-2">
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {activeColumnConfig.map((col, pos) => (
                          <div
                            key={`${col.index}-${pos}`}
                            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-2 text-xs dark:border-slate-800 dark:bg-slate-950"
                          >
                            <input
                              type="checkbox"
                              aria-label={`Include column ${col.label}`}
                              checked={col.visible}
                              onChange={(e) => {
                                const next = activeColumnConfig.map((c, idx) =>
                                  idx === pos ? { ...c, visible: e.target.checked } : c,
                                );
                                setColumnConfig(next);
                              }}
                              className="h-4 w-4 rounded"
                            />
                            <input
                              aria-label={`Rename column ${col.index + 1}`}
                              value={col.label}
                              onChange={(e) => {
                                const next = activeColumnConfig.map((c, idx) =>
                                  idx === pos ? { ...c, label: e.target.value } : c,
                                );
                                setColumnConfig(next);
                              }}
                              className="min-w-0 flex-1 rounded border border-slate-200 bg-transparent px-1.5 py-1 text-xs dark:border-slate-700"
                            />
                            <button
                              type="button"
                              aria-label={`Move ${col.label} left`}
                              disabled={pos === 0}
                              onClick={() => {
                                const copy = [...activeColumnConfig];
                                [copy[pos - 1], copy[pos]] = [copy[pos], copy[pos - 1]];
                                setColumnConfig(copy);
                              }}
                              className="min-h-8 min-w-8 rounded border border-slate-200 text-xs disabled:opacity-30 dark:border-slate-700"
                            >
                              ←
                            </button>
                            <button
                              type="button"
                              aria-label={`Move ${col.label} right`}
                              disabled={pos === activeColumnConfig.length - 1}
                              onClick={() => {
                                const copy = [...activeColumnConfig];
                                [copy[pos], copy[pos + 1]] = [copy[pos + 1], copy[pos]];
                                setColumnConfig(copy);
                              }}
                              className="min-h-8 min-w-8 rounded border border-slate-200 text-xs disabled:opacity-30 dark:border-slate-700"
                            >
                              →
                            </button>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className={buttonClass}
                        onClick={() => {
                          try {
                            const visible = activeColumnConfig.filter((c) => c.visible);
                            const renameMap: Record<number, string> = {};
                            visible.forEach((c) => {
                              renameMap[c.index] = c.label;
                            });
                            const updated = selectAndReorderColumns(
                              dataset,
                              visible.map((c) => c.index),
                              renameMap,
                            );
                            initializeDataset(updated, false);
                            setError('');
                            setNotice(`Applied column mapping (${updated.headers.length} columns active).`);
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'Unable to apply column mapping.');
                          }
                        }}
                      >
                        Apply Column Selection &amp; Order
                      </button>
                    </div>
                  </CollapsibleDataPanel>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">{filteredRows.length.toLocaleString()} matching rows</p>
                    <button
                      type="button"
                      className={buttonClass}
                      onClick={() =>
                        download(
                          exportDatasetCsv(dataset, {
                            delimiter: csvExportDelimiter,
                            includeUtf8Bom: true,
                            rowsOverride: filteredRows,
                          }),
                          'filtered-rows.csv',
                          'text/csv;charset=utf-8',
                        )
                      }
                    >
                      Export Matching Rows CSV
                    </button>
                  </div>
                  <DataTablePreview headers={dataset.headers} rows={filteredRows.slice(0, 200)} defaultPageSize={25} caption="Filtered preview (first 200 rows)" />
                </>
              )}
            </section>
          )}

          {mode === 'quality' && (
            <section className="space-y-5">
              <DataQualityValidationPanel
                originalDataset={originalDataset}
                currentDataset={dataset}
                onRevertToOriginal={() => {
                  if (!originalDataset) return;
                  initializeDataset(
                    {
                      ...originalDataset,
                      headers: [...originalDataset.headers],
                      rows: originalDataset.rows.map((r) => [...r]),
                    },
                    false,
                  );
                  setNotice('Reverted dataset back to originally loaded state.');
                }}
              />
              <BatchDataConvertPanel />
            </section>
          )}

          {mode === 'json' && (
            <section className="space-y-3">
              <h3 className="font-semibold">JSON Studio — Tree Editor, Highlighting, Format/Minify, Schema, JSONPath &amp; Diff</h3>
              <textarea
                aria-label="JSON source"
                className="min-h-44 w-full rounded-lg border p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                value={jsonText}
                onChange={(e) => {
                  setJsonText(e.target.value);
                  setJsonTreeValue(null);
                  setJsonTreeLoaded(false);
                  setJsonLargeNotice('');
                  setJsonErrorSnippet('');
                }}
              />
              {jsonErrorSnippet && (
                <pre role="alert" className="overflow-auto rounded-lg border border-rose-300 bg-rose-50 p-2.5 font-mono text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
                  {jsonErrorSnippet}
                </pre>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText, 2);
                    if (!parsed.ok) {
                      const loc = parsed.line ? ` (line ${parsed.line}, col ${parsed.column})` : '';
                      setError(`${parsed.error}${loc}`);
                      setJsonErrorSnippet(parsed.snippet ?? '');
                      return;
                    }
                    setError('');
                    setJsonErrorSnippet('');
                    setJsonText(parsed.formatted);
                    setJsonTreeValue(parsed.value as JsonValue);
                    if (parsed.largeDocument) {
                      setJsonTreeLoaded(false);
                      setJsonLargeNotice(
                        `Large JSON detected (${parsed.nodeCount.toLocaleString()}+ nodes). Interactive tree rendering is paused to keep the browser responsive — formatting, JSONPath, search, and CSV/Excel exports still work at full speed.`,
                      );
                    } else {
                      setJsonLargeNotice('');
                      setJsonTreeLoaded(true);
                    }
                  }}
                >
                  Parse &amp; open tree
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText, 2);
                    if (!parsed.ok) {
                      setError(`${parsed.error}${parsed.line ? ` (line ${parsed.line}, col ${parsed.column})` : ''}`);
                      setJsonErrorSnippet(parsed.snippet ?? '');
                      return;
                    }
                    setError('');
                    setJsonErrorSnippet('');
                    setJsonText(parsed.formatted);
                    setNotice('Formatted JSON (2 spaces).');
                  }}
                >
                  Format JSON
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText);
                    if (!parsed.ok) {
                      setError(`${parsed.error}${parsed.line ? ` (line ${parsed.line}, col ${parsed.column})` : ''}`);
                      setJsonErrorSnippet(parsed.snippet ?? '');
                      return;
                    }
                    setError('');
                    setJsonErrorSnippet('');
                    setJsonText(parsed.minified);
                    setNotice('Minified JSON.');
                  }}
                >
                  Minify JSON
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => setShowJsonHighlight((v) => !v)}
                >
                  {showJsonHighlight ? 'Hide Syntax Preview' : 'Syntax Highlight'}
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText);
                    if (!parsed.ok) {
                      setError(`${parsed.error}${parsed.line ? ` (line ${parsed.line}, col ${parsed.column})` : ''}`);
                      return;
                    }
                    try {
                      const tabular = jsonToTabularDataset(parsed.value);
                      const ds = normalizeDataset([tabular.headers, ...tabular.rows]);
                      download(exportDatasetCsv(ds, { includeUtf8Bom: true }), 'json-export.csv', 'text/csv;charset=utf-8');
                      setError('');
                      setNotice(`Exported ${tabular.rows.length} rows × ${tabular.headers.length} cols to CSV.`);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to convert JSON to CSV.');
                    }
                  }}
                >
                  Export JSON → CSV
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText);
                    if (!parsed.ok) {
                      setError(parsed.error);
                      return;
                    }
                    setError('');
                    setResultText(generateTypeScriptFromJson(parsed.value, 'DataModel'));
                  }}
                >
                  Generate TypeScript
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText);
                    if (!parsed.ok) {
                      setError(parsed.error);
                      return;
                    }
                    setError('');
                    setResultText(jsonToXml(parsed.value, 'root'));
                  }}
                >
                  Convert JSON → XML
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText);
                    if (!parsed.ok) {
                      setError(parsed.error);
                      return;
                    }
                    try {
                      const tabular = jsonToTabularDataset(parsed.value);
                      void exportMatrixToXlsxBlob(tabular.headers, tabular.rows, 'JSON_Data')
                        .then((blob) => downloadBlob(blob, 'json-export.xlsx'))
                        .catch((err) => setError(err instanceof Error ? err.message : 'Excel export failed.'));
                      setError('');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'JSON to Excel requires an object or array of objects.');
                    }
                  }}
                >
                  Export JSON to Excel
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText);
                    if (!parsed.ok) {
                      setError(parsed.error);
                      return;
                    }
                    download(parsed.formatted, 'formatted.json', 'application/json');
                  }}
                >
                  Download JSON
                </button>
              </div>

              {/* JSON Search & Replace */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                <input
                  aria-label="JSON search text"
                  placeholder="Search JSON..."
                  value={jsonFind}
                  onChange={(e) => setJsonFind(e.target.value)}
                  className="min-h-10 flex-1 rounded border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  aria-label="JSON replace text"
                  placeholder="Replace with..."
                  value={jsonReplace}
                  onChange={(e) => setJsonReplace(e.target.value)}
                  className="min-h-10 flex-1 rounded border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={jsonCaseSensitive}
                    onChange={(e) => setJsonCaseSensitive(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Match case
                </label>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const res = searchReplaceText(jsonText, jsonFind, jsonReplace, jsonCaseSensitive);
                    setJsonText(res.text);
                    setNotice(`Replaced ${res.count} occurrence(s) in JSON.`);
                  }}
                >
                  Replace All
                </button>
              </div>

              {showJsonHighlight && <SyntaxHighlightedCode code={jsonText} language="json" />}

              {jsonLargeNotice && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  <span>{jsonLargeNotice}</span>
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => {
                      setJsonTreeLoaded(true);
                      setJsonLargeNotice('');
                    }}
                  >
                    Render Tree Anyway
                  </button>
                </div>
              )}

              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold">JSONPath Query</p>
                  <input value={jsonPathExpr} onChange={(e) => setJsonPathExpr(e.target.value)} className="min-h-10 w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => {
                      const parsed = parseJsonWithLocation(jsonText);
                      if (!parsed.ok) {
                        setError(parsed.error);
                        return;
                      }
                      try {
                        const matches = evaluateJsonPath(parsed.value, jsonPathExpr);
                        setError('');
                        setResultText(JSON.stringify(matches, null, 2));
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'Invalid JSONPath');
                      }
                    }}
                  >
                    Run JSONPath
                  </button>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold">JSON Schema Validator</p>
                  <textarea value={jsonSchemaText} onChange={(e) => setJsonSchemaText(e.target.value)} rows={3} className="w-full rounded border border-slate-300 p-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-950" />
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => {
                      const data = parseJsonWithLocation(jsonText);
                      const schema = parseJsonWithLocation(jsonSchemaText);
                      if (!data.ok) { setError(data.error); return; }
                      if (!schema.ok) { setError(`Schema JSON error: ${schema.error}`); return; }
                      setError('');
                      const res = validateJsonAgainstSchema(data.value, schema.value);
                      setResultText(res.valid ? 'VALID: Document satisfies JSON Schema.' : res.issues.map((i) => `${i.path}: ${i.message}`).join('\n'));
                    }}
                  >
                    Validate Schema
                  </button>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold">Structured JSON Diff</p>
                  <textarea value={jsonDiffRight} onChange={(e) => setJsonDiffRight(e.target.value)} rows={3} placeholder="Paste second JSON to compare..." className="w-full rounded border border-slate-300 p-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-950" />
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => {
                      const left = parseJsonWithLocation(jsonText);
                      const right = parseJsonWithLocation(jsonDiffRight);
                      if (!left.ok || !right.ok) { setError('Both JSON inputs must be valid JSON.'); return; }
                      setError('');
                      const diffs = diffJsonValues(left.value, right.value);
                      setResultText(diffs.length === 0 ? 'No structural differences found.' : JSON.stringify(diffs, null, 2));
                    }}
                  >
                    Compare JSON
                  </button>
                </div>
              </div>

              {jsonTreeLoaded && (
                <JsonTreeEditor
                  value={jsonTreeValue}
                  onChange={(next) => {
                    setJsonTreeValue(next);
                    setJsonText(JSON.stringify(next, null, 2));
                  }}
                />
              )}
              {resultText && (
                <pre className="max-h-60 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-xs text-emerald-300">
                  {resultText}
                </pre>
              )}
            </section>
          )}

          {mode === 'xml' && (
            <section className="space-y-3">
              <h3 className="font-semibold">XML Studio — Format/Minify, Tree Editor, XPath, Diff &amp; XML ↔ JSON</h3>
              <textarea
                aria-label="XML source"
                className="min-h-44 w-full rounded-lg border p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                value={xmlText}
                onChange={(e) => {
                  setXmlText(e.target.value);
                  setXmlTreeValue(null);
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    try {
                      const tree = parseXmlTree(xmlText);
                      setXmlTreeValue(tree);
                      setError('');
                      setResultText('XML parsed successfully. Edit the tree below.');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Invalid XML.');
                    }
                  }}
                >
                  Parse &amp; open tree
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    try {
                      const formatted = formatXmlSafely(xmlText, 2);
                      setXmlText(formatted);
                      setError('');
                      setNotice('Formatted XML safely.');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Invalid XML.');
                    }
                  }}
                >
                  Format XML
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    try {
                      const minified = minifyXmlSafely(xmlText);
                      setXmlText(minified);
                      setError('');
                      setNotice('Minified XML safely.');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Invalid XML.');
                    }
                  }}
                >
                  Minify XML
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const check = validateXmlWithLocation(xmlText);
                    if (check.ok) {
                      setError('');
                      setResultText(`VALID XML · Root element: <${check.root}>`);
                    } else {
                      const loc = check.line ? ` (line ${check.line}${check.column ? `, col ${check.column}` : ''})` : '';
                      setError(`${check.error ?? 'Invalid XML'}${loc}`);
                    }
                  }}
                >
                  Validate XML
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => setShowXmlHighlight((v) => !v)}
                >
                  {showXmlHighlight ? 'Hide Syntax Preview' : 'Syntax Highlight'}
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    try {
                      setError('');
                      setResultText(JSON.stringify(xmlToJson(xmlText), null, 2));
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'XML to JSON conversion failed.');
                    }
                  }}
                >
                  Convert XML → JSON
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonWithLocation(jsonText);
                    if (!parsed.ok) {
                      setError(`JSON Studio input is invalid: ${parsed.error}`);
                      return;
                    }
                    const xmlOut = jsonToXml(parsed.value, 'root');
                    setXmlText(xmlOut);
                    setError('');
                    setNotice('Converted JSON Studio document into XML.');
                  }}
                >
                  Import JSON → XML
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    try {
                      const tree = xmlTreeValue ?? parseXmlTree(xmlText);
                      const serialized = '<?xml version="1.0" encoding="UTF-8"?>\n' + serializeXmlTree(tree);
                      setXmlText(serialized);
                      setXmlTreeValue(tree);
                      setError('');
                      download(serialized, 'edited.xml', 'application/xml');
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to serialize XML.');
                    }
                  }}
                >
                  Apply &amp; download XML
                </button>
              </div>

              {/* XML Search & Replace */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                <input
                  aria-label="XML search text"
                  placeholder="Search XML..."
                  value={xmlFind}
                  onChange={(e) => setXmlFind(e.target.value)}
                  className="min-h-10 flex-1 rounded border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <input
                  aria-label="XML replace text"
                  placeholder="Replace with..."
                  value={xmlReplace}
                  onChange={(e) => setXmlReplace(e.target.value)}
                  className="min-h-10 flex-1 rounded border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={xmlCaseSensitive}
                    onChange={(e) => setXmlCaseSensitive(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Match case
                </label>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const res = searchReplaceText(xmlText, xmlFind, xmlReplace, xmlCaseSensitive);
                    setXmlText(res.text);
                    setNotice(`Replaced ${res.count} occurrence(s) in XML.`);
                  }}
                >
                  Replace All
                </button>
              </div>

              {showXmlHighlight && <SyntaxHighlightedCode code={xmlText} language="xml" />}

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold">XPath Query</p>
                  <div className="flex gap-2">
                    <input
                      aria-label="XPath expression"
                      value={xpathExpr}
                      onChange={(e) => setXpathExpr(e.target.value)}
                      className="min-h-10 flex-1 rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      className={buttonClass}
                      onClick={() => {
                        try {
                          setError('');
                          const hits = evaluateXmlXPath(xmlText, xpathExpr);
                          setResultText(JSON.stringify(hits, null, 2));
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Invalid XPath expression.');
                        }
                      }}
                    >
                      Run XPath
                    </button>
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold">XML Comparison (Element, Attribute &amp; Text Diff)</p>
                  <textarea
                    aria-label="Second XML to compare"
                    value={xmlDiffRight}
                    onChange={(e) => setXmlDiffRight(e.target.value)}
                    rows={2}
                    placeholder="Paste second XML document to compare..."
                    className="w-full rounded border border-slate-300 p-1.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-950"
                  />
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => {
                      try {
                        setError('');
                        const diffs = diffXmlDocuments(xmlText, xmlDiffRight);
                        setResultText(
                          diffs.length === 0
                            ? 'No XML differences found.'
                            : JSON.stringify(diffs, null, 2),
                        );
                      } catch (err) {
                        setError(err instanceof Error ? err.message : 'XML comparison failed.');
                      }
                    }}
                  >
                    Compare XML
                  </button>
                </div>
              </div>

              {xmlTreeValue && (
                <XmlTreeEditor
                  node={xmlTreeValue}
                  onChange={(next) => {
                    setXmlTreeValue(next);
                    try {
                      setXmlText(serializeXmlTree(next));
                    } catch {
                      /* Show invalid names until corrected */
                    }
                  }}
                />
              )}
              {resultText && (
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-xs text-emerald-300">
                  {resultText}
                </pre>
              )}
              <p className="text-xs text-slate-500">DOCTYPE and external ENTITY declarations are blocked for XXE security.</p>
            </section>
          )}

          {mode === 'excel' && (
            <section className="space-y-4">
              <h3 className="font-semibold">Excel Workbook Studio (Multi-Sheet Navigation, Cleanup, Formulas &amp; Diff)</h3>
              <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                {excelSummary || 'Upload an XLSX/XLS workbook to inspect worksheets, compare sheets, clean empty rows/columns, and inspect formulas.'}
              </p>
              <p className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                Disclosure: Formulas are inspected statically using cached values. VBA macros, live formula recalculation, pivot tables, charts, and rich cell styling are not executed or preserved on re-export.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonClass}
                  disabled={!excelSheets.length}
                  onClick={() => {
                    const output = Object.fromEntries(excelSheets.map((sheet) => [sheet.name, sheet.rows]));
                    download(JSON.stringify(output, null, 2), 'workbook-sheets.json', 'application/json');
                  }}
                >
                  Export all sheets to JSON
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  disabled={!excelSheets.length}
                  onClick={() => {
                    const rows = excelSheets.flatMap((sheet) => sheet.rows.map((row, index) => ({ sheet: sheet.name, row: index + 1, values: row })));
                    download(JSON.stringify(rows, null, 2), 'workbook-rows.json', 'application/json');
                  }}
                >
                  Export rows to JSON
                </button>
              </div>

              {excelSheets.length > 0 && (
                <>
                  {/* Touch-friendly multi-sheet selector */}
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {excelSheets.map((sheet, idx) => (
                      <button
                        key={sheet.name}
                        type="button"
                        onClick={() => setActiveExcelSheetIdx(idx)}
                        className={
                          buttonClass +
                          (activeExcelSheetIdx === idx
                            ? ' border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200'
                            : '')
                        }
                      >
                        {sheet.name} ({sheet.rows.length} rows)
                      </button>
                    ))}
                  </div>

                  {excelSheets[activeExcelSheetIdx] && (() => {
                    const activeSheet = excelSheets[activeExcelSheetIdx];
                    const stringMatrix = activeSheet.rows.map((row) => row.map((v) => String(v ?? '')));
                    return (
                      <div className="space-y-3 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold">
                            Active Sheet: {activeSheet.name} · {activeSheet.rows.length} rows · {activeSheet.formulas.filter((f) => f.formula).length} formulas
                          </h4>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              className={buttonClass}
                              onClick={() => {
                                if (activeSheet.rows.length === 0) return;
                                const normalized = normalizeDataset(activeSheet.rows);
                                initializeDataset(normalized, true);
                                setMode('clean');
                                setNotice(`Loaded worksheet "${activeSheet.name}" into Filter, Clean & Analysis workspace.`);
                              }}
                            >
                              Analyze &amp; Clean Sheet
                            </button>
                            <button
                              type="button"
                              className={buttonClass}
                              onClick={() => {
                                const cleaned = cleanExcelSheetMatrix(stringMatrix, {
                                  removeEmptyRows: true,
                                  removeEmptyCols: true,
                                  removeDuplicates: true,
                                  trimCells: true,
                                });
                                if (cleaned.rows.length === 0) return;
                                const ds = normalizeDataset(cleaned.rows);
                                download(exportDatasetCsv(ds, { includeUtf8Bom: true }), `${activeSheet.name}-cleaned.csv`, 'text/csv;charset=utf-8');
                                setNotice(
                                  `Exported cleaned CSV (-${cleaned.removedRows} empty rows, -${cleaned.removedCols} empty cols, -${cleaned.removedDuplicates} duplicates).`,
                                );
                              }}
                            >
                              Clean &amp; Export Sheet CSV
                            </button>
                            <button
                              type="button"
                              className={buttonClass}
                              onClick={() => {
                                const cleaned = cleanExcelSheetMatrix(stringMatrix, {
                                  removeEmptyRows: true,
                                  removeEmptyCols: true,
                                  removeDuplicates: true,
                                  trimCells: true,
                                });
                                const [hdr = [], ...body] = cleaned.rows;
                                void exportMatrixToXlsxBlob(hdr, body, activeSheet.name)
                                  .then((blob) => downloadBlob(blob, `${activeSheet.name}-cleaned.xlsx`));
                              }}
                            >
                              Clean &amp; Export Sheet XLSX
                            </button>
                          </div>
                        </div>

                        <DataTablePreview
                          headers={(activeSheet.rows[0] ?? []).map((v, i) => String(v || `Column ${i + 1}`))}
                          rows={activeSheet.rows.slice(1, 201).map((row) => row.map((v) => String(v ?? '')))}
                          defaultPageSize={25}
                          caption={`Preview: ${activeSheet.name} (first 200 rows)`}
                        />

                        {activeSheet.formulas.length > 0 && (
                          <div className="max-h-52 overflow-auto rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-800">
                            <h5 className="mb-2 font-semibold">Formula &amp; Cell Format Inspection (static, not executed)</h5>
                            {activeSheet.formulas.slice(0, 120).map((f) => (
                              <div key={f.cell} className="grid grid-cols-[5rem_1fr_auto] gap-2 border-t py-1 dark:border-slate-800">
                                <b>{f.cell}</b>
                                <span className="break-all font-mono">
                                  {f.formula ? `=${f.formula}` : f.value} <span className="text-slate-500">· cached: {f.value}</span>
                                </span>
                                <span className="font-mono text-[11px] text-slate-400">{f.numFmt}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Intra-workbook sheet comparison */}
                  {excelSheets.length >= 2 && (
                    <div className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
                      <h4 className="text-sm font-semibold">Compare Two Sheets in This Workbook</h4>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label="Compare left worksheet"
                          value={excelCompareLeft}
                          onChange={(e) => setExcelCompareLeft(Number(e.target.value))}
                          className="min-h-10 rounded border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          {excelSheets.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
                        </select>
                        <span className="text-xs text-slate-500">vs</span>
                        <select
                          aria-label="Compare right worksheet"
                          value={excelCompareRight}
                          onChange={(e) => setExcelCompareRight(Number(e.target.value))}
                          className="min-h-10 rounded border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-950"
                        >
                          {excelSheets.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
                        </select>
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() => {
                            const left = excelSheets[excelCompareLeft];
                            const right = excelSheets[excelCompareRight];
                            if (!left || !right) return;
                            const cmp = compareExcelSheets(
                              { name: left.name, rows: left.rows.map((r) => r.map((v) => String(v ?? ''))) },
                              { name: right.name, rows: right.rows.map((r) => r.map((v) => String(v ?? ''))) },
                            );
                            setExcelComparison(
                              `${cmp.leftName} vs ${cmp.rightName}: ${cmp.differenceCount.toLocaleString()} differing cell(s) out of ${cmp.comparedCells.toLocaleString()} compared.`,
                            );
                            setExcelCellDiffs(
                              cmp.differences.map((d) => ({
                                sheet: `${cmp.leftName} ↔ ${cmp.rightName}`,
                                cell: d.address,
                                left: d.leftValue,
                                right: d.rightValue,
                              })),
                            );
                          }}
                        >
                          Compare Sheets
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h4 className="font-semibold">Cell-level Two-Workbook Comparison</h4>
                <label className={`${buttonClass} inline-flex cursor-pointer items-center`}>
                  Choose two Excel files
                  <input
                    className="hidden"
                    type="file"
                    accept=".xlsx,.xls"
                    multiple
                    onChange={(event) => {
                      const files = event.target.files;
                      if (!files || files.length !== 2) {
                        setError('Select exactly two Excel files.');
                        return;
                      }
                      setBusy(true);
                      setError('');
                      setExcelCellDiffs([]);
                      void Promise.all(
                        Array.from(files).map(async (file) => {
                          if (file.size > ADVANCED_CSV_MAX_BYTES) throw new Error('Each workbook must be 50 MB or smaller.');
                          const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', bookVBA: false, cellFormula: true });
                          return {
                            name: file.name,
                            sheets: Object.fromEntries(
                              wb.SheetNames.map((name) => {
                                const sheet = wb.Sheets[name];
                                const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' });
                                return [name, rows];
                              }),
                            ),
                          };
                        }),
                      )
                        .then(([a, b]) => {
                          const names = [...new Set([...Object.keys(a.sheets), ...Object.keys(b.sheets)])].sort();
                          const diffs: Array<{ sheet: string; cell: string; left: string; right: string }> = [];
                          const report = names.map((name) => {
                            const left = a.sheets[name];
                            const right = b.sheets[name];
                            if (!left || !right) return `${name}: sheet exists only in ${left ? a.name : b.name}`;
                            const cmp = compareExcelSheets(
                              { name, rows: left.map((r) => r.map((v) => String(v ?? ''))) },
                              { name, rows: right.map((r) => r.map((v) => String(v ?? ''))) },
                              150,
                            );
                            cmp.differences.forEach((d) => {
                              if (diffs.length < 150) {
                                diffs.push({ sheet: name, cell: d.address, left: d.leftValue, right: d.rightValue });
                              }
                            });
                            return `${name}: ${cmp.differenceCount} differing cell(s)`;
                          });
                          setExcelCellDiffs(diffs);
                          setExcelComparison(`${a.name} vs ${b.name}\n${report.join('\n')}`);
                        })
                        .catch((err) => setError(err instanceof Error ? err.message : 'Comparison failed.'))
                        .finally(() => setBusy(false));
                    }}
                  />
                </label>
                {excelComparison && <pre className="whitespace-pre-wrap rounded-lg bg-slate-950 p-3 text-xs text-emerald-300">{excelComparison}</pre>}
                {excelCellDiffs.length > 0 && (
                  <div className="max-h-60 overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900">
                        <tr>
                          <th className="p-2">Sheet</th>
                          <th className="p-2">Cell</th>
                          <th className="p-2">Left</th>
                          <th className="p-2">Right</th>
                        </tr>
                      </thead>
                      <tbody>
                        {excelCellDiffs.map((d, i) => (
                          <tr key={`${d.sheet}-${d.cell}-${i}`} className="border-t border-slate-100 dark:border-slate-800">
                            <td className="p-2 font-medium">{d.sheet}</td>
                            <td className="p-2 font-mono">{d.cell}</td>
                            <td className="p-2 text-rose-700 dark:text-rose-300">{d.left || '(empty)'}</td>
                            <td className="p-2 text-emerald-700 dark:text-emerald-300">{d.right || '(empty)'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {mode === 'sqlite' && (
            <section className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
              <h3 className="font-semibold">SQLite Database Viewer, Schema Explorer &amp; Read-Only Query Runner</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300">{sqliteSummary || 'Open a SQLite database to list tables, inspect schemas, and query it.'}</p>
              {sqliteDatabase ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    {sqliteTables.map((table) => {
                      const quoted = quoteSqliteIdentifier(table);
                      return (
                        <div key={table} className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                          <button
                            type="button"
                            className="min-h-10 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                            onClick={() => {
                              const q = `SELECT * FROM ${quoted} LIMIT ${Math.min(100, sqlRowLimit)};`;
                              setSqlQuery(q);
                              setSqlError('');
                              executeSql(q);
                            }}
                          >
                            {table}
                          </button>
                          <button
                            type="button"
                            title="Inspect table schema"
                            className="min-h-10 border-l border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-300"
                            onClick={() => {
                              const q = `PRAGMA table_info(${quoted});`;
                              setSqlQuery(q);
                              executeSql(q);
                            }}
                          >
                            Schema
                          </button>
                          <button
                            type="button"
                            title="Inspect table indexes"
                            className="min-h-10 border-l border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            onClick={() => {
                              const q = `PRAGMA index_list(${quoted});`;
                              setSqlQuery(q);
                              executeSql(q);
                            }}
                          >
                            Indexes
                          </button>
                          <button
                            type="button"
                            title="Count table rows"
                            className="min-h-10 border-l border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                            onClick={() => {
                              const q = `SELECT COUNT(*) AS row_count FROM ${quoted};`;
                              setSqlQuery(q);
                              executeSql(q);
                            }}
                          >
                            Count
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <label className="block text-sm font-medium">
                    SQL query
                    <textarea
                      aria-label="SQL query"
                      className="mt-1 min-h-28 w-full rounded-lg border p-3 font-mono text-sm dark:border-slate-700 dark:bg-slate-950"
                      value={sqlQuery}
                      onChange={(event) => setSqlQuery(event.target.value)}
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" className={buttonClass} disabled={busy} onClick={() => executeSql(sqlQuery)}>
                      Run read-only query
                    </button>
                    <button
                      type="button"
                      className={buttonClass}
                      disabled={busy || !sqlQuery.trim()}
                      onClick={() => executeSql(`EXPLAIN QUERY PLAN ${sqlQuery.replace(/^\s*EXPLAIN\s+QUERY\s+PLAN\s+/i, '')}`)}
                    >
                      EXPLAIN QUERY PLAN
                    </button>
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                      Row Limit
                      <select
                        aria-label="SQLite max rows"
                        value={sqlRowLimit}
                        onChange={(e) => setSqlRowLimit(Number(e.target.value))}
                        className="min-h-11 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                      >
                        <option value={100}>100 rows</option>
                        <option value={500}>500 rows</option>
                        <option value={1000}>1,000 rows</option>
                        <option value={5000}>5,000 rows (max)</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      className={buttonClass}
                      onClick={() => {
                        setSqliteDatabase(null);
                        setSqliteTables([]);
                        setSqlResults([]);
                        setSqlDurationMs(null);
                        setSqliteSummary('Database closed.');
                      }}
                    >
                      Close database
                    </button>
                    {sqlDurationMs !== null && (
                      <span className="text-xs font-mono text-slate-500">Executed in {sqlDurationMs} ms</span>
                    )}
                  </div>

                  {sqlHistory.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-semibold text-slate-500">Recent:</span>
                      {sqlHistory.slice(0, 5).map((hist, i) => (
                        <button
                          key={`${i}-${hist}`}
                          type="button"
                          onClick={() => setSqlQuery(hist)}
                          className="min-h-9 max-w-xs truncate rounded border border-slate-200 px-2 py-0.5 font-mono text-[11px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          {hist}
                        </button>
                      ))}
                    </div>
                  )}

                  {sqlError && <p role="alert" className="rounded bg-rose-50 p-3 text-sm text-rose-700">{sqlError}</p>}
                  {sqlResults.map((result, index) => (
                    <div key={index} className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-500">
                          {result.truncated
                            ? `Result exceeded ${sqlRowLimit.toLocaleString()} rows · displaying first ${sqlRowLimit.toLocaleString()} to protect browser memory`
                            : `${result.totalRows.toLocaleString()} rows returned`}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className={buttonClass}
                            onClick={() => {
                              const ds = normalizeDataset([result.columns, ...result.rows.map((r) => r.map((v) => (v === null ? '' : String(v))))]);
                              download(exportDatasetCsv(ds, { includeUtf8Bom: true }), `sqlite-result-${index + 1}.csv`, 'text/csv;charset=utf-8');
                            }}
                          >
                            Export Result CSV
                          </button>
                          <button
                            type="button"
                            className={buttonClass}
                            onClick={() => {
                              const objs = result.rows.map((r) => Object.fromEntries(result.columns.map((c, ci) => [c, r[ci]])));
                              download(JSON.stringify(objs, null, 2), `sqlite-result-${index + 1}.json`, 'application/json');
                            }}
                          >
                            Export Result JSON
                          </button>
                        </div>
                      </div>
                      <DataTablePreview
                        caption={`Query Result #${index + 1}`}
                        headers={result.columns}
                        rows={result.rows.map((row) => row.map((v) => (v === null ? 'NULL' : String(v))))}
                        defaultPageSize={25}
                        emptyMessage="Query returned 0 rows."
                      />
                    </div>
                  ))}
                </>
              ) : (
                <p className="text-sm text-slate-500">
                  Choose a .db, .sqlite, or .sqlite3 file. The SQLite WebAssembly runtime is loaded on demand in a dedicated worker; database contents remain in your browser.
                </p>
              )}
              <p className="text-xs text-slate-500">
                Read-only safety: only SELECT, WITH, EXPLAIN and approved inspection PRAGMAs are allowed. Writes and schema changes are blocked.
              </p>
            </section>
          )}

          {!dataset && ['pivot', 'chart', 'duplicates', 'clean'].includes(mode) && (
            <p className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">
              Upload a CSV or Excel workbook to begin.
            </p>
          )}
        </div>
      }
    />
  );
}
