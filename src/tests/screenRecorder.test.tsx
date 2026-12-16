import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../hooks/useTheme';
import { ToastProvider } from '../hooks/useToast';
import { getToolBySlug } from '../registry/toolRegistry';
import { AppRoutes } from '../routes/AppRouter';
import {
  buildDisplayMediaConstraints,
  calculatePipRectangle,
  createMixedAudioPipeline,
  formatRecordingClock,
  mapMediaCaptureError,
  pickBestRecordingMimeType,
  sanitizeRecordingFilename,
} from '../services/media/screenRecorderService';
import * as videoEngine from '../services/media/videoEngineService';
import ScreenRecorderTool from '../tools/media/ScreenRecorderTool';

interface MockTrack {
  kind: 'video' | 'audio';
  id: string;
  stop: ReturnType<typeof vi.fn>;
  getSettings: () => { width?: number; height?: number };
  addEventListener: (ev: string, fn: () => void) => void;
  triggerEnded: () => void;
}

function createMockTrack(kind: 'video' | 'audio', id: string): MockTrack {
  const listeners = new Map<string, Array<() => void>>();
  return {
    kind,
    id,
    stop: vi.fn(),
    getSettings: () => (kind === 'video' ? { width: 1280, height: 720 } : {}),
    addEventListener: (ev: string, fn: () => void) => {
      const list = listeners.get(ev) ?? [];
      list.push(fn);
      listeners.set(ev, list);
    },
    triggerEnded: () => {
      for (const fn of listeners.get('ended') ?? []) {
        fn();
      }
    },
  };
}

function createMockMediaStream(tracks: MockTrack[]) {
  return {
    getTracks: () => tracks,
    getVideoTracks: () => tracks.filter((t) => t.kind === 'video'),
    getAudioTracks: () => tracks.filter((t) => t.kind === 'audio'),
  } as unknown as MediaStream;
}

function renderWithProviders(ui: React.ReactElement) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </ToastProvider>
    </ThemeProvider>,
  );
}

describe('Screen Recorder Service & Tool', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('registers /tools/screen-recorder in the Media Tools suite with the exact spec description', () => {
    const tool = getToolBySlug('screen-recorder');
    expect(tool).toBeDefined();
    expect(tool?.name).toBe('Screen Recorder');
    expect(tool?.category).toBe('media');
    expect(tool?.description).toBe(
      'Record your screen, browser tab, microphone and webcam directly in your browser. Preview and download your recordings privately.',
    );
  });

  it('selects best supported MIME type preferring WebM VP9/Opus over VP8/Opus over MP4 fallback', () => {
    const allSupported = pickBestRecordingMimeType(true, (m) => m.includes('webm'));
    expect(allSupported?.mimeType).toBe('video/webm;codecs=vp9,opus');
    expect(allSupported?.extension).toBe('.webm');

    const vp8Only = pickBestRecordingMimeType(true, (m) => m === 'video/webm;codecs=vp8,opus');
    expect(vp8Only?.mimeType).toBe('video/webm;codecs=vp8,opus');
    expect(vp8Only?.extension).toBe('.webm');

    const mp4Fallback = pickBestRecordingMimeType(true, (m) => m === 'video/mp4');
    expect(mp4Fallback?.mimeType).toBe('video/mp4');
    expect(mp4Fallback?.extension).toBe('.mp4');

    const noneSupported = pickBestRecordingMimeType(true, () => false);
    expect(noneSupported).toBeNull();
  });

  it('formats clocks, sanitizes download filenames, and computes clamped PiP geometry', () => {
    expect(formatRecordingClock(0)).toBe('00:00');
    expect(formatRecordingClock(75)).toBe('01:15');
    expect(formatRecordingClock(3661)).toBe('01:01:01');

    expect(sanitizeRecordingFilename('my demo clip.mp4', '.webm')).toBe('my-demo-clip.webm');
    expect(sanitizeRecordingFilename('  ', '.webm')).toBe('screen-recording.webm');

    const br = calculatePipRectangle(1280, 720, 16 / 9, {
      enabled: true,
      corner: 'bottom-right',
      sizeFraction: 0.2,
      shape: 'rounded',
    });
    expect(br.width).toBe(256);
    expect(br.height).toBe(144);
    expect(br.x).toBeGreaterThan(900);
    expect(br.y).toBeGreaterThan(500);

    const circle = calculatePipRectangle(1280, 720, 16 / 9, {
      enabled: true,
      corner: 'top-left',
      sizeFraction: 0.25,
      shape: 'circle',
    });
    expect(circle.width).toBe(320);
    expect(circle.height).toBe(320);
    expect(circle.borderRadius).toBe(160);
  });

  it('maps MediaCapture errors gracefully across screen, mic, and camera', () => {
    const denied = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    expect(mapMediaCaptureError(denied, 'screen')).toMatch(/permission was cancelled or denied/i);
    expect(mapMediaCaptureError(denied, 'microphone')).toMatch(/without microphone audio/i);
    expect(mapMediaCaptureError(denied, 'webcam')).toMatch(/Camera permission was denied/i);

    const constraints = buildDisplayMediaConstraints({
      systemAudio: true,
      displaySurface: 'browser',
    });
    expect(constraints.audio).toBe(true);
    expect((constraints.video as MediaTrackConstraints & { displaySurface?: string }).displaySurface).toBe(
      'browser',
    );
  });

  it('mixes display audio and microphone streams via Web Audio API and cleans up on stop', async () => {
    const displayAudio = createMockTrack('audio', 'sys-a');
    const micAudio = createMockTrack('audio', 'mic-a');
    const mixedOutTrack = createMockTrack('audio', 'mixed-a');

    const connectSpy = vi.fn();
    const disconnectSpy = vi.fn();
    const closeSpy = vi.fn().mockResolvedValue(undefined);

    vi.stubGlobal(
      'AudioContext',
      class MockAudioContext {
        state = 'running';
        resume = vi.fn().mockResolvedValue(undefined);
        close = closeSpy;
        createMediaStreamDestination = () => ({
          stream: createMockMediaStream([mixedOutTrack]),
        });
        createMediaStreamSource = () => ({
          connect: connectSpy,
          disconnect: disconnectSpy,
        });
        createGain = () => ({
          gain: { value: 1 },
          connect: connectSpy,
          disconnect: disconnectSpy,
        });
      },
    );

    vi.stubGlobal(
      'MediaStream',
      class MockStream {
        constructor(public tracks: MockTrack[] = []) {}
        getTracks() {
          return this.tracks;
        }
        getAudioTracks() {
          return this.tracks.filter((t) => t.kind === 'audio');
        }
        getVideoTracks() {
          return this.tracks.filter((t) => t.kind === 'video');
        }
      },
    );

    const pipeline = await createMixedAudioPipeline(
      createMockMediaStream([displayAudio]),
      createMockMediaStream([micAudio]),
    );

    expect(pipeline.usedWebAudioMixer).toBe(true);
    expect(pipeline.audioTracks).toHaveLength(1);
    expect(connectSpy).toHaveBeenCalled();

    pipeline.cleanup();
    expect(disconnectSpy).toHaveBeenCalled();
    expect(mixedOutTrack.stop).toHaveBeenCalled();
    expect(closeSpy).toHaveBeenCalled();
  });

  it('shows unsupported notice gracefully when getDisplayMedia is unavailable', () => {
    const tool = getToolBySlug('screen-recorder')!;
    Object.defineProperty(globalThis, 'isSecureContext', { value: true, configurable: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { enumerateDevices: vi.fn().mockResolvedValue([]) },
      configurable: true,
    });
    vi.stubGlobal('MediaRecorder', class {});

    renderWithProviders(<ScreenRecorderTool tool={tool} />);
    expect(
      screen.getByText(/Screen recording is not supported in this browser environment/i),
    ).toBeInTheDocument();
  });

  it('requests webcam only when toggled on, releases camera & stops cleanly when display track ends, and handles review + rename + trim', async () => {
    const tool = getToolBySlug('screen-recorder')!;
    const screenTrack = createMockTrack('video', 'screen-1');
    const sysAudioTrack = createMockTrack('audio', 'sys-1');
    const micTrack = createMockTrack('audio', 'mic-1');
    const camTrack = createMockTrack('video', 'cam-1');

    const getDisplayMediaMock = vi
      .fn()
      .mockResolvedValue(createMockMediaStream([screenTrack, sysAudioTrack]));
    const getUserMediaMock = vi.fn().mockImplementation(async (constraints: MediaStreamConstraints) => {
      if (constraints.video) {
        return createMockMediaStream([camTrack]);
      }
      return createMockMediaStream([micTrack]);
    });
    const enumerateDevicesMock = vi.fn().mockResolvedValue([
      { kind: 'audioinput', deviceId: 'mic-usb', label: 'Studio USB Mic' },
      { kind: 'audioinput', deviceId: 'mic-builtin', label: 'Built-in Microphone' },
    ]);

    Object.defineProperty(globalThis, 'isSecureContext', { value: true, configurable: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getDisplayMedia: getDisplayMediaMock,
        getUserMedia: getUserMediaMock,
        enumerateDevices: enumerateDevicesMock,
      },
      configurable: true,
    });

    const mockCanvasStreamTrack = createMockTrack('video', 'canvas-v');
    HTMLCanvasElement.prototype.captureStream = vi
      .fn()
      .mockReturnValue(createMockMediaStream([mockCanvasStreamTrack]));
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
      fillStyle: '',
      fillRect: vi.fn(),
      drawImage: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      clip: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
    });
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    HTMLMediaElement.prototype.pause = vi.fn();

    interface MockRecorderInstance {
      state: string;
      mimeType: string;
      ondataavailable: ((e: { data: Blob }) => void) | null;
      onstop: (() => void) | null;
      pause: () => void;
      resume: () => void;
      stop: () => void;
      start: () => void;
    }
    const recorderBox: { current: MockRecorderInstance | null } = { current: null };

    class MockMediaRecorder {
      static isTypeSupported = (m: string) => m.includes('webm');
      state = 'inactive';
      mimeType = 'video/webm;codecs=vp9,opus';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        recorderBox.current = this;
      }
      start = vi.fn(() => {
        this.state = 'recording';
        this.ondataavailable?.({ data: new Blob(['recorded-video-bytes'], { type: this.mimeType }) });
      });
      pause = vi.fn(() => {
        this.state = 'paused';
      });
      resume = vi.fn(() => {
        this.state = 'recording';
      });
      stop = vi.fn(() => {
        this.state = 'inactive';
        this.onstop?.();
      });
    }
    vi.stubGlobal('MediaRecorder', MockMediaRecorder);
    vi.stubGlobal(
      'MediaStream',
      class MockStream {
        constructor(public tracks: MockTrack[] = []) {}
        getTracks() {
          return this.tracks;
        }
        getAudioTracks() {
          return this.tracks.filter((t) => t.kind === 'audio');
        }
        getVideoTracks() {
          return this.tracks.filter((t) => t.kind === 'video');
        }
      },
    );
    URL.createObjectURL = vi.fn(() => 'blob:mock-recording');
    URL.revokeObjectURL = vi.fn();

    renderWithProviders(<ScreenRecorderTool tool={tool} />);

    const baseTime = 1_700_000_000_000;
    let fakeNow = baseTime;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);

    // Wait for audio device enumeration & verify camera was NOT requested upfront
    await waitFor(() => {
      expect(screen.getByRole('option', { name: 'Studio USB Mic' })).toBeInTheDocument();
    });
    expect(getUserMediaMock).not.toHaveBeenCalled();

    // Enable Webcam -> permission requested ONLY now
    fireEvent.click(screen.getByRole('button', { name: /Enable Webcam/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Webcam On/i })).toBeInTheDocument();
    });
    expect(getUserMediaMock).toHaveBeenCalledTimes(1);

    // Select 0s (Off) countdown for deterministic instant capture start
    fireEvent.click(screen.getByRole('button', { name: 'Off' }));

    // Start recording
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Start Recording/i }));
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Stop Recording/i })).toBeInTheDocument();
    });

    // Advance clock 1.2s while recording, then pause
    fakeNow += 1200;
    fireEvent.click(screen.getByRole('button', { name: /Pause Recording/i }));
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(recorderBox.current?.state).toBe('paused');

    // Time while paused should not accumulate; resume and advance another 1.3s
    fakeNow += 5000;
    fireEvent.click(screen.getByRole('button', { name: /Resume Recording/i }));
    expect(screen.getByText('Recording')).toBeInTheDocument();
    fakeNow += 1300;

    // Simulate browser native "Stop sharing" button ending display track
    await act(async () => {
      screenTrack.triggerEnded();
    });
    nowSpy.mockRestore();

    // Review view appears & webcam/screen/mic tracks were released
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Download Recording/i })).toBeInTheDocument();
    });
    expect(camTrack.stop).toHaveBeenCalled();
    expect(screenTrack.stop).toHaveBeenCalled();
    expect(micTrack.stop).toHaveBeenCalled();

    // Rename recording output filename
    const nameInput = screen.getByLabelText(/Download Filename/i);
    fireEvent.change(nameInput, { target: { value: 'Sprint Demo Walkthrough' } });
    expect(screen.getByText(/Output: Sprint-Demo-Walkthrough\.webm/i)).toBeInTheDocument();

    // Trim invocation delegates safely to reencodeVideoSegment
    const reencodeSpy = vi.spyOn(videoEngine, 'reencodeVideoSegment').mockResolvedValue({
      blob: new Blob(['trimmed-bytes'], { type: 'video/webm;codecs=vp9,opus' }),
      fileName: 'trimmed.webm',
      mimeType: 'video/webm;codecs=vp9,opus',
      width: 1280,
      height: 720,
      durationSeconds: 2.0,
      sizeBytes: 13,
      audioIncluded: true,
    });

    fireEvent.change(screen.getByLabelText(/Start Time/i), { target: { value: '0.5' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Export Trimmed Video/i }));
    });

    await waitFor(() => {
      expect(reencodeSpy).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/Trimmed Clip/i)).toBeInTheDocument();
    });

    // Discard & Record Again resets cleanly to idle
    fireEvent.click(screen.getByRole('button', { name: /Discard & Record Again/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start Recording/i })).toBeInTheDocument();
    });
  });

  it('handles screen sharing permission denial gracefully without entering recording state', async () => {
    const tool = getToolBySlug('screen-recorder')!;
    Object.defineProperty(globalThis, 'isSecureContext', { value: true, configurable: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getDisplayMedia: vi
          .fn()
          .mockRejectedValue(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })),
        getUserMedia: vi.fn(),
        enumerateDevices: vi.fn().mockResolvedValue([]),
      },
      configurable: true,
    });
    vi.stubGlobal('MediaRecorder', class {
      static isTypeSupported = () => true;
    });

    renderWithProviders(<ScreenRecorderTool tool={tool} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Start Recording/i }));
    });

    await waitFor(() => {
      expect(screen.getByText(/Screen sharing permission was cancelled or denied/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Start Recording/i })).toBeInTheDocument();
  });

  it('resolves /tools/screen-recorder route cleanly via AppRoutes', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { enumerateDevices: vi.fn().mockResolvedValue([]) },
      configurable: true,
    });
    render(
      <ThemeProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={['/tools/screen-recorder']}>
            <AppRoutes />
          </MemoryRouter>
        </ToastProvider>
      </ThemeProvider>,
    );
    await screen.findByRole('heading', { level: 1, name: /Screen Recorder/i });
  });
});
