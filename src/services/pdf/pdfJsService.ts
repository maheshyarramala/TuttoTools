// The legacy bundle includes compatibility polyfills required by Node/jsdom tests
// and browsers that do not yet implement every modern Promise API used by PDF.js.
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfjsWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { validateOutputDimensions } from '../image/imageValidation';

let workerConfigured = false;

export function ensurePdfJsWorker(): void {
  if (workerConfigured) return;
  if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
  }
  workerConfigured = true;
}

export interface PdfLoadError extends Error {
  code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD' | 'INVALID_PDF' | 'LOAD_ERROR';
}

function classifyPdfJsError(error: unknown): PdfLoadError {
  const errObj = error as { name?: string; code?: number; message?: string } | null;
  if (errObj?.name === 'PasswordException') {
    if (errObj.code === 2) {
      const e = new Error('Incorrect PDF password. Please double-check and try again.') as PdfLoadError;
      e.code = 'INCORRECT_PASSWORD';
      return e;
    }
    const e = new Error('This PDF is password-protected and requires a password to open.') as PdfLoadError;
    e.code = 'NEED_PASSWORD';
    return e;
  }
  if (errObj?.name === 'InvalidPDFException') {
    const e = new Error('This file is not a valid or readable PDF document.') as PdfLoadError;
    e.code = 'INVALID_PDF';
    return e;
  }
  const e = new Error(errObj?.message || 'Unable to load this PDF document.') as PdfLoadError;
  e.code = 'LOAD_ERROR';
  return e;
}

export async function destroyPdfJsDocument(doc: PDFDocumentProxy | null | undefined): Promise<void> {
  if (!doc) return;
  const destroyable = doc as PDFDocumentProxy & { destroy?: () => Promise<void> };
  if (typeof destroyable.destroy === 'function') {
    await destroyable.destroy();
  } else if (typeof doc.cleanup === 'function') {
    await doc.cleanup();
  }
}

/**
 * Loads a PDF into PDF.js using a fresh Uint8Array copy so callers can reuse their source bytes.
 * Callers MUST call `await destroyPdfJsDocument(doc)` when finished to release memory and worker resources.
 */
export async function loadPdfJsDocument(
  bytes: Uint8Array | ArrayBuffer,
  password?: string,
): Promise<PDFDocumentProxy> {
  ensurePdfJsWorker();
  const source = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes);

  const loadingTask = pdfjsLib.getDocument({
    data: source,
    password,
    useSystemFonts: true,
  });

  try {
    return await loadingTask.promise;
  } catch (error) {
    try {
      await loadingTask.destroy();
    } catch {
      // Ignore cleanup failures
    }
    throw classifyPdfJsError(error);
  }
}

/** Reads page dimensions and releases the temporary PDF.js page proxy immediately. */
export async function getPdfPageSize(
  doc: PDFDocumentProxy,
  pageNumber: number,
): Promise<{ width: number; height: number }> {
  const page = await doc.getPage(pageNumber);
  try {
    const viewport = page.getViewport({ scale: 1 });
    return { width: viewport.width, height: viewport.height };
  } finally {
    page.cleanup();
  }
}

export interface RenderPdfCanvasOptions {
  transparentBackground?: boolean;
  signal?: AbortSignal;
}

export async function renderPdfPageToCanvas(
  doc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1,
  rotationOffset = 0,
  options: RenderPdfCanvasOptions = {},
): Promise<{ width: number; height: number }> {
  const page = await doc.getPage(pageNumber);
  try {
    const totalRotation = (page.rotate + rotationOffset + 360) % 360;
    const viewport = page.getViewport({ scale, rotation: totalRotation });
    const width = Math.max(1, Math.floor(viewport.width));
    const height = Math.max(1, Math.floor(viewport.height));
    const dimensionCheck = validateOutputDimensions(width, height);
    if (!dimensionCheck.valid) {
      throw new Error(
        `PDF page ${pageNumber} is too large to render safely: ${dimensionCheck.error} Reduce the render scale or export fewer pages.`,
      );
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context for PDF rendering.');
    }

    canvas.width = width;
    canvas.height = height;

    if (options.transparentBackground) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    const renderTask = page.render({
      canvasContext: ctx,
      viewport,
      canvas,
      background: options.transparentBackground ? 'rgba(0,0,0,0)' : '#ffffff',
    });

    const onAbort = () => {
      try {
        renderTask.cancel();
      } catch {
        // Ignore already-completed render tasks
      }
    };

    if (options.signal) {
      if (options.signal.aborted) {
        onAbort();
        throw new DOMException('Render was cancelled.', 'AbortError');
      }
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    try {
      await renderTask.promise;
    } catch (error) {
      if (
        options.signal?.aborted ||
        (error instanceof Error && error.name === 'RenderingCancelledException')
      ) {
        throw new DOMException('Render was cancelled.', 'AbortError');
      }
      throw error;
    } finally {
      options.signal?.removeEventListener('abort', onAbort);
    }

    return { width: canvas.width, height: canvas.height };
  } finally {
    page.cleanup();
  }
}

export async function renderPdfPageToDataUrl(
  doc: PDFDocumentProxy,
  pageNumber: number,
  options: { scale?: number; format?: 'image/png' | 'image/jpeg' | 'image/webp'; quality?: number; rotationOffset?: number } = {},
): Promise<{ dataUrl: string; width: number; height: number }> {
  const { scale = 0.5, format = 'image/jpeg', quality = 0.82, rotationOffset = 0 } = options;
  const canvas = document.createElement('canvas');
  try {
    const dims = await renderPdfPageToCanvas(doc, pageNumber, canvas, scale, rotationOffset);
    const dataUrl = canvas.toDataURL(format, quality);
    return { dataUrl, ...dims };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function renderPdfPageToBlob(
  doc: PDFDocumentProxy,
  pageNumber: number,
  options: {
    scale?: number;
    format?: 'image/png' | 'image/jpeg' | 'image/webp';
    quality?: number;
    transparentBackground?: boolean;
    grayscale?: boolean;
    signal?: AbortSignal;
  } = {},
): Promise<{ blob: Blob; width: number; height: number }> {
  const {
    scale = 1.5,
    format = 'image/png',
    quality = 0.9,
    transparentBackground = false,
    grayscale = false,
    signal,
  } = options;
  const canvas = document.createElement('canvas');
  try {
    const dims = await renderPdfPageToCanvas(doc, pageNumber, canvas, scale, 0, {
      transparentBackground: transparentBackground && format !== 'image/jpeg',
      signal,
    });
    if (grayscale) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const lum = Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
          data[i] = lum;
          data[i + 1] = lum;
          data[i + 2] = lum;
        }
        ctx.putImageData(imgData, 0, 0);
      }
    }
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error(`Failed to encode page ${pageNumber} as ${format}.`));
        },
        format,
        quality,
      );
    });
    return { blob, ...dims };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export interface PdfTextSearchMatch {
  pageNumber: number;
  matchCount: number;
  snippet: string;
}

export async function searchPdfDocumentText(
  doc: PDFDocumentProxy,
  rawQuery: string,
  signal?: AbortSignal,
): Promise<PdfTextSearchMatch[]> {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const matches: PdfTextSearchMatch[] = [];

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    if (signal?.aborted) break;
    const page = await doc.getPage(pageNumber);
    try {
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ');

      const lower = text.toLowerCase();
      let idx = lower.indexOf(query);
      if (idx === -1) continue;

      let count = 0;
      const firstIndex = idx;
      while (idx !== -1) {
        count += 1;
        idx = lower.indexOf(query, idx + query.length);
      }

      const start = Math.max(0, firstIndex - 45);
      const end = Math.min(text.length, firstIndex + query.length + 65);
      const prefix = start > 0 ? '…' : '';
      const suffix = end < text.length ? '…' : '';

      matches.push({
        pageNumber,
        matchCount: count,
        snippet: `${prefix}${text.slice(start, end).trim()}${suffix}`,
      });
    } finally {
      page.cleanup();
    }
  }

  return matches;
}

export function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, 0);
  });
}
