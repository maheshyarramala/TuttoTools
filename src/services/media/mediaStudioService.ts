import {
  WorkerTaskRunner,
  type WorkerLike,
} from '../../workers/workerClient';
import type { ProcessingProgress } from '../../types/engine';

export type MediaStudioKind = 'audio' | 'video';

export type MediaStudioOperation =
  | 'convert'
  | 'compress'
  | 'trim'
  | 'split'
  | 'merge'
  | 'mute'
  | 'rotate'
  | 'flip'
  | 'speed'
  | 'extract-audio'
  | 'gif'
  | 'frames'
  | 'thumbnail'
  | 'metadata'
  | 'subtitles'
  | 'volume'
  | 'fade'
  | 'to-wav'
  | 'to-mp3';

export interface MediaStudioOptions {
  outputFormat?: string;
  startSec?: number;
  endSec?: number;
  splitPointSec?: number;
  quality?: 'low' | 'medium' | 'high';
  maxWidth?: number;
  rotation?: 90 | 180 | 270;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  speed?: number;
  volumePercent?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  frameIntervalSec?: number;
  audioBitrate?: number;
  sampleRate?: number;
  numberOfChannels?: number;
}

export interface MediaStudioRequest {
  kind: MediaStudioKind;
  operation: MediaStudioOperation;
  files: File[];
  options: MediaStudioOptions;
}

export interface MediaStudioOutput {
  fileName: string;
  mimeType: string;
  buffer: ArrayBuffer;
}

export interface DeepVideoMetadataReport {
  containerMimeType: string;
  durationSeconds: number;
  trackCount: number;
  video?: {
    codec: string;
    codecParameterString?: string | null;
    width: number;
    height: number;
    frameRate?: number | null;
    bitrateBps?: number | null;
    canDecode: boolean;
  };
  audio?: {
    codec: string;
    codecParameterString?: string | null;
    sampleRate: number;
    numberOfChannels: number;
    bitrateBps?: number | null;
    canDecode: boolean;
  };
  tags: Record<string, string>;
}

export interface MediaStudioResult {
  outputs: MediaStudioOutput[];
  metadata?: Array<{ label: string; value: string }>;
  videoMetadata?: DeepVideoMetadataReport;
  note?: string;
}

export const MEDIA_STUDIO_OPERATIONS: Record<
  MediaStudioKind,
  Array<{ id: MediaStudioOperation; label: string }>
> = {
  audio: [
    { id: 'convert', label: 'Format converter' },
    { id: 'compress', label: 'Audio compressor' },
    { id: 'trim', label: 'Audio trimmer' },
    { id: 'split', label: 'Split audio' },
    { id: 'merge', label: 'Merge audio files' },
    { id: 'volume', label: 'Change volume' },
    { id: 'speed', label: 'Change speed' },
    { id: 'fade', label: 'Fade in / out' },
    { id: 'metadata', label: 'View audio metadata' },
    { id: 'to-wav', label: 'Convert to WAV' },
    { id: 'to-mp3', label: 'Convert WAV to MP3' },
  ],
  video: [
    { id: 'convert', label: 'Video format converter' },
    { id: 'compress', label: 'Video compressor' },
    { id: 'trim', label: 'Video trimmer' },
    { id: 'split', label: 'Split video' },
    { id: 'merge', label: 'Merge video files' },
    { id: 'mute', label: 'Mute video' },
    { id: 'volume', label: 'Adjust video volume' },
    { id: 'rotate', label: 'Rotate video' },
    { id: 'flip', label: 'Flip video' },
    { id: 'speed', label: 'Change video speed' },
    { id: 'extract-audio', label: 'Extract audio' },
    { id: 'gif', label: 'Video to GIF' },
    { id: 'frames', label: 'Extract frames' },
    { id: 'thumbnail', label: 'Create thumbnail' },
    { id: 'subtitles', label: 'Subtitle extraction' },
    { id: 'metadata', label: 'View video metadata' },
  ],
};

const AUDIO_MAX_BYTES = 100 * 1024 * 1024;
const VIDEO_MAX_BYTES = 200 * 1024 * 1024;
const MAX_MERGE_FILES = 5;

export function validateMediaStudioRequest(
  request: Pick<MediaStudioRequest, 'kind' | 'operation' | 'files'>,
): string | null {
  const allowedOperations = MEDIA_STUDIO_OPERATIONS[request.kind].map(({ id }) => id);
  if (!allowedOperations.includes(request.operation)) {
    return 'Choose a supported media operation.';
  }
  if (request.files.length === 0) {
    return 'Select a media file to continue.';
  }

  const isMerge = request.operation === 'merge';
  if (isMerge && request.files.length < 2) {
    return 'Choose at least two files to merge.';
  }
  if (!isMerge && request.files.length !== 1) {
    return 'Choose exactly one file for this operation.';
  }
  if (request.files.length > MAX_MERGE_FILES) {
    return `Choose no more than ${MAX_MERGE_FILES} files at a time.`;
  }

  const maxBytes = request.kind === 'audio' ? AUDIO_MAX_BYTES : VIDEO_MAX_BYTES;
  const tooLarge = request.files.find((file) => file.size === 0 || file.size > maxBytes);
  if (tooLarge) {
    return tooLarge.size === 0
      ? `"${tooLarge.name}" is empty.`
      : `"${tooLarge.name}" exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB browser processing limit.`;
  }
  if (isMerge && request.files.reduce((total, file) => total + file.size, 0) > maxBytes) {
    return `Combined merge input exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB browser processing limit.`;
  }

  return null;
}

export interface MediaStudioCapabilities {
  hasWorker: boolean;
  hasWebCodecsVideo: boolean;
  hasWebCodecsAudio: boolean;
}

export function detectMediaStudioCapabilities(): MediaStudioCapabilities {
  return {
    hasWorker: typeof Worker !== 'undefined',
    hasWebCodecsVideo:
      typeof VideoDecoder !== 'undefined' && typeof VideoEncoder !== 'undefined',
    hasWebCodecsAudio:
      typeof AudioDecoder !== 'undefined' && typeof AudioEncoder !== 'undefined',
  };
}

/**
 * Linearly resamples planar float32 audio frames to adjust playback speed while
 * keeping the original standard sample rate so WebCodecs / MP3 / Opus / AAC
 * encoders never receive unsupported sample rates (e.g. 72000 Hz or 96000 Hz).
 */
export function resamplePlanarFloat32ForSpeed(
  planarInput: Float32Array,
  numberOfChannels: number,
  numberOfFrames: number,
  speed: number,
): { data: Float32Array; numberOfFrames: number } {
  const safeSpeed = Math.min(2, Math.max(0.5, speed));
  if (Math.abs(safeSpeed - 1) < 0.001 || numberOfFrames <= 1) {
    return { data: planarInput, numberOfFrames };
  }

  const outFrames = Math.max(1, Math.round(numberOfFrames / safeSpeed));
  const out = new Float32Array(outFrames * numberOfChannels);

  for (let ch = 0; ch < numberOfChannels; ch += 1) {
    const srcOffset = ch * numberOfFrames;
    const dstOffset = ch * outFrames;
    for (let i = 0; i < outFrames; i += 1) {
      const srcPos = Math.min(numberOfFrames - 1, i * safeSpeed);
      const idx0 = Math.floor(srcPos);
      const idx1 = Math.min(numberOfFrames - 1, idx0 + 1);
      const frac = srcPos - idx0;
      const s0 = planarInput[srcOffset + idx0];
      const s1 = planarInput[srcOffset + idx1];
      out[dstOffset + i] = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
    }
  }

  return { data: out, numberOfFrames: outFrames };
}

export async function runMediaStudioRequest(
  request: MediaStudioRequest,
  options: {
    signal?: AbortSignal;
    onProgress?: (progress: ProcessingProgress) => void;
  } = {},
): Promise<MediaStudioResult> {
  const validationError = validateMediaStudioRequest(request);
  if (validationError) throw new Error(validationError);
  if (typeof Worker === 'undefined') {
    throw new Error('Background media processing is not available in this browser.');
  }

  const runner = new WorkerTaskRunner<MediaStudioRequest, MediaStudioResult>(
    () =>
      new Worker(new URL('../../workers/mediaStudio.worker.ts', import.meta.url), {
        type: 'module',
      }) as WorkerLike,
  );

  try {
    return await runner.run(request, {
      signal: options.signal,
      onProgress: options.onProgress,
      timeoutMs: 12 * 60 * 1000,
    });
  } finally {
    runner.dispose();
  }
}
