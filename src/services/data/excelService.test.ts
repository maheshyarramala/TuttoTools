import { describe, expect, it } from 'vitest';
import { EXCEL_MAX_PREVIEW_CELLS, getExcelPreviewBounds } from './excelService';

describe('Excel preview memory bounds', () => {
  it('caps each worksheet to the remaining shared workbook cell budget', () => {
    const bounds = getExcelPreviewBounds(50_000, 500, 250_000);
    expect(bounds).toEqual({ rows: 500, columns: 500, retainedCells: 250_000, truncatedRows: 49_500, truncatedCols: 0 });
  });

  it('limits very wide sheets to the supported column count', () => {
    const bounds = getExcelPreviewBounds(100, 2_000, EXCEL_MAX_PREVIEW_CELLS);
    expect(bounds.columns).toBe(500);
    expect(bounds.rows).toBe(100);
    expect(bounds.truncatedCols).toBe(1_500);
  });

  it('returns no retained cells after the workbook budget is exhausted', () => {
    const bounds = getExcelPreviewBounds(10, 10, 0);
    expect(bounds.retainedCells).toBe(0);
    expect(bounds.truncatedRows).toBe(10);
    expect(bounds.truncatedCols).toBe(10);
  });
});
