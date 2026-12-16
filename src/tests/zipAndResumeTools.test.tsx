import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  createSampleResume,
  generateResumePdfBytes,
  processResumePhotoFile,
  RESUME_TEMPLATE_CATALOG,
} from '../services/business/resumeBuilderService';
import { readFileAsArrayBuffer } from '../services/fileService';
import {
  createZipArchive,
  inspectZipArchive,
  sanitizeZipEntryPath,
} from '../services/productivity/zipArchiveService';
import ResumeBuilderTool from '../tools/business/ResumeBuilderTool';
import ZipArchiveTool from '../tools/productivity/ZipArchiveTool';

// Valid 1x1 PNG data URL for genuine pdf-lib image embedding tests
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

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

  it('generates genuine selectable PDF bytes across all 8 templates including embedded profile photo', async () => {
    for (const tpl of RESUME_TEMPLATE_CATALOG) {
      const sample = {
        ...createSampleResume(tpl.id),
        photoDataUrl: TINY_PNG_DATA_URL,
      };
      const pdfBytes = await generateResumePdfBytes(sample);
      const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
      expect(header).toBe('%PDF-');
      expect(pdfBytes.byteLength).toBeGreaterThan(1000);
    }
  });

  it('validates photo uploads and rejects non-image files', async () => {
    const badFile = new File(['not an image'], 'notes.txt', { type: 'text/plain' });
    await expect(processResumePhotoFile(badFile)).rejects.toThrow(/valid PNG, JPG, or WebP/i);

    const pngBytes = Uint8Array.from(atob(TINY_PNG_DATA_URL.split(',')[1]), (c) => c.charCodeAt(0));
    const goodFile = new File([pngBytes], 'avatar.png', { type: 'image/png' });
    const dataUrl = await processResumePhotoFile(goodFile);
    expect(dataUrl.startsWith('data:image/')).toBe(true);
  });

  it('renders ResumeBuilderTool, switches templates, uploads photo, and customizes skill levels', async () => {
    window.localStorage.clear();
    const tool = getToolBySlug('resume-builder')!;
    renderWithProviders(<ResumeBuilderTool tool={tool} />);

    // Edit full name and verify live preview heading updates
    const nameInput = screen.getByLabelText(/Full Name/i);
    fireEvent.change(nameInput, { target: { value: 'Mahesh Engineer' } });
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2, name: 'Mahesh Engineer' })).toBeInTheDocument();
    });

    // Switch to Classic Biodata template without losing user name
    fireEvent.click(screen.getByRole('button', { name: /Classic Biodata/i }));
    const preview = screen.getByRole('article', { name: /Live Resume Preview/i });
    expect(within(preview).getByText('Personal Details')).toBeInTheDocument();
    expect(within(preview).getByText('Declaration')).toBeInTheDocument();

    // Switch to Yellow Spotlight template and verify Interests + dot skills appear
    fireEvent.click(screen.getByRole('button', { name: /Yellow Spotlight/i }));
    expect(within(preview).getByRole('heading', { level: 3, name: /Interests/i })).toBeInTheDocument();

    // Upload a profile photo and confirm preview renders it + Remove Photo works
    const photoInput = screen.getByLabelText(/Upload Profile Photo/i);
    const pngBytes = Uint8Array.from(atob(TINY_PNG_DATA_URL.split(',')[1]), (c) => c.charCodeAt(0));
    const avatarFile = new File([pngBytes], 'portrait.png', { type: 'image/png' });
    fireEvent.change(photoInput, { target: { files: [avatarFile] } });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Remove Photo/i })).toBeInTheDocument();
    });
    expect(screen.getByAltText('Uploaded profile preview')).toBeInTheDocument();

    // Edit custom skills & adjust rating level
    fireEvent.click(screen.getByRole('button', { name: /Skills \(/i }));
    const skillBox = screen.getByPlaceholderText(/Add comma-separated skills/i);
    fireEvent.change(skillBox, { target: { value: 'Rust, WebAssembly' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));

    expect(screen.getByLabelText('Remove skill Rust')).toBeInTheDocument();
    const level5Btn = screen.getByRole('button', { name: 'Set Rust level 5' });
    fireEvent.click(level5Btn);
    expect(level5Btn).toHaveAttribute('aria-pressed', 'true');

    // Also add an Interest via Languages & More tab
    fireEvent.click(screen.getByRole('button', { name: /Languages & More/i }));
    const interestBox = screen.getByPlaceholderText(/Add interests/i);
    fireEvent.change(interestBox, { target: { value: 'Astrophotography' } });
    fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));
    expect(screen.getByLabelText('Remove interest Astrophotography')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /Download ATS PDF/i })).toBeInTheDocument();
  });
});
