import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import {
  aggregateDatasetForChart,
  cleanupEmptyCells,
  compareDatasetsBeforeAfter,
  decodeBytesWithEncoding,
  detectColumnDataType,
  exportDatasetCsv,
  normalizeColumnValues,
  normalizeDataset,
  profileDatasetExtended,
  selectAndReorderColumns,
} from '../services/data/advancedDataService';
import {
  cleanExcelSheetMatrix,
  compareExcelSheets,
  exportMatrixToXlsxBlob,
} from '../services/data/excelService';
import {
  countJsonNodes,
  diffXmlDocuments,
  formatXmlSafely,
  jsonToTabularDataset,
  minifyXmlSafely,
  parseJsonWithLocation,
  searchReplaceText,
  validateXmlWithLocation,
} from '../services/data/jsonXmlQueryService';
import {
  clampSqliteRowLimit,
  quoteSqliteIdentifier,
  validateReadOnlySql,
} from '../services/data/sqliteWasmService';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import AdvancedDataStudioTool from '../tools/data/AdvancedDataStudioTool';
import CsvViewerEditorTool from '../tools/data/CsvViewerEditorTool';

describe('Stage 24 — Advanced CSV, Data Quality & Chart Aggregation Services', () => {
  it('selects, reorders, and renames columns safely', () => {
    const ds = normalizeDataset([
      ['id', 'name', 'spend'],
      ['1', 'Aarav', '100'],
      ['2', 'Diya', '250'],
    ]);
    const mapped = selectAndReorderColumns(ds, [2, 1], { 2: 'revenue', 1: 'customer' });
    expect(mapped.headers).toEqual(['revenue', 'customer']);
    expect(mapped.rows).toEqual([
      ['100', 'Aarav'],
      ['250', 'Diya'],
    ]);
    expect(() => selectAndReorderColumns(ds, [])).toThrow(/at least one column/i);
  });

  it('detects column data types and profiles missing values, stdDev, and top values', () => {
    expect(detectColumnDataType(['10', '20', '30']).type).toBe('integer');
    expect(detectColumnDataType(['10.5', '20.2', '30.8']).type).toBe('number');
    expect(detectColumnDataType(['a@b.com', 'c@d.org']).type).toBe('email');
    expect(detectColumnDataType(['2025-01-10', '2025-02-20']).type).toBe('date');
    expect(detectColumnDataType(['', '  ']).type).toBe('empty');

    const ds = normalizeDataset([
      ['dept', 'salary', 'email'],
      ['Eng', '100', 'a@toolora.dev'],
      ['Eng', '200', 'b@toolora.dev'],
      ['Ops', '', 'c@toolora.dev'],
    ]);
    const profiles = profileDatasetExtended(ds);
    expect(profiles[0].detectedType).toBe('text');
    expect(profiles[0].topValues[0]).toEqual({ value: 'Eng', count: 2 });
    expect(profiles[1].detectedType).toBe('integer');
    expect(profiles[1].empty).toBe(1);
    expect(profiles[1].missingPercent).toBeCloseTo(33.3, 1);
    expect(profiles[1].stdDev).toBeCloseTo(50, 1);
    expect(profiles[2].detectedType).toBe('email');
  });

  it('cleans up empty cells via fill-value, fill-mean, fill-median, drop-rows-any, and drop-empty-cols', () => {
    const ds = normalizeDataset([
      ['name', 'score', 'unused'],
      ['Aarav', '10', ''],
      ['Diya', '', ''],
      ['', '30', ''],
    ]);

    const filledVal = cleanupEmptyCells(ds, { mode: 'fill-value', columnIndex: 1, fillValue: '0' });
    expect(filledVal.cellsFilled).toBe(1);
    expect(filledVal.dataset.rows[1][1]).toBe('0');

    const filledMean = cleanupEmptyCells(ds, { mode: 'fill-mean', columnIndex: 1 });
    expect(filledMean.cellsFilled).toBe(1);
    expect(filledMean.dataset.rows[1][1]).toBe('20');

    const droppedCols = cleanupEmptyCells(ds, { mode: 'drop-empty-cols' });
    expect(droppedCols.colsDropped).toBe(1);
    expect(droppedCols.dataset.headers).toEqual(['name', 'score']);

    const droppedRows = cleanupEmptyCells(droppedCols.dataset, { mode: 'drop-rows-any' });
    expect(droppedRows.rowsDropped).toBe(2);
    expect(droppedRows.dataset.rows).toEqual([['Aarav', '10']]);
  });

  it('formats text, numbers, and dates accurately across extended normalization modes', () => {
    const ds = normalizeDataset([
      ['name', 'amount', 'joined'],
      ['  aarav   patel ', '$1,234.5', '2025-03-09'],
    ]);
    const step1 = normalizeColumnValues(ds, 0, 'collapse-spaces');
    const step2 = normalizeColumnValues(step1, 0, 'title-case');
    expect(step2.rows[0][0]).toBe('Aarav Patel');

    const fixed = normalizeColumnValues(step2, 1, 'fixed-2');
    expect(fixed.rows[0][1]).toBe('1234.50');

    const usDate = normalizeColumnValues(fixed, 2, 'us-date');
    expect(usDate.rows[0][2]).toBe('03/09/2025');

    const euDate = normalizeColumnValues(fixed, 2, 'eu-date');
    expect(euDate.rows[0][2]).toBe('09/03/2025');
  });

  it('compares before-and-after datasets and exports filtered CSV with custom delimiter and BOM', () => {
    const before = normalizeDataset([
      ['id', 'note'],
      ['1', ''],
      ['2', '=SUM(A1:A2)'],
    ]);
    const after = cleanupEmptyCells(before, { mode: 'fill-value', columnIndex: 1, fillValue: 'done' }).dataset;
    const diff = compareDatasetsBeforeAfter(before, after);
    expect(diff.emptyCellsBefore).toBe(1);
    expect(diff.emptyCellsAfter).toBe(0);
    expect(diff.changedCells).toBe(1);
    expect(diff.sampleChanges[0]).toMatchObject({ row: 1, column: 'note', before: '', after: 'done' });

    const csv = exportDatasetCsv(after, {
      delimiter: ';',
      includeUtf8Bom: true,
      rowsOverride: [after.rows[1]],
    });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain(';');
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).not.toContain('done');
  });

  it('decodes bytes with encoding fallback and aggregates real dataset rows for charts', () => {
    const bytes = new TextEncoder().encode('hello,world').buffer;
    expect(decodeBytesWithEncoding(bytes, 'utf-8')).toBe('hello,world');

    const ds = normalizeDataset([
      ['region', 'sales'],
      ['North', '100'],
      ['North', '200'],
      ['South', '50'],
    ]);
    expect(aggregateDatasetForChart(ds, 0, 1, 'sum')).toEqual([
      { label: 'North', value: 300, count: 2 },
      { label: 'South', value: 50, count: 1 },
    ]);
    expect(aggregateDatasetForChart(ds, 0, 1, 'avg')[0].value).toBe(150);
    expect(aggregateDatasetForChart(ds, 0, 1, 'count')[0].value).toBe(2);
    expect(aggregateDatasetForChart(ds, 0, 1, 'min')[0].value).toBe(100);
    expect(aggregateDatasetForChart(ds, 0, 1, 'max')[0].value).toBe(200);
  });
});

describe('Stage 24 — Advanced Excel Studio Services', () => {
  it('compares two worksheets cell-by-cell and removes empty rows, empty columns, and duplicates', () => {
    const cmp = compareExcelSheets(
      { name: 'Q1', rows: [['Item', 'Qty'], ['Pen', '10'], ['Book', '5']] },
      { name: 'Q2', rows: [['Item', 'Qty'], ['Pen', '12'], ['Book', '5']] },
    );
    expect(cmp.differenceCount).toBe(1);
    expect(cmp.differences[0]).toMatchObject({ address: 'B2', leftValue: '10', rightValue: '12' });

    const cleaned = cleanExcelSheetMatrix(
      [
        ['Name', '', 'Score'],
        ['Aarav', '', '95'],
        ['', '', ''],
        ['Aarav', '', '95'],
      ],
      { removeEmptyRows: true, removeEmptyCols: true, removeDuplicates: true },
    );
    expect(cleaned.removedRows).toBe(1);
    expect(cleaned.removedCols).toBe(1);
    expect(cleaned.removedDuplicates).toBe(1);
    expect(cleaned.rows).toEqual([
      ['Name', 'Score'],
      ['Aarav', '95'],
    ]);
  });

  it('exports tabular headers and rows to a valid .xlsx workbook blob', async () => {
    const blob = await exportMatrixToXlsxBlob(
      ['id', 'product'],
      [
        ['001', 'Notebook'],
        ['002', 'Marker'],
      ],
      'Inventory',
    );
    expect(blob.size).toBeGreaterThan(0);
    const arrayBuf = await blob.arrayBuffer();
    const wb = XLSX.read(new Uint8Array(arrayBuf), { type: 'array' });
    expect(wb.SheetNames).toEqual(['Inventory']);
    const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Inventory, { header: 1 });
    expect(rows).toEqual([
      ['id', 'product'],
      ['001', 'Notebook'],
      ['002', 'Marker'],
    ]);
  });
});

describe('Stage 24 — JSON, XML & SQLite Studio Services', () => {
  it('parses JSON with line/column error locations, node counting, search/replace, and tabular conversion', () => {
    const ok = parseJsonWithLocation('{"a":1,"b":[2,3]}');
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.minified).toBe('{"a":1,"b":[2,3]}');
      expect(ok.nodeCount).toBeGreaterThanOrEqual(4);
    }

    const bad = parseJsonWithLocation('{\n  "a": 1,\n  "b": \n}');
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.error).toBeTruthy();
    }

    const bigArr = Array.from({ length: 120 }, (_, i) => ({ id: i }));
    expect(countJsonNodes(bigArr, 100).exceeded).toBe(true);

    const replaced = searchReplaceText('{"city":"Austin","alt":"austin"}', 'austin', 'Pune', false);
    expect(replaced.count).toBe(2);
    expect(replaced.text).toContain('Pune');

    const tabular = jsonToTabularDataset({
      customers: [
        { id: '1', profile: { name: 'Aarav', city: 'Pune' } },
        { id: '2', profile: { name: 'Diya', city: 'Delhi' } },
      ],
    });
    expect(tabular.headers).toEqual(['id', 'profile.name', 'profile.city']);
    expect(tabular.rows).toEqual([
      ['1', 'Aarav', 'Pune'],
      ['2', 'Diya', 'Delhi'],
    ]);
  });

  it('validates, formats, minifies, diffs XML safely and blocks DOCTYPE/ENTITY', () => {
    const blocked = validateXmlWithLocation('<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><root>&xxe;</root>');
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toMatch(/DOCTYPE|ENTITY/i);

    const formatted = formatXmlSafely('<root><item id="1">Alpha</item></root>', 2);
    expect(formatted).toContain('\n  <item id="1">Alpha</item>\n');

    const minified = minifyXmlSafely(formatted);
    expect(minified).toBe('<root><item id="1">Alpha</item></root>');

    const diffs = diffXmlDocuments(
      '<root><item id="1">Alpha</item><item id="2">Beta</item></root>',
      '<root><item id="1">AlphaUpdated</item><item id="2" active="true">Beta</item></root>',
    );
    expect(diffs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'changed', leftValue: 'Alpha', rightValue: 'AlphaUpdated' }),
        expect.objectContaining({ kind: 'added', rightValue: 'true' }),
      ]),
    );
  });

  it('clamps SQLite row limits, safely quotes identifiers, and preserves read-only SQL enforcement', () => {
    expect(clampSqliteRowLimit(undefined)).toBe(1000);
    expect(clampSqliteRowLimit(50)).toBe(50);
    expect(clampSqliteRowLimit(99_999)).toBe(5000);
    expect(quoteSqliteIdentifier('my"table')).toBe('"my""table"');
    expect(() => validateReadOnlySql('DELETE FROM users')).toThrow(/Read-only mode/i);
    expect(validateReadOnlySql('SELECT * FROM "users" LIMIT 10;')).toBe('SELECT * FROM "users" LIMIT 10');
  });
});

describe('Stage 24 — Data Studio UI Integration', () => {
  it('supports JSON format/minify/search-replace/highlight, XML format/diff, and Quality & Batch tab', () => {
    const tool = getToolBySlug('advanced-data-studio')!;
    render(
      <MemoryRouter>
        <ToastProvider>
          <AdvancedDataStudioTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    // Switch to JSON workbench
    fireEvent.click(screen.getByRole('button', { name: /JSON workbench/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Minify JSON$/i }));
    const jsonArea = screen.getByLabelText('JSON source') as HTMLTextAreaElement;
    expect(jsonArea.value).not.toContain('\n');

    fireEvent.click(screen.getByRole('button', { name: /^Format JSON$/i }));
    expect(jsonArea.value).toContain('\n');

    fireEvent.change(screen.getByLabelText('JSON search text'), { target: { value: 'Aarav' } });
    fireEvent.change(screen.getByLabelText('JSON replace text'), { target: { value: 'Kabir' } });
    fireEvent.click(screen.getByRole('button', { name: /^Replace All$/i }));
    expect(jsonArea.value).toContain('Kabir');

    // Switch to XML studio & run XML diff
    fireEvent.click(screen.getByRole('button', { name: /XML & XPath/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Format XML$/i }));
    const xmlArea = screen.getByLabelText('XML source') as HTMLTextAreaElement;
    expect(xmlArea.value).toContain('\n');

    fireEvent.change(screen.getByLabelText('Second XML to compare'), {
      target: { value: '<customers><customer id="001">Meera</customer><customer id="002">Diya</customer></customers>' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Compare XML$/i }));
    expect(screen.getByText(/"rightValue": "Meera"/)).toBeInTheDocument();

    // Switch to Quality & Batch tab
    fireEvent.click(screen.getByRole('button', { name: /Quality & Batch/i }));
    expect(screen.getByText(/Batch CSV \/ Excel Conversion/i)).toBeInTheDocument();
  });

  it('supports CSV Viewer & Editor encoding selector, cleanup controls, and Excel export button', () => {
    const tool = getToolBySlug('csv-viewer-editor')!;
    render(
      <MemoryRouter>
        <ToastProvider>
          <CsvViewerEditorTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('CSV file encoding')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Load Example/i }));
    expect(screen.getByRole('button', { name: /Remove Duplicates/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export Excel \(\.xlsx\)/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Remove Duplicates/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/duplicate/i);
  });
});
