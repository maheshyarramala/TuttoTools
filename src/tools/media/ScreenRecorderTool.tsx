import {
  Camera,
  CameraOff,
  CheckCircle2,
  Circle,
  Download,
  Film,
  Keyboard,
  Mic,
  MicOff,
  Monitor,
  MonitorUp,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { DevErrorBanner } from '../../components/developer/DevCodePanel';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { MediaProgressBar } from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize, ObjectUrlManager } from '../../services/fileService';
import { formatMediaTime, validateTrimRange } from '../../services/media/codecSupportService';
import {
  buildDefaultRecordingStem,
  buildDisplayMediaConstraints,
  calculatePipRectangle,
  COUNTDOWN_OPTIONS,
  createMixedAudioPipeline,
  detectScreenRecorderCapabilities,
  drawCompositedFrame,
  formatRecordingClock,
  listAudioInputDevices,
  mapMediaCaptureError,
  pickBestRecordingMimeType,
  sanitizeRecordingFilename,
  stopMediaStreamTracks,
  type AudioInputDeviceInfo,
  type CountdownSeconds,
  type DisplaySurfaceHint,
  type MixedAudioPipeline,
  type RecordingMimeSelection,
  type WebcamCornerPreset,
  type WebcamOverlayConfig,
  type WebcamOverlayShape,
} from '../../services/media/screenRecorderService';
import { reencodeVideoSegment } from '../../services/media/videoEngineService';
import type { ToolWorkspaceProps } from '../../types/tool';

type RecorderPhase = 'idle' | 'countdown' | 'recording' | 'paused' | 'review';

interface RecordedClipState {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: '.webm' | '.mp4';
  label: string;
  durationSec: number;
  width: number;
  height: number;
  sizeBytes: number;
  hasAudio: boolean;
  isTrimmed?: boolean;
  note?: string;
}

const CORNER_OPTIONS: Array<{ id: WebcamCornerPreset; label: string }> = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

const SIZE_PRESETS: Array<{ label: string; fraction: number }> = [
  { label: 'Small', fraction: 0.14 },
  { label: 'Medium', fraction: 0.2 },
  { label: 'Large', fraction: 0.28 },
];

export default function ScreenRecorderTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectScreenRecorderCapabilities(), []);
  const { showToast } = useToast();
  const [urlManager] = useState(() => new ObjectUrlManager());

  // Setup state
  const [displaySurface, setDisplaySurface] = useState<DisplaySurfaceHint>('any');
  const [micEnabled, setMicEnabled] = useState(true);
  const [systemAudioEnabled, setSystemAudioEnabled] = useState(true);
  const [audioDevices, setAudioDevices] = useState<AudioInputDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [countdownSeconds, setCountdownSeconds] = useState<CountdownSeconds>(3);

  const [webcamConfig, setWebcamConfig] = useState<WebcamOverlayConfig>({
    enabled: false,
    corner: 'bottom-right',
    sizeFraction: 0.2,
    shape: 'rounded',
    customPosition: null,
  });
  const [webcamReady, setWebcamReady] = useState(false);

  // Runtime capture state
  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [countdownRemaining, setCountdownRemaining] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [liveBytes, setLiveBytes] = useState<number>(0);
  const [activeCodecLabel, setActiveCodecLabel] = useState<string>('');
  const [activeAudioSummary, setActiveAudioSummary] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);

  // Review & trim state
  const [originalClip, setOriginalClip] = useState<RecordedClipState | null>(null);
  const [trimmedClip, setTrimmedClip] = useState<RecordedClipState | null>(null);
  const [fileNameStem, setFileNameStem] = useState<string>(() => buildDefaultRecordingStem());
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);

  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(0);
  const [trimPreviewActive, setTrimPreviewActive] = useState(false);
  const [trimBusy, setTrimBusy] = useState(false);
  const [trimProgress, setTrimProgress] = useState({ percent: 0, message: '' });

  const activeClip = trimmedClip ?? originalClip;

  // Refs for imperative streams, MediaRecorder, canvas compositor, and cleanup
  const phaseRef = useRef<RecorderPhase>('idle');
  const webcamConfigRef = useRef<WebcamOverlayConfig>(webcamConfig);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    webcamConfigRef.current = webcamConfig;
  }, [webcamConfig]);

  const setPhaseImmediate = useCallback((nextPhase: RecorderPhase) => {
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }, []);

  const displayStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const audioPipelineRef = useRef<MixedAudioPipeline | null>(null);
  const canvasStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const screenVideoElRef = useRef<HTMLVideoElement | null>(null);
  const webcamVideoElRef = useRef<HTMLVideoElement | null>(null);
  const webcamSetupPreviewRef = useRef<HTMLVideoElement | null>(null);
  const liveVideoMonitorRef = useRef<HTMLVideoElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const reviewVideoRef = useRef<HTMLVideoElement | null>(null);

  const countdownTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const drawRafRef = useRef<number | null>(null);
  const drawFallbackIntervalRef = useRef<number | null>(null);
  const trimAbortRef = useRef<AbortController | null>(null);

  const accumulatedMsRef = useRef<number>(0);
  const activeSliceStartRef = useRef<number>(0);
  const selectedMimeRef = useRef<RecordingMimeSelection | null>(capabilities.bestMime);
  const captureSizeRef = useRef<{ width: number; height: number }>({ width: 1280, height: 720 });
  const dragStateRef = useRef<{
    dragging: boolean;
    offsetX: number;
    offsetY: number;
  }>({ dragging: false, offsetX: 0, offsetY: 0 });

  const canRecord =
    capabilities.isSecureContext &&
    capabilities.hasDisplayMedia &&
    capabilities.hasMediaRecorder;

  const clearTimersAndRenderLoop = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
    if (drawRafRef.current !== null) {
      cancelAnimationFrame(drawRafRef.current);
      drawRafRef.current = null;
    }
    if (drawFallbackIntervalRef.current !== null) {
      window.clearInterval(drawFallbackIntervalRef.current);
      drawFallbackIntervalRef.current = null;
    }
  }, []);

  const releaseCaptureResources = useCallback(() => {
    clearTimersAndRenderLoop();
    stopMediaStreamTracks(displayStreamRef.current);
    displayStreamRef.current = null;

    stopMediaStreamTracks(micStreamRef.current);
    micStreamRef.current = null;

    stopMediaStreamTracks(webcamStreamRef.current);
    webcamStreamRef.current = null;
    setWebcamReady(false);

    stopMediaStreamTracks(canvasStreamRef.current);
    canvasStreamRef.current = null;

    audioPipelineRef.current?.cleanup();
    audioPipelineRef.current = null;

    if (screenVideoElRef.current) {
      screenVideoElRef.current.srcObject = null;
    }
    if (webcamVideoElRef.current) {
      webcamVideoElRef.current.srcObject = null;
    }
    if (webcamSetupPreviewRef.current) {
      webcamSetupPreviewRef.current.srcObject = null;
    }
    if (liveVideoMonitorRef.current) {
      liveVideoMonitorRef.current.srcObject = null;
    }
  }, [clearTimersAndRenderLoop]);

  // Enumerate microphones safely on mount and when devices change
  const refreshAudioDevices = useCallback(async () => {
    const devices = await listAudioInputDevices();
    setAudioDevices(devices);
    setSelectedMicId((prev) => {
      if (prev && devices.some((d) => d.deviceId === prev)) return prev;
      return devices[0]?.deviceId ?? '';
    });
  }, []);

  useEffect(() => {
    let active = true;
    const syncDevices = () => {
      if (
        typeof navigator === 'undefined' ||
        typeof navigator.mediaDevices?.enumerateDevices !== 'function'
      ) {
        return;
      }
      void listAudioInputDevices().then((devices) => {
        if (!active) return;
        setAudioDevices((prev) => {
          if (
            prev.length === devices.length &&
            prev.every(
              (item, idx) =>
                item.deviceId === devices[idx]?.deviceId && item.label === devices[idx]?.label,
            )
          ) {
            return prev;
          }
          return devices;
        });
        setSelectedMicId((prev) => {
          if (prev && devices.some((d) => d.deviceId === prev)) return prev;
          return devices[0]?.deviceId ?? '';
        });
      });
    };
    syncDevices();
    const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    mediaDevices?.addEventListener?.('devicechange', syncDevices);
    return () => {
      active = false;
      mediaDevices?.removeEventListener?.('devicechange', syncDevices);
    };
  }, []);

  // Attach webcam stream to setup preview video element whenever enabled/ready
  useEffect(() => {
    if (webcamSetupPreviewRef.current && webcamStreamRef.current) {
      webcamSetupPreviewRef.current.srcObject = webcamStreamRef.current;
      void webcamSetupPreviewRef.current.play().catch(() => {});
    }
  }, [webcamReady, phase]);

  // Attach display stream preview in live monitor when recording without canvas overlay
  useEffect(() => {
    if (
      (phase === 'countdown' || phase === 'recording' || phase === 'paused') &&
      !webcamConfig.enabled &&
      liveVideoMonitorRef.current &&
      displayStreamRef.current
    ) {
      liveVideoMonitorRef.current.srcObject = displayStreamRef.current;
      void liveVideoMonitorRef.current.play().catch(() => {});
    }
  }, [phase, webcamConfig.enabled]);

  // Global unmount cleanup: stop recorder, stop streams, revoke URLs
  useEffect(() => {
    return () => {
      trimAbortRef.current?.abort();
      const rec = mediaRecorderRef.current;
      if (rec && rec.state !== 'inactive') {
        try {
          rec.stop();
        } catch {
          // Ignore
        }
      }
      releaseCaptureResources();
      urlManager.revokeAll();
    };
  }, [releaseCaptureResources, urlManager]);

  // Handle enabling/disabling webcam overlay — request camera permission ONLY when user enables it
  const handleToggleWebcam = async () => {
    setErrorMsg(null);
    if (webcamConfig.enabled) {
      stopMediaStreamTracks(webcamStreamRef.current);
      webcamStreamRef.current = null;
      if (webcamSetupPreviewRef.current) {
        webcamSetupPreviewRef.current.srcObject = null;
      }
      setWebcamReady(false);
      setWebcamConfig((prev) => ({ ...prev, enabled: false }));
      return;
    }

    if (!capabilities.hasUserMedia) {
      setErrorMsg('Camera capture (getUserMedia) is not supported in this browser.');
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 360 },
          facingMode: 'user',
        },
        audio: false,
      });

      webcamStreamRef.current = camStream;
      setWebcamReady(true);
      setWebcamConfig((prev) => ({ ...prev, enabled: true }));

      const camTrack = camStream.getVideoTracks()[0];
      if (camTrack) {
        camTrack.addEventListener(
          'ended',
          () => {
            setWebcamReady(false);
            setWebcamConfig((prev) => ({ ...prev, enabled: false }));
          },
          { once: true },
        );
      }
    } catch (err) {
      setErrorMsg(mapMediaCaptureError(err, 'webcam'));
      setWebcamReady(false);
      setWebcamConfig((prev) => ({ ...prev, enabled: false }));
    }
  };

  const stopRecording = useCallback(() => {
    if (phaseRef.current === 'countdown') {
      clearTimersAndRenderLoop();
      releaseCaptureResources();
      setCountdownRemaining(0);
      setPhaseImmediate('idle');
      return;
    }

    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      if (phaseRef.current === 'recording') {
        accumulatedMsRef.current += Math.max(0, Date.now() - activeSliceStartRef.current);
      }
      try {
        recorder.stop();
      } catch {
        releaseCaptureResources();
        setPhaseImmediate('idle');
      }
    } else {
      releaseCaptureResources();
      setPhaseImmediate('idle');
    }
  }, [clearTimersAndRenderLoop, releaseCaptureResources, setPhaseImmediate]);

  const pauseOrResumeRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;

    if (recorder.state === 'recording' && typeof recorder.pause === 'function') {
      accumulatedMsRef.current += Math.max(0, Date.now() - activeSliceStartRef.current);
      setElapsedSec(accumulatedMsRef.current / 1000);
      recorder.pause();
      setPhaseImmediate('paused');
    } else if (recorder.state === 'paused' && typeof recorder.resume === 'function') {
      activeSliceStartRef.current = Date.now();
      recorder.resume();
      setPhaseImmediate('recording');
    }
  }, [setPhaseImmediate]);

  // Keyboard shortcuts during countdown, recording, and paused states
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (phaseRef.current === 'recording' || phaseRef.current === 'paused') {
        if (event.code === 'Space' || event.key.toLowerCase() === 'p') {
          event.preventDefault();
          pauseOrResumeRecording();
        } else if (event.key.toLowerCase() === 's' || event.key === 'Escape') {
          event.preventDefault();
          stopRecording();
        }
      } else if (phaseRef.current === 'countdown' && event.key === 'Escape') {
        event.preventDefault();
        stopRecording();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pauseOrResumeRecording, stopRecording]);

  const beginMediaRecorderCapture = useCallback(
    async (displayStream: MediaStream, micStream: MediaStream | null) => {
      const displayVideoTrack = displayStream.getVideoTracks()[0];
      const trackSettings = displayVideoTrack?.getSettings?.() ?? {};
      const srcWidth =
        trackSettings.width && trackSettings.width > 0 ? trackSettings.width : 1280;
      const srcHeight =
        trackSettings.height && trackSettings.height > 0 ? trackSettings.height : 720;
      // Ensure even video dimensions
      const width = Math.max(320, Math.floor(srcWidth / 2) * 2);
      const height = Math.max(180, Math.floor(srcHeight / 2) * 2);
      captureSizeRef.current = { width, height };

      // Prepare mixed or single audio tracks
      const pipeline = await createMixedAudioPipeline(
        systemAudioEnabled ? displayStream : null,
        micStream,
      );
      audioPipelineRef.current = pipeline;

      const hasSystemAudioTrack = systemAudioEnabled && displayStream.getAudioTracks().length > 0;
      const hasMicTrack = Boolean(micStream && micStream.getAudioTracks().length > 0);
      const summaryParts: string[] = [];
      if (hasMicTrack) summaryParts.push('Microphone');
      if (hasSystemAudioTrack) summaryParts.push('System Audio');
      setActiveAudioSummary(summaryParts.length > 0 ? summaryParts.join(' + ') : 'Video only (Muted)');

      if (systemAudioEnabled && !hasSystemAudioTrack) {
        setWarningMsg((prev) =>
          prev
            ? prev
            : 'No system/tab audio track was shared by the browser. Continuing with available audio.',
        );
      }

      const outputTracks: MediaStreamTrack[] = [];
      const useWebcamComposite = Boolean(
        webcamConfigRef.current.enabled &&
          webcamStreamRef.current &&
          webcamStreamRef.current.getVideoTracks().length > 0 &&
          capabilities.hasCanvasCaptureStream,
      );

      if (useWebcamComposite && liveCanvasRef.current) {
        const canvas = liveCanvasRef.current;
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Could not initialize 2D canvas context for webcam overlay compositing.');
        }

        const screenVid = document.createElement('video');
        screenVid.muted = true;
        screenVid.playsInline = true;
        screenVid.srcObject = displayStream;
        screenVideoElRef.current = screenVid;

        const camVid = document.createElement('video');
        camVid.muted = true;
        camVid.playsInline = true;
        camVid.srcObject = webcamStreamRef.current;
        webcamVideoElRef.current = camVid;

        await Promise.all([
          screenVid.play().catch(() => {}),
          camVid.play().catch(() => {}),
        ]);

        const paintFrame = () => {
          if (phaseRef.current === 'paused') return;
          drawCompositedFrame(ctx, width, height, screenVid, camVid, webcamConfigRef.current);
        };

        paintFrame();
        const rafTick = () => {
          paintFrame();
          drawRafRef.current = requestAnimationFrame(rafTick);
        };
        drawRafRef.current = requestAnimationFrame(rafTick);
        // Background-tab fallback ticker (rAF throttles when recording another window/tab)
        drawFallbackIntervalRef.current = window.setInterval(paintFrame, 34);

        const cStream = canvas.captureStream(30);
        canvasStreamRef.current = cStream;
        outputTracks.push(...cStream.getVideoTracks());
      } else if (displayVideoTrack) {
        outputTracks.push(displayVideoTrack);
      }

      if (pipeline.audioTracks.length > 0) {
        outputTracks.push(...pipeline.audioTracks);
      }

      const combinedStream = new MediaStream(outputTracks);
      const mimeSelection = pickBestRecordingMimeType(pipeline.audioTracks.length > 0);
      selectedMimeRef.current = mimeSelection;
      recordedChunksRef.current = [];
      setLiveBytes(0);

      let recorder: MediaRecorder;
      try {
        recorder = mimeSelection
          ? new MediaRecorder(combinedStream, {
              mimeType: mimeSelection.mimeType,
              videoBitsPerSecond: 2_800_000,
              audioBitsPerSecond: pipeline.audioTracks.length > 0 ? 128_000 : undefined,
            })
          : new MediaRecorder(combinedStream);
      } catch {
        // Retry with default browser MediaRecorder options if codec options fail
        recorder = new MediaRecorder(combinedStream);
      }

      mediaRecorderRef.current = recorder;
      setActiveCodecLabel(mimeSelection?.label ?? (recorder.mimeType || 'Browser Default Video'));

      accumulatedMsRef.current = 0;
      activeSliceStartRef.current = Date.now();
      setElapsedSec(0);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
          const total = recordedChunksRef.current.reduce((acc, b) => acc + b.size, 0);
          setLiveBytes(total);
        }
      };

      recorder.onerror = () => {
        setErrorMsg('Browser MediaRecorder encountered an encoding error during capture.');
        releaseCaptureResources();
        setPhase('idle');
      };

      recorder.onstop = () => {
        const finalElapsedMs =
          phaseRef.current === 'recording'
            ? accumulatedMsRef.current + Math.max(0, Date.now() - activeSliceStartRef.current)
            : accumulatedMsRef.current;
        const durationSec = Math.max(0.2, Number((finalElapsedMs / 1000).toFixed(2)));

        const resolvedMime =
          selectedMimeRef.current?.mimeType ||
          recorder.mimeType ||
          'video/webm';
        const isMp4 = resolvedMime.toLowerCase().includes('mp4');
        const extension: '.webm' | '.mp4' = isMp4 ? '.mp4' : '.webm';

        const blob = new Blob(recordedChunksRef.current, { type: resolvedMime });
        recordedChunksRef.current = [];

        // Immediately release screen, mic, webcam, canvas, and Web Audio resources
        releaseCaptureResources();
        mediaRecorderRef.current = null;

        if (blob.size === 0) {
          setErrorMsg('The recording finished with 0 bytes of data. Try recording for at least 1 second.');
          setPhase('idle');
          return;
        }

        urlManager.revokeAll();
        const url = urlManager.create(blob);
        const stem = buildDefaultRecordingStem();
        setFileNameStem(stem);

        const clip: RecordedClipState = {
          blob,
          url,
          mimeType: resolvedMime,
          extension,
          label: selectedMimeRef.current?.label ?? (isMp4 ? 'MP4' : 'WebM'),
          durationSec,
          width: captureSizeRef.current.width,
          height: captureSizeRef.current.height,
          sizeBytes: blob.size,
          hasAudio: pipeline.audioTracks.length > 0,
        };

        setOriginalClip(clip);
        setTrimmedClip(null);
        setTrimStartSec(0);
        setTrimEndSec(durationSec);
        setPreviewCurrentTime(0);
        setIsPlayingPreview(false);
        setTrimPreviewActive(false);
        setPhase('review');

        showToast({
          title: 'Recording ready',
          description: `${formatRecordingClock(durationSec)} captured (${formatFileSize(blob.size)}) locally in your browser.`,
          variant: 'success',
        });
      };

      elapsedTimerRef.current = window.setInterval(() => {
        if (phaseRef.current === 'recording') {
          const totalMs = accumulatedMsRef.current + Math.max(0, Date.now() - activeSliceStartRef.current);
          setElapsedSec(totalMs / 1000);
        }
      }, 200);

      setPhaseImmediate('recording');
      recorder.start(250);
    },
    [
      capabilities.hasCanvasCaptureStream,
      releaseCaptureResources,
      setPhaseImmediate,
      showToast,
      systemAudioEnabled,
      urlManager,
    ],
  );

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setWarningMsg(null);

    if (!canRecord) {
      setErrorMsg('Screen recording (getDisplayMedia + MediaRecorder) is unavailable in this browser.');
      return;
    }

    // 1. Trigger browser native screen/window/tab capture directly in user gesture
    let displayStream: MediaStream;
    try {
      const constraints = buildDisplayMediaConstraints({
        systemAudio: systemAudioEnabled,
        displaySurface,
      });
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia(constraints);
      } catch (constraintErr) {
        // Retry with simplest compatible constraints if displaySurface constraint is unsupported
        if (
          constraintErr instanceof Error &&
          (constraintErr.name === 'TypeError' || constraintErr.name === 'OverconstrainedError')
        ) {
          displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: systemAudioEnabled,
          });
        } else {
          throw constraintErr;
        }
      }
    } catch (err) {
      setErrorMsg(mapMediaCaptureError(err, 'screen'));
      return;
    }

    displayStreamRef.current = displayStream;

    // Auto-stop if user clicks the browser's built-in "Stop sharing" button
    const displayVideoTrack = displayStream.getVideoTracks()[0];
    if (displayVideoTrack) {
      displayVideoTrack.addEventListener(
        'ended',
        () => {
          if (
            phaseRef.current === 'countdown' ||
            phaseRef.current === 'recording' ||
            phaseRef.current === 'paused'
          ) {
            stopRecording();
          }
        },
        { once: true },
      );
    }

    // 2. Capture optional microphone track cleanly with graceful degradation
    let micStream: MediaStream | null = null;
    if (micEnabled) {
      if (capabilities.hasUserMedia) {
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: selectedMicId ? { deviceId: { exact: selectedMicId } } : true,
            video: false,
          });
          micStreamRef.current = micStream;
          void refreshAudioDevices();
        } catch (micErr) {
          setWarningMsg(mapMediaCaptureError(micErr, 'microphone'));
        }
      } else {
        setWarningMsg('Microphone capture is unsupported in this browser; continuing without mic audio.');
      }
    }

    // 3. Run countdown (if > 0) or begin MediaRecorder immediately
    if (countdownSeconds > 0) {
      let remaining = countdownSeconds;
      setCountdownRemaining(remaining);
      setPhase('countdown');

      countdownTimerRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          if (countdownTimerRef.current !== null) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setCountdownRemaining(0);
          void beginMediaRecorderCapture(displayStream, micStream).catch((startErr) => {
            setErrorMsg(
              startErr instanceof Error ? startErr.message : 'Failed to start MediaRecorder.',
            );
            releaseCaptureResources();
            setPhase('idle');
          });
        } else {
          setCountdownRemaining(remaining);
        }
      }, 1000);
    } else {
      try {
        await beginMediaRecorderCapture(displayStream, micStream);
      } catch (startErr) {
        setErrorMsg(startErr instanceof Error ? startErr.message : 'Failed to start MediaRecorder.');
        releaseCaptureResources();
        setPhase('idle');
      }
    }
  };

  // Drag-to-move PiP overlay on live canvas during recording or setup stage
  const handleCanvasPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!webcamConfig.enabled || !liveCanvasRef.current) return;
    const canvas = liveCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;

    const pipRect = calculatePipRectangle(
      canvas.width,
      canvas.height,
      16 / 9,
      webcamConfigRef.current,
    );

    if (
      px >= pipRect.x &&
      px <= pipRect.x + pipRect.width &&
      py >= pipRect.y &&
      py <= pipRect.y + pipRect.height
    ) {
      dragStateRef.current = {
        dragging: true,
        offsetX: px - pipRect.x,
        offsetY: py - pipRect.y,
      };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }
  };

  const handleCanvasPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!dragStateRef.current.dragging || !liveCanvasRef.current) return;
    const canvas = liveCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const px = (event.clientX - rect.left) * scaleX - dragStateRef.current.offsetX;
    const py = (event.clientY - rect.top) * scaleY - dragStateRef.current.offsetY;

    setWebcamConfig((prev) => ({
      ...prev,
      customPosition: {
        xRatio: Math.max(0, Math.min(0.9, px / Math.max(1, canvas.width))),
        yRatio: Math.max(0, Math.min(0.9, py / Math.max(1, canvas.height))),
      },
    }));
  };

  const handleCanvasPointerUp = () => {
    dragStateRef.current.dragging = false;
  };

  // Review playback & trim handlers
  const handleTogglePreviewPlay = () => {
    const vid = reviewVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      setTrimPreviewActive(false);
      void vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  };

  const trimValidation = useMemo(() => {
    if (!originalClip) {
      return { valid: false, segmentDuration: 0, error: '' };
    }
    return validateTrimRange(trimStartSec, trimEndSec, originalClip.durationSec, {
      minSegmentSec: 0.2,
    });
  }, [originalClip, trimEndSec, trimStartSec]);

  const handlePreviewTrimSegment = () => {
    if (!reviewVideoRef.current || !originalClip || !trimValidation.valid) return;
    if (trimmedClip) {
      // Switch player temporarily back if previewing full clip trims
      setTrimmedClip(null);
    }
    const vid = reviewVideoRef.current;
    setTrimPreviewActive(true);
    vid.currentTime = trimStartSec;
    void vid.play().catch(() => {});
  };

  const handleExportTrimmedClip = async () => {
    if (!originalClip || !trimValidation.valid) return;
    const exportFormat = selectedMimeRef.current?.exportFormat ?? capabilities.bestMime?.exportFormat;
    if (!exportFormat) {
      setErrorMsg('Browser MediaRecorder video export format is not supported for trimming.');
      return;
    }

    const abortController = new AbortController();
    trimAbortRef.current = abortController;
    setTrimBusy(true);
    setErrorMsg(null);
    setTrimProgress({ percent: 5, message: 'Preparing trimmed segment...' });

    try {
      const sourceFile = new File(
        [originalClip.blob],
        sanitizeRecordingFilename(fileNameStem, originalClip.extension),
        { type: originalClip.mimeType },
      );

      const vid = reviewVideoRef.current;
      const metaWidth = vid?.videoWidth && vid.videoWidth > 0 ? vid.videoWidth : originalClip.width;
      const metaHeight = vid?.videoHeight && vid.videoHeight > 0 ? vid.videoHeight : originalClip.height;

      const reencoded = await reencodeVideoSegment(
        sourceFile,
        {
          width: metaWidth,
          height: metaHeight,
          duration: originalClip.durationSec,
          sizeBytes: originalClip.sizeBytes,
          fileName: sourceFile.name,
          mimeType: originalClip.mimeType,
        },
        {
          startSec: trimStartSec,
          endSec: trimEndSec,
          videoBitsPerSecond: 2_800_000,
          preserveAudio: originalClip.hasAudio,
          format: exportFormat,
          suffix: 'trimmed',
          signal: abortController.signal,
          onProgress: (percent, message) => setTrimProgress({ percent, message }),
        },
      );

      const url = urlManager.create(reencoded.blob);
      const isMp4 = reencoded.mimeType.toLowerCase().includes('mp4');
      setTrimmedClip({
        blob: reencoded.blob,
        url,
        mimeType: reencoded.mimeType,
        extension: isMp4 ? '.mp4' : '.webm',
        label: exportFormat.label,
        durationSec: reencoded.durationSeconds,
        width: reencoded.width,
        height: reencoded.height,
        sizeBytes: reencoded.sizeBytes,
        hasAudio: reencoded.audioIncluded,
        isTrimmed: true,
        note: reencoded.note,
      });
      setIsPlayingPreview(false);
      setPreviewCurrentTime(0);

      showToast({
        title: 'Trimmed clip ready',
        description: `Trimmed segment (${formatMediaTime(reencoded.durationSeconds)}) is ready to preview and download.`,
        variant: 'success',
      });
    } catch (err) {
      if (!abortController.signal.aborted) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to trim recording.');
      }
    } finally {
      trimAbortRef.current = null;
      setTrimBusy(false);
    }
  };

  const handleDownloadRecording = () => {
    if (!activeClip) return;
    const downloadName = sanitizeRecordingFilename(
      activeClip.isTrimmed ? `${fileNameStem}-trimmed` : fileNameStem,
      activeClip.extension,
    );
    downloadBlob(activeClip.blob, downloadName);
    showToast({
      title: 'Download started',
      description: `Saved ${downloadName} (${formatFileSize(activeClip.sizeBytes)}).`,
      variant: 'success',
    });
  };

  const handleDiscardAndRecordAgain = () => {
    trimAbortRef.current?.abort();
    releaseCaptureResources();
    urlManager.revokeAll();
    setOriginalClip(null);
    setTrimmedClip(null);
    setElapsedSec(0);
    setLiveBytes(0);
    setPreviewCurrentTime(0);
    setIsPlayingPreview(false);
    setTrimPreviewActive(false);
    setErrorMsg(null);
    setWarningMsg(null);
    setFileNameStem(buildDefaultRecordingStem());
    setPhase('idle');
  };

  const resolvedDownloadName = activeClip
    ? sanitizeRecordingFilename(
        activeClip.isTrimmed ? `${fileNameStem}-trimmed` : fileNameStem,
        activeClip.extension,
      )
    : '';

  return (
    <ToolWorkspace tool={tool} hideResetButton onReset={handleDiscardAndRecordAgain}>
      <div className="space-y-5">
        {/* Privacy & Capability Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          <div className="flex items-center gap-2 font-medium">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>
              100% browser-local recording. Video, microphone, and camera streams never leave your device.
            </span>
          </div>
          {capabilities.bestMime && (
            <span className="rounded-md border border-emerald-300/70 bg-white/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300">
              {capabilities.bestMime.label}
            </span>
          )}
        </div>

        {errorMsg && <DevErrorBanner message={errorMsg} />}

        {warningMsg && (
          <div
            role="status"
            className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
          >
            {warningMsg}
          </div>
        )}

        {!canRecord && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200"
          >
            <p className="font-semibold">Screen recording is not supported in this browser environment.</p>
            <p className="mt-1 text-xs leading-relaxed">
              {!capabilities.isSecureContext
                ? 'Screen capture requires HTTPS or localhost.'
                : 'Your browser does not expose navigator.mediaDevices.getDisplayMedia() or MediaRecorder (common on some mobile browsers). Use a desktop Chromium, Firefox, or Safari browser.'}
            </p>
          </div>
        )}

        {/* Hidden canvas mount for compositing even while transitioning into recording */}
        <canvas
          ref={liveCanvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          onPointerCancel={handleCanvasPointerUp}
          aria-label="Live composited screen and webcam recording preview"
          className={
            (phase === 'recording' || phase === 'paused') && webcamConfig.enabled
              ? 'block max-h-[460px] w-full cursor-move rounded-xl border border-slate-200 bg-slate-950 object-contain dark:border-slate-800'
              : 'hidden'
          }
        />

        {/* PHASE 1: SETUP WORKSPACE */}
        {phase === 'idle' && canRecord && (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Left / Main Capture Settings */}
            <div className="space-y-4 lg:col-span-7">
              {/* Screen Source & Countdown Card */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  1. Screen &amp; Countdown Setup
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Your browser&apos;s native screen-share dialog lets you select Entire Screen, Window, or Browser Tab.
                </p>

                <div className="mt-4">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Preferred Capture Target
                  </span>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { id: 'any', label: 'Any Source' },
                        { id: 'monitor', label: 'Entire Screen' },
                        { id: 'window', label: 'Window' },
                        { id: 'browser', label: 'Browser Tab' },
                      ] as Array<{ id: DisplaySurfaceHint; label: string }>
                    ).map((opt) => {
                      const active = displaySurface === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setDisplaySurface(opt.id)}
                          aria-pressed={active}
                          className={`min-h-11 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4">
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Start Countdown
                  </span>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {COUNTDOWN_OPTIONS.map((sec) => {
                      const active = countdownSeconds === sec;
                      return (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => setCountdownSeconds(sec)}
                          aria-pressed={active}
                          className={`min-h-11 rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {sec === 0 ? 'Off' : `${sec}s`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Audio Setup Card */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  2. Audio Capture
                </h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setMicEnabled((v) => !v)}
                    aria-pressed={micEnabled}
                    className={`flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                      micEnabled
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {micEnabled ? (
                        <Mic className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      ) : (
                        <MicOff className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      )}
                      Microphone
                    </span>
                    <span>{micEnabled ? 'On' : 'Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSystemAudioEnabled((v) => !v)}
                    aria-pressed={systemAudioEnabled}
                    className={`flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                      systemAudioEnabled
                        ? 'border-indigo-600 bg-indigo-50 text-indigo-800 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {systemAudioEnabled ? (
                        <Volume2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                      ) : (
                        <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
                      )}
                      System / Tab Audio
                    </span>
                    <span>{systemAudioEnabled ? 'On' : 'Off'}</span>
                  </button>
                </div>

                {micEnabled && (
                  <div className="mt-3 flex flex-wrap items-end gap-2">
                    <div className="min-w-[200px] flex-1">
                      <label
                        htmlFor="mic-device-select"
                        className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                      >
                        Microphone Input Device
                      </label>
                      <select
                        id="mic-device-select"
                        value={selectedMicId}
                        onChange={(e) => setSelectedMicId(e.target.value)}
                        className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                      >
                        {audioDevices.length === 0 ? (
                          <option value="">Default System Microphone</option>
                        ) : (
                          audioDevices.map((dev) => (
                            <option key={dev.deviceId} value={dev.deviceId}>
                              {dev.label}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() => void refreshAudioDevices()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      title="Refresh audio input devices"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Refresh
                    </button>
                  </div>
                )}
              </section>
            </div>

            {/* Right Column: Webcam PiP Overlay & Start CTA */}
            <div className="space-y-4 lg:col-span-5">
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      3. Webcam Overlay (PiP)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Composited directly into the recorded video.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleToggleWebcam()}
                    aria-pressed={webcamConfig.enabled}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      webcamConfig.enabled
                        ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    {webcamConfig.enabled ? (
                      <>
                        <Camera className="h-4 w-4" aria-hidden="true" />
                        Webcam On
                      </>
                    ) : (
                      <>
                        <CameraOff className="h-4 w-4" aria-hidden="true" />
                        Enable Webcam
                      </>
                    )}
                  </button>
                </div>

                {webcamConfig.enabled ? (
                  <div className="mt-4 space-y-4">
                    {/* Interactive Screen + Webcam Placement Mock Stage */}
                    <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-900 dark:border-slate-700">
                      <div className="flex h-full w-full items-center justify-center text-[11px] font-medium text-slate-400">
                        <span className="flex items-center gap-1.5">
                          <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                          Screen Canvas Preview
                        </span>
                      </div>

                      {(() => {
                        const previewRect = calculatePipRectangle(320, 180, 16 / 9, webcamConfig);
                        const leftPct = (previewRect.x / 320) * 100;
                        const topPct = (previewRect.y / 180) * 100;
                        const widthPct = (previewRect.width / 320) * 100;
                        const heightPct = (previewRect.height / 180) * 100;
                        return (
                          <div
                            style={{
                              left: `${leftPct}%`,
                              top: `${topPct}%`,
                              width: `${widthPct}%`,
                              height: `${heightPct}%`,
                            }}
                            className={`absolute overflow-hidden border-2 border-white bg-slate-800 shadow-lg ${
                              webcamConfig.shape === 'circle' ? 'rounded-full' : 'rounded-lg'
                            }`}
                          >
                            <video
                              ref={webcamSetupPreviewRef}
                              muted
                              playsInline
                              autoPlay
                              aria-label="Webcam overlay preview"
                              className="h-full w-full -scale-x-100 object-cover"
                            />
                          </div>
                        );
                      })()}
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Corner Position
                      </span>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        {CORNER_OPTIONS.map((corner) => {
                          const active =
                            !webcamConfig.customPosition && webcamConfig.corner === corner.id;
                          return (
                            <button
                              key={corner.id}
                              type="button"
                              onClick={() =>
                                setWebcamConfig((prev) => ({
                                  ...prev,
                                  corner: corner.id,
                                  customPosition: null,
                                }))
                              }
                              aria-pressed={active}
                              className={`min-h-11 rounded-lg border px-2.5 text-xs font-medium ${
                                active
                                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                              }`}
                            >
                              {corner.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Overlay Size ({Math.round(webcamConfig.sizeFraction * 100)}%)
                        </span>
                        <div className="mt-1.5 flex gap-1.5">
                          {SIZE_PRESETS.map((preset) => {
                            const active = Math.abs(webcamConfig.sizeFraction - preset.fraction) < 0.02;
                            return (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() =>
                                  setWebcamConfig((prev) => ({
                                    ...prev,
                                    sizeFraction: preset.fraction,
                                  }))
                                }
                                aria-pressed={active}
                                className={`min-h-11 flex-1 rounded-lg border px-2 text-xs font-medium ${
                                  active
                                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                }`}
                              >
                                {preset.label}
                              </button>
                            );
                          })}
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={35}
                          step={1}
                          aria-label="Webcam overlay size percentage"
                          value={Math.round(webcamConfig.sizeFraction * 100)}
                          onChange={(e) =>
                            setWebcamConfig((prev) => ({
                              ...prev,
                              sizeFraction: Number(e.target.value) / 100,
                            }))
                          }
                          className="mt-2 w-full accent-indigo-600"
                        />
                      </div>

                      <div>
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Shape
                        </span>
                        <div className="mt-1.5 flex gap-1.5">
                          {(
                            [
                              { id: 'rounded', label: 'Rounded' },
                              { id: 'circle', label: 'Circle' },
                            ] as Array<{ id: WebcamOverlayShape; label: string }>
                          ).map((shapeOpt) => {
                            const active = webcamConfig.shape === shapeOpt.id;
                            return (
                              <button
                                key={shapeOpt.id}
                                type="button"
                                onClick={() =>
                                  setWebcamConfig((prev) => ({ ...prev, shape: shapeOpt.id }))
                                }
                                aria-pressed={active}
                                className={`min-h-11 flex-1 rounded-lg border px-2 text-xs font-medium ${
                                  active
                                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/60 dark:text-indigo-200'
                                    : 'border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                                }`}
                              >
                                {shapeOpt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="mt-3 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                    Camera permission is only requested when you turn on the webcam overlay. You can drag the overlay or switch corners live while recording.
                  </p>
                )}
              </section>

              <button
                type="button"
                onClick={() => void handleStartRecording()}
                className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              >
                <MonitorUp className="h-4 w-4" aria-hidden="true" />
                Start Recording
              </button>

              <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
                Shortcuts while recording: <kbd className="rounded border px-1 font-mono">Space</kbd> /{' '}
                <kbd className="rounded border px-1 font-mono">P</kbd> pause,{' '}
                <kbd className="rounded border px-1 font-mono">S</kbd> /{' '}
                <kbd className="rounded border px-1 font-mono">Esc</kbd> stop.
              </p>
            </div>
          </div>
        )}

        {/* PHASE 2: COUNTDOWN OR ACTIVE RECORDING COCKPIT */}
        {(phase === 'countdown' || phase === 'recording' || phase === 'paused') && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900/75">
            {phase === 'countdown' ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Recording starts in
                </p>
                <div
                  aria-live="polite"
                  className="mt-3 font-mono text-6xl font-bold text-slate-900 tabular-nums dark:text-white"
                >
                  {countdownRemaining}
                </div>
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  Switch to your target window or tab now.
                </p>
                <button
                  type="button"
                  onClick={stopRecording}
                  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel Countdown
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      role="status"
                      aria-live="polite"
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                        phase === 'recording'
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                      }`}
                    >
                      <Circle
                        className={`h-2.5 w-2.5 fill-current ${
                          phase === 'recording' ? 'animate-pulse text-rose-600' : 'text-amber-600'
                        }`}
                        aria-hidden="true"
                      />
                      {phase === 'recording' ? 'Recording' : 'Paused'}
                    </span>

                    <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-white">
                      {formatRecordingClock(elapsedSec)}
                    </span>

                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span>{activeCodecLabel}</span>
                      <span className="mx-1.5">·</span>
                      <span>{activeAudioSummary}</span>
                      {liveBytes > 0 && (
                        <>
                          <span className="mx-1.5">·</span>
                          <span className="tabular-nums">{formatFileSize(liveBytes)}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={pauseOrResumeRecording}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {phase === 'recording' ? (
                        <>
                          <Pause className="h-4 w-4" aria-hidden="true" />
                          Pause Recording
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" aria-hidden="true" />
                          Resume Recording
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={stopRecording}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                      Stop Recording
                    </button>
                  </div>
                </div>

                {/* Live monitor when webcam overlay is disabled */}
                {!webcamConfig.enabled && (
                  <video
                    ref={liveVideoMonitorRef}
                    muted
                    playsInline
                    autoPlay
                    aria-label="Live screen capture monitor"
                    className="max-h-[420px] w-full rounded-xl border border-slate-200 bg-slate-950 object-contain dark:border-slate-800"
                  />
                )}

                {webcamConfig.enabled && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Drag the webcam bubble directly on the preview above to reposition it live, or snap to a corner:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {CORNER_OPTIONS.map((corner) => (
                        <button
                          key={corner.id}
                          type="button"
                          onClick={() =>
                            setWebcamConfig((prev) => ({
                              ...prev,
                              corner: corner.id,
                              customPosition: null,
                            }))
                          }
                          className="min-h-11 rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          {corner.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* PHASE 3: RECORDING PREVIEW, RENAME, TRIM & DOWNLOAD */}
        {phase === 'review' && activeClip && (
          <div className="space-y-5">
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Video Preview Player */}
              <div className="space-y-3 lg:col-span-7">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-800">
                  <video
                    ref={reviewVideoRef}
                    src={activeClip.url}
                    controls
                    playsInline
                    onPlay={() => setIsPlayingPreview(true)}
                    onPause={() => {
                      setIsPlayingPreview(false);
                      setTrimPreviewActive(false);
                    }}
                    onEnded={() => {
                      setIsPlayingPreview(false);
                      setTrimPreviewActive(false);
                    }}
                    onTimeUpdate={(e) => {
                      const t = e.currentTarget.currentTime;
                      setPreviewCurrentTime(t);
                      if (trimPreviewActive && t >= trimEndSec) {
                        e.currentTarget.pause();
                        setTrimPreviewActive(false);
                      }
                    }}
                    className="max-h-[420px] w-full object-contain"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleTogglePreviewPlay}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {isPlayingPreview ? (
                        <>
                          <Pause className="h-4 w-4" aria-hidden="true" />
                          Pause Preview
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4" aria-hidden="true" />
                          Play Preview
                        </>
                      )}
                    </button>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-300">
                      {formatMediaTime(previewCurrentTime)} / {formatMediaTime(activeClip.durationSec)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                    <span>{activeClip.label}</span>
                    <span>·</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatFileSize(activeClip.sizeBytes)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Export & Rename Card */}
              <div className="space-y-4 lg:col-span-5">
                <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Export Recording
                    </h2>
                    {activeClip.isTrimmed && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Trimmed Clip
                      </span>
                    )}
                  </div>

                  <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-950/50">
                    <div>
                      <dt className="text-[11px] text-slate-500 dark:text-slate-400">Duration</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                        {formatRecordingClock(activeClip.durationSec)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-500 dark:text-slate-400">Size</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-900 tabular-nums dark:text-white">
                        {formatFileSize(activeClip.sizeBytes)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-500 dark:text-slate-400">Format</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-900 uppercase dark:text-white">
                        {activeClip.extension.replace('.', '')}
                      </dd>
                    </div>
                  </dl>

                  {activeClip.note && (
                    <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">{activeClip.note}</p>
                  )}

                  <div className="mt-4">
                    <label
                      htmlFor="recording-filename-input"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Download Filename
                    </label>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <input
                        id="recording-filename-input"
                        type="text"
                        value={fileNameStem}
                        onChange={(e) => setFileNameStem(e.target.value)}
                        placeholder="screen-recording"
                        className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      />
                      <span className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 font-mono text-xs font-semibold text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {activeClip.extension}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                      Output: {resolvedDownloadName}
                    </p>
                  </div>

                  <div className="mt-4 space-y-2.5">
                    <button
                      type="button"
                      onClick={handleDownloadRecording}
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      Download Recording
                    </button>

                    {trimmedClip && (
                      <button
                        type="button"
                        onClick={() => {
                          setTrimmedClip(null);
                          setPreviewCurrentTime(0);
                          setIsPlayingPreview(false);
                        }}
                        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        Revert to Full Original Recording
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleDiscardAndRecordAgain}
                      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50/70 px-4 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      Discard &amp; Record Again
                    </button>
                  </div>
                </section>
              </div>
            </div>

            {/* Lightweight Browser-Local Trim Section */}
            {originalClip && (
              <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Scissors className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Trim Beginning / Ending (Optional)
                    </h2>
                  </div>
                  <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    Selected: {formatMediaTime(Math.max(0, trimEndSec - trimStartSec))}
                  </span>
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="trim-start-input"
                      className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      <span>Start Time (seconds)</span>
                      <span className="font-mono tabular-nums">{formatMediaTime(trimStartSec)}</span>
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.5, originalClip.durationSec - 0.4)}
                      step={0.1}
                      aria-label="Trim start slider"
                      value={trimStartSec}
                      onChange={(e) => setTrimStartSec(Number(e.target.value))}
                      className="mt-2 w-full accent-indigo-600"
                    />
                    <input
                      id="trim-start-input"
                      type="number"
                      min={0}
                      max={Math.max(0.5, originalClip.durationSec)}
                      step={0.1}
                      value={Number(trimStartSec.toFixed(1))}
                      onChange={(e) => setTrimStartSec(Number(e.target.value) || 0)}
                      className="mt-2 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="trim-end-input"
                      className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      <span>End Time (seconds)</span>
                      <span className="font-mono tabular-nums">{formatMediaTime(trimEndSec)}</span>
                    </label>
                    <input
                      type="range"
                      min={0.4}
                      max={originalClip.durationSec}
                      step={0.1}
                      aria-label="Trim end slider"
                      value={trimEndSec}
                      onChange={(e) => setTrimEndSec(Number(e.target.value))}
                      className="mt-2 w-full accent-indigo-600"
                    />
                    <input
                      id="trim-end-input"
                      type="number"
                      min={0.4}
                      max={originalClip.durationSec}
                      step={0.1}
                      value={Number(trimEndSec.toFixed(1))}
                      onChange={(e) => setTrimEndSec(Number(e.target.value) || 0)}
                      className="mt-2 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </div>
                </div>

                {!trimValidation.valid && trimValidation.error && (
                  <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {trimValidation.error}
                  </p>
                )}

                {trimBusy && (
                  <div className="mt-4">
                    <MediaProgressBar
                      percent={trimProgress.percent}
                      message={trimProgress.message}
                      onCancel={() => trimAbortRef.current?.abort()}
                    />
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!trimValidation.valid || trimBusy}
                    onClick={handlePreviewTrimSegment}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Play className="h-4 w-4" aria-hidden="true" />
                    Preview Trimmed Segment
                  </button>

                  <button
                    type="button"
                    disabled={!trimValidation.valid || trimBusy || !capabilities.hasCanvasCaptureStream}
                    onClick={() => void handleExportTrimmedClip()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                  >
                    <Film className="h-4 w-4" aria-hidden="true" />
                    Export Trimmed Video
                  </button>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </ToolWorkspace>
  );
}
