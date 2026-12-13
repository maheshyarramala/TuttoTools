import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { FileUploader, ToolWorkspace } from '../components/engine';
import { useProcessingLifecycle } from '../hooks/useProcessingLifecycle';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug, getToolEngineSpec, isToolExecutable } from '../registry/toolRegistry';
import { createBlobOutput, createTextOutput } from '../services/fileService';
import type { ToolProcessor } from '../types/engine';

function makeValidPdf(name: string): File {
  const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0x25]);
  return new File([bytes], name, { type: 'application/pdf', lastModified: Date.now() });
}

function Harness({
  processor,
  multiple = true,
}: {
  processor: ToolProcessor;
  multiple?: boolean;
}) {
  const tool = getToolBySlug('pdf-merger')!;
  const lifecycle = useProcessingLifecycle({
    multiple,
    validation: {
      allowedExtensions: ['.pdf'],
      allowedMimeTypes: ['application/pdf'],
      maxFileSizeBytes: 5 * 1024 * 1024,
      maxFiles: 3,
      minFiles: 1,
      verifySignature: true,
    },
    processor,
  });

  return (
    <ToolWorkspace
      tool={tool}
      showDetailsSections={false}
      status={lifecycle.status}
      progress={lifecycle.progress}
      error={lifecycle.error}
      outputs={lifecycle.outputs}
      primaryActionLabel="Run Test Processor"
      primaryActionDisabled={lifecycle.status !== 'ready' && lifecycle.status !== 'completed'}
      supportsCancel
      supportsZipDownload
      onPrimaryAction={() => void lifecycle.startProcessing()}
      onCancel={lifecycle.cancelProcessing}
      onRetry={lifecycle.retryProcessing}
      onReset={lifecycle.resetWorkspace}
      onRemoveOutput={lifecycle.removeOutput}
      inputPanel={
        <FileUploader
          files={lifecycle.files}
          onFilesSelected={lifecycle.addFiles}
          onRemoveFile={lifecycle.removeFile}
          onClearAll={lifecycle.clearFiles}
          onReorderFiles={lifecycle.reorderFiles}
          validationRules={{
            allowedExtensions: ['.pdf'],
            allowedMimeTypes: ['application/pdf'],
            maxFileSizeBytes: 5 * 1024 * 1024,
            maxFiles: 3,
          }}
          validationErrors={lifecycle.validationErrors}
          validationWarnings={lifecycle.validationWarnings}
          multiple={multiple}
        />
      }
    />
  );
}

function renderHarness(processor: ToolProcessor, multiple = true) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>
          <Harness processor={processor} multiple={multiple} />
        </MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Tool Engine Components & Lifecycle', () => {
  it('connects registry tools to default engine specs and distinguishes active vs coming-soon executability', () => {
    const merger = getToolBySlug('pdf-merger')!;
    const spec = getToolEngineSpec(merger);

    expect(spec.inputMode).toBe('multiple-files');
    expect(spec.validation?.allowedExtensions).toEqual(['.pdf']);
    expect(spec.validation?.minFiles).toBe(2);
    expect(isToolExecutable(merger)).toBe(true);

    const imageCompressor = getToolBySlug('image-compressor')!;
    expect(isToolExecutable(imageCompressor)).toBe(true);

    const jsonFormatter = getToolBySlug('json-formatter')!;
    expect(isToolExecutable(jsonFormatter)).toBe(true);

    const csvViewerEditor = getToolBySlug('csv-viewer-editor')!;
    expect(isToolExecutable(csvViewerEditor)).toBe(true);

    const invoiceGenerator = getToolBySlug('invoice-generator')!;
    expect(isToolExecutable(invoiceGenerator)).toBe(true);

    const gstCalculator = getToolBySlug('gst-calculator')!;
    expect(isToolExecutable(gstCalculator)).toBe(true);

    const wordCounter = getToolBySlug('word-counter')!;
    expect(isToolExecutable(wordCounter)).toBe(true);

    const colorPicker = getToolBySlug('color-picker')!;
    expect(isToolExecutable(colorPicker)).toBe(true);

    const qrCodeGenerator = getToolBySlug('qr-code-generator')!;
    expect(isToolExecutable(qrCodeGenerator)).toBe(true);

    const unitConverter = getToolBySlug('unit-converter')!;
    expect(isToolExecutable(unitConverter)).toBe(true);

    const passwordGenerator = getToolBySlug('password-generator')!;
    expect(isToolExecutable(passwordGenerator)).toBe(true);

    const audioConverter = getToolBySlug('audio-converter')!;
    expect(isToolExecutable(audioConverter)).toBe(true);

    const fileSignatureInspector = getToolBySlug('file-signature-inspector')!;
    expect(isToolExecutable(fileSignatureInspector)).toBe(true);
  });

  it('handles valid file selection, multiple files, removal, processing, output preview, and reset with URL cleanup', async () => {
    const user = userEvent.setup();
    const createUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockImplementation(() => `blob:test-${Math.random()}`);
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const processor: ToolProcessor = async ({ files, reportProgress }) => {
      reportProgress({ percent: 50, message: 'Combining files' });
      return [
        createBlobOutput('merged-bytes', {
          label: 'Merged PDF',
          fileName: 'merged-result.pdf',
          mimeType: 'application/pdf',
        }),
        createTextOutput(`Processed ${files.length} file(s)`, {
          label: 'Summary',
          fileName: 'summary.txt',
        }),
      ];
    };

    const { unmount } = renderHarness(processor);

    const fileInput = screen.getByLabelText(/Choose files to process/i);
    const pdf1 = makeValidPdf('first.pdf');
    const pdf2 = makeValidPdf('second.pdf');

    await user.upload(fileInput, [pdf1, pdf2]);

    expect(await screen.findByText('first.pdf')).toBeInTheDocument();
    expect(screen.getByText('second.pdf')).toBeInTheDocument();
    expect(screen.getByText(/2 files selected/i)).toBeInTheDocument();

    // Remove one file
    await user.click(screen.getByRole('button', { name: 'Remove second.pdf' }));
    expect(screen.queryByText('second.pdf')).not.toBeInTheDocument();
    expect(screen.getByText(/1 file selected/i)).toBeInTheDocument();

    // Run processor
    await user.click(screen.getByRole('button', { name: /Run Test Processor/i }));

    expect(await screen.findByText('merged-result.pdf')).toBeInTheDocument();
    expect(screen.getByText('Processed 1 file(s)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download All as ZIP/i })).toBeInTheDocument();

    // Reset workspace clears files, outputs, and revokes created Object URLs
    const resetButtons = screen.getAllByRole('button', { name: /Reset/i });
    await user.click(resetButtons[0]);

    await waitFor(() => {
      expect(screen.queryByText('first.pdf')).not.toBeInTheDocument();
      expect(screen.queryByText('merged-result.pdf')).not.toBeInTheDocument();
    });
    expect(revokeUrlSpy).toHaveBeenCalled();

    unmount();
    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
  });

  it('displays validation errors for invalid files and supports drag-and-drop', async () => {
    const processor: ToolProcessor = async () => [];
    renderHarness(processor);

    const dropzone = screen.getByRole('region', { name: /File upload dropzone/i });
    const badFile = new File(['not a pdf'], 'malformed.pdf', { type: 'application/pdf' });

    fireEvent.drop(dropzone, {
      dataTransfer: { files: [badFile] },
    });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText(/does not match a valid \.pdf file signature/i)).toBeInTheDocument();
  });

  it('handles processing failures gracefully and recovers on Retry', async () => {
    const user = userEvent.setup();
    let attempt = 0;

    const flakyProcessor: ToolProcessor = async () => {
      attempt += 1;
      if (attempt === 1) {
        throw new Error('Simulated PDF parse failure');
      }
      return [createTextOutput('Recovered cleanly', { label: 'Result' })];
    };

    renderHarness(flakyProcessor);

    const fileInput = screen.getByLabelText(/Choose files to process/i);
    await user.upload(fileInput, makeValidPdf('doc.pdf'));

    await user.click(screen.getByRole('button', { name: /Run Test Processor/i }));
    expect(await screen.findByText(/Simulated PDF parse failure/i)).toBeInTheDocument();

    // Click Retry
    await user.click(screen.getByRole('button', { name: /Retry/i }));
    expect(await screen.findByText('Recovered cleanly')).toBeInTheDocument();
  });

  it('renders mobile-friendly touch targets and accessible labels', () => {
    const processor: ToolProcessor = async () => [];
    renderHarness(processor);

    const browseButton = screen.getByRole('button', { name: /Browse Files/i });
    expect(browseButton.className).toContain('min-h-[44px]');

    const actionButton = screen.getByRole('button', { name: /Run Test Processor/i });
    expect(actionButton.className).toContain('min-h-11');
    expect(actionButton.className).toContain('w-full');
    expect(screen.getByRole('region', { name: /Tool workspace/i }).parentElement?.className).toContain('toolora-tool-workspace');
  });
});
