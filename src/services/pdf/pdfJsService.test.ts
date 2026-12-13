import { describe, expect, it, vi } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { getPdfPageSize, renderPdfPageToCanvas } from './pdfJsService';

describe('PDF.js page resource lifecycle', () => {
  it('cleans up the temporary page proxy after reading its dimensions', async () => {
    const cleanup = vi.fn();
    const getViewport = vi.fn(() => ({ width: 612, height: 792 }));
    const getPage = vi.fn().mockResolvedValue({ getViewport, cleanup });
    const doc = { getPage } as unknown as PDFDocumentProxy;

    await expect(getPdfPageSize(doc, 3)).resolves.toEqual({ width: 612, height: 792 });
    expect(getPage).toHaveBeenCalledWith(3);
    expect(getViewport).toHaveBeenCalledWith({ scale: 1 });
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('cleans up the temporary page proxy when dimension lookup throws', async () => {
    const cleanup = vi.fn();
    const getViewport = vi.fn(() => { throw new Error('viewport failed'); });
    const doc = {
      getPage: vi.fn().mockResolvedValue({ getViewport, cleanup }),
    } as unknown as PDFDocumentProxy;

    await expect(getPdfPageSize(doc, 1)).rejects.toThrow('viewport failed');
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
  it('rejects oversized PDF page renders before allocating a canvas backing buffer', async () => {
    const cleanup = vi.fn();
    const render = vi.fn();
    const canvas = { width: 0, height: 0, getContext: vi.fn() } as unknown as HTMLCanvasElement;
    const doc = {
      getPage: vi.fn().mockResolvedValue({
        rotate: 0,
        getViewport: vi.fn(() => ({ width: 9000, height: 9000 })),
        render,
        cleanup,
      }),
    } as unknown as PDFDocumentProxy;

    await expect(renderPdfPageToCanvas(doc, 1, canvas, 1)).rejects.toThrow(/too large to render safely/i);
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
    expect(render).not.toHaveBeenCalled();
    expect(cleanup).toHaveBeenCalledTimes(1);
  });
});
