import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDict, PDFDocument, PDFName, PDFNumber, StandardFonts } from 'pdf-lib';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  inspectPdfSecurity,
  protectPdfWithPassword,
} from '../services/pdf/pdfCryptoService';
import {
  compressPdf,
  estimatePdfCompression,
  mergePdfs,
  reorderPdf,
} from '../services/pdf/pdfManipulationService';
import {
  createInitialPagePlan,
  deletePagePlanItems,
  duplicatePagePlanItems,
  exportPdfStudioDocument,
  extractPdfStudioPagePlan,
  insertBlankPageInPlan,
  insertExternalPagesInPlan,
  parsePdfPageSelection,
  reorderPagePlan,
  rotatePagePlanItems,
  selectPlanIdsByRange,
  summarizePagePlanChanges,
  type PdfStudioAnnotation,
} from '../services/pdf/pdfStudioService';
import AdvancedPdfStudioTool from '../tools/pdf/AdvancedPdfStudioTool';
import PdfPageReorderTool from '../tools/pdf/PdfPageReorderTool';
import PdfProtectUnlockTool from '../tools/pdf/PdfProtectUnlockTool';
import PdfSplitterTool from '../tools/pdf/PdfSplitterTool';

vi.mock('../services/pdf/pdfJsService', () => ({
  ensurePdfJsWorker: vi.fn(),
  destroyPdfJsDocument: vi.fn(async () => undefined),
  loadPdfJsDocument: vi.fn(async () => ({
    numPages: 3,
    getPage: vi.fn(async () => ({
      rotate: 0,
      getViewport: () => ({ width: 595, height: 842 }),
      render: () => ({ promise: Promise.resolve() }),
      getTextContent: async () => ({ items: [{ str: 'Stage 21 Studio Content' }] }),
      cleanup: vi.fn(),
    })),
    destroy: vi.fn(async () => undefined),
  })),
  renderPdfPageToCanvas: vi.fn(async () => ({ width: 400, height: 560 })),
  renderPdfPageToDataUrl: vi.fn(async () => ({
    dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
    width: 200,
    height: 280,
  })),
  renderPdfPageToBlob: vi.fn(async () => ({
    blob: new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }),
    width: 600,
    height: 840,
  })),
  getPdfPageSize: vi.fn(async () => ({ width: 595, height: 842 })),
  searchPdfDocumentText: vi.fn(async () => []),
  yieldToMainThread: vi.fn(async () => undefined),
}));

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

async function createSamplePdf(pageWidths: number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  pageWidths.forEach((width, idx) => {
    const page = doc.addPage([width, 600]);
    page.drawText(`Page ${idx + 1}`, { x: 24, y: 540, size: 14, font });
  });
  return doc.save({ useObjectStreams: false });
}

async function createSyntheticEncryptedPdf(v: number, r: number): Promise<Uint8Array> {
  const plain = await createSamplePdf([595]);
  const doc = await PDFDocument.load(plain);
  const encryptDict = doc.context.obj({
    Filter: PDFName.of('Standard'),
    V: PDFNumber.of(v),
    R: PDFNumber.of(r),
    Length: PDFNumber.of(v >= 5 ? 256 : 128),
  });
  doc.context.trailerInfo.Encrypt = doc.context.register(encryptDict);
  return doc.save({ useObjectStreams: false });
}

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Stage 21 — PDF Page Plan Engine & Validation', () => {
  it('supports reordering, rotating, duplicating, deleting, blank insertion, external insertion, and range selection', () => {
    let seq = 0;
    const nextId = () => `id-${++seq}`;

    const initial = createInitialPagePlan(4);
    expect(initial).toHaveLength(4);

    // Reorder page 4 to position 1
    const reordered = reorderPagePlan(initial, 3, 0);
    expect(reordered.map((p) => (p.kind === 'source' ? p.sourcePageNumber : 0))).toEqual([4, 1, 2, 3]);

    // Select range 1-2, 4
    const rangeIds = selectPlanIdsByRange(reordered, '1-2, 4');
    expect(rangeIds).toEqual([reordered[0].id, reordered[1].id, reordered[3].id]);

    // Rotate selected pages by 90° and 270° (normalizes cleanly)
    const rotated = rotatePagePlanItems(reordered, [reordered[0].id, reordered[2].id], 90);
    expect(rotated[0].kind === 'source' && rotated[0].rotationDelta).toBe(90);
    expect(rotated[2].kind === 'source' && rotated[2].rotationDelta).toBe(90);

    // Duplicate first page
    const duplicated = duplicatePagePlanItems(rotated, [rotated[0].id], nextId);
    expect(duplicated).toHaveLength(5);
    expect(duplicated[1].id).not.toBe(duplicated[0].id);

    // Insert blank page after index 1
    const withBlank = insertBlankPageInPlan(duplicated, 1, nextId());
    expect(withBlank[2].kind).toBe('blank');

    // Insert 2 external PDF pages after index 2
    const withExternal = insertExternalPagesInPlan(withBlank, 2, 'ext-1', 'appendix.pdf', 2, nextId);
    expect(withExternal).toHaveLength(8);
    expect(withExternal[3].kind).toBe('external');
    expect(withExternal[4].kind).toBe('external');

    // Summarize before-and-after changes
    const summary = summarizePagePlanChanges(4, withExternal);
    expect(summary.originalCount).toBe(4);
    expect(summary.outputCount).toBe(8);
    expect(summary.blankCount).toBe(1);
    expect(summary.externalCount).toBe(2);
    expect(summary.rotatedCount).toBeGreaterThanOrEqual(2);
    expect(summary.hasChanges).toBe(true);

    // Delete single page works, deleting all pages throws
    const afterDelete = deletePagePlanItems(withExternal, [withExternal[2].id]);
    expect(afterDelete).toHaveLength(7);
    expect(() =>
      deletePagePlanItems(afterDelete, afterDelete.map((i) => i.id)),
    ).toThrow(/at least one page/i);
  });

  it('rejects invalid page ranges (0, negative, reversed, out of bounds, malformed)', () => {
    expect(() => parsePdfPageSelection('0', 5)).toThrow(/invalid/i);
    expect(() => parsePdfPageSelection('-1', 5)).toThrow(/page numbers and ranges/i);
    expect(() => parsePdfPageSelection('4-2', 5)).toThrow(/invalid/i);
    expect(() => parsePdfPageSelection('1-10', 5)).toThrow(/invalid/i);
    expect(() => parsePdfPageSelection('foo', 5)).toThrow(/page numbers and ranges/i);
    expect(() => parsePdfPageSelection('1', 0)).toThrow(/does not contain any pages/i);
  });
});

describe('Stage 21 — Studio Export, External PDF Insertion, Annotations & Compression', () => {
  it('exports a combined plan with source pages, rotations, duplicates, blank A4, and external PDF pages', async () => {
    const mainPdf = await createSamplePdf([300, 320]);
    const appendixPdf = await createSamplePdf([500, 520]);

    let seq = 0;
    const nextId = () => `p-${++seq}`;
    let plan = createInitialPagePlan(2);
    plan = rotatePagePlanItems(plan, [plan[0].id], 90);
    plan = insertBlankPageInPlan(plan, 0, nextId(), 595, 842);
    plan = insertExternalPagesInPlan(plan, 1, 'ext-doc', 'appendix.pdf', 2, nextId);

    const exported = await exportPdfStudioDocument(mainPdf, {
      pagePlan: plan,
      externalDocuments: { 'ext-doc': appendixPdf },
    });

    const loaded = await PDFDocument.load(exported);
    expect(loaded.getPageCount()).toBe(5);
    expect(loaded.getPages().map((p) => p.getSize().width)).toEqual([300, 595, 500, 520, 320]);
    expect(loaded.getPage(0).getRotation().angle).toBe(90);

    // Extract just the blank page + first external page via extractPdfStudioPagePlan
    const extracted = await extractPdfStudioPagePlan(mainPdf, [plan[1], plan[2]], {
      'ext-doc': appendixPdf,
    });
    const extractedDoc = await PDFDocument.load(extracted);
    expect(extractedDoc.getPageCount()).toBe(2);
    expect(extractedDoc.getPages().map((p) => p.getSize().width)).toEqual([595, 500]);
  });

  it('exports highlight, underline, strike-through, freehand, text, and PNG image annotations while preserving original bytes', async () => {
    const original = await createSamplePdf([595, 595]);
    const originalSnapshot = new Uint8Array(original);

    const annotations: PdfStudioAnnotation[] = [
      { id: 'a1', kind: 'highlight', pageNumber: 1, x: 0.1, y: 0.2, width: 0.4, height: 0.05, colorHex: '#facc15', opacity: 0.35 },
      { id: 'a2', kind: 'underline', pageNumber: 1, x1: 0.1, y1: 0.3, x2: 0.5, y2: 0.3, colorHex: '#2563eb', strokeWidth: 2 },
      { id: 'a3', kind: 'strike', pageNumber: 1, x1: 0.1, y1: 0.35, x2: 0.5, y2: 0.35, colorHex: '#dc2626', strokeWidth: 2 },
      { id: 'a4', kind: 'freehand', pageNumber: 1, points: [{ x: 0.2, y: 0.5 }, { x: 0.3, y: 0.55 }, { x: 0.4, y: 0.52 }], colorHex: '#16a34a', strokeWidth: 3 },
      { id: 'a5', kind: 'text', pageNumber: 2, x: 0.15, y: 0.2, text: 'Approved for release', colorHex: '#0f172a', fontSize: 16 },
      { id: 'a6', kind: 'image', pageNumber: 2, x: 0.6, y: 0.6, width: 0.2, height: 0.1, imageBytes: ONE_BY_ONE_PNG, imageMimeType: 'image/png' },
    ];

    const output = await exportPdfStudioDocument(original, { annotations });
    expect(original).toEqual(originalSnapshot);

    const loaded = await PDFDocument.load(output);
    expect(loaded.getPageCount()).toBe(2);
    expect(
      loaded.getPage(1).node.Resources()?.lookupMaybe(PDFName.of('XObject'), PDFDict)?.keys().length,
    ).toBeGreaterThan(0);
  });

  it('merges PDFs with optional blank separator pages and reorders PDFs with blank pages', async () => {
    const a = await createSamplePdf([400]);
    const b = await createSamplePdf([500]);

    const mergedWithBlank = await mergePdfs(
      [
        { name: 'a.pdf', bytes: a },
        { name: 'b.pdf', bytes: b },
      ],
      undefined,
      undefined,
      { insertBlankBetweenFiles: true },
    );
    expect(mergedWithBlank.pageCount).toBe(3);

    const reorderedWithBlank = await reorderPdf(a, [
      { kind: 'source', sourcePageNumber: 1, rotationDelta: 180 },
      { kind: 'blank', sourcePageNumber: 0, width: 595, height: 842 },
    ]);
    expect(reorderedWithBlank.pageCount).toBe(2);
  });

  it('handles large 60-page PDFs, empty/corrupted/0-page PDFs, encryption detection, and AbortSignal cancellation', async () => {
    // 1. Empty 0-byte file
    const emptyCheck = await inspectPdfSecurity(new Uint8Array(0));
    expect(emptyCheck.isEmpty).toBe(true);
    expect(emptyCheck.isValidPdf).toBe(false);
    await expect(compressPdf(new Uint8Array(0), 'standard')).rejects.toThrow(/empty \(0 bytes\)/i);

    // 2. Corrupted bytes
    const corrupt = new TextEncoder().encode('%PDF-1.7\ncorrupted-body');
    const corruptCheck = await inspectPdfSecurity(corrupt);
    expect(corruptCheck.isValidPdf).toBe(false);
    await expect(compressPdf(corrupt, 'standard')).rejects.toThrow(/Unable to parse/i);

    // 3. 0-page PDF
    const zeroPageDoc = await PDFDocument.create();
    const zeroBytes = await zeroPageDoc.save({ addDefaultPage: false });
    const zeroCheck = await inspectPdfSecurity(zeroBytes);
    expect(zeroCheck.isZeroPage).toBe(true);
    await expect(exportPdfStudioDocument(zeroBytes, {})).rejects.toThrow(/0 pages/i);

    // 4. RC4-128 vs AES-128 vs AES-256 detection
    const sample = await createSamplePdf([595]);
    const rc4 = await protectPdfWithPassword(sample, { userPassword: 'pass' });
    const rc4Info = await inspectPdfSecurity(rc4.bytes);
    expect(rc4Info.isEncrypted).toBe(true);
    expect(rc4Info.encryptionAlgorithm).toBe('rc4-128');
    expect(rc4Info.canUnlockLocally).toBe(true);

    const aes128Bytes = await createSyntheticEncryptedPdf(4, 4);
    const aes128Info = await inspectPdfSecurity(aes128Bytes);
    expect(aes128Info.encryptionAlgorithm).toBe('aes-128');
    expect(aes128Info.canUnlockLocally).toBe(false);
    expect(aes128Info.guidance).toMatch(/AES-128/i);

    const aes256Bytes = await createSyntheticEncryptedPdf(5, 6);
    const aes256Info = await inspectPdfSecurity(aes256Bytes);
    expect(aes256Info.encryptionAlgorithm).toBe('aes-256');
    expect(aes256Info.canUnlockLocally).toBe(false);
    expect(aes256Info.guidance).toMatch(/AES-256/i);

    // 5. Large 60-page PDF
    const largePdf = await createSamplePdf(Array.from({ length: 60 }, () => 595));
    const largeReordered = await reorderPdf(largePdf, [
      { sourcePageNumber: 60, rotationDelta: 90 },
      { sourcePageNumber: 1, rotationDelta: 0 },
    ]);
    expect(largeReordered.pageCount).toBe(2);

    // 6. Cancellation via AbortSignal
    const controller = new AbortController();
    controller.abort();
    await expect(compressPdf(sample, 'standard', undefined, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });

    // 7. Honest compression preflight estimates
    const losslessEst = estimatePdfCompression(500_000, 5, 'standard');
    expect(losslessEst.isLossy).toBe(false);
    expect(losslessEst.warning).toBeNull();
    const extremeEst = estimatePdfCompression(500_000, 5, 'extreme-raster');
    expect(extremeEst.isLossy).toBe(true);
    expect(extremeEst.warning).toMatch(/JPEG|selectable text/i);
  });
});

describe('Stage 21 — PDF Studio Pro UI Regression & New Workflows', () => {
  it('Advanced PDF Studio supports blank page insertion, Undo/Redo, redaction honesty notice, and inline RC4 unlock', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('advanced-pdf-studio')!;
    renderWithProviders(<AdvancedPdfStudioTool tool={tool} />);

    // Upload RC4-128 protected PDF and unlock inline
    const rawPdf = await createSamplePdf([595, 595, 595]);
    const locked = await protectPdfWithPassword(rawPdf, { userPassword: 'studio-pass' });
    const lockedFile = new File([new Uint8Array(locked.bytes)], 'locked-studio.pdf', {
      type: 'application/pdf',
    });

    const input = screen.getByLabelText(/Choose a file to process/i);
    fireEvent.change(input, { target: { files: [lockedFile] } });

    expect(await screen.findByText(/Password-Protected PDF Detected/i)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/PDF password to unlock/i), 'studio-pass');
    await user.click(screen.getByRole('button', { name: /Unlock in Studio/i }));

    expect(await screen.findByText(/Original 3 → Plan 3 pages/i)).toBeInTheDocument();
    expect(screen.getByText(/securely erase underlying PDF text/i)).toBeInTheDocument();

    // Insert blank page → Plan becomes 4 pages, then Undo → back to 3, then Redo → back to 4
    await user.click(screen.getByRole('button', { name: /Blank/i }));
    expect(await screen.findByText(/Original 3 → Plan 4 pages/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Undo last studio edit/i }));
    expect(await screen.findByText(/Original 3 → Plan 3 pages/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Redo studio edit/i }));
    expect(await screen.findByText(/Original 3 → Plan 4 pages/i)).toBeInTheDocument();
  });

  it('PDF Page Reorder adds blank page, duplicates page, and supports Undo/Redo', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-page-reorder')!;
    renderWithProviders(<PdfPageReorderTool tool={tool} />);

    const rawPdf = await createSamplePdf([595, 595]);
    const file = new File([new Uint8Array(rawPdf)], 'deck.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/Choose a file to process/i), {
      target: { files: [file] },
    });

    expect(await screen.findByText(/2 of 2 pages kept/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Add Blank A4 Page/i }));
    expect(await screen.findByText(/3 of 2 pages kept/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Undo Last Change/i }));
    expect(await screen.findByText(/2 of 2 pages kept/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Redo/i }));
    expect(await screen.findByText(/3 of 2 pages kept/i)).toBeInTheDocument();
  });

  it('PDF Splitter supports extracting selected thumbnails into a single combined PDF', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-splitter')!;
    renderWithProviders(<PdfSplitterTool tool={tool} />);

    const rawPdf = await createSamplePdf([595, 595, 595]);
    const file = new File([new Uint8Array(rawPdf)], 'notes.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText(/Choose a file to process/i), {
      target: { files: [file] },
    });

    expect(await screen.findByText(/Document Pages \(3\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Extract selected into one PDF/i }));
    await user.click(screen.getByRole('button', { name: /Select Page 1/i }));
    await user.click(screen.getByRole('button', { name: /Select Page 3/i }));

    expect(screen.getByText(/Ready to export/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Split PDF/i })).toBeEnabled();
  });

  it('PDF Protect/Unlock shows upfront security inspection for AES-128 encrypted PDFs', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-protect-unlock')!;
    renderWithProviders(<PdfProtectUnlockTool tool={tool} />);

    await user.click(screen.getByRole('tab', { name: /Unlock PDF/i }));
    const aesBytes = await createSyntheticEncryptedPdf(4, 4);
    const aesFile = new File([new Uint8Array(aesBytes)], 'aes-locked.pdf', {
      type: 'application/pdf',
    });

    fireEvent.change(screen.getByLabelText(/Choose a file to process/i), {
      target: { files: [aesFile] },
    });

    await waitFor(() => {
      expect(screen.getByText(/Detected Security Status: AES-128/i)).toBeInTheDocument();
    });
  });
});
