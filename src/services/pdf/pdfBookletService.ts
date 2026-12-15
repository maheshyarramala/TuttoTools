import { PDFDocument, rgb } from 'pdf-lib';

export type PdfBookletPaper = 'A4' | 'Letter';
export type PdfBookletBinding = 'ltr' | 'rtl';

export interface PdfBookletOptions {
  paper?: PdfBookletPaper;
  binding?: PdfBookletBinding;
  marginPt?: number;
  gapPt?: number;
  drawFoldLine?: boolean;
  signal?: AbortSignal;
}

export interface BookletSheetLayout {
  sheetNumber: number;
  frontLeft: number | null;
  frontRight: number | null;
  backLeft: number | null;
  backRight: number | null;
}

/**
 * Computes the duplex sheet imposition sequence for visual preview and PDF generation.
 */
export function computeBookletImposition(
  sourcePages: number,
  binding: PdfBookletBinding = 'ltr',
): BookletSheetLayout[] {
  if (sourcePages < 1) return [];
  const paddedPages = Math.ceil(sourcePages / 4) * 4;
  const outputSheets = paddedPages / 4;
  const valid = (p: number) => (p >= 1 && p <= sourcePages ? p : null);
  const sheets: BookletSheetLayout[] = [];

  for (let sheet = 0; sheet < outputSheets; sheet += 1) {
    const pBackCover = paddedPages - sheet * 2;
    const pFrontCover = sheet * 2 + 1;
    const pInsideLeft = sheet * 2 + 2;
    const pInsideRight = paddedPages - sheet * 2 - 1;

    if (binding === 'rtl') {
      sheets.push({
        sheetNumber: sheet + 1,
        frontLeft: valid(pFrontCover),
        frontRight: valid(pBackCover),
        backLeft: valid(pInsideRight),
        backRight: valid(pInsideLeft),
      });
    } else {
      sheets.push({
        sheetNumber: sheet + 1,
        frontLeft: valid(pBackCover),
        frontRight: valid(pFrontCover),
        backLeft: valid(pInsideLeft),
        backRight: valid(pInsideRight),
      });
    }
  }
  return sheets;
}

/**
 * Creates landscape duplex booklet sheets with two pages per side.
 * Supports Left-to-Right (LTR) and Right-to-Left (RTL) binding, custom margins/gutter, and fold marks.
 */
export async function createPdfBooklet(
  sourceBytes: Uint8Array,
  options: PdfBookletOptions = {},
): Promise<{
  bytes: Uint8Array;
  sourcePages: number;
  outputSheets: number;
  paddedPages: number;
  sheets: BookletSheetLayout[];
}> {
  if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
  if (sourceBytes.byteLength === 0) throw new Error('The selected PDF is empty.');
  const source = await PDFDocument.load(sourceBytes, { updateMetadata: false });
  const sourcePages = source.getPageCount();
  if (sourcePages === 0) throw new Error('The selected PDF has no pages.');
  if (sourcePages > 500) {
    throw new Error('Booklet creation is limited to 500 source pages for browser memory safety.');
  }

  const paper = options.paper ?? 'A4';
  const binding = options.binding ?? 'ltr';
  const [pageWidth, pageHeight] = paper === 'A4' ? [841.89, 595.28] : [792, 612];
  const margin = Math.max(0, Math.min(48, options.marginPt ?? 18));
  const gap = Math.max(0, Math.min(48, options.gapPt ?? 12));
  const slotWidth = (pageWidth - margin * 2 - gap) / 2;
  const slotHeight = pageHeight - margin * 2;
  const paddedPages = Math.ceil(sourcePages / 4) * 4;

  for (const sourcePage of source.getPages()) {
    sourcePage.drawRectangle({ x: 0, y: 0, width: 0.1, height: 0.1, opacity: 0, borderOpacity: 0 });
  }
  const normalizedSourceBytes = await source.save({ useObjectStreams: true });
  const output = await PDFDocument.create();
  const embedded = await output.embedPdf(
    normalizedSourceBytes,
    Array.from({ length: sourcePages }, (_, index) => index),
  );
  if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');

  const drawSlot = (
    page: ReturnType<PDFDocument['addPage']>,
    sourcePageNumber: number | null,
    x: number,
  ) => {
    if (!sourcePageNumber || sourcePageNumber < 1 || sourcePageNumber > sourcePages) return;
    const embeddedPage = embedded[sourcePageNumber - 1];
    const scale = Math.min(slotWidth / embeddedPage.width, slotHeight / embeddedPage.height);
    const width = embeddedPage.width * scale;
    const height = embeddedPage.height * scale;
    page.drawPage(embeddedPage, {
      x: x + (slotWidth - width) / 2,
      y: margin + (slotHeight - height) / 2,
      width,
      height,
    });
  };

  const drawCenterGuide = (page: ReturnType<PDFDocument['addPage']>) => {
    if (!options.drawFoldLine) return;
    const midX = pageWidth / 2;
    const markLen = Math.max(10, margin * 0.7);
    const color = rgb(0.65, 0.65, 0.65);
    page.drawLine({
      start: { x: midX, y: 0 },
      end: { x: midX, y: markLen },
      thickness: 0.6,
      color,
    });
    page.drawLine({
      start: { x: midX, y: pageHeight - markLen },
      end: { x: midX, y: pageHeight },
      thickness: 0.6,
      color,
    });
  };

  const sheets = computeBookletImposition(sourcePages, binding);
  for (const sheet of sheets) {
    if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
    const front = output.addPage([pageWidth, pageHeight]);
    drawSlot(front, sheet.frontLeft, margin);
    drawSlot(front, sheet.frontRight, margin + slotWidth + gap);
    drawCenterGuide(front);

    const back = output.addPage([pageWidth, pageHeight]);
    drawSlot(back, sheet.backLeft, margin);
    drawSlot(back, sheet.backRight, margin + slotWidth + gap);
    drawCenterGuide(back);
  }

  if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
  const bytes = await output.save({ useObjectStreams: true, objectsPerTick: 100 });
  return { bytes, sourcePages, outputSheets: sheets.length, paddedPages, sheets };
}
