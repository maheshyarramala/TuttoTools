import type { PDFDocumentProxy } from 'pdfjs-dist';
import { destroyPdfJsDocument, loadPdfJsDocument } from './pdfJsService';

interface CachedDocEntry {
  promise: Promise<PDFDocumentProxy>;
  refCount: number;
  destroyTimer: number | null;
}

const docCache = new WeakMap<Uint8Array, Map<string, CachedDocEntry>>();

/**
 * Acquires a shared, ref-counted PDF.js document handle for a given Uint8Array + password.
 * Avoids repeatedly re-parsing the same PDF bytes on every page turn or zoom change.
 */
export async function acquireCachedPdfDocument(
  bytes: Uint8Array,
  password?: string,
): Promise<PDFDocumentProxy> {
  const key = password ?? '';
  let byPassword = docCache.get(bytes);
  if (!byPassword) {
    byPassword = new Map();
    docCache.set(bytes, byPassword);
  }

  let entry = byPassword.get(key);
  if (entry) {
    if (entry.destroyTimer !== null) {
      window.clearTimeout(entry.destroyTimer);
      entry.destroyTimer = null;
    }
    entry.refCount += 1;
  } else {
    const promise = loadPdfJsDocument(bytes, password).catch((err) => {
      byPassword?.delete(key);
      throw err;
    });
    entry = { promise, refCount: 1, destroyTimer: null };
    byPassword.set(key, entry);
  }

  return entry.promise;
}

/**
 * Releases a ref-counted cached PDF.js document handle. Destroys it after a brief grace window
 * so instant re-mounts or page switches hit the warm document immediately.
 */
export function releaseCachedPdfDocument(bytes: Uint8Array, password?: string): void {
  const key = password ?? '';
  const byPassword = docCache.get(bytes);
  const entry = byPassword?.get(key);
  if (!entry) return;

  entry.refCount = Math.max(0, entry.refCount - 1);
  if (entry.refCount === 0 && entry.destroyTimer === null) {
    entry.destroyTimer = window.setTimeout(() => {
      if (entry.refCount === 0) {
        byPassword?.delete(key);
        void entry.promise.then((doc) => destroyPdfJsDocument(doc)).catch(() => undefined);
      }
    }, 4000);
  }
}

export interface PdfOutlineNode {
  title: string;
  pageNumber: number | null;
  children: PdfOutlineNode[];
}

/**
 * Extracts document bookmarks/outlines from an open PDF.js document with resolved 1-based page numbers.
 */
export async function extractPdfOutline(doc: PDFDocumentProxy): Promise<PdfOutlineNode[]> {
  const docAny = doc as PDFDocumentProxy & {
    getOutline?: () => Promise<Array<{ title?: string; dest?: unknown; items?: unknown[] }> | null>;
    getDestination?: (dest: string) => Promise<unknown[] | null>;
    getPageIndex?: (ref: unknown) => Promise<number>;
  };

  if (typeof docAny.getOutline !== 'function') return [];

  try {
    const rawOutline = await docAny.getOutline();
    if (!rawOutline || rawOutline.length === 0) return [];

    const resolveDestToPage = async (dest: unknown): Promise<number | null> => {
      try {
        let resolved: unknown = dest;
        if (typeof dest === 'string' && typeof docAny.getDestination === 'function') {
          resolved = await docAny.getDestination(dest);
        }
        if (Array.isArray(resolved) && resolved.length > 0) {
          const ref = resolved[0];
          if (typeof ref === 'number') {
            return Math.max(1, Math.min(doc.numPages, ref + 1));
          }
          if (ref && typeof docAny.getPageIndex === 'function') {
            const idx = await docAny.getPageIndex(ref);
            if (Number.isFinite(idx)) {
              return Math.max(1, Math.min(doc.numPages, idx + 1));
            }
          }
        }
      } catch {
        // Ignore broken bookmark destinations
      }
      return null;
    };

    const mapItems = async (
      items: Array<{ title?: string; dest?: unknown; items?: unknown[] }>,
      depth = 0,
    ): Promise<PdfOutlineNode[]> => {
      if (depth > 5) return [];
      const nodes: PdfOutlineNode[] = [];
      for (const item of items.slice(0, 200)) {
        const pageNumber = item.dest ? await resolveDestToPage(item.dest) : null;
        const children = Array.isArray(item.items)
          ? await mapItems(
              item.items as Array<{ title?: string; dest?: unknown; items?: unknown[] }>,
              depth + 1,
            )
          : [];
        nodes.push({
          title: (item.title ?? 'Untitled section').trim() || 'Untitled section',
          pageNumber,
          children,
        });
      }
      return nodes;
    };

    return mapItems(rawOutline);
  } catch {
    return [];
  }
}

export interface PdfNormalizedTextBox {
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  matchedText: string;
}

export interface PdfTextSpanOverlayItem {
  str: string;
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
  fontSizePx: number;
}

function computeViewportTextQuadBounds(
  tx: number[],
  itemWidth: number,
  itemHeight: number,
  strLength: number,
  startFrac: number,
  lenFrac: number,
  m: number[],
): { minX: number; minY: number; maxX: number; maxY: number; fontH: number } {
  const vx0 = m[0] * tx[4] + m[2] * tx[5] + m[4];
  const vy0 = m[1] * tx[4] + m[3] * tx[5] + m[5];

  const dirX = m[0] * tx[0] + m[2] * tx[1];
  const dirY = m[1] * tx[0] + m[3] * tx[1];
  const dirLen = Math.hypot(dirX, dirY);
  const bx = dirLen > 1e-6 ? dirX / dirLen : 1;
  const by = dirLen > 1e-6 ? dirY / dirLen : 0;

  const upX = m[0] * tx[2] + m[2] * tx[3];
  const upY = m[1] * tx[2] + m[3] * tx[3];
  const upLen = Math.hypot(upX, upY);
  const ux = upLen > 1e-6 ? upX / upLen : by;
  const uy = upLen > 1e-6 ? upY / upLen : -bx;

  const vpScale = Math.max(0.1, upLen > 1e-6 ? upLen / Math.max(1e-6, Math.hypot(tx[2], tx[3]) || 1) : 1);
  const fontH = Math.max(6, upLen || (itemHeight || 12) * vpScale);
  const rawAdvance = itemWidth ? itemWidth * vpScale : strLength * fontH * 0.52;
  const totalW = Math.max(4, rawAdvance);

  const sx = vx0 + bx * (totalW * startFrac);
  const sy = vy0 + by * (totalW * startFrac);
  const ex = vx0 + bx * (totalW * (startFrac + lenFrac));
  const ey = vy0 + by * (totalW * (startFrac + lenFrac));

  const ascent = fontH * 0.9;
  const descent = fontH * 0.25;

  const c1x = sx + ux * ascent;
  const c1y = sy + uy * ascent;
  const c2x = ex + ux * ascent;
  const c2y = ey + uy * ascent;
  const c3x = sx - ux * descent;
  const c3y = sy - uy * descent;
  const c4x = ex - ux * descent;
  const c4y = ey - uy * descent;

  return {
    minX: Math.min(c1x, c2x, c3x, c4x),
    maxX: Math.max(c1x, c2x, c3x, c4x),
    minY: Math.min(c1y, c2y, c3y, c4y),
    maxY: Math.max(c1y, c2y, c3y, c4y),
    fontH,
  };
}

/**
 * Extracts positioned text spans for a single page so the PDF Viewer can overlay
 * a real selectable/copyable text layer over the rendered canvas.
 */
export async function extractPageTextSpans(
  doc: PDFDocumentProxy,
  pageNumber: number,
  displayWidth: number,
  displayHeight: number,
  rotationOffset = 0,
): Promise<PdfTextSpanOverlayItem[]> {
  const page = await doc.getPage(pageNumber);
  try {
    const totalRotation = (page.rotate + rotationOffset + 360) % 360;
    const viewport = page.getViewport({ scale: 1, rotation: totalRotation });
    const content = await page.getTextContent();
    const vpW = Math.max(1, viewport.width);
    const vpH = Math.max(1, viewport.height);
    const scaleX = displayWidth / vpW;
    const scaleY = displayHeight / vpH;
    const out: PdfTextSpanOverlayItem[] = [];

    for (const raw of content.items) {
      if (!('str' in raw) || !raw.str || !('transform' in raw)) continue;
      const item = raw as { str: string; transform: number[]; width: number; height: number };
      const bounds = computeViewportTextQuadBounds(
        item.transform,
        item.width,
        item.height,
        item.str.length,
        0,
        1,
        viewport.transform,
      );

      const leftPx = bounds.minX * scaleX;
      const topPx = bounds.minY * scaleY;
      const widthPx = Math.max(2, (bounds.maxX - bounds.minX) * scaleX);
      const heightPx = Math.max(4, (bounds.maxY - bounds.minY) * scaleY);
      const fontSizePx = bounds.fontH * Math.min(scaleX, scaleY);

      if (leftPx < -50 || topPx < -50 || leftPx > displayWidth + 50 || topPx > displayHeight + 50) {
        continue;
      }

      out.push({
        str: item.str,
        leftPercent: Math.max(0, Math.min(100, (leftPx / Math.max(1, displayWidth)) * 100)),
        topPercent: Math.max(0, Math.min(100, (topPx / Math.max(1, displayHeight)) * 100)),
        widthPercent: Math.max(0.5, Math.min(100, (widthPx / Math.max(1, displayWidth)) * 100)),
        heightPercent: Math.max(0.8, Math.min(100, (heightPx / Math.max(1, displayHeight)) * 100)),
        fontSizePx: Math.max(6, fontSizePx),
      });
    }

    return out;
  } finally {
    page.cleanup();
  }
}

/**
 * Finds normalized [0..1] bounding boxes matching a literal query or RegExp across all pages.
 * Used for both visual search highlighting (PDF Viewer) and Search & Auto-Redact (Redaction Studio).
 */
export async function findPdfTextMatchBoxes(
  doc: PDFDocumentProxy,
  pattern: string | RegExp,
  options: { signal?: AbortSignal; paddingRatio?: number; pageNumbers?: number[] } = {},
): Promise<PdfNormalizedTextBox[]> {
  const regex =
    pattern instanceof RegExp
      ? new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`)
      : new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');

  if (typeof pattern === 'string' && !pattern.trim()) return [];

  const pad = options.paddingRatio ?? 0.004;
  const targetPages =
    options.pageNumbers && options.pageNumbers.length > 0
      ? options.pageNumbers
      : Array.from({ length: doc.numPages }, (_, i) => i + 1);

  const boxes: PdfNormalizedTextBox[] = [];

  for (const pageNumber of targetPages) {
    if (options.signal?.aborted) break;
    if (pageNumber < 1 || pageNumber > doc.numPages) continue;

    const page = await doc.getPage(pageNumber);
    try {
      const viewport = page.getViewport({ scale: 1 });
      const vpW = Math.max(1, viewport.width);
      const vpH = Math.max(1, viewport.height);
      const m = viewport.transform;
      const content = await page.getTextContent();

      for (const raw of content.items) {
        if (!('str' in raw) || !raw.str || !('transform' in raw)) continue;
        const item = raw as { str: string; transform: number[]; width: number; height: number };
        regex.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(item.str)) !== null) {
          if (match[0].length === 0) {
            regex.lastIndex += 1;
            continue;
          }
          const startFrac = match.index / Math.max(1, item.str.length);
          const lenFrac = match[0].length / Math.max(1, item.str.length);

          const bounds = computeViewportTextQuadBounds(
            item.transform,
            item.width,
            item.height,
            item.str.length,
            startFrac,
            lenFrac,
            m,
          );

          const rawX = bounds.minX / vpW;
          const rawW = (bounds.maxX - bounds.minX) / vpW;
          const rawY = bounds.minY / vpH;
          const rawH = (bounds.maxY - bounds.minY) / vpH;

          const x = Math.max(0, Math.min(0.99, rawX - pad));
          const y = Math.max(0, Math.min(0.99, rawY - pad));
          const width = Math.max(0.008, Math.min(1 - x, rawW + pad * 2));
          const height = Math.max(0.008, Math.min(1 - y, rawH + pad * 2));

          boxes.push({
            pageNumber,
            x,
            y,
            width,
            height,
            matchedText: match[0],
          });
        }
      }
    } finally {
      page.cleanup();
    }
  }

  return boxes;
}
