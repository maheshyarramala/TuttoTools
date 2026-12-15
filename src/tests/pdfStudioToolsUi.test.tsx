import { PDFDocument, StandardFonts } from 'pdf-lib';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../hooks/useToast';
import AdvancedPdfStudioTool from '../tools/pdf/AdvancedPdfStudioTool';
import { getToolBySlug } from '../registry/toolRegistry';

vi.mock('../components/pdf/PdfPageCanvas', () => ({
  PdfPageCanvas: ({ pageNumber }: { pageNumber: number }) => (
    <div aria-label={`Mock PDF page ${pageNumber}`} />
  ),
}));

vi.mock('../components/pdf/PdfThumbnailGrid', () => ({
  PdfThumbnailGrid: ({ items }: { items: Array<{ sourcePageNumber: number }> }) => (
    <div>{items.map((item) => <span key={item.sourcePageNumber}>Page {item.sourcePageNumber}</span>)}</div>
  ),
}));

describe('Advanced PDF Studio UI', () => {
  it('opens a multipage local PDF and exposes the studio viewer, OCR language, edit and export controls', async () => {
    const document = await PDFDocument.create();
    const font = await document.embedFont(StandardFonts.Helvetica);
    document.addPage([300, 400]).drawText('Studio page one', { x: 30, y: 350, font });
    document.addPage([320, 500]).drawText('Studio page two', { x: 30, y: 450, font });
    const bytes = await document.save();
    const file = new File([new Blob([bytes.slice().buffer])], 'two-pages.pdf', { type: 'application/pdf' });
    const tool = getToolBySlug('advanced-pdf-studio');
    expect(tool).toBeDefined();
    if (!tool) return;

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <AdvancedPdfStudioTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );
    await user.upload(screen.getByLabelText('Choose a file to process'), file);

    expect(await screen.findByText('two-pages.pdf · 2 pages')).toBeInTheDocument();
    expect(screen.getByLabelText('Search PDF text')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'OCR language' })).toHaveValue('eng');
    expect(screen.getByRole('button', { name: 'Run OCR' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export edited PDF' })).toBeInTheDocument();
    expect(screen.getByText('Page 1')).toBeInTheDocument();
    expect(screen.getByText('Page 2')).toBeInTheDocument();
  });
});
