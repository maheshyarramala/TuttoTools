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

export function exportDatasetCsv(dataset: AdvancedDataset) {
  const safe = [dataset.headers, ...dataset.rows].map((row) => row.map(protectSpreadsheetCell));
  return Papa.unparse(safe, { quotes: true, newline: '\r\n' });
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

export type NormalizationMode = 'trim' | 'uppercase' | 'lowercase' | 'number' | 'iso-date';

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
      if (mode === 'number') {
        const cleaned = cell.replace(/[,$%\s]/g, '');
        const num = Number(cleaned);
        return Number.isFinite(num) ? String(num) : cell;
      }
      if (mode === 'iso-date') {
        const parsed = Date.parse(cell);
        return Number.isNaN(parsed) ? cell : new Date(parsed).toISOString().slice(0, 10);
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
