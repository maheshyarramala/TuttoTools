import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { createPdfBooklet } from './pdfBookletService';

describe('PDF booklet imposition', () => {
  it('pads a 5-page PDF to 8 logical pages and creates two duplex sheets', async () => {
    const source = await PDFDocument.create();
    for (let index = 0; index < 5; index += 1) source.addPage([300 + index * 5, 400]);
    const result = await createPdfBooklet(new Uint8Array(await source.save()));
    const output = await PDFDocument.load(result.bytes);
    expect(result.sourcePages).toBe(5);
    expect(result.paddedPages).toBe(8);
    expect(result.outputSheets).toBe(2);
    expect(output.getPageCount()).toBe(4);
    expect(output.getPage(0).getSize().width).toBeGreaterThan(output.getPage(0).getSize().height);
  });

  it('rejects an empty document', async () => {
    await expect(createPdfBooklet(new Uint8Array())).rejects.toThrow(/empty/i);
  });
});
