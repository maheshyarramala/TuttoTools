import {
  ALL_FORMATS,
  AudioSample,
  AudioSampleSink,
  AudioSampleSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  Input,
  Mp3OutputFormat,
  Mp4OutputFormat,
  MkvOutputFormat,
  MovOutputFormat,
  OggOutputFormat,
  Output,
  Quality,
  VideoSampleSink,
  VideoSampleSource,
  WavOutputFormat,
  WebMOutputFormat,
  FlacOutputFormat,
  AdtsOutputFormat,
  canEncodeAudio,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  type AudioCodec,
  type ConversionAudioOptions,
  type ConversionVideoOptions,
  type InputAudioTrack,
  type InputVideoTrack,
  type OutputFormat,
  type VideoCodec,
} from 'mediabunny';
import { encodeFramesToGifDirect } from '../services/media/gifEncoderService';
import {
  resamplePlanarFloat32ForSpeed,
  type DeepVideoMetadataReport,
  type MediaStudioOperation,
  type MediaStudioOptions,
  type MediaStudioRequest,
  type MediaStudioResult,
} from '../services/media/mediaStudioService';
import { generateOutputFilename } from '../services/fileService';
import type { ProcessingProgress } from '../types/engine';
import type { WorkerHandlerContext, WorkerScopeLike } from './workerProtocol';

interface TransferableWorkerScope extends WorkerScopeLike {
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
}

interface MediaFormat {
  id: string;
  extension: string;
  mimeType: string;
  output: OutputFormat;
}

const MAX_DURATION_SECONDS = 5 * 60;
const MAX_MERGED_DURATION_SECONDS = 5 * 60;
const MAX_VIDEO_DIMENSION = 1280;
const MAX_FRAME_OUTPUTS = 30;
const MAX_FRAME_WIDTH = 640;
const MAX_GIF_WIDTH = 480;

let mp3EncoderRegistered = false;

function assertNotCancelled(context: WorkerHandlerContext): void {
  if (context.isCancelled()) throw new Error('Media processing was cancelled.');
}

function report(
  context: WorkerHandlerContext,
  percent: number,
  message: string,
): void {
  context.reportProgress({ percent: Math.max(0, Math.min(100, percent)), message });
}

function getMediaFormat(id: string): MediaFormat {
  switch (id) {
    case 'mp4':
      return { id, extension: '.mp4', mimeType: 'video/mp4', output: new Mp4OutputFormat({ fastStart: false }) };
    case 'mov':
      return { id, extension: '.mov', mimeType: 'video/quicktime', output: new MovOutputFormat({ fastStart: false }) };
    case 'mkv':
      return { id, extension: '.mkv', mimeType: 'video/x-matroska', output: new MkvOutputFormat() };
    case 'webm':
      return { id, extension: '.webm', mimeType: 'video/webm', output: new WebMOutputFormat() };
    case 'mp3':
      return { id, extension: '.mp3', mimeType: 'audio/mpeg', output: new Mp3OutputFormat() };
    case 'wav':
      return { id, extension: '.wav', mimeType: 'audio/wav', output: new WavOutputFormat() };
    case 'flac':
      return { id, extension: '.flac', mimeType: 'audio/flac', output: new FlacOutputFormat() };
    case 'ogg':
      return { id, extension: '.ogg', mimeType: 'audio/ogg', output: new OggOutputFormat() };
    case 'aac':
      return { id, extension: '.aac', mimeType: 'audio/aac', output: new AdtsOutputFormat() };
    default:
      throw new Error('Choose a supported output format.');
  }
}

function qualityFor(options: MediaStudioOptions): Quality {
  return new Quality(options.quality ?? 'medium');
}

async function ensureMp3Encoder(): Promise<void> {
  if (mp3EncoderRegistered || (await canEncodeAudio('mp3'))) return;
  const { registerMp3Encoder } = await import('@mediabunny/mp3-encoder');
  registerMp3Encoder();
  mp3EncoderRegistered = true;
}

async function getAudioCodec(
  format: MediaFormat,
  quality: Quality,
): Promise<AudioCodec> {
  if (format.id === 'mp3') {
    await ensureMp3Encoder();
    return 'mp3';
  }
  const candidates: AudioCodec[] =
    format.id === 'wav'
      ? ['pcm-s16']
      : format.id === 'flac'
        ? ['flac']
        : format.id === 'aac'
          ? ['aac']
          : format.id === 'ogg'
            ? ['opus', 'vorbis']
            : format.id === 'webm'
              ? ['opus']
              : ['aac', 'opus', 'mp3'];
  const supportedCodecs = new Set(format.output.getSupportedAudioCodecs());
  const codec = await getFirstEncodableAudioCodec(
    candidates.filter((candidate) => supportedCodecs.has(candidate)),
    {
    numberOfChannels: 2,
    sampleRate: 48000,
    quality,
    },
  );
  if (!codec) {
    throw new Error(
      `This browser cannot encode audio for ${format.id.toUpperCase()}. Try WAV or another supported output format.`,
    );
  }
  return codec;
}

async function getVideoCodec(
  format: MediaFormat,
  quality: Quality,
  width: number,
  height: number,
): Promise<VideoCodec> {
  if (typeof VideoEncoder === 'undefined') {
    throw new Error(
      'This browser does not support WebCodecs VideoEncoder in Web Workers. Try Chrome, Edge, or Safari 16.4+, or use the dedicated Video Trimmer / Converter tool.',
    );
  }
  const candidates: VideoCodec[] =
    format.id === 'webm' ? ['vp9', 'vp8'] : ['avc', 'vp9', 'vp8', 'av1'];
  const supportedCodecs = new Set(format.output.getSupportedVideoCodecs());
  const codec = await getFirstEncodableVideoCodec(
    candidates.filter((candidate) => supportedCodecs.has(candidate)),
    {
      width,
      height,
      frameRate: 30,
      quality,
    },
  );
  if (!codec) {
    throw new Error(
      `This browser cannot encode video for ${format.id.toUpperCase()}. Check browser codec support or try WebM.`,
    );
  }
  return codec;
}

function makeInput(file: File): Input {
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
}

function getOutputName(file: File, operation: string, format: MediaFormat): string {
  return generateOutputFilename(file.name, operation, format.extension);
}

async function getMetadata(
  file: File,
  context: WorkerHandlerContext,
): Promise<MediaStudioResult> {
  const input = makeInput(file);
  try {
    report(context, 15, 'Reading local media metadata...');
    const [duration, tracks, tags, containerMimeType, primaryVideo, primaryAudio] = await Promise.all([
      input.computeDuration(),
      input.getTracks(),
      input.getMetadataTags(),
      input.getMimeType(),
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ]);
    assertNotCancelled(context);

    const parsedTags: Record<string, string> = {};
    for (const [label, value] of [
      ['Title', tags.title],
      ['Artist', tags.artist],
      ['Album', tags.album],
      ['Date', tags.date],
      ['Comment', tags.comment],
    ] as const) {
      if (typeof value === 'string' && value.trim()) {
        parsedTags[label] = value.trim();
      }
    }

    let videoInfo: DeepVideoMetadataReport['video'];
    if (primaryVideo) {
      const [codec, codecParam, width, height, canDecode] = await Promise.all([
        primaryVideo.getCodec(),
        primaryVideo.getCodecParameterString().catch(() => null),
        primaryVideo.getDisplayWidth(),
        primaryVideo.getDisplayHeight(),
        primaryVideo.canDecode().catch(() => false),
      ]);
      let frameRate: number | null = null;
      let bitrateBps: number | null = null;
      try {
        const stats = await primaryVideo.computePacketStats(256);
        if (Number.isFinite(stats.averagePacketRate) && stats.averagePacketRate > 0) {
          frameRate = Number(stats.averagePacketRate.toFixed(2));
        }
        if (Number.isFinite(stats.averageBitrate) && stats.averageBitrate > 0) {
          bitrateBps = Math.round(stats.averageBitrate);
        }
      } catch {
        // Packet stats optional for containers without packet timing
      }
      videoInfo = {
        codec: codec ?? 'Unknown',
        codecParameterString: codecParam,
        width,
        height,
        frameRate,
        bitrateBps,
        canDecode,
      };
    }

    let audioInfo: DeepVideoMetadataReport['audio'];
    if (primaryAudio) {
      const [codec, codecParam, sampleRate, numberOfChannels, canDecode] = await Promise.all([
        primaryAudio.getCodec(),
        primaryAudio.getCodecParameterString().catch(() => null),
        primaryAudio.getSampleRate(),
        primaryAudio.getNumberOfChannels(),
        primaryAudio.canDecode().catch(() => false),
      ]);
      let bitrateBps: number | null = null;
      try {
        const stats = await primaryAudio.computePacketStats(256);
        if (Number.isFinite(stats.averageBitrate) && stats.averageBitrate > 0) {
          bitrateBps = Math.round(stats.averageBitrate);
        }
      } catch {
        // Packet stats optional
      }
      audioInfo = {
        codec: codec ?? 'Unknown',
        codecParameterString: codecParam,
        sampleRate,
        numberOfChannels,
        bitrateBps,
        canDecode,
      };
    }

    const items: Array<{ label: string; value: string }> = [
      { label: 'File name', value: file.name },
      { label: 'Container / type', value: containerMimeType },
      { label: 'File size', value: `${file.size} bytes` },
      { label: 'Duration', value: `${duration.toFixed(2)} seconds` },
      { label: 'Tracks', value: `${tracks.length}` },
      {
        label: 'Video',
        value: videoInfo
          ? `${videoInfo.codec}${videoInfo.frameRate ? ` · ${videoInfo.frameRate} fps` : ''}`
          : 'Not detected',
      },
      {
        label: 'Audio',
        value: audioInfo
          ? `${audioInfo.codec} · ${audioInfo.sampleRate} Hz · ${audioInfo.numberOfChannels} ch`
          : 'Not detected',
      },
    ];
    for (const [label, value] of Object.entries(parsedTags)) {
      items.push({ label, value });
    }

    for (const track of tracks) {
      if (track.isVideoTrack()) {
        items.push({
          label: `Video track ${track.number}`,
          value: `${await track.getCodec() ?? 'Unknown codec'} · ${await track.getDisplayWidth()} × ${await track.getDisplayHeight()}`,
        });
      } else if (track.isAudioTrack()) {
        items.push({
          label: `Audio track ${track.number}`,
          value: `${await track.getCodec() ?? 'Unknown codec'} · ${await track.getSampleRate()} Hz · ${await track.getNumberOfChannels()} channels`,
        });
      } else {
        items.push({ label: `Track ${track.number}`, value: track.type });
      }
    }
    report(context, 100, 'Metadata ready.');
    return {
      outputs: [],
      metadata: items,
      videoMetadata: {
        containerMimeType,
        durationSeconds: duration,
        trackCount: tracks.length,
        video: videoInfo,
        audio: audioInfo,
        tags: parsedTags,
      },
    };
  } finally {
    input.dispose();
  }
}

function copyAndTransformAudioSample(
  sample: AudioSample,
  options: {
    gain: number;
    speed: number;
    fadeInSec: number;
    fadeOutSec: number;
    duration: number;
    trimStart: number;
  },
): AudioSample {
  const { numberOfChannels, numberOfFrames } = sample;
  const samples = new Float32Array(numberOfFrames * numberOfChannels);
  const plane = new Float32Array(numberOfFrames);

  for (let channel = 0; channel < numberOfChannels; channel += 1) {
    sample.copyTo(plane, { planeIndex: channel, format: 'f32-planar' });
    samples.set(plane, channel * numberOfFrames);
  }

  const sampleStart = Math.max(0, sample.timestamp - options.trimStart);
  for (let frame = 0; frame < numberOfFrames; frame += 1) {
    const timestamp = sampleStart + frame / sample.sampleRate;
    let envelope = options.gain;
    if (options.fadeInSec > 0) {
      envelope *= Math.min(1, Math.max(0, timestamp / options.fadeInSec));
    }
    if (options.fadeOutSec > 0) {
      const timeToEnd = options.duration - timestamp;
      envelope *= Math.min(1, Math.max(0, timeToEnd / options.fadeOutSec));
    }
    for (let channel = 0; channel < numberOfChannels; channel += 1) {
      const index = channel * numberOfFrames + frame;
      samples[index] = Math.max(-1, Math.min(1, samples[index] * envelope));
    }
  }

  const speed = options.speed;
  const resampled = resamplePlanarFloat32ForSpeed(
    samples,
    numberOfChannels,
    numberOfFrames,
    speed,
  );
  return new AudioSample({
    data: resampled.data,
    format: 'f32-planar',
    numberOfChannels,
    sampleRate: sample.sampleRate,
    timestamp: sampleStart / speed,
  });
}

function buildAudioOptions(
  operation: MediaStudioOperation,
  format: MediaFormat,
  codec: AudioCodec | undefined,
  options: MediaStudioOptions,
  duration: number,
  trimStart: number,
): ConversionAudioOptions {
  if (operation === 'mute') return { discard: true };

  const isUncompressed = format.id === 'wav' || format.id === 'flac';
  const explicitBitrate =
    !isUncompressed &&
    typeof options.audioBitrate === 'number' &&
    Number.isFinite(options.audioBitrate) &&
    options.audioBitrate >= 32_000
      ? Math.round(options.audioBitrate)
      : undefined;

  const audioOptions: ConversionAudioOptions = {
    codec,
    ...(isUncompressed
      ? {}
      : explicitBitrate
        ? { bitrate: explicitBitrate }
        : { quality: qualityFor(options) }),
    ...(options.sampleRate && options.sampleRate > 0 ? { sampleRate: options.sampleRate } : {}),
    ...(options.numberOfChannels && options.numberOfChannels > 0
      ? { numberOfChannels: options.numberOfChannels }
      : {}),
    forceTranscode: true,
  };

  if (operation === 'volume' || operation === 'fade' || operation === 'speed') {
    const speed = operation === 'speed' ? Math.min(2, Math.max(0.5, options.speed ?? 1)) : 1;
    const gain = operation === 'volume'
      ? Math.min(2, Math.max(0, (options.volumePercent ?? 100) / 100))
      : 1;
    audioOptions.process = (sample) =>
      copyAndTransformAudioSample(sample, {
        gain,
        speed,
        fadeInSec: operation === 'fade' ? Math.max(0, options.fadeInSec ?? 0) : 0,
        fadeOutSec: operation === 'fade' ? Math.max(0, options.fadeOutSec ?? 0) : 0,
        duration,
        trimStart,
      });
  }
  return audioOptions;
}

function buildVideoOptions(
  operation: MediaStudioOperation,
  codec: VideoCodec | undefined,
  options: MediaStudioOptions,
  width: number,
  height: number,
): ConversionVideoOptions {
  if (operation === 'extract-audio') return { discard: true };
  const videoOptions: ConversionVideoOptions = {
    codec,
    quality: qualityFor(options),
    width,
    height,
    fit: 'contain',
    frameRate: 30,
    forceTranscode: true,
  };
  if (operation === 'rotate') videoOptions.rotate = options.rotation ?? 90;
  if (operation === 'flip') {
    const flipH = Boolean(options.flipHorizontal ?? true);
    const flipV = Boolean(options.flipVertical);
    const flipCanvas = new OffscreenCanvas(width, height);
    const flipCtx = flipCanvas.getContext('2d');
    if (flipCtx) {
      videoOptions.process = (sample) => {
        flipCtx.save();
        flipCtx.clearRect(0, 0, width, height);
        flipCtx.translate(flipH ? width : 0, flipV ? height : 0);
        flipCtx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
        sample.draw(flipCtx, 0, 0, width, height);
        flipCtx.restore();
        return flipCanvas;
      };
    }
  }
  if (operation === 'speed') {
    const speed = Math.min(2, Math.max(0.5, options.speed ?? 1));
    videoOptions.process = (sample) => {
      sample.setTimestamp(sample.timestamp / speed);
      sample.setDuration(sample.duration / speed);
      return sample;
    };
  }
  return videoOptions;
}

async function runConversion(
  request: MediaStudioRequest,
  context: WorkerHandlerContext,
  setCancel: (cancel: (() => void) | null) => void,
): Promise<MediaStudioResult> {
  const file = request.files[0];
  if (request.operation === 'to-mp3' && !file.name.toLowerCase().endsWith('.wav')) {
    throw new Error('WAV to MP3 accepts a WAV source file only.');
  }

  const formatId =
    request.operation === 'to-wav'
      ? 'wav'
      : request.operation === 'to-mp3'
        ? 'mp3'
        : request.options.outputFormat ?? (request.kind === 'video' ? 'mp4' : 'mp3');
  const format = getMediaFormat(formatId);
  const input = makeInput(file);
  let output: Output | null = null;
  try {
    const isAudioOutput = ['mp3', 'wav', 'flac', 'ogg', 'aac'].includes(format.id);
    if (request.kind === 'audio' && !isAudioOutput) {
      throw new Error('Choose an audio output format for audio processing.');
    }
    if (
      request.kind === 'video' &&
      ((request.operation !== 'extract-audio' && isAudioOutput) ||
        (request.operation === 'extract-audio' && !isAudioOutput))
    ) {
      throw new Error(
        request.operation === 'extract-audio'
          ? 'Choose an audio output format for audio extraction.'
          : 'Choose a video container for video conversion, or use Extract audio.',
      );
    }
    const duration = await input.computeDuration();
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('Could not determine media duration or decode the selected file.');
    }
    if (duration > MAX_DURATION_SECONDS) {
      throw new Error('Media exceeds the 5-minute browser processing limit. Trim it first.');
    }
    const [videoTrack, audioTrack] = await Promise.all([
      input.getPrimaryVideoTrack(),
      input.getPrimaryAudioTrack(),
    ]);
    if (request.kind === 'video' && !videoTrack) {
      throw new Error('No decodable video track was found in this file.');
    }
    if (request.kind === 'audio' && !audioTrack) {
      throw new Error('No decodable audio track was found in this file.');
    }
    if (request.operation === 'extract-audio' && !audioTrack) {
      throw new Error('This video does not contain a decodable audio track.');
    }
    const startSec = request.operation === 'trim'
      ? Math.max(0, request.options.startSec ?? 0)
      : 0;
    const endSec = request.operation === 'trim'
      ? Math.min(duration, request.options.endSec ?? duration)
      : duration;
    if (endSec <= startSec || endSec - startSec < 0.1) {
      throw new Error('Choose a valid trim range of at least 0.1 seconds.');
    }

    const quality = qualityFor(request.options);
    const videoWidth = videoTrack ? await videoTrack.getDisplayWidth() : 640;
    const videoHeight = videoTrack ? await videoTrack.getDisplayHeight() : 360;
    const widthCap =
      request.options.maxWidth && request.options.maxWidth > 0
        ? Math.min(MAX_VIDEO_DIMENSION, request.options.maxWidth)
        : MAX_VIDEO_DIMENSION;
    const scale = videoWidth > widthCap ? widthCap / videoWidth : 1;
    const outputWidth = Math.min(widthCap, Math.max(2, Math.floor((videoWidth * scale) / 2) * 2));
    const outputHeight = Math.min(MAX_VIDEO_DIMENSION, Math.max(2, Math.floor((videoHeight * scale) / 2) * 2));
    const rotation = request.options.rotation ?? 90;
    const quarterTurn = request.operation === 'rotate' && (rotation === 90 || rotation === 270);
    const targetWidth = quarterTurn ? outputHeight : outputWidth;
    const targetHeight = quarterTurn ? outputWidth : outputHeight;

    const audioCodec = audioTrack ? await getAudioCodec(format, quality) : undefined;
    const videoCodec = videoTrack && !isAudioOutput
      ? await getVideoCodec(format, quality, targetWidth, targetHeight)
      : undefined;
    const target = new BufferTarget();
    output = new Output({ format: format.output, target });

    const audioOptions = audioTrack
      ? buildAudioOptions(
          request.operation,
          format,
          audioCodec,
          request.options,
          endSec - startSec,
          startSec,
        )
      : undefined;
    const videoOptions = videoTrack
      ? buildVideoOptions(request.operation, videoCodec, request.options, targetWidth, targetHeight)
      : undefined;
    const conversion = await Conversion.init({
      input,
      output,
      trim: request.operation === 'trim' ? { start: startSec, end: endSec } : undefined,
      video: videoOptions,
      audio: audioOptions,
      copy: false,
      showWarnings: false,
    });
    if (!conversion.isValid) {
      const reason = conversion.discardedTracks[0]?.reason;
      throw new Error(
        reason === 'undecodable_source_codec'
          ? 'This browser cannot decode the source codec. Try a browser-supported MP4/H.264, WebM/VP8 or WebM/VP9 file.'
          : `The browser cannot encode the requested output format${reason ? ` (${reason})` : ''}.`,
      );
    }

    setCancel(() => void conversion.cancel());
    conversion.onProgress = (progress, processedTime) => {
      report(
        context,
        Math.min(96, 5 + progress * 90),
        `Processing locally (${processedTime.toFixed(1)}s of ${duration.toFixed(1)}s)...`,
      );
    };
    report(context, 2, 'Preparing browser-local media conversion...');
    await conversion.execute();
    assertNotCancelled(context);
    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) {
      throw new Error('Media conversion produced an empty output file.');
    }
    report(context, 100, 'Media processing complete.');
    return {
      outputs: [{
        fileName: getOutputName(file, request.operation, format),
        mimeType: format.mimeType,
        buffer,
      }],
      note:
        request.operation === 'compress'
          ? 'Output size is measured from the finished encoded file. Re-encoding does not guarantee a smaller file.'
          : request.operation === 'speed'
            ? 'Playback speed changes by resampling audio and scaling timestamps; audio pitch changes with speed.'
            : undefined,
    };
  } finally {
    setCancel(null);
    if (output && output.state !== 'finalized' && output.state !== 'canceled') {
      await output.cancel();
    }
    input.dispose();
  }
}

async function runMetadata(
  request: MediaStudioRequest,
  context: WorkerHandlerContext,
): Promise<MediaStudioResult> {
  return getMetadata(request.files[0], context);
}

async function validateInputDuration(
  input: Input,
): Promise<number> {
  const duration = await input.computeDuration();
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error('Could not determine media duration or decode the selected file.');
  }
  if (duration > MAX_DURATION_SECONDS) {
    throw new Error('Media exceeds the 5-minute browser processing limit.');
  }
  return duration;
}

function operationWidth(operation: MediaStudioOperation): number {
  return operation === 'gif' ? MAX_GIF_WIDTH : MAX_FRAME_WIDTH;
}

async function runFrames(
  request: MediaStudioRequest,
  context: WorkerHandlerContext,
): Promise<MediaStudioResult> {
  const file = request.files[0];
  const input = makeInput(file);
  try {
    await validateInputDuration(input);
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('No decodable video track was found in this file.');
    if (!(await track.canDecode())) {
      throw new Error('This browser cannot decode the video codec in the selected file.');
    }
    const videoDuration = await track.computeDuration();
    const width = Math.min(
      operationWidth(request.operation),
      await track.getDisplayWidth(),
    );
    const sink = new CanvasSink(track, { width, poolSize: 1 });
    const operation = request.operation;
    const interval = Math.min(60, Math.max(0.5, request.options.frameIntervalSec ?? 2));
    const times =
      operation === 'thumbnail'
        ? [Math.min(videoDuration / 2, Math.max(0, videoDuration - 0.01))]
        : operation === 'gif'
          ? Array.from(
              { length: Math.min(40, Math.max(2, Math.floor(Math.min(videoDuration, 5) * 8))) },
              (_, index) => (Math.min(videoDuration, 5) * index) /
                Math.min(40, Math.max(2, Math.floor(Math.min(videoDuration, 5) * 8))),
            )
          : Array.from(
              { length: Math.min(MAX_FRAME_OUTPUTS, Math.ceil(videoDuration / interval)) },
              (_, index) => Math.min(videoDuration - 0.01, index * interval),
            );
    const frames: Uint8ClampedArray[] = [];
    const images: MediaStudioResult['outputs'] = [];
    let gifWidth = 0;
    let gifHeight = 0;

    for (let index = 0; index < times.length; index += 1) {
      assertNotCancelled(context);
      const canvas = await sink.getCanvas(times[index]);
      if (!canvas) continue;
      const source = canvas.canvas;
      const frameCanvas = new OffscreenCanvas(source.width, source.height);
      const frameContext = frameCanvas.getContext('2d', { willReadFrequently: true });
      if (!frameContext) throw new Error('Could not create an offscreen frame canvas.');
      frameContext.drawImage(source, 0, 0);

      if (operation === 'gif') {
        if (gifWidth === 0) {
          gifWidth = source.width;
          gifHeight = source.height;
        } else if (source.width !== gifWidth || source.height !== gifHeight) {
          throw new Error('The browser returned inconsistent frame dimensions for GIF encoding.');
        }
        frames.push(new Uint8ClampedArray(frameContext.getImageData(0, 0, source.width, source.height).data));
      } else {
        const blob = await frameCanvas.convertToBlob({
          type: 'image/png',
        });
        images.push({
          fileName: `${file.name.replace(/\.[^.]+$/, '')}-${operation}-${String(index + 1).padStart(3, '0')}.png`,
          mimeType: 'image/png',
          buffer: await blob.arrayBuffer(),
        });
      }
      frameCanvas.width = 0;
      frameCanvas.height = 0;
      report(context, Math.round(((index + 1) / times.length) * 85), `Extracting frame ${index + 1} of ${times.length}...`);
    }

    if (operation === 'gif') {
      if (frames.length === 0) throw new Error('No video frames could be decoded.');
      if (frames.some((frame) => frame.length !== gifWidth * gifHeight * 4)) {
        throw new Error('The browser returned inconsistent frame dimensions for GIF encoding.');
      }
      const result = encodeFramesToGifDirect(frames, {
        width: gifWidth,
        height: gifHeight,
        delayMs: 125,
        maxColors: 128,
        quality: 'balanced',
        loop: true,
        signal: { get aborted() { return context.isCancelled(); } } as AbortSignal,
        onProgress: (percent, message) => report(context, percent, message),
      });
      return {
        outputs: [{
          fileName: generateOutputFilename(file.name, 'animated', '.gif'),
          mimeType: 'image/gif',
          buffer: await result.blob.arrayBuffer(),
        }],
      };
    }

    if (images.length === 0) {
      throw new Error('No frames could be decoded from this video.');
    }
    if (operation === 'thumbnail') {
      images[0].fileName = generateOutputFilename(file.name, 'thumbnail', '.png');
    }
    report(context, 100, 'Frame export complete.');
    return {
      outputs: images,
      note: operation === 'frames' ? `Extracted ${images.length} PNG frames.` : undefined,
    };
  } finally {
    input.dispose();
  }
}

async function runMerge(
  request: MediaStudioRequest,
  context: WorkerHandlerContext,
): Promise<MediaStudioResult> {
  const format = getMediaFormat(request.options.outputFormat ?? (request.kind === 'video' ? 'mp4' : 'mp3'));
  if (request.kind === 'audio' && !['mp3', 'wav', 'flac', 'ogg', 'aac'].includes(format.id)) {
    throw new Error('Audio merging supports MP3, WAV, FLAC, OGG, or AAC output.');
  }
  if (request.kind === 'video' && format.id !== 'mp4' && format.id !== 'webm' && format.id !== 'mov' && format.id !== 'mkv') {
    throw new Error('Video merging supports MP4, WebM, MOV, or MKV output.');
  }

  const inputs = request.files.map(makeInput);
  let output: Output | null = null;
  const sources: Array<AudioSampleSource | VideoSampleSource> = [];
  try {
    const metadata = await Promise.all(
      inputs.map(async (input, index) => ({
        duration: await validateInputDuration(input),
        audio: await input.getPrimaryAudioTrack(),
        video: await input.getPrimaryVideoTrack(),
        file: request.files[index],
      })),
    );
    const totalDuration = metadata.reduce((sum, item) => sum + item.duration, 0);
    if (totalDuration > MAX_MERGED_DURATION_SECONDS) {
      throw new Error('Merged duration exceeds the 5-minute browser safety limit.');
    }
    if (request.kind === 'video' && metadata.some(({ video }) => !video)) {
      throw new Error('Every selected file must contain a decodable video track.');
    }
    if (request.kind === 'audio' && metadata.some(({ audio }) => !audio)) {
      throw new Error('Every selected file must contain a decodable audio track.');
    }

    const quality = qualityFor(request.options);
    const target = new BufferTarget();
    output = new Output({ format: format.output, target });
    let videoSource: VideoSampleSource | null = null;
    let audioSource: AudioSampleSource | null = null;

    if (request.kind === 'video') {
      const tracks = metadata.map(({ video }) => {
        if (!video) throw new Error('Every selected file must contain a video track.');
        return video;
      });
      const maxWidth = Math.min(
        1280,
        Math.max(...await Promise.all(tracks.map((track) => track.getDisplayWidth()))),
      );
      const maxHeight = Math.min(
        1280,
        Math.max(...await Promise.all(tracks.map((track) => track.getDisplayHeight()))),
      );
      const codec = await getVideoCodec(format, quality, maxWidth, maxHeight);
      videoSource = new VideoSampleSource({
        codec,
        quality,
        transform: { width: maxWidth, height: maxHeight, fit: 'contain' },
      });
      output.addVideoTrack(videoSource, { frameRate: 30 });
      sources.push(videoSource);
    }

    if (metadata.some(({ audio }) => Boolean(audio))) {
      const codec = await getAudioCodec(format, quality);
      audioSource = new AudioSampleSource({
        codec,
        quality,
        transform: { numberOfChannels: 2, sampleRate: 48000 },
      });
      output.addAudioTrack(audioSource);
      sources.push(audioSource);
    }

    await output.start();
    let offset = 0;
    for (let index = 0; index < metadata.length; index += 1) {
      assertNotCancelled(context);
      const item = metadata[index];
      const videoTask = videoSource && item.video
        ? pumpVideoTrack(item.video, videoSource, offset, context)
        : Promise.resolve();
      const audioTask = audioSource && item.audio
        ? pumpAudioTrack(item.audio, audioSource, offset, context)
        : Promise.resolve();
      await Promise.all([videoTask, audioTask]);
      offset += item.duration;
      report(context, Math.round((offset / totalDuration) * 90), `Merging file ${index + 1} of ${metadata.length}...`);
    }

    sources.forEach((source) => source.close());
    await output.finalize();
    assertNotCancelled(context);
    const buffer = target.buffer;
    if (!buffer || buffer.byteLength === 0) throw new Error('Media merge produced an empty file.');
    report(context, 100, 'Media merge complete.');
    return {
      outputs: [{
        fileName: generateOutputFilename(request.files[0].name, 'merged', format.extension),
        mimeType: format.mimeType,
        buffer,
      }],
      note: 'Files are decoded and re-encoded to one output stream. This is not stream-copy merging.',
    };
  } finally {
    sources.forEach((source) => source.close());
    if (output && output.state !== 'finalized' && output.state !== 'canceled') {
      await output.cancel();
    }
    inputs.forEach((input) => input.dispose());
  }
}

async function pumpVideoTrack(
  track: InputVideoTrack,
  source: VideoSampleSource,
  offset: number,
  context: WorkerHandlerContext,
): Promise<void> {
  if (!(await track.canDecode())) throw new Error('This browser cannot decode one of the selected video tracks.');
  const firstTimestamp = await track.getFirstTimestamp();
  const sink = new VideoSampleSink(track);
  for await (const sample of sink.samples()) {
    assertNotCancelled(context);
    try {
      sample.setTimestamp(offset + sample.timestamp - firstTimestamp);
      await source.add(sample);
    } finally {
      sample.close();
    }
  }
}

async function pumpAudioTrack(
  track: InputAudioTrack,
  source: AudioSampleSource,
  offset: number,
  context: WorkerHandlerContext,
): Promise<void> {
  if (!(await track.canDecode())) throw new Error('This browser cannot decode one of the selected audio tracks.');
  const firstTimestamp = await track.getFirstTimestamp();
  const sink = new AudioSampleSink(track);
  for await (const sample of sink.samples()) {
    assertNotCancelled(context);
    try {
      sample.setTimestamp(offset + sample.timestamp - firstTimestamp);
      await source.add(sample);
    } finally {
      sample.close();
    }
  }
}

async function runSplit(
  request: MediaStudioRequest,
  context: WorkerHandlerContext,
  setCancel: (cancel: (() => void) | null) => void,
): Promise<MediaStudioResult> {
  const file = request.files[0];
  const probeInput = makeInput(file);
  let duration: number;
  try {
    duration = await validateInputDuration(probeInput);
  } finally {
    probeInput.dispose();
  }

  const splitAt = request.options.splitPointSec ?? Number((duration / 2).toFixed(2));
  if (!Number.isFinite(splitAt) || splitAt <= 0.1 || splitAt >= duration - 0.1) {
    throw new Error(
      `Split point (${splitAt}s) must be strictly between 0.1s and ${(duration - 0.1).toFixed(1)}s.`,
    );
  }

  const part1 = await runConversion(
    {
      ...request,
      operation: 'trim',
      options: { ...request.options, startSec: 0, endSec: splitAt },
    },
    {
      ...context,
      reportProgress: (p) => report(context, Math.round((p.percent ?? 0) * 0.5), `Part 1/2: ${p.message ?? ''}`),
    },
    setCancel,
  );
  assertNotCancelled(context);

  const part2 = await runConversion(
    {
      ...request,
      operation: 'trim',
      options: { ...request.options, startSec: splitAt, endSec: duration },
    },
    {
      ...context,
      reportProgress: (p) => report(context, 50 + Math.round((p.percent ?? 0) * 0.5), `Part 2/2: ${p.message ?? ''}`),
    },
    setCancel,
  );

  const formatId = request.options.outputFormat ?? (request.kind === 'video' ? 'mp4' : 'mp3');
  const format = getMediaFormat(formatId);
  const outputs = [
    ...(part1.outputs[0]
      ? [{ ...part1.outputs[0], fileName: getOutputName(file, 'part-1', format) }]
      : []),
    ...(part2.outputs[0]
      ? [{ ...part2.outputs[0], fileName: getOutputName(file, 'part-2', format) }]
      : []),
  ];
  report(context, 100, 'Split complete (2 segments ready).');
  return {
    outputs,
    note: `Split at ${splitAt.toFixed(1)}s into 2 playable clips.`,
  };
}

async function processMedia(
  request: MediaStudioRequest,
  context: WorkerHandlerContext,
  setCancel: (cancel: (() => void) | null) => void,
): Promise<MediaStudioResult> {
  if (request.operation === 'subtitles') {
    throw new Error(
      'Embedded subtitle-track reading is not available in the selected browser media engine. Subtitle extraction is limited to containers and codecs the browser exposes to its media APIs.',
    );
  }
  if (request.operation === 'metadata') return runMetadata(request, context);
  if (request.operation === 'frames' || request.operation === 'thumbnail' || request.operation === 'gif') {
    return runFrames(request, context);
  }
  if (request.operation === 'merge') return runMerge(request, context);
  if (request.operation === 'split') return runSplit(request, context, setCancel);
  return runConversion(request, context, setCancel);
}

const activeCancels = new Map<string, () => void>();
const cancelledTasks = new Set<string>();

const workerScope = self as unknown as TransferableWorkerScope;
workerScope.addEventListener('message', async (event: MessageEvent) => {
  const message = event.data as
    | { type: 'run'; taskId: string; payload: MediaStudioRequest }
    | { type: 'cancel'; taskId: string };
  if (!message || typeof message !== 'object') return;

  if (message.type === 'cancel') {
    cancelledTasks.add(message.taskId);
    activeCancels.get(message.taskId)?.();
    return;
  }
  if (message.type !== 'run') return;

  const { taskId, payload } = message;
  const context: WorkerHandlerContext = {
    taskId,
    isCancelled: () => cancelledTasks.has(taskId),
    reportProgress: (progress: ProcessingProgress) =>
      workerScope.postMessage({ type: 'progress', taskId, progress }),
  };
  try {
    const result = await processMedia(payload, context, (cancel) => {
      if (cancel) activeCancels.set(taskId, cancel);
      else activeCancels.delete(taskId);
    });
    if (context.isCancelled()) {
      workerScope.postMessage({ type: 'cancelled', taskId });
      return;
    }
    const transfer = result.outputs.map(({ buffer }) => buffer);
    workerScope.postMessage({ type: 'result', taskId, result }, transfer);
  } catch (error) {
    if (context.isCancelled()) {
      workerScope.postMessage({ type: 'cancelled', taskId });
    } else {
      workerScope.postMessage({
        type: 'error',
        taskId,
        message: error instanceof Error ? error.message : 'Media processing failed.',
      });
    }
  } finally {
    activeCancels.delete(taskId);
    cancelledTasks.delete(taskId);
  }
});
