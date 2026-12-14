import { describe, expect, it } from 'vitest';
import { groupPdfTableTokens, pdfTableRowsToCsv } from './pdfTableExtractor';

describe('PDF table extraction helpers', () => {
  it('groups positioned tokens into rows and separates columns by whitespace gaps', () => {
    const rows = groupPdfTableTokens(2, [
      { x: 20, y: 700, width: 35, text: 'Item' },
      { x: 180, y: 700, width: 40, text: 'Price' },
      { x: 20, y: 680, width: 35, text: 'Pen' },
      { x: 180, y: 680, width: 25, text: '10.00' },
    ]);
    expect(rows).toEqual([
      { pageNumber: 2, cells: ['Item', 'Price'] },
      { pageNumber: 2, cells: ['Pen', '10.00'] },
    ]);
  });

  it('quotes CSV cells and protects spreadsheet formula-like content', () => {
    const csv = pdfTableRowsToCsv([{ pageNumber: 1, cells: ['=HYPERLINK("x")', 'A, B', 'He said "yes"'] }]);
    expect(csv).toContain('"' + "'=HYPERLINK(" + '""x"")' + '"');
    expect(csv).toContain('"A, B"');
    expect(csv).toContain('"He said ""yes"""');
  });
});
