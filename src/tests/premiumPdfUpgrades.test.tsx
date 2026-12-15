import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { degrees, PDFDocument, StandardFonts } from 'pdf-lib';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  convertWordAndImagesToPdf,
  type WordOrImageQueueItem,
} from '../services/documents/wordImagesToPdfService';
import { computeBookletImposition, createPdfBooklet } from '../services/pdf/pdfBookletService';
import {
  evaluatePasswordStrength,
  generateStrongPassword,
  inspectPdfSecurity,
  protectPdfWithPassword,
  unlockPdfWithPassword,
} from '../services/pdf/pdfCryptoService';
import {
  addImageWatermark,
  addPageNumbers,
  addTextWatermark,
  compressPdf,
  inspectPdfMetadata,
  mergePdfs,
  signPdfDocumentMulti,
  splitPdfByMaxSize,
  updatePdfMetadata,
} from '../services/pdf/pdfManipulationService';
import {
  formatBatesNumber,
  getPageVisualGeometry,
  isWinAnsiEncodable,
  mapVisualRectToPdfPage,
  toRomanNumeral,
} from '../services/pdf/pdfRenderHelpers';
import {
  pdfTableRowsToJson,
  pdfTableRowsToMarkdown,
  pdfTableRowsToTsv,
  pdfTableRowsToXlsxBytes,
} from '../services/pdf/pdfTableExtractor';
import PdfSplitterTool from '../tools/pdf/PdfSplitterTool';

vi.mock('../services/pdf/pdfJsService', () => ({
  ensurePdfJsWorker: vi.fn(),
  destroyPdfJsDocument: vi.fn(async () => {}),
  loadPdfJsDocument: vi.fn(async () => ({
    numPages: 3,
    getPage: vi.fn(async () => ({
      getViewport: () => ({ width: 200, height: 280, transform: [1, 0, 0, -1, 0, 280] }),
      getTextContent: async () => ({ items: [] }),
      render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
      cleanup: vi.fn(),
    })),
    getOutline: vi.fn(async () => null),
    destroy: vi.fn(async () => {}),
  })),
  renderPdfPageToCanvas: vi.fn(async () => ({ width: 200, height: 280 })),
  renderPdfPageToDataUrl: vi.fn(async () => 'data:image/png;base64,AAAA'),
  renderPdfPageToBlob: vi.fn(async () => ({
    blob: new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }),
    width: 200,
    height: 280,
  })),
  searchPdfDocumentText: vi.fn(async () => []),
  yieldToMainThread: vi.fn(async () => {}),
}));

const TINY_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

async function createSamplePdf(pageCount = 3, rotateDeg = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pageCount; i += 1) {
    const page = doc.addPage([595, 842]);
    if (rotateDeg) {
      page.setRotation(degrees(rotateDeg));
    }
    page.drawText(`Sample page ${i} content`, { x: 48, y: 760, size: 16, font });
  }
  return new Uint8Array(await doc.save());
}

describe('Premium PDF Upgrades (Phases 1–3)', () => {
  afterEach(() => {
    cleanup();
  });

  it('encrypts and unlocks PDFs with AES-256 (V=5/R=6) and AES-128 (V=4/R=4)', async () => {
    const sample = await createSamplePdf(2);

    const aes256 = await protectPdfWithPassword(sample, {
      userPassword: 'Vault-Password-2026!',
      ownerPassword: 'Owner-Secret-2026!',
      encryption: 'aes-256',
      allowPrinting: true,
      allowCopying: false,
      allowModifying: false,
    });
    expect(aes256.encryption).toBe('aes-256');
    const sec256 = await inspectPdfSecurity(aes256.bytes);
    expect(sec256.isEncrypted).toBe(true);
    expect(sec256.encryptionAlgorithm).toBe('aes-256');

    const wrongRes = await unlockPdfWithPassword(aes256.bytes, 'wrong-pass');
    expect(wrongRes.ok).toBe(false);
    if (!wrongRes.ok) {
      expect(wrongRes.code).toBe('WRONG_PASSWORD');
    }
    const unlocked256 = await unlockPdfWithPassword(aes256.bytes, 'Vault-Password-2026!');
    expect(unlocked256.ok).toBe(true);
    if (unlocked256.ok && unlocked256.bytes) {
      expect(unlocked256.pageCount).toBe(2);
      const loaded256 = await PDFDocument.load(unlocked256.bytes);
      expect(loaded256.getPageCount()).toBe(2);
    }

    const aes128 = await protectPdfWithPassword(sample, {
      userPassword: 'Aes128-Pass!',
      encryption: 'aes-128',
    });
    expect(aes128.encryption).toBe('aes-128');
    expect((await inspectPdfSecurity(aes128.bytes)).encryptionAlgorithm).toBe('aes-128');
    const unlocked128 = await unlockPdfWithPassword(aes128.bytes, 'Aes128-Pass!');
    expect(unlocked128.ok).toBe(true);
    if (unlocked128.ok) {
      expect(unlocked128.pageCount).toBe(2);
    }

    expect(evaluatePasswordStrength('abc').label).toBe('Weak');
    const generated = generateStrongPassword(16);
    expect(generated.length).toBe(16);
    expect(evaluatePasswordStrength(generated).score).toBeGreaterThanOrEqual(3);
  });

  it('handles Unicode watermarks, Roman/Bates page numbers, and rotated page geometry safely', async () => {
    expect(isWinAnsiEncodable('Hello World 123')).toBe(true);
    expect(isWinAnsiEncodable('गोपनीय ₹100')).toBe(false);
    expect(toRomanNumeral(4)).toBe('IV');
    expect(toRomanNumeral(14, true)).toBe('xiv');
    expect(formatBatesNumber(7, 'CASE-', '-EX', 5)).toBe('CASE-00007-EX');

    const rotatedPdf = await createSamplePdf(2, 90);
    const loaded = await PDFDocument.load(rotatedPdf);
    const geom = getPageVisualGeometry(loaded.getPage(0));
    expect(geom.rotation).toBe(90);
    expect(geom.visualWidth).toBe(842);
    expect(geom.visualHeight).toBe(595);

    const mapped = mapVisualRectToPdfPage(geom, 50, 40, 120, 60);
    expect(mapped.rotationDegrees).toBe(270);
    expect(mapped.width).toBe(120);
    expect(mapped.height).toBe(60);

    const watermarked = await addTextWatermark(rotatedPdf, {
      text: 'गोपनीय ₹ CONFIDENTIAL',
      opacity: 0.25,
      fontSize: 36,
      rotation: 35,
      colorHex: '#dc2626',
      position: 'center',
      targetPages: [1, 2],
    });
    expect((await PDFDocument.load(watermarked.bytes)).getPageCount()).toBe(2);

    const logoWatermarked = await addImageWatermark(rotatedPdf, {
      imageBytes: TINY_PNG_BYTES,
      imageMimeType: 'image/png',
      widthRatio: 0.25,
      opacity: 0.3,
      rotation: 0,
      position: 'bottom-right',
    });
    expect((await PDFDocument.load(logoWatermarked.bytes)).getPageCount()).toBe(2);

    const bates = await addPageNumbers(rotatedPdf, {
      position: 'bottom-right',
      fontSize: 11,
      colorHex: '#1e293b',
      startNumber: 1,
      marginPt: 24,
      format: 'bates',
      batesPrefix: 'DOC-',
      batesDigits: 4,
      fontFamily: 'courier',
      bold: true,
      mirrorEvenPages: true,
      backgroundPill: true,
    });
    expect(bates.pageCount).toBe(2);

    const roman = await addPageNumbers(rotatedPdf, {
      position: 'bottom-center',
      fontSize: 11,
      colorHex: '#1e293b',
      marginPt: 24,
      format: 'roman-lower',
      startNumber: 1,
    });
    expect(roman.pageCount).toBe(2);
  });

  it('merges PDFs with per-file page ranges, normalization, duplex padding, and bookmarks', async () => {
    const pdfA = await createSamplePdf(3);
    const pdfB = await createSamplePdf(2);

    const merged = await mergePdfs(
      [
        { name: 'Intro.pdf', bytes: pdfA, pageNumbers: [1] }, // 1 page (odd) -> padded to 2!
        { name: 'Appendix.pdf', bytes: pdfB, pageNumbers: [1, 2] }, // 2 pages
      ],
      undefined,
      undefined,
      {
        normalizePageSize: 'a4',
        padOddFilesToEven: true,
        addBookmarksFromFilenames: true,
      },
    );

    expect(merged.pageCount).toBe(4);
    const loaded = await PDFDocument.load(merged.bytes);
    expect(loaded.getPageCount()).toBe(4);
  });

  it('supports smart-images compression, max-size split, multi-element signing, and metadata editing', async () => {
    const sample = await createSamplePdf(4);

    const compressed = await compressPdf(sample, 'smart-images', undefined, undefined, {
      grayscale: false,
    });
    expect(compressed.pageCount).toBe(4);
    expect(compressed.bytes.byteLength).toBeGreaterThan(100);

    const chunks = await splitPdfByMaxSize(sample, 10_000, 'sample.pdf');
    expect(chunks.length).toBeGreaterThanOrEqual(1);
    expect(chunks.reduce((sum, c) => sum + c.pageCount, 0)).toBe(4);

    const signed = await signPdfDocumentMulti(sample, [
      {
        kind: 'image',
        pageNumber: 1,
        imageBytes: TINY_PNG_BYTES,
        imageMimeType: 'image/png',
        xRatio: 0.55,
        yRatio: 0.75,
        widthRatio: 0.25,
      },
      {
        kind: 'text',
        pageNumber: 2,
        text: '2026-12-15',
        xRatio: 0.2,
        yRatio: 0.2,
        widthRatio: 0.2,
      },
    ]);
    expect(signed.pageCount).toBe(4);
    expect(signed.placedCount).toBe(2);

    const updated = await updatePdfMetadata(sample, {
      title: 'Board Packet 2026',
      author: 'TuttoTools QA',
      subject: 'Finance',
      keywords: 'q4, audit',
      creator: 'TuttoTools',
      producer: 'TuttoTools',
    });
    const meta = await inspectPdfMetadata(updated.bytes);
    expect(meta.title).toBe('Board Packet 2026');
    expect(meta.author).toBe('TuttoTools QA');
  });

  it('builds LTR/RTL booklet impositions and exports tables to TSV, Markdown, JSON, and XLSX', async () => {
    const ltr = computeBookletImposition(5, 'ltr');
    expect(ltr).toHaveLength(2);
    expect(ltr[0].frontLeft).toBe(null); // page 8 padded blank
    expect(ltr[0].frontRight).toBe(1);

    const rtl = computeBookletImposition(4, 'rtl');
    expect(rtl[0].frontLeft).toBe(1);
    expect(rtl[0].frontRight).toBe(4);

    const sample = await createSamplePdf(4);
    const booklet = await createPdfBooklet(sample, {
      paper: 'A4',
      binding: 'rtl',
      marginPt: 18,
      gapPt: 10,
      drawFoldLine: true,
    });
    expect(booklet.outputSheets).toBe(1);

    const rows = [
      { pageNumber: 1, cells: ['Item', 'Qty', 'Price'] },
      { pageNumber: 1, cells: ['Notebook', '2', '$10.00'] },
      { pageNumber: 1, cells: ['Pen', '5', '$2.50'] },
    ];
    expect(pdfTableRowsToTsv(rows)).toContain('Item\tQty\tPrice');
    expect(pdfTableRowsToMarkdown(rows)).toContain('| 1 | Item | Qty | Price |');
    const json = JSON.parse(pdfTableRowsToJson(rows)) as Array<Record<string, unknown>>;
    expect(json).toHaveLength(3);
    expect(json[1].column_1).toBe('Notebook');

    const xlsxBytes = await pdfTableRowsToXlsxBytes(rows);
    expect(xlsxBytes[0]).toBe(0x50);
    expect(xlsxBytes[1]).toBe(0x4b);
  });

  it('creates 2-up and 4-up photo contact sheets in WordImagesToPdf service', async () => {
    const makeImg = (id: string): WordOrImageQueueItem => {
      const file = new File([TINY_PNG_BYTES], `${id}.png`, { type: 'image/png' });
      return { id, file, kind: 'image', name: file.name, sizeBytes: file.size, rotation: 0 };
    };
    const fourImages = [makeImg('a'), makeImg('b'), makeImg('c'), makeImg('d')];

    const res4Up = await convertWordAndImagesToPdf(fourImages, {
      pageSize: 'a4',
      orientation: 'portrait',
      margin: 'normal',
      imageFit: 'contain',
      fontSize: 11,
      includePageNumbers: true,
      imagesPerPage: 4,
    });
    expect(res4Up.pageCount).toBe(1);
    expect(res4Up.bytes.byteLength).toBeGreaterThan(100);

    const res2Up = await convertWordAndImagesToPdf(fourImages, {
      pageSize: 'a4',
      orientation: 'portrait',
      margin: 'normal',
      imageFit: 'contain',
      fontSize: 11,
      includePageNumbers: false,
      imagesPerPage: 2,
    });
    expect(res2Up.pageCount).toBe(2);
  });

  it('unlocks an AES-256 encrypted PDF inline inside PdfSplitterTool without leaving the tool', async () => {
    const sample = await createSamplePdf(3);
    const encrypted = await protectPdfWithPassword(sample, {
      userPassword: 'InlinePass2026',
      encryption: 'aes-256',
    });

    const tool = getToolBySlug('pdf-splitter')!;
    render(
      <MemoryRouter>
        <ToastProvider>
          <PdfSplitterTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    const fileInput = screen.getByLabelText(/Choose a file to process/i) as HTMLInputElement;
    const encryptedFile = new File([new Uint8Array(encrypted.bytes)], 'locked-report.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [encryptedFile] } });

    const passwordInput = await screen.findByLabelText(/Inline PDF unlock password/i);
    fireEvent.change(passwordInput, { target: { value: 'InlinePass2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Unlock & Continue/i }));

    await waitFor(() => {
      expect(screen.getByText(/Document Pages \(3\)/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Split PDF/i })).not.toBeDisabled();
  });
});
