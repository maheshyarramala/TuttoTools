import { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { DataTablePreview } from '../../components/data/DataTablePreview';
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
  applyMultiFiltersAndSort,
  cleanDataset,
  exportDatasetCsv,
  exportDatasetSql,
  findDuplicateRowsByColumns,
  findReplaceDataset,
  mergeDatasetColumns,
  normalizeColumnValues,
  normalizeDataset,
  parseJsonSafely,
  pivotDataset,
  profileDataset,
  splitDatasetColumn,
  type AdvancedDataset,
  type FilterCondition,
  type FilterOperator,
  type NormalizationMode,
  type SortRule,
} from '../../services/data/advancedDataService';
import { buildChartSvg, exportSvgToPngBlob, type ChartKind } from '../../services/data/dataChartService';
import {
  diffJsonValues,
  evaluateJsonPath,
  evaluateXmlXPath,
  generateTypeScriptFromJson,
  jsonToXml,
  validateJsonAgainstSchema,
  xmlToJson,
} from '../../services/data/jsonXmlQueryService';
import { downloadBlob } from '../../services/fileService';
import type { ToolDefinition } from '../../types/tool';
import { JsonTreeEditor, XmlTreeEditor } from './DataTreeEditors';
import { parseXmlTree, serializeXmlTree, type JsonValue, type XmlNode } from './dataTreeHelpers';
import { openSqliteReadOnly, runReadOnlySql, type SqliteQueryResult, type SqliteSession } from '../../services/data/sqliteWasmService';

type Mode = 'profile' | 'pivot' | 'chart' | 'duplicates' | 'clean' | 'json' | 'xml' | 'excel' | 'sqlite';

const buttonClass =
  'rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800 whitespace-nowrap shrink-0';

export default function AdvancedDataStudioTool({ tool }: { tool: ToolDefinition }) {
  const [dataset, setDataset] = useState<AdvancedDataset | null>(null);
  const [fileName, setFileName] = useState('');
  const [mode, setMode] = useState<Mode>('profile');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Multi-condition filters & multi-column sort
  const [conditions, setConditions] = useState<FilterCondition[]>([{ column: -1, operator: 'contains', value: '' }]);
  const [sortRules, setSortRules] = useState<SortRule[]>([{ column: -1, direction: 'asc' }]);

  // Data cleaning & column transforms
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [transformCol, setTransformCol] = useState(0);
  const [mergeColB, setMergeColB] = useState(0);
  const [delimiter, setDelimiter] = useState(' ');
  const [computedName, setComputedName] = useState('total');
  const [computedFormula, setComputedFormula] = useState('');
  const [normMode, setNormMode] = useState<NormalizationMode>('trim');

  // Key-column deduplication
  const [dedupeColumns, setDedupeColumns] = useState<number[]>([]);

  // Pivot & Chart
  const [groupCol, setGroupCol] = useState(0);
  const [valueCol, setValueCol] = useState(0);
  const [chartKind, setChartKind] = useState<ChartKind>('bar');
  const [chartTitle, setChartTitle] = useState('Dataset Summary');
  const chartXLabel = '';
  const [chartYLabel, setChartYLabel] = useState('');

  // JSON & XML advanced workbench
  const [jsonText, setJsonText] = useState('{"customers":[{"id":"001","name":"Aarav","spend":1250},{"id":"002","name":"Diya","spend":2400}]}');
  const [jsonSchemaText, setJsonSchemaText] = useState('{"type":"object","required":["customers"],"properties":{"customers":{"type":"array"}}}');
  const [jsonPathExpr, setJsonPathExpr] = useState('$.customers[*].name');
  const [jsonDiffRight, setJsonDiffRight] = useState('');
  const [xmlText, setXmlText] = useState('<customers><customer id="001">Aarav</customer><customer id="002">Diya</customer></customers>');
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
  const [excelComparison, setExcelComparison] = useState('');
  const [excelCellDiffs, setExcelCellDiffs] = useState<Array<{ sheet: string; cell: string; left: string; right: string }>>([]);

  // SQLite studio
  const [sqliteSummary, setSqliteSummary] = useState('');
  const [sqliteDatabase, setSqliteDatabase] = useState<SqliteSession | null>(null);
  const [sqliteTables, setSqliteTables] = useState<string[]>([]);
  const [sqlQuery, setSqlQuery] = useState("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name;");
  const [sqlHistory, setSqlHistory] = useState<string[]>([]);
  const [sqlDurationMs, setSqlDurationMs] = useState<number | null>(null);
  const [sqlResults, setSqlResults] = useState<SqliteQueryResult>([]);
  const [sqlError, setSqlError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { sqliteDatabase?.worker.terminate(); }, [sqliteDatabase]);

  const profile = useMemo(() => (dataset ? profileDataset(dataset) : []), [dataset]);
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

  const chartSvg = useMemo(() => {
    if (!dataset) return '';
    const rawData =
      chartKind === 'scatter' || chartKind === 'histogram'
        ? dataset.rows.slice(0, 500).map((row, idx) => ({
            label: row[groupCol] || `#${idx + 1}`,
            value: Number(row[valueCol]) || 0,
            xValue: Number(row[groupCol]),
          }))
        : pivot.map((p) => ({ label: p.label, value: p.sum }));
    return buildChartSvg(rawData, {
      kind: chartKind,
      title: chartTitle,
      xLabel: chartXLabel || dataset.headers[groupCol],
      yLabel: chartYLabel || dataset.headers[valueCol],
    });
  }, [dataset, chartKind, chartTitle, chartXLabel, chartYLabel, groupCol, valueCol, pivot]);

  const chartSvgUri = useMemo(
    () => (chartSvg ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(chartSvg)}` : ''),
    [chartSvg],
  );

  const loadCsv = async (file: File) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (file.size > ADVANCED_CSV_MAX_BYTES) throw new Error('This CSV exceeds the 50 MB safety limit. Split it into smaller files.');
      const parsed = await new Promise<{ rows: string[][]; truncated: boolean }>((resolve, reject) => {
        const retained: string[][] = [];
        let maxDataRows = ADVANCED_CSV_MAX_ROWS;
        let retainedCells = 0;
        let truncated = false;
        let validationError: Error | null = null;
        Papa.parse<string[]>(file, {
          worker: true,
          skipEmptyLines: 'greedy',
          dynamicTyping: false,
          step: (result, parser) => {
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
            if (validationError) reject(validationError);
            else resolve({ rows: retained, truncated });
          },
          error: (err) => reject(err),
        });
      });
      const next = normalizeDataset(parsed.rows, ADVANCED_CSV_MAX_ROWS);
      if (parsed.truncated) {
        next.truncated = true;
        setNotice(`Preview limited to ${next.rows.length.toLocaleString()} rows / ${ADVANCED_CSV_MAX_CELLS.toLocaleString()} cells to protect browser memory. Use a smaller file to work with the complete dataset.`);
      }
      if (!next.headers.length) throw new Error('No columns were detected in this file.');
      setDataset(next);
      setFileName(file.name);
      setConditions([{ column: -1, operator: 'contains', value: '' }]);
      setSortRules([{ column: -1, direction: 'asc' }]);
      setDedupeColumns([]);
      setGroupCol(0);
      setValueCol(Math.min(1, next.headers.length - 1));
      setMode('profile');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read this file.');
    } finally {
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
      if (first) {
        const normalized = normalizeDataset(first.rows);
        setDataset(normalized);
        setGroupCol(0);
        setValueCol(Math.min(1, normalized.headers.length - 1));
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
    void runReadOnlySql(sqliteDatabase, queryToRun)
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
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-semibold text-slate-900 dark:text-white">Advanced Data Studio</h2>
                <p className="text-sm text-slate-500">
                  Local data workspace · multi-filter/sort, safe computed columns, 7 SVG/PNG chart types, JSON Schema/JSONPath, XML XPath, Excel cell diff &amp; SQLite.
                </p>
              </div>
              <label className={`${buttonClass} cursor-pointer`}>
                Open data file
                <input
                  className="hidden"
                  type="file"
                  accept=".csv,.tsv,.txt,.json,.xml,.xlsx,.xls,.db,.sqlite,.sqlite3"
                  onChange={(event) => handleFile(event.target.files?.[0])}
                />
              </label>
            </div>
            {fileName && <p className="mt-3 text-xs text-slate-500">Loaded: {fileName}</p>}
            {busy && <p className="mt-3 text-sm text-indigo-600">Processing in the background…</p>}
            {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200">{notice}</p>}
            {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
          </section>

          <nav className="flex flex-wrap gap-2">
            {(['profile', 'pivot', 'chart', 'duplicates', 'clean', 'json', 'xml', 'excel', 'sqlite'] as Mode[]).map((item) => (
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
                  json: 'JSON workbench',
                  xml: 'XML & XPath',
                  excel: 'Excel studio',
                  sqlite: 'SQLite viewer',
                })[item]}
              </button>
            ))}
          </nav>

          {dataset && ['profile', 'pivot', 'chart', 'duplicates', 'clean', 'excel'].includes(mode) && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={buttonClass} onClick={() => download(exportDatasetCsv(dataset), 'cleaned-data.csv', 'text/csv;charset=utf-8')}>
                Export safe CSV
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
              <span className="text-xs text-slate-500">
                {dataset.totalRows.toLocaleString()} source rows · {dataset.rows.length.toLocaleString()} loaded · {dataset.headers.length} columns
              </span>
            </div>
          )}

          {mode === 'profile' && (
            <section className="space-y-3">
              <h3 className="font-semibold">Column profile &amp; missing-value analysis</h3>
              {dataset ? (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-900">
                      <tr>
                        {['Column', 'Filled', 'Empty', 'Missing %', 'Unique', 'Duplicates', 'Numeric', 'Min', 'Max', 'Average', 'Median'].map((h) => (
                          <th key={h} className="whitespace-nowrap p-2 font-semibold">{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {profile.map((p) => {
                        const missPct = dataset.rows.length ? ((p.empty / dataset.rows.length) * 100).toFixed(1) : '0.0';
                        return (
                          <tr key={p.name} className="border-t border-slate-100 tabular-nums dark:border-slate-800">
                            <td className="whitespace-nowrap p-2 font-semibold">{p.name}</td>
                            <td className="p-2">{p.nonEmpty}</td>
                            <td className="p-2">{p.empty}</td>
                            <td className="p-2">{missPct}%</td>
                            <td className="p-2">{p.unique}</td>
                            <td className="p-2">{p.duplicates}</td>
                            <td className="p-2">{p.numericCount}</td>
                            <td className="p-2">{p.min ?? '—'}</td>
                            <td className="p-2">{p.max ?? '—'}</td>
                            <td className="p-2">{p.average?.toFixed(2) ?? '—'}</td>
                            <td className="p-2">{p.median?.toFixed(2) ?? '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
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
              <h3 className="font-semibold">Interactive Chart Builder (SVG &amp; PNG export)</h3>
              {dataset ? (
                <>
                  <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800 dark:bg-slate-900">
                    <label className="text-xs font-semibold">
                      Chart Type
                      <select aria-label="Chart type" value={chartKind} onChange={(e) => setChartKind(e.target.value as ChartKind)} className="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950">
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
                      Category / X Column
                      <select value={groupCol} onChange={(e) => setGroupCol(Number(e.target.value))} className="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                        {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      Value / Y Column
                      <select value={valueCol} onChange={(e) => setValueCol(Number(e.target.value))} className="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950">
                        {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-semibold">
                      Chart Title
                      <input value={chartTitle} onChange={(e) => setChartTitle(e.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                    <label className="text-xs font-semibold">
                      Y Axis Label
                      <input value={chartYLabel} onChange={(e) => setChartYLabel(e.target.value)} placeholder={dataset.headers[valueCol]} className="mt-1 w-full rounded border border-slate-300 bg-white p-2 text-xs dark:border-slate-700 dark:bg-slate-950" />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={buttonClass} onClick={() => download(chartSvg, `toolora-${chartKind}-chart.svg`, 'image/svg+xml;charset=utf-8')}>
                      Download SVG
                    </button>
                    <button
                      type="button"
                      className={buttonClass}
                      onClick={() => {
                        void exportSvgToPngBlob(chartSvg)
                          .then((blob) => downloadBlob(blob, `toolora-${chartKind}-chart.png`))
                          .catch((err) => setError(err instanceof Error ? err.message : 'PNG export failed.'));
                      }}
                    >
                      Download PNG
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
                        <select value={normMode} onChange={(e) => setNormMode(e.target.value as NormalizationMode)} className="rounded border border-slate-300 bg-white p-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                          <option value="trim">Trim whitespace</option>
                          <option value="uppercase">UPPERCASE</option>
                          <option value="lowercase">lowercase</option>
                          <option value="number">Normalize Number</option>
                          <option value="iso-date">ISO Date (YYYY-MM-DD)</option>
                        </select>
                        <button type="button" className={buttonClass} onClick={() => setDataset(normalizeColumnValues(dataset, transformCol, normMode))}>
                          Normalize
                        </button>
                        <button type="button" className={buttonClass} onClick={() => setDataset(cleanDataset(dataset))}>
                          Trim &amp; Drop Empty Rows
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Split, Merge &amp; Computed Column</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input placeholder="Delimiter" value={delimiter} onChange={(e) => setDelimiter(e.target.value)} className="w-20 rounded border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <button type="button" className={buttonClass} onClick={() => setDataset(splitDatasetColumn(dataset, transformCol, delimiter))}>
                          Split Selected Col
                        </button>
                        <select value={mergeColB} onChange={(e) => setMergeColB(Number(e.target.value))} className="rounded border border-slate-300 bg-white p-1.5 text-xs dark:border-slate-700 dark:bg-slate-950">
                          {dataset.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                        </select>
                        <button type="button" className={buttonClass} onClick={() => setDataset(mergeDatasetColumns(dataset, transformCol, mergeColB, delimiter, `${dataset.headers[transformCol]}_${dataset.headers[mergeColB]}`))}>
                          Merge Cols
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input placeholder="New column name" value={computedName} onChange={(e) => setComputedName(e.target.value)} className="w-32 rounded border border-slate-300 px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950" />
                        <input placeholder="e.g. {price} * {qty} * 1.18" value={computedFormula} onChange={(e) => setComputedFormula(e.target.value)} className="flex-1 rounded border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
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

                  <p className="text-xs text-slate-500">{filteredRows.length.toLocaleString()} matching rows</p>
                  <DataTablePreview headers={dataset.headers} rows={filteredRows.slice(0, 200)} defaultPageSize={25} caption="Filtered preview (first 200 rows)" />
                </>
              )}
            </section>
          )}

          {mode === 'json' && (
            <section className="space-y-3">
              <h3 className="font-semibold">JSON Tree, Schema Validator, JSONPath, Diff, XML &amp; TypeScript</h3>
              <textarea
                aria-label="JSON source"
                className="min-h-44 w-full rounded-lg border p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                value={jsonText}
                onChange={(e) => {
                  setJsonText(e.target.value);
                  setJsonTreeValue(null);
                  setJsonTreeLoaded(false);
                }}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonSafely(jsonText);
                    if (!parsed.ok) {
                      setError(parsed.error);
                      return;
                    }
                    setError('');
                    setJsonText(parsed.formatted);
                    setJsonTreeValue(parsed.value as JsonValue);
                    setJsonTreeLoaded(true);
                  }}
                >
                  Parse &amp; open tree
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonSafely(jsonText);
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
                    const parsed = parseJsonSafely(jsonText);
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
                    const parsed = parseJsonSafely(jsonText);
                    if (!parsed.ok) {
                      setError(parsed.error);
                      return;
                    }
                    const rows = Array.isArray(parsed.value) ? parsed.value : [parsed.value];
                    if (!rows.every((item) => typeof item === 'object' && item !== null && !Array.isArray(item))) {
                      setError('JSON to Excel requires an object or array of objects.');
                      return;
                    }
                    const sheet = XLSX.utils.json_to_sheet(rows as Record<string, unknown>[]);
                    const wb = XLSX.utils.book_new();
                    XLSX.utils.book_append_sheet(wb, sheet, 'Data');
                    const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
                    downloadBlob(
                      new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
                      'json-export.xlsx',
                    );
                    setError('');
                  }}
                >
                  Export JSON to Excel
                </button>
                <button
                  type="button"
                  className={buttonClass}
                  onClick={() => {
                    const parsed = parseJsonSafely(jsonText);
                    if (!parsed.ok) {
                      setError(parsed.error);
                      return;
                    }
                    download(JSON.stringify(parsed.value, null, 2), 'formatted.json', 'application/json');
                  }}
                >
                  Download JSON
                </button>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-xs font-semibold">JSONPath Query</p>
                  <input value={jsonPathExpr} onChange={(e) => setJsonPathExpr(e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950" />
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => {
                      const parsed = parseJsonSafely(jsonText);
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
                      const data = parseJsonSafely(jsonText);
                      const schema = parseJsonSafely(jsonSchemaText);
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
                      const left = parseJsonSafely(jsonText);
                      const right = parseJsonSafely(jsonDiffRight);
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
              <h3 className="font-semibold">XML Tree, XPath Query &amp; XML → JSON</h3>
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
                      setError('');
                      setResultText(JSON.stringify(xmlToJson(xmlText), null, 2));
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'XML to JSON conversion failed.');
                    }
                  }}
                >
                  Convert XML → JSON
                </button>
                <input
                  aria-label="XPath expression"
                  value={xpathExpr}
                  onChange={(e) => setXpathExpr(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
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
              <p className="text-xs text-slate-500">DOCTYPE and entity declarations are blocked for security.</p>
            </section>
          )}

          {mode === 'excel' && (
            <section className="space-y-3">
              <h3 className="font-semibold">Excel Workbook Studio (Formulas, Number Formats &amp; Cell-Level Diff)</h3>
              <p className="whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                {excelSummary || 'Upload an XLSX/XLS workbook to inspect worksheets, formulas, and cell number formats.'}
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

              {excelSheets.map((sheet) => (
                <details key={sheet.name} className="rounded-lg border p-3 dark:border-slate-700">
                  <summary className="cursor-pointer text-sm font-semibold">
                    {sheet.name} · {sheet.rows.length} rows · {sheet.formulas.filter((f) => f.formula).length} formulas
                  </summary>
                  <div className="mt-3 overflow-x-auto">
                    <DataTablePreview
                      headers={(sheet.rows[0] ?? []).map((v, i) => String(v || `Column ${i + 1}`))}
                      rows={sheet.rows.slice(1, 101).map((row) => row.map((v) => String(v ?? '')))}
                      defaultPageSize={10}
                      caption={`Preview: ${sheet.name} (first 100 rows)`}
                    />
                  </div>
                  {sheet.formulas.length > 0 && (
                    <div className="mt-3 max-h-52 overflow-auto text-xs">
                      <h4 className="mb-2 font-semibold">Formula &amp; Cell Format Inspection (static, not executed)</h4>
                      {sheet.formulas.slice(0, 120).map((f) => (
                        <div key={f.cell} className="grid grid-cols-[5rem_1fr_auto] gap-2 border-t py-1">
                          <b>{f.cell}</b>
                          <span className="break-all font-mono">
                            {f.formula ? `=${f.formula}` : f.value} <span className="text-slate-500">· cached: {f.value}</span>
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">{f.numFmt}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </details>
              ))}

              <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <h4 className="font-semibold">Cell-level Workbook Comparison</h4>
                <label className={`${buttonClass} inline-block cursor-pointer`}>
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
                            const maxRows = Math.max(left.length, right.length);
                            let diffCount = 0;
                            for (let r = 0; r < maxRows; r += 1) {
                              const lr = left[r] ?? [];
                              const rr = right[r] ?? [];
                              const maxCols = Math.max(lr.length, rr.length);
                              for (let c = 0; c < maxCols; c += 1) {
                                const lv = String(lr[c] ?? '');
                                const rv = String(rr[c] ?? '');
                                if (lv !== rv) {
                                  diffCount += 1;
                                  if (diffs.length < 150) {
                                    diffs.push({ sheet: name, cell: XLSX.utils.encode_cell({ r, c }), left: lv, right: rv });
                                  }
                                }
                              }
                            }
                            return `${name}: ${diffCount} differing cell(s)`;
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
                          <th className="p-2">Workbook A</th>
                          <th className="p-2">Workbook B</th>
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
                    {sqliteTables.map((table) => (
                      <div key={table} className="inline-flex items-center overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          className="px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                          onClick={() => {
                            const q = `SELECT * FROM "${table.replace(/"/g, '""')}" LIMIT 100;`;
                            setSqlQuery(q);
                            setSqlError('');
                          }}
                        >
                          {table}
                        </button>
                        <button
                          type="button"
                          title="Inspect table schema"
                          className="border-l border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-indigo-700 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-300"
                          onClick={() => {
                            const q = `PRAGMA table_info("${table.replace(/"/g, '""')}");`;
                            setSqlQuery(q);
                            executeSql(q);
                          }}
                        >
                          Schema
                        </button>
                      </div>
                    ))}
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
                          className="max-w-xs truncate rounded border border-slate-200 px-2 py-0.5 font-mono text-[11px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          {hist}
                        </button>
                      ))}
                    </div>
                  )}

                  {sqlError && <p role="alert" className="rounded bg-rose-50 p-3 text-sm text-rose-700">{sqlError}</p>}
                  {sqlResults.map((result, index) => (
                    <div key={index} className="space-y-2 overflow-x-auto">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-slate-500">
                          {result.truncated ? '1,000+ rows · displaying first 1,000' : `${result.totalRows.toLocaleString()} rows returned`}
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            className={buttonClass}
                            onClick={() => {
                              const ds = normalizeDataset([result.columns, ...result.rows.map((r) => r.map((v) => (v === null ? '' : String(v))))]);
                              download(exportDatasetCsv(ds), `sqlite-result-${index + 1}.csv`, 'text/csv;charset=utf-8');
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
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr>{result.columns.map((column, i) => <th key={i} className="border p-2">{column}</th>)}</tr>
                        </thead>
                        <tbody>
                          {result.rows.map((row, i) => (
                            <tr key={i}>{row.map((value, j) => <td key={j} className="max-w-64 break-all border p-2">{value === null ? 'NULL' : String(value)}</td>)}</tr>
                          ))}
                        </tbody>
                      </table>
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
