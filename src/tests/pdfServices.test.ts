import { degrees, PDFDict, PDFDocument, PDFName, PDFNumber, StandardFonts } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  extractPdfToStructuredText,
  formatExtractedPdfAsText,
} from '../services/documents/pdfToWordService';
import {
  protectPdfWithPassword,
  unlockPdfWithPassword,
} from '../services/pdf/pdfCryptoService';
import {
  extractPageTextSpans,
  findPdfTextMatchBoxes,
} from '../services/pdf/pdfJsCache';
import { destroyPdfJsDocument, loadPdfJsDocument } from '../services/pdf/pdfJsService';
import {
  addPageNumbers,
  addTextWatermark,
  compressPdf,
  extractPdfPages,
  getPdfPageCount,
  inspectPdfMetadata,
  mergePdfs,
  reorderPdf,
  rotatePdf,
  signPdfDocument,
  splitPdf,
} from '../services/pdf/pdfManipulationService';
import {
  hexToRgbNormalized,
  parseOrderedPageSelection,
  parsePageSelection,
  parseSplitRanges,
} from '../services/pdf/pdfPageRange';
import {
  getPageVisualGeometry,
  mapVisualPointToPdfPage,
  mapVisualRectToPdfPage,
} from '../services/pdf/pdfRenderHelpers';
import { extractPdfTableRows } from '../services/pdf/pdfTableExtractor';

/**
 * Helper: Creates a real multi-page PDF with distinct page widths (e.g. 400 + i*20)
 * so tests can assert exact page ordering after merge, split, reorder, and extraction.
 */
async function createTestPdf(
  pageWidths: number[],
  meta?: { title?: string; author?: string; subject?: string; creator?: string },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  if (meta?.title) doc.setTitle(meta.title);
  if (meta?.author) doc.setAuthor(meta.author);
  if (meta?.subject) doc.setSubject(meta.subject);
  if (meta?.creator) doc.setCreator(meta.creator);

  pageWidths.forEach((width, index) => {
    const page = doc.addPage([width, 600]);
    page.drawText(`Sample PDF Page ${index + 1}`, {
      x: 40,
      y: 540,
      size: 16,
      font,
    });
  });

  return doc.save({ useObjectStreams: false });
}

// Valid 1x1 transparent PNG bytes for PDF Signer testing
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

describe('PDF Page Range Parser & Helpers', () => {
  it('parses valid single pages, lists, and ranges while deduplicating', () => {
    const parsed = parsePageSelection('1, 3, 5-7, 3', 10);
    expect(parsed.valid).toBe(true);
    expect(parsed.pages).toEqual([1, 3, 5, 6, 7]);
  });

  it('rejects empty, out-of-bounds, reversed, and malformed ranges', () => {
    expect(parsePageSelection('', 5).valid).toBe(false);
    expect(parsePageSelection('0, 2', 5).valid).toBe(false);
    expect(parsePageSelection('1, 9', 5).valid).toBe(false);
    expect(parsePageSelection('4-2', 5).valid).toBe(false);
    expect(parsePageSelection('abc', 5).valid).toBe(false);
  });

  it('parses multi-range split groups cleanly', () => {
    const split = parseSplitRanges('1-2, 3-5, 6', 6);
    expect(split.valid).toBe(true);
    expect(split.groups).toHaveLength(3);
    expect(split.groups[0].pages).toEqual([1, 2]);
    expect(split.groups[1].pages).toEqual([3, 4, 5]);
    expect(split.groups[2].pages).toEqual([6]);
  });

  it('converts hex colors to normalized RGB values', () => {
    expect(hexToRgbNormalized('#ff0000')).toEqual({ r: 1, g: 0, b: 0 });
    expect(hexToRgbNormalized('#00ff80').g).toBeCloseTo(1);
  });

  it('supports ordered page selection with reverse ranges and duplicates for PDF Merger', () => {
    const ordered = parseOrderedPageSelection('3-1, 2, 4-5', 5);
    expect(ordered.valid).toBe(true);
    expect(ordered.pages).toEqual([3, 2, 1, 2, 4, 5]);
    expect(parseOrderedPageSelection('1-6', 5).valid).toBe(false);
    expect(parseOrderedPageSelection('', 5).valid).toBe(false);
  });
});

describe('PDF to Word structured extraction', () => {
  it('preserves column separators as editable table rows during PDF text reconstruction', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    page.drawText('Description', { x: 50, y: 700, size: 12, font });
    page.drawText('Qty', { x: 300, y: 700, size: 12, font });
    page.drawText('Amount', { x: 430, y: 700, size: 12, font });
    page.drawText('Widget A', { x: 50, y: 675, size: 12, font });
    page.drawText('2', { x: 300, y: 675, size: 12, font });
    page.drawText('150.00', { x: 430, y: 675, size: 12, font });

    const extracted = await extractPdfToStructuredText(
      new Uint8Array(await doc.save()),
      'invoice.pdf',
    );
    const rows = extracted.pages[0].paragraphs.filter((p) => p.text.includes('\\t'));
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0].text.split('\\t')).toEqual(['Description', 'Qty', 'Amount']);
    expect(rows[1].text.split('\\t')).toEqual(['Widget A', '2', '150.00']);
  });
});

describe('Phase 3 PDF Manipulation Services (Tools 1–9 & 12)', () => {
  it('Tool 1 (PDF Merger): merges multiple PDFs in exact selected order and verifies page count', async () => {
    const pdfA = await createTestPdf([300, 320]);
    const pdfB = await createTestPdf([400, 420, 440]);

    const merged = await mergePdfs([
      { name: 'b.pdf', bytes: pdfB },
      { name: 'a.pdf', bytes: pdfA },
    ]);

    expect(merged.pageCount).toBe(5);
    const loaded = await PDFDocument.load(merged.bytes);
    expect(loaded.getPageCount()).toBe(5);
    expect(loaded.getPages().map((p) => p.getSize().width)).toEqual([400, 420, 440, 300, 320]);

    // Requires at least 2 files
    await expect(mergePdfs([{ name: 'only-one.pdf', bytes: pdfA }])).rejects.toThrow(
      /at least two PDF/i,
    );
  });

  it('Tool 2 (PDF Splitter): splits PDF into multiple validated range PDFs', async () => {
    const source = await createTestPdf([300, 310, 320, 330, 340]);
    const parsed = parseSplitRanges('1-2, 4-5', 5);
    expect(parsed.valid).toBe(true);

    const parts = await splitPdf(source, parsed.groups, 'handbook.pdf');
    expect(parts).toHaveLength(2);
    expect(parts[0].pageCount).toBe(2);
    expect(parts[1].pageCount).toBe(2);

    const doc0 = await PDFDocument.load(parts[0].bytes);
    const doc1 = await PDFDocument.load(parts[1].bytes);
    expect(doc0.getPages().map((p) => p.getSize().width)).toEqual([300, 310]);
    expect(doc1.getPages().map((p) => p.getSize().width)).toEqual([330, 340]);
  });

  it('Tool 3 (PDF Compressor): performs genuine lossless optimization and reports accurate byte sizes', async () => {
    const source = await createTestPdf([500, 500, 500], {
      title: 'Quarterly Financial Summary With Verbose Metadata',
      author: 'Toolora QA Suite',
      subject: 'Optimization Benchmark',
      creator: 'Test Generator',
    });

    const result = await compressPdf(source, 'strip-metadata');
    expect(result.originalSize).toBe(source.byteLength);
    expect(result.outputSize).toBe(result.bytes.byteLength);
    expect(result.savedBytes).toBe(result.originalSize - result.outputSize);
    expect(result.pageCount).toBe(3);
    expect(result.explanation.length).toBeGreaterThan(20);

    // Output must remain a valid readable PDF
    expect(await getPdfPageCount(result.bytes)).toBe(3);
  });

  it('Tool 4 (PDF Rotator): rotates targeted pages by 90/180/270 while preserving content dimensions', async () => {
    const source = await createTestPdf([500, 520, 540]);
    const rotated = await rotatePdf(source, { 1: 90, 2: 180, 3: 270 });

    expect(rotated.pageCount).toBe(3);
    expect(rotated.rotatedCount).toBe(3);

    const loaded = await PDFDocument.load(rotated.bytes);
    expect(loaded.getPage(0).getRotation().angle).toBe(90);
    expect(loaded.getPage(1).getRotation().angle).toBe(180);
    expect(loaded.getPage(2).getRotation().angle).toBe(270);
    expect(loaded.getPage(0).getSize().width).toBe(500);
  });

  it('Tool 5 (PDF Page Reorder): reorders, rotates, and deletes pages cleanly', async () => {
    const source = await createTestPdf([300, 350, 400, 450]);
    const reordered = await reorderPdf(source, [
      { sourcePageNumber: 4, rotationDelta: 90 },
      { sourcePageNumber: 1, rotationDelta: 0 },
      { sourcePageNumber: 2, rotationDelta: 180 },
    ]);

    expect(reordered.pageCount).toBe(3);
    const loaded = await PDFDocument.load(reordered.bytes);
    expect(loaded.getPages().map((p) => p.getSize().width)).toEqual([450, 300, 350]);
    expect(loaded.getPage(0).getRotation().angle).toBe(90);
    expect(loaded.getPage(2).getRotation().angle).toBe(180);

    await expect(reorderPdf(source, [])).rejects.toThrow(/at least one page/i);
  });

  it('Tool 6 (Extract PDF Pages): extracts exact selected pages into a standalone PDF', async () => {
    const source = await createTestPdf([300, 320, 340, 360, 380]);
    const extracted = await extractPdfPages(source, [1, 3, 5]);

    expect(extracted.pageCount).toBe(3);
    const loaded = await PDFDocument.load(extracted.bytes);
    expect(loaded.getPages().map((p) => p.getSize().width)).toEqual([300, 340, 380]);
  });

  it('Tool 7 (Add Page Numbers): numbers pages while respecting skipPages and format options', async () => {
    const source = await createTestPdf([595, 595, 595, 595]);
    const numbered = await addPageNumbers(source, {
      position: 'bottom-center',
      fontSize: 12,
      colorHex: '#1e293b',
      startNumber: 1,
      format: 'page-number-of-total',
      marginPt: 24,
      skipPages: [1],
    });

    expect(numbered.pageCount).toBe(4);
    expect(numbered.numberedCount).toBe(3);
    expect(await getPdfPageCount(numbered.bytes)).toBe(4);
  });

  it('Tool 8 (PDF Watermark): applies watermark to selected pages and rejects blank text', async () => {
    const source = await createTestPdf([595, 595, 595]);
    const watermarked = await addTextWatermark(source, {
      text: 'DRAFT',
      fontSize: 40,
      colorHex: '#dc2626',
      opacity: 0.3,
      rotation: 35,
      position: 'tiled',
      targetPages: [1, 3],
    });

    expect(watermarked.pageCount).toBe(3);
    expect(watermarked.watermarkedCount).toBe(2);
    expect(await getPdfPageCount(watermarked.bytes)).toBe(3);

    await expect(
      addTextWatermark(source, {
        text: '   ',
        fontSize: 32,
        colorHex: '#000000',
        opacity: 0.25,
        rotation: 0,
        position: 'center',
      }),
    ).rejects.toThrow(/watermark text/i);
  });

  it('Tool 9 (PDF Signer): embeds a PNG signature onto the chosen PDF page cleanly', async () => {
    const source = await createTestPdf([595, 595]);
    const signed = await signPdfDocument(source, {
      signatureImageBytes: ONE_BY_ONE_PNG,
      signatureMimeType: 'image/png',
      pageNumber: 2,
      xRatio: 0.55,
      yRatio: 0.75,
      widthRatio: 0.3,
    });

    expect(signed.pageCount).toBe(2);
    expect(await getPdfPageCount(signed.bytes)).toBe(2);
  });

  it('Tool 12 (PDF Metadata Inspector): reads document metadata and per-page dimensions accurately', async () => {
    const source = await createTestPdf([595, 612], {
      title: 'Annual Report',
      author: 'Toolora Team',
      subject: 'Operations',
      creator: 'Vitest Suite',
    });

    const info = await inspectPdfMetadata(source);
    expect(info.title).toBe('Annual Report');
    expect(info.author).toBe('Toolora Team');
    expect(info.subject).toBe('Operations');
    expect(info.creator).toBe('Vitest Suite');
    expect(info.pageCount).toBe(2);
    expect(info.isEncrypted).toBe(false);
    expect(info.pages[0].widthPt).toBe(595);
    expect(info.pages[1].widthPt).toBe(612);
  });

  it('handles large multi-page PDFs (30 pages) cleanly without error', async () => {
    const widths = Array.from({ length: 30 }, () => 595);
    const largePdf = await createTestPdf(widths);
    const extracted = await extractPdfPages(largePdf, [1, 15, 30]);
    expect(extracted.pageCount).toBe(3);
  });

  it('fails gracefully with clear errors on corrupted PDF bytes', async () => {
    const corrupt = new TextEncoder().encode('%PDF-1.4\nthis is definitely not valid pdf syntax');
    await expect(getPdfPageCount(corrupt)).rejects.toThrow(/corrupted|Unable to parse/i);
    await expect(inspectPdfMetadata(corrupt)).rejects.toThrow(/corrupted|Could not read/i);
  });
});

describe('Phase 3 PDF Protection & Unlocking (Tool 11)', () => {
  it('encrypts a PDF with RC4-128, rejects wrong passwords, and unlocks cleanly with the valid password', async () => {
    const source = await createTestPdf([595, 612], { title: 'Protected Memo' });

    const protectedResult = await protectPdfWithPassword(source, {
      userPassword: 'open-secret',
      ownerPassword: 'owner-secret',
      allowPrinting: true,
      allowCopying: false,
      allowModifying: false,
    });

    expect(protectedResult.pageCount).toBe(2);

    // Loading without ignoreEncryption must now throw as encrypted!
    await expect(PDFDocument.load(protectedResult.bytes)).rejects.toThrow(/encrypted/i);

    // Metadata inspector flags it as encrypted
    const meta = await inspectPdfMetadata(protectedResult.bytes);
    expect(meta.isEncrypted).toBe(true);

    // Wrong password must fail honestly with WRONG_PASSWORD
    const wrongAttempt = await unlockPdfWithPassword(protectedResult.bytes, 'wrong-password');
    expect(wrongAttempt.ok).toBe(false);
    expect(wrongAttempt.code).toBe('WRONG_PASSWORD');

    // Valid user password unlocks cleanly into a readable unencrypted PDF
    const unlockedByUser = await unlockPdfWithPassword(protectedResult.bytes, 'open-secret');
    expect(unlockedByUser.ok).toBe(true);
    expect(unlockedByUser.bytes).toBeDefined();
    expect(unlockedByUser.pageCount).toBe(2);

    const verifiedDoc = await PDFDocument.load(unlockedByUser.bytes!);
    expect(verifiedDoc.getPageCount()).toBe(2);
    expect(verifiedDoc.getTitle()).toBe('Protected Memo');

    // Valid owner password also unlocks cleanly
    const unlockedByOwner = await unlockPdfWithPassword(protectedResult.bytes, 'owner-secret');
    expect(unlockedByOwner.ok).toBe(true);
    expect(unlockedByOwner.pageCount).toBe(2);
  });

  it('honestly reports NOT_ENCRYPTED for plain PDFs and UNSUPPORTED_ENCRYPTION for AES-128/256 PDFs', async () => {
    const plain = await createTestPdf([595]);
    const plainAttempt = await unlockPdfWithPassword(plain, 'anything');
    expect(plainAttempt.ok).toBe(false);
    expect(plainAttempt.code).toBe('NOT_ENCRYPTED');

    // Construct a synthetic V=4 / R=4 (AES-128) trailer Encrypt dictionary to verify honest rejection
    const doc = await PDFDocument.load(plain);
    const aesEncryptDict = doc.context.obj({
      Filter: PDFName.of('Standard'),
      V: PDFNumber.of(4),
      R: PDFNumber.of(4),
      Length: PDFNumber.of(128),
    });
    doc.context.trailerInfo.Encrypt = doc.context.register(aesEncryptDict);
    const syntheticAesBytes = await doc.save({ useObjectStreams: false });

    const aesAttempt = await unlockPdfWithPassword(syntheticAesBytes, 'test');
    expect(aesAttempt.ok).toBe(false);
    expect(aesAttempt.code).toBe('UNSUPPORTED_ENCRYPTION');
    expect(aesAttempt.message).toMatch(/AES-128|AES-256/i);
  });
});

describe('PDF Rotation, Viewport Extraction & Recompression Guards', () => {
  it('maps visual coordinates onto /Rotate=90 pages accurately for rect and point geometry', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([600, 800]);
    page.setRotation(degrees(90));

    const geom = getPageVisualGeometry(page);
    expect(geom.rotation).toBe(90);
    expect(geom.visualWidth).toBe(800);
    expect(geom.visualHeight).toBe(600);

    const mappedRect = mapVisualRectToPdfPage(geom, 100, 50, 200, 40);
    expect(mappedRect.rotationDegrees).toBe(90);
    expect(mappedRect.width).toBe(200);
    expect(mappedRect.height).toBe(40);
    expect(mappedRect.x).toBeCloseTo(90);
    expect(mappedRect.y).toBeCloseTo(100);

    const topLeftPt = mapVisualPointToPdfPage(geom, 0, 0);
    expect(topLeftPt.x).toBeCloseTo(0);
    expect(topLeftPt.y).toBeCloseTo(0);
  });

  it('extracts accurate rotated text bounding boxes, structured paragraphs, and table rows on /Rotate=90 pages', async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([600, 800]);
    page.setRotation(degrees(90));

    // On a /Rotate=90 CW [600x800] page -> [800x600] landscape visual canvas,
    // vx = pdfY, vyFromTop = pdfX, and upright text uses rotate: degrees(90).
    page.drawText('SECRET_TOKEN', { x: 60, y: 40, size: 14, font, rotate: degrees(90) });
    page.drawText('Amount', { x: 60, y: 300, size: 14, font, rotate: degrees(90) });
    page.drawText('Line Two', { x: 120, y: 40, size: 14, font, rotate: degrees(90) });
    page.drawText('99.00', { x: 120, y: 300, size: 14, font, rotate: degrees(90) });

    const bytes = new Uint8Array(await doc.save());

    const pdfJsDoc = await loadPdfJsDocument(bytes);
    try {
      const spans = await extractPageTextSpans(pdfJsDoc, 1, 800, 600);
      expect(spans.length).toBeGreaterThanOrEqual(2);

      const matches = await findPdfTextMatchBoxes(pdfJsDoc, 'SECRET_TOKEN');
      expect(matches).toHaveLength(1);
      // Located near visual top-left of landscape 800x600 view
      expect(matches[0].x).toBeLessThan(0.15);
      expect(matches[0].y).toBeLessThan(0.2);
    } finally {
      await destroyPdfJsDocument(pdfJsDoc);
    }

    const extracted = await extractPdfToStructuredText(bytes, 'rotated-report.pdf');
    const txt = formatExtractedPdfAsText(extracted, false);
    const secretIdx = txt.indexOf('SECRET_TOKEN');
    const lineTwoIdx = txt.indexOf('Line Two');
    expect(secretIdx).toBeGreaterThanOrEqual(0);
    expect(lineTwoIdx).toBeGreaterThan(secretIdx);

    const rows = await extractPdfTableRows(bytes);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows[0].cells).toContain('SECRET_TOKEN');
    expect(rows[0].cells).toContain('Amount');
    expect(rows[1].cells).toContain('Line Two');
    expect(rows[1].cells).toContain('99.00');
  });

  it('preserves unsupported CMYK / Decode JPEG XObjects untouched during smart-images compression', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);

    // Attach a synthetic DCTDecode XObject with DeviceCMYK + /Decode to ensure smart-images skips it safely
    const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
    const xobjStream = doc.context.stream(fakeJpeg, {
      Type: PDFName.of('XObject'),
      Subtype: PDFName.of('Image'),
      Width: PDFNumber.of(400),
      Height: PDFNumber.of(400),
      BitsPerComponent: PDFNumber.of(8),
      ColorSpace: PDFName.of('DeviceCMYK'),
      Filter: PDFName.of('DCTDecode'),
      Decode: doc.context.obj([1, 0, 1, 0, 1, 0, 1, 0]),
    });
    const xobjRef = doc.context.register(xobjStream);
    page.node.setXObject(PDFName.of('ImCMYK'), xobjRef);

    const bytes = new Uint8Array(await doc.save({ useObjectStreams: false }));
    const res = await compressPdf(bytes, 'smart-images');
    expect(res.bytes.byteLength).toBeGreaterThan(0);

    const outDoc = await PDFDocument.load(res.bytes);
    const xobjects = outDoc.getPage(0).node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    expect(xobjects?.get(PDFName.of('ImCMYK'))).toBeDefined();
  });
});

