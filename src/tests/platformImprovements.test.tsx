import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument } from 'pdf-lib';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FileUploader } from '../components/engine/FileUploader';
import { OutputPanel } from '../components/engine/OutputPanel';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  loadSavedCompanyProfile,
  saveCompanyProfileLocally,
} from '../services/business/businessDocTypes';
import { revokeMemeObjectUrl } from '../services/image/memeVideoExporter';
import { createInitialThumbnailDocument } from '../services/image/thumbnail/thumbnailTemplates';
import {
  clearThumbnailDraft,
  loadThumbnailDraft,
  parseThumbnailProjectJson,
  saveThumbnailDraft,
  serializeThumbnailProject,
} from '../services/image/thumbnail/thumbnailStorage';
import * as pdfJsService from '../services/pdf/pdfJsService';
import { createRedactedPdf } from '../services/pdf/pdfRedactionService';
import {
  clearToolHandoff,
  consumeToolHandoff,
  getHandoffDestinationsForOutput,
  peekToolHandoff,
  stageToolHandoff,
} from '../services/toolHandoffService';
import PayslipGeneratorTool from '../tools/business/PayslipGeneratorTool';
import ProfitLossStatementTool from '../tools/business/ProfitLossStatementTool';
import CreativeStudioTool from '../tools/image/CreativeStudioTool';
import YouTubeThumbnailStudio from '../tools/image/thumbnail/YouTubeThumbnailStudio';
import type { ToolOutputItem } from '../types/engine';

// Minimal valid 1x1 PNG bytes for pdf-lib embedPng in jsdom
const ONE_BY_ONE_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

function renderWithProviders(ui: React.ReactElement, initialEntries: string[] = ['/']) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Platform-Wide Improvements Verification', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearToolHandoff();
    clearThumbnailDraft();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearToolHandoff();
  });

  describe('Cross-tool handoff service & OutputPanel integration', () => {
    it('stages, peeks, and consumes a handoff file exactly once', () => {
      const blob = new Blob(['png-data'], { type: 'image/png' });
      stageToolHandoff('image-compressor', blob, 'photo.png', 'background-removal');

      const peeked = peekToolHandoff('image-compressor');
      expect(peeked).not.toBeNull();
      expect(peeked?.file.name).toBe('photo.png');
      expect(peekToolHandoff('pdf-merger')).toBeNull();

      const consumed = consumeToolHandoff('image-compressor');
      expect(consumed?.file.name).toBe('photo.png');
      expect(consumeToolHandoff('image-compressor')).toBeNull();
    });

    it('recommends contextual destinations by MIME type and filters out currentSlug', () => {
      const imageDests = getHandoffDestinationsForOutput(
        'image/png',
        'hero.png',
        'youtube-thumbnail-maker',
      );
      expect(imageDests.length).toBeGreaterThan(0);
      expect(imageDests.some((d) => d.slug === 'youtube-thumbnail-maker')).toBe(false);
      expect(imageDests.some((d) => d.slug === 'image-compressor')).toBe(true);

      const pdfDests = getHandoffDestinationsForOutput(
        'application/pdf',
        'report.pdf',
        'pdf-compressor',
      );
      expect(pdfDests.some((d) => d.slug === 'pdf-compressor')).toBe(false);
      expect(pdfDests.some((d) => d.slug === 'pdf-signer')).toBe(true);

      const audioDests = getHandoffDestinationsForOutput('audio/mpeg', 'track.mp3');
      expect(audioDests.some((d) => d.slug === 'audio-trimmer')).toBe(true);

      const videoDests = getHandoffDestinationsForOutput('video/mp4', 'clip.mp4');
      expect(videoDests.some((d) => d.slug === 'video-to-audio-converter')).toBe(true);
    });

    it('renders "Continue in:" actions inside Router and stages handoff on click, while staying safe without Router', async () => {
      const user = userEvent.setup();
      const outputItem: ToolOutputItem = {
        id: 'out-1',
        label: 'compressed.png',
        fileName: 'compressed.png',
        kind: 'image',
        mimeType: 'image/png',
        sizeBytes: 512,
        blob: new Blob(['abc'], { type: 'image/png' }),
      };

      // Safe outside Router (no crash, no handoff buttons)
      const outside = render(
        <ToastProvider>
          <OutputPanel outputs={[outputItem]} />
        </ToastProvider>,
      );
      expect(screen.getByText('compressed.png')).toBeInTheDocument();
      expect(screen.queryByText(/Continue in:/i)).not.toBeInTheDocument();
      outside.unmount();

      // Inside Router: clicking a destination stages handoff and navigates
      renderWithProviders(
        <Routes>
          <Route path="/tools/image-compressor" element={<OutputPanel outputs={[outputItem]} />} />
          <Route path="/tools/youtube-thumbnail-maker" element={<div>Thumbnail Destination</div>} />
        </Routes>,
        ['/tools/image-compressor'],
      );

      expect(screen.getByText(/Continue in:/i)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Compress Image/i })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: /Send to/i }));
      await user.click(screen.getByRole('menuitem', { name: /YouTube Thumbnail/i }));
      expect(screen.getByText('Thumbnail Destination')).toBeInTheDocument();

      const staged = consumeToolHandoff('youtube-thumbnail-maker');
      expect(staged?.file.name).toBe('compressed.png');
    });
  });

  describe('FileUploader global clipboard paste', () => {
    it('accepts pasted files from Ctrl+V when not focused in a text input, and ignores paste inside inputs', () => {
      const onFilesSelected = vi.fn();
      render(
        <div>
          <input aria-label="Unrelated text field" type="text" />
          <FileUploader
            files={[]}
            onFilesSelected={onFilesSelected}
            onRemoveFile={vi.fn()}
            onClearAll={vi.fn()}
          />
        </div>,
      );

      const pastedFile = new File(['img-bytes'], 'clipboard-shot.png', { type: 'image/png' });

      // Focused inside text input -> should NOT intercept paste
      const input = screen.getByLabelText('Unrelated text field');
      input.focus();
      const inputPasteEvent = new Event('paste', { bubbles: true });
      Object.defineProperty(inputPasteEvent, 'clipboardData', {
        value: { files: [pastedFile] },
      });
      fireEvent(input, inputPasteEvent);
      expect(onFilesSelected).not.toHaveBeenCalled();

      // Blur input -> global paste SHOULD forward the file
      input.blur();
      const globalPasteEvent = new Event('paste', { bubbles: true });
      Object.defineProperty(globalPasteEvent, 'clipboardData', {
        value: { files: [pastedFile] },
      });
      fireEvent(window, globalPasteEvent);
      expect(onFilesSelected).toHaveBeenCalledTimes(1);
      expect(onFilesSelected.mock.calls[0][0][0].name).toBe('clipboard-shot.png');
    });
  });

  describe('YouTube Thumbnail Maker draft persistence & JSON project export/import', () => {
    it('saves, loads, serializes, and sanitizes ephemeral blob: URLs safely', () => {
      const doc = createInitialThumbnailDocument('tpl-tech-ai');
      doc.background.mode = 'image';
      doc.background.imageUrl = 'blob:http://localhost:3000/ephemeral-bg';
      doc.layers.push({
        id: 'blob-subject',
        type: 'subject',
        name: 'Temporary Subject',
        x: 70,
        y: 55,
        width: 40,
        height: 60,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        imageUrl: 'blob:http://localhost:3000/ephemeral-subject',
        isObjectUrl: true,
        flipX: false,
        glowEnabled: false,
        glowColor: '#ffffff',
        glowBlur: 0,
        shadowEnabled: true,
      });

      expect(saveThumbnailDraft(doc)).toBe(true);
      const loaded = loadThumbnailDraft();
      expect(loaded).not.toBeNull();
      // Ephemeral blob: background falls back to gradient and blob-only subject is stripped
      expect(loaded?.doc.background.mode).toBe('gradient');
      expect(loaded?.doc.background.imageUrl).toBeNull();
      expect(loaded?.doc.layers.some((l) => l.id === 'blob-subject')).toBe(false);

      const json = serializeThumbnailProject(loaded!.doc);
      const parsed = parseThumbnailProjectJson(json);
      expect(parsed.templateId).toBe('tpl-tech-ai');
      expect(() => parseThumbnailProjectJson('{"invalid":true}')).toThrow(/Invalid YouTube Thumbnail/i);
    });

    it('shows Restore Draft banner when a saved draft exists and renders Save/Load Project actions', async () => {
      const tool = getToolBySlug('youtube-thumbnail-maker');
      expect(tool).toBeDefined();
      const doc = createInitialThumbnailDocument('tpl-tech-ai');
      saveThumbnailDraft(doc);

      renderWithProviders(<YouTubeThumbnailStudio tool={tool!} />, ['/tools/youtube-thumbnail-maker']);

      expect(screen.getByRole('button', { name: /Restore Draft/i })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Save Project/i })).toBeInTheDocument();
      expect(screen.getByText(/Load Project/i)).toBeInTheDocument();
    });
  });

  describe('Shared Company Profile across Business Document tools', () => {
    it('applies saved Company Profile in Payslip Generator and Profit & Loss Statement', async () => {
      const user = userEvent.setup();
      saveCompanyProfileLocally({
        sender: {
          name: 'Tutto Innovations Pvt Ltd',
          address: '42 Tech Park, Bengaluru',
          email: 'finance@tutto.example',
          phone: '+91 98765 43210',
        },
        currency: 'EUR',
      });
      expect(loadSavedCompanyProfile()?.sender.name).toBe('Tutto Innovations Pvt Ltd');

      const payslipTool = getToolBySlug('payslip-generator')!;
      const payslipView = renderWithProviders(<PayslipGeneratorTool tool={payslipTool} />, [
        '/tools/payslip-generator',
      ]);
      const applyPayslipBtn = screen.getByRole('button', { name: /Use Saved Company/i });
      await user.click(applyPayslipBtn);
      expect(screen.getByDisplayValue('Tutto Innovations Pvt Ltd')).toBeInTheDocument();
      payslipView.unmount();

      const pnlTool = getToolBySlug('profit-loss-statement-generator')!;
      renderWithProviders(<ProfitLossStatementTool tool={pnlTool} />, [
        '/tools/profit-loss-statement-generator',
      ]);
      const applyPnlBtn = screen.getByRole('button', { name: /Use Saved Company/i });
      await user.click(applyPnlBtn);
      expect(screen.getByDisplayValue('Tutto Innovations Pvt Ltd')).toBeInTheDocument();
    });
  });

  describe('PDF Redaction selective page rasterization', () => {
    it('preserves untouched pages as vector in selective mode and flattens all pages in full mode', async () => {
      const pdfDoc = await PDFDocument.create();
      pdfDoc.addPage([400, 600]);
      pdfDoc.addPage([400, 600]);
      const sourceBytes = await pdfDoc.save();

      const fakeCtx = {
        fillStyle: '#ffffff',
        globalAlpha: 1,
        globalCompositeOperation: 'source-over',
        fillRect: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
      } as unknown as CanvasRenderingContext2D;

      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(fakeCtx);
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
        cb(new Blob([ONE_BY_ONE_PNG_BYTES], { type: 'image/png' }));
      });

      const fakePage = {
        getViewport: ({ scale }: { scale: number }) => ({
          width: 400 * scale,
          height: 600 * scale,
        }),
        render: () => ({
          promise: Promise.resolve(),
          cancel: vi.fn(),
        }),
        cleanup: vi.fn(),
      };

      vi.spyOn(pdfJsService, 'loadPdfJsDocument').mockResolvedValue({
        numPages: 2,
        getPage: vi.fn().mockResolvedValue(fakePage),
      } as unknown as Awaited<ReturnType<typeof pdfJsService.loadPdfJsDocument>>);
      vi.spyOn(pdfJsService, 'destroyPdfJsDocument').mockResolvedValue(undefined);

      const rects = [{ pageNumber: 1, x: 0.1, y: 0.1, width: 0.3, height: 0.1 }];

      const selectiveResult = await createRedactedPdf(
        sourceBytes,
        rects,
        150,
        undefined,
        undefined,
        'selective',
      );
      expect(selectiveResult.mode).toBe('selective');
      expect(selectiveResult.pageCount).toBe(2);
      expect(selectiveResult.rasterizedPageCount).toBe(1);
      expect(selectiveResult.preservedPageCount).toBe(1);

      const loadedSelective = await PDFDocument.load(selectiveResult.bytes);
      expect(loadedSelective.getPageCount()).toBe(2);

      const fullResult = await createRedactedPdf(
        sourceBytes,
        rects,
        150,
        undefined,
        undefined,
        'full',
      );
      expect(fullResult.mode).toBe('full');
      expect(fullResult.rasterizedPageCount).toBe(2);
      expect(fullResult.preservedPageCount).toBe(0);
    });
  });

  describe('CreativeStudio presets & Meme object URL revocation', () => {
    it('revokes blob: URLs safely and ignores non-blob URLs', () => {
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      revokeMemeObjectUrl('blob:https://tuttotools.pages.dev/abc');
      expect(revokeSpy).toHaveBeenCalledTimes(1);
      revokeMemeObjectUrl('https://tuttotools.pages.dev/static.mp3');
      revokeMemeObjectUrl(null);
      expect(revokeSpy).toHaveBeenCalledTimes(1);
    });

    it('exposes Pinterest, X header, and LinkedIn cover banner presets in Social Media Post Maker', async () => {
      const postTool = getToolBySlug('social-media-post-maker')!;
      renderWithProviders(<CreativeStudioTool tool={postTool} />, ['/tools/social-media-post-maker']);

      await waitFor(() => {
        expect(screen.getByText(/Pinterest vertical pin/i)).toBeInTheDocument();
        expect(screen.getByText(/X \/ Twitter header banner/i)).toBeInTheDocument();
        expect(screen.getByText(/LinkedIn cover banner/i)).toBeInTheDocument();
      });
    });
  });

  describe('Dead-code cleanup & bounded PWA runtime cache', () => {
    it('removed orphaned unrouted social tool files while keeping SocialLinkProcessor intact', () => {
      const removedFiles = [
        'src/tools/social/MediaLinkPreviewTool.tsx',
        'src/tools/social/VideoLinkDownloaderTool.tsx',
        'src/tools/social/VideoAspectRatioConverterTool.tsx',
        'src/tools/social/VideoFrameExtractorTool.tsx',
        'src/tools/social/VideoMetadataInspectorTool.tsx',
        'src/tools/social/VideoThumbnailExtractorTool.tsx',
      ];
      for (const rel of removedFiles) {
        expect(existsSync(path.resolve(process.cwd(), rel))).toBe(false);
      }
      expect(
        existsSync(path.resolve(process.cwd(), 'src/components/social/SocialLinkProcessor.tsx')),
      ).toBe(true);
    });

    it('ships bounded runtime caching in public/sw.js under tuttotools-shell-v4', () => {
      const sw = readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
      expect(sw).toContain("const CACHE_PREFIX = 'tuttotools-shell-'");
      expect(sw).toContain('const CACHE_NAME = `${CACHE_PREFIX}v4`');
      expect(sw).toContain('MAX_RUNTIME_ASSET_ENTRIES');
      expect(sw).toContain('trimRuntimeCache');
    });
  });
});
