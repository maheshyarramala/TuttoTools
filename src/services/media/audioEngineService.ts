import { generateOutputFilename, readFileAsArrayBuffer } from '../fileService';
import {
  getAudioContextConstructor,
  getOfflineAudioContextConstructor,
  isMediaRecorderTypeSupported,
  MEDIA_LIMITS,
  validateTrimRange,
  type AudioExportFormatOption,
} from './codecSupportService';

export interface DecodedAudioData {
  sampleRate: number;
  numberOfChannels: number;
  duration: number;
  length: number;
  channelData: Float32Array[];
}

export interface WavHeaderInfo {
  valid: boolean;
  audioFormat: number; // 1 = PCM, 3 = IEEE Float
  numChannels: number;
  sampleRate: number;
  bitsPerSample: number;
  dataByteLength: number;
  durationSeconds: number;
}

export interface AudioConversionOptions {
  format: AudioExportFormatOption;
  sampleRate: number; // 0 = keep original
  channels: 'original' | 'mono' | 'stereo';
  audioBitsPerSecond?: number;
  gainPercent?: number; // 0..200 (100 = unity)
  fadeInSec?: number;
  fadeOutSec?: number;
  speed?: number; // 0.5..2.0 (1 = normal)
  removeSilence?: {
    enabled: boolean;
    thresholdDb?: number;
    minSilenceSec?: number;
  };
  signal?: AbortSignal;
  onProgress?: (percent: number, message: string) => void;
}

export interface AudioSplitSegment {
  index: number;
  startSec: number;
  endSec: number;
  durationSeconds: number;
  channelData: Float32Array[];
}

export interface AudioSilenceRegion {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface AudioSilenceDetectionResult {
  regions: AudioSilenceRegion[];
  totalSilenceSec: number;
  analyzedDurationSec: number;
}

export interface AudioSilenceRemovalResult {
  channelData: Float32Array[];
  durationSeconds: number;
  removedSilenceSec: number;
  removedRegionCount: number;
}

export interface AudioConversionResult {
  blob: Blob;
  fileName: string;
  mimeType: string;
  durationSeconds: number;
  sampleRate: number;
  numberOfChannels: number;
  sizeBytes: number;
}

export async function decodeAudioFile(file: File): Promise<DecodedAudioData> {
  if (file.size === 0) {
    throw new Error(`"${file.name}" is empty and cannot be decoded.`);
  }
  if (file.size > MEDIA_LIMITS.MAX_AUDIO_FILE_BYTES) {
    throw new Error(
      `"${file.name}" exceeds the 100 MB browser audio processing limit. Select a smaller audio file.`,
    );
  }

  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    throw new Error(
      'Web Audio API (AudioContext) is not supported in this browser. Update your browser to decode audio locally.',
    );
  }

  const buffer = await readFileAsArrayBuffer(file);
  const ctx = new AudioCtx();
  try {
    // Pass a copy because decodeAudioData detaches the input ArrayBuffer
    const decoded = await ctx.decodeAudioData(buffer.slice(0));
    if (!decoded || decoded.length === 0 || decoded.duration <= 0) {
      throw new Error(`Decoded audio for "${file.name}" contains zero samples.`);
    }
    // Check decoded duration before copying channel buffers: compressed files can
    // expand into very large PCM allocations even when the source file is small.
    if (decoded.duration > MEDIA_LIMITS.MAX_AUDIO_WAV_SECONDS) {
      throw new Error(
        `Audio clip duration (${Math.round(decoded.duration / 60)} min) exceeds the 30-minute browser memory safeguard.`,
      );
    }

    const channelData: Float32Array[] = [];
    for (let ch = 0; ch < decoded.numberOfChannels; ch += 1) {
      channelData.push(new Float32Array(decoded.getChannelData(ch)));
    }

    return {
      sampleRate: decoded.sampleRate,
      numberOfChannels: decoded.numberOfChannels,
      duration: decoded.duration,
      length: decoded.length,
      channelData,
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('zero samples') || err.message.includes('30-minute browser memory safeguard'))
    ) {
      throw err;
    }
    throw new Error(
      `Could not decode "${file.name}". Your browser may not support this audio codec, or the file may be corrupted.`,
      { cause: err },
    );
  } finally {
    try {
      await ctx.close();
    } catch {
      // Ignore already-closed AudioContext errors
    }
  }
}

export function computeWaveformPeaks(channelData: Float32Array[], bucketCount = 120): number[] {
  if (channelData.length === 0 || channelData[0].length === 0 || bucketCount <= 0) {
    return [];
  }

  const totalSamples = channelData[0].length;
  const count = Math.min(bucketCount, totalSamples);
  const samplesPerBucket = totalSamples / count;
  const peaks: number[] = new Array(count).fill(0);

  let maxPeak = 0;
  for (let i = 0; i < count; i += 1) {
    const start = Math.floor(i * samplesPerBucket);
    const end = Math.min(totalSamples, Math.max(start + 1, Math.floor((i + 1) * samplesPerBucket)));
    const step = Math.max(1, Math.floor((end - start) / 64));
    let localMax = 0;

    for (let s = start; s < end; s += step) {
      let sumAbs = 0;
      for (let ch = 0; ch < channelData.length; ch += 1) {
        sumAbs += Math.abs(channelData[ch][s] ?? 0);
      }
      const avg = sumAbs / channelData.length;
      if (avg > localMax) localMax = avg;
    }

    peaks[i] = localMax;
    if (localMax > maxPeak) maxPeak = localMax;
  }

  if (maxPeak > 0) {
    for (let i = 0; i < count; i += 1) {
      peaks[i] = Math.min(1, peaks[i] / maxPeak);
    }
  }
  return peaks;
}

export function sliceAudioChannels(
  channelData: Float32Array[],
  sampleRate: number,
  startSec: number,
  endSec: number,
): { channelData: Float32Array[]; durationSeconds: number; length: number } {
  if (channelData.length === 0 || channelData[0].length === 0) {
    throw new Error('Cannot trim empty audio data.');
  }
  const totalSamples = channelData[0].length;
  const totalDuration = totalSamples / sampleRate;
  const validation = validateTrimRange(startSec, endSec, totalDuration, { minSegmentSec: 0.05 });
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Invalid audio trim range.');
  }

  const startSample = Math.max(0, Math.min(totalSamples - 1, Math.floor(startSec * sampleRate)));
  const endSample = Math.max(startSample + 1, Math.min(totalSamples, Math.round(endSec * sampleRate)));

  const sliced = channelData.map((ch) => ch.slice(startSample, endSample));
  const length = sliced[0].length;
  return {
    channelData: sliced,
    durationSeconds: length / sampleRate,
    length,
  };
}

/**
 * Pure PCM gain processor with soft clamp at [-1, 1].
 */
export function applyAudioGain(channelData: Float32Array[], gainPercent: number): Float32Array[] {
  const safePercent = Math.max(0, Math.min(300, Number.isFinite(gainPercent) ? gainPercent : 100));
  if (safePercent === 100) {
    return channelData.map((ch) => new Float32Array(ch));
  }
  const factor = safePercent / 100;
  return channelData.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i += 1) {
      const scaled = ch[i] * factor;
      out[i] = scaled > 1 ? 1 : scaled < -1 ? -1 : scaled;
    }
    return out;
  });
}

/**
 * Pure PCM fade-in and fade-out envelope processor.
 */
export function applyAudioFade(
  channelData: Float32Array[],
  sampleRate: number,
  fadeInSec = 0,
  fadeOutSec = 0,
  curve: 'linear' | 'exponential' = 'linear',
): Float32Array[] {
  if (channelData.length === 0 || channelData[0].length === 0) return [];
  const totalSamples = channelData[0].length;
  const fadeInSamples = Math.min(totalSamples, Math.max(0, Math.round(fadeInSec * sampleRate)));
  const fadeOutSamples = Math.min(totalSamples, Math.max(0, Math.round(fadeOutSec * sampleRate)));

  if (fadeInSamples === 0 && fadeOutSamples === 0) {
    return channelData.map((ch) => new Float32Array(ch));
  }

  return channelData.map((ch) => {
    const out = new Float32Array(ch);
    for (let i = 0; i < fadeInSamples; i += 1) {
      const t = i / Math.max(1, fadeInSamples);
      const gain = curve === 'exponential' ? t * t : t;
      out[i] *= gain;
    }
    for (let i = 0; i < fadeOutSamples; i += 1) {
      const idx = totalSamples - 1 - i;
      if (idx < 0) break;
      const t = i / Math.max(1, fadeOutSamples);
      const gain = curve === 'exponential' ? t * t : t;
      out[idx] *= gain;
    }
    return out;
  });
}

/**
 * Adjusts audio playback speed (0.5x to 2.0x) via linear time-scale resampling.
 * Note: Time-domain resampling shifts pitch proportionally with speed.
 */
export function adjustAudioSpeed(
  channelData: Float32Array[],
  sampleRate: number,
  speed: number,
): { channelData: Float32Array[]; durationSeconds: number } {
  if (channelData.length === 0 || channelData[0].length === 0) {
    return { channelData: [], durationSeconds: 0 };
  }
  const safeSpeed = Math.max(0.5, Math.min(2.0, Number.isFinite(speed) ? speed : 1));
  if (Math.abs(safeSpeed - 1) < 0.001) {
    return {
      channelData: channelData.map((ch) => new Float32Array(ch)),
      durationSeconds: channelData[0].length / sampleRate,
    };
  }

  const srcLen = channelData[0].length;
  const dstLen = Math.max(1, Math.round(srcLen / safeSpeed));
  const scaled = channelData.map((ch) => {
    const out = new Float32Array(dstLen);
    for (let i = 0; i < dstLen; i += 1) {
      const srcIdx = i * safeSpeed;
      const low = Math.floor(srcIdx);
      const high = Math.min(srcLen - 1, low + 1);
      const frac = srcIdx - low;
      out[i] = (ch[low] ?? 0) * (1 - frac) + (ch[high] ?? 0) * frac;
    }
    return out;
  });

  return {
    channelData: scaled,
    durationSeconds: dstLen / sampleRate,
  };
}

/**
 * Splits decoded audio channels cleanly at one or more sorted split timestamps (in seconds).
 */
export function splitAudioAtPoints(
  channelData: Float32Array[],
  sampleRate: number,
  splitPointsSec: number[],
): AudioSplitSegment[] {
  if (channelData.length === 0 || channelData[0].length === 0) {
    throw new Error('Cannot split empty audio data.');
  }
  const totalDuration = channelData[0].length / sampleRate;
  const validPoints = Array.from(
    new Set(
      splitPointsSec
        .filter((pt) => Number.isFinite(pt) && pt > 0.05 && pt < totalDuration - 0.05)
        .map((pt) => Number(pt.toFixed(3))),
    ),
  ).sort((a, b) => a - b);

  if (validPoints.length === 0) {
    throw new Error('Add at least one valid split point strictly inside the audio duration.');
  }

  const boundaries = [0, ...validPoints, totalDuration];
  const segments: AudioSplitSegment[] = [];
  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const startSec = boundaries[i];
    const endSec = boundaries[i + 1];
    const sliced = sliceAudioChannels(channelData, sampleRate, startSec, endSec);
    segments.push({
      index: i + 1,
      startSec,
      endSec,
      durationSeconds: sliced.durationSeconds,
      channelData: sliced.channelData,
    });
  }
  return segments;
}

/**
 * Detects silent regions below a configurable RMS dB threshold lasting at least minSilenceSec.
 */
export function detectAudioSilence(
  channelData: Float32Array[],
  sampleRate: number,
  options: { thresholdDb?: number; minSilenceSec?: number } = {},
): AudioSilenceDetectionResult {
  if (channelData.length === 0 || channelData[0].length === 0 || sampleRate <= 0) {
    return { regions: [], totalSilenceSec: 0, analyzedDurationSec: 0 };
  }

  const thresholdDb = Math.max(-70, Math.min(-10, options.thresholdDb ?? -40));
  const minSilenceSec = Math.max(0.1, Math.min(10, options.minSilenceSec ?? 0.4));
  const thresholdLinear = Math.pow(10, thresholdDb / 20);
  const totalSamples = channelData[0].length;
  const analyzedDurationSec = totalSamples / sampleRate;

  const windowSize = Math.max(64, Math.round(sampleRate * 0.02)); // 20ms analysis window
  const numWindows = Math.ceil(totalSamples / windowSize);
  const regions: AudioSilenceRegion[] = [];

  let silentStartWindow: number | null = null;

  for (let w = 0; w < numWindows; w += 1) {
    const start = w * windowSize;
    const end = Math.min(totalSamples, start + windowSize);
    let sumSq = 0;
    let count = 0;

    for (let s = start; s < end; s += 1) {
      let avg = 0;
      for (let ch = 0; ch < channelData.length; ch += 1) {
        avg += channelData[ch][s] ?? 0;
      }
      avg /= channelData.length;
      sumSq += avg * avg;
      count += 1;
    }

    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    const isSilent = rms < thresholdLinear;

    if (isSilent && silentStartWindow === null) {
      silentStartWindow = w;
    } else if (!isSilent && silentStartWindow !== null) {
      const startSec = (silentStartWindow * windowSize) / sampleRate;
      const endSec = Math.min(analyzedDurationSec, (w * windowSize) / sampleRate);
      const durationSec = endSec - startSec;
      if (durationSec >= minSilenceSec) {
        regions.push({ startSec, endSec, durationSec });
      }
      silentStartWindow = null;
    }
  }

  if (silentStartWindow !== null) {
    const startSec = (silentStartWindow * windowSize) / sampleRate;
    const endSec = analyzedDurationSec;
    const durationSec = endSec - startSec;
    if (durationSec >= minSilenceSec) {
      regions.push({ startSec, endSec, durationSec });
    }
  }

  const totalSilenceSec = regions.reduce((sum, r) => sum + r.durationSec, 0);
  return { regions, totalSilenceSec, analyzedDurationSec };
}

/**
 * Removes detected silent gaps from audio channels while preserving a short padding margin
 * and applying 5ms edge micro-ramps to prevent audible clicks at splice points.
 */
export function removeAudioSilence(
  channelData: Float32Array[],
  sampleRate: number,
  options: { thresholdDb?: number; minSilenceSec?: number; paddingSec?: number } = {},
): AudioSilenceRemovalResult {
  if (channelData.length === 0 || channelData[0].length === 0) {
    throw new Error('Cannot remove silence from empty audio data.');
  }

  const totalSamples = channelData[0].length;
  const totalDuration = totalSamples / sampleRate;
  const detection = detectAudioSilence(channelData, sampleRate, options);
  if (detection.regions.length === 0) {
    return {
      channelData: channelData.map((ch) => new Float32Array(ch)),
      durationSeconds: totalDuration,
      removedSilenceSec: 0,
      removedRegionCount: 0,
    };
  }

  const paddingSec = Math.max(0, Math.min(0.25, options.paddingSec ?? 0.05));
  const keepRanges: Array<[number, number]> = [];
  let cursor = 0;

  for (const region of detection.regions) {
    const cutStart = Math.min(totalDuration, region.startSec + paddingSec);
    const cutEnd = Math.max(cutStart, region.endSec - paddingSec);
    if (cutEnd <= cutStart + 0.02) continue;

    if (cutStart > cursor) {
      keepRanges.push([cursor, cutStart]);
    }
    cursor = cutEnd;
  }
  if (cursor < totalDuration) {
    keepRanges.push([cursor, totalDuration]);
  }

  if (keepRanges.length === 0) {
    throw new Error(
      'The entire clip falls below the silence threshold. Lower the threshold (e.g., -50 dB) to keep audio content.',
    );
  }

  const sampleRanges = keepRanges
    .map(([startS, endS]) => [
      Math.max(0, Math.floor(startS * sampleRate)),
      Math.min(totalSamples, Math.round(endS * sampleRate)),
    ] as [number, number])
    .filter(([s, e]) => e > s);

  const outLength = sampleRanges.reduce((sum, [s, e]) => sum + (e - s), 0);
  if (outLength === 0) {
    throw new Error('No audible samples remained after silence removal.');
  }

  const rampSamples = Math.min(Math.round(sampleRate * 0.005), 240);
  const outChannels = channelData.map((src) => {
    const dst = new Float32Array(outLength);
    let offset = 0;
    for (let r = 0; r < sampleRanges.length; r += 1) {
      const [s, e] = sampleRanges[r];
      const segLen = e - s;
      dst.set(src.subarray(s, e), offset);
      // Apply tiny click-free fade ramps at internal splice joins
      const fadeLen = Math.min(rampSamples, Math.floor(segLen / 4));
      if (r > 0 && fadeLen > 1) {
        for (let i = 0; i < fadeLen; i += 1) {
          dst[offset + i] *= i / fadeLen;
        }
      }
      if (r < sampleRanges.length - 1 && fadeLen > 1) {
        for (let i = 0; i < fadeLen; i += 1) {
          dst[offset + segLen - 1 - i] *= i / fadeLen;
        }
      }
      offset += segLen;
    }
    return dst;
  });

  const newDuration = outLength / sampleRate;
  return {
    channelData: outChannels,
    durationSeconds: newDuration,
    removedSilenceSec: Math.max(0, totalDuration - newDuration),
    removedRegionCount: detection.regions.length,
  };
}

/**
 * Estimates exported audio byte size accurately for WAV PCM (exact) and compressed formats (bitrate-based).
 */
export function estimateAudioOutputBytes(
  durationSeconds: number,
  sampleRate: number,
  numberOfChannels: number,
  format: AudioExportFormatOption,
  audioBitsPerSecond = 128_000,
): number {
  const safeDuration = Math.max(0, Number.isFinite(durationSeconds) ? durationSeconds : 0);
  if (format.engine === 'wav-pcm') {
    const bytesPerSample = (format.bitDepth ?? 16) / 8;
    return 44 + Math.round(safeDuration * sampleRate) * Math.max(1, numberOfChannels) * bytesPerSample;
  }
  const safeBitrate = Math.max(16_000, audioBitsPerSecond);
  return Math.max(2048, Math.round((safeDuration * safeBitrate) / 8) + 4096);
}

/**
 * Sample-accurately concatenates multiple decoded audio clips into a single continuous buffer.
 */
export async function mergeDecodedAudioBuffers(
  clips: DecodedAudioData[],
  targetSampleRate = 44100,
  channelsMode: 'original' | 'mono' | 'stereo' = 'stereo',
): Promise<DecodedAudioData> {
  if (clips.length === 0) {
    throw new Error('Provide at least one decoded audio clip to merge.');
  }
  const normalizedClips: Float32Array[][] = [];
  let totalFrames = 0;
  let effectiveChannels = 1;

  for (const clip of clips) {
    const prepared = await resampleAndMixChannels(
      clip.channelData,
      clip.sampleRate,
      targetSampleRate,
      channelsMode === 'original' ? (clips.some((c) => c.numberOfChannels > 1) ? 'stereo' : 'mono') : channelsMode,
    );
    effectiveChannels = prepared.numberOfChannels;
    normalizedClips.push(prepared.channelData);
    totalFrames += prepared.channelData[0]?.length ?? 0;
  }

  if (totalFrames === 0) {
    throw new Error('Merged audio contains zero samples.');
  }

  const mergedChannels = Array.from({ length: effectiveChannels }, () => new Float32Array(totalFrames));
  let offset = 0;
  for (const clipChannels of normalizedClips) {
    const frames = clipChannels[0]?.length ?? 0;
    for (let ch = 0; ch < effectiveChannels; ch += 1) {
      const src = clipChannels[ch] ?? clipChannels[0];
      mergedChannels[ch].set(src, offset);
    }
    offset += frames;
  }

  return {
    sampleRate: targetSampleRate,
    numberOfChannels: effectiveChannels,
    duration: totalFrames / targetSampleRate,
    length: totalFrames,
    channelData: mergedChannels,
  };
}

function mixChannels(channelData: Float32Array[], targetChannels: 1 | 2): Float32Array[] {
  const length = channelData[0]?.length ?? 0;
  if (length === 0) return [];

  if (targetChannels === 1) {
    if (channelData.length === 1) return [new Float32Array(channelData[0])];
    const mono = new Float32Array(length);
    const inv = 1 / channelData.length;
    for (let i = 0; i < length; i += 1) {
      let sum = 0;
      for (let ch = 0; ch < channelData.length; ch += 1) {
        sum += channelData[ch][i];
      }
      mono[i] = sum * inv;
    }
    return [mono];
  }

  // Stereo target
  if (channelData.length === 1) {
    return [new Float32Array(channelData[0]), new Float32Array(channelData[0])];
  }
  return [new Float32Array(channelData[0]), new Float32Array(channelData[1])];
}

function linearResample(samples: Float32Array, srcRate: number, dstRate: number): Float32Array {
  if (srcRate === dstRate) return new Float32Array(samples);
  const ratio = srcRate / dstRate;
  const outLength = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLength);

  for (let i = 0; i < outLength; i += 1) {
    const srcIdx = i * ratio;
    const low = Math.floor(srcIdx);
    const high = Math.min(samples.length - 1, low + 1);
    const frac = srcIdx - low;
    out[i] = samples[low] * (1 - frac) + samples[high] * frac;
  }
  return out;
}

export async function resampleAndMixChannels(
  channelData: Float32Array[],
  sourceSampleRate: number,
  targetSampleRate: number,
  channelsMode: 'original' | 'mono' | 'stereo',
): Promise<{ channelData: Float32Array[]; sampleRate: number; numberOfChannels: number }> {
  const effectiveRate = targetSampleRate > 0 ? targetSampleRate : sourceSampleRate;
  const targetCh: 1 | 2 =
    channelsMode === 'mono'
      ? 1
      : channelsMode === 'stereo'
        ? 2
        : channelData.length <= 1
          ? 1
          : 2;

  const mixed = mixChannels(channelData, targetCh);
  if (effectiveRate === sourceSampleRate) {
    return {
      channelData: mixed,
      sampleRate: effectiveRate,
      numberOfChannels: mixed.length,
    };
  }

  const OfflineCtx = getOfflineAudioContextConstructor();
  if (OfflineCtx) {
    try {
      const targetLength = Math.max(1, Math.ceil((mixed[0].length / sourceSampleRate) * effectiveRate));
      const offline = new OfflineCtx(targetCh, targetLength, effectiveRate);
      const srcBuf = offline.createBuffer(targetCh, mixed[0].length, sourceSampleRate);
      for (let ch = 0; ch < targetCh; ch += 1) {
        srcBuf.copyToChannel(new Float32Array(mixed[ch]), ch);
      }
      const source = offline.createBufferSource();
      source.buffer = srcBuf;
      source.connect(offline.destination);
      source.start(0);
      const rendered = await offline.startRendering();
      const outChannels: Float32Array[] = [];
      for (let ch = 0; ch < rendered.numberOfChannels; ch += 1) {
        outChannels.push(new Float32Array(rendered.getChannelData(ch)));
      }
      return {
        channelData: outChannels,
        sampleRate: rendered.sampleRate,
        numberOfChannels: rendered.numberOfChannels,
      };
    } catch {
      // Fall back cleanly to deterministic linear resampling below
    }
  }

  const resampled = mixed.map((ch) => linearResample(ch, sourceSampleRate, effectiveRate));
  return {
    channelData: resampled,
    sampleRate: effectiveRate,
    numberOfChannels: resampled.length,
  };
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Genuine RFC/RIFF PCM (16-bit int) or IEEE Float (32-bit) WAVE encoder.
 */
export function encodeWavFromChannels(
  channelData: Float32Array[],
  sampleRate: number,
  bitDepth: 16 | 32 = 16,
): ArrayBuffer {
  if (channelData.length === 0 || channelData[0].length === 0) {
    throw new Error('Cannot encode empty audio buffer to WAV.');
  }
  if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 192000) {
    throw new Error(`Unsupported WAV sample rate: ${sampleRate} Hz.`);
  }

  const numChannels = channelData.length;
  const numFrames = channelData[0].length;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const headerSize = 44;

  const buffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buffer);

  // RIFF chunk descriptor
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, 'WAVE');

  // fmt sub-chunk
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, bitDepth === 32 ? 3 : 1, true); // 1 = PCM, 3 = IEEE float
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);

  // data sub-chunk
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  if (bitDepth === 16) {
    for (let i = 0; i < numFrames; i += 1) {
      for (let ch = 0; ch < numChannels; ch += 1) {
        const sample = Math.max(-1, Math.min(1, channelData[ch][i] ?? 0));
        const int16 = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
        view.setInt16(offset, int16, true);
        offset += 2;
      }
    }
  } else {
    for (let i = 0; i < numFrames; i += 1) {
      for (let ch = 0; ch < numChannels; ch += 1) {
        const sample = Math.max(-1, Math.min(1, channelData[ch][i] ?? 0));
        view.setFloat32(offset, sample, true);
        offset += 4;
      }
    }
  }

  return buffer;
}

export function inspectWavHeader(buffer: ArrayBuffer): WavHeaderInfo {
  if (buffer.byteLength < 44) {
    return {
      valid: false,
      audioFormat: 0,
      numChannels: 0,
      sampleRate: 0,
      bitsPerSample: 0,
      dataByteLength: 0,
      durationSeconds: 0,
    };
  }
  const view = new DataView(buffer);
  const riff = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  const wave = String.fromCharCode(
    view.getUint8(8),
    view.getUint8(9),
    view.getUint8(10),
    view.getUint8(11),
  );
  const audioFormat = view.getUint16(20, true);
  const numChannels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bitsPerSample = view.getUint16(34, true);
  const dataByteLength = view.getUint32(40, true);
  const bytesPerSecond = sampleRate * numChannels * (bitsPerSample / 8);
  const durationSeconds = bytesPerSecond > 0 ? dataByteLength / bytesPerSecond : 0;

  return {
    valid: riff === 'RIFF' && wave === 'WAVE' && numChannels > 0 && sampleRate > 0 && dataByteLength > 0,
    audioFormat,
    numChannels,
    sampleRate,
    bitsPerSample,
    dataByteLength,
    durationSeconds,
  };
}

/**
 * Genuine browser-native MediaRecorder audio encoding via Web Audio MediaStreamDestination.
 * Runs in real time (duration of clip) and cleans up AudioContext & MediaStream tracks cleanly.
 */
async function encodeAudioWithMediaRecorder(
  channelData: Float32Array[],
  sampleRate: number,
  mimeType: string,
  audioBitsPerSecond: number,
  options: {
    signal?: AbortSignal;
    onProgress?: (percent: number, message: string) => void;
  } = {},
): Promise<Blob> {
  if (!isMediaRecorderTypeSupported(mimeType)) {
    throw new Error(`This browser does not support MediaRecorder encoding for ${mimeType}.`);
  }
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    throw new Error('Web Audio API is unavailable for audio encoding.');
  }

  const durationSec = channelData[0].length / sampleRate;
  if (durationSec > MEDIA_LIMITS.MAX_AUDIO_RECORDER_SECONDS) {
    throw new Error(
      `Clip is ${Math.round(durationSec)}s long. Browser real-time MediaRecorder encoding is limited to ${MEDIA_LIMITS.MAX_AUDIO_RECORDER_SECONDS / 60} minutes; choose WAV (PCM) for instant offline export of longer audio.`,
    );
  }

  const ctx = new AudioCtx();
  if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
    try {
      await ctx.resume();
    } catch {
      // Continue if browser manages state transition automatically
    }
  }
  const dest = ctx.createMediaStreamDestination();
  const audioBuffer = ctx.createBuffer(channelData.length, channelData[0].length, sampleRate);
  for (let ch = 0; ch < channelData.length; ch += 1) {
    audioBuffer.copyToChannel(new Float32Array(channelData[ch]), ch);
  }

  const source = ctx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(dest);

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(dest.stream, {
    mimeType,
    audioBitsPerSecond,
  });

  let progressTimer: number | null = null;
  const startedAt = performance.now();

  const cleanup = () => {
    if (progressTimer !== null) {
      window.clearInterval(progressTimer);
      progressTimer = null;
    }
    try {
      source.stop();
    } catch {
      // Ignore if already stopped
    }
    try {
      source.disconnect();
    } catch {
      // Ignore
    }
    dest.stream.getTracks().forEach((track) => track.stop());
    void ctx.close().catch(() => {});
  };

  return new Promise<Blob>((resolve, reject) => {
    let settled = false;

    const handleAbort = () => {
      if (settled) return;
      settled = true;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        // Ignore
      }
      cleanup();
      reject(new Error('Audio encoding was cancelled.'));
    };

    if (options.signal?.aborted) {
      handleAbort();
      return;
    }
    options.signal?.addEventListener('abort', handleAbort, { once: true });

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunks.push(event.data);
      }
    };

    recorder.onerror = () => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener('abort', handleAbort);
      cleanup();
      reject(new Error(`Browser MediaRecorder failed while encoding ${mimeType}.`));
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener('abort', handleAbort);
      cleanup();
      const blob = new Blob(chunks, { type: mimeType });
      if (blob.size === 0) {
        reject(new Error('Encoded audio output was empty (0 bytes). Try WAV format instead.'));
        return;
      }
      options.onProgress?.(100, 'Encoding complete.');
      resolve(blob);
    };

    source.onended = () => {
      if (!settled && recorder.state !== 'inactive') {
        recorder.stop();
      }
    };

    progressTimer = window.setInterval(() => {
      if (settled) return;
      const elapsedSec = (performance.now() - startedAt) / 1000;
      const pct = Math.min(95, Math.round(15 + (elapsedSec / Math.max(0.1, durationSec)) * 80));
      options.onProgress?.(
        pct,
        `Encoding ${mimeType} in real time (${elapsedSec.toFixed(1)}s / ${durationSec.toFixed(1)}s)...`,
      );
    }, 200);

    recorder.start(250);
    source.start(0);
  });
}

export async function convertAudioFile(
  file: File,
  options: AudioConversionOptions,
): Promise<AudioConversionResult> {
  if (options.signal?.aborted) {
    throw new Error('Audio conversion was cancelled.');
  }

  options.onProgress?.(10, `Decoding "${file.name}" via Web Audio API...`);
  const decoded = await decodeAudioFile(file);

  if (options.signal?.aborted) {
    throw new Error('Audio conversion was cancelled.');
  }

  if (decoded.duration > MEDIA_LIMITS.MAX_AUDIO_WAV_SECONDS) {
    throw new Error(
      `Audio clip duration (${Math.round(decoded.duration / 60)} min) exceeds the 30-minute browser memory safeguard.`,
    );
  }

  options.onProgress?.(35, 'Processing sample rate, channels, and DSP...');
  const processed = await resampleAndMixChannels(
    decoded.channelData,
    decoded.sampleRate,
    options.sampleRate,
    options.channels,
  );
  let dspChannels = processed.channelData;
  if (options.removeSilence?.enabled) {
    const trimmedSilence = removeAudioSilence(dspChannels, processed.sampleRate, {
      thresholdDb: options.removeSilence.thresholdDb,
      minSilenceSec: options.removeSilence.minSilenceSec,
    });
    dspChannels = trimmedSilence.channelData;
  }
  if (options.speed !== undefined && Math.abs(options.speed - 1) >= 0.001) {
    dspChannels = adjustAudioSpeed(dspChannels, processed.sampleRate, options.speed).channelData;
  }
  if (options.gainPercent !== undefined && options.gainPercent !== 100) {
    dspChannels = applyAudioGain(dspChannels, options.gainPercent);
  }
  if ((options.fadeInSec ?? 0) > 0 || (options.fadeOutSec ?? 0) > 0) {
    dspChannels = applyAudioFade(
      dspChannels,
      processed.sampleRate,
      options.fadeInSec ?? 0,
      options.fadeOutSec ?? 0,
    );
  }

  if (options.signal?.aborted) {
    throw new Error('Audio conversion was cancelled.');
  }

  let blob: Blob;
  if (options.format.engine === 'wav-pcm') {
    options.onProgress?.(70, `Encoding ${options.format.bitDepth ?? 16}-bit WAV PCM...`);
    const wavBuffer = encodeWavFromChannels(
      dspChannels,
      processed.sampleRate,
      options.format.bitDepth ?? 16,
    );
    blob = new Blob([wavBuffer], { type: 'audio/wav' });
    if (blob.size <= 44) {
      throw new Error('Encoded WAV file was empty or invalid.');
    }
    options.onProgress?.(100, 'WAV conversion complete.');
  } else {
    blob = await encodeAudioWithMediaRecorder(
      dspChannels,
      processed.sampleRate,
      options.format.mimeType,
      options.audioBitsPerSecond ?? 128_000,
      { signal: options.signal, onProgress: options.onProgress },
    );
  }

  const outFileName = generateOutputFilename(file.name, 'converted', options.format.extension);
  return {
    blob,
    fileName: outFileName,
    mimeType: options.format.mimeType,
    durationSeconds: dspChannels[0].length / processed.sampleRate,
    sampleRate: processed.sampleRate,
    numberOfChannels: processed.numberOfChannels,
    sizeBytes: blob.size,
  };
}

export async function trimDecodedAudio(
  decoded: DecodedAudioData,
  sourceFileName: string,
  options: {
    startSec: number;
    endSec: number;
    format: AudioExportFormatOption;
    audioBitsPerSecond?: number;
    gainPercent?: number;
    fadeInSec?: number;
    fadeOutSec?: number;
    speed?: number;
    removeSilence?: {
      enabled: boolean;
      thresholdDb?: number;
      minSilenceSec?: number;
    };
    suffix?: string;
    signal?: AbortSignal;
    onProgress?: (percent: number, message: string) => void;
  },
): Promise<AudioConversionResult> {
  if (options.signal?.aborted) {
    throw new Error('Audio trim was cancelled.');
  }

  options.onProgress?.(20, 'Slicing selected audio range...');
  const sliced = sliceAudioChannels(
    decoded.channelData,
    decoded.sampleRate,
    options.startSec,
    options.endSec,
  );
  let dspChannels = sliced.channelData;
  if (options.removeSilence?.enabled) {
    options.onProgress?.(35, 'Removing silent sections...');
    dspChannels = removeAudioSilence(dspChannels, decoded.sampleRate, {
      thresholdDb: options.removeSilence.thresholdDb,
      minSilenceSec: options.removeSilence.minSilenceSec,
    }).channelData;
  }
  if (options.speed !== undefined && Math.abs(options.speed - 1) >= 0.001) {
    options.onProgress?.(45, `Adjusting playback speed (${options.speed}×)...`);
    dspChannels = adjustAudioSpeed(dspChannels, decoded.sampleRate, options.speed).channelData;
  }
  if (options.gainPercent !== undefined && options.gainPercent !== 100) {
    dspChannels = applyAudioGain(dspChannels, options.gainPercent);
  }
  if ((options.fadeInSec ?? 0) > 0 || (options.fadeOutSec ?? 0) > 0) {
    dspChannels = applyAudioFade(
      dspChannels,
      decoded.sampleRate,
      options.fadeInSec ?? 0,
      options.fadeOutSec ?? 0,
    );
  }

  const finalDuration = dspChannels[0].length / decoded.sampleRate;

  let blob: Blob;
  if (options.format.engine === 'wav-pcm') {
    options.onProgress?.(70, 'Encoding trimmed WAV output...');
    const wavBuffer = encodeWavFromChannels(
      dspChannels,
      decoded.sampleRate,
      options.format.bitDepth ?? 16,
    );
    blob = new Blob([wavBuffer], { type: 'audio/wav' });
    if (blob.size <= 44) {
      throw new Error('Trimmed WAV output was empty.');
    }
    options.onProgress?.(100, 'Trimmed audio ready.');
  } else {
    blob = await encodeAudioWithMediaRecorder(
      dspChannels,
      decoded.sampleRate,
      options.format.mimeType,
      options.audioBitsPerSecond ?? 128_000,
      { signal: options.signal, onProgress: options.onProgress },
    );
  }

  const fileName = generateOutputFilename(
    sourceFileName,
    options.suffix ?? 'trimmed',
    options.format.extension,
  );
  return {
    blob,
    fileName,
    mimeType: options.format.mimeType,
    durationSeconds: finalDuration,
    sampleRate: decoded.sampleRate,
    numberOfChannels: dspChannels.length,
    sizeBytes: blob.size,
  };
}
