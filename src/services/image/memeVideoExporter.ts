import {
  detectMimeFromSignature,
  readFileHeaderBytes,
  sanitizeFilename,
} from '../fileService';
import {
  getAudioContextConstructor,
  getSupportedVideoExportFormats,
  MEDIA_LIMITS,
  type VideoExportFormatOption,
} from '../media/codecSupportService';
import { encodeFramesToGif } from '../media/gifEncoderService';
import { probeVideoMetadata } from '../media/videoEngineService';
import { createManagedCanvas, releaseCanvas } from './imageCanvas';
import type { MemeDocumentState } from './memeMakerTypes';
import { renderMemeDocumentToCanvas } from './memeRenderer';

export const MAX_MEME_VIDEO_DURATION_SEC = 60;
export const MAX_MEME_GIF_DURATION_SEC = 10;

export interface LoadedMemeVideo {
  objectUrl: string;
  posterDataUrl: string | null;
  width: number;
  height: number;
  duration: number;
  fileName: string;
  mimeType: string;
}

export interface LoadedMemeAudio {
  objectUrl: string;
  fileName: string;
}

export interface MemeVideoExportOptions {
  format?: VideoExportFormatOption;
  signal?: AbortSignal;
  onProgress?: (percent: number, message: string) => void;
  imageCache?: Map<string, HTMLImageElement>;
}

export interface MemeVideoExportResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  extension: string;
  width: number;
  height: number;
  durationSec: number;
  sizeBytes: number;
  audioIncluded: boolean;
}

async function captureVideoFirstFrame(objectUrl: string, maxEdge = 640): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    let settled = false;

    const finish = (dataUrl: string | null) => {
      if (settled) return;
      settled = true;
      video.onloadeddata = null;
      video.onerror = null;
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Ignore in JSDOM
      }
      resolve(dataUrl);
    };

    const timer = window.setTimeout(() => finish(null), 5000);

    video.onloadeddata = () => {
      window.clearTimeout(timer);
      try {
        const vw = video.videoWidth || 640;
        const vh = video.videoHeight || 360;
        const scale = Math.min(1, maxEdge / Math.max(vw, vh));
        const w = Math.max(2, Math.round(vw * scale));
        const h = Math.max(2, Math.round(vh * scale));
        const managed = createManagedCanvas(w, h);
        try {
          managed.ctx.drawImage(video, 0, 0, w, h);
          finish(managed.canvas.toDataURL('image/png'));
        } finally {
          releaseCanvas(managed.canvas);
        }
      } catch {
        finish(null);
      }
    };

    video.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };

    video.src = objectUrl;
  });
}

/**
 * Validates a local video file by size, magic bytes, and browser decoder probe,
 * returning a managed Object URL and poster frame thumbnail.
 */
export async function validateAndLoadMemeVideo(file: File): Promise<LoadedMemeVideo> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }
  if (file.size > MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 200 MB browser video limit.`);
  }

  const header = await readFileHeaderBytes(file, 32);
  const sig = detectMimeFromSignature(header);
  const allowedFormats = new Set(['MP4/Media', 'WebM', 'OGG']);
  const isVideoMime = file.type.startsWith('video/');
  if (!isVideoMime && (!sig || !allowedFormats.has(sig.format))) {
    throw new Error(`"${file.name}" does not appear to be a supported video file (MP4, WebM, MOV, or OGG).`);
  }

  const meta = await probeVideoMetadata(file);
  const objectUrl = URL.createObjectURL(file);
  let posterDataUrl: string | null;
  try {
    posterDataUrl = await captureVideoFirstFrame(objectUrl);
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }

  return {
    objectUrl,
    posterDataUrl,
    width: meta.width,
    height: meta.height,
    duration: meta.duration,
    fileName: file.name,
    mimeType: meta.mimeType,
  };
}

/**
 * Safely revokes a blob: object URL created by validateAndLoadMemeVideo / validateAndLoadMemeAudio.
 */
export function revokeMemeObjectUrl(url: string | null | undefined): void {
  if (typeof url === 'string' && url.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore already-revoked or invalid object URLs
    }
  }
}

/**
 * Validates a local background audio file (MP3, WAV, OGG, M4A, WebM) up to 50 MB.
 */
export async function validateAndLoadMemeAudio(file: File): Promise<LoadedMemeAudio> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes).`);
  }
  if (file.size > 50 * 1024 * 1024) {
    throw new Error(`"${file.name}" exceeds the 50 MB background audio limit.`);
  }
  const header = await readFileHeaderBytes(file, 32);
  const sig = detectMimeFromSignature(header);
  const allowedAudio = new Set(['MP3', 'WAV', 'OGG', 'MP4/Media', 'WebM']);
  if (!file.type.startsWith('audio/') && (!sig || !allowedAudio.has(sig.format))) {
    throw new Error(`"${file.name}" is not a supported audio track (MP3, WAV, M4A, OGG, or WebM).`);
  }

  return {
    objectUrl: URL.createObjectURL(file),
    fileName: file.name,
  };
}

export function getBestVideoExportFormat(): VideoExportFormatOption | null {
  const supported = getSupportedVideoExportFormats();
  if (supported.length === 0) return null;
  // Prefer MP4 H.264 if natively supported for best Instagram/WhatsApp compatibility, otherwise VP9/VP8 WebM
  const mp4 = supported.find((f) => f.extension === '.mp4');
  return mp4 ?? supported[0];
}

function waitForMediaReady(media: HTMLMediaElement, seekSec: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      media.onloadeddata = null;
      media.onseeked = null;
      media.onerror = null;
      resolve();
    };
    const timer = window.setTimeout(done, 4000);
    const onSeeked = () => {
      window.clearTimeout(timer);
      done();
    };
    const seekNow = () => {
      try {
        const clamped = Math.max(0, Math.min(seekSec, Math.max(0, (media.duration || 0) - 0.05)));
        if (Math.abs(media.currentTime - clamped) < 0.03) {
          onSeeked();
        } else {
          media.onseeked = onSeeked;
          media.currentTime = clamped;
        }
      } catch {
        onSeeked();
      }
    };
    if (media.readyState >= 2) {
      seekNow();
    } else {
      media.onloadeddata = seekNow;
      media.onerror = onSeeked;
    }
  });
}

function computeEvenExportSize(width: number, height: number, maxEdge = 1080): { width: number; height: number } {
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  const w = Math.max(2, Math.floor((width * scale) / 2) * 2);
  const h = Math.max(2, Math.floor((height * scale) / 2) * 2);
  return { width: w, height: h };
}

/**
 * Exports a Video Meme (animated overlays + video slots + scrolling Telugu news ticker + mixed audio)
 * locally in real time using HTML5 Canvas + Web Audio + MediaRecorder.
 */
export async function exportMemeVideo(
  doc: MemeDocumentState,
  options: MemeVideoExportOptions = {},
): Promise<MemeVideoExportResult> {
  const format = options.format ?? getBestVideoExportFormat();
  if (!format || typeof globalThis.MediaRecorder === 'undefined') {
    throw new Error(
      'Your browser does not support local MediaRecorder video encoding. Try Chrome, Edge, or Safari, or export as Animated GIF.',
    );
  }

  const videoSettings = doc.videoSettings ?? {
    durationSec: 10,
    trimStartSec: 0,
    trimEndSec: 10,
    fps: 30 as const,
    keepVideoAudio: true,
    bgAudioUrl: null,
    bgAudioVolume: 0.7,
  };

  const trimStart = Math.max(0, videoSettings.trimStartSec || 0);
  const rawDuration = Math.max(
    1,
    Math.min(
      MAX_MEME_VIDEO_DURATION_SEC,
      (videoSettings.trimEndSec > trimStart ? videoSettings.trimEndSec - trimStart : videoSettings.durationSec) || 8,
    ),
  );

  const exportSize = computeEvenExportSize(doc.width, doc.height, 1080);
  const scaledDoc: MemeDocumentState = {
    ...doc,
    width: exportSize.width,
    height: exportSize.height,
  };

  const managed = createManagedCanvas(exportSize.width, exportSize.height);
  const exportVideoCache = new Map<string, HTMLVideoElement>();
  const createdVideos: HTMLVideoElement[] = [];
  let bgAudioEl: HTMLAudioElement | null = null;
  let audioCtx: AudioContext | null = null;
  let rafId = 0;

  try {
    options.onProgress?.(4, 'Preparing video clips and audio mixer...');

    // Create dedicated export video elements so we don't disturb preview playback
    const videoSlots = doc.slots.filter((s) => s.mediaType === 'video' && Boolean(s.videoObjectUrl));
    for (const slot of videoSlots) {
      const url = slot.videoObjectUrl;
      if (!url || exportVideoCache.has(url)) continue;
      const vid = document.createElement('video');
      vid.src = url;
      vid.preload = 'auto';
      vid.playsInline = true;
      vid.loop = true;
      vid.muted = Boolean(slot.muted) || !videoSettings.keepVideoAudio;
      exportVideoCache.set(url, vid);
      createdVideos.push(vid);
    }

    await Promise.all(createdVideos.map((v) => waitForMediaReady(v, trimStart)));

    if (options.signal?.aborted) {
      throw new Error('Video export was cancelled.');
    }

    // Prepare canvas video stream
    if (typeof managed.canvas.captureStream !== 'function') {
      throw new Error('Canvas video captureStream() is not supported in this browser.');
    }
    const fps = videoSettings.fps || 30;
    const canvasStream = managed.canvas.captureStream(fps);
    const combinedTracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    let audioIncluded = false;

    // Optional Web Audio mixing for video slot audio + background audio track
    const AudioCtxCtor = getAudioContextConstructor();
    const wantsAudio =
      Boolean(AudioCtxCtor) &&
      ((videoSettings.keepVideoAudio && createdVideos.some((v) => !v.muted)) ||
        Boolean(videoSettings.bgAudioUrl));

    if (wantsAudio && AudioCtxCtor) {
      try {
        audioCtx = new AudioCtxCtor();
        const dest = audioCtx.createMediaStreamDestination();

        for (const vid of createdVideos) {
          if (vid.muted) continue;
          try {
            const srcNode = audioCtx.createMediaElementSource(vid);
            srcNode.connect(dest);
            audioIncluded = true;
          } catch {
            // Skip audio node if video has no audio track or browser restricts capture
          }
        }

        if (videoSettings.bgAudioUrl) {
          bgAudioEl = new Audio(videoSettings.bgAudioUrl);
          bgAudioEl.loop = true;
          bgAudioEl.volume = Math.max(0, Math.min(1, videoSettings.bgAudioVolume));
          await waitForMediaReady(bgAudioEl, 0);
          try {
            const bgNode = audioCtx.createMediaElementSource(bgAudioEl);
            const gain = audioCtx.createGain();
            gain.gain.value = Math.max(0, Math.min(1, videoSettings.bgAudioVolume));
            bgNode.connect(gain);
            gain.connect(dest);
            audioIncluded = true;
          } catch {
            // Ignore if audio capture unsupported
          }
        }

        if (audioIncluded) {
          for (const track of dest.stream.getAudioTracks()) {
            combinedTracks.push(track);
          }
        }
      } catch {
        audioIncluded = false;
      }
    }

    const mixedStream = new MediaStream(combinedTracks);
    const recorderOptions: MediaRecorderOptions = {
      mimeType: format.mimeType,
      videoBitsPerSecond: 4_500_000,
      ...(audioIncluded ? { audioBitsPerSecond: 128_000 } : {}),
    };
    const recorder = new MediaRecorder(mixedStream, recorderOptions);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    // Draw initial frame before starting MediaRecorder
    await renderMemeDocumentToCanvas(managed.canvas, scaledDoc, {
      imageCache: options.imageCache,
      videoCache: exportVideoCache,
      currentTimeSec: 0,
      selectedTarget: null,
      showPlaceholders: false,
    });

    const blob = await new Promise<Blob>((resolve, reject) => {
      let stopped = false;
      const startTimeMs = performance.now();

      const stopRecording = (cancelled = false) => {
        if (stopped) return;
        stopped = true;
        window.cancelAnimationFrame(rafId);
        for (const v of createdVideos) {
          v.pause();
        }
        bgAudioEl?.pause();
        if (recorder.state !== 'inactive') {
          try {
            recorder.stop();
          } catch {
            // Ignore stop race
          }
        }
        if (cancelled) {
          reject(new Error('Video export was cancelled.'));
        }
      };

      const onAbort = () => stopRecording(true);
      options.signal?.addEventListener('abort', onAbort, { once: true });

      recorder.onerror = () => {
        options.signal?.removeEventListener('abort', onAbort);
        reject(new Error('Browser video encoder encountered an error while recording.'));
      };

      recorder.onstop = () => {
        options.signal?.removeEventListener('abort', onAbort);
        if (options.signal?.aborted) return;
        const outputBlob = new Blob(chunks, { type: format.mimeType });
        if (outputBlob.size === 0) {
          reject(new Error('Recorded video was empty. Please try a different browser or GIF export.'));
          return;
        }
        resolve(outputBlob);
      };

      recorder.start(250);
      void Promise.all(createdVideos.map((v) => v.play().catch(() => undefined)));
      if (bgAudioEl) {
        void bgAudioEl.play().catch(() => undefined);
      }

      let renderingFrame = false;
      const tick = () => {
        if (stopped) return;
        const elapsedSec = (performance.now() - startTimeMs) / 1000;
        const pct = Math.min(99, Math.round(5 + (elapsedSec / rawDuration) * 94));
        options.onProgress?.(
          pct,
          `Recording video meme… ${elapsedSec.toFixed(1)}s / ${rawDuration.toFixed(1)}s`,
        );

        if (!renderingFrame) {
          renderingFrame = true;
          void renderMemeDocumentToCanvas(managed.canvas, scaledDoc, {
            imageCache: options.imageCache,
            videoCache: exportVideoCache,
            currentTimeSec: elapsedSec,
            selectedTarget: null,
            showPlaceholders: false,
          }).finally(() => {
            renderingFrame = false;
          });
        }

        if (elapsedSec >= rawDuration) {
          stopRecording(false);
          return;
        }
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    });

    options.onProgress?.(100, 'Video meme ready.');
    const base = sanitizeFilename(`tuttotools-video-${doc.templateId}-${doc.sizeId}`, 'tuttotools-video-meme');
    return {
      blob,
      fileName: `${base}${format.extension}`,
      mimeType: blob.type || format.mimeType,
      extension: format.extension,
      width: exportSize.width,
      height: exportSize.height,
      durationSec: rawDuration,
      sizeBytes: blob.size,
      audioIncluded,
    };
  } finally {
    window.cancelAnimationFrame(rafId);
    for (const v of createdVideos) {
      v.pause();
      v.removeAttribute('src');
      try {
        v.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    if (bgAudioEl) {
      bgAudioEl.pause();
      bgAudioEl.removeAttribute('src');
    }
    if (audioCtx) {
      void audioCtx.close().catch(() => undefined);
    }
    releaseCanvas(managed.canvas);
  }
}

/**
 * Exports a Video Meme or Animated Ticker Template as an Animated GIF89a
 * (capped at 10s, 10 FPS, 540px max edge) using TuttoTools's local GIF Web Worker.
 */
export async function exportMemeAnimatedGif(
  doc: MemeDocumentState,
  options: Pick<MemeVideoExportOptions, 'signal' | 'onProgress' | 'imageCache'> = {},
): Promise<MemeVideoExportResult> {
  const videoSettings = doc.videoSettings;
  const trimStart = Math.max(0, videoSettings?.trimStartSec || 0);
  const requestedDuration =
    videoSettings && videoSettings.trimEndSec > trimStart
      ? videoSettings.trimEndSec - trimStart
      : videoSettings?.durationSec || 5;
  const durationSec = Math.max(1, Math.min(MAX_MEME_GIF_DURATION_SEC, requestedDuration));
  const fps = 10;
  const frameCount = Math.max(2, Math.min(100, Math.round(durationSec * fps)));
  const gifSize = computeEvenExportSize(doc.width, doc.height, 540);
  const scaledDoc: MemeDocumentState = { ...doc, width: gifSize.width, height: gifSize.height };

  const managed = createManagedCanvas(gifSize.width, gifSize.height);
  const gifVideoCache = new Map<string, HTMLVideoElement>();
  const createdVideos: HTMLVideoElement[] = [];

  try {
    options.onProgress?.(4, 'Preparing frames for Animated GIF...');
    for (const slot of doc.slots) {
      if (slot.mediaType === 'video' && slot.videoObjectUrl && !gifVideoCache.has(slot.videoObjectUrl)) {
        const vid = document.createElement('video');
        vid.src = slot.videoObjectUrl;
        vid.preload = 'auto';
        vid.muted = true;
        vid.playsInline = true;
        gifVideoCache.set(slot.videoObjectUrl, vid);
        createdVideos.push(vid);
      }
    }

    const frames: Uint8ClampedArray[] = [];
    for (let i = 0; i < frameCount; i += 1) {
      if (options.signal?.aborted) {
        throw new Error('Animated GIF export was cancelled.');
      }
      const elapsedSec = i / fps;
      await Promise.all(
        createdVideos.map((vid) => {
          const clipDur = vid.duration && Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : durationSec;
          const targetTime = (trimStart + elapsedSec) % clipDur;
          return waitForMediaReady(vid, targetTime);
        }),
      );

      await renderMemeDocumentToCanvas(managed.canvas, scaledDoc, {
        imageCache: options.imageCache,
        videoCache: gifVideoCache,
        currentTimeSec: elapsedSec,
        selectedTarget: null,
        showPlaceholders: false,
      });

      const imageData = managed.ctx.getImageData(0, 0, gifSize.width, gifSize.height);
      frames.push(new Uint8ClampedArray(imageData.data));
      const pct = Math.round(5 + ((i + 1) / frameCount) * 48);
      options.onProgress?.(pct, `Capturing GIF frame ${i + 1} / ${frameCount}...`);
    }

    const gifResult = await encodeFramesToGif(frames, {
      width: gifSize.width,
      height: gifSize.height,
      delayMs: Math.round(1000 / fps),
      maxColors: 128,
      quality: 'balanced',
      loop: true,
      signal: options.signal,
      onProgress: options.onProgress,
    });

    const base = sanitizeFilename(`tuttotools-gif-${doc.templateId}-${doc.sizeId}`, 'tuttotools-meme-gif');
    return {
      blob: gifResult.blob,
      fileName: `${base}.gif`,
      mimeType: 'image/gif',
      extension: '.gif',
      width: gifSize.width,
      height: gifSize.height,
      durationSec,
      sizeBytes: gifResult.sizeBytes,
      audioIncluded: false,
    };
  } finally {
    for (const v of createdVideos) {
      v.pause();
      v.removeAttribute('src');
      try {
        v.load();
      } catch {
        // Ignore cleanup errors
      }
    }
    releaseCanvas(managed.canvas);
  }
}
