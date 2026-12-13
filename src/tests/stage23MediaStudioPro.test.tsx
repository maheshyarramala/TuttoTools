import { act, render, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../hooks/useToast';
import { useBatchProcessor } from '../hooks/useBatchProcessor';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  adjustAudioSpeed,
  detectAudioSilence,
  estimateAudioOutputBytes,
  removeAudioSilence,
  splitAudioAtPoints,
} from '../services/media/audioEngineService';
import {
  estimateVideoOutputBytes,
  extractImageSequenceFramesForGif,
} from '../services/media/videoEngineService';
import MediaStudioTool from '../tools/media/MediaStudioTool';
import VideoCompressorTool from '../tools/media/VideoCompressorTool';
import VideoToGifTool from '../tools/media/VideoToGifTool';

function createToneWithSilence(sampleRate = 8000): Float32Array[] {
  // 1s tone (0.5 amp) + 1s silence + 1s tone (0.5 amp) = 3s total
  const total = sampleRate * 3;
  const ch = new Float32Array(total);
  for (let i = 0; i < sampleRate; i += 1) {
    ch[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
  }
  for (let i = sampleRate * 2; i < total; i += 1) {
    ch[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sampleRate);
  }
  return [ch];
}

describe('Stage 23 — Audio Studio DSP & estimation', () => {
  it('adjusts audio playback speed accurately (0.5x doubles length, 2x halves length)', () => {
    const sampleRate = 8000;
    const source = [new Float32Array(sampleRate).fill(0.25)];
    const faster = adjustAudioSpeed(source, sampleRate, 2);
    const slower = adjustAudioSpeed(source, sampleRate, 0.5);
    const same = adjustAudioSpeed(source, sampleRate, 1);

    expect(faster.channelData[0].length).toBe(4000);
    expect(slower.channelData[0].length).toBe(16000);
    expect(same.channelData[0].length).toBe(8000);
  });

  it('splits audio cleanly at multiple sorted split points', () => {
    const sampleRate = 1000;
    const source = [new Float32Array(sampleRate * 4).fill(0.3)];
    const parts = splitAudioAtPoints(source, sampleRate, [3, 1.5, 1.5, -1, 10]);

    expect(parts).toHaveLength(3);
    expect(parts[0].startSec).toBe(0);
    expect(parts[0].endSec).toBe(1.5);
    expect(parts[0].channelData[0].length).toBe(1500);
    expect(parts[1].startSec).toBe(1.5);
    expect(parts[1].endSec).toBe(3);
    expect(parts[2].startSec).toBe(3);
    expect(parts[2].endSec).toBe(4);
  });

  it('detects and removes silent regions while preserving audible segments', () => {
    const sampleRate = 8000;
    const channels = createToneWithSilence(sampleRate);

    const detected = detectAudioSilence(channels, sampleRate, {
      thresholdDb: -35,
      minSilenceSec: 0.4,
    });
    expect(detected.regions.length).toBe(1);
    expect(detected.totalSilenceSec).toBeGreaterThanOrEqual(0.8);

    const trimmed = removeAudioSilence(channels, sampleRate, {
      thresholdDb: -35,
      minSilenceSec: 0.4,
      paddingSec: 0.05,
    });
    expect(trimmed.removedRegionCount).toBe(1);
    expect(trimmed.removedSilenceSec).toBeGreaterThan(0.7);
    expect(trimmed.channelData[0].length).toBeLessThan(channels[0].length);
  });

  it('estimates PCM WAV and compressed audio output bytes accurately', () => {
    const wavBytes = estimateAudioOutputBytes(10, 44100, 2, {
      id: 'wav-pcm16',
      label: 'WAV 16-bit',
      mimeType: 'audio/wav',
      extension: '.wav',
      engine: 'wav-pcm',
      supportsBitrate: false,
      bitDepth: 16,
      description: '16-bit PCM WAV',
    });
    expect(wavBytes).toBe(44 + 44100 * 10 * 2 * 2);

    const opusBytes = estimateAudioOutputBytes(
      10,
      48000,
      2,
      {
        id: 'webm-opus',
        label: 'WebM Opus',
        mimeType: 'audio/webm;codecs=opus',
        extension: '.webm',
        engine: 'media-recorder',
        supportsBitrate: true,
        description: 'WebM Opus compressed audio',
      },
      128_000,
    );
    expect(opusBytes).toBeGreaterThan(150_000);
    expect(opusBytes).toBeLessThan(180_000);
  });
});

describe('Stage 23 — Video & GIF engine helpers', () => {
  it('estimates video output bytes with and without audio', () => {
    const withAudio = estimateVideoOutputBytes(10, 1_200_000, 96_000, true);
    const muted = estimateVideoOutputBytes(10, 1_200_000, 96_000, false);
    expect(withAudio).toBeGreaterThan(muted);
    expect(muted).toBeGreaterThan(1_400_000);
  });

  it('validates minimum frames and respects AbortSignal in image-sequence GIF extraction', async () => {
    const oneImage = [new File([new Uint8Array([1, 2, 3])], 'one.png', { type: 'image/png' })];
    await expect(
      extractImageSequenceFramesForGif(oneImage, { fps: 5, targetWidth: 320 }),
    ).rejects.toThrow(/at least 2 images/i);

    const controller = new AbortController();
    controller.abort();
    const twoImages = [
      new File([new Uint8Array([1, 2, 3])], 'a.png', { type: 'image/png' }),
      new File([new Uint8Array([4, 5, 6])], 'b.png', { type: 'image/png' }),
    ];
    await expect(
      extractImageSequenceFramesForGif(twoImages, {
        fps: 5,
        targetWidth: 320,
        signal: controller.signal,
      }),
    ).rejects.toThrow(/cancelled/i);
  });
});

describe('Stage 23 — Batch queue per-item cancel & failure isolation', () => {
  it('cancels a single active item without stopping subsequent queued items', async () => {
    const cancelHolder: { fn?: () => void } = {};
    const processedNames: string[] = [];

    const { result } = renderHook(() =>
      useBatchProcessor({
        validation: {
          allowedExtensions: ['.wav'],
          allowedMimeTypes: ['audio/*'],
          maxFileSizeBytes: 10 * 1024 * 1024,
          maxFiles: 5,
          verifySignature: false,
        },
        concurrency: 1,
        processor: async ({ item, signal }) => {
          processedNames.push(item.name);
          if (item.name === 'first.wav') {
            return new Promise((_resolve, reject) => {
              signal.addEventListener(
                'abort',
                () => reject(new DOMException('Cancelled item 1', 'AbortError')),
                { once: true },
              );
              cancelHolder.fn?.();
            });
          }
          const blob = new Blob(['ok'], { type: 'audio/wav' });
          return {
            blob,
            fileName: `out-${item.name}`,
            mimeType: 'audio/wav',
            sizeBytes: blob.size,
          };
        },
      }),
    );

    await act(async () => {
      await result.current.addFiles([
        new File(['1'], 'first.wav', { type: 'audio/wav' }),
        new File(['2'], 'second.wav', { type: 'audio/wav' }),
      ]);
    });

    const firstId = result.current.items[0].id;
    cancelHolder.fn = () => {
      result.current.cancelItem(firstId);
    };

    await act(async () => {
      await result.current.runQueue();
    });

    expect(processedNames).toEqual(['first.wav', 'second.wav']);
    expect(result.current.items[0].status).toBe('cancelled');
    expect(result.current.items[1].status).toBe('completed');
  });

  it('continues processing remaining items when an earlier file fails', async () => {
    const { result } = renderHook(() =>
      useBatchProcessor({
        validation: {
          allowedExtensions: ['.mp4'],
          allowedMimeTypes: ['video/*'],
          maxFileSizeBytes: 50 * 1024 * 1024,
          maxFiles: 5,
          verifySignature: false,
        },
        concurrency: 1,
        processor: async ({ item }) => {
          if (item.name === 'broken.mp4') {
            throw new Error('Corrupt codec');
          }
          const blob = new Blob(['video'], { type: 'video/webm' });
          return {
            blob,
            fileName: `compressed-${item.name}`,
            mimeType: 'video/webm',
            sizeBytes: blob.size,
          };
        },
      }),
    );

    await act(async () => {
      await result.current.addFiles([
        new File(['bad'], 'broken.mp4', { type: 'video/mp4' }),
        new File(['good'], 'good.mp4', { type: 'video/mp4' }),
      ]);
    });

    await act(async () => {
      await result.current.runQueue();
    });

    expect(result.current.items[0].status).toBe('failed');
    expect(result.current.items[0].error).toContain('Corrupt codec');
    expect(result.current.items[1].status).toBe('completed');
  });
});

describe('Stage 23 — Upgraded Media Studio UI flows', () => {
  it('supports Image-Sequence-to-GIF mode with frame reordering and size estimation', async () => {
    const tool = getToolBySlug('video-to-gif');
    expect(tool).toBeDefined();
    if (!tool) return;

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <VideoToGifTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('tab', { name: /From Image Sequence/i }));

    const upload = screen.getByLabelText('Choose files to process');
    await user.upload(upload, [
      new File([new Uint8Array([1, 2, 3])], 'frame-1.png', { type: 'image/png' }),
      new File([new Uint8Array([4, 5, 6])], 'frame-2.png', { type: 'image/png' }),
    ]);

    expect(await screen.findByText('Frame Order (2)')).toBeInTheDocument();
    expect(screen.getByText(/Est\. GIF Size/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Move frame-2.png up' }));
    const frameListItems = screen
      .getByText('Frame Order (2)')
      .parentElement!.querySelectorAll('li');
    expect(frameListItems[0].textContent).toContain('frame-2.png');
    expect(frameListItems[1].textContent).toContain('frame-1.png');
  });

  it('supports batch video compression queue with reordering and item removal', async () => {
    const tool = getToolBySlug('video-compressor');
    expect(tool).toBeDefined();
    if (!tool) return;

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <VideoCompressorTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('tab', { name: /Batch Video Queue/i }));
    const upload = screen.getByLabelText('Choose files to process');
    await user.upload(upload, [
      new File([new Uint8Array([1, 2, 3])], 'clip-a.mp4', { type: 'video/mp4' }),
      new File([new Uint8Array([4, 5, 6])], 'clip-b.mp4', { type: 'video/mp4' }),
    ]);

    const queue = await screen.findByRole('region', { name: 'Batch processing queue' });
    await user.click(within(queue).getByRole('button', { name: 'Move clip-b.mp4 up' }));
    const items = within(queue).getAllByRole('listitem');
    expect(items[0].textContent).toContain('clip-b.mp4');
    expect(items[1].textContent).toContain('clip-a.mp4');
  });

  it('exposes Split, Flip and reorderable Merge tracks in Media Studio', async () => {
    const tool = getToolBySlug('media-studio');
    expect(tool).toBeDefined();
    if (!tool) return;

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <MediaStudioTool tool={tool} />
        </ToastProvider>
      </MemoryRouter>,
    );

    const opSelect = screen.getByRole('combobox', { name: 'Media operation' });
    expect(within(opSelect).getByRole('option', { name: /Split video/i })).toBeInTheDocument();
    expect(within(opSelect).getByRole('option', { name: /Flip/i })).toBeInTheDocument();

    await user.selectOptions(opSelect, 'merge');
    const fileInput = screen.getByLabelText('Choose media files');
    await user.upload(fileInput, [
      new File(['a'], 'part-a.mp4', { type: 'video/mp4' }),
      new File(['b'], 'part-b.mp4', { type: 'video/mp4' }),
    ]);

    const list = await screen.findByRole('list', { name: 'Selected media files' });
    await user.click(within(list).getByRole('button', { name: 'Move part-b.mp4 up' }));
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0].textContent).toContain('part-b.mp4');
    expect(rows[1].textContent).toContain('part-a.mp4');
  });
});

vi.restoreAllMocks();
