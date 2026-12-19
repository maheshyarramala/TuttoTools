import { PDFDict, PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { protectPdfWithPassword } from '../services/pdf/pdfCryptoService';
import { SINGLE_PDF_VALIDATION } from '../services/pdf/pdfValidationPreset';
import {
  exportPdfStudioDocument,
  getPdfVisualDiffScale,
  PDF_VISUAL_DIFF_MAX_PIXELS,
  extractPdfText,
  inspectPdfStudioFormFields,
  parsePdfPageSelection,
} from '../services/pdf/pdfStudioService';
import { validateFiles } from '../services/fileValidationService';

const ONE_BY_ONE_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41,
  0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00,
  0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

async function createStudioPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  const firstPage = document.addPage([300, 400]);
  const secondPage = document.addPage([320, 500]);
  firstPage.drawText('Local studio page one', { x: 30, y: 350, size: 14, font });
  secondPage.drawText('Local studio page two', { x: 30, y: 450, size: 14, font });
  const form = document.getForm();
  form.createTextField('customer.name').addToPage(firstPage, { x: 30, y: 300, width: 180, height: 24 });
  form.createCheckBox('customer.confirmed').addToPage(firstPage, { x: 30, y: 260, width: 16, height: 16 });
  document.setTitle('Studio source');
  return document.save({ useObjectStreams: false });
}

describe('PDF visual comparison memory bounds', () => {
  it('scales wide pages to the configured width cap', () => {
    const scale = getPdfVisualDiffScale(2400, 1600);
    expect(scale).toBeCloseTo(640 / 2400, 6);
    expect(2400 * scale).toBeLessThanOrEqual(640);
  });

  it('scales extremely tall pages to stay within the pixel budget', () => {
    const width = 1000;
    const height = 10000;
    const scale = getPdfVisualDiffScale(width, height);
    expect(width * height * scale * scale).toBeLessThanOrEqual(PDF_VISUAL_DIFF_MAX_PIXELS);
  });

  it('keeps an exact pixel-budget boundary safely below the limit', () => {
    const width = 2000;
    const height = 2000;
    const scale = getPdfVisualDiffScale(width, height);
    const outputPixels = width * height * scale * scale;

    expect(outputPixels).toBeLessThan(PDF_VISUAL_DIFF_MAX_PIXELS);
    expect(Math.ceil(width * scale) * Math.ceil(height * scale))
      .toBeLessThanOrEqual(PDF_VISUAL_DIFF_MAX_PIXELS);
  });

  it('rejects invalid page dimensions before canvas allocation', () => {
    expect(() => getPdfVisualDiffScale(0, 100)).toThrow(/positive finite/i);
    expect(() => getPdfVisualDiffScale(100, Number.POSITIVE_INFINITY)).toThrow(/positive finite/i);
  });
});

describe('Advanced PDF Studio services', () => {
  it('parses page numbers and inclusive ranges, preserving order and removing duplicates', () => {
    expect(parsePdfPageSelection('3, 1-2, 2, 5-6', 8)).toEqual([3, 1, 2, 5, 6]);
    expect(parsePdfPageSelection(' 4 ', 4)).toEqual([4]);
  });

  it('rejects malformed, reversed, out-of-bounds and excessive page selections', () => {
    expect(() => parsePdfPageSelection('', 5)).toThrow(/enter at least one/i);
    expect(() => parsePdfPageSelection('1, two', 5)).toThrow(/page numbers and ranges/i);
    expect(() => parsePdfPageSelection('4-2', 5)).toThrow(/invalid/i);
    expect(() => parsePdfPageSelection('1-6', 5)).toThrow(/invalid/i);
    expect(() => parsePdfPageSelection('1-501', 501)).toThrow(/up to 500/i);
  });
  it('detects AcroForm fields and exports a new multipage copy with metadata, form values, crop and page annotations', async () => {
    const source = await createStudioPdf();
    const fields = await inspectPdfStudioFormFields(source);
    expect(fields.map(({ name, type }) => [name, type])).toEqual([
      ['customer.name', 'text'],
      ['customer.confirmed', 'checkbox'],
    ]);

    const output = await exportPdfStudioDocument(source, {
      metadata: {
        title: 'Edited title',
        author: 'Toolora test',
        keywords: 'private, local',
      },
      formValues: {
        'customer.name': 'Ada Lovelace',
        'customer.confirmed': 'true',
      },
      annotationLayers: [
        { pageNumber: 1, png: ONE_BY_ONE_PNG },
        { pageNumber: 2, png: ONE_BY_ONE_PNG },
      ],
      crop: {
        pageNumber: 2,
        leftPercent: 10,
        topPercent: 20,
        widthPercent: 50,
        heightPercent: 60,
      },
    });

    const edited = await PDFDocument.load(output);
    expect(edited.getPageCount()).toBe(2);
    expect(edited.getTitle()).toBe('Edited title');
    expect(edited.getAuthor()).toBe('Toolora test');
    expect(edited.getPages()[1].getCropBox().width).toBeCloseTo(160);
    expect(edited.getPages()[1].getCropBox().height).toBeCloseTo(300);
    for (const page of edited.getPages()) {
      expect(page.node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length).toBeGreaterThan(0);
    }
    const editedForm = edited.getForm();
    expect(editedForm.getTextField('customer.name').getText()).toBe('Ada Lovelace');
    expect(editedForm.getCheckBox('customer.confirmed').isChecked()).toBe(true);
    expect(source).not.toEqual(output);
  });

  it('extracts selectable text from each page of a multipage PDF', async () => {
    const text = await extractPdfText(await createStudioPdf());
    expect(text).toContain('Local studio page one');
    expect(text).toContain('Local studio page two');
  });

  it('rejects invalid and encrypted PDFs with explicit errors', async () => {
    await expect(exportPdfStudioDocument(new Uint8Array([0x00, 0x01]), {})).rejects.toThrow(/parse this PDF/i);

    const encrypted = await protectPdfWithPassword(await createStudioPdf(), {
      userPassword: 'local-password',
      ownerPassword: 'owner-password',
      allowPrinting: true,
      allowCopying: false,
      allowModifying: false,
    });
    await expect(exportPdfStudioDocument(encrypted.bytes, {})).rejects.toThrow(/encrypted/i);
  });

  it('honors cancellation and the existing 50 MB file validation limit', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(exportPdfStudioDocument(await createStudioPdf(), {}, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });

    const oversized = new File(
      [new Uint8Array(SINGLE_PDF_VALIDATION.maxFileSizeBytes! + 1)],
      'large.pdf',
      { type: 'application/pdf' },
    );
    const validation = await validateFiles([oversized], [], SINGLE_PDF_VALIDATION);
    expect(validation.accepted).toHaveLength(0);
    expect(validation.errors.length).toBeGreaterThan(0);
  });

  it('crops /Rotate=90 pages accurately in visual space and handles non-Latin Unicode text without crashing', async () => {
    const { degrees: pdfDegrees } = await import('pdf-lib');
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    page.setRotation(pdfDegrees(90));
    const rotatedBytes = new Uint8Array(await doc.save());

    const output = await exportPdfStudioDocument(rotatedBytes, {
      crop: {
        pageNumber: 1,
        leftPercent: 10,
        topPercent: 20,
        widthPercent: 50,
        heightPercent: 50,
      },
      annotations: [
        {
          id: 't1',
          kind: 'text',
          pageNumber: 1,
          x: 0.1,
          y: 0.1,
          text: 'Hello नमस्ते 🎉',
          fontSize: 16,
          colorHex: '#1e293b',
        },
        {
          id: 'h1',
          kind: 'highlight',
          pageNumber: 1,
          x: 0.1,
          y: 0.2,
          width: 0.3,
          height: 0.05,
          colorHex: '#facc15',
          opacity: 0.4,
        },
      ],
      watermark: {
        enabled: true,
        text: 'गोपनीय',
        opacity: 0.2,
        fontSize: 32,
        colorHex: '#dc2626',
        rotationDeg: 30,
        position: 'center',
      },
      headerFooter: {
        enabled: true,
        headerText: 'Page {page} · नमस्ते',
        footerText: 'Total {total}',
        fontSize: 10,
        colorHex: '#334155',
      },
      stickyNotes: [
        {
          id: 'n1',
          pageNumber: 1,
          xPercent: 20,
          yPercent: 20,
          author: 'Reviewer',
          comment: 'Review नमस्ते',
          colorHex: '#fef08a',
        },
      ],
    });

    const edited = await PDFDocument.load(output);
    const cropBox = edited.getPage(0).getCropBox();
    // On a [600x800] page rotated 90° CW -> visual [800x600]:
    // 50% visual width = 400pt along PDF Y; 50% visual height = 300pt along PDF X
    expect(cropBox.x).toBeCloseTo(120);
    expect(cropBox.y).toBeCloseTo(80);
    expect(cropBox.width).toBeCloseTo(300);
    expect(cropBox.height).toBeCloseTo(400);
  });
});
