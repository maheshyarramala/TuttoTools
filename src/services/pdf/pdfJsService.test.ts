import { describe, expect, it, vi } from 'vitest';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { getPdfPageSize } from './pdfJsService';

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
});
