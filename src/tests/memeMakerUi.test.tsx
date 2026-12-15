import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../hooks/useToast';
import MemeMakerTool from '../tools/image/MemeMakerTool';
import { MemePhotosPanel } from '../components/image/memeMaker/MemePhotosPanel';
import { createEmptySlot, MEME_TEMPLATES } from '../services/image/memeTemplates';
import { MemeLayersPanel } from '../components/image/memeMaker/MemeLayersPanel';
import { MemeTemplatesPanel } from '../components/image/memeMaker/MemeTemplatesPanel';
import { getToolBySlug } from '../registry/toolRegistry';
import { clearMemeBrandKit, loadMemeBrandKit } from '../services/image/memeStorage';
import { disposeMemeImageCache } from '../services/image/memeRenderer';

function stubCanvas2d(): void {
  const gradient = { addColorStop: vi.fn() };
  const mockCtx = {
    imageSmoothingEnabled: true,
    imageSmoothingQuality: 'high',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    miterLimit: 2,
    font: '24px sans-serif',
    textAlign: 'center',
    textBaseline: 'middle',
    globalAlpha: 1,
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    filter: 'none',
    save: vi.fn(),
    restore: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    rect: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    setLineDash: vi.fn(),
    drawImage: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    createLinearGradient: vi.fn(() => gradient),
    measureText: vi.fn((text: string) => ({ width: text.length * 12 })),
  } as unknown as CanvasRenderingContext2D;

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mockCtx);
}

describe('Meme Maker layer manager', () => {
  it('lists layers and exposes select, visibility, lock, reorder, duplicate and delete actions', () => {
    const doc = MEME_TEMPLATES[0].createState();
    const selected = doc.textLayers[0]
      ? { kind: 'text' as const, id: doc.textLayers[0].id }
      : null;
    const onSelect = vi.fn();
    const onAction = vi.fn();

    render(
      <MemeLayersPanel
        doc={doc}
        selectedTarget={selected}
        onSelect={onSelect}
        onAction={onAction}
      />,
    );

    expect(screen.getByText('Layer Manager')).toBeInTheDocument();
    if (doc.textLayers[0]) {
      const label = doc.textLayers[0].text || 'Text';
      fireEvent.click(screen.getByRole('button', { name: `TEXT · ${label}` }));
      expect(onSelect).toHaveBeenCalledWith({ kind: 'text', id: doc.textLayers[0].id });
      fireEvent.click(screen.getByRole('button', { name: `Hide ${label}` }));
      expect(onAction).toHaveBeenCalledWith('text', doc.textLayers[0].id, 'toggle-visible');
      fireEvent.click(screen.getByRole('button', { name: `Lock ${label}` }));
      expect(onAction).toHaveBeenCalledWith('text', doc.textLayers[0].id, 'toggle-lock');
      fireEvent.click(screen.getByRole('button', { name: `Move ${label} down` }));
      expect(onAction).toHaveBeenCalledWith('text', doc.textLayers[0].id, 'move-down');
      fireEvent.click(screen.getByRole('button', { name: `Duplicate ${label}` }));
      expect(onAction).toHaveBeenCalledWith('text', doc.textLayers[0].id, 'duplicate');
      fireEvent.click(screen.getByRole('button', { name: `Delete ${label}` }));
      expect(onAction).toHaveBeenCalledWith('text', doc.textLayers[0].id, 'delete');
    }
  });
});

describe('Meme Maker template discovery', () => {
  const baseProps = () => ({
    mode: 'photo' as const,
    doc: MEME_TEMPLATES[0].createState(),
    savedTemplates: [],
    onApplyTemplate: vi.fn(),
    onChangeSize: vi.fn(),
    onChangeLayout: vi.fn(),
    onUpdateDocument: vi.fn(),
    onSaveCustomTemplate: vi.fn(),
    onLoadCustomTemplate: vi.fn(),
    onDeleteCustomTemplate: vi.fn(),
  });

  it('searches templates by name and filters by language', () => {
    render(<MemeTemplatesPanel {...baseProps()} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search meme templates' }), {
      target: { value: 'Breaking News Card' },
    });
    expect(screen.getByRole('button', { name: /Apply template Breaking News Card/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Apply template .*Telugu News/i })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search meme templates'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Template language'), { target: { value: 'Telugu' } });
    expect(screen.getByRole('button', { name: /Apply template .*Telugu News/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Apply template Breaking News Card/i })).not.toBeInTheDocument();
  });

  it('persists favorites and records recently applied templates locally', () => {
    localStorage.removeItem('toolora_meme_template_favorites_v1');
    localStorage.removeItem('toolora_meme_template_recent_v1');
    const props = baseProps();
    render(<MemeTemplatesPanel {...props} />);

    fireEvent.click(screen.getByRole('button', { name: /Add Breaking News Card to favorites/i }));
    expect(JSON.parse(localStorage.getItem('toolora_meme_template_favorites_v1') || '[]')).toContain('english-breaking-news');

    fireEvent.click(screen.getByRole('button', { name: 'Favorites' }));
    expect(screen.getByRole('button', { name: /Apply template Breaking News Card/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Apply template Classic Top\/Bottom Meme/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Favorites' }));
    fireEvent.click(screen.getByRole('button', { name: /Apply template Breaking News Card/i }));
    expect(props.onApplyTemplate).toHaveBeenCalledWith(expect.objectContaining({ id: 'english-breaking-news' }));
    expect(JSON.parse(localStorage.getItem('toolora_meme_template_recent_v1') || '[]')[0]).toBe('english-breaking-news');

    fireEvent.click(screen.getByRole('button', { name: 'Recent' }));
    expect(screen.getByRole('button', { name: /Apply template Breaking News Card/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Apply template Classic Top\/Bottom Meme/i })).not.toBeInTheDocument();
  });
});

describe('MemeMakerTool UI', () => {
  it('replaces photo zoom and pan sliders with direct canvas touch instructions', () => {
    const slot = {
      ...createEmptySlot(0, 'Main Photo'),
      imageDataUrl: 'data:image/png;base64,AA==',
      fileName: 'meme-photo.png',
      naturalWidth: 1200,
      naturalHeight: 800,
    };

    render(
      <MemePhotosPanel
        mode="photo"
        slots={[slot]}
        isUploading={false}
        onUploadSingleSlot={vi.fn()}
        onUploadMultipleSlots={vi.fn()}
        onUpdateSlot={vi.fn()}
        onClearSlot={vi.fn()}
        onSwapSlots={vi.fn()}
      />,
    );

    expect(screen.getByText(/drag the photo with one finger/i)).toBeInTheDocument();
    expect(screen.getByText(/pinch with two fingers to resize/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rotate slot 1 left' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rotate slot 1 right' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Flip H' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Flip V' })).toBeInTheDocument();
    expect(screen.queryByText('Zoom')).not.toBeInTheDocument();
    expect(screen.queryByText('Pan X')).not.toBeInTheDocument();
    expect(screen.queryByText('Pan Y')).not.toBeInTheDocument();
  });


  beforeEach(() => {
    stubCanvas2d();
    clearMemeBrandKit();
  });

  afterEach(() => {
    cleanup();
    clearMemeBrandKit();
    vi.restoreAllMocks();
  });

  it('exposes touch-friendly pen, shape, arrow, and highlighter drawing controls', async () => {
    const tool = getToolBySlug('meme-maker');
    expect(tool).toBeDefined();
    if (!tool) return;

    await act(async () => {
      render(
        <MemoryRouter>
          <ToastProvider>
            <MemeMakerTool tool={tool} />
          </ToastProvider>
        </MemoryRouter>,
      );
    });

    expect(screen.getByRole('toolbar', { name: 'Drawing tools' })).toBeInTheDocument();
    const pen = screen.getByRole('button', { name: 'Pen' });
    fireEvent.click(pen);
    expect(pen).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Drawing color')).toBeInTheDocument();
    expect(screen.getByLabelText('Drawing thickness')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Arrow' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Circle' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Rectangle' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Highlighter' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Select' }));
    expect(screen.getByRole('button', { name: 'Select' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('exposes touch-friendly blur and pixelate privacy controls with adjustable strength', async () => {
    const tool = getToolBySlug('meme-maker');
    expect(tool).toBeDefined();
    if (!tool) return;

    await act(async () => {
      render(
        <MemoryRouter>
          <ToastProvider>
            <MemeMakerTool tool={tool} />
          </ToastProvider>
        </MemoryRouter>,
      );
    });

    const blur = screen.getByRole('button', { name: 'Blur' });
    fireEvent.click(blur);
    expect(blur).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Privacy effect strength')).toBeInTheDocument();
    expect(screen.getByText(/drag across the area to hide/i)).toBeInTheDocument();

    const pixelate = screen.getByRole('button', { name: 'Pixelate' });
    fireEvent.click(pixelate);
    expect(pixelate).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Pen' }));
    expect(screen.getByRole('button', { name: 'Pen' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Pixelate' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('renders the Meme Maker studio, switches Telugu & English templates, social sizes, and collage grids', async () => {
    const tool = getToolBySlug('meme-maker');
    expect(tool).toBeDefined();
    if (!tool) return;

    await act(async () => {
      render(
        <MemoryRouter>
          <ToastProvider>
            <MemeMakerTool tool={tool} />
          </ToastProvider>
        </MemoryRouter>,
      );
    });

    expect(screen.getByLabelText('Meme Maker live canvas preview')).toBeInTheDocument();
    expect(screen.getByText('1080 × 1080px')).toBeInTheDocument();

    // Switch to Facebook Feed size (1200x630)
    fireEvent.click(screen.getByRole('button', { name: /Facebook Feed/i }));
    expect(screen.getByText('1200 × 630px')).toBeInTheDocument();

    // Switch to 4 Grid (2x2) collage layout and verify Photos tab reflects 4 slots
    fireEvent.click(screen.getByRole('button', { name: '4 Grid (2×2)' }));
    fireEvent.click(screen.getByRole('tab', { name: /Photos/i }));
    expect(screen.getByText('Collage Photos (0/4)')).toBeInTheDocument();

    // Undo restores previous layout
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByText('Collage Photos (0/1)')).toBeInTheDocument();

    // Redo re-applies 4-slot layout
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByText('Collage Photos (0/4)')).toBeInTheDocument();
  });

  it('supports adding Telugu text, inserting Telugu quick phrases, adding badges, and saving a Brand Kit', async () => {
    const tool = getToolBySlug('meme-maker');
    expect(tool).toBeDefined();
    if (!tool) return;

    await act(async () => {
      render(
        <MemoryRouter>
          <ToastProvider>
            <MemeMakerTool tool={tool} />
          </ToastProvider>
        </MemoryRouter>,
      );
    });

    // Open Text tab and edit caption with a quick Telugu phrase
    fireEvent.click(screen.getByRole('tab', { name: /Text/i }));
    const textarea = screen.getByLabelText('Caption text') as HTMLTextAreaElement;
    expect(textarea.value).toContain('తెలుగు');

    fireEvent.click(screen.getByRole('button', { name: 'మీకు తెలుసా?' }));
    expect((screen.getByLabelText('Caption text') as HTMLTextAreaElement).value).toBe('మీకు తెలుసా?');

    // Add a new English text layer
    fireEvent.click(screen.getByRole('button', { name: /English/i }));
    expect((screen.getByLabelText('Caption text') as HTMLTextAreaElement).value).toBe(
      'YOUR MEME CAPTION HERE',
    );

    // Switch to Logo & Brand tab, edit page name, and save local Brand Kit
    fireEvent.click(screen.getByRole('tab', { name: /Logo & Brand/i }));
    const pageNameInput = screen.getByDisplayValue('TELUGU DAILY NEWS');
    fireEvent.change(pageNameInput, { target: { value: 'HYDERABAD BUZZ' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Brand Kit/i }));

    expect(screen.getByText(/Brand Kit saved locally/i)).toBeInTheDocument();
    expect(loadMemeBrandKit()?.pageName).toBe('HYDERABAD BUZZ');
  });

  it('supports Viral Telugu Pack: offline Telugu transliteration, **word** highlighting, LIVE badge, Safe Zone toggle, and Movie Review template', async () => {
    const tool = getToolBySlug('meme-maker');
    expect(tool).toBeDefined();
    if (!tool) return;

    await act(async () => {
      render(
        <MemoryRouter>
          <ToastProvider>
            <MemeMakerTool tool={tool} />
          </ToastProvider>
        </MemoryRouter>,
      );
    });

    // Verify Copy Image and Safe Zone controls
    expect(screen.getByRole('button', { name: /Copy Image/i })).toBeInTheDocument();
    const safeZoneBtn = screen.getByRole('button', { name: /Safe Zone/i });
    expect(safeZoneBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(safeZoneBtn);
    expect(safeZoneBtn).toHaveAttribute('aria-pressed', 'true');

    // Switch to Movie Review & Rating template (1080x1350)
    fireEvent.click(screen.getByRole('button', { name: /Apply template సినిమా రివ్యూ/i }));
    expect(screen.getByText('1080 × 1350px')).toBeInTheDocument();

    // Open Text tab and test offline English -> Telugu transliteration
    fireEvent.click(screen.getByRole('tab', { name: /Text/i }));
    const phoneticInput = screen.getByLabelText('Type English phonetics for Telugu');
    fireEvent.change(phoneticInput, { target: { value: 'namaskaram mama' } });
    expect(screen.getByText('నమస్కారం మామా')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Replace' }));
    expect((screen.getByLabelText('Caption text') as HTMLTextAreaElement).value).toBe('నమస్కారం మామా');

    // Click Highlight **word** button
    fireEvent.click(screen.getByRole('button', { name: /Highlight \*\*word\*\*/i }));
    expect((screen.getByLabelText('Caption text') as HTMLTextAreaElement).value).toContain('**హైలైట్**');

    // Add + LIVE badge
    fireEvent.click(screen.getByRole('button', { name: /\+ LIVE/i }));
    expect(screen.getByDisplayValue('● LIVE')).toBeInTheDocument();
  });

  it('supports Video Meme Mode: pre-loaded video templates, timeline & trim bar, timed captions, animated news ticker, and Video/GIF export', async () => {
    const tool = getToolBySlug('meme-maker');
    expect(tool).toBeDefined();
    if (!tool) return;

    await act(async () => {
      render(
        <MemoryRouter>
          <ToastProvider>
            <MemeMakerTool tool={tool} />
          </ToastProvider>
        </MemoryRouter>,
      );
    });

    // Switch to Video Mode
    const modeGroup = screen.getByRole('group', { name: 'Meme studio mode' });
    const videoModeBtn = Array.from(modeGroup.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Video'),
    ) as HTMLButtonElement;
    expect(videoModeBtn).toBeDefined();
    fireEvent.click(videoModeBtn);
    expect(videoModeBtn).toHaveAttribute('aria-pressed', 'true');

    // Auto-loads flagship 9:16 Telugu Reel Video template & renders timeline bar
    expect(screen.getByText('1080 × 1920px')).toBeInTheDocument();
    expect(screen.getByLabelText('Play video preview')).toBeInTheDocument();
    expect(screen.getByLabelText('Video timeline scrubber')).toBeInTheDocument();
    expect(screen.getByLabelText('Trim start seconds')).toBeInTheDocument();
    expect(screen.getByLabelText('Trim end seconds')).toBeInTheDocument();
    expect(screen.getByLabelText('Video export format')).toBeInTheDocument();

    // Switch to Video Breaking News with Scrolling Ticker (1080x1080)
    fireEvent.click(screen.getByRole('button', { name: /Apply template .*Live Breaking News/i }));
    expect(screen.getByText('1080 × 1080px')).toBeInTheDocument();

    // Switch export target to Animated GIF
    const exportSelect = screen.getByLabelText('Video export format') as HTMLSelectElement;
    fireEvent.change(exportSelect, { target: { value: 'gif' } });
    expect(screen.getByRole('button', { name: /Export GIF/i })).toBeInTheDocument();

    // Open Text tab and verify timed caption controls + Scrolling News Ticker controls
    fireEvent.click(screen.getByRole('tab', { name: /Text/i }));
    expect(screen.getByText('Scrolling News Ticker')).toBeInTheDocument();
    expect(screen.getByLabelText('Enable Ticker')).toBeChecked();
    expect(screen.getByLabelText('Scrolling news ticker text')).toBeInTheDocument();
    expect(screen.getByLabelText('Show From (sec)')).toBeInTheDocument();

    // Toggle Play -> Pause on timeline
    fireEvent.click(screen.getByLabelText('Play video preview'));
    expect(screen.getByLabelText('Pause video preview')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Pause video preview'));
    expect(screen.getByLabelText('Play video preview')).toBeInTheDocument();
  });
});


describe('Meme Maker image resource cleanup', () => {
  it('clears decoded image sources and empties the workspace cache', () => {
    const image = document.createElement('img');
    image.src = 'data:image/png;base64,AA==';
    const onLoad = vi.fn();
    const onError = vi.fn();
    image.onload = onLoad;
    image.onerror = onError;
    const cache = new Map([['large-image', image]]);

    disposeMemeImageCache(cache);

    expect(image.getAttribute('src')).toBeNull();
    expect(image.onload).toBeNull();
    expect(image.onerror).toBeNull();
    expect(cache.size).toBe(0);
  });
});
