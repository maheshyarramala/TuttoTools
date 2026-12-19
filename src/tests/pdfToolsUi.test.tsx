import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument } from 'pdf-lib';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import { protectPdfWithPassword } from '../services/pdf/pdfCryptoService';
import AddPageNumbersTool from '../tools/pdf/AddPageNumbersTool';
import ExtractPdfPagesTool from '../tools/pdf/ExtractPdfPagesTool';
import PdfCompressorTool from '../tools/pdf/PdfCompressorTool';
import PdfMergerTool from '../tools/pdf/PdfMergerTool';
import PdfPageReorderTool from '../tools/pdf/PdfPageReorderTool';
import PdfProtectUnlockTool from '../tools/pdf/PdfProtectUnlockTool';
import PdfRotatorTool from '../tools/pdf/PdfRotatorTool';
import PdfSignerTool from '../tools/pdf/PdfSignerTool';
import PdfSplitterTool from '../tools/pdf/PdfSplitterTool';
import PdfToImageTool from '../tools/pdf/PdfToImageTool';
import PdfToWordTextTool from '../tools/pdf/PdfToWordTextTool';
import PdfViewerMetadataTool from '../tools/pdf/PdfViewerMetadataTool';
import PdfWatermarkTool from '../tools/pdf/PdfWatermarkTool';

// Mock PDF.js rendering layer cleanly for jsdom (which has no native Canvas 2D / Web Worker PDF renderer)
vi.mock('../services/pdf/pdfJsService', () => ({
  ensurePdfJsWorker: vi.fn(),
  destroyPdfJsDocument: vi.fn(async () => undefined),
  loadPdfJsDocument: vi.fn(async () => ({
    numPages: 2,
    getPage: vi.fn(async () => ({
      rotate: 0,
      getViewport: () => ({ width: 595, height: 842 }),
      render: () => ({ promise: Promise.resolve() }),
      getTextContent: async () => ({ items: [{ str: 'Quarterly Invoice Summary' }] }),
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
  searchPdfDocumentText: vi.fn(async () => [
    { pageNumber: 1, matchCount: 1, snippet: 'Quarterly Invoice Summary' },
  ]),
  yieldToMainThread: vi.fn(async () => undefined),
}));

async function makeRealPdfFile(
  fileName: string,
  pageCount: number,
  title?: string,
): Promise<File> {
  const doc = await PDFDocument.create();
  if (title) doc.setTitle(title);
  for (let i = 0; i < pageCount; i += 1) {
    doc.addPage([595, 842]);
  }
  const bytes = await doc.save();
  return new File([new Uint8Array(bytes)], fileName, { type: 'application/pdf' });
}

function renderTool(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Phase 3 PDF Tools UI Workflows', () => {
  it('PDF Merger: uploads two PDFs, displays page counts, merges locally, and shows download button', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-merger')!;
    renderTool(<PdfMergerTool tool={tool} />);

    const input = screen.getByLabelText(/Choose files to process/i);
    const pdf1 = await makeRealPdfFile('first.pdf', 2);
    const pdf2 = await makeRealPdfFile('second.pdf', 3);

    fireEvent.change(input, { target: { files: [pdf1, pdf2] } });

    expect(await screen.findByText(/2 pages/i)).toBeInTheDocument();
    expect(await screen.findByText(/3 pages/i)).toBeInTheDocument();
    expect(screen.getByText(/5 total pages/i)).toBeInTheDocument();

    const mergeButton = screen.getByRole('button', { name: /Merge PDFs/i });
    expect(mergeButton).toBeEnabled();
    await user.click(mergeButton);

    expect(await screen.findByRole('button', { name: /Download/i })).toBeInTheDocument();
    expect(screen.getByText(/Pages: 5/i)).toBeInTheDocument();
  });

  it('PDF Splitter: validates invalid page ranges and exports multiple split PDFs with ZIP download', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-splitter')!;
    renderTool(<PdfSplitterTool tool={tool} />);

    const input = screen.getByLabelText(/Choose a file to process/i);
    const pdf = await makeRealPdfFile('multi.pdf', 4);
    fireEvent.change(input, { target: { files: [pdf] } });

    expect(await screen.findByText(/Document Pages \(4\)/i)).toBeInTheDocument();

    const rangeBox = screen.getByLabelText(/Page ranges/i);
    await user.clear(rangeBox);
    await user.type(rangeBox, '1-9');
    expect(screen.getByText(/out of range/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Split PDF/i })).toBeDisabled();

    await user.clear(rangeBox);
    await user.type(rangeBox, '1-2, 3-4');
    const splitBtn = screen.getByRole('button', { name: /Split PDF/i });
    expect(splitBtn).toBeEnabled();
    await user.click(splitBtn);

    expect(await screen.findByRole('button', { name: /Download All as ZIP/i })).toBeInTheDocument();
  });

  it('PDF Compressor: displays original vs output size and transparent explanation', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-compressor')!;
    renderTool(<PdfCompressorTool tool={tool} />);

    const input = screen.getByLabelText(/Choose a file to process/i);
    const pdf = await makeRealPdfFile('report.pdf', 2, 'Report');
    fireEvent.change(input, { target: { files: [pdf] } });

    const btn = await screen.findByRole('button', { name: /Optimize PDF/i });
    await waitFor(() => expect(btn).toBeEnabled());
    await user.click(btn);

    expect(await screen.findByText(/Optimization Result/i)).toBeInTheDocument();
    expect(screen.getByText(/Actual change/i)).toBeInTheDocument();
  });

  it('PDF Page Reorder: supports deleting a page and undoing the deletion', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-page-reorder')!;
    renderTool(<PdfPageReorderTool tool={tool} />);

    const input = screen.getByLabelText(/Choose a file to process/i);
    const pdf = await makeRealPdfFile('slides.pdf', 3);
    fireEvent.change(input, { target: { files: [pdf] } });

    expect(await screen.findByText(/3 of 3 pages kept/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Delete page 2/i }));
    expect(screen.getByText(/2 of 3 pages kept/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Undo Last Change/i }));
    expect(screen.getByText(/3 of 3 pages kept/i)).toBeInTheDocument();
  });

  it('PDF Signer: discloses visual electronic signature limitation clearly', () => {
    const tool = getToolBySlug('pdf-signer')!;
    renderTool(<PdfSignerTool tool={tool} />);

    expect(screen.getByText(/Visual electronic signature only/i)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Draw/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Type/i })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Upload/i })).toBeInTheDocument();
  });

  it('PDF to Image: renders multi-page PDF to image outputs with ZIP archive button', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-to-image')!;
    renderTool(<PdfToImageTool tool={tool} />);

    const input = screen.getByLabelText(/Choose a file to process/i);
    const pdf = await makeRealPdfFile('brochure.pdf', 2);
    fireEvent.change(input, { target: { files: [pdf] } });

    const convertBtn = await screen.findByRole('button', { name: /Convert to Images/i });
    await waitFor(() => expect(convertBtn).toBeEnabled());
    await user.click(convertBtn);

    expect(await screen.findByRole('button', { name: /Download All as ZIP/i })).toBeInTheDocument();
  });

  it('PDF Protection & Unlocking: rejects wrong password with honest error message in Unlock mode', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-protect-unlock')!;
    renderTool(<PdfProtectUnlockTool tool={tool} />);

    await user.click(screen.getByRole('tab', { name: /Unlock PDF/i }));

    const baseDoc = await PDFDocument.create();
    baseDoc.addPage([595, 842]);
    const protectedPdf = await protectPdfWithPassword(await baseDoc.save(), {
      userPassword: 'correct-password',
    });
    const protectedFile = new File([new Uint8Array(protectedPdf.bytes)], 'locked.pdf', {
      type: 'application/pdf',
    });

    const input = screen.getByLabelText(/Choose a file to process/i);
    fireEvent.change(input, { target: { files: [protectedFile] } });

    const pwdField = await screen.findByLabelText(/Authorized PDF password/i);
    await user.type(pwdField, 'wrong-password');
    await user.click(screen.getByRole('button', { name: /Unlock PDF/i }));

    expect(
      await screen.findByText(/Incorrect password\. TuttoTools does not bypass or crack/i),
    ).toBeInTheDocument();
  });

  it('PDF Viewer & Metadata: inspects document title and per-page dimensions accurately', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-viewer-metadata')!;
    renderTool(<PdfViewerMetadataTool tool={tool} />);

    const input = screen.getByLabelText(/Choose a file to process/i);
    const pdf = await makeRealPdfFile('contract.pdf', 2, 'Service Agreement 2026');
    fireEvent.change(input, { target: { files: [pdf] } });

    expect(await screen.findByText('Service Agreement 2026')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Metadata & Dimensions/i }));
    expect(screen.getByRole('heading', { name: /Document Properties/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Page Dimensions \(2\)/i })).toBeInTheDocument();
  });

  it('renders Rotator, Extract, Page Numbers, and Watermark tools cleanly with accessible controls', () => {
    const cases = [
      { slug: 'pdf-rotator', Comp: PdfRotatorTool, cta: /Export Rotated PDF/i },
      { slug: 'extract-pdf-pages', Comp: ExtractPdfPagesTool, cta: /Extract Selected Pages/i },
      { slug: 'add-pdf-page-numbers', Comp: AddPageNumbersTool, cta: /Add Page Numbers/i },
      { slug: 'pdf-watermark', Comp: PdfWatermarkTool, cta: /Apply Watermark/i },
    ];

    for (const { slug, Comp, cta } of cases) {
      const tool = getToolBySlug(slug)!;
      const { unmount } = renderTool(<Comp tool={tool} />);
      expect(screen.getByRole('heading', { name: tool.name, level: 1 })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: cta })).toBeDisabled();
      unmount();
    }
  });

  it('PDF Merger: unlocks queued encrypted PDF inline before merging', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-merger')!;
    renderTool(<PdfMergerTool tool={tool} />);

    const plainFile = await makeRealPdfFile('plain.pdf', 1);
    const baseDoc = await PDFDocument.create();
    baseDoc.addPage([595, 842]);
    const enc = await protectPdfWithPassword(await baseDoc.save(), {
      userPassword: 'merge-secret',
    });
    const lockedFile = new File([new Uint8Array(enc.bytes)], 'locked-part.pdf', {
      type: 'application/pdf',
    });

    const input = screen.getByLabelText(/Choose files to process/i);
    fireEvent.change(input, { target: { files: [plainFile, lockedFile] } });

    const pwdInput = await screen.findByLabelText(/Password for locked-part\.pdf/i);
    expect(screen.getByRole('button', { name: /Merge PDFs/i })).toBeDisabled();

    await user.type(pwdInput, 'merge-secret');
    await user.click(screen.getByRole('button', { name: /^Unlock$/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Merge PDFs/i })).toBeEnabled();
    });
  });

  it('PDF Compressor: requires unlocking encrypted files in Batch Mode before optimizing', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-compressor')!;
    renderTool(<PdfCompressorTool tool={tool} />);

    await user.click(screen.getByRole('button', { name: /Batch Mode/i }));

    const plainFile = await makeRealPdfFile('plain-batch.pdf', 1);
    const baseDoc = await PDFDocument.create();
    baseDoc.addPage([595, 842]);
    const enc = await protectPdfWithPassword(await baseDoc.save(), {
      userPassword: 'batch-secret',
    });
    const lockedFile = new File([new Uint8Array(enc.bytes)], 'locked-batch.pdf', {
      type: 'application/pdf',
    });

    const input = screen.getByLabelText(/Choose files to process/i);
    fireEvent.change(input, { target: { files: [plainFile, lockedFile] } });

    const pwdInput = await screen.findByLabelText(/Password for locked-batch\.pdf/i);
    expect(screen.getByRole('button', { name: /Optimize 2 PDFs/i })).toBeDisabled();

    await user.type(pwdInput, 'batch-secret');
    await user.click(screen.getByRole('button', { name: /^Unlock$/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Optimize 2 PDFs/i })).toBeEnabled();
    });
  });

  it('PDF to Word & Text: rejects disguised non-PDF files without %PDF- signature', async () => {
    const tool = getToolBySlug('pdf-to-word-text')!;
    renderTool(<PdfToWordTextTool tool={tool} />);

    const fakePdf = new File([new TextEncoder().encode('<html>not a pdf</html>')], 'fake.pdf', {
      type: 'application/pdf',
    });
    const input = screen.getByLabelText(/Upload PDF file/i);
    fireEvent.change(input, { target: { files: [fakePdf] } });

    expect(await screen.findByRole('alert')).toHaveTextContent(/not a valid PDF|signature/i);
  });

  it('PDF Signer: isolates Draw, Type, and Upload signature modes cleanly', async () => {
    const user = userEvent.setup();
    const tool = getToolBySlug('pdf-signer')!;
    renderTool(<PdfSignerTool tool={tool} />);

    // Type a signature in Type mode
    await user.click(screen.getByRole('tab', { name: /Type/i }));
    const typedInput = screen.getByLabelText(/Typed signature text/i);
    await user.type(typedInput, 'Alice Example');

    // Switch to Upload mode: no uploaded image yet, so "Place on Page" / "Prepared signature" must not appear
    await user.click(screen.getByRole('tab', { name: /Upload/i }));
    expect(screen.queryByAltText('Prepared signature')).not.toBeInTheDocument();

    // Switch back to Draw mode without error
    await user.click(screen.getByRole('tab', { name: /Draw/i }));
    expect(screen.getByLabelText(/Signature drawing pad/i)).toBeInTheDocument();
  });
});
