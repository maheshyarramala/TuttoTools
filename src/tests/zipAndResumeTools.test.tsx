import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  createSampleResume,
  generateResumePdfBytes,
} from '../services/business/resumeBuilderService';
import { readFileAsArrayBuffer } from '../services/fileService';
import {
  createZipArchive,
  inspectZipArchive,
  sanitizeZipEntryPath,
} from '../services/productivity/zipArchiveService';
import ResumeBuilderTool from '../tools/business/ResumeBuilderTool';
import ZipArchiveTool from '../tools/productivity/ZipArchiveTool';

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('ZIP Archive & Resume Builder Tools', () => {
  it('sanitizes zip paths against traversal and performs full ZIP create + inspect + extract round-trip', async () => {
    expect(sanitizeZipEntryPath('../../etc/passwd')).toBe('etc/passwd');
    expect(sanitizeZipEntryPath('/docs/report final.txt')).toBe('docs/report-final.txt');

    const fileA = new File(['hello tuttotools'], 'notes.txt', { type: 'text/plain' });
    const fileB = new File(['col1,col2\n1,2'], 'sheet.csv', { type: 'text/csv' });

    const created = await createZipArchive([{ file: fileA }, { file: fileB }], {
      zipFileName: 'bundle-test',
      compression: 'balanced',
    });

    expect(created.fileName).toBe('bundle-test.zip');
    expect(created.entryCount).toBe(2);
    expect(created.outputBytes).toBeGreaterThan(20);

    const zipBytes = await readFileAsArrayBuffer(created.blob);
    const zipFile = new File([zipBytes], created.fileName, { type: 'application/zip' });
    const inspected = await inspectZipArchive(zipFile);

    expect(inspected.fileCount).toBe(2);
    expect(inspected.entries.map((e) => e.path)).toEqual(
      expect.arrayContaining(['notes.txt', 'sheet.csv']),
    );

    const extractedNotes = await inspected.extractFileBlob('notes.txt');
    const text = new TextDecoder().decode(await readFileAsArrayBuffer(extractedNotes));
    expect(text).toBe('hello tuttotools');
  });

  it('rejects non-ZIP disguised files during inspectZipArchive', async () => {
    const fakeZip = new File(['%PDF-1.7 fake content'], 'bad.zip', { type: 'application/zip' });
    await expect(inspectZipArchive(fakeZip)).rejects.toThrow(/appears to be PDF/i);
  });

  it('renders ZipArchiveTool mode tabs cleanly', () => {
    const tool = getToolBySlug('zip-archive-extractor')!;
    renderWithProviders(<ZipArchiveTool tool={tool} />);
    expect(screen.getByRole('tab', { name: /Create ZIP Archive/i })).toBeInTheDocument();
    const extractTab = screen.getByRole('tab', { name: /Unzip & Inspect ZIP/i });
    fireEvent.click(extractTab);
    expect(screen.getByRole('button', { name: /Choose \.zip File/i })).toBeInTheDocument();
  });

  it('generates genuine selectable PDF bytes for Resume Builder', async () => {
    const sample = createSampleResume();
    const pdfBytes = await generateResumePdfBytes(sample);
    const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
    expect(header).toBe('%PDF-');
    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
  });

  it('renders ResumeBuilderTool and updates live preview when editing name and skills', async () => {
    window.localStorage.clear();
    const tool = getToolBySlug('resume-builder')!;
    renderWithProviders(<ResumeBuilderTool tool={tool} />);

    const nameInput = screen.getByLabelText(/Full Name/i);
    fireEvent.change(nameInput, { target: { value: 'Mahesh Engineer' } });
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Mahesh Engineer' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Skills \(/i }));
    const skillBox = screen.getByPlaceholderText(/Add comma-separated skills/i);
    fireEvent.change(skillBox, { target: { value: 'Rust, WebAssembly' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));

    expect(screen.getByLabelText('Remove skill Rust')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download ATS PDF/i })).toBeInTheDocument();
  });
});
