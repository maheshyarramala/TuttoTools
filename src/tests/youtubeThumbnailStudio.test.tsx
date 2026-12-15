import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import * as bgRemoval from '../services/image/imageBackgroundRemoval';
import * as fileService from '../services/fileService';
import * as thumbnailRenderer from '../services/image/thumbnail/thumbnailRenderer';
import {
  THUMBNAIL_CATEGORIES,
  THUMBNAIL_TEMPLATES,
  createInitialThumbnailDocument,
} from '../services/image/thumbnail/thumbnailTemplates';
import {
  THUMBNAIL_HEIGHT,
  THUMBNAIL_WIDTH,
} from '../services/image/thumbnail/thumbnailTypes';
import CreativeStudioTool from '../tools/image/CreativeStudioTool';

function renderStudio(slug: 'youtube-thumbnail-maker' | 'photo-collage-maker' | 'social-media-post-maker') {
  const tool = getToolBySlug(slug);
  expect(tool).toBeDefined();
  return render(
    <MemoryRouter initialEntries={[`/tools/${slug}`]}>
      <ThemeProvider>
        <ToastProvider>
          <CreativeStudioTool tool={tool!} />
        </ToastProvider>
      </ThemeProvider>
    </MemoryRouter>,
  );
}

describe('YouTube Thumbnail Maker — Complete Editable Photographic Studio', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        writable: true,
        value: vi.fn(() => 'blob:mock-object-url'),
      });
    } else {
      vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:mock-${Math.random()}`);
    }
    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', {
        writable: true,
        value: vi.fn(),
      });
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('provides 12 genuinely editable photographic templates across all 12 categories with separate on-disk background & transparent PNG subject assets', () => {
    expect(THUMBNAIL_CATEGORIES).toHaveLength(12);
    expect(THUMBNAIL_TEMPLATES).toHaveLength(12);

    const uniqueCategories = new Set(THUMBNAIL_TEMPLATES.map((t) => t.categoryId));
    const uniqueBackgrounds = new Set(THUMBNAIL_TEMPLATES.map((t) => t.backgroundAssetUrl));
    const uniqueSubjects = new Set(THUMBNAIL_TEMPLATES.map((t) => t.subjectAssetUrl));

    expect(uniqueCategories.size).toBe(12);
    expect(uniqueBackgrounds.size).toBe(12);
    expect(uniqueSubjects.size).toBe(12);

    for (const tpl of THUMBNAIL_TEMPLATES) {
      // No external URLs, no legacy thumbnail-samples
      expect(tpl.backgroundAssetUrl.startsWith('/assets/thumbnail-studio/backgrounds/')).toBe(true);
      expect(tpl.subjectAssetUrl.startsWith('/assets/thumbnail-studio/subjects/')).toBe(true);
      expect(tpl.backgroundAssetUrl).not.toContain('thumbnail-samples');
      expect(tpl.subjectAssetUrl).not.toContain('thumbnail-samples');
      expect(tpl.backgroundAssetUrl).not.toBe(tpl.subjectAssetUrl);

      // Verify both independent files actually exist on disk and have valid headers
      const bgDiskPath = path.resolve('public', tpl.backgroundAssetUrl.replace(/^\//, ''));
      const subjDiskPath = path.resolve('public', tpl.subjectAssetUrl.replace(/^\//, ''));
      expect(fs.existsSync(bgDiskPath)).toBe(true);
      expect(fs.existsSync(subjDiskPath)).toBe(true);

      const bgBuf = fs.readFileSync(bgDiskPath);
      const subjBuf = fs.readFileSync(subjDiskPath);
      // JPEG magic bytes FF D8
      expect(bgBuf[0]).toBe(0xff);
      expect(bgBuf[1]).toBe(0xd8);
      // PNG magic bytes 89 50 4E 47
      expect(subjBuf[0]).toBe(0x89);
      expect(subjBuf[1]).toBe(0x50);
      expect(subjBuf[2]).toBe(0x4e);
      expect(subjBuf[3]).toBe(0x47);

      // Verify every template instantiates separate independent layers
      const doc = tpl.createDocument();
      expect(doc.background.mode).toBe('image');
      expect(doc.background.imageUrl).toBe(tpl.backgroundAssetUrl);
      const subjects = doc.layers.filter((l) => l.type === 'subject');
      const texts = doc.layers.filter((l) => l.type === 'text');
      const badges = doc.layers.filter((l) => l.type === 'badge');
      const shapes = doc.layers.filter((l) => l.type === 'shape');
      expect(subjects.length).toBeGreaterThanOrEqual(1);
      expect(subjects[0].imageUrl).toBe(tpl.subjectAssetUrl);
      expect(texts.length).toBeGreaterThanOrEqual(2);
      expect(badges.length).toBeGreaterThanOrEqual(1);
      expect(shapes.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('preserves strict CSP without unsafe-eval in public/_headers', () => {
    const headersPath = path.resolve('public/_headers');
    const content = fs.readFileSync(headersPath, 'utf8');
    expect(content).toContain('Content-Security-Policy');
    expect(content).not.toContain("'unsafe-eval'");
  });

  it('filters templates by category, loads a template, and supports background replacement, removal, solid/gradient modes, and photo adjustments', () => {
    renderStudio('youtube-thumbnail-maker');

    const filterSelect = screen.getByLabelText(/Filter templates by category/i);
    fireEvent.change(filterSelect, { target: { value: 'hindu-devotional' } });
    expect(screen.getByRole('button', { name: /Sacred Temple Diyas/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /AI Future Lab/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Sacred Temple Diyas/i }));

    // Switch to Background tab and test photo upload, adjustments, remove BG, gradient, solid
    fireEvent.click(screen.getByRole('tab', { name: /^Background$/i }));
    const bgInput = screen.getByLabelText(/Upload background photo/i);
    const customBg = new File([new Uint8Array([1, 2, 3, 4])], 'my-studio-bg.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(bgInput, { target: { files: [customBg] } });

    const brightness = screen.getByLabelText(/Background brightness/i);
    fireEvent.change(brightness, { target: { value: '125' } });
    expect(screen.getByText(/Brightness: 125%/i)).toBeInTheDocument();

    const blur = screen.getByLabelText(/Background blur/i);
    fireEvent.change(blur, { target: { value: '6' } });
    expect(screen.getByText(/Background Blur: 6px/i)).toBeInTheDocument();

    const zoom = screen.getByLabelText(/Background zoom/i);
    fireEvent.change(zoom, { target: { value: '140' } });
    expect(screen.getByText(/Crop \/ Zoom: 140%/i)).toBeInTheDocument();

    // Remove background image completely
    fireEvent.click(screen.getByRole('button', { name: /Remove BG Image/i }));
    expect(screen.getByLabelText(/Gradient start color/i)).toBeInTheDocument();

    // Switch to solid background color
    fireEvent.click(screen.getByRole('button', { name: /^Solid Color$/i }));
    expect(screen.getByLabelText(/Solid background color/i)).toBeInTheDocument();
  });

  it('automatically removes background from an uploaded subject photo locally with progress, and handles errors and cancellation cleanly', async () => {
    const mockCutoutBlob = new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], {
      type: 'image/png',
    });
    const removeSpy = vi
      .spyOn(bgRemoval, 'removeBackgroundLocally')
      .mockImplementation(async (_file, options) => {
        options?.onProgress?.({
          percent: 55,
          message: 'Isolating subject locally…',
        });
        expect(options?.signal).toBeInstanceOf(AbortSignal);
        return {
          blob: mockCutoutBlob,
          width: 420,
          height: 520,
          sizeBytes: mockCutoutBlob.size,
          engine: 'neural',
        };
      });

    renderStudio('youtube-thumbnail-maker');
    fireEvent.click(screen.getByRole('tab', { name: /^Subject$/i }));

    const uploadAutoInput = screen.getByLabelText(
      /Upload subject photo and automatically remove background/i,
    );
    const portraitFile = new File([new Uint8Array([10, 20, 30, 40])], 'creator-portrait.jpg', {
      type: 'image/jpeg',
    });
    fireEvent.change(uploadAutoInput, { target: { files: [portraitFile] } });

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(screen.getByText(/Restore original un-cut photo/i)).toBeInTheDocument();
    });

    // Test cancellation flow
    let capturedSignal: AbortSignal | undefined;
    removeSpy.mockImplementationOnce(
      (_file, options) =>
        new Promise((_resolve, reject) => {
          capturedSignal = options?.signal;
          options?.onProgress?.({ percent: 30, message: 'Downloading weights…' });
          options?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Cancelled by user', 'AbortError'));
          });
        }),
    );

    const portrait2 = new File([new Uint8Array([1, 2, 3])], 'second.webp', {
      type: 'image/webp',
    });
    fireEvent.change(uploadAutoInput, { target: { files: [portrait2] } });

    const cancelBtn = await screen.findByRole('button', { name: /Cancel Cutout/i });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(capturedSignal?.aborted).toBe(true);
    });

    // Test meaningful error display on failure
    removeSpy.mockRejectedValueOnce(new Error('Insufficient WebAssembly memory for portrait.'));
    fireEvent.change(uploadAutoInput, { target: { files: [portrait2] } });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/Insufficient WebAssembly memory for portrait/i);
  });

  it('supports full layer management: rename, reorder up/down, hide/show, lock/unlock, duplicate, delete, multiple text layers, badges, shapes, undo, redo, and reset', () => {
    renderStudio('youtube-thumbnail-maker');

    // Add a new text layer, badge, and shape
    fireEvent.click(screen.getByRole('tab', { name: /^Text & Shapes$/i }));
    fireEvent.click(screen.getByRole('button', { name: /Add Text/i }));
    const textArea = screen.getByLabelText(/Edit text content/i);
    fireEvent.change(textArea, { target: { value: 'CUSTOM LAYER TEXT' } });
    expect((textArea as HTMLTextAreaElement).value).toBe('CUSTOM LAYER TEXT');

    fireEvent.click(screen.getByRole('button', { name: /^Badge$/i }));
    fireEvent.click(screen.getByRole('button', { name: /\+ Circle/i }));

    // Open Layers tab
    fireEvent.click(screen.getByRole('tab', { name: /^Layers$/i }));
    const layerList = screen.getByRole('list', { name: /Thumbnail layers/i });
    const initialCount = within(layerList).getAllByRole('listitem').length;
    expect(initialCount).toBeGreaterThanOrEqual(8); // 5 template layers + 3 added + 1 background

    // Rename a layer
    const renameBtn = screen.getByRole('button', { name: /Rename layer Text Layer 3/i });
    fireEvent.click(renameBtn);
    const renameInput = screen.getByLabelText(/Rename Text Layer 3/i);
    fireEvent.change(renameInput, { target: { value: 'Promo Callout' } });
    fireEvent.submit(renameInput.closest('form')!);
    expect(screen.getByRole('button', { name: /^Promo Callout$/i })).toBeInTheDocument();

    // Hide & Show layer
    fireEvent.click(screen.getByRole('button', { name: /Hide Promo Callout/i }));
    expect(screen.getByRole('button', { name: /Show Promo Callout/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Show Promo Callout/i }));

    // Lock prevents deletion; unlock allows deletion
    fireEvent.click(screen.getByRole('button', { name: /Lock Promo Callout/i }));
    expect(screen.getByRole('button', { name: /Delete Promo Callout/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Unlock Promo Callout/i }));
    expect(screen.getByRole('button', { name: /Delete Promo Callout/i })).not.toBeDisabled();

    // Duplicate layer increases count by 1
    fireEvent.click(screen.getByRole('button', { name: /Duplicate Promo Callout/i }));
    expect(within(layerList).getAllByRole('listitem').length).toBe(initialCount + 1);

    // Move layer down
    fireEvent.click(screen.getByRole('button', { name: /Move Promo Callout Copy down/i }));

    // Delete duplicated layer
    fireEvent.click(screen.getByRole('button', { name: /Delete Promo Callout Copy/i }));
    expect(within(layerList).getAllByRole('listitem').length).toBe(initialCount);

    // Undo restores deleted layer; Redo deletes it again
    fireEvent.click(screen.getByRole('button', { name: /^Undo$/i }));
    expect(within(layerList).getAllByRole('listitem').length).toBe(initialCount + 1);
    fireEvent.click(screen.getByRole('button', { name: /^Redo$/i }));
    expect(within(layerList).getAllByRole('listitem').length).toBe(initialCount);

    // Toggle Safe Zones
    const safeZonesBtn = screen.getByRole('button', { name: /Safe Zones/i });
    fireEvent.click(safeZonesBtn);
    expect(safeZonesBtn).toHaveAttribute('aria-pressed', 'true');

    // Reset restores original template layer count
    fireEvent.click(screen.getByRole('button', { name: /Reset/i }));
    expect(within(layerList).getAllByRole('listitem').length).toBe(6); // 5 default layers + 1 background
  });

  it('exports full-resolution 1280x720 PNG and JPEG thumbnails without watermark', async () => {
    const fakePng = new Blob(['png-bytes'], { type: 'image/png' });
    const fakeJpg = new Blob(['jpg-bytes'], { type: 'image/jpeg' });
    const exportSpy = vi
      .spyOn(thumbnailRenderer, 'exportThumbnailBlob')
      .mockResolvedValueOnce(fakePng)
      .mockResolvedValueOnce(fakeJpg);
    const downloadSpy = vi
      .spyOn(fileService, 'downloadBlob')
      .mockImplementation((_blob, fileName) => fileName);

    renderStudio('youtube-thumbnail-maker');

    const canvas = screen.getByLabelText(/YouTube thumbnail live 1280 by 720 editable canvas/i);
    expect(canvas).toHaveAttribute('width', String(THUMBNAIL_WIDTH));
    expect(canvas).toHaveAttribute('height', String(THUMBNAIL_HEIGHT));

    // Export PNG
    fireEvent.click(screen.getByRole('button', { name: /Download Thumbnail \(1280×720\)/i }));
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith(
        expect.any(Object),
        'image/png',
        1,
        expect.any(Map),
      );
      expect(downloadSpy).toHaveBeenCalledWith(
        fakePng,
        expect.stringMatching(/youtube-thumbnail-tech-ai-1280x720\.png$/),
      );
    });

    // Switch to JPEG and export
    const formatSelect = screen.getByLabelText(/Export image format/i);
    fireEvent.change(formatSelect, { target: { value: 'image/jpeg' } });
    fireEvent.click(screen.getByRole('button', { name: /Download Thumbnail \(1280×720\)/i }));
    await waitFor(() => {
      expect(exportSpy).toHaveBeenCalledWith(
        expect.any(Object),
        'image/jpeg',
        0.95,
        expect.any(Map),
      );
      expect(downloadSpy).toHaveBeenCalledWith(
        fakeJpg,
        expect.stringMatching(/youtube-thumbnail-tech-ai-1280x720\.jpg$/),
      );
    });
  });

  it('accurately hit-tests rotated layers and transform handles for pointer & touch canvas interaction', () => {
    const doc = createInitialThumbnailDocument('tpl-tech-ai');
    const headline = doc.layers.find((l) => l.id === 'tpl-tech-ai-headline')!;
    expect(headline).toBeDefined();

    // Hit center of headline
    const hit = thumbnailRenderer.hitTestTopLayer(headline.x, headline.y, doc.layers);
    expect(hit?.id).toBe(headline.id);

    // Hit top-right corner resize handle
    const neHandle = thumbnailRenderer.hitTestTransformHandle(
      headline.x + headline.width / 2,
      headline.y - headline.height / 2,
      headline,
    );
    expect(neHandle).toBe('ne');

    // Hit rotation handle above top edge
    const rotHandle = thumbnailRenderer.hitTestTransformHandle(
      headline.x,
      headline.y - headline.height / 2 - 42,
      headline,
    );
    expect(rotHandle).toBe('rotate');

    // Locked layer returns null for transform handle
    const lockedHandle = thumbnailRenderer.hitTestTransformHandle(
      headline.x + headline.width / 2,
      headline.y - headline.height / 2,
      { ...headline, locked: true },
    );
    expect(lockedHandle).toBeNull();
  });

  it('preserves Photo Collage Maker and Social Media Post Maker inside CreativeStudioTool without regression', () => {
    const { unmount } = renderStudio('photo-collage-maker');
    expect(
      screen.getByRole('heading', { level: 1, name: /Photo Collage Maker/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download design/i })).toBeInTheDocument();
    unmount();

    renderStudio('social-media-post-maker');
    expect(
      screen.getByRole('heading', { level: 1, name: /Social Media Post Maker/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download design/i })).toBeInTheDocument();
  });
});
