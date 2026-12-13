import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FolderOpen,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import Papa from 'papaparse';
import {
  compareDatasetsBeforeAfter,
  decodeBytesWithEncoding,
  exportDatasetCsv,
  normalizeDataset,
  profileDatasetExtended,
  type AdvancedDataset,
  type CsvEncoding,
} from '../../services/data/advancedDataService';
import {
  buildValidationReportCsv,
  buildValidationReportJson,
  validateDataset,
  type ColumnValidationRule,
  type ValidationRuleType,
} from '../../services/data/dataValidatorService';
import {
  exportMatrixToXlsxBlob,
  parseExcelWorkbook,
  getExcelSheetStringMatrix,
} from '../../services/data/excelService';
import {
  createBlobOutput,
  createZipFromOutputs,
  downloadBlob,
  sanitizeFilename,
} from '../../services/fileService';
import type { ToolOutputItem } from '../../types/engine';

export interface CollapsibleDataPanelProps {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  badge?: string;
  children: ReactNode;
}

export function CollapsibleDataPanel({
  title,
  subtitle,
  defaultOpen = true,
  badge,
  children,
}: CollapsibleDataPanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{title}</span>
            {badge && (
              <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        {open ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        )}
      </button>
      {open && <div className="border-t border-slate-200 px-3.5 py-3 dark:border-slate-800">{children}</div>}
    </div>
  );
}

interface HighlightToken {
  text: string;
  className: string;
}

const MAX_HIGHLIGHT_CHARS = 24_000;

function tokenizeJson(code: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const regex =
    /("(?:\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(code);
  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: code.slice(lastIndex, match.index), className: 'text-slate-600 dark:text-slate-300' });
    }
    const raw = match[0];
    let cls = 'text-amber-700 dark:text-amber-300';
    if (raw.startsWith('"')) {
      cls = match[2]
        ? 'text-indigo-700 dark:text-indigo-300 font-semibold'
        : 'text-emerald-700 dark:text-emerald-300';
    } else if (/^(true|false)$/.test(raw)) {
      cls = 'text-purple-700 dark:text-purple-300 font-semibold';
    } else if (raw === 'null') {
      cls = 'text-rose-600 dark:text-rose-400 italic';
    }
    tokens.push({ text: raw, className: cls });
    lastIndex = match.index + raw.length;
    match = regex.exec(code);
  }
  if (lastIndex < code.length) {
    tokens.push({ text: code.slice(lastIndex), className: 'text-slate-600 dark:text-slate-300' });
  }
  return tokens;
}

function tokenizeXml(code: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  const regex = /(<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/?[A-Za-z0-9_.:-]+|\/?>|[A-Za-z0-9_.:-]+\s*=\s*"[^"]*")/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(code);
  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: code.slice(lastIndex, match.index), className: 'text-slate-800 dark:text-slate-200' });
    }
    const raw = match[0];
    let cls = 'text-indigo-700 dark:text-indigo-300 font-semibold';
    if (raw.startsWith('<!--')) cls = 'text-slate-400 italic';
    else if (raw.startsWith('<?')) cls = 'text-purple-700 dark:text-purple-300';
    else if (raw.includes('=')) cls = 'text-emerald-700 dark:text-emerald-300';
    tokens.push({ text: raw, className: cls });
    lastIndex = match.index + raw.length;
    match = regex.exec(code);
  }
  if (lastIndex < code.length) {
    tokens.push({ text: code.slice(lastIndex), className: 'text-slate-800 dark:text-slate-200' });
  }
  return tokens;
}

/**
 * Pure React syntax-highlighted preview for JSON and XML (never uses dangerouslySetInnerHTML).
 */
export function SyntaxHighlightedCode({
  code,
  language,
  maxHeightClass = 'max-h-60',
}: {
  code: string;
  language: 'json' | 'xml';
  maxHeightClass?: string;
}) {
  const truncated = code.length > MAX_HIGHLIGHT_CHARS;
  const previewText = truncated ? code.slice(0, MAX_HIGHLIGHT_CHARS) : code;
  const tokens = useMemo(
    () => (language === 'json' ? tokenizeJson(previewText) : tokenizeXml(previewText)),
    [language, previewText],
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
      {truncated && (
        <div className="border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          Syntax highlight preview capped at {MAX_HIGHLIGHT_CHARS.toLocaleString()} characters for responsive rendering. Full document remains intact in the editor and exports.
        </div>
      )}
      <pre className={`${maxHeightClass} overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words`}>
        {tokens.map((t, idx) => (
          <span key={idx} className={t.className}>
            {t.text}
          </span>
        ))}
      </pre>
    </div>
  );
}

export interface DataQualityValidationPanelProps {
  originalDataset: AdvancedDataset | null;
  currentDataset: AdvancedDataset | null;
  onRevertToOriginal: () => void;
}

type ColumnRuleUiConfig = {
  columnIndex: number;
  columnName: string;
  dataType: '' | 'numeric' | 'integer' | 'date' | 'email' | 'phone';
  required: boolean;
  unique: boolean;
};

function mapDetectedToRuleType(detected: string): ColumnRuleUiConfig['dataType'] {
  if (detected === 'integer') return 'integer';
  if (detected === 'number') return 'numeric';
  if (detected === 'date') return 'date';
  if (detected === 'email') return 'email';
  return '';
}

function buildColumnValidationRules(configs: ColumnRuleUiConfig[]): ColumnValidationRule[] {
  const out: ColumnValidationRule[] = [];
  configs.forEach((cfg) => {
    if (cfg.required) {
      out.push({ id: `req-${cfg.columnIndex}`, columnIndex: cfg.columnIndex, type: 'required' });
    }
    if (cfg.unique) {
      out.push({ id: `uniq-${cfg.columnIndex}`, columnIndex: cfg.columnIndex, type: 'unique' });
    }
    if (cfg.dataType) {
      out.push({
        id: `type-${cfg.columnIndex}`,
        columnIndex: cfg.columnIndex,
        type: cfg.dataType as ValidationRuleType,
      });
    }
  });
  return out;
}

export function DataQualityValidationPanel({
  originalDataset,
  currentDataset,
  onRevertToOriginal,
}: DataQualityValidationPanelProps) {
  const [ruleConfigs, setRuleConfigs] = useState<ColumnRuleUiConfig[]>([]);

  const activeConfigs = useMemo<ColumnRuleUiConfig[]>(() => {
    if (!currentDataset) return [];
    if (ruleConfigs.length === currentDataset.headers.length) return ruleConfigs;
    return currentDataset.headers.map((columnName, columnIndex) => ({
      columnIndex,
      columnName,
      dataType: '',
      required: false,
      unique: false,
    }));
  }, [currentDataset, ruleConfigs]);

  const compiledRules = useMemo(() => buildColumnValidationRules(activeConfigs), [activeConfigs]);

  const diffSummary = useMemo(() => {
    if (!originalDataset || !currentDataset) return null;
    return compareDatasetsBeforeAfter(originalDataset, currentDataset, 25);
  }, [originalDataset, currentDataset]);

  const validationReport = useMemo(() => {
    if (!currentDataset) return null;
    return validateDataset(currentDataset.headers, currentDataset.rows, compiledRules);
  }, [currentDataset, compiledRules]);

  const errorCountByColumn = useMemo(() => {
    const counts = new Map<number, number>();
    if (!validationReport) return counts;
    for (const err of validationReport.allErrors) {
      counts.set(err.columnIndex, (counts.get(err.columnIndex) ?? 0) + err.reasons.length);
    }
    return counts;
  }, [validationReport]);

  const applyAutoSuggestedRules = () => {
    if (!currentDataset) return;
    const profiles = profileDatasetExtended(currentDataset);
    const suggested: ColumnRuleUiConfig[] = profiles.map((p, idx) => ({
      columnIndex: idx,
      columnName: p.name,
      required: p.empty === 0 && currentDataset.rows.length > 0,
      dataType: mapDetectedToRuleType(p.detectedType),
      unique: p.duplicates === 0 && p.unique > 1 && idx === 0,
    }));
    setRuleConfigs(suggested);
  };

  const updateConfig = (idx: number, patch: Partial<ColumnRuleUiConfig>) => {
    const next = activeConfigs.map((cfg, i) => (i === idx ? { ...cfg, ...patch } : cfg));
    setRuleConfigs(next);
  };

  if (!currentDataset) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
        Load a CSV or Excel dataset in the CSV Studio or Excel Studio tab to inspect before-and-after changes and run data validation rules.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Before-and-after comparison */}
      {diffSummary && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Before &amp; After Transformation Comparison
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Compares your originally loaded dataset against the current cleaned state.
              </p>
            </div>
            <button
              type="button"
              onClick={onRevertToOriginal}
              disabled={
                diffSummary.changedCells === 0 &&
                diffSummary.beforeRows === diffSummary.afterRows &&
                diffSummary.beforeCols === diffSummary.afterCols
              }
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Revert to Original
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="text-slate-500">Rows</div>
              <div className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                {diffSummary.beforeRows.toLocaleString()} → {diffSummary.afterRows.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="text-slate-500">Columns</div>
              <div className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                {diffSummary.beforeCols} → {diffSummary.afterCols}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="text-slate-500">Empty Cells</div>
              <div className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                {diffSummary.emptyCellsBefore.toLocaleString()} → {diffSummary.emptyCellsAfter.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="text-slate-500">Modified Cells</div>
              <div className="mt-0.5 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                {diffSummary.changedCells.toLocaleString()}
              </div>
            </div>
          </div>

          {diffSummary.sampleChanges.length > 0 && (
            <div className="mt-3 max-h-44 overflow-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900">
                  <tr>
                    <th className="px-2.5 py-1.5">Row</th>
                    <th className="px-2.5 py-1.5">Column</th>
                    <th className="px-2.5 py-1.5">Before</th>
                    <th className="px-2.5 py-1.5">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {diffSummary.sampleChanges.map((change, idx) => (
                    <tr key={`${change.row}-${change.column}-${idx}`}>
                      <td className="px-2.5 py-1 font-mono">{change.row}</td>
                      <td className="px-2.5 py-1 font-medium">{change.column}</td>
                      <td className="px-2.5 py-1 font-mono text-rose-600 dark:text-rose-400">{change.before || '(empty)'}</td>
                      <td className="px-2.5 py-1 font-mono text-emerald-700 dark:text-emerald-400">{change.after || '(empty)'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Validation Rules & Report */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Dataset Validation Rules &amp; Quality Report
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={applyAutoSuggestedRules}
              className="min-h-11 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Auto-Detect Column Rules
            </button>
            {validationReport && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([buildValidationReportCsv(validationReport)], { type: 'text/csv;charset=utf-8' }),
                      'validation-report.csv',
                    )
                  }
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Report CSV
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([buildValidationReportJson(validationReport, compiledRules, currentDataset.headers)], {
                        type: 'application/json',
                      }),
                      'validation-report.json',
                    )
                  }
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  Report JSON
                </button>
              </>
            )}
          </div>
        </div>

        {validationReport && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold ${
                validationReport.totalErrors === 0
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
              }`}
            >
              {validationReport.totalErrors === 0 ? (
                <CheckCircle2 className="h-3.5 w-3.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" />
              )}
              {validationReport.validRowCount.toLocaleString()} / {validationReport.totalRowsChecked.toLocaleString()} valid rows
            </span>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {validationReport.totalErrors.toLocaleString()} cell issues
            </span>
          </div>
        )}

        <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-900">
              <tr>
                <th className="px-2.5 py-2">Column</th>
                <th className="px-2.5 py-2">Expected Type</th>
                <th className="px-2.5 py-2">Required</th>
                <th className="px-2.5 py-2">Unique</th>
                <th className="px-2.5 py-2">Issues</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeConfigs.slice(0, 30).map((cfg, idx) => {
                const colErrCount = errorCountByColumn.get(idx) ?? 0;
                return (
                  <tr key={`${cfg.columnName}-${idx}`}>
                    <td className="px-2.5 py-1.5 font-medium">{cfg.columnName}</td>
                    <td className="px-2.5 py-1.5">
                      <select
                        aria-label={`Expected type for ${cfg.columnName}`}
                        value={cfg.dataType}
                        onChange={(e) =>
                          updateConfig(idx, { dataType: e.target.value as ColumnRuleUiConfig['dataType'] })
                        }
                        className="min-h-9 rounded border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="">Any</option>
                        <option value="numeric">Numeric</option>
                        <option value="integer">Integer</option>
                        <option value="date">Date</option>
                        <option value="email">Email</option>
                        <option value="phone">Phone</option>
                      </select>
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="checkbox"
                        aria-label={`Required ${cfg.columnName}`}
                        checked={cfg.required}
                        onChange={(e) => updateConfig(idx, { required: e.target.checked })}
                        className="h-4 w-4 rounded"
                      />
                    </td>
                    <td className="px-2.5 py-1.5">
                      <input
                        type="checkbox"
                        aria-label={`Unique ${cfg.columnName}`}
                        checked={cfg.unique}
                        onChange={(e) => updateConfig(idx, { unique: e.target.checked })}
                        className="h-4 w-4 rounded"
                      />
                    </td>
                    <td className="px-2.5 py-1.5 font-mono">
                      <span className={colErrCount > 0 ? 'font-bold text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                        {colErrCount}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface BatchItemResult {
  fileName: string;
  status: 'ok' | 'error';
  detail: string;
  output?: ToolOutputItem;
}

export function BatchDataConvertPanel() {
  const [files, setFiles] = useState<File[]>([]);
  const [targetFormat, setTargetFormat] = useState<'csv' | 'json' | 'xlsx'>('csv');
  const [encoding, setEncoding] = useState<CsvEncoding>('utf-8');
  const [csvDelimiter, setCsvDelimiter] = useState<',' | ';' | '\t'>(',');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [results, setResults] = useState<BatchItemResult[]>([]);
  const cancelRef = useRef(false);

  const runBatch = async () => {
    if (files.length === 0 || running) return;
    cancelRef.current = false;
    setRunning(true);
    setResults([]);
    setProgress({ current: 0, total: files.length });

    const nextResults: BatchItemResult[] = [];

    for (let i = 0; i < files.length; i += 1) {
      if (cancelRef.current) {
        nextResults.push({
          fileName: files[i].name,
          status: 'error',
          detail: 'Cancelled by user.',
        });
        continue;
      }

      const file = files[i];
      setProgress({ current: i + 1, total: files.length });

      try {
        const lower = file.name.toLowerCase();
        let headers: string[] = [];
        let rows: string[][] = [];

        if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
          const wb = await parseExcelWorkbook(file);
          const first = wb.sheets[0];
          if (!first || first.rows.length === 0) throw new Error('First worksheet is empty.');
          const matrix = getExcelSheetStringMatrix(first, 'values');
          const ds = normalizeDataset(matrix);
          headers = ds.headers;
          rows = ds.rows;
        } else {
          const buffer = await file.arrayBuffer();
          const text = decodeBytesWithEncoding(buffer, encoding);
          const parsed = Papa.parse<string[]>(text, { skipEmptyLines: true });
          const ds = normalizeDataset(parsed.data);
          headers = ds.headers;
          rows = ds.rows;
        }

        const stem = sanitizeFilename(file.name.replace(/\.[^.]+$/, ''), `file_${i + 1}`);
        let output: ToolOutputItem;

        if (targetFormat === 'csv') {
          const csv = exportDatasetCsv(
            { headers, rows, totalRows: rows.length, truncated: false },
            { delimiter: csvDelimiter, includeUtf8Bom: true },
          );
          output = createBlobOutput(csv, {
            label: `${stem}.csv`,
            fileName: `${stem}.csv`,
            mimeType: 'text/csv;charset=utf-8',
          });
        } else if (targetFormat === 'json') {
          const objects = rows.map((row) =>
            Object.fromEntries(headers.map((h, colIdx) => [h, row[colIdx] ?? ''])),
          );
          output = createBlobOutput(JSON.stringify(objects, null, 2), {
            label: `${stem}.json`,
            fileName: `${stem}.json`,
            mimeType: 'application/json;charset=utf-8',
          });
        } else {
          const blob = await exportMatrixToXlsxBlob(headers, rows, stem.slice(0, 31));
          output = createBlobOutput(blob, {
            label: `${stem}.xlsx`,
            fileName: `${stem}.xlsx`,
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          });
        }

        nextResults.push({
          fileName: file.name,
          status: 'ok',
          detail: `${rows.length.toLocaleString()} rows × ${headers.length} cols → ${output.fileName}`,
          output,
        });
      } catch (err) {
        nextResults.push({
          fileName: file.name,
          status: 'error',
          detail: err instanceof Error ? err.message : 'Conversion failed.',
        });
      }

      setResults([...nextResults]);
      // Yield to browser between files for responsiveness & cancel handling
      await new Promise((resolve) => setTimeout(resolve, 0));
    }

    setRunning(false);
  };

  const successOutputs = results.map((r) => r.output).filter((o): o is ToolOutputItem => Boolean(o));

  const downloadAllZip = async () => {
    if (successOutputs.length === 0) return;
    const zipResult = await createZipFromOutputs(successOutputs, `tuttotools-batch-${targetFormat}.zip`);
    downloadBlob(zipResult.blob, zipResult.fileName);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Batch CSV / Excel Conversion
          </h3>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Processed locally in browser · ZIP export supported
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
          <FolderOpen className="h-3.5 w-3.5" />
          Select CSV / Excel Files
          <input
            type="file"
            multiple
            accept=".csv,.tsv,.txt,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              setFiles(list);
              setResults([]);
              e.target.value = '';
            }}
          />
        </label>

        <select
          aria-label="Batch target format"
          value={targetFormat}
          onChange={(e) => setTargetFormat(e.target.value as 'csv' | 'json' | 'xlsx')}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="csv">Convert all to CSV</option>
          <option value="json">Convert all to JSON</option>
          <option value="xlsx">Convert all to Excel (.xlsx)</option>
        </select>

        <select
          aria-label="Batch CSV input encoding"
          value={encoding}
          onChange={(e) => setEncoding(e.target.value as CsvEncoding)}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="utf-8">UTF-8</option>
          <option value="windows-1252">Windows-1252</option>
          <option value="iso-8859-1">ISO-8859-1</option>
          <option value="utf-16le">UTF-16 LE</option>
        </select>

        {targetFormat === 'csv' && (
          <select
            aria-label="Batch CSV output delimiter"
            value={csvDelimiter}
            onChange={(e) => setCsvDelimiter(e.target.value as ',' | ';' | '\t')}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <option value=",">Comma (,)</option>
            <option value=";">Semicolon (;)</option>
            <option value={'\t'}>Tab (TSV)</option>
          </select>
        )}

        <button
          type="button"
          onClick={() => void runBatch()}
          disabled={files.length === 0 || running}
          className="min-h-11 rounded-lg bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
        >
          {running ? `Converting ${progress.current}/${progress.total}…` : `Convert ${files.length} File${files.length === 1 ? '' : 's'}`}
        </button>

        {running && (
          <button
            type="button"
            onClick={() => {
              cancelRef.current = true;
            }}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300"
          >
            <XCircle className="h-3.5 w-3.5" />
            Cancel
          </button>
        )}

        {successOutputs.length > 0 && !running && (
          <button
            type="button"
            onClick={() => void downloadAllZip()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700"
          >
            <Archive className="h-3.5 w-3.5" />
            Download All ZIP ({successOutputs.length})
          </button>
        )}
      </div>

      {files.length > 0 && (
        <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
          Queued: {files.map((f) => f.name).join(', ')}
        </p>
      )}

      {results.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {results.map((item, idx) => (
            <div
              key={`${item.fileName}-${idx}`}
              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                item.status === 'ok'
                  ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                  : 'border-rose-200 bg-rose-50/60 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200'
              }`}
            >
              <div>
                <span className="font-semibold">{item.fileName}</span>
                <span className="ml-2 opacity-80">{item.detail}</span>
              </div>
              {item.output?.blob && (
                <button
                  type="button"
                  onClick={() => {
                    if (item.output?.blob) {
                      downloadBlob(item.output.blob, item.output.fileName ?? item.fileName);
                    }
                  }}
                  className="inline-flex min-h-9 items-center gap-1 rounded border border-emerald-400 bg-white px-2 text-xs font-semibold text-emerald-800 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300"
                >
                  <Download className="h-3 w-3" />
                  Download
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
