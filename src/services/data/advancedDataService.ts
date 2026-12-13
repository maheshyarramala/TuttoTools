import Papa from 'papaparse';

export const ADVANCED_CSV_MAX_BYTES = 50 * 1024 * 1024;
export const ADVANCED_CSV_MAX_ROWS = 100_000;
export const ADVANCED_CSV_MAX_CELLS = 1_000_000;
export const ADVANCED_CSV_MAX_COLUMNS = 500;

/** Returns the maximum data rows that fit the CSV cell budget at the detected width. */
export function getAdvancedCsvRowLimit(columnCount: number): number {
  if (!Number.isInteger(columnCount) || columnCount < 1 || columnCount > ADVANCED_CSV_MAX_COLUMNS) {
    throw new Error(`CSV files must contain between 1 and ${ADVANCED_CSV_MAX_COLUMNS} columns.`);
  }
  return Math.min(ADVANCED_CSV_MAX_ROWS, Math.floor(ADVANCED_CSV_MAX_CELLS / columnCount));
}
export const ADVANCED_CSV_PREVIEW_ROWS = 2_000;
export const ADVANCED_EXCEL_MAX_SHEETS = 20;
export const ADVANCED_EXCEL_MAX_CELLS = 1_000_000;
export const ADVANCED_EXCEL_MAX_COLUMNS = 500;

export interface BoundedExcelRange {
  range: { s: { r: number; c: number }; e: { r: number; c: number } };
  truncatedRows: number;
  truncatedColumns: number;
  retainedCells: number;
}

/** Bounds the rectangular area retained from each Excel sheet to a shared workbook cell budget. */
export function limitAdvancedExcelRange(
  source: { s: { r: number; c: number }; e: { r: number; c: number } },
  remainingCells: number,
): BoundedExcelRange {
  const totalRows = Math.max(0, source.e.r - source.s.r + 1);
  const totalColumns = Math.max(0, source.e.c - source.s.c + 1);
  const budget = Math.max(0, Math.floor(remainingCells));
  const columns = budget > 0 ? Math.min(totalColumns, ADVANCED_EXCEL_MAX_COLUMNS, budget) : 0;
  const rows = columns > 0 ? Math.min(totalRows, Math.floor(budget / columns)) : 0;
  return {
    range: {
      s: { r: source.s.r, c: source.s.c },
      e: { r: source.s.r + rows - 1, c: source.s.c + columns - 1 },
    },
    truncatedRows: Math.max(0, totalRows - rows),
    truncatedColumns: Math.max(0, totalColumns - columns),
    retainedCells: rows * columns,
  };
}

export interface AdvancedDataset {
  headers: string[];
  rows: string[][];
  totalRows: number;
  truncated: boolean;
}

export function normalizeDataset(input: unknown[][], rowLimit = ADVANCED_CSV_MAX_ROWS): AdvancedDataset {
  if (!Array.isArray(input) || input.length === 0) throw new Error('The file contains no tabular rows.');
  const width = Math.max(...input.slice(0, 20).map((row) => Array.isArray(row) ? row.length : 0));
  if (!width || width > 500) throw new Error('The dataset must contain between 1 and 500 columns.');
  const headers = (input[0] ?? []).map((value, i) => String(value ?? '').trim() || `column_${i + 1}`);
  const unique = new Map<string, number>();
  const safeHeaders = headers.map((header) => {
    const base = ['__proto__', 'prototype', 'constructor'].includes(header) ? `col_${header}` : header;
    const count = (unique.get(base) ?? 0) + 1; unique.set(base, count);
    return count === 1 ? base : `${base}_${count}`;
  });
  const data = input.slice(1);
  return {
    headers: safeHeaders,
    rows: data.slice(0, rowLimit).map((row) => safeHeaders.map((_, i) => String(row?.[i] ?? ''))),
    totalRows: data.length,
    truncated: data.length > rowLimit,
  };
}

export function profileDataset(dataset: AdvancedDataset) {
  return dataset.headers.map((name, column) => {
    const values = dataset.rows.map((row) => row[column] ?? '');
    const nonEmpty = values.filter((value) => value.trim() !== '');
    const numeric = nonEmpty.map(Number).filter(Number.isFinite);
    const counts = new Map<string, number>();
    for (const value of nonEmpty) counts.set(value, (counts.get(value) ?? 0) + 1);
    const sorted = [...numeric].sort((a, b) => a - b);
    const median = sorted.length ? (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2 : null;
    return {
      name, nonEmpty: nonEmpty.length, empty: values.length - nonEmpty.length,
      unique: counts.size, duplicates: nonEmpty.length - counts.size,
      numericCount: numeric.length, min: sorted[0] ?? null, max: sorted.at(-1) ?? null,
      average: numeric.length ? numeric.reduce((sum, value) => sum + value, 0) / numeric.length : null,
      median,
    };
  });
}

export function findDuplicateRows(dataset: AdvancedDataset) {
  const seen = new Map<string, number>();
  const duplicateIndexes: number[] = [];
  dataset.rows.forEach((row, index) => {
    const key = JSON.stringify(row);
    if (seen.has(key)) duplicateIndexes.push(index);
    else seen.set(key, index);
  });
  return { duplicateIndexes, duplicateCount: duplicateIndexes.length };
}

export function cleanDataset(dataset: AdvancedDataset, trim = true, removeEmptyRows = true): AdvancedDataset {
  const rows = dataset.rows.map((row) => row.map((cell) => trim ? cell.trim() : cell));
  const filtered = removeEmptyRows ? rows.filter((row) => row.some((cell) => cell !== '')) : rows;
  return { ...dataset, rows: filtered, totalRows: filtered.length, truncated: false };
}

export function pivotDataset(dataset: AdvancedDataset, groupColumn: number, valueColumn: number) {
  const groups = new Map<string, { count: number; sum: number }>();
  for (const row of dataset.rows) {
    const key = row[groupColumn] || '(blank)';
    const value = Number(row[valueColumn]);
    const current = groups.get(key) ?? { count: 0, sum: 0 };
    current.count += 1;
    if (Number.isFinite(value)) current.sum += value;
    groups.set(key, current);
  }
  return [...groups.entries()].map(([label, stats]) => ({ label, count: stats.count, sum: stats.sum }));
}

export function filterDataset(dataset: AdvancedDataset, query: string, column = -1, sortColumn = -1, direction: 'asc' | 'desc' = 'asc') {
  const needle = query.trim().toLocaleLowerCase();
  const rows = dataset.rows.filter((row) => !needle || (column < 0 ? row : [row[column] ?? '']).some((cell) => cell.toLocaleLowerCase().includes(needle)));
  if (sortColumn >= 0) rows.sort((a, b) => a[sortColumn].localeCompare(b[sortColumn], undefined, { numeric: true }) * (direction === 'asc' ? 1 : -1));
  return rows;
}

export function protectSpreadsheetCell(value: string) {
  let start = 0;
  while (start < value.length && value.charCodeAt(start) <= 0x20) start += 1;
  const first = value[start];
  const remainder = value.slice(start);
  const formulaLike = first === '=' || first === '+' || first === '@' ||
    (first === '-' && !/^-\d+(?:\.\d+)?$/.test(remainder));
  return formulaLike ? `'${value}` : value;
}

export type CsvEncoding = 'utf-8' | 'windows-1252' | 'iso-8859-1' | 'utf-16le';

export function decodeBytesWithEncoding(buffer: ArrayBuffer, encoding: CsvEncoding = 'utf-8'): string {
  try {
    return new TextDecoder(encoding, { fatal: false }).decode(buffer);
  } catch {
    return new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  }
}

export interface CsvExportOptions {
  delimiter?: ',' | ';' | '\t' | '|';
  includeUtf8Bom?: boolean;
  rowsOverride?: string[][];
}

export function exportDatasetCsv(dataset: AdvancedDataset, options: CsvExportOptions = {}) {
  const rows = options.rowsOverride ?? dataset.rows;
  const safe = [dataset.headers, ...rows].map((row) => row.map(protectSpreadsheetCell));
  const csv = Papa.unparse(safe, {
    quotes: true,
    newline: '\r\n',
    delimiter: options.delimiter ?? ',',
  });
  return options.includeUtf8Bom ? `\uFEFF${csv}` : csv;
}

export function exportDatasetSql(dataset: AdvancedDataset, tableName = 'imported_data') {
  const safeName = tableName.replace(/[^A-Za-z0-9_]/g, '_').replace(/^[^A-Za-z_]+/, '') || 'imported_data';
  const columns = dataset.headers.map((name) => `"${name.replace(/"/g, '""')}" TEXT`).join(', ');
  const inserts = dataset.rows.map((row) => `INSERT INTO "${safeName}" VALUES (${row.map((cell) => cell === '' ? 'NULL' : `'${cell.replace(/'/g, "''")}'`).join(', ')});`);
  return `CREATE TABLE "${safeName}" (${columns});\\n${inserts.join('\\n')}\\n`;
}

export function parseJsonSafely(source: string): { ok: true; formatted: string; value: unknown } | { ok: false; error: string } {
  try { const value: unknown = JSON.parse(source); return { ok: true, value, formatted: JSON.stringify(value, null, 2) }; }
  catch (error) { return { ok: false, error: error instanceof Error ? error.message : 'Invalid JSON.' }; }
}

export function validateXmlSafely(source: string) {
  if (typeof DOMParser === 'undefined') return { ok: false, error: 'XML parsing is not available in this environment.' };
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  const issue = doc.querySelector('parsererror');
  return issue ? { ok: false, error: issue.textContent || 'Invalid XML.' } : { ok: true, root: doc.documentElement.tagName };
}

export interface SortRule {
  column: number;
  direction: 'asc' | 'desc';
}

export type FilterOperator =
  | 'contains'
  | 'equals'
  | 'notEquals'
  | 'startsWith'
  | 'gt'
  | 'lt'
  | 'isEmpty'
  | 'notEmpty';

export interface FilterCondition {
  column: number;
  operator: FilterOperator;
  value: string;
}

export function applyMultiFiltersAndSort(
  dataset: AdvancedDataset,
  conditions: FilterCondition[],
  sortRules: SortRule[],
): string[][] {
  const filtered = dataset.rows.filter((row) =>
    conditions.every((cond) => {
      if (cond.column < 0 || cond.column >= dataset.headers.length) return true;
      const cell = row[cond.column] ?? '';
      const cellLower = cell.toLocaleLowerCase();
      const targetLower = cond.value.toLocaleLowerCase();
      switch (cond.operator) {
        case 'contains':
          return cellLower.includes(targetLower);
        case 'equals':
          return cellLower === targetLower;
        case 'notEquals':
          return cellLower !== targetLower;
        case 'startsWith':
          return cellLower.startsWith(targetLower);
        case 'gt': {
          const a = Number(cell);
          const b = Number(cond.value);
          return Number.isFinite(a) && Number.isFinite(b) && a > b;
        }
        case 'lt': {
          const a = Number(cell);
          const b = Number(cond.value);
          return Number.isFinite(a) && Number.isFinite(b) && a < b;
        }
        case 'isEmpty':
          return cell.trim() === '';
        case 'notEmpty':
          return cell.trim() !== '';
      }
    }),
  );

  if (sortRules.length === 0) return filtered;
  return [...filtered].sort((a, b) => {
    for (const rule of sortRules) {
      if (rule.column < 0 || rule.column >= dataset.headers.length) continue;
      const cmp = (a[rule.column] ?? '').localeCompare(b[rule.column] ?? '', undefined, { numeric: true });
      if (cmp !== 0) return rule.direction === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
}

export function findDuplicateRowsByColumns(dataset: AdvancedDataset, keyColumns: number[]) {
  const cols = keyColumns.length > 0 ? keyColumns : dataset.headers.map((_, i) => i);
  const seen = new Map<string, number>();
  const duplicateIndexes: number[] = [];
  dataset.rows.forEach((row, index) => {
    const key = JSON.stringify(cols.map((c) => row[c] ?? ''));
    if (seen.has(key)) duplicateIndexes.push(index);
    else seen.set(key, index);
  });
  return { duplicateIndexes, duplicateCount: duplicateIndexes.length };
}

export function findReplaceDataset(
  dataset: AdvancedDataset,
  search: string,
  replacement: string,
  columnIndex = -1,
  caseSensitive = false,
): { dataset: AdvancedDataset; replacements: number } {
  if (!search) return { dataset, replacements: 0 };
  let replacements = 0;
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
  const rows = dataset.rows.map((row) =>
    row.map((cell, idx) => {
      if (columnIndex >= 0 && idx !== columnIndex) return cell;
      const matches = cell.match(pattern);
      if (!matches) return cell;
      replacements += matches.length;
      return cell.replace(pattern, replacement);
    }),
  );
  return { dataset: { ...dataset, rows }, replacements };
}

export function splitDatasetColumn(
  dataset: AdvancedDataset,
  columnIndex: number,
  delimiter: string,
): AdvancedDataset {
  if (columnIndex < 0 || columnIndex >= dataset.headers.length || !delimiter) return dataset;
  const baseName = dataset.headers[columnIndex];
  const headers = [...dataset.headers, `${baseName}_part1`, `${baseName}_part2`];
  const rows = dataset.rows.map((row) => {
    const cell = row[columnIndex] ?? '';
    const idx = cell.indexOf(delimiter);
    const p1 = idx >= 0 ? cell.slice(0, idx).trim() : cell;
    const p2 = idx >= 0 ? cell.slice(idx + delimiter.length).trim() : '';
    return [...row, p1, p2];
  });
  return { ...dataset, headers, rows };
}

export function mergeDatasetColumns(
  dataset: AdvancedDataset,
  colA: number,
  colB: number,
  separator: string,
  newName: string,
): AdvancedDataset {
  if (colA < 0 || colB < 0 || colA >= dataset.headers.length || colB >= dataset.headers.length) return dataset;
  const name = newName.trim() || `${dataset.headers[colA]}_${dataset.headers[colB]}`;
  const headers = [...dataset.headers, name];
  const rows = dataset.rows.map((row) => [...row, `${row[colA] ?? ''}${separator}${row[colB] ?? ''}`]);
  return { ...dataset, headers, rows };
}

export type NormalizationMode =
  | 'trim'
  | 'uppercase'
  | 'lowercase'
  | 'title-case'
  | 'collapse-spaces'
  | 'number'
  | 'fixed-2'
  | 'thousands'
  | 'iso-date'
  | 'us-date'
  | 'eu-date';

export function normalizeColumnValues(
  dataset: AdvancedDataset,
  columnIndex: number,
  mode: NormalizationMode,
): AdvancedDataset {
  if (columnIndex < 0 || columnIndex >= dataset.headers.length) return dataset;
  const rows = dataset.rows.map((row) =>
    row.map((cell, idx) => {
      if (idx !== columnIndex) return cell;
      if (mode === 'trim') return cell.trim();
      if (mode === 'uppercase') return cell.trim().toUpperCase();
      if (mode === 'lowercase') return cell.trim().toLowerCase();
      if (mode === 'title-case') {
        return cell
          .trim()
          .toLowerCase()
          .replace(/\b([a-z])/g, (m) => m.toUpperCase());
      }
      if (mode === 'collapse-spaces') {
        return cell.trim().replace(/\s+/g, ' ');
      }
      if (mode === 'number') {
        const cleaned = cell.replace(/[,$%\s]/g, '');
        const num = Number(cleaned);
        return Number.isFinite(num) && cleaned !== '' ? String(num) : cell;
      }
      if (mode === 'fixed-2') {
        const cleaned = cell.replace(/[,$%\s]/g, '');
        const num = Number(cleaned);
        return Number.isFinite(num) && cleaned !== '' ? num.toFixed(2) : cell;
      }
      if (mode === 'thousands') {
        const cleaned = cell.replace(/[,$%\s]/g, '');
        const num = Number(cleaned);
        return Number.isFinite(num) && cleaned !== '' ? num.toLocaleString('en-US') : cell;
      }
      if (mode === 'iso-date' || mode === 'us-date' || mode === 'eu-date') {
        const parsed = Date.parse(cell);
        if (Number.isNaN(parsed)) return cell;
        const d = new Date(parsed);
        const yyyy = d.getUTCFullYear();
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(d.getUTCDate()).padStart(2, '0');
        if (mode === 'iso-date') return `${yyyy}-${mm}-${dd}`;
        if (mode === 'us-date') return `${mm}/${dd}/${yyyy}`;
        return `${dd}/${mm}/${yyyy}`;
      }
      return cell;
    }),
  );
  return { ...dataset, rows };
}

/**
 * Pure recursive-descent arithmetic expression evaluator for computed columns.
 * Supports numbers, +, -, *, /, parentheses, and {ColumnName} references.
 * NEVER uses eval() or Function().
 */
export function evaluateSafeArithmeticFormula(
  formula: string,
  rowValues: Record<string, string>,
): number {
  const substituted = formula.replace(/\{([^}]+)\}/g, (_match, rawKey: string) => {
    const key = rawKey.trim();
    const raw = (rowValues[key] ?? '0').replace(/[,\s]/g, '');
    const num = Number(raw);
    return Number.isFinite(num) ? String(num) : '0';
  });

  if (!/^[\d.+\-*/()\s]+$/.test(substituted)) {
    throw new Error('Formula may only contain numbers, + - * / ( ), and {ColumnName} references.');
  }

  let pos = 0;
  const skipSpaces = () => {
    while (pos < substituted.length && /\s/.test(substituted[pos])) pos += 1;
  };

  const parseExpression = (): number => {
    let value = parseTerm();
    while (true) {
      skipSpaces();
      if (substituted[pos] === '+') {
        pos += 1;
        value += parseTerm();
      } else if (substituted[pos] === '-') {
        pos += 1;
        value -= parseTerm();
      } else {
        break;
      }
    }
    return value;
  };

  const parseTerm = (): number => {
    let value = parseFactor();
    while (true) {
      skipSpaces();
      if (substituted[pos] === '*') {
        pos += 1;
        value *= parseFactor();
      } else if (substituted[pos] === '/') {
        pos += 1;
        const divisor = parseFactor();
        value = divisor === 0 ? 0 : value / divisor;
      } else {
        break;
      }
    }
    return value;
  };

  const parseFactor = (): number => {
    skipSpaces();
    if (substituted[pos] === '+') {
      pos += 1;
      return parseFactor();
    }
    if (substituted[pos] === '-') {
      pos += 1;
      return -parseFactor();
    }
    if (substituted[pos] === '(') {
      pos += 1;
      const inner = parseExpression();
      skipSpaces();
      if (substituted[pos] !== ')') throw new Error('Mismatched parentheses in formula.');
      pos += 1;
      return inner;
    }
    const start = pos;
    while (pos < substituted.length && /[\d.]/.test(substituted[pos])) pos += 1;
    const token = substituted.slice(start, pos);
    const num = Number(token);
    if (!token || !Number.isFinite(num)) throw new Error(`Invalid number near position ${start}.`);
    return num;
  };

  const result = parseExpression();
  skipSpaces();
  if (pos < substituted.length) {
    throw new Error(`Unexpected token "${substituted[pos]}" at position ${pos}.`);
  }
  return result;
}

export function addComputedColumn(
  dataset: AdvancedDataset,
  columnName: string,
  formula: string,
): AdvancedDataset {
  const safeName = columnName.trim() || 'computed';
  if (!formula.trim()) throw new Error('Enter an arithmetic formula, e.g. {price} * {qty}.');
  // Validate on first row (or dummy zeros) first so syntax errors throw immediately
  const sampleMap: Record<string, string> = {};
  dataset.headers.forEach((h, i) => {
    sampleMap[h] = dataset.rows[0]?.[i] ?? '0';
  });
  evaluateSafeArithmeticFormula(formula, sampleMap);

  const headers = [...dataset.headers, safeName];
  const rows = dataset.rows.map((row) => {
    const map: Record<string, string> = {};
    dataset.headers.forEach((h, i) => {
      map[h] = row[i] ?? '0';
    });
    const val = evaluateSafeArithmeticFormula(formula, map);
    const formatted = Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
    return [...row, formatted];
  });

  return { ...dataset, headers, rows };
}

export type ColumnDataType =
  | 'empty'
  | 'integer'
  | 'number'
  | 'boolean'
  | 'date'
  | 'email'
  | 'url'
  | 'text'
  | 'mixed';

export interface ExtendedColumnProfile {
  name: string;
  nonEmpty: number;
  empty: number;
  missingPercent: number;
  unique: number;
  duplicates: number;
  numericCount: number;
  min: number | null;
  max: number | null;
  average: number | null;
  median: number | null;
  stdDev: number | null;
  detectedType: ColumnDataType;
  typeConfidence: number;
  topValues: Array<{ value: string; count: number }>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const URL_RE = /^https?:\/\/\S+$/i;
const BOOL_RE = /^(true|false|yes|no|0|1)$/i;
const DATE_LIKE_RE = /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})([ T]\d{1,2}:\d{2}(:\d{2})?)?/;

export function detectColumnDataType(values: string[]): { type: ColumnDataType; confidence: number } {
  const nonEmpty = values.map((v) => v.trim()).filter((v) => v !== '');
  if (nonEmpty.length === 0) return { type: 'empty', confidence: 100 };

  let intCount = 0;
  let numCount = 0;
  let boolCount = 0;
  let dateCount = 0;
  let emailCount = 0;
  let urlCount = 0;

  for (const val of nonEmpty) {
    const cleanedNum = val.replace(/[,$%\s]/g, '');
    if (cleanedNum !== '' && Number.isFinite(Number(cleanedNum))) {
      numCount += 1;
      if (/^[+-]?\d+$/.test(cleanedNum)) intCount += 1;
    }
    if (BOOL_RE.test(val)) boolCount += 1;
    if (DATE_LIKE_RE.test(val) && !Number.isNaN(Date.parse(val))) dateCount += 1;
    if (EMAIL_RE.test(val)) emailCount += 1;
    if (URL_RE.test(val)) urlCount += 1;
  }

  const total = nonEmpty.length;
  const pct = (n: number) => Math.round((n / total) * 100);

  if (emailCount / total >= 0.85) return { type: 'email', confidence: pct(emailCount) };
  if (urlCount / total >= 0.85) return { type: 'url', confidence: pct(urlCount) };
  if (boolCount / total >= 0.9 && !(intCount === total && nonEmpty.some((v) => v !== '0' && v !== '1'))) {
    return { type: 'boolean', confidence: pct(boolCount) };
  }
  if (intCount / total >= 0.9) return { type: 'integer', confidence: pct(intCount) };
  if (numCount / total >= 0.85) return { type: 'number', confidence: pct(numCount) };
  if (dateCount / total >= 0.85) return { type: 'date', confidence: pct(dateCount) };
  if (numCount > 0 && numCount / total >= 0.35) return { type: 'mixed', confidence: pct(numCount) };
  return { type: 'text', confidence: 100 };
}

export function profileDatasetExtended(dataset: AdvancedDataset): ExtendedColumnProfile[] {
  return dataset.headers.map((name, column) => {
    const values = dataset.rows.map((row) => row[column] ?? '');
    const nonEmpty = values.filter((value) => value.trim() !== '');
    const numeric = nonEmpty
      .map((v) => Number(v.replace(/[,$%\s]/g, '')))
      .filter(Number.isFinite);
    const counts = new Map<string, number>();
    for (const value of nonEmpty) counts.set(value, (counts.get(value) ?? 0) + 1);
    const sorted = [...numeric].sort((a, b) => a - b);
    const median = sorted.length
      ? (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.ceil((sorted.length - 1) / 2)]) / 2
      : null;
    const average = numeric.length ? numeric.reduce((sum, value) => sum + value, 0) / numeric.length : null;
    const stdDev =
      average !== null && numeric.length > 1
        ? Math.sqrt(numeric.reduce((acc, v) => acc + (v - average) ** 2, 0) / numeric.length)
        : null;
    const { type: detectedType, confidence: typeConfidence } = detectColumnDataType(values);
    const topValues = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([value, count]) => ({ value, count }));
    const empty = values.length - nonEmpty.length;
    const missingPercent = values.length > 0 ? Math.round((empty / values.length) * 1000) / 10 : 0;

    return {
      name,
      nonEmpty: nonEmpty.length,
      empty,
      missingPercent,
      unique: counts.size,
      duplicates: nonEmpty.length - counts.size,
      numericCount: numeric.length,
      min: sorted[0] ?? null,
      max: sorted.at(-1) ?? null,
      average,
      median,
      stdDev,
      detectedType,
      typeConfidence,
      topValues,
    };
  });
}

/**
 * Selects, reorders, and optionally renames columns in a dataset while preventing duplicate/prototype-polluting headers.
 */
export function selectAndReorderColumns(
  dataset: AdvancedDataset,
  columnIndices: number[],
  renameMap?: Record<number, string>,
): AdvancedDataset {
  const validIndices = columnIndices.filter((idx) => idx >= 0 && idx < dataset.headers.length);
  if (validIndices.length === 0) {
    throw new Error('Select at least one column to keep.');
  }

  const seen = new Map<string, number>();
  const headers = validIndices.map((idx, pos) => {
    const raw = (renameMap?.[idx] ?? dataset.headers[idx] ?? '').trim() || `column_${pos + 1}`;
    const safeBase = ['__proto__', 'prototype', 'constructor'].includes(raw) ? `col_${raw}` : raw;
    const count = (seen.get(safeBase) ?? 0) + 1;
    seen.set(safeBase, count);
    return count === 1 ? safeBase : `${safeBase}_${count}`;
  });

  const rows = dataset.rows.map((row) => validIndices.map((idx) => row[idx] ?? ''));
  return { ...dataset, headers, rows };
}

export type EmptyCellCleanupMode =
  | 'fill-value'
  | 'fill-mean'
  | 'fill-median'
  | 'drop-rows-any'
  | 'drop-rows-all'
  | 'drop-empty-cols';

export interface EmptyCellCleanupResult {
  dataset: AdvancedDataset;
  cellsFilled: number;
  rowsDropped: number;
  colsDropped: number;
}

export function cleanupEmptyCells(
  dataset: AdvancedDataset,
  options: {
    mode: EmptyCellCleanupMode;
    columnIndex?: number;
    fillValue?: string;
  },
): EmptyCellCleanupResult {
  const colIdx = options.columnIndex ?? -1;

  if (options.mode === 'drop-rows-any') {
    const kept = dataset.rows.filter((row) =>
      colIdx >= 0 ? (row[colIdx] ?? '').trim() !== '' : row.every((cell) => cell.trim() !== ''),
    );
    return {
      dataset: { ...dataset, rows: kept, totalRows: kept.length, truncated: false },
      cellsFilled: 0,
      rowsDropped: dataset.rows.length - kept.length,
      colsDropped: 0,
    };
  }

  if (options.mode === 'drop-rows-all') {
    const kept = dataset.rows.filter((row) => row.some((cell) => cell.trim() !== ''));
    return {
      dataset: { ...dataset, rows: kept, totalRows: kept.length, truncated: false },
      cellsFilled: 0,
      rowsDropped: dataset.rows.length - kept.length,
      colsDropped: 0,
    };
  }

  if (options.mode === 'drop-empty-cols') {
    const keptIndices = dataset.headers
      .map((_, idx) => idx)
      .filter((idx) => dataset.rows.some((row) => (row[idx] ?? '').trim() !== ''));
    if (keptIndices.length === 0) {
      throw new Error('Cannot drop all columns because every column is empty.');
    }
    const colsDropped = dataset.headers.length - keptIndices.length;
    return {
      dataset: {
        ...dataset,
        headers: keptIndices.map((idx) => dataset.headers[idx]),
        rows: dataset.rows.map((row) => keptIndices.map((idx) => row[idx] ?? '')),
      },
      cellsFilled: 0,
      rowsDropped: 0,
      colsDropped,
    };
  }

  // Fill modes
  const targetCols =
    colIdx >= 0 && colIdx < dataset.headers.length
      ? [colIdx]
      : dataset.headers.map((_, i) => i);

  const fillPerCol = new Map<number, string>();
  for (const c of targetCols) {
    if (options.mode === 'fill-value') {
      fillPerCol.set(c, options.fillValue ?? 'N/A');
    } else {
      const nums = dataset.rows
        .map((r) => (r[c] ?? '').replace(/[,$%\s]/g, ''))
        .filter((s) => s !== '')
        .map(Number)
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
      if (nums.length === 0) continue;
      const stat =
        options.mode === 'fill-mean'
          ? nums.reduce((s, n) => s + n, 0) / nums.length
          : (nums[Math.floor((nums.length - 1) / 2)] + nums[Math.ceil((nums.length - 1) / 2)]) / 2;
      fillPerCol.set(c, String(Number(stat.toFixed(4))));
    }
  }

  let cellsFilled = 0;
  const rows = dataset.rows.map((row) =>
    row.map((cell, idx) => {
      if (cell.trim() !== '') return cell;
      const replacement = fillPerCol.get(idx);
      if (replacement === undefined) return cell;
      cellsFilled += 1;
      return replacement;
    }),
  );

  return {
    dataset: { ...dataset, rows },
    cellsFilled,
    rowsDropped: 0,
    colsDropped: 0,
  };
}

export interface DatasetComparisonSample {
  row: number;
  column: string;
  before: string;
  after: string;
}

export interface DatasetComparisonSummary {
  beforeRows: number;
  afterRows: number;
  beforeCols: number;
  afterCols: number;
  emptyCellsBefore: number;
  emptyCellsAfter: number;
  changedCells: number;
  sampleChanges: DatasetComparisonSample[];
}

export function compareDatasetsBeforeAfter(
  before: AdvancedDataset,
  after: AdvancedDataset,
  maxSamples = 25,
): DatasetComparisonSummary {
  const countEmpty = (ds: AdvancedDataset) =>
    ds.rows.reduce((sum, row) => sum + row.filter((c) => c.trim() === '').length, 0);

  const minRows = Math.min(before.rows.length, after.rows.length);
  const minCols = Math.min(before.headers.length, after.headers.length);
  let changedCells = 0;
  const sampleChanges: DatasetComparisonSample[] = [];

  for (let r = 0; r < minRows; r += 1) {
    for (let c = 0; c < minCols; c += 1) {
      const bv = before.rows[r]?.[c] ?? '';
      const av = after.rows[r]?.[c] ?? '';
      if (bv !== av) {
        changedCells += 1;
        if (sampleChanges.length < maxSamples) {
          sampleChanges.push({
            row: r + 1,
            column: after.headers[c] ?? before.headers[c] ?? `Col ${c + 1}`,
            before: bv,
            after: av,
          });
        }
      }
    }
  }

  return {
    beforeRows: before.rows.length,
    afterRows: after.rows.length,
    beforeCols: before.headers.length,
    afterCols: after.headers.length,
    emptyCellsBefore: countEmpty(before),
    emptyCellsAfter: countEmpty(after),
    changedCells,
    sampleChanges,
  };
}

export type ChartAggregation = 'sum' | 'avg' | 'count' | 'min' | 'max';

export function aggregateDatasetForChart(
  dataset: AdvancedDataset,
  groupColumn: number,
  valueColumn: number,
  aggregation: ChartAggregation = 'sum',
): Array<{ label: string; value: number; count: number }> {
  const groups = new Map<string, { count: number; numericCount: number; sum: number; min: number; max: number }>();
  for (const row of dataset.rows) {
    const key = (row[groupColumn] ?? '').trim() || '(blank)';
    const cleaned = (row[valueColumn] ?? '').replace(/[,$%\s]/g, '');
    const numeric = cleaned !== '' ? Number(cleaned) : Number.NaN;
    const current = groups.get(key) ?? {
      count: 0,
      numericCount: 0,
      sum: 0,
      min: Number.POSITIVE_INFINITY,
      max: Number.NEGATIVE_INFINITY,
    };
    current.count += 1;
    if (Number.isFinite(numeric)) {
      current.numericCount += 1;
      current.sum += numeric;
      if (numeric < current.min) current.min = numeric;
      if (numeric > current.max) current.max = numeric;
    }
    groups.set(key, current);
  }

  return [...groups.entries()].map(([label, stats]) => {
    let value = stats.sum;
    if (aggregation === 'count') value = stats.count;
    else if (aggregation === 'avg') value = stats.numericCount > 0 ? Number((stats.sum / stats.numericCount).toFixed(4)) : 0;
    else if (aggregation === 'min') value = stats.numericCount > 0 ? stats.min : 0;
    else if (aggregation === 'max') value = stats.numericCount > 0 ? stats.max : 0;
    return { label, value, count: stats.count };
  });
}
