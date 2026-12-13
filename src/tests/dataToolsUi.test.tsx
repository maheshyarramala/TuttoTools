import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import CsvColumnExtractorTool from '../tools/data/CsvColumnExtractorTool';
import CsvMergerTool from '../tools/data/CsvMergerTool';
import CsvToJsonTool from '../tools/data/CsvToJsonTool';
import CsvViewerEditorTool from '../tools/data/CsvViewerEditorTool';
import DataValidatorTool from '../tools/data/DataValidatorTool';
import ExcelToCsvTool from '../tools/data/ExcelToCsvTool';
import ExcelViewerTool from '../tools/data/ExcelViewerTool';
import JsonToCsvTool from '../tools/data/JsonToCsvTool';

function wrap(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

function makeTestXlsxFile(name = 'report.xlsx'): File {
  const wb = XLSX.utils.book_new();
  const s1 = XLSX.utils.aoa_to_sheet([
    ['Product', 'Qty', 'Price', 'Total'],
    ['Widget', 3, 10, { t: 'n', v: 30, f: 'B2*C2' }],
  ]);
  const s2 = XLSX.utils.aoa_to_sheet([
    ['Region', 'Code'],
    ['North', '0042'],
  ]);
  XLSX.utils.book_append_sheet(wb, s1, 'Summary');
  XLSX.utils.book_append_sheet(wb, s2, 'Regions');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | Uint8Array;
  const bytes = out instanceof Uint8Array ? out : new Uint8Array(out);
  return new File([bytes.slice().buffer], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

describe('Phase 6 — Data & Spreadsheet Suite UI Tests (Tools #40–#47)', () => {
  it('#40 CSV Viewer & Editor loads sample data, searches, edits cells, and resets edits', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('csv-viewer-editor')!;
    wrap(<CsvViewerEditorTool tool={tool} />);

    await user.click(screen.getByRole('button', { name: /Load Example/i }));
    expect(screen.getByDisplayValue('00101')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: /Formula-injection protection/i }),
    ).toBeChecked();

    const cellInput = screen.getByLabelText(/Row 1 full_name/i);
    await user.clear(cellInput);
    await user.type(cellInput, 'Updated Name');
    expect(screen.getByDisplayValue('Updated Name')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Reset Edits/i }));
    expect(screen.getByDisplayValue('Aarav Patel')).toBeInTheDocument();
  });


  it('caps pasted CSV input at the browser-safe 25 MB limit', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('csv-viewer-editor')!;
    wrap(<CsvViewerEditorTool tool={tool} />);

    await user.click(screen.getByRole('button', { name: /Paste CSV Text/i }));
    const pasteInput = screen.getByLabelText(/Paste CSV text/i) as HTMLTextAreaElement;
    expect(pasteInput.maxLength).toBe(25 * 1024 * 1024);
  });

  it('#41 CSV to JSON Converter converts example CSV while preserving leading zeros', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('csv-to-json')!;
    wrap(<CsvToJsonTool tool={tool} />);

    await user.click(screen.getByRole('button', { name: /Load Example/i }));
    const jsonOutput = screen.getByLabelText(/Converted JSON output/i) as HTMLTextAreaElement;
    expect(jsonOutput.value).toContain('"employee_id": "00101"');
    expect(jsonOutput.value).toContain('"postal_code": "01100"');
  });

  it('#42 JSON to CSV Converter converts nested JSON and lets users toggle columns', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('json-to-csv')!;
    wrap(<JsonToCsvTool tool={tool} />);

    await user.click(screen.getByRole('button', { name: /Load Example/i }));
    const csvOutput = screen.getByLabelText(/Converted CSV output/i) as HTMLTextAreaElement;
    expect(csvOutput.value).toContain('contact.email');
    expect(csvOutput.value).toContain('00101');

    // Toggle off contact.postalCode column
    const postalCheckbox = screen.getByLabelText(/contact\.postalCode/i);
    await user.click(postalCheckbox);
    expect(csvOutput.value).not.toContain('contact.postalCode');
  });

  it('#43 Excel Viewer parses a multi-sheet .xlsx file, switches tabs, and toggles formulas', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('excel-viewer')!;
    wrap(<ExcelViewerTool tool={tool} />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [makeTestXlsxFile()] } });

    expect(await screen.findByRole('tab', { name: /Summary/i })).toBeInTheDocument();
    expect(screen.getByText('30')).toBeInTheDocument();
    expect(screen.getAllByText(/macros \(VBA\)/i).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /^Formulas$/i }));
    expect(screen.getByText('=B2*C2')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Regions/i }));
    expect(await screen.findByText('0042')).toBeInTheDocument();
  });

  it('#44 Excel to CSV Converter parses .xlsx and shows multi-sheet ZIP export button', async () => {
    const tool = getToolBySlug('excel-to-csv')!;
    wrap(<ExcelToCsvTool tool={tool} />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [makeTestXlsxFile('workbook.xlsx')] } });

    expect(await screen.findByRole('button', { name: /Download 2 Sheets as ZIP/i })).toBeInTheDocument();
    const preview = screen.getByLabelText(/Converted CSV preview/i) as HTMLTextAreaElement;
    expect(preview.value).toContain('Widget');
  });

  it('#45 CSV Merger combines example files in flexible mode and warns on strict mismatch', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('csv-merger')!;
    wrap(<CsvMergerTool tool={tool} />);

    await user.click(screen.getByRole('button', { name: /Load Example CSV Pair/i }));
    expect(screen.getByText(/Merged: 6 rows · 6 columns/i)).toBeInTheDocument();

    const modeSelect = screen.getByLabelText(/Header matching/i);
    await user.selectOptions(modeSelect, 'strict');
    expect(screen.getByRole('alert')).toHaveTextContent(/Strict header mismatch/i);
  });

  it('#46 CSV Column Extractor loads example, renames a column, and updates extracted preview', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('csv-column-extractor')!;
    wrap(<CsvColumnExtractorTool tool={tool} />);

    await user.click(screen.getByRole('button', { name: /Load Example/i }));
    expect(screen.getByText(/Extracted: 5 rows · 7 columns/i)).toBeInTheDocument();

    const renameInput = screen.getByLabelText(/Output name for column full_name/i);
    await user.clear(renameInput);
    await user.type(renameInput, 'employee_name');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^employee_name$/i })).toBeInTheDocument();
    });
  });

  it('#47 Data Validator loads example rules, highlights invalid rows, and filters to invalid rows only', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('data-validator')!;
    wrap(<DataValidatorTool tool={tool} />);

    await user.click(screen.getByRole('button', { name: /Load Example & Rules/i }));
    expect(screen.getByText(/Invalid calendar date/i)).toBeInTheDocument();
    expect(screen.getByText(/Invalid email format/i)).toBeInTheDocument();

    const onlyInvalidToggle = screen.getByLabelText(/Show invalid rows only/i);
    await user.click(onlyInvalidToggle);
    expect(screen.queryByText('Noah Brooks')).not.toBeInTheDocument();
    expect(screen.getByText('David Kim')).toBeInTheDocument();
  });
});
