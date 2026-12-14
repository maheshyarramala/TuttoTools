export interface AudioExportFormatOption {
  id: string;
  label: string;
  mimeType: string;
  extension: string;
  engine: 'wav-pcm' | 'media-recorder';
  bitDepth?: 16 | 32;
  supportsBitrate: boolean;
  description: string;
}

export interface VideoExportFormatOption {
  id: string;
  label: string;
  mimeType: string;
  extension: string;
  description: string;
}

export interface MediaCapabilities {
  hasAudioContext: boolean;
  hasOfflineAudioContext: boolean;
  hasMediaRecorder: boolean;
  hasCanvasCaptureStream: boolean;
  hasWebCodecs: boolean;
  hasWorker: boolean;
  audioExportFormats: AudioExportFormatOption[];
  videoExportFormats: VideoExportFormatOption[];
}

const MB = 1024 * 1024;

export const MEDIA_LIMITS = {
  MAX_AUDIO_FILE_BYTES: 100 * MB,
  MAX_VIDEO_FILE_BYTES: 200 * MB,
  MAX_AUDIO_WAV_SECONDS: 30 * 60, // 30 minutes
  MAX_AUDIO_RECORDER_SECONDS: 10 * 60, // 10 minutes (real-time MediaRecorder)
  MAX_VIDEO_TRIM_SECONDS: 180, // 3 minutes (real-time re-encode)
  MAX_VIDEO_COMPRESS_SECONDS: 240, // 4 minutes (real-time re-encode)
  MAX_GIF_DURATION_SECONDS: 15,
  MAX_GIF_FRAMES: 300,
  // Raw RGBA frames remain resident until GIF encoding finishes; cap this buffer explicitly.
  MAX_GIF_FRAME_BUFFER_BYTES: 192 * MB,
  MAX_GIF_WIDTH: 960,
  MIN_GIF_WIDTH: 64,
  MAX_VIDEO_WIDTH: 1920,
  MAX_EXTRACTED_FRAMES: 30,
  MIN_FRAME_INTERVAL_SECONDS: 0.25,
} as const;

const RECORDER_AUDIO_CANDIDATES: Omit<AudioExportFormatOption, 'engine' | 'supportsBitrate'>[] = [
  {
    id: 'webm-opus',
    label: 'WebM (Opus)',
    mimeType: 'audio/webm;codecs=opus',
    extension: '.webm',
    description: 'Browser-native Opus compressed audio in WebM container (real-time encode).',
  },
  {
    id: 'ogg-opus',
    label: 'OGG (Opus)',
    mimeType: 'audio/ogg;codecs=opus',
    extension: '.ogg',
    description: 'Browser-native Opus compressed audio in OGG container (real-time encode).',
  },
  {
    id: 'mp4-aac',
    label: 'M4A / MP4 (AAC)',
    mimeType: 'audio/mp4;codecs=mp4a.40.2',
    extension: '.m4a',
    description: 'Browser-native AAC audio in MP4/M4A container (real-time encode).',
  },
  {
    id: 'webm-generic',
    label: 'WebM Audio',
    mimeType: 'audio/webm',
    extension: '.webm',
    description: 'Browser default WebM audio encoder (real-time encode).',
  },
];

const RECORDER_VIDEO_CANDIDATES: VideoExportFormatOption[] = [
  {
    id: 'webm-vp9',
    label: 'WebM (VP9 + Opus)',
    mimeType: 'video/webm;codecs=vp9,opus',
    extension: '.webm',
    description: 'High-efficiency VP9 video with Opus audio.',
  },
  {
    id: 'webm-vp8',
    label: 'WebM (VP8 + Opus)',
    mimeType: 'video/webm;codecs=vp8,opus',
    extension: '.webm',
    description: 'Widely compatible VP8 video with Opus audio.',
  },
  {
    id: 'mp4-h264',
    label: 'MP4 (H.264 + AAC)',
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    extension: '.mp4',
    description: 'Browser-native H.264 MP4 container when supported.',
  },
  {
    id: 'webm-vp9-video',
    label: 'WebM (VP9)',
    mimeType: 'video/webm;codecs=vp9',
    extension: '.webm',
    description: 'VP9 WebM video.',
  },
  {
    id: 'webm-vp8-video',
    label: 'WebM (VP8)',
    mimeType: 'video/webm;codecs=vp8',
    extension: '.webm',
    description: 'VP8 WebM video.',
  },
  {
    id: 'webm-default',
    label: 'WebM (Browser Default)',
    mimeType: 'video/webm',
    extension: '.webm',
    description: 'Default browser WebM MediaRecorder encoder.',
  },
  {
    id: 'mp4-default',
    label: 'MP4 (Browser Default)',
    mimeType: 'video/mp4',
    extension: '.mp4',
    description: 'Default browser MP4 MediaRecorder encoder.',
  },
];

export function isMediaRecorderTypeSupported(mimeType: string): boolean {
  if (typeof globalThis.MediaRecorder === 'undefined') return false;
  if (typeof globalThis.MediaRecorder.isTypeSupported !== 'function') return false;
  try {
    return globalThis.MediaRecorder.isTypeSupported(mimeType);
  } catch {
    return false;
  }
}

export function getAudioContextConstructor():
  | (new () => AudioContext)
  | undefined {
  const win = globalThis as unknown as {
    AudioContext?: new () => AudioContext;
    webkitAudioContext?: new () => AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext;
}

export function getOfflineAudioContextConstructor():
  | (new (channels: number, length: number, sampleRate: number) => OfflineAudioContext)
  | undefined {
  const win = globalThis as unknown as {
    OfflineAudioContext?: new (
      channels: number,
      length: number,
      sampleRate: number,
    ) => OfflineAudioContext;
    webkitOfflineAudioContext?: new (
      channels: number,
      length: number,
      sampleRate: number,
    ) => OfflineAudioContext;
  };
  return win.OfflineAudioContext ?? win.webkitOfflineAudioContext;
}

export function getSupportedAudioExportFormats(): AudioExportFormatOption[] {
  const formats: AudioExportFormatOption[] = [
    {
      id: 'wav-pcm16',
      label: 'WAV (16-bit PCM — Lossless)',
      mimeType: 'audio/wav',
      extension: '.wav',
      engine: 'wav-pcm',
      bitDepth: 16,
      supportsBitrate: false,
      description: 'Universal uncompressed 16-bit PCM WAV encoded instantaneously offline.',
    },
    {
      id: 'wav-float32',
      label: 'WAV (32-bit Float — Studio)',
      mimeType: 'audio/wav',
      extension: '.wav',
      engine: 'wav-pcm',
      bitDepth: 32,
      supportsBitrate: false,
      description: 'High-dynamic-range 32-bit IEEE float WAV encoded instantaneously offline.',
    },
  ];

  const seenExtensions = new Set<string>();
  for (const candidate of RECORDER_AUDIO_CANDIDATES) {
    if (isMediaRecorderTypeSupported(candidate.mimeType)) {
      // Avoid listing duplicate WebM options if Opus WebM is already supported
      if (candidate.id === 'webm-generic' && seenExtensions.has('.webm')) {
        continue;
      }
      seenExtensions.add(candidate.extension);
      formats.push({
        ...candidate,
        engine: 'media-recorder',
        supportsBitrate: true,
      });
    }
  }

  return formats;
}

export function getSupportedVideoExportFormats(): VideoExportFormatOption[] {
  const supported: VideoExportFormatOption[] = [];
  for (const candidate of RECORDER_VIDEO_CANDIDATES) {
    if (isMediaRecorderTypeSupported(candidate.mimeType)) {
      supported.push(candidate);
    }
  }
  return supported;
}

export function detectMediaCapabilities(): MediaCapabilities {
  const hasAudioContext = Boolean(getAudioContextConstructor());
  const hasOfflineAudioContext = Boolean(getOfflineAudioContextConstructor());
  const hasMediaRecorder = typeof globalThis.MediaRecorder !== 'undefined';

  let hasCanvasCaptureStream = false;
  if (typeof document !== 'undefined') {
    try {
      const testCanvas = document.createElement('canvas');
      hasCanvasCaptureStream = typeof testCanvas.captureStream === 'function';
    } catch {
      hasCanvasCaptureStream = false;
    }
  }

  const win = globalThis as unknown as {
    VideoEncoder?: unknown;
    VideoDecoder?: unknown;
  };
  const hasWebCodecs = Boolean(win.VideoEncoder && win.VideoDecoder);
  const hasWorker = typeof globalThis.Worker !== 'undefined';

  return {
    hasAudioContext,
    hasOfflineAudioContext,
    hasMediaRecorder,
    hasCanvasCaptureStream,
    hasWebCodecs,
    hasWorker,
    audioExportFormats: getSupportedAudioExportFormats(),
    videoExportFormats: getSupportedVideoExportFormats(),
  };
}

export function formatMediaTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const totalTenths = Math.round(seconds * 10);
  const tenths = totalTenths % 10;
  const totalWholeSeconds = Math.floor(totalTenths / 10);
  const secs = totalWholeSeconds % 60;
  const totalMins = Math.floor(totalWholeSeconds / 60);
  const mins = totalMins % 60;
  const hours = Math.floor(totalMins / 60);

  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export interface TrimRangeValidation {
  valid: boolean;
  segmentDuration: number;
  error?: string;
}

export function validateTrimRange(
  startSec: number,
  endSec: number,
  totalDurationSec: number,
  options: { minSegmentSec?: number; maxSegmentSec?: number } = {},
): TrimRangeValidation {
  const minSeg = options.minSegmentSec ?? 0.1;

  if (!Number.isFinite(totalDurationSec) || totalDurationSec <= 0) {
    return { valid: false, segmentDuration: 0, error: 'Media duration could not be determined.' };
  }
  if (!Number.isFinite(startSec) || !Number.isFinite(endSec)) {
    return { valid: false, segmentDuration: 0, error: 'Start and end times must be valid numbers.' };
  }
  if (startSec < 0) {
    return { valid: false, segmentDuration: 0, error: 'Start time cannot be negative.' };
  }
  if (endSec > totalDurationSec + 0.05) {
    return {
      valid: false,
      segmentDuration: 0,
      error: `End time (${endSec.toFixed(2)}s) exceeds media duration (${totalDurationSec.toFixed(2)}s).`,
    };
  }
  const clampedEnd = Math.min(endSec, totalDurationSec);
  const segment = clampedEnd - startSec;
  if (segment <= 0) {
    return {
      valid: false,
      segmentDuration: 0,
      error: 'End time must be strictly greater than start time (zero-length range is invalid).',
    };
  }
  if (segment < minSeg) {
    return {
      valid: false,
      segmentDuration: segment,
      error: `Selected segment (${segment.toFixed(2)}s) must be at least ${minSeg.toFixed(1)}s long.`,
    };
  }
  if (typeof options.maxSegmentSec === 'number' && segment > options.maxSegmentSec + 0.01) {
    return {
      valid: false,
      segmentDuration: segment,
      error: `Selected segment (${segment.toFixed(1)}s) exceeds the ${options.maxSegmentSec}s browser memory safety limit.`,
    };
  }

  return { valid: true, segmentDuration: segment };
}

/** Estimates the raw RGBA memory retained by extracted GIF frames. */
export function estimateGifFrameBufferBytes(width: number, height: number, frameCount: number): number {
  if (![width, height, frameCount].every(Number.isFinite) || width <= 0 || height <= 0 || frameCount <= 0) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.ceil(width) * Math.ceil(height) * 4 * Math.ceil(frameCount);
}

export interface TimestampValidationResult {
  valid: boolean;
  clampedSec: number;
  error?: string;
}

/**
 * Validates a user-provided video timestamp strictly against the video's duration.
 */
export function validateTimestamp(
  timeSec: number,
  durationSec: number,
): TimestampValidationResult {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return { valid: false, clampedSec: 0, error: 'Video duration could not be determined.' };
  }
  if (!Number.isFinite(timeSec)) {
    return { valid: false, clampedSec: 0, error: 'Timestamp must be a valid number in seconds.' };
  }
  if (timeSec < 0) {
    return { valid: false, clampedSec: 0, error: 'Timestamp cannot be negative.' };
  }
  if (timeSec > durationSec + 0.05) {
    return {
      valid: false,
      clampedSec: Math.max(0, durationSec - 0.02),
      error: `Timestamp (${timeSec.toFixed(2)}s) exceeds video duration (${durationSec.toFixed(2)}s).`,
    };
  }
  return {
    valid: true,
    clampedSec: Math.max(0, Math.min(Math.max(0, durationSec - 0.02), timeSec)),
  };
}

export interface IntervalFramePlan {
  valid: boolean;
  timestamps: number[];
  requestedCount: number;
  truncated: boolean;
  error?: string;
}

/**
 * Plans evenly spaced interval timestamps with a hard frame-count safety limit to prevent memory exhaustion.
 */
export function planIntervalFrames(
  durationSec: number,
  intervalSec: number,
  maxFrames: number = MEDIA_LIMITS.MAX_EXTRACTED_FRAMES,
): IntervalFramePlan {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return { valid: false, timestamps: [], requestedCount: 0, truncated: false, error: 'Invalid video duration.' };
  }
  if (!Number.isFinite(intervalSec) || intervalSec < MEDIA_LIMITS.MIN_FRAME_INTERVAL_SECONDS) {
    return {
      valid: false,
      timestamps: [],
      requestedCount: 0,
      truncated: false,
      error: `Interval must be at least ${MEDIA_LIMITS.MIN_FRAME_INTERVAL_SECONDS}s.`,
    };
  }
  const safeCap = Math.max(1, Math.min(MEDIA_LIMITS.MAX_EXTRACTED_FRAMES, Math.floor(maxFrames)));
  const rawTimestamps: number[] = [];
  const endBound = Math.max(0, durationSec - 0.02);

  for (let t = 0; t <= endBound + 0.001; t += intervalSec) {
    rawTimestamps.push(Number(Math.min(endBound, t).toFixed(3)));
    if (rawTimestamps.length > 5000) break;
  }
  if (rawTimestamps.length === 0) {
    rawTimestamps.push(0);
  }

  const truncated = rawTimestamps.length > safeCap;
  return {
    valid: true,
    timestamps: truncated ? rawTimestamps.slice(0, safeCap) : rawTimestamps,
    requestedCount: rawTimestamps.length,
    truncated,
  };
}

/**
 * Detects whether the current browser canvas encoder genuinely supports a target image MIME type (e.g. image/webp).
 */
export function supportsCanvasImageMime(mimeType: 'image/png' | 'image/jpeg' | 'image/webp'): boolean {
  if (mimeType === 'image/png' || mimeType === 'image/jpeg') return true;
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const dataUrl = canvas.toDataURL(mimeType);
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl.startsWith(`data:${mimeType}`);
  } catch {
    return false;
  }
}

export interface VideoContainerInputSupport {
  id: string;
  label: string;
  extension: string;
  probeMime: string;
  level: 'probably' | 'maybe' | 'unsupported';
}

/**
 * Probes which common video containers/codecs the current browser HTMLVideoElement can decode.
 */
export function detectVideoInputSupport(): VideoContainerInputSupport[] {
  const candidates: Array<Omit<VideoContainerInputSupport, 'level'>> = [
    { id: 'mp4-h264', label: 'MP4 (H.264 / AAC)', extension: '.mp4', probeMime: 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"' },
    { id: 'webm-vp9', label: 'WebM (VP9 / Opus)', extension: '.webm', probeMime: 'video/webm; codecs="vp9, opus"' },
    { id: 'webm-vp8', label: 'WebM (VP8 / Vorbis)', extension: '.webm', probeMime: 'video/webm; codecs="vp8, vorbis"' },
    { id: 'mov', label: 'MOV (QuickTime / H.264)', extension: '.mov', probeMime: 'video/quicktime' },
    { id: 'ogv', label: 'OGV (Theora / Vorbis)', extension: '.ogv', probeMime: 'video/ogg; codecs="theora, vorbis"' },
    { id: 'mp4-hevc', label: 'MP4 / MOV (HEVC / H.265)', extension: '.mp4', probeMime: 'video/mp4; codecs="hvc1.1.6.L93.B0"' },
  ];

  if (typeof document === 'undefined') {
    return candidates.map((c) => ({ ...c, level: 'unsupported' }));
  }

  let video: HTMLVideoElement | null = null;
  try {
    video = document.createElement('video');
  } catch {
    return candidates.map((c) => ({ ...c, level: 'unsupported' }));
  }

  return candidates.map((candidate) => {
    let level: 'probably' | 'maybe' | 'unsupported' = 'unsupported';
    try {
      const result = typeof video?.canPlayType === 'function' ? video.canPlayType(candidate.probeMime) : '';
      if (result === 'probably') level = 'probably';
      else if (result === 'maybe') level = 'maybe';
    } catch {
      level = 'unsupported';
    }
    return { ...candidate, level };
  });
}
