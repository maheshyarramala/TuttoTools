import {
  detectMimeFromSignature,
  generateOutputFilename,
  readFileHeaderBytes,
} from '../fileService';
import {
  getAudioContextConstructor,
  isMediaRecorderTypeSupported,
  MEDIA_LIMITS,
  estimateGifFrameBufferBytes,
  validateTimestamp,
  validateTrimRange,
  type VideoExportFormatOption,
} from './codecSupportService';

export interface VideoMetadata {
  width: number;
  height: number;
  duration: number;
  sizeBytes: number;
  fileName: string;
  mimeType: string;
}

export interface VideoReencodeOptions {
  startSec: number;
  endSec: number;
  targetWidth?: number; // undefined or 0 = original width
  fps?: number;
  videoBitsPerSecond: number;
  audioBitsPerSecond?: number;
  preserveAudio?: boolean;
  volumePercent?: number; // 0..200 (100 = unity)
  rotation?: 0 | 90 | 180 | 270;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  playbackSpeed?: number; // 0.5..2.0 (1 = normal)
  aspectRatio?: {
    outputWidth: number;
    outputHeight: number;
    fit: 'cover' | 'contain';
    backgroundColor?: string;
  };
  format: VideoExportFormatOption;
  suffix: string;
  signal?: AbortSignal;
  onProgress?: (percent: number, message: string) => void;
}

export interface VideoTimelineThumbnail {
  timeSec: number;
  url: string;
}

export interface ExtractedVideoFrameResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  timeSec: number;
  sizeBytes: number;
}

export interface VideoReencodeResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  width: number;
  height: number;
  durationSeconds: number;
  sizeBytes: number;
  audioIncluded: boolean;
  note?: string;
}

export interface VideoCompressionStats {
  originalBytes: number;
  outputBytes: number;
  savedBytes: number;
  reductionPercent: number;
  isLargerOrEqual: boolean;
}

export function calculateScaledDimensions(
  srcWidth: number,
  srcHeight: number,
  targetMaxWidth?: number,
): { width: number; height: number } {
  if (srcWidth <= 0 || srcHeight <= 0) {
    throw new Error('Source video has invalid dimensions.');
  }
  const maxW =
    targetMaxWidth && targetMaxWidth > 0
      ? Math.min(targetMaxWidth, srcWidth, MEDIA_LIMITS.MAX_VIDEO_WIDTH)
      : Math.min(srcWidth, MEDIA_LIMITS.MAX_VIDEO_WIDTH);

  const scale = maxW / srcWidth;
  // Video encoders work cleanly with even dimensions
  const width = Math.max(2, Math.floor((srcWidth * scale) / 2) * 2);
  const height = Math.max(2, Math.floor((srcHeight * scale) / 2) * 2);
  return { width, height };
}

export function calculateCompressionStats(
  originalBytes: number,
  outputBytes: number,
): VideoCompressionStats {
  const safeOriginal = Math.max(1, originalBytes);
  const savedBytes = originalBytes - outputBytes;
  const reductionPercent = (savedBytes / safeOriginal) * 100;
  return {
    originalBytes,
    outputBytes,
    savedBytes,
    reductionPercent,
    isLargerOrEqual: outputBytes >= originalBytes,
  };
}

/**
 * Estimates re-encoded video output size based on duration and target bitrates.
 */
export function estimateVideoOutputBytes(
  durationSeconds: number,
  videoBitsPerSecond: number,
  audioBitsPerSecond = 128_000,
  preserveAudio = true,
): number {
  const safeDuration = Math.max(0, Number.isFinite(durationSeconds) ? durationSeconds : 0);
  const totalBps = Math.max(100_000, videoBitsPerSecond) + (preserveAudio ? Math.max(0, audioBitsPerSecond) : 0);
  return Math.max(4096, Math.round((safeDuration * totalBps) / 8));
}

const NON_MEDIA_BINARY_FORMATS = new Set([
  'PDF',
  'PNG',
  'JPEG',
  'GIF',
  'WebP',
  'BMP',
  'AVIF',
  'ZIP/Office',
  'XLS',
  'SVG',
]);

/**
 * Verifies a video file's leading magic bytes locally to reject non-media files
 * (such as images, PDFs, or ZIP archives) disguised with a video file extension.
 */
export async function assertValidVideoContainerSignature(
  file: File,
): Promise<{ detectedFormat: string | null; detectedMime: string | null }> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty (0 bytes) and cannot be loaded.`);
  }
  const headerBytes = await readFileHeaderBytes(file, 64);
  const signature = detectMimeFromSignature(headerBytes);
  if (signature && NON_MEDIA_BINARY_FORMATS.has(signature.format)) {
    throw new Error(
      `"${file.name}" appears to be a ${signature.format} file rather than a valid video container. Choose a genuine video file.`,
    );
  }
  return {
    detectedFormat: signature?.format ?? null,
    detectedMime: signature?.mimeTypes[0] ?? null,
  };
}

export function probeVideoMetadata(file: File): Promise<VideoMetadata> {
  if (file.size === 0) {
    return Promise.reject(new Error(`"${file.name}" is empty (0 bytes) and cannot be loaded.`));
  }
  if (file.size > MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES) {
    return Promise.reject(
      new Error(
        `"${file.name}" exceeds the 200 MB browser video processing safeguard. Select a smaller file.`,
      ),
    );
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;

  return new Promise<VideoMetadata>((resolve, reject) => {
    let settled = false;

    const cleanup = () => {
      video.onloadedmetadata = null;
      video.ontimeupdate = null;
      video.onseeked = null;
      video.ondurationchange = null;
      video.onerror = null;
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Ignore in JSDOM
      }
      URL.revokeObjectURL(objectUrl);
    };

    const finish = (width: number, height: number, duration: number) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      cleanup();

      if (!Number.isFinite(duration) || duration <= 0 || width <= 0 || height <= 0) {
        reject(
          new Error(
            `"${file.name}" could not be decoded into playable video frames. The codec (e.g., HEVC/H.265 or ProRes) may not be supported by your browser.`,
          ),
        );
        return;
      }

      resolve({
        width,
        height,
        duration,
        sizeBytes: file.size,
        fileName: file.name,
        mimeType: file.type || 'video/mp4',
      });
    };

    const timeoutId = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(
        new Error(
          `Timed out reading "${file.name}". Your browser may not support this video codec or container.`,
        ),
      );
    }, 10_000);

    video.onloadedmetadata = () => {
      if (settled) return;
      const width = video.videoWidth;
      const height = video.videoHeight;
      const duration = video.duration;

      // MediaRecorder-produced WebM files often omit the EBML duration header, causing
      // Chromium to report duration === Infinity until sought to the end of the stream.
      if (duration === Number.POSITIVE_INFINITY && width > 0 && height > 0) {
        const handleResolvedDuration = () => {
          if (settled) return;
          const resolved = Number.isFinite(video.duration) && video.duration > 0
            ? video.duration
            : video.currentTime;
          if (Number.isFinite(resolved) && resolved > 0) {
            finish(video.videoWidth || width, video.videoHeight || height, resolved);
          }
        };
        video.ondurationchange = handleResolvedDuration;
        video.onseeked = handleResolvedDuration;
        video.ontimeupdate = handleResolvedDuration;
        try {
          video.currentTime = 1e7;
        } catch {
          finish(width, height, duration);
        }
        return;
      }

      finish(width, height, duration);
    };

    video.onerror = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      cleanup();
      reject(
        new Error(
          `Your browser cannot play or decode "${file.name}". Try a standard H.264 MP4 or VP8/VP9 WebM file.`,
        ),
      );
    };

    void assertValidVideoContainerSignature(file).then(
      () => {
        if (settled) return;
        video.src = objectUrl;
      },
      (err: unknown) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        cleanup();
        reject(err instanceof Error ? err : new Error(String(err)));
      },
    );
  });
}

function waitForSeek(video: HTMLVideoElement, targetTime: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Video processing was cancelled.'));
      return;
    }
    if (Math.abs(video.currentTime - targetTime) < 0.015) {
      resolve();
      return;
    }

    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error('Video seek failed while reading frames.'));
    };
    const onAbort = () => {
      cleanup();
      reject(new Error('Video processing was cancelled.'));
    };

    const timeoutId = window.setTimeout(() => {
      cleanup();
      reject(new Error('Video seek timed out.'));
    }, 8000);

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
    };

    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    signal?.addEventListener('abort', onAbort, { once: true });
    video.currentTime = targetTime;
  });
}

/**
 * Browser-local video re-encoding engine for Video Trimmer (#91) and Video Compressor (#93).
 * Uses HTMLVideoElement + Canvas + captureStream + Web Audio MediaStream routing + MediaRecorder.
 * Transparently re-encodes in real time (never falsely claims lossless stream-copy trimming).
 */
export async function reencodeVideoSegment(
  file: File,
  metadata: VideoMetadata,
  options: VideoReencodeOptions,
): Promise<VideoReencodeResult> {
  if (options.signal?.aborted) {
    throw new Error('Video processing was cancelled.');
  }
  if (!isMediaRecorderTypeSupported(options.format.mimeType)) {
    throw new Error(
      `This browser does not support MediaRecorder encoding for ${options.format.label} (${options.format.mimeType}).`,
    );
  }

  const rangeCheck = validateTrimRange(options.startSec, options.endSec, metadata.duration, {
    minSegmentSec: 0.2,
    maxSegmentSec: MEDIA_LIMITS.MAX_VIDEO_COMPRESS_SECONDS,
  });
  if (!rangeCheck.valid) {
    throw new Error(rangeCheck.error ?? 'Invalid video time range.');
  }

  const scaled = calculateScaledDimensions(
    metadata.width,
    metadata.height,
    options.targetWidth,
  );
  const rotation = options.rotation ?? 0;
  const flipH = Boolean(options.flipHorizontal);
  const flipV = Boolean(options.flipVertical);
  const speed = Math.max(0.5, Math.min(2.0, options.playbackSpeed ?? 1));
  const isQuarterTurn = rotation === 90 || rotation === 270;
  const aspectOpt = options.aspectRatio;
  const width = aspectOpt
    ? Math.max(2, Math.floor(Math.min(aspectOpt.outputWidth, MEDIA_LIMITS.MAX_VIDEO_WIDTH) / 2) * 2)
    : isQuarterTurn
      ? scaled.height
      : scaled.width;
  const height = aspectOpt
    ? Math.max(2, Math.floor(Math.min(aspectOpt.outputHeight, MEDIA_LIMITS.MAX_VIDEO_WIDTH) / 2) * 2)
    : isQuarterTurn
      ? scaled.width
      : scaled.height;
  const fps = Math.max(10, Math.min(60, options.fps ?? 30));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  if (typeof canvas.captureStream !== 'function') {
    throw new Error(
      'This browser does not support HTMLCanvasElement.captureStream(), which is required for browser-local video re-encoding.',
    );
  }
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) {
    throw new Error('Could not initialize 2D canvas context for video encoding.');
  }

  const drawTransformedFrame = (sourceVideo: HTMLVideoElement) => {
    if (aspectOpt) {
      const srcW = sourceVideo.videoWidth || metadata.width;
      const srcH = sourceVideo.videoHeight || metadata.height;
      ctx2d.fillStyle = aspectOpt.backgroundColor || '#050A16';
      ctx2d.fillRect(0, 0, width, height);

      if (aspectOpt.fit === 'cover') {
        const scale = Math.max(width / srcW, height / srcH);
        const drawW = srcW * scale;
        const drawH = srcH * scale;
        const dx = (width - drawW) / 2;
        const dy = (height - drawH) / 2;
        ctx2d.drawImage(sourceVideo, dx, dy, drawW, drawH);
      } else {
        const scale = Math.min(width / srcW, height / srcH);
        const drawW = srcW * scale;
        const drawH = srcH * scale;
        const dx = (width - drawW) / 2;
        const dy = (height - drawH) / 2;
        ctx2d.drawImage(sourceVideo, dx, dy, drawW, drawH);
      }
      return;
    }
    if (rotation === 0 && !flipH && !flipV) {
      ctx2d.drawImage(sourceVideo, 0, 0, width, height);
      return;
    }
    ctx2d.save();
    ctx2d.clearRect(0, 0, width, height);
    ctx2d.translate(width / 2, height / 2);
    if (rotation !== 0) {
      ctx2d.rotate((rotation * Math.PI) / 180);
    }
    ctx2d.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx2d.drawImage(sourceVideo, -scaled.width / 2, -scaled.height / 2, scaled.width, scaled.height);
    ctx2d.restore();
  };

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';

  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let audioIncluded = false;
  let audioNote: string | undefined;
  let canvasStream: MediaStream | null = null;
  let combinedStream: MediaStream | null = null;
  let rafId: number | null = null;

  const cleanup = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    try {
      video.pause();
    } catch {
      // Ignore
    }
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      // Ignore
    }
    canvasStream?.getTracks().forEach((t) => t.stop());
    combinedStream?.getTracks().forEach((t) => t.stop());
    audioDest?.stream.getTracks().forEach((t) => t.stop());
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(objectUrl);
  };

  try {
    options.onProgress?.(5, 'Loading source video stream...');
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timeoutId = window.setTimeout(() => {
        finish(new Error('Timed out loading the source video. The codec may be unsupported or the file may be too large for this browser.'));
      }, 15_000);
      const cleanupListeners = () => {
        window.clearTimeout(timeoutId);
        video.removeEventListener('canplay', onCanPlay);
        video.removeEventListener('error', onError);
        options.signal?.removeEventListener('abort', onAbort);
      };
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        if (error) reject(error);
        else resolve();
      };
      const onCanPlay = () => finish();
      const onError = () => finish(new Error(`Unable to decode video stream for "${file.name}".`));
      const onAbort = () => finish(new Error('Video processing was cancelled.'));
      video.addEventListener('canplay', onCanPlay, { once: true });
      video.addEventListener('error', onError, { once: true });
      options.signal?.addEventListener('abort', onAbort, { once: true });
      if (options.signal?.aborted) {
        onAbort();
        return;
      }
      video.load();
    });

    await waitForSeek(video, options.startSec, options.signal);

    canvasStream = canvas.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    // Preserve audio via Web Audio MediaStreamAudioDestinationNode when requested and supported
    const volumePercent = Math.max(0, Math.min(200, options.volumePercent ?? 100));
    const shouldIncludeAudio = options.preserveAudio !== false && volumePercent > 0;
    video.playbackRate = speed;

    let recorderMimeType = options.format.mimeType;
    const isExplicitVideoOnlyCodec = (mime: string): boolean => {
      const match = /codecs=([^;]+)/i.exec(mime);
      if (!match) return false;
      const codecs = match[1].toLowerCase();
      return !/(opus|vorbis|mp4a|aac|mp3|flac)/i.test(codecs);
    };

    if (shouldIncludeAudio && isExplicitVideoOnlyCodec(recorderMimeType)) {
      const upgradedCandidate = recorderMimeType.startsWith('video/webm')
        ? `${recorderMimeType},opus`
        : recorderMimeType.startsWith('video/mp4')
          ? `${recorderMimeType},mp4a.40.2`
          : '';
      if (upgradedCandidate && isMediaRecorderTypeSupported(upgradedCandidate)) {
        recorderMimeType = upgradedCandidate;
      }
    }

    const formatSupportsAudio = !isExplicitVideoOnlyCodec(recorderMimeType);

    if (shouldIncludeAudio && formatSupportsAudio) {
      const AudioCtx = getAudioContextConstructor();
      if (AudioCtx) {
        try {
          audioCtx = new AudioCtx();
          if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
            await audioCtx.resume().catch(() => {});
          }
          const mediaSource = audioCtx.createMediaElementSource(video);
          audioDest = audioCtx.createMediaStreamDestination();
          if (typeof audioCtx.createGain === 'function' && volumePercent !== 100) {
            const gainNode = audioCtx.createGain();
            gainNode.gain.value = volumePercent / 100;
            mediaSource.connect(gainNode);
            gainNode.connect(audioDest);
          } else {
            mediaSource.connect(audioDest);
          }
          // Do not connect to audioCtx.destination so re-encoding stays silent
          const audioTracks = audioDest.stream.getAudioTracks();
          if (audioTracks.length > 0) {
            tracks.push(...audioTracks);
            audioIncluded = true;
          }
        } catch {
          audioNote =
            'Audio track capture was unavailable in this browser; output contains video only.';
          video.muted = true;
        }
      } else {
        audioNote = 'Web Audio API unavailable; output contains video only.';
        video.muted = true;
      }
    } else {
      if (shouldIncludeAudio && !formatSupportsAudio) {
        audioNote = `The selected ${options.format.label} codec supports video only; audio was omitted.`;
      }
      video.muted = true;
    }

    combinedStream = new MediaStream(tracks);
    const chunks: Blob[] = [];
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combinedStream, {
        mimeType: recorderMimeType,
        videoBitsPerSecond: options.videoBitsPerSecond,
        audioBitsPerSecond: audioIncluded ? (options.audioBitsPerSecond ?? 128_000) : undefined,
      });
    } catch (recorderErr) {
      if (!audioIncluded) {
        throw recorderErr;
      }
      // Fallback to video-only stream if MediaRecorder rejects the combined audio+video codec
      audioDest?.stream.getTracks().forEach((t) => t.stop());
      audioIncluded = false;
      video.muted = true;
      audioNote =
        'Browser MediaRecorder rejected the audio track for this codec; exported video only.';
      combinedStream = new MediaStream(canvasStream.getVideoTracks());
      recorder = new MediaRecorder(combinedStream, {
        mimeType: options.format.mimeType,
        videoBitsPerSecond: options.videoBitsPerSecond,
      });
    }

    const segmentDuration = Math.max(0.1, options.endSec - options.startSec);

    const blob = await new Promise<Blob>((resolve, reject) => {
      let settled = false;

      const finishRecording = () => {
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        try {
          video.pause();
        } catch {
          // Ignore
        }
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      };

      const onAbort = () => {
        if (settled) return;
        settled = true;
        finishRecording();
        reject(new Error('Video processing was cancelled.'));
      };

      if (options.signal?.aborted) {
        onAbort();
        return;
      }
      options.signal?.addEventListener('abort', onAbort, { once: true });

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onerror = () => {
        if (settled) return;
        settled = true;
        options.signal?.removeEventListener('abort', onAbort);
        reject(new Error(`Browser MediaRecorder error while encoding ${options.format.label}.`));
      };

      recorder.onstop = () => {
        if (settled) return;
        settled = true;
        options.signal?.removeEventListener('abort', onAbort);
        const outBlob = new Blob(chunks, { type: options.format.mimeType });
        if (outBlob.size === 0) {
          reject(new Error('Re-encoded video output was empty (0 bytes).'));
          return;
        }
        options.onProgress?.(100, 'Video re-encoding complete.');
        resolve(outBlob);
      };

      const drawFrame = () => {
        if (settled) return;
        drawTransformedFrame(video);
        const elapsed = Math.max(0, video.currentTime - options.startSec);
        const pct = Math.min(96, Math.round(10 + (elapsed / segmentDuration) * 86));
        options.onProgress?.(
          pct,
          `Re-encoding video locally (${elapsed.toFixed(1)}s / ${segmentDuration.toFixed(1)}s)...`,
        );

        if (video.currentTime >= options.endSec - 0.03 || video.ended) {
          finishRecording();
          return;
        }
        rafId = requestAnimationFrame(drawFrame);
      };

      video.onended = () => {
        if (!settled) finishRecording();
      };

      // Draw initial frame before starting MediaRecorder
      drawTransformedFrame(video);
      recorder.start(250);
      void video
        .play()
        .then(() => {
          rafId = requestAnimationFrame(drawFrame);
        })
        .catch(() => {
          if (!settled) {
            settled = true;
            options.signal?.removeEventListener('abort', onAbort);
            reject(
              new Error(
                'Browser blocked local video playback required for re-encoding. Click Export directly to trigger playback.',
              ),
            );
          }
        });
    });

    const outName = generateOutputFilename(file.name, options.suffix, options.format.extension);
    return {
      blob,
      fileName: outName,
      mimeType: options.format.mimeType,
      width,
      height,
      durationSeconds: rangeCheck.segmentDuration / speed,
      sizeBytes: blob.size,
      audioIncluded,
      note: audioNote,
    };
  } finally {
    cleanup();
  }
}

export interface ExtractedGifFrames {
  width: number;
  height: number;
  delayMs: number;
  frames: Uint8ClampedArray[];
}

/**
 * Extracts evenly spaced RGBA video frames for Video to GIF (#92) with strict duration/frame caps.
 */
export async function extractVideoFramesForGif(
  file: File,
  metadata: VideoMetadata,
  options: {
    startSec: number;
    endSec: number;
    fps: number;
    targetWidth: number;
    signal?: AbortSignal;
    onProgress?: (percent: number, message: string) => void;
  },
): Promise<ExtractedGifFrames> {
  if (options.signal?.aborted) {
    throw new Error('GIF creation was cancelled.');
  }
  const rangeCheck = validateTrimRange(options.startSec, options.endSec, metadata.duration, {
    minSegmentSec: 0.2,
    maxSegmentSec: MEDIA_LIMITS.MAX_GIF_DURATION_SECONDS,
  });
  if (!rangeCheck.valid) {
    throw new Error(rangeCheck.error ?? 'Invalid GIF clip duration.');
  }

  const safeFps = Math.max(2, Math.min(20, Math.round(options.fps)));
  const clampedTargetWidth = Math.max(
    MEDIA_LIMITS.MIN_GIF_WIDTH,
    Math.min(MEDIA_LIMITS.MAX_GIF_WIDTH, Math.round(options.targetWidth)),
  );
  const { width, height } = calculateScaledDimensions(
    metadata.width,
    metadata.height,
    clampedTargetWidth,
  );

  const rawFrameCount = Math.max(2, Math.round(rangeCheck.segmentDuration * safeFps));
  if (rawFrameCount > MEDIA_LIMITS.MAX_GIF_FRAMES) {
    throw new Error(
      `Requested GIF requires ${rawFrameCount} frames, exceeding the ${MEDIA_LIMITS.MAX_GIF_FRAMES}-frame browser memory limit. Lower the FPS or shorten the clip.`,
    );
  }
  const frameBufferBytes = estimateGifFrameBufferBytes(width, height, rawFrameCount);
  if (frameBufferBytes > MEDIA_LIMITS.MAX_GIF_FRAME_BUFFER_BYTES) {
    const requiredMb = Math.ceil(frameBufferBytes / (1024 * 1024));
    const limitMb = Math.floor(MEDIA_LIMITS.MAX_GIF_FRAME_BUFFER_BYTES / (1024 * 1024));
    throw new Error(
      `This GIF would require about ${requiredMb} MB of raw frame memory, above the ${limitMb} MB browser safety limit. Reduce the output width, lower FPS, or shorten the clip.`,
    );
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx2d = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx2d) {
    throw new Error('Could not initialize 2D canvas context for GIF frame extraction.');
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanupListeners = () => {
        window.clearTimeout(timeoutId);
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
        options.signal?.removeEventListener('abort', onAbort);
      };
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        if (error) reject(error);
        else resolve();
      };
      const onLoaded = () => finish();
      const onError = () => finish(new Error(`Unable to decode "${file.name}" for GIF extraction.`));
      const onAbort = () => finish(new Error('GIF creation was cancelled.'));
      const timeoutId = window.setTimeout(
        () => finish(new Error('Timed out loading the source video for GIF extraction. Try a smaller or browser-compatible video.')),
        15_000,
      );
      video.addEventListener('loadeddata', onLoaded, { once: true });
      video.addEventListener('error', onError, { once: true });
      options.signal?.addEventListener('abort', onAbort, { once: true });
      if (options.signal?.aborted) {
        onAbort();
        return;
      }
      video.load();
    });

    const frames: Uint8ClampedArray[] = [];
    const stepSec = 1 / safeFps;

    for (let i = 0; i < rawFrameCount; i += 1) {
      if (options.signal?.aborted) {
        throw new Error('GIF creation was cancelled.');
      }
      const targetTime = Math.min(metadata.duration - 0.01, options.startSec + i * stepSec);
      await waitForSeek(video, targetTime, options.signal);
      ctx2d.drawImage(video, 0, 0, width, height);
      const imageData = ctx2d.getImageData(0, 0, width, height);
      frames.push(new Uint8ClampedArray(imageData.data));

      const pct = Math.round(((i + 1) / rawFrameCount) * 55);
      options.onProgress?.(pct, `Extracting frame ${i + 1} of ${rawFrameCount}...`);
    }

    return {
      width,
      height,
      delayMs: Math.round(1000 / safeFps),
      frames,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      // Ignore
    }
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Extracts lightweight timeline strip thumbnails using Blob Object URLs (never Base64).
 * Call the returned revokeAll() when unmounting or replacing the video.
 */
export async function extractVideoThumbnails(
  file: File,
  metadata: VideoMetadata,
  options: {
    count?: number;
    width?: number;
    signal?: AbortSignal;
  } = {},
): Promise<{ thumbnails: VideoTimelineThumbnail[]; revokeAll: () => void }> {
  if (options.signal?.aborted) {
    return { thumbnails: [], revokeAll: () => {} };
  }
  const count = Math.max(2, Math.min(12, Math.round(options.count ?? 8)));
  const thumbWidth = Math.max(64, Math.min(200, Math.round(options.width ?? 120)));
  const { width, height } = calculateScaledDimensions(metadata.width, metadata.height, thumbWidth);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) {
    return { thumbnails: [], revokeAll: () => {} };
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  const thumbnails: VideoTimelineThumbnail[] = [];
  const revokeAll = () => {
    thumbnails.forEach((t) => URL.revokeObjectURL(t.url));
  };

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timeoutId = window.setTimeout(() => finish(new Error('Thumbnail load timed out.')), 10_000);
      const cleanupListeners = () => {
        window.clearTimeout(timeoutId);
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
        options.signal?.removeEventListener('abort', onAbort);
      };
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        if (err) reject(err);
        else resolve();
      };
      const onLoaded = () => finish();
      const onError = () => finish(new Error('Unable to decode video thumbnails.'));
      const onAbort = () => finish(new Error('Cancelled'));
      video.addEventListener('loadeddata', onLoaded, { once: true });
      video.addEventListener('error', onError, { once: true });
      options.signal?.addEventListener('abort', onAbort, { once: true });
      video.load();
    });

    for (let i = 0; i < count; i += 1) {
      if (options.signal?.aborted) {
        revokeAll();
        return { thumbnails: [], revokeAll: () => {} };
      }
      const ratio = count === 1 ? 0 : i / (count - 1);
      const timeSec = Math.min(Math.max(0, metadata.duration - 0.05), ratio * metadata.duration);
      await waitForSeek(video, timeSec, options.signal);
      ctx2d.drawImage(video, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.72),
      );
      if (blob) {
        thumbnails.push({ timeSec, url: URL.createObjectURL(blob) });
      }
    }
    return { thumbnails, revokeAll };
  } catch {
    revokeAll();
    return { thumbnails: [], revokeAll: () => {} };
  } finally {
    video.pause();
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      // Ignore
    }
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(objectUrl);
  }
}

export interface FrameCaptureDimensions {
  width: number;
  height: number;
  fit?: 'cover' | 'contain';
  backgroundColor?: string;
}

function drawFrameToCanvas(
  ctx2d: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  srcWidth: number,
  srcHeight: number,
  outWidth: number,
  outHeight: number,
  targetDimensions?: FrameCaptureDimensions,
): void {
  if (!targetDimensions) {
    ctx2d.drawImage(video, 0, 0, outWidth, outHeight);
    return;
  }
  ctx2d.fillStyle = targetDimensions.backgroundColor ?? '#050A16';
  ctx2d.fillRect(0, 0, outWidth, outHeight);
  const fit = targetDimensions.fit ?? 'cover';
  const scale =
    fit === 'cover'
      ? Math.max(outWidth / srcWidth, outHeight / srcHeight)
      : Math.min(outWidth / srcWidth, outHeight / srcHeight);
  const drawW = srcWidth * scale;
  const drawH = srcHeight * scale;
  const dx = (outWidth - drawW) / 2;
  const dy = (outHeight - drawH) / 2;
  ctx2d.drawImage(video, dx, dy, drawW, drawH);
}

function extensionForImageMime(mimeType: 'image/png' | 'image/jpeg' | 'image/webp'): string {
  if (mimeType === 'image/jpeg') return '.jpg';
  if (mimeType === 'image/webp') return '.webp';
  return '.png';
}

/**
 * Extracts a single full-quality frame at a validated timestamp as PNG, JPEG, or WebP Blob.
 */
export async function extractSingleVideoFrame(
  file: File,
  metadata: VideoMetadata,
  timeSec: number,
  options: {
    maxWidth?: number;
    targetDimensions?: FrameCaptureDimensions;
    mimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
    quality?: number;
    signal?: AbortSignal;
  } = {},
): Promise<ExtractedVideoFrameResult> {
  if (options.signal?.aborted) {
    throw new Error('Frame extraction was cancelled.');
  }
  const timeCheck = validateTimestamp(timeSec, metadata.duration);
  if (!timeCheck.valid) {
    throw new Error(timeCheck.error ?? 'Invalid video timestamp.');
  }
  const safeTime = timeCheck.clampedSec;
  const dims = options.targetDimensions
    ? {
        width: Math.max(2, Math.min(MEDIA_LIMITS.MAX_VIDEO_WIDTH, Math.round(options.targetDimensions.width))),
        height: Math.max(2, Math.min(MEDIA_LIMITS.MAX_VIDEO_WIDTH, Math.round(options.targetDimensions.height))),
      }
    : calculateScaledDimensions(metadata.width, metadata.height, options.maxWidth);
  const mimeType = options.mimeType ?? 'image/png';

  const canvas = document.createElement('canvas');
  canvas.width = dims.width;
  canvas.height = dims.height;
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) {
    throw new Error('Could not initialize 2D canvas context for frame extraction.');
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timeoutId = window.setTimeout(() => finish(new Error('Timed out loading video frame.')), 12_000);
      const cleanupListeners = () => {
        window.clearTimeout(timeoutId);
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
        options.signal?.removeEventListener('abort', onAbort);
      };
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        if (err) reject(err);
        else resolve();
      };
      const onLoaded = () => finish();
      const onError = () => finish(new Error(`Unable to decode "${file.name}" for frame extraction.`));
      const onAbort = () => finish(new Error('Frame extraction was cancelled.'));
      video.addEventListener('loadeddata', onLoaded, { once: true });
      video.addEventListener('error', onError, { once: true });
      options.signal?.addEventListener('abort', onAbort, { once: true });
      video.load();
    });

    await waitForSeek(video, safeTime, options.signal);
    drawFrameToCanvas(
      ctx2d,
      video,
      video.videoWidth || metadata.width,
      video.videoHeight || metadata.height,
      dims.width,
      dims.height,
      options.targetDimensions,
    );

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), mimeType, options.quality ?? 0.92),
    );
    if (!blob || blob.size === 0) {
      throw new Error('Failed to encode extracted video frame.');
    }

    const ext = extensionForImageMime(mimeType);
    return {
      blob,
      fileName: generateOutputFilename(file.name, `frame-${safeTime.toFixed(1)}s`, ext),
      mimeType,
      width: dims.width,
      height: dims.height,
      timeSec: safeTime,
      sizeBytes: blob.size,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      // Ignore
    }
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Memory-safe batch frame extractor that reuses a single HTMLVideoElement, Canvas,
 * and Object URL across all requested timestamps while enforcing MAX_EXTRACTED_FRAMES.
 */
export async function extractVideoFramesAtTimestamps(
  file: File,
  metadata: VideoMetadata,
  timestamps: number[],
  options: {
    maxWidth?: number;
    mimeType?: 'image/png' | 'image/jpeg' | 'image/webp';
    quality?: number;
    signal?: AbortSignal;
    onProgress?: (percent: number, message: string) => void;
  } = {},
): Promise<ExtractedVideoFrameResult[]> {
  if (options.signal?.aborted) {
    throw new Error('Frame extraction was cancelled.');
  }
  if (timestamps.length === 0) {
    throw new Error('Provide at least one timestamp to extract.');
  }
  if (timestamps.length > MEDIA_LIMITS.MAX_EXTRACTED_FRAMES) {
    throw new Error(
      `Requested ${timestamps.length} frames, exceeding the ${MEDIA_LIMITS.MAX_EXTRACTED_FRAMES}-frame browser memory safety limit.`,
    );
  }

  const validatedTimes = timestamps.map((t) => {
    const check = validateTimestamp(t, metadata.duration);
    if (!check.valid) {
      throw new Error(check.error ?? `Invalid timestamp: ${t}s`);
    }
    return check.clampedSec;
  });

  const { width, height } = calculateScaledDimensions(
    metadata.width,
    metadata.height,
    options.maxWidth,
  );
  const mimeType = options.mimeType ?? 'image/png';
  const ext = extensionForImageMime(mimeType);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx2d = canvas.getContext('2d');
  if (!ctx2d) {
    throw new Error('Could not initialize 2D canvas context for batch frame extraction.');
  }

  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = objectUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    options.onProgress?.(5, 'Loading local video for frame extraction...');
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timeoutId = window.setTimeout(
        () => finish(new Error('Timed out loading video for frame extraction.')),
        12_000,
      );
      const cleanupListeners = () => {
        window.clearTimeout(timeoutId);
        video.removeEventListener('loadeddata', onLoaded);
        video.removeEventListener('error', onError);
        options.signal?.removeEventListener('abort', onAbort);
      };
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        cleanupListeners();
        if (err) reject(err);
        else resolve();
      };
      const onLoaded = () => finish();
      const onError = () => finish(new Error(`Unable to decode "${file.name}" for frame extraction.`));
      const onAbort = () => finish(new Error('Frame extraction was cancelled.'));
      video.addEventListener('loadeddata', onLoaded, { once: true });
      video.addEventListener('error', onError, { once: true });
      options.signal?.addEventListener('abort', onAbort, { once: true });
      if (options.signal?.aborted) {
        onAbort();
        return;
      }
      video.load();
    });

    const results: ExtractedVideoFrameResult[] = [];
    for (let i = 0; i < validatedTimes.length; i += 1) {
      if (options.signal?.aborted) {
        throw new Error('Frame extraction was cancelled.');
      }
      const timeSec = validatedTimes[i];
      await waitForSeek(video, timeSec, options.signal);
      ctx2d.drawImage(video, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), mimeType, options.quality ?? 0.92),
      );
      if (!blob || blob.size === 0) {
        throw new Error(`Failed to encode frame at ${timeSec.toFixed(1)}s.`);
      }
      results.push({
        blob,
        fileName: generateOutputFilename(
          file.name,
          `frame-${String(i + 1).padStart(2, '0')}-${timeSec.toFixed(1)}s`,
          ext,
        ),
        mimeType,
        width,
        height,
        timeSec,
        sizeBytes: blob.size,
      });
      options.onProgress?.(
        Math.round(((i + 1) / validatedTimes.length) * 100),
        `Extracted frame ${i + 1} of ${validatedTimes.length} (${timeSec.toFixed(1)}s)...`,
      );
    }

    return results;
  } finally {
    video.pause();
    video.removeAttribute('src');
    try {
      video.load();
    } catch {
      // Ignore
    }
    canvas.width = 0;
    canvas.height = 0;
    URL.revokeObjectURL(objectUrl);
  }
}

async function decodeImageElementForGif(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // Ignore
          }
        },
      };
    } catch {
      // Fall back to HTMLImageElement
    }
  }

  const url = URL.createObjectURL(file);
  const img = new Image();
  return new Promise((resolve, reject) => {
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (w <= 0 || h <= 0) {
        URL.revokeObjectURL(url);
        reject(new Error(`"${file.name}" has invalid image dimensions.`));
        return;
      }
      resolve({
        source: img,
        width: w,
        height: h,
        cleanup: () => URL.revokeObjectURL(url),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not decode image "${file.name}".`));
    };
    img.src = url;
  });
}

/**
 * Memory-safe image sequence to RGBA frames extractor for Image-to-GIF mode.
 * Releases every ImageBitmap / Object URL immediately after drawing each frame.
 */
export async function extractImageSequenceFramesForGif(
  files: File[],
  options: {
    fps: number;
    targetWidth: number;
    signal?: AbortSignal;
    onProgress?: (percent: number, message: string) => void;
  },
): Promise<ExtractedGifFrames> {
  if (options.signal?.aborted) {
    throw new Error('GIF creation was cancelled.');
  }
  if (files.length < 2) {
    throw new Error('Add at least 2 images to create an animated GIF.');
  }
  if (files.length > MEDIA_LIMITS.MAX_GIF_FRAMES) {
    throw new Error(
      `Image sequence has ${files.length} frames, exceeding the ${MEDIA_LIMITS.MAX_GIF_FRAMES}-frame memory cap.`,
    );
  }

  const safeFps = Math.max(1, Math.min(20, Math.round(options.fps)));
  const clampedWidth = Math.max(
    MEDIA_LIMITS.MIN_GIF_WIDTH,
    Math.min(MEDIA_LIMITS.MAX_GIF_WIDTH, Math.round(options.targetWidth)),
  );

  // Inspect first image to establish uniform canvas aspect ratio
  const first = await decodeImageElementForGif(files[0]);
  const { width, height } = calculateScaledDimensions(first.width, first.height, clampedWidth);

  const frameBufferBytes = estimateGifFrameBufferBytes(width, height, files.length);
  if (frameBufferBytes > MEDIA_LIMITS.MAX_GIF_FRAME_BUFFER_BYTES) {
    first.cleanup();
    const requiredMb = Math.ceil(frameBufferBytes / (1024 * 1024));
    const limitMb = Math.floor(MEDIA_LIMITS.MAX_GIF_FRAME_BUFFER_BYTES / (1024 * 1024));
    throw new Error(
      `This image sequence requires ~${requiredMb} MB of raw frame memory, exceeding the ${limitMb} MB browser limit. Reduce output width or frame count.`,
    );
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx2d = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx2d) {
    first.cleanup();
    throw new Error('Could not initialize 2D canvas context for image sequence GIF.');
  }

  const drawContained = (src: CanvasImageSource, srcW: number, srcH: number) => {
    ctx2d.fillStyle = '#0f172a';
    ctx2d.fillRect(0, 0, width, height);
    const scale = Math.min(width / srcW, height / srcH);
    const drawW = Math.round(srcW * scale);
    const drawH = Math.round(srcH * scale);
    const dx = Math.floor((width - drawW) / 2);
    const dy = Math.floor((height - drawH) / 2);
    ctx2d.drawImage(src, dx, dy, drawW, drawH);
  };

  const frames: Uint8ClampedArray[] = [];
  try {
    drawContained(first.source, first.width, first.height);
    frames.push(new Uint8ClampedArray(ctx2d.getImageData(0, 0, width, height).data));
    first.cleanup();
    options.onProgress?.(Math.round((1 / files.length) * 55), `Prepared image 1 of ${files.length}...`);

    for (let i = 1; i < files.length; i += 1) {
      if (options.signal?.aborted) {
        throw new Error('GIF creation was cancelled.');
      }
      const decoded = await decodeImageElementForGif(files[i]);
      try {
        drawContained(decoded.source, decoded.width, decoded.height);
        frames.push(new Uint8ClampedArray(ctx2d.getImageData(0, 0, width, height).data));
      } finally {
        decoded.cleanup();
      }
      options.onProgress?.(
        Math.round(((i + 1) / files.length) * 55),
        `Prepared image ${i + 1} of ${files.length}...`,
      );
    }

    return {
      width,
      height,
      delayMs: Math.round(1000 / safeFps),
      frames,
    };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}
