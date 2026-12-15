import { PDFDocument } from 'pdf-lib';
import type { ProcessingProgress } from '../../types/engine';
import { destroyPdfJsDocument, loadPdfJsDocument } from './pdfJsService';

export interface PdfRedactionRectangle { pageNumber: number; x: number; y: number; width: number; height: number; }
export type PdfRedactionDpi = 150 | 200 | 300;
export type PdfRedactionMode = 'selective' | 'full';
export interface PdfRedactionResult {
  bytes: Uint8Array;
  pageCount: number;
  redactionCount: number;
  dpi: PdfRedactionDpi;
  mode: PdfRedactionMode;
  rasterizedPageCount: number;
  preservedPageCount: number;
}

export function validateRedactionRectangles(rectangles: PdfRedactionRectangle[], pageCount: number): string | null {
  if (!Number.isInteger(pageCount) || pageCount < 1) return 'The PDF has no readable pages.';
  if (rectangles.length === 0) return 'Draw at least one redaction box before exporting.';
  for (const [index, rect] of rectangles.entries()) {
    if (!Number.isInteger(rect.pageNumber) || rect.pageNumber < 1 || rect.pageNumber > pageCount) return `Redaction ${index + 1} refers to a page that does not exist.`;
    if (![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)) return `Redaction ${index + 1} contains an invalid position or size.`;
    if (rect.x < 0 || rect.y < 0 || rect.width <= 0 || rect.height <= 0 || rect.x + rect.width > 1.000001 || rect.y + rect.height > 1.000001) return `Redaction ${index + 1} must stay inside its page and have a visible area.`;
  }
  return null;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Operation was cancelled.', 'AbortError');
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) { reject(new Error('The browser could not encode a redacted page image.')); return; }
      resolve(new Uint8Array(await blob.arrayBuffer()));
    }, 'image/png');
  });
}

/**
 * Rebuilds redacted pages from pixels after blacking out marked areas so no source text objects survive on redacted pages.
 * In 'selective' mode, pages without redaction boxes are copied directly as vector pages to keep text crisp and file size smaller.
 * In 'full' mode, every page is rasterized for maximum sanitization.
 */
export async function createRedactedPdf(
  sourceBytes: Uint8Array,
  rectangles: PdfRedactionRectangle[],
  dpi: PdfRedactionDpi,
  onProgress?: (progress: ProcessingProgress) => void,
  signal?: AbortSignal,
  mode: PdfRedactionMode = 'full',
  redactionLabel?: string,
): Promise<PdfRedactionResult> {
  const source = await loadPdfJsDocument(sourceBytes);
  const pageCount = source.numPages;
  const validationError = validateRedactionRectangles(rectangles, pageCount);
  if (validationError) { await destroyPdfJsDocument(source); throw new Error(validationError); }
  if (pageCount > 100) { await destroyPdfJsDocument(source); throw new Error('For memory safety, secure redaction is limited to 100 pages per export.'); }

  const redactedPages = new Set(rectangles.map((item) => item.pageNumber));
  let sourcePdfLib: PDFDocument | null = null;
  if (mode === 'selective' && redactedPages.size < pageCount) {
    try {
      sourcePdfLib = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
    } catch {
      // Fallback to full rasterization if source PDF cannot be copied cleanly via pdf-lib
      sourcePdfLib = null;
    }
  }

  const output = await PDFDocument.create();
  output.setTitle(''); output.setAuthor(''); output.setSubject(''); output.setKeywords([]);
  output.setCreator('TuttoTools PDF Redaction Studio'); output.setProducer('TuttoTools');

  let rasterizedPageCount = 0;
  let preservedPageCount = 0;
  const cleanStamp = redactionLabel?.trim() || '';

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      throwIfAborted(signal);
      const pageRects = rectangles.filter((item) => item.pageNumber === pageNumber);
      const shouldRasterize = mode === 'full' || pageRects.length > 0 || !sourcePdfLib;

      if (!shouldRasterize && sourcePdfLib) {
        onProgress?.({
          percent: Math.round(((pageNumber - 1) / pageCount) * 90),
          message: `Preserving untouched vector page ${pageNumber} of ${pageCount}…`,
        });
        const [copiedPage] = await output.copyPages(sourcePdfLib, [pageNumber - 1]);
        output.addPage(copiedPage);
        preservedPageCount += 1;
        continue;
      }

      onProgress?.({
        percent: Math.round(((pageNumber - 1) / pageCount) * 90),
        message: `Rendering and permanently redacting page ${pageNumber} of ${pageCount}…`,
      });
      const page = await source.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const maxPixels = 20_000_000;
      const scale = Math.min(dpi / 72, Math.sqrt(maxPixels / Math.max(1, baseViewport.width * baseViewport.height)));
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(viewport.width)); canvas.height = Math.max(1, Math.ceil(viewport.height));
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) { page.cleanup(); throw new Error('Your browser could not create a canvas for PDF redaction.'); }
      try {
        context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
        const renderTask = page.render({ canvasContext: context, viewport, canvas });
        const cancelRender = () => renderTask.cancel();
        signal?.addEventListener('abort', cancelRender, { once: true });
        try {
          await renderTask.promise;
        } catch (error) {
          if (signal?.aborted) throw new DOMException('Operation was cancelled.', 'AbortError');
          throw error;
        } finally {
          signal?.removeEventListener('abort', cancelRender);
        }
        throwIfAborted(signal);
        for (const rect of pageRects) {
          context.save();
          context.globalAlpha = 1;
          context.globalCompositeOperation = 'source-over';
          context.fillStyle = '#000000';
          const rx = Math.floor(rect.x * canvas.width);
          const ry = Math.floor(rect.y * canvas.height);
          const rw = Math.ceil(rect.width * canvas.width);
          const rh = Math.ceil(rect.height * canvas.height);
          context.fillRect(rx, ry, rw, rh);

          if (cleanStamp && rw > 30 && rh > 12) {
            const fontPx = Math.max(8, Math.min(rh * 0.62, rw / Math.max(4, cleanStamp.length * 0.72)));
            context.fillStyle = '#ffffff';
            context.font = `700 ${fontPx}px sans-serif`;
            context.textAlign = 'center';
            context.textBaseline = 'middle';
            context.fillText(cleanStamp, rx + rw / 2, ry + rh / 2, rw - 6);
          }
          context.restore();
        }
        const image = await output.embedPng(await canvasToPng(canvas));
        throwIfAborted(signal);
        const outputPage = output.addPage([baseViewport.width, baseViewport.height]);
        outputPage.drawImage(image, { x: 0, y: 0, width: baseViewport.width, height: baseViewport.height });
        rasterizedPageCount += 1;
      } finally { page.cleanup(); canvas.width = 0; canvas.height = 0; }
    }
    throwIfAborted(signal);
    onProgress?.({ percent: 95, message: 'Writing sanitized PDF…' });
    const bytes = await output.save({ useObjectStreams: true });
    throwIfAborted(signal);
    onProgress?.({ percent: 100, message: 'Secure redaction export is ready.' });
    return {
      bytes,
      pageCount,
      redactionCount: rectangles.length,
      dpi,
      mode: sourcePdfLib ? mode : 'full',
      rasterizedPageCount,
      preservedPageCount,
    };
  } finally { await destroyPdfJsDocument(source); }
}
