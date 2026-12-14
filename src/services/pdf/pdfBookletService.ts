import { PDFDocument } from 'pdf-lib';

export type PdfBookletPaper = 'A4' | 'Letter';

export interface PdfBookletOptions {
  paper?: PdfBookletPaper;
  marginPt?: number;
  gapPt?: number;
  signal?: AbortSignal;
}

/**
 * Creates landscape duplex booklet sheets with two pages per side.
 * Sequence assumes left binding and printer duplex setting "flip on long edge".
 */
export async function createPdfBooklet(
  sourceBytes: Uint8Array,
  options: PdfBookletOptions = {},
): Promise<{ bytes: Uint8Array; sourcePages: number; outputSheets: number; paddedPages: number }> {
  if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
  if (sourceBytes.byteLength === 0) throw new Error('The selected PDF is empty.');
  const source = await PDFDocument.load(sourceBytes, { updateMetadata: false });
  const sourcePages = source.getPageCount();
  if (sourcePages === 0) throw new Error('The selected PDF has no pages.');
  if (sourcePages > 500) throw new Error('Booklet creation is limited to 500 source pages for browser memory safety.');

  const paper = options.paper ?? 'A4';
  const [pageWidth, pageHeight] = paper === 'A4' ? [841.89, 595.28] : [792, 612];
  const margin = Math.max(0, Math.min(48, options.marginPt ?? 18));
  const gap = Math.max(0, Math.min(36, options.gapPt ?? 12));
  const slotWidth = (pageWidth - margin * 2 - gap) / 2;
  const slotHeight = pageHeight - margin * 2;
  const paddedPages = Math.ceil(sourcePages / 4) * 4;
  // pdf-lib cannot embed a page whose /Contents entry is missing (common for blank pages).
  // Add a fully transparent, sub-point marker so every source page has a content stream.
  for (const sourcePage of source.getPages()) {
    sourcePage.drawRectangle({ x: 0, y: 0, width: 0.1, height: 0.1, opacity: 0, borderOpacity: 0 });
  }
  const normalizedSourceBytes = await source.save({ useObjectStreams: true });
  const output = await PDFDocument.create();
  const embedded = await output.embedPdf(normalizedSourceBytes, Array.from({ length: sourcePages }, (_, index) => index));
  if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');

  const drawSlot = (page: ReturnType<PDFDocument['addPage']>, sourcePageNumber: number, x: number) => {
    if (sourcePageNumber < 1 || sourcePageNumber > sourcePages) return;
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

  const outputSheets = paddedPages / 4;
  for (let sheet = 0; sheet < outputSheets; sheet += 1) {
    if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
    const front = output.addPage([pageWidth, pageHeight]);
    drawSlot(front, paddedPages - sheet * 2, margin);
    drawSlot(front, sheet * 2 + 1, margin + slotWidth + gap);

    const back = output.addPage([pageWidth, pageHeight]);
    drawSlot(back, sheet * 2 + 2, margin);
    drawSlot(back, paddedPages - sheet * 2 - 1, margin + slotWidth + gap);
  }

  if (options.signal?.aborted) throw new DOMException('Operation cancelled.', 'AbortError');
  const bytes = await output.save({ useObjectStreams: true, objectsPerTick: 100 });
  return { bytes, sourcePages, outputSheets, paddedPages };
}
