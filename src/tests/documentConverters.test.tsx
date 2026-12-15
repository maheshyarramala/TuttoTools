import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach } from 'vitest';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import { readFileAsArrayBuffer } from '../services/fileService';
import { buildDocxBlob, parseDocxBuffer } from '../services/documents/docxService';
import {
  SAMPLE_SPREADSHEET_CSV,
  convertSheetToHtmlTable,
  convertTabularToJson,
  convertWorkbookToWordDocx,
  unifiedFromCsvText,
} from '../services/documents/excelConvertService';
import {
  convertWordAndImagesToPdf,
  detectQueueItemKind,
  type WordOrImageQueueItem,
} from '../services/documents/wordImagesToPdfService';
import {
  exportExtractedPdfToDocx,
  extractPdfToStructuredText,
  formatExtractedPdfAsMarkdown,
  formatExtractedPdfAsText,
} from '../services/documents/pdfToWordService';
import ExcelToWordTool from '../tools/data/ExcelToWordTool';
import ExcelCsvToJsonHtmlTool from '../tools/data/ExcelCsvToJsonHtmlTool';
import WordImagesToPdfTool from '../tools/pdf/WordImagesToPdfTool';
import PdfToWordTextTool from '../tools/pdf/PdfToWordTextTool';

// Minimal valid 1x1 red PNG
const TINY_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

describe('Document & Spreadsheet Converters (Excel/CSV, Word DOCX, Images, PDF)', () => {
  afterEach(() => {
    cleanup();
  });

  it('builds a valid OOXML Word (.docx) blob and parses headings, paragraphs, bullets, and tables back cleanly', async () => {
    const blob = await buildDocxBlob({
      title: 'Quarterly Report & Summary',
      orientation: 'landscape',
      theme: 'blue',
      blocks: [
        { type: 'heading', level: 1, text: 'Quarterly Revenue <Q4>' },
        { type: 'paragraph', text: 'Prepared for leadership & finance team.' },
        { type: 'bullet', text: 'Revenue grew 22% YoY' },
        {
          type: 'table',
          headers: ['Product', 'Revenue'],
          rows: [
            ['Mouse', '3623.55'],
            ['Monitor', '13818.00'],
          ],
          repeatHeader: true,
          striped: true,
        },
      ],
    });

    expect(blob.size).toBeGreaterThan(500);
    const buf = await readFileAsArrayBuffer(blob);
    const parsed = await parseDocxBuffer(buf, 'quarterly-report.docx');

    expect(parsed.tableCount).toBe(1);
    expect(parsed.wordCount).toBeGreaterThan(10);
    expect(parsed.elements.some((e) => e.type === 'table' && e.rows.length === 3)).toBe(true);
    expect(parsed.elements.some((e) => e.type !== 'image' && e.type !== 'table' && e.text.includes('Quarterly Revenue <Q4>'))).toBe(
      true,
    );
  });

  it('converts spreadsheet/CSV data to Word (.docx), JSON (objects/arrays/keyed), and XSS-safe HTML Table', async () => {
    const data = unifiedFromCsvText(SAMPLE_SPREADSHEET_CSV, 'sales.csv', 'csv');

    // Excel/CSV -> Word (.docx)
    const docxResult = await convertWorkbookToWordDocx(data, {
      documentTitle: 'Sales Report',
      selectedSheetNames: [data.sheets[0].name],
      orientation: 'landscape',
      theme: 'emerald',
      firstRowAsHeader: true,
      repeatHeader: true,
      stripedRows: true,
      pageBreakBetweenSheets: true,
      includeSheetHeadings: true,
    });
    expect(docxResult.fileName).toBe('sales.docx');
    expect(docxResult.exportedSheets).toBe(1);
    expect(docxResult.exportedRows).toBe(6);
    expect(docxResult.blob.size).toBeGreaterThan(500);

    // Excel/CSV -> JSON (objects with type coercion)
    const jsonObjs = convertTabularToJson(data, 0, {
      shape: 'objects',
      firstRowAsHeader: true,
      parseTypes: true,
      trimValues: true,
      keyColumnIndex: 0,
      indent: 2,
    });
    const parsedObjs = JSON.parse(jsonObjs.jsonText) as Array<Record<string, unknown>>;
    expect(parsedObjs).toHaveLength(5);
    expect(parsedObjs[0]?.Product).toBe('Wireless Mouse');
    expect(parsedObjs[0]?.['Units Sold']).toBe(145);
    expect(parsedObjs[0]?.['In Stock']).toBe(true);

    // Keyed object JSON
    const jsonKeyed = convertTabularToJson(data, 0, {
      shape: 'keyed',
      firstRowAsHeader: true,
      parseTypes: true,
      trimValues: true,
      keyColumnIndex: 0,
      indent: 0,
    });
    const parsedKeyed = JSON.parse(jsonKeyed.jsonText) as Record<string, Record<string, unknown>>;
    expect(parsedKeyed['Mechanical Keyboard']?.Category).toBe('Accessories');

    // HTML Table with strict XSS escaping
    const xssData = unifiedFromCsvText('Name,Note\nAlice,<script>alert(1)</script>', 'xss.csv', 'csv');
    const htmlRes = convertSheetToHtmlTable(xssData.sheets[0], {
      stylePreset: 'standalone',
      firstRowAsHeader: true,
      stripedRows: true,
      responsiveWrapper: true,
      caption: 'Team <Notes>',
      accentColor: '#1e40af',
    });
    expect(htmlRes.htmlText).toContain('<!DOCTYPE html>');
    expect(htmlRes.htmlText).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(htmlRes.htmlText).not.toContain('<script>');
  });

  it('converts Word (.docx) + PNG Image into a valid multi-page PDF locally via pdf-lib', async () => {
    const docxBlob = await buildDocxBlob({
      title: 'Brief',
      blocks: [
        { type: 'heading', level: 1, text: 'Executive Summary' },
        { type: 'paragraph', text: 'Browser-local conversion preserves privacy.' },
        { type: 'table', headers: ['Metric', 'Value'], rows: [['Users', '1200']] },
      ],
    });
    const docxFile = new File([docxBlob], 'brief.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    const pngFile = new File([TINY_PNG_BYTES], 'chart.png', { type: 'image/png' });

    expect(detectQueueItemKind(docxFile)).toBe('docx');
    expect(detectQueueItemKind(pngFile)).toBe('image');

    const queue: WordOrImageQueueItem[] = [
      {
        id: '1',
        file: docxFile,
        kind: 'docx',
        name: docxFile.name,
        sizeBytes: docxFile.size,
        rotation: 0,
      },
      {
        id: '2',
        file: pngFile,
        kind: 'image',
        name: pngFile.name,
        sizeBytes: pngFile.size,
        rotation: 90,
      },
    ];

    const pdfRes = await convertWordAndImagesToPdf(queue, {
      pageSize: 'a4',
      orientation: 'portrait',
      margin: 'normal',
      imageFit: 'contain',
      fontSize: 11,
      includePageNumbers: true,
      documentTitle: 'Combined Packet',
    });

    expect(pdfRes.pageCount).toBe(2);
    expect(pdfRes.fileName).toContain('.pdf');

    const pdfBytes = await readFileAsArrayBuffer(pdfRes.blob);
    const loadedPdf = await PDFDocument.load(pdfBytes);
    expect(loadedPdf.getPageCount()).toBe(2);
  });

  it('extracts text and headings from a real PDF and exports to Word (.docx), Plain Text, and Markdown', async () => {
    const pdfDoc = await PDFDocument.create();
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const p1 = pdfDoc.addPage([600, 800]);
    p1.drawText('Annual Report 2026', { x: 50, y: 740, size: 22, font });
    p1.drawText('This report runs entirely in the browser with zero uploads.', {
      x: 50,
      y: 700,
      size: 12,
      font,
    });
    const p2 = pdfDoc.addPage([600, 800]);
    p2.drawText('Second page conclusion notes.', { x: 50, y: 740, size: 12, font });

    const pdfBytes = await pdfDoc.save();
    const extracted = await extractPdfToStructuredText(pdfBytes, 'annual-report.pdf');

    expect(extracted.totalPages).toBe(2);
    expect(extracted.extractedPageCount).toBe(2);
    expect(extracted.totalWords).toBeGreaterThan(8);

    const txt = formatExtractedPdfAsText(extracted, true);
    expect(txt).toContain('Annual Report 2026');
    expect(txt).toContain('Second page conclusion notes.');

    const md = formatExtractedPdfAsMarkdown(extracted, true);
    expect(md).toContain('## Page 1');
    expect(md).toContain('## Page 2');

    const docxOut = await exportExtractedPdfToDocx(extracted, {
      includePageHeaders: true,
      pageBreakBetweenPages: true,
      theme: 'slate',
    });
    expect(docxOut.fileName).toBe('annual-report.docx');
    const parsedDocx = await parseDocxBuffer(await readFileAsArrayBuffer(docxOut.blob), docxOut.fileName);
    expect(parsedDocx.wordCount).toBeGreaterThan(8);
  });

  it('renders all four new converter workspaces cleanly', () => {
    const excelWordTool = getToolBySlug('excel-to-word');
    const jsonHtmlTool = getToolBySlug('excel-csv-to-json-html');
    const wordPdfTool = getToolBySlug('word-images-to-pdf');
    const pdfWordTool = getToolBySlug('pdf-to-word-text');

    expect(excelWordTool).toBeDefined();
    expect(jsonHtmlTool).toBeDefined();
    expect(wordPdfTool).toBeDefined();
    expect(pdfWordTool).toBeDefined();

    const renderWithProviders = (ui: ReactNode) =>
      render(
        <MemoryRouter>
          <ToastProvider>{ui}</ToastProvider>
        </MemoryRouter>,
      );

    if (excelWordTool) {
      renderWithProviders(<ExcelToWordTool tool={excelWordTool} />);
      fireEvent.click(screen.getByRole('button', { name: /Load Sample Sheet/i }));
      expect(screen.getByRole('button', { name: /Download Word \(\.docx\)/i })).toBeInTheDocument();
      cleanup();
    }

    if (jsonHtmlTool) {
      renderWithProviders(<ExcelCsvToJsonHtmlTool tool={jsonHtmlTool} />);
      expect(screen.getByLabelText('Generated JSON output')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /HTML Table/i }));
      expect(screen.getByRole('button', { name: /Download \.html/i })).toBeInTheDocument();
      cleanup();
    }

    if (wordPdfTool) {
      renderWithProviders(<WordImagesToPdfTool tool={wordPdfTool} />);
      expect(screen.getByRole('button', { name: /Convert & Download PDF/i })).toBeDisabled();
      cleanup();
    }

    if (pdfWordTool) {
      renderWithProviders(<PdfToWordTextTool tool={pdfWordTool} />);
      expect(screen.getByRole('button', { name: /Choose PDF File/i })).toBeInTheDocument();
      cleanup();
    }
  });
});
