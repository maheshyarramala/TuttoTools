import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import JSZip from 'jszip';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import {
  detectMimeFromSignature,
  ObjectUrlManager,
} from '../services/fileService';
import {
  detectVideoInputSupport,
  MEDIA_LIMITS,
  planIntervalFrames,
  validateTimestamp,
} from '../services/media/codecSupportService';
import {
  assertValidVideoContainerSignature,
  extractSingleVideoFrame,
  extractVideoFramesAtTimestamps,
  probeVideoMetadata,
  type VideoMetadata,
} from '../services/media/videoEngineService';
import VideoCompressorTool from '../tools/media/VideoCompressorTool';
import VideoFormatConverterTool from '../tools/social/VideoFormatConverterTool';
import VideoToAudioConverterTool from '../tools/social/VideoToAudioConverterTool';

function renderTool(ui: React.ReactElement) {
  return render(
    <MemoryRouter>
      <ToastProvider>{ui}</ToastProvider>
    </MemoryRouter>,
  );
}

/** Builds a minimal valid ISO BMFF MP4 header ("....ftypisom") */
function makeMp4HeaderBytes(): Uint8Array<ArrayBuffer> {
  return new Uint8Array([
    0x00, 0x00, 0x00, 0x18,
    0x66, 0x74, 0x79, 0x70, // "ftyp"
    0x69, 0x73, 0x6f, 0x6d, // "isom"
    0x00, 0x00, 0x02, 0x00,
    0x69, 0x73, 0x6f, 0x6d,
    0x6d, 0x70, 0x34, 0x31,
  ]);
}

/** Builds a PNG header disguised as a .mp4 */
function makePngHeaderBytes(): Uint8Array<ArrayBuffer> {
  return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
}

/** Builds a PDF header disguised as a .mp4 */
function makePdfHeaderBytes(): Uint8Array<ArrayBuffer> {
  return new Uint8Array(new TextEncoder().encode('%PDF-1.7\n%fake-video'));
}

describe('Batch B — Social Media Video & Media Utilities', () => {
  describe('Media File Signature & Container Validation', () => {
    it('recognizes MP4/M4V/MOV and OGG/OGV magic-byte signatures accurately', () => {
      const mp4Sig = detectMimeFromSignature(makeMp4HeaderBytes());
      expect(mp4Sig?.format).toBe('MP4/Media');
      expect(mp4Sig?.extensions).toContain('.mp4');
      expect(mp4Sig?.extensions).toContain('.m4v');
      expect(mp4Sig?.extensions).toContain('.mov');

      const oggSig = detectMimeFromSignature(new TextEncoder().encode('OggS\x00\x02'));
      expect(oggSig?.format).toBe('OGG');
      expect(oggSig?.extensions).toContain('.ogv');
    });

    it('accepts genuine MP4 container signatures and rejects disguised PNG/PDF binaries renamed to .mp4', async () => {
      const genuineMp4 = new File([makeMp4HeaderBytes()], 'reel.mp4', { type: 'video/mp4' });
      const checked = await assertValidVideoContainerSignature(genuineMp4);
      expect(checked.detectedFormat).toBe('MP4/Media');

      const fakePng = new File([makePngHeaderBytes()], 'spoofed.mp4', { type: 'video/mp4' });
      await expect(assertValidVideoContainerSignature(fakePng)).rejects.toThrow(/PNG file rather than a valid video/i);

      const fakePdf = new File([makePdfHeaderBytes()], 'document.mp4', { type: 'video/mp4' });
      await expect(probeVideoMetadata(fakePdf)).rejects.toThrow(/PDF file rather than a valid video/i);

      const empty = new File([], 'empty.mp4', { type: 'video/mp4' });
      await expect(assertValidVideoContainerSignature(empty)).rejects.toThrow(/empty/i);
    });

    it('resolves Infinity duration on MediaRecorder-produced WebM files via seek-to-end discovery', async () => {
      const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:webm-infinity');
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      const origCreateElement = document.createElement.bind(document);

      const mockVideo = origCreateElement('video');
      let currentDuration = Number.POSITIVE_INFINITY;
      let currentTimeVal = 0;

      Object.defineProperty(mockVideo, 'videoWidth', { value: 320, configurable: true });
      Object.defineProperty(mockVideo, 'videoHeight', { value: 180, configurable: true });
      Object.defineProperty(mockVideo, 'duration', {
        get: () => currentDuration,
        configurable: true,
      });
      Object.defineProperty(mockVideo, 'currentTime', {
        get: () => currentTimeVal,
        set: (v: number) => {
          currentTimeVal = v;
          if (v > 1000) {
            currentDuration = 1.45;
            queueMicrotask(() => mockVideo.onseeked?.(new Event('seeked')));
          }
        },
        configurable: true,
      });
      Object.defineProperty(mockVideo, 'src', {
        set: () => {
          queueMicrotask(() => mockVideo.onloadedmetadata?.(new Event('loadedmetadata')));
        },
        get: () => 'blob:webm-infinity',
        configurable: true,
      });

      const createElSpy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
        if (tag === 'video') return mockVideo;
        return origCreateElement(tag);
      }) as typeof document.createElement);

      try {
        const webmHeader = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01]);
        const webm = new File([webmHeader], 'recorded.webm', { type: 'video/webm' });
        const meta = await probeVideoMetadata(webm);
        expect(meta.width).toBe(320);
        expect(meta.height).toBe(180);
        expect(meta.duration).toBeCloseTo(1.45, 2);
        expect(revokeSpy).toHaveBeenCalledWith('blob:webm-infinity');
      } finally {
        createElSpy.mockRestore();
        createSpy.mockRestore();
        revokeSpy.mockRestore();
      }
    });
  });

  describe('Timestamp Validation & Frame Extraction Limits', () => {
    it('validates timestamps strictly against video duration and rejects negative, NaN, or out-of-range values', () => {
      expect(validateTimestamp(-1, 30).valid).toBe(false);
      expect(validateTimestamp(Number.NaN, 30).valid).toBe(false);
      expect(validateTimestamp(35, 30).valid).toBe(false);
      expect(validateTimestamp(5, 0).valid).toBe(false);

      const valid = validateTimestamp(12.5, 30);
      expect(valid.valid).toBe(true);
      expect(valid.clampedSec).toBeCloseTo(12.5, 3);

      // End-of-video boundary clamps safely inside playable frame range
      const atEnd = validateTimestamp(30, 30);
      expect(atEnd.valid).toBe(true);
      expect(atEnd.clampedSec).toBeCloseTo(29.98, 2);
    });

    it('plans interval frames and enforces the 30-frame browser memory safety limit', () => {
      expect(planIntervalFrames(10, 0.1).valid).toBe(false);
      expect(planIntervalFrames(0, 2).valid).toBe(false);

      const small = planIntervalFrames(10, 2);
      expect(small.valid).toBe(true);
      expect(small.truncated).toBe(false);
      expect(small.timestamps).toEqual([0, 2, 4, 6, 8]);

      const large = planIntervalFrames(120, 1);
      expect(large.valid).toBe(true);
      expect(large.truncated).toBe(true);
      expect(large.requestedCount).toBeGreaterThan(MEDIA_LIMITS.MAX_EXTRACTED_FRAMES);
      expect(large.timestamps).toHaveLength(MEDIA_LIMITS.MAX_EXTRACTED_FRAMES);
    });

    it('rejects batch frame extraction above MAX_EXTRACTED_FRAMES and rejects invalid timestamps before allocating URLs', async () => {
      const createUrlSpy = vi.spyOn(URL, 'createObjectURL');
      const file = new File([makeMp4HeaderBytes()], 'clip.mp4', { type: 'video/mp4' });
      const meta: VideoMetadata = {
        width: 1280,
        height: 720,
        duration: 60,
        sizeBytes: 24,
        fileName: 'clip.mp4',
        mimeType: 'video/mp4',
      };

      const tooMany = Array.from({ length: MEDIA_LIMITS.MAX_EXTRACTED_FRAMES + 1 }, (_, i) => i);
      await expect(extractVideoFramesAtTimestamps(file, meta, tooMany)).rejects.toThrow(
        /memory safety limit/i,
      );

      await expect(extractSingleVideoFrame(file, meta, 999)).rejects.toThrow(/exceeds video duration/i);
      expect(createUrlSpy).not.toHaveBeenCalled();
      createUrlSpy.mockRestore();
    });
  });

  describe('Cancellation, Cleanup, Object URL Lifecycle & Output Generation', () => {
    it('aborts frame extraction immediately when AbortSignal is already cancelled without leaking Object URLs', async () => {
      const controller = new AbortController();
      controller.abort();
      const createUrlSpy = vi.spyOn(URL, 'createObjectURL');
      const file = new File([makeMp4HeaderBytes()], 'clip.mp4', { type: 'video/mp4' });
      const meta: VideoMetadata = {
        width: 1280,
        height: 720,
        duration: 10,
        sizeBytes: 24,
        fileName: 'clip.mp4',
        mimeType: 'video/mp4',
      };

      await expect(
        extractSingleVideoFrame(file, meta, 2, { signal: controller.signal }),
      ).rejects.toThrow(/cancelled/i);
      await expect(
        extractVideoFramesAtTimestamps(file, meta, [1, 2], { signal: controller.signal }),
      ).rejects.toThrow(/cancelled/i);

      expect(createUrlSpy).not.toHaveBeenCalled();
      createUrlSpy.mockRestore();
    });

    it('tracks and revokes all Object URLs cleanly via ObjectUrlManager', () => {
      let counter = 0;
      const createSpy = vi
        .spyOn(URL, 'createObjectURL')
        .mockImplementation(() => `blob:test-media-${++counter}`);
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

      try {
        const manager = new ObjectUrlManager();
        const url1 = manager.create(new Blob(['a'], { type: 'video/mp4' }));
        const url2 = manager.create(new Blob(['b'], { type: 'image/png' }));
        expect(manager.count).toBe(2);

        manager.revoke(url1);
        expect(revokeSpy).toHaveBeenCalledWith(url1);
        expect(manager.count).toBe(1);

        manager.revokeAll();
        expect(revokeSpy).toHaveBeenCalledWith(url2);
        expect(manager.count).toBe(0);
      } finally {
        createSpy.mockRestore();
        revokeSpy.mockRestore();
      }
    });

    it('generates a valid frame image Blob via single-video batch extractor and packages ZIP archives cleanly', async () => {
      const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-clip');
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      const origCreateElement = document.createElement.bind(document);

      const mockCanvas = origCreateElement('canvas');
      const drawImage = vi.fn();
      vi.spyOn(mockCanvas, 'getContext').mockReturnValue({
        drawImage,
        fillRect: vi.fn(),
        fillStyle: '#000',
      } as unknown as CanvasRenderingContext2D);
      vi.spyOn(mockCanvas, 'toBlob').mockImplementation((cb, mime) => {
        cb(new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3])], { type: mime ?? 'image/png' }));
      });

      const mockVideo = origCreateElement('video');
      let currentTimeVal = -1;
      Object.defineProperty(mockVideo, 'currentTime', {
        get: () => currentTimeVal,
        set: (v: number) => {
          currentTimeVal = v;
          queueMicrotask(() => mockVideo.dispatchEvent(new Event('seeked')));
        },
      });
      vi.spyOn(mockVideo, 'load').mockImplementation(() => {
        queueMicrotask(() => mockVideo.dispatchEvent(new Event('loadeddata')));
      });
      vi.spyOn(mockVideo, 'pause').mockImplementation(() => {});

      const createElSpy = vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => {
        if (tag === 'video') return mockVideo;
        if (tag === 'canvas') return mockCanvas;
        return origCreateElement(tag);
      }) as typeof document.createElement);

      try {
        const file = new File([makeMp4HeaderBytes()], 'demo.mp4', { type: 'video/mp4' });
        const meta: VideoMetadata = {
          width: 640,
          height: 360,
          duration: 6,
          sizeBytes: 24,
          fileName: 'demo.mp4',
          mimeType: 'video/mp4',
        };
        const frames = await extractVideoFramesAtTimestamps(file, meta, [0, 2, 4], {
          mimeType: 'image/png',
        });

        expect(frames).toHaveLength(3);
        expect(frames[0].fileName).toContain('demo-frame-01');
        expect(frames[0].mimeType).toBe('image/png');
        expect(frames[0].sizeBytes).toBeGreaterThan(0);
        // Reuses one video element and revokes the single Object URL in finally
        expect(createSpy).toHaveBeenCalledTimes(1);
        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-clip');
        // Canvas dimensions reset to 0 to free backing memory
        expect(mockCanvas.width).toBe(0);
        expect(mockCanvas.height).toBe(0);

        // Verify ZIP output packaging
        const zip = new JSZip();
        frames.forEach((f) => zip.file(f.fileName, f.blob));
        const zipBytes = await zip.generateAsync({ type: 'uint8array' });
        expect(zipBytes[0]).toBe(0x50); // 'P'
        expect(zipBytes[1]).toBe(0x4b); // 'K'
      } finally {
        createElSpy.mockRestore();
        createSpy.mockRestore();
        revokeSpy.mockRestore();
      }
    });
  });

  describe('UI Rendering, Accessibility, Mobile Touch Targets & Codec Transparency', () => {
    it('renders Video Compressor with High, Balanced, and Small Size presets and accessible controls', () => {
      const tool = getToolBySlug('video-compressor')!;
      renderTool(<VideoCompressorTool tool={tool} />);

      const presetSelect = screen.getByLabelText(/Bitrate \/ Quality Preset/i);
      expect(presetSelect).toHaveTextContent(/High \(2\.5 Mbps\)/i);
      expect(presetSelect).toHaveTextContent(/Balanced \(1\.2 Mbps\)/i);
      expect(presetSelect).toHaveTextContent(/Small Size \(600 kbps\)/i);
      expect(screen.getByLabelText(/Output Resolution/i)).toBeInTheDocument();
      expect(presetSelect.className).toContain('min-h-11');
    });

    it('renders Video Format Converter with transparent input/output support matrix and never fakes unsupported encoders', () => {
      const tool = getToolBySlug('video-format-converter')!;
      renderTool(<VideoFormatConverterTool tool={tool} />);

      expect(screen.getByRole('region', { name: /Supported input and output formats/i })).toBeInTheDocument();
      expect(screen.getByText(/Browser Input Decode Support/i)).toBeInTheDocument();
      expect(screen.getByText(/Available Local Output Formats/i)).toBeInTheDocument();

      const inputSupport = detectVideoInputSupport();
      expect(inputSupport.some((entry) => entry.id === 'mp4-h264')).toBe(true);
      expect(inputSupport.some((entry) => entry.id === 'mp4-hevc')).toBe(true);
    });

    it('renders Video to Audio Converter with genuine WAV/MP3 capability banner and zero network upload claims', () => {
      const tool = getToolBySlug('video-to-audio-converter')!;
      renderTool(<VideoToAudioConverterTool tool={tool} />);

      expect(screen.getByText(/Detected Browser Audio Extraction Support/i)).toBeInTheDocument();
      expect(screen.getByText(/MP3 Encoder \(Worker\)/i)).toBeInTheDocument();
      expect(screen.getByText(/WAV PCM Export/i)).toBeInTheDocument();
      expect(screen.getByText(/never merely renamed/i)).toBeInTheDocument();
    });


  });
});
