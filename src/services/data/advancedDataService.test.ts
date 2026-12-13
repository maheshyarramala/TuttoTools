import { describe, expect, it } from 'vitest';
import { cleanDataset, exportDatasetCsv, filterDataset, findDuplicateRows, getAdvancedCsvRowLimit, limitAdvancedExcelRange, normalizeDataset, protectSpreadsheetCell } from './advancedDataService';

const dataset = normalizeDataset([
  ['Name', 'Amount'],
  ['Aarav', '12'],
  ['Mira', '5'],
  ['Aarav', '12'],
  ['Zoya', '=1+1'],
]);

describe('Advanced Data Studio dataset operations', () => {
  it('limits CSV row retention by both the row cap and total cell budget', () => {
    expect(getAdvancedCsvRowLimit(10)).toBe(100_000);
    expect(getAdvancedCsvRowLimit(500)).toBe(2_000);
  });

  it('rejects CSV widths outside the supported range before retaining rows', () => {
    expect(() => getAdvancedCsvRowLimit(501)).toThrow(/between 1 and 500 columns/i);
    expect(() => getAdvancedCsvRowLimit(0)).toThrow(/between 1 and 500 columns/i);
  });
  it('bounds Excel worksheet dimensions to the remaining workbook cell budget', () => {
    const bounded = limitAdvancedExcelRange({ s: { r: 0, c: 0 }, e: { r: 99_999, c: 999 } }, 250_000);
    expect(bounded.range).toEqual({ s: { r: 0, c: 0 }, e: { r: 499, c: 499 } });
    expect(bounded.retainedCells).toBe(250_000);
    expect(bounded.truncatedRows).toBe(99_500);
    expect(bounded.truncatedColumns).toBe(500);
  });

  it('returns an empty retained range when the workbook cell budget is exhausted', () => {
    const bounded = limitAdvancedExcelRange({ s: { r: 4, c: 2 }, e: { r: 9, c: 5 } }, 0);
    expect(bounded.retainedCells).toBe(0);
    expect(bounded.truncatedRows).toBe(6);
    expect(bounded.truncatedColumns).toBe(4);
  });
  it('profiles and removes exact duplicate rows without removing the first copy', () => {
    const duplicates = findDuplicateRows(dataset);
    expect(duplicates.duplicateIndexes).toEqual([2]);
    const cleaned = { ...dataset, rows: dataset.rows.filter((_, index) => !duplicates.duplicateIndexes.includes(index)) };
    expect(cleaned.rows).toHaveLength(3);
  });

  it('filters a selected column and sorts in both directions', () => {
    expect(filterDataset(dataset, 'aar', 0).map((row) => row[0])).toEqual(['Aarav', 'Aarav']);
    const numeric = normalizeDataset([['Name', 'Amount'], ['A', '12'], ['B', '5'], ['C', '2']]);
    expect(filterDataset(numeric, '', -1, 1, 'asc').map((row) => row[1])).toEqual(['2', '5', '12']);
    expect(filterDataset(numeric, '', -1, 1, 'desc').map((row) => row[1])).toEqual(['12', '5', '2']);
  });

  it('trims whitespace and removes fully empty rows', () => {
    const dirty = normalizeDataset([['Name', 'Amount'], ['  Mira  ', ' 4 '], ['', '   ']]);
    const cleaned = cleanDataset(dirty);
    expect(cleaned.rows).toEqual([['Mira', '4']]);
  });

  it('neutralizes spreadsheet formula-like values in CSV exports', () => {
    expect(protectSpreadsheetCell('=1+1')).toBe("'=1+1");
    expect(protectSpreadsheetCell('  @SUM(A1:A2)')).toBe("'  @SUM(A1:A2)");
    expect(protectSpreadsheetCell('-42')).toBe('-42');
    expect(exportDatasetCsv(dataset)).toContain("'=1+1");
  });
});
