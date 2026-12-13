import {
  createBlobOutput,
  generateOutputFilename,
  readFileAsArrayBuffer,
  sanitizeFilename,
} from '../fileService';
import { validateSingleFile } from '../fileValidationService';
import {
  countFormulaTriggerCells,
  serializeCsv,
  type ResolvedCsvDelimiter,
} from './csvCoreService';
import type { FileValidationRule, ToolOutputItem } from '../../types/engine';

export interface ExcelCell {
  displayValue: string;
  rawValue: string;
  formula?: string;
  type: string;
}

export interface ExcelSheetData {
  name: string;
  headers: string[];
  rows: ExcelCell[][];
  rowCount: number;
  columnCount: number;
  hasFormulas: boolean;
  truncatedRows: number;
  truncatedCols: number;
}

export interface ParsedExcelWorkbook {
  fileName: string;
  fileSizeBytes: number;
  sheetNames: string[];
  sheets: ExcelSheetData[];
  warnings: string[];
}

export interface ExcelCsvExportOptions {
  delimiter?: ResolvedCsvDelimiter;
  valueMode?: 'values' | 'formulas';
  protectFormulaInjection?: boolean;
  includeUtf8Bom?: boolean;
}

export const EXCEL_MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB safety cap
const MAX_EXCEL_ROWS = 50000;
const MAX_EXCEL_COLS = 500;
export const EXCEL_MAX_PREVIEW_CELLS = 1_000_000;
export const EXCEL_MAX_PREVIEW_SHEETS = 20;

export interface ExcelPreviewBounds {
  rows: number;
  columns: number;
  retainedCells: number;
  truncatedRows: number;
  truncatedCols: number;
}

/** Calculates a safe worksheet preview within the remaining shared workbook cell budget. */
export function getExcelPreviewBounds(totalRows: number, totalCols: number, remainingCells: number): ExcelPreviewBounds {
  const rowsInSheet = Math.max(0, Math.floor(totalRows));
  const columnsInSheet = Math.max(0, Math.floor(totalCols));
  const budget = Math.max(0, Math.floor(remainingCells));
  const columns = Math.min(columnsInSheet, MAX_EXCEL_COLS, budget);
  const rows = columns > 0 ? Math.min(rowsInSheet, MAX_EXCEL_ROWS, Math.floor(budget / columns)) : 0;
  return {
    rows,
    columns,
    retainedCells: rows * columns,
    truncatedRows: Math.max(0, rowsInSheet - rows),
    truncatedCols: Math.max(0, columnsInSheet - columns),
  };
}

export const EXCEL_FILE_VALIDATION_RULES: FileValidationRule = {
  allowedExtensions: ['.xlsx', '.xls'],
  allowedMimeTypes: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-excel',
    'application/zip',
    'application/octet-stream',
  ],
  maxFileSizeBytes: EXCEL_MAX_FILE_SIZE_BYTES,
  allowEmptyFiles: false,
  verifySignature: true,
};

function columnIndexToLetter(index: number): string {
  let n = index + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

/**
 * Lazily loads SheetJS (xlsx) and parses .xlsx / .xls files strictly in browser memory.
 * Macros/VBA are never loaded or executed (bookVBA: false).
 */
export async function parseExcelWorkbook(file: File): Promise<ParsedExcelWorkbook> {
  const validation = await validateSingleFile(file, EXCEL_FILE_VALIDATION_RULES);
  if (!validation.valid) {
    throw new Error(validation.errors[0]?.message ?? 'Invalid Excel workbook selected.');
  }

  const buffer = await readFileAsArrayBuffer(file);
  const XLSX = await import('xlsx');

  let workbook: import('xlsx').WorkBook;
  try {
    workbook = XLSX.read(new Uint8Array(buffer), {
      type: 'array',
      cellFormula: true,
      cellNF: true,
      cellDates: false,
      cellHTML: false,
      bookVBA: false,
      bookFiles: false,
      WTF: false,
    });
  } catch (err) {
    throw new Error(
      `Unable to parse "${file.name}" as a valid Excel workbook. The file may be password-protected or corrupted.`,
      { cause: err },
    );
  }

  const sheetNames = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];
  if (sheetNames.length === 0) {
    throw new Error(`"${file.name}" does not contain any readable worksheets.`);
  }

  const warnings: string[] = [
    'Excel macros (VBA), embedded charts, pivot tables, images, and conditional styling are not executed or rendered.',
  ];
  const selectedSheetNames = sheetNames.slice(0, EXCEL_MAX_PREVIEW_SHEETS);
  if (sheetNames.length > EXCEL_MAX_PREVIEW_SHEETS) {
    warnings.push(`Only the first ${EXCEL_MAX_PREVIEW_SHEETS} worksheets are previewed to protect browser memory.`);
  }
  let remainingCells = EXCEL_MAX_PREVIEW_CELLS;

  const sheets: ExcelSheetData[] = selectedSheetNames.map((sheetName) => {
    const ws = workbook.Sheets[sheetName];
    if (!ws || !ws['!ref']) {
      return {
        name: sheetName,
        headers: [],
        rows: [],
        rowCount: 0,
        columnCount: 0,
        hasFormulas: false,
        truncatedRows: 0,
        truncatedCols: 0,
      };
    }

    const range = XLSX.utils.decode_range(ws['!ref']);
    const totalRows = Math.max(0, range.e.r - range.s.r + 1);
    const totalCols = Math.max(0, range.e.c - range.s.c + 1);

    const bounds = getExcelPreviewBounds(totalRows, totalCols, remainingCells);
    const { rows: cappedRows, columns: cappedCols, truncatedRows, truncatedCols } = bounds;
    remainingCells -= bounds.retainedCells;

    if (truncatedRows > 0) {
      warnings.push(
        `Worksheet "${sheetName}" exceeded ${MAX_EXCEL_ROWS.toLocaleString()} rows; showing the first ${MAX_EXCEL_ROWS.toLocaleString()} rows to protect browser memory.`,
      );
    }
    if (truncatedCols > 0) {
      warnings.push(
        `Worksheet "${sheetName}" exceeded the ${MAX_EXCEL_COLS}-column limit or remaining workbook preview budget; showing ${cappedCols} columns.`,
      );
    }
    if (remainingCells === 0 && (totalRows > cappedRows || totalCols > cappedCols)) {
      warnings.push(`Workbook preview reached its ${EXCEL_MAX_PREVIEW_CELLS.toLocaleString()}-cell memory limit.`);
    }

    const headers = Array.from({ length: cappedCols }, (_, idx) =>
      columnIndexToLetter(range.s.c + idx),
    );

    const rows: ExcelCell[][] = [];
    let hasFormulas = false;

    for (let r = 0; r < cappedRows; r += 1) {
      const rowCells: ExcelCell[] = [];
      for (let c = 0; c < cappedCols; c += 1) {
        const address = XLSX.utils.encode_cell({ r: range.s.r + r, c: range.s.c + c });
        const cell = ws[address] as import('xlsx').CellObject | undefined;
        if (!cell) {
          rowCells.push({ displayValue: '', rawValue: '', type: 'empty' });
          continue;
        }

        const formula = typeof cell.f === 'string' && cell.f.length > 0 ? `=${cell.f}` : undefined;
        if (formula) {
          hasFormulas = true;
        }

        const formatted =
          typeof cell.w === 'string'
            ? cell.w
            : cell.v === null || cell.v === undefined
              ? ''
              : String(cell.v);

        const raw =
          cell.v === null || cell.v === undefined ? '' : String(cell.v);

        rowCells.push({
          displayValue: formatted,
          rawValue: raw,
          formula,
          type: cell.t ?? 's',
        });
      }
      rows.push(rowCells);
    }

    return {
      name: sheetName,
      headers,
      rows,
      rowCount: rows.length,
      columnCount: headers.length,
      hasFormulas,
      truncatedRows,
      truncatedCols,
    };
  });

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    sheetNames,
    sheets,
    warnings,
  };
}

export function getExcelSheetStringMatrix(
  sheet: ExcelSheetData,
  valueMode: 'values' | 'formulas' = 'values',
): string[][] {
  return sheet.rows.map((row) =>
    row.map((cell) => {
      if (valueMode === 'formulas' && cell.formula) {
        return cell.formula;
      }
      return cell.displayValue;
    }),
  );
}

/**
 * Converts a single Excel worksheet into RFC 4180 CSV text.
 * Row 1 of the worksheet is treated as the CSV header row when present.
 */
export function convertExcelSheetToCsv(
  sheet: ExcelSheetData,
  options: ExcelCsvExportOptions = {},
): {
  csvText: string;
  headers: string[];
  rows: string[][];
  protectedFormulaCells: number;
} {
  const delimiter = options.delimiter ?? ',';
  const valueMode = options.valueMode ?? 'values';
  const protectFormulaInjection = options.protectFormulaInjection ?? true;
  const includeUtf8Bom = options.includeUtf8Bom ?? true;

  const matrix = getExcelSheetStringMatrix(sheet, valueMode);
  if (matrix.length === 0) {
    return {
      csvText: includeUtf8Bom ? '\uFEFF' : '',
      headers: [],
      rows: [],
      protectedFormulaCells: 0,
    };
  }

  const [headers, ...rows] = matrix;
  const protectedFormulaCells = protectFormulaInjection
    ? countFormulaTriggerCells(headers, rows)
    : 0;

  const csvText = serializeCsv(headers, rows, {
    delimiter,
    protectFormulaInjection,
    includeUtf8Bom,
  });

  return {
    csvText,
    headers,
    rows,
    protectedFormulaCells,
  };
}

/**
 * Converts selected or all worksheets from a parsed workbook into downloadable ToolOutputItem entries
 * compatible with Toolora's createZipFromOutputs batch download engine.
 */
export function convertExcelSheetsToOutputs(
  workbook: ParsedExcelWorkbook,
  sheetNamesToExport: string[],
  options: ExcelCsvExportOptions = {},
): ToolOutputItem[] {
  const stem = sanitizeFilename(workbook.fileName.replace(/\.(xlsx|xls)$/i, ''), 'workbook');
  const selectedSet = new Set(sheetNamesToExport);
  const targets = workbook.sheets.filter((s) => selectedSet.has(s.name));

  return targets.map((sheet) => {
    const converted = convertExcelSheetToCsv(sheet, options);
    const safeSheet = sanitizeFilename(sheet.name, 'sheet');
    const fileName = generateOutputFilename(stem, safeSheet, '.csv');

    return createBlobOutput(converted.csvText, {
      label: `${sheet.name} (${sheet.rowCount.toLocaleString()} rows)`,
      fileName,
      mimeType: 'text/csv;charset=utf-8',
      kind: 'file',
      metadata: {
        Worksheet: sheet.name,
        Rows: sheet.rowCount,
        Columns: sheet.columnCount,
      },
    });
  });
}

export interface SheetDiffCell {
  row: number;
  column: number;
  address: string;
  leftValue: string;
  rightValue: string;
}

export interface SheetComparisonResult {
  leftName: string;
  rightName: string;
  leftRows: number;
  rightRows: number;
  comparedCells: number;
  differenceCount: number;
  truncated: boolean;
  differences: SheetDiffCell[];
}

/**
 * Compares two tabular sheet matrices cell-by-cell (supports both intra-workbook and cross-workbook sheet diff).
 */
export function compareExcelSheets(
  left: { name: string; rows: string[][] },
  right: { name: string; rows: string[][] },
  maxDiffs = 300,
): SheetComparisonResult {
  const maxRows = Math.max(left.rows.length, right.rows.length);
  const maxCols = Math.max(
    left.rows.reduce((m, r) => Math.max(m, r.length), 0),
    right.rows.reduce((m, r) => Math.max(m, r.length), 0),
  );
  const differences: SheetDiffCell[] = [];
  let differenceCount = 0;

  for (let r = 0; r < maxRows; r += 1) {
    const lRow = left.rows[r] ?? [];
    const rRow = right.rows[r] ?? [];
    for (let c = 0; c < maxCols; c += 1) {
      const lv = String(lRow[c] ?? '');
      const rv = String(rRow[c] ?? '');
      if (lv !== rv) {
        differenceCount += 1;
        if (differences.length < maxDiffs) {
          differences.push({
            row: r + 1,
            column: c + 1,
            address: `${columnIndexToLetter(c)}${r + 1}`,
            leftValue: lv,
            rightValue: rv,
          });
        }
      }
    }
  }

  return {
    leftName: left.name,
    rightName: right.name,
    leftRows: left.rows.length,
    rightRows: right.rows.length,
    comparedCells: maxRows * maxCols,
    differenceCount,
    truncated: differenceCount > differences.length,
    differences,
  };
}

export interface SheetCleanupOptions {
  removeEmptyRows?: boolean;
  removeEmptyCols?: boolean;
  removeDuplicates?: boolean;
  trimCells?: boolean;
}

export interface SheetCleanupResult {
  rows: string[][];
  removedRows: number;
  removedCols: number;
  removedDuplicates: number;
}

/**
 * Cleans an Excel worksheet string matrix by removing empty rows, empty columns, and/or duplicate rows.
 */
export function cleanExcelSheetMatrix(
  sourceRows: string[][],
  options: SheetCleanupOptions,
): SheetCleanupResult {
  let working = sourceRows.map((row) =>
    row.map((cell) => (options.trimCells ? cell.trim() : cell)),
  );
  const initialRowCount = working.length;
  const initialColCount = working.reduce((max, row) => Math.max(max, row.length), 0);

  let removedRows = 0;
  if (options.removeEmptyRows) {
    const kept = working.filter((row) => row.some((cell) => cell.trim() !== ''));
    removedRows = working.length - kept.length;
    working = kept;
  }

  let removedDuplicates = 0;
  if (options.removeDuplicates && working.length > 1) {
    const [header, ...body] = working;
    const seen = new Set<string>();
    const uniqueBody: string[][] = [];
    for (const row of body) {
      const key = JSON.stringify(row);
      if (seen.has(key)) {
        removedDuplicates += 1;
      } else {
        seen.add(key);
        uniqueBody.push(row);
      }
    }
    working = [header, ...uniqueBody];
  }

  let removedCols = 0;
  if (options.removeEmptyCols && initialColCount > 0 && working.length > 0) {
    const keepColIndices: number[] = [];
    for (let c = 0; c < initialColCount; c += 1) {
      const hasData = working.some((row) => (row[c] ?? '').trim() !== '');
      if (hasData) keepColIndices.push(c);
    }
    removedCols = initialColCount - keepColIndices.length;
    if (keepColIndices.length > 0 && removedCols > 0) {
      working = working.map((row) => keepColIndices.map((c) => row[c] ?? ''));
    }
  }

  return {
    rows: initialRowCount === 0 ? [] : working,
    removedRows,
    removedCols,
    removedDuplicates,
  };
}

function sanitizeExcelSheetName(raw: string, fallback: string): string {
  const cleaned = raw.replace(/[\\/?*[\]:]/g, '_').trim().slice(0, 31);
  return cleaned || fallback;
}

/**
 * Exports headers + rows into an .xlsx Blob strictly in browser memory (lazy-loads SheetJS).
 * Note: exports raw cell values only; macros, pivot tables, and rich formatting are not included.
 */
export async function exportMatrixToXlsxBlob(
  headers: string[],
  rows: string[][],
  sheetName = 'Sheet1',
): Promise<Blob> {
  return exportWorkbookSheetsToXlsxBlob([
    { name: sheetName, rows: [headers, ...rows] },
  ]);
}

/**
 * Exports one or more named worksheets into a multi-sheet .xlsx Blob in browser memory.
 */
export async function exportWorkbookSheetsToXlsxBlob(
  sheets: Array<{ name: string; rows: string[][] }>,
): Promise<Blob> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();
  const targetSheets = sheets.length > 0 ? sheets : [{ name: 'Sheet1', rows: [[]] }];

  targetSheets.forEach((sheet, idx) => {
    const base = sanitizeExcelSheetName(sheet.name, `Sheet${idx + 1}`);
    let name = base;
    let counter = 2;
    while (usedNames.has(name)) {
      name = `${base.slice(0, 27)}_${counter}`;
      counter += 1;
    }
    usedNames.add(name);
    const ws = XLSX.utils.aoa_to_sheet(sheet.rows);
    XLSX.utils.book_append_sheet(wb, ws, name);
  });

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

