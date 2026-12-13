import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../hooks/useToast';
import { MemoryRouter } from 'react-router-dom';
import { getToolBySlug } from '../registry/toolRegistry';
import * as mediaStudioService from '../services/media/mediaStudioService';
import MediaStudioTool from '../tools/media/MediaStudioTool';
import AudioConverterTool from '../tools/media/AudioConverterTool';
import { within } from '@testing-library/react';

vi.mock('../services/media/mediaStudioService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/media/mediaStudioService')>();
  return {
    ...actual,
    runMediaStudioRequest: vi.fn(),
  };
});

describe('Audio Converter batch queue', () => {
  it('lets users reorder files in the visible conversion queue before processing', async () => {
    const tool = getToolBySlug('audio-converter');
    expect(tool).toBeDefined();
    if (!tool) return;

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <AudioConverterTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    const upload = screen.getByLabelText('Choose files to process');
    await user.upload(upload, [
      new File([new Uint8Array([1, 2, 3])], 'first.wav', { type: 'audio/wav' }),
      new File([new Uint8Array([4, 5, 6])], 'second.wav', { type: 'audio/wav' }),
    ]);

    const queue = await screen.findByRole('region', { name: 'Batch processing queue' });
    const moveSecondUp = within(queue).getByRole('button', { name: 'Move second.wav up' });
    await user.click(moveSecondUp);

    const queuedNames = within(queue).getAllByRole('listitem').map((item) => item.textContent ?? '');
    expect(queuedNames[0]).toContain('second.wav');
    expect(queuedNames[1]).toContain('first.wav');
  });
});

describe('Media Studio UI', () => {
  it('lets users select audio metadata and displays local processing results', async () => {
    const tool = getToolBySlug('media-studio');
    expect(tool).toBeDefined();
    if (!tool) return;

    vi.mocked(mediaStudioService.runMediaStudioRequest).mockResolvedValue({
      outputs: [],
      metadata: [
        { label: 'Duration', value: '12.00 seconds' },
        { label: 'Audio', value: 'Present' },
      ],
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <MediaStudioTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('button', { name: /audio/i }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Media operation' }), 'metadata');
    const file = new File(['audio bytes'], 'voice.wav', { type: 'audio/wav' });
    await user.upload(screen.getByLabelText('Choose media files'), file);
    await user.click(screen.getByRole('button', { name: 'Read metadata' }));

    expect(mediaStudioService.runMediaStudioRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: 'audio',
        operation: 'metadata',
        files: [file],
      }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    expect(await screen.findByText('12.00 seconds')).toBeInTheDocument();
    expect(screen.getByText('Media metadata')).toBeInTheDocument();
  });

  it('discloses that embedded subtitle extraction is unsupported', () => {
    const tool = getToolBySlug('media-studio');
    expect(tool).toBeDefined();
    if (!tool) return;

    render(
      <MemoryRouter>
        <ToastProvider>
          <MediaStudioTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    expect(screen.getByText(/Embedded subtitle extraction is not currently supported/i)).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Subtitle extraction/i })).not.toBeInTheDocument();
  });

  it('aborts an active request when processing is cancelled', async () => {
    const tool = getToolBySlug('media-studio');
    expect(tool).toBeDefined();
    if (!tool) return;

    vi.mocked(mediaStudioService.runMediaStudioRequest).mockImplementation(
      (_request, { signal } = {}) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          }, { once: true });
        }),
    );

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <MediaStudioTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );
    const file = new File(['video bytes'], 'clip.mp4', { type: 'video/mp4' });
    await user.upload(screen.getByLabelText('Choose media files'), file);
    await user.click(screen.getByRole('button', { name: 'Process locally' }));
    await user.click(await screen.findByRole('button', { name: /Cancel/i }));

    expect(await screen.findByText(/Processing cancelled/i)).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
