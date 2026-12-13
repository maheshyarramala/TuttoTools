import { describe, expect, it, vi } from 'vitest';
import {
  computeWaveformPeaks,
  convertAudioFile,
  decodeAudioFile,
  encodeWavFromChannels,
  inspectWavHeader,
  resampleAndMixChannels,
  sliceAudioChannels,
  trimDecodedAudio,
  type DecodedAudioData,
} from '../services/media/audioEngineService';
import {
  formatMediaTime,
  getSupportedAudioExportFormats,
  MEDIA_LIMITS,
  estimateGifFrameBufferBytes,
  validateTrimRange,
} from '../services/media/codecSupportService';
import {
  encodeFramesToGifDirect,
  estimateGifSizeBytes,
  hasValidGifHeader,
} from '../services/media/gifEncoderService';
import {
  calculateCompressionStats,
  calculateScaledDimensions,
  extractVideoFramesForGif,
  probeVideoMetadata,
  reencodeVideoSegment,
  type VideoMetadata,
} from '../services/media/videoEngineService';
import {
  MEDIA_STUDIO_OPERATIONS,
  validateMediaStudioRequest,
} from '../services/media/mediaStudioService';

function createSineWave(sampleRate: number, durationSec: number, freqHz = 440): Float32Array {
  const length = Math.round(sampleRate * durationSec);
  const samples = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * 0.5;
  }
  return samples;
}

describe('Phase 9 Media Services (JSDOM pure-logic + mocked browser API paths)', () => {
  describe('Media Studio request validation', () => {
    const makeFile = (name: string, size = 1) => {
      const file = new File(['x'], name);
      Object.defineProperty(file, 'size', { value: size });
      return file;
    };

    it('requires exactly one file except for merges and caps merge batches', () => {
      const file = makeFile('clip.mp4');
      expect(validateMediaStudioRequest({ kind: 'video', operation: 'convert', files: [] })).toMatch(/select a media file/i);
      expect(validateMediaStudioRequest({ kind: 'video', operation: 'convert', files: [file, file] })).toMatch(/exactly one/i);
      expect(validateMediaStudioRequest({ kind: 'audio', operation: 'merge', files: [file] })).toMatch(/at least two/i);
      expect(validateMediaStudioRequest({ kind: 'audio', operation: 'merge', files: Array(6).fill(file) })).toMatch(/no more than 5/i);
      expect(validateMediaStudioRequest({ kind: 'audio', operation: 'merge', files: [file, makeFile('other.wav')] })).toBeNull();
      expect(validateMediaStudioRequest({
        kind: 'audio',
        operation: 'merge',
        files: [
          makeFile('part-a.wav', 60 * 1024 * 1024),
          makeFile('part-b.wav', 41 * 1024 * 1024),
        ],
      })).toMatch(/combined merge input exceeds the 100 MB/i);
    });

    it('rejects empty and oversized files before creating a worker', () => {
      expect(validateMediaStudioRequest({
        kind: 'audio',
        operation: 'metadata',
        files: [makeFile('empty.wav', 0)],
      })).toMatch(/empty/i);
      expect(validateMediaStudioRequest({
        kind: 'audio',
        operation: 'metadata',
        files: [makeFile('large.wav', 100 * 1024 * 1024 + 1)],
      })).toMatch(/100 MB/i);
      expect(validateMediaStudioRequest({
        kind: 'video',
        operation: 'metadata',
        files: [makeFile('large.mp4', 200 * 1024 * 1024 + 1)],
      })).toMatch(/200 MB/i);
    });

    it('keeps the existing media operations while exposing the broader Studio actions', () => {
      expect(MEDIA_STUDIO_OPERATIONS.audio.map(({ id }) => id)).toContain('to-mp3');
      expect(MEDIA_STUDIO_OPERATIONS.video.map(({ id }) => id)).toEqual(
        expect.arrayContaining(['extract-audio', 'gif', 'frames', 'thumbnail', 'subtitles']),
      );
    });
  });

  describe('Codec support & trim validation', () => {
    it('always provides offline 16-bit and 32-bit PCM WAV export options', () => {
      const formats = getSupportedAudioExportFormats();
      expect(formats.some((f) => f.id === 'wav-pcm16' && f.engine === 'wav-pcm')).toBe(true);
      expect(formats.some((f) => f.id === 'wav-float32' && f.engine === 'wav-pcm')).toBe(true);
    });

    it('formats media timestamps cleanly for sub-hour and multi-hour clips', () => {
      expect(formatMediaTime(0)).toBe('00:00.0');
      expect(formatMediaTime(65.4)).toBe('01:05.4');
      expect(formatMediaTime(3661.2)).toBe('1:01:01.2');
      expect(formatMediaTime(-5)).toBe('00:00.0');
    });

    it('rejects negative, reversed, zero-length, out-of-bounds, and over-limit trim ranges', () => {
      expect(validateTrimRange(-1, 5, 10).valid).toBe(false);
      expect(validateTrimRange(5, 5, 10).valid).toBe(false);
      expect(validateTrimRange(7, 3, 10).valid).toBe(false);
      expect(validateTrimRange(0, 12, 10).valid).toBe(false);
      expect(validateTrimRange(0, 16, 30, { maxSegmentSec: MEDIA_LIMITS.MAX_GIF_DURATION_SECONDS }).valid).toBe(
        false,
      );

      const ok = validateTrimRange(1.5, 4.5, 10, { maxSegmentSec: 15 });
      expect(ok.valid).toBe(true);
      expect(ok.segmentDuration).toBeCloseTo(3.0, 4);
    });
  });

  describe('Audio Converter & Audio Trimmer services', () => {
    it('encodes genuine 16-bit PCM and 32-bit IEEE float WAV buffers with valid RIFF/WAVE headers', () => {
      const sampleRate = 44100;
      const left = createSineWave(sampleRate, 1.0, 440);
      const right = createSineWave(sampleRate, 1.0, 660);

      const wav16 = encodeWavFromChannels([left, right], sampleRate, 16);
      const info16 = inspectWavHeader(wav16);
      expect(info16.valid).toBe(true);
      expect(info16.audioFormat).toBe(1);
      expect(info16.numChannels).toBe(2);
      expect(info16.sampleRate).toBe(44100);
      expect(info16.bitsPerSample).toBe(16);
      expect(info16.durationSeconds).toBeCloseTo(1.0, 3);
      expect(wav16.byteLength).toBe(44 + 44100 * 2 * 2);

      const wav32 = encodeWavFromChannels([left], 22050, 32);
      const info32 = inspectWavHeader(wav32);
      expect(info32.valid).toBe(true);
      expect(info32.audioFormat).toBe(3);
      expect(info32.numChannels).toBe(1);
      expect(info32.bitsPerSample).toBe(32);
      expect(info32.sampleRate).toBe(22050);
    });

    it('rejects empty buffers and unsupported sample rates when encoding WAV', () => {
      expect(() => encodeWavFromChannels([], 44100, 16)).toThrow(/empty/i);
      expect(() => encodeWavFromChannels([new Float32Array(0)], 44100, 16)).toThrow(/empty/i);
      expect(() => encodeWavFromChannels([new Float32Array(100)], 4000, 16)).toThrow(/sample rate/i);
      expect(inspectWavHeader(new ArrayBuffer(10)).valid).toBe(false);
    });

    it('slices audio channels accurately and rejects invalid trim boundaries', () => {
      const sampleRate = 10000;
      const mono = createSineWave(sampleRate, 4.0, 220);

      const sliced = sliceAudioChannels([mono], sampleRate, 1.0, 2.5);
      expect(sliced.length).toBe(15000);
      expect(sliced.durationSeconds).toBeCloseTo(1.5, 4);

      expect(() => sliceAudioChannels([mono], sampleRate, 2.5, 2.5)).toThrow(/strictly greater/i);
      expect(() => sliceAudioChannels([mono], sampleRate, -0.5, 1.0)).toThrow(/negative/i);
      expect(() => sliceAudioChannels([mono], sampleRate, 0, 10.0)).toThrow(/exceeds/i);
    });

    it('resamples and mixes channels between mono and stereo cleanly', async () => {
      const left = createSineWave(44100, 0.5, 440);
      const right = createSineWave(44100, 0.5, 880);

      const monoDown = await resampleAndMixChannels([left, right], 44100, 22050, 'mono');
      expect(monoDown.numberOfChannels).toBe(1);
      expect(monoDown.sampleRate).toBe(22050);
      expect(monoDown.channelData[0].length).toBeCloseTo(11025, -1);

      const stereoUp = await resampleAndMixChannels([left], 44100, 44100, 'stereo');
      expect(stereoUp.numberOfChannels).toBe(2);
      expect(stereoUp.channelData[0].length).toBe(left.length);
      expect(stereoUp.channelData[1].length).toBe(left.length);
    });

    it('computes normalized waveform peaks in [0, 1]', () => {
      const wave = createSineWave(8000, 1.0, 100);
      const peaks = computeWaveformPeaks([wave], 64);
      expect(peaks).toHaveLength(64);
      expect(Math.max(...peaks)).toBeCloseTo(1, 3);
      expect(Math.min(...peaks)).toBeGreaterThanOrEqual(0);
      expect(computeWaveformPeaks([], 64)).toEqual([]);
    });

    it('decodes audio via mocked AudioContext, guarantees ctx.close() on failure, and trims to valid WAV', async () => {
      const closeSpy = vi.fn().mockResolvedValue(undefined);
      const sampleRate = 16000;
      const sine = createSineWave(sampleRate, 2.0, 440);

      class MockAudioContext {
        decodeAudioData = vi.fn().mockResolvedValue({
          sampleRate,
          numberOfChannels: 1,
          duration: 2.0,
          length: sine.length,
          getChannelData: () => sine,
        });
        close = closeSpy;
      }

      const originalAudioCtx = (globalThis as { AudioContext?: unknown }).AudioContext;
      (globalThis as { AudioContext?: unknown }).AudioContext = MockAudioContext;

      try {
        const fakeFile = new File([new Uint8Array(64)], 'sample.mp3', { type: 'audio/mpeg' });
        const decoded: DecodedAudioData = await decodeAudioFile(fakeFile);
        expect(decoded.sampleRate).toBe(16000);
        expect(decoded.duration).toBe(2.0);
        expect(closeSpy).toHaveBeenCalledTimes(1);

        const wavFormat = getSupportedAudioExportFormats()[0];
        const trimmed = await trimDecodedAudio(decoded, 'sample.mp3', {
          startSec: 0.5,
          endSec: 1.5,
          format: wavFormat,
        });
        expect(trimmed.fileName).toBe('sample-trimmed.wav');
        expect(trimmed.durationSeconds).toBeCloseTo(1.0, 3);
        expect(trimmed.sizeBytes).toBeGreaterThan(44);

        const converted = await convertAudioFile(fakeFile, {
          format: wavFormat,
          sampleRate: 16000,
          channels: 'mono',
        });
        expect(converted.fileName).toBe('sample-converted.wav');
        expect(converted.sizeBytes).toBeGreaterThan(44);

        // Corrupt decode failure still closes AudioContext cleanly
        class FailingAudioContext {
          decodeAudioData = vi.fn().mockRejectedValue(new Error('EncodingError'));
          close = closeSpy;
        }
        (globalThis as { AudioContext?: unknown }).AudioContext = FailingAudioContext;

        await expect(decodeAudioFile(fakeFile)).rejects.toThrow(/Could not decode/i);
        expect(closeSpy).toHaveBeenCalledTimes(3); // 1 (decode) + 1 (convertAudioFile) + 1 (fail)
      } finally {
        (globalThis as { AudioContext?: unknown }).AudioContext = originalAudioCtx;
      }
    });

    it('rejects oversized decoded duration before copying PCM channel buffers and still closes AudioContext', async () => {
      const close = vi.fn().mockResolvedValue(undefined);
      const getChannelData = vi.fn(() => new Float32Array(1));
      class LongAudioContext {
        decodeAudioData = vi.fn().mockResolvedValue({
          sampleRate: 48000,
          numberOfChannels: 2,
          duration: 31 * 60,
          length: 48000 * 31 * 60,
          getChannelData,
        });
        close = close;
      }
      const originalAudioCtx = (globalThis as { AudioContext?: unknown }).AudioContext;
      (globalThis as { AudioContext?: unknown }).AudioContext = LongAudioContext;
      try {
        const file = new File([new Uint8Array(128)], 'long-audio.mp3', { type: 'audio/mpeg' });
        await expect(decodeAudioFile(file)).rejects.toThrow(/30-minute browser memory safeguard/i);
        expect(getChannelData).not.toHaveBeenCalled();
        expect(close).toHaveBeenCalledTimes(1);
      } finally {
        (globalThis as { AudioContext?: unknown }).AudioContext = originalAudioCtx;
      }
    });

    it('rejects empty audio files cleanly before opening AudioContext', async () => {
      const empty = new File([], 'empty.wav', { type: 'audio/wav' });
      await expect(decodeAudioFile(empty)).rejects.toThrow(/empty/i);
    });
  });

  describe('Video Trimmer & Video Compressor helpers', () => {
    it('rejects an already-cancelled video export before allocating browser media resources', async () => {
      const controller = new AbortController();
      controller.abort();
      const createUrl = vi.spyOn(URL, 'createObjectURL');

      await expect(
        reencodeVideoSegment(
          new File(['video'], 'cancelled.mp4', { type: 'video/mp4' }),
          { width: 640, height: 360, duration: 2, sizeBytes: 5, fileName: 'cancelled.mp4', mimeType: 'video/mp4' },
          {
            startSec: 0,
            endSec: 1,
            videoBitsPerSecond: 500_000,
            format: {} as never,
            suffix: 'trimmed',
            signal: controller.signal,
          },
        ),
      ).rejects.toThrow(/cancelled/i);

      expect(createUrl).not.toHaveBeenCalled();
      createUrl.mockRestore();
    });

    it('scales video dimensions cleanly to even pixel sizes and caps at 1920px', () => {
      expect(calculateScaledDimensions(1920, 1080, 1280)).toEqual({ width: 1280, height: 720 });
      expect(calculateScaledDimensions(1920, 1080, 854)).toEqual({ width: 854, height: 480 });
      expect(calculateScaledDimensions(640, 360, 1280)).toEqual({ width: 640, height: 360 });
      expect(calculateScaledDimensions(3840, 2160)).toEqual({ width: 1920, height: 1080 });
      expect(() => calculateScaledDimensions(0, 1080)).toThrow(/invalid dimensions/i);
    });

    it('honestly computes compression stats including when re-encoded output is larger', () => {
      const smaller = calculateCompressionStats(10_000_000, 4_000_000);
      expect(smaller.savedBytes).toBe(6_000_000);
      expect(smaller.reductionPercent).toBeCloseTo(60, 2);
      expect(smaller.isLargerOrEqual).toBe(false);

      const larger = calculateCompressionStats(2_000_000, 2_500_000);
      expect(larger.savedBytes).toBe(-500_000);
      expect(larger.reductionPercent).toBeCloseTo(-25, 2);
      expect(larger.isLargerOrEqual).toBe(true);
    });

    it('handles unsupported codec errors in probeVideoMetadata and revokes Object URL', async () => {
      const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-video');
      const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
      const origCreateElement = document.createElement.bind(document);

      const videoEl = origCreateElement('video');
      const createElementSpy = vi.spyOn(document, 'createElement').mockImplementation(((
        tagName: string,
      ) => {
        if (tagName === 'video') return videoEl;
        return origCreateElement(tagName);
      }) as typeof document.createElement);

      try {
        const file = new File([new Uint8Array(128)], 'hevc-clip.mov', { type: 'video/quicktime' });
        const promise = probeVideoMetadata(file);
        // Simulate browser codec decode failure
        videoEl.onerror?.(new Event('error'));
        await expect(promise).rejects.toThrow(/cannot play or decode/i);
        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-video');
      } finally {
        createElementSpy.mockRestore();
        createSpy.mockRestore();
        revokeSpy.mockRestore();
      }
    });

    it('rejects reencodeVideoSegment clearly when browser lacks MediaRecorder support', async () => {
      const metadata: VideoMetadata = {
        width: 640,
        height: 360,
        duration: 5,
        sizeBytes: 1024,
        fileName: 'clip.mp4',
        mimeType: 'video/mp4',
      };
      const file = new File([new Uint8Array(1024)], 'clip.mp4', { type: 'video/mp4' });
      await expect(
        reencodeVideoSegment(file, metadata, {
          startSec: 0,
          endSec: 3,
          videoBitsPerSecond: 1_000_000,
          format: {
            id: 'webm-vp9',
            label: 'WebM (VP9)',
            mimeType: 'video/webm;codecs=vp9',
            extension: '.webm',
            description: 'VP9',
          },
          suffix: 'trimmed',
        }),
      ).rejects.toThrow(/does not support MediaRecorder/i);
    });
  });

  describe('Video to GIF encoder & safety caps', () => {
    it('rejects an already-cancelled GIF extraction before allocating media resources', async () => {
      const controller = new AbortController();
      controller.abort();
      const createUrl = vi.spyOn(URL, 'createObjectURL');
      const file = new File([new Uint8Array(10)], 'cancelled.mp4', { type: 'video/mp4' });
      const meta: VideoMetadata = {
        width: 640,
        height: 360,
        duration: 5,
        sizeBytes: 10,
        fileName: 'cancelled.mp4',
        mimeType: 'video/mp4',
      };
      await expect(extractVideoFramesForGif(file, meta, {
        startSec: 0,
        endSec: 2,
        fps: 10,
        targetWidth: 320,
        signal: controller.signal,
      })).rejects.toThrow(/cancelled/i);
      expect(createUrl).not.toHaveBeenCalled();
      createUrl.mockRestore();
    });

    it('encodes RGBA frames into a genuine binary GIF89a with valid header and frame count', () => {
      const width = 32;
      const height = 24;
      const makeSolidFrame = (r: number, g: number, b: number) => {
        const rgba = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < rgba.length; i += 4) {
          rgba[i] = r;
          rgba[i + 1] = g;
          rgba[i + 2] = b;
          rgba[i + 3] = 255;
        }
        return rgba;
      };

      const frames = [
        makeSolidFrame(220, 40, 40),
        makeSolidFrame(40, 180, 70),
        makeSolidFrame(40, 90, 220),
      ];

      const result = encodeFramesToGifDirect(frames, {
        width,
        height,
        delayMs: 100,
        maxColors: 64,
        quality: 'balanced',
        loop: true,
      });

      expect(hasValidGifHeader(result.bytes)).toBe(true);
      expect(result.frameCount).toBe(3);
      expect(result.sizeBytes).toBeGreaterThan(50);
      expect(result.blob.type).toBe('image/gif');
      // GIF89a logical screen width & height are little-endian at bytes 6..9
      const view = new DataView(result.bytes.buffer);
      expect(view.getUint16(6, true)).toBe(width);
      expect(view.getUint16(8, true)).toBe(height);
    });

    it('estimates retained RGBA frame memory and enforces the GIF memory budget', () => {
      expect(estimateGifFrameBufferBytes(480, 270, 50)).toBe(480 * 270 * 4 * 50);
      expect(estimateGifFrameBufferBytes(960, 540, 300)).toBeGreaterThan(
        MEDIA_LIMITS.MAX_GIF_FRAME_BUFFER_BYTES,
      );
      expect(estimateGifFrameBufferBytes(0, 540, 300)).toBe(Number.POSITIVE_INFINITY);
    });

    it('rejects empty frame arrays and enforces GIF duration safety caps', async () => {
      expect(() =>
        encodeFramesToGifDirect([], { width: 32, height: 32, delayMs: 100 }),
      ).toThrow(/zero frames/i);

      expect(estimateGifSizeBytes(480, 270, 50, 128)).toBeGreaterThan(4096);
      expect(hasValidGifHeader(new Uint8Array([0, 1, 2, 3]))).toBe(false);

      const file = new File([new Uint8Array(100)], 'long.mp4', { type: 'video/mp4' });
      const meta: VideoMetadata = {
        width: 640,
        height: 360,
        duration: 40,
        sizeBytes: 100,
        fileName: 'long.mp4',
        mimeType: 'video/mp4',
      };
      await expect(
        extractVideoFramesForGif(file, meta, {
          startSec: 0,
          endSec: 20, // exceeds 15s cap
          fps: 10,
          targetWidth: 320,
        }),
      ).rejects.toThrow(/15s browser memory safety limit/i);
    });
  });
});
