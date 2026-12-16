import { sanitizeFilename } from '../fileService';
import {
  getAudioContextConstructor,
  isMediaRecorderTypeSupported,
  type VideoExportFormatOption,
} from './codecSupportService';

export type DisplaySurfaceHint = 'any' | 'monitor' | 'window' | 'browser';
export type WebcamCornerPreset = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type WebcamOverlayShape = 'rounded' | 'circle';

export interface WebcamOverlayConfig {
  enabled: boolean;
  corner: WebcamCornerPreset;
  /** Fraction of canvas width (0.10 to 0.35). */
  sizeFraction: number;
  shape: WebcamOverlayShape;
  /** Optional custom normalized position (top-left of overlay in 0..1 coordinates) when dragged. */
  customPosition?: { xRatio: number; yRatio: number } | null;
}

export interface RecordingMimeSelection {
  mimeType: string;
  extension: '.webm' | '.mp4';
  label: string;
  supportsAudio: boolean;
  exportFormat: VideoExportFormatOption;
}

export interface ScreenRecorderCapabilities {
  isSecureContext: boolean;
  hasDisplayMedia: boolean;
  hasUserMedia: boolean;
  hasMediaDevices: boolean;
  hasMediaRecorder: boolean;
  hasCanvasCaptureStream: boolean;
  hasAudioContext: boolean;
  bestMime: RecordingMimeSelection | null;
}

export interface AudioInputDeviceInfo {
  deviceId: string;
  label: string;
}

export interface PipRectangle {
  x: number;
  y: number;
  width: number;
  height: number;
  borderRadius: number;
}

export interface MixedAudioPipeline {
  audioTracks: MediaStreamTrack[];
  cleanup: () => void;
  usedWebAudioMixer: boolean;
}

export interface RecordingMimeCandidate {
  mimeType: string;
  extension: '.webm' | '.mp4';
  label: string;
  supportsAudio: boolean;
}

export const SCREEN_RECORDER_MIME_CANDIDATES: readonly RecordingMimeCandidate[] = [
  {
    mimeType: 'video/webm;codecs=vp9,opus',
    extension: '.webm',
    label: 'WebM (VP9 + Opus)',
    supportsAudio: true,
  },
  {
    mimeType: 'video/webm;codecs=vp8,opus',
    extension: '.webm',
    label: 'WebM (VP8 + Opus)',
    supportsAudio: true,
  },
  {
    mimeType: 'video/webm;codecs=vp9',
    extension: '.webm',
    label: 'WebM (VP9)',
    supportsAudio: false,
  },
  {
    mimeType: 'video/webm;codecs=vp8',
    extension: '.webm',
    label: 'WebM (VP8)',
    supportsAudio: false,
  },
  {
    mimeType: 'video/webm',
    extension: '.webm',
    label: 'WebM (Browser Default)',
    supportsAudio: true,
  },
  {
    mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    extension: '.mp4',
    label: 'MP4 (H.264 + AAC)',
    supportsAudio: true,
  },
  {
    mimeType: 'video/mp4',
    extension: '.mp4',
    label: 'MP4 (Browser Default)',
    supportsAudio: true,
  },
];

export const COUNTDOWN_OPTIONS = [0, 3, 5, 10] as const;
export type CountdownSeconds = (typeof COUNTDOWN_OPTIONS)[number];

/**
 * Picks the best supported MediaRecorder MIME type using `MediaRecorder.isTypeSupported`.
 * Prefers WebM (VP9/Opus, VP8/Opus, etc.) and only selects MP4 if WebM is unsupported and MP4 is supported.
 */
export function pickBestRecordingMimeType(
  hasAudioStream = true,
  isTypeSupportedFn: (mime: string) => boolean = isMediaRecorderTypeSupported,
): RecordingMimeSelection | null {
  if (typeof globalThis.MediaRecorder === 'undefined' && isTypeSupportedFn === isMediaRecorderTypeSupported) {
    return null;
  }

  const ordered = hasAudioStream
    ? SCREEN_RECORDER_MIME_CANDIDATES
    : [
        ...SCREEN_RECORDER_MIME_CANDIDATES.filter((c) => !c.supportsAudio || c.mimeType === 'video/webm' || c.mimeType === 'video/mp4'),
        ...SCREEN_RECORDER_MIME_CANDIDATES,
      ];

  const seen = new Set<string>();
  for (const candidate of ordered) {
    if (seen.has(candidate.mimeType)) continue;
    seen.add(candidate.mimeType);
    let supported: boolean;
    try {
      supported = isTypeSupportedFn(candidate.mimeType);
    } catch {
      supported = false;
    }
    if (supported) {
      return {
        ...candidate,
        exportFormat: {
          id: candidate.mimeType.replace(/[^a-z0-9]+/gi, '-').toLowerCase(),
          label: candidate.label,
          mimeType: candidate.mimeType,
          extension: candidate.extension,
          description: `Browser-native ${candidate.label} MediaRecorder stream.`,
        },
      };
    }
  }

  return null;
}

/**
 * Detects browser API capabilities required for private screen, audio, and webcam recording.
 */
export function detectScreenRecorderCapabilities(): ScreenRecorderCapabilities {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  const mediaDevices = nav?.mediaDevices;
  const isSecureContext =
    typeof globalThis.isSecureContext === 'boolean' ? globalThis.isSecureContext : true;
  const hasMediaDevices = Boolean(mediaDevices);
  const hasDisplayMedia = typeof mediaDevices?.getDisplayMedia === 'function';
  const hasUserMedia = typeof mediaDevices?.getUserMedia === 'function';
  const hasMediaRecorder = typeof globalThis.MediaRecorder !== 'undefined';

  let hasCanvasCaptureStream = false;
  if (typeof document !== 'undefined') {
    try {
      const c = document.createElement('canvas');
      hasCanvasCaptureStream = typeof c.captureStream === 'function';
    } catch {
      hasCanvasCaptureStream = false;
    }
  }

  return {
    isSecureContext,
    hasDisplayMedia,
    hasUserMedia,
    hasMediaDevices,
    hasMediaRecorder,
    hasCanvasCaptureStream,
    hasAudioContext: Boolean(getAudioContextConstructor()),
    bestMime: pickBestRecordingMimeType(true),
  };
}

/**
 * Safely enumerates available microphone audio input devices.
 */
export async function listAudioInputDevices(): Promise<AudioInputDeviceInfo[]> {
  if (typeof navigator === 'undefined' || typeof navigator.mediaDevices?.enumerateDevices !== 'function') {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const audioInputs = devices.filter((d) => d.kind === 'audioinput');
    return audioInputs.map((d, index) => ({
      deviceId: d.deviceId,
      label: d.label?.trim() || `Microphone ${index + 1}`,
    }));
  } catch {
    return [];
  }
}

/**
 * Maps DOMException / permission failures into clear, actionable user-facing messages.
 */
export function mapMediaCaptureError(
  err: unknown,
  context: 'screen' | 'microphone' | 'webcam',
): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (context === 'screen') {
    if (name === 'NotAllowedError' || /denied|permission/i.test(msg)) {
      return 'Screen sharing permission was cancelled or denied. Allow screen capture when prompted to start recording.';
    }
    if (name === 'AbortError') {
      return 'Screen selection was cancelled before recording started.';
    }
    if (name === 'NotFoundError') {
      return 'No shareable screen, window, or browser tab was found on this device.';
    }
    if (name === 'NotReadableError') {
      return 'Your browser or operating system blocked reading the selected screen or window.';
    }
    if (name === 'SecurityError' || /secure/i.test(msg)) {
      return 'Screen recording requires a secure HTTPS context or localhost.';
    }
    return msg || 'Could not start screen capture in this browser.';
  }

  if (context === 'microphone') {
    if (name === 'NotAllowedError' || /denied|permission/i.test(msg)) {
      return 'Microphone permission was denied. Continuing with screen recording without microphone audio.';
    }
    if (name === 'NotFoundError') {
      return 'No microphone was detected on this device. Recording will continue without mic audio.';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'Microphone is currently in use by another app or could not be read.';
    }
    return 'Microphone capture is unavailable; continuing without mic audio.';
  }

  if (name === 'NotAllowedError' || /denied|permission/i.test(msg)) {
    return 'Camera permission was denied. Enable camera access in browser settings to use the webcam overlay.';
  }
  if (name === 'NotFoundError') {
    return 'No webcam was detected on this device.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Webcam is busy in another application and could not be accessed.';
  }
  return msg || 'Webcam could not be started.';
}

/**
 * Safely stops and detaches every track in a MediaStream.
 */
export function stopMediaStreamTracks(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  try {
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore already-stopped track errors
      }
    }
  } catch {
    // Ignore
  }
}

/**
 * Builds the getDisplayMedia constraint object while keeping backward compatibility.
 */
export function buildDisplayMediaConstraints(options: {
  systemAudio: boolean;
  displaySurface: DisplaySurfaceHint;
}): MediaStreamConstraints {
  const videoConstraint: MediaTrackConstraints | boolean =
    options.displaySurface === 'any'
      ? { frameRate: { ideal: 30, max: 60 } }
      : ({
          frameRate: { ideal: 30, max: 60 },
          displaySurface: options.displaySurface,
        } as MediaTrackConstraints);

  return {
    video: videoConstraint,
    audio: options.systemAudio,
  };
}

/**
 * Mixes system/tab audio tracks and microphone audio tracks cleanly into a single stream track
 * via Web Audio when both are active, or forwards whichever audio track is available.
 */
export async function createMixedAudioPipeline(
  displayStream: MediaStream | null,
  micStream: MediaStream | null,
): Promise<MixedAudioPipeline> {
  const displayAudioTracks = displayStream ? displayStream.getAudioTracks() : [];
  const micAudioTracks = micStream ? micStream.getAudioTracks() : [];

  if (displayAudioTracks.length === 0 && micAudioTracks.length === 0) {
    return {
      audioTracks: [],
      usedWebAudioMixer: false,
      cleanup: () => {},
    };
  }

  if (displayAudioTracks.length > 0 && micAudioTracks.length === 0) {
    return {
      audioTracks: [displayAudioTracks[0]],
      usedWebAudioMixer: false,
      cleanup: () => {},
    };
  }

  if (micAudioTracks.length > 0 && displayAudioTracks.length === 0) {
    return {
      audioTracks: [micAudioTracks[0]],
      usedWebAudioMixer: false,
      cleanup: () => {},
    };
  }

  // Both system audio and microphone audio are available -> mix via Web Audio API
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    // Fallback if Web Audio is missing: keep mic track primarily
    return {
      audioTracks: [micAudioTracks[0]],
      usedWebAudioMixer: false,
      cleanup: () => {},
    };
  }

  let audioCtx: AudioContext | null = null;
  try {
    audioCtx = new AudioCtx();
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      await audioCtx.resume().catch(() => {});
    }

    const destination = audioCtx.createMediaStreamDestination();
    const displayOnly = new MediaStream([displayAudioTracks[0]]);
    const micOnly = new MediaStream([micAudioTracks[0]]);

    const displaySource = audioCtx.createMediaStreamSource(displayOnly);
    const micSource = audioCtx.createMediaStreamSource(micOnly);

    const displayGain = audioCtx.createGain();
    const micGain = audioCtx.createGain();
    displayGain.gain.value = 0.9;
    micGain.gain.value = 1.0;

    displaySource.connect(displayGain);
    displayGain.connect(destination);

    micSource.connect(micGain);
    micGain.connect(destination);

    const mixedTracks = destination.stream.getAudioTracks();
    const cleanup = () => {
      try {
        displaySource.disconnect();
        micSource.disconnect();
        displayGain.disconnect();
        micGain.disconnect();
      } catch {
        // Ignore disconnect failures
      }
      mixedTracks.forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
        audioCtx = null;
      }
    };

    return {
      audioTracks: mixedTracks,
      usedWebAudioMixer: true,
      cleanup,
    };
  } catch {
    if (audioCtx) {
      void audioCtx.close().catch(() => {});
    }
    return {
      audioTracks: [micAudioTracks[0]],
      usedWebAudioMixer: false,
      cleanup: () => {},
    };
  }
}

/**
 * Computes the pixel rectangle for the webcam PiP overlay on the compositing canvas.
 */
export function calculatePipRectangle(
  canvasWidth: number,
  canvasHeight: number,
  webcamAspectRatio: number,
  config: WebcamOverlayConfig,
): PipRectangle {
  const safeCanvasW = Math.max(320, canvasWidth);
  const safeCanvasH = Math.max(180, canvasHeight);
  const margin = Math.max(14, Math.round(Math.min(safeCanvasW, safeCanvasH) * 0.025));
  const clampedFrac = Math.max(0.1, Math.min(0.36, config.sizeFraction || 0.2));
  const pipWidth = Math.round(safeCanvasW * clampedFrac);

  let pipHeight: number;
  if (config.shape === 'circle') {
    pipHeight = pipWidth;
  } else {
    const safeAspect = Math.max(0.5, Math.min(2.2, webcamAspectRatio || 16 / 9));
    pipHeight = Math.round(pipWidth / safeAspect);
  }

  const maxX = Math.max(margin, safeCanvasW - pipWidth - margin);
  const maxY = Math.max(margin, safeCanvasH - pipHeight - margin);

  let x: number;
  let y: number;

  if (config.customPosition) {
    x = Math.round(config.customPosition.xRatio * safeCanvasW);
    y = Math.round(config.customPosition.yRatio * safeCanvasH);
  } else {
    switch (config.corner) {
      case 'top-left':
        x = margin;
        y = margin;
        break;
      case 'top-right':
        x = maxX;
        y = margin;
        break;
      case 'bottom-left':
        x = margin;
        y = maxY;
        break;
      case 'bottom-right':
      default:
        x = maxX;
        y = maxY;
        break;
    }
  }

  x = Math.max(margin, Math.min(maxX, x));
  y = Math.max(margin, Math.min(maxY, y));

  const borderRadius =
    config.shape === 'circle'
      ? Math.floor(Math.min(pipWidth, pipHeight) / 2)
      : Math.max(10, Math.round(pipWidth * 0.08));

  return { x, y, width: pipWidth, height: pipHeight, borderRadius };
}

/**
 * Draws the shared screen frame and optional rounded/circular webcam PiP overlay
 * onto the 2D recording canvas so the webcam overlay is baked into the recorded stream.
 */
export function drawCompositedFrame(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  screenVideo: HTMLVideoElement,
  webcamVideo: HTMLVideoElement | null,
  pipConfig: WebcamOverlayConfig,
): void {
  ctx.fillStyle = '#070E1D';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);

  if (screenVideo.readyState >= 2) {
    ctx.drawImage(screenVideo, 0, 0, canvasWidth, canvasHeight);
  }

  if (
    pipConfig.enabled &&
    webcamVideo &&
    webcamVideo.readyState >= 2 &&
    webcamVideo.videoWidth > 0 &&
    webcamVideo.videoHeight > 0
  ) {
    const camAspect = webcamVideo.videoWidth / webcamVideo.videoHeight;
    const rect = calculatePipRectangle(canvasWidth, canvasHeight, camAspect, pipConfig);

    ctx.save();
    // Subtle drop shadow under PiP bubble
    ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#0F172A';
    drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, rect.borderRadius);
    ctx.fill();

    // Clip and center-crop webcam video cleanly inside the PiP shape
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, rect.borderRadius);
    ctx.clip();

    const targetAspect = rect.width / rect.height;
    let sx = 0;
    let sy = 0;
    let sw = webcamVideo.videoWidth;
    let sh = webcamVideo.videoHeight;

    if (camAspect > targetAspect) {
      sw = webcamVideo.videoHeight * targetAspect;
      sx = (webcamVideo.videoWidth - sw) / 2;
    } else if (camAspect < targetAspect) {
      sh = webcamVideo.videoWidth / targetAspect;
      sy = (webcamVideo.videoHeight - sh) / 2;
    }

    // Mirror webcam horizontally for natural presenter appearance
    ctx.translate(rect.x + rect.width, rect.y);
    ctx.scale(-1, 1);
    ctx.drawImage(webcamVideo, sx, sy, sw, sh, 0, 0, rect.width, rect.height);
    ctx.restore();

    // Clean crisp frame border around PiP
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = Math.max(2, Math.round(canvasWidth / 480));
    drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, rect.borderRadius);
    ctx.stroke();
    ctx.restore();
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function formatRecordingClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function sanitizeRecordingFilename(
  rawStem: string,
  extension: '.webm' | '.mp4' = '.webm',
): string {
  const trimmed = rawStem.trim().replace(/\.(webm|mp4)$/i, '');
  const safeStem = sanitizeFilename(trimmed, 'screen-recording');
  return `${safeStem}${extension}`;
}

export function buildDefaultRecordingStem(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  return `tuttotools-recording-${y}${m}${d}-${hh}${mm}`;
}
