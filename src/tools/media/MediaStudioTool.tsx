import {
  Archive,
  ArrowDown,
  ArrowUp,
  AudioLines,
  Download,
  FileAudio2,
  FileVideo2,
  Info,
  LoaderCircle,
  RotateCw,
  Scissors,
  SplitSquareHorizontal,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  AudioWaveformView,
  CollapsibleMediaPanel,
  VideoThumbnailTimeline,
} from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import { createZipFromOutputs, downloadBlob, formatFileSize } from '../../services/fileService';
import { computeWaveformPeaks, decodeAudioFile } from '../../services/media/audioEngineService';
import {
  detectMediaStudioCapabilities,
  MEDIA_STUDIO_OPERATIONS,
  runMediaStudioRequest,
  validateMediaStudioRequest,
  type MediaStudioKind,
  type MediaStudioOperation,
  type MediaStudioOptions,
  type MediaStudioResult,
} from '../../services/media/mediaStudioService';
import {
  extractVideoThumbnails,
  probeVideoMetadata,
  type VideoMetadata,
  type VideoTimelineThumbnail,
} from '../../services/media/videoEngineService';
import type { ProcessingProgress } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_FORMATS = ['mp4', 'webm', 'mov', 'mkv'];
const AUDIO_FORMATS = ['mp3', 'wav', 'flac', 'ogg', 'aac'];
const MEDIA_ACCEPT = 'audio/*,video/*,.mkv,.flac,.aac,.mov,.m4v,.m4a';

const inputClass =
  'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:border-orange-400 dark:focus:ring-orange-950';
const labelClass = 'mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300';

function isFormatSelectionNeeded(
  kind: MediaStudioKind,
  operation: MediaStudioOperation,
): boolean {
  return (
    (kind === 'video' &&
      [
        'convert',
        'compress',
        'trim',
        'split',
        'merge',
        'mute',
        'volume',
        'rotate',
        'flip',
        'speed',
        'extract-audio',
      ].includes(operation)) ||
    (kind === 'audio' &&
      ['convert', 'compress', 'trim', 'split', 'merge', 'volume', 'speed', 'fade'].includes(
        operation,
      ))
  );
}

function defaultFormat(kind: MediaStudioKind, operation: MediaStudioOperation): string {
  if (operation === 'extract-audio' || operation === 'to-mp3') return 'mp3';
  return kind === 'video' ? 'mp4' : 'mp3';
}

export default function MediaStudioTool({ tool }: ToolWorkspaceProps) {
  const [kind, setKind] = useState<MediaStudioKind>('video');
  const [operation, setOperation] = useState<MediaStudioOperation>('convert');
  const [files, setFiles] = useState<File[]>([]);
  const [options, setOptions] = useState<MediaStudioOptions>({
    outputFormat: 'mp4',
    quality: 'medium',
    startSec: 0,
    splitPointSec: 2,
    speed: 1,
    volumePercent: 100,
    rotation: 90,
    flipHorizontal: true,
    flipVertical: false,
    fadeInSec: 1,
    fadeOutSec: 1,
    frameIntervalSec: 2,
    maxWidth: undefined,
  });
  const [busy, setBusy] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [progress, setProgress] = useState<ProcessingProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [result, setResult] = useState<MediaStudioResult | null>(null);
  const [waveformState, setWaveformState] = useState<{
    file: File | null;
    peaks: number[];
    duration: number;
  }>({ file: null, peaks: [], duration: 0 });
  const [videoTimelineState, setVideoTimelineState] = useState<{
    file: File | null;
    metadata: VideoMetadata | null;
    thumbnails: VideoTimelineThumbnail[];
    loading: boolean;
  }>({ file: null, metadata: null, thumbnails: [], loading: false });

  const abortRef = useRef<AbortController | null>(null);
  const thumbRevokeRef = useRef<(() => void) | null>(null);
  const { showToast } = useToast();

  const operations = MEDIA_STUDIO_OPERATIONS[kind].filter(({ id }) => id !== 'subtitles');
  const formatChoices =
    operation === 'extract-audio' ? AUDIO_FORMATS : kind === 'video' ? VIDEO_FORMATS : AUDIO_FORMATS;
  const requiresFormat =
    isFormatSelectionNeeded(kind, operation) && operation !== 'to-wav' && operation !== 'to-mp3';
  const requiresMultipleFiles = operation === 'merge';
  const validationError = useMemo(
    () => validateMediaStudioRequest({ kind, operation, files }),
    [files, kind, operation],
  );
  const studioCapabilities = useMemo(() => detectMediaStudioCapabilities(), []);
  const showWebCodecsNotice =
    operation !== 'metadata' &&
    ((kind === 'video' && !studioCapabilities.hasWebCodecsVideo) ||
      (kind === 'audio' &&
        !studioCapabilities.hasWebCodecsAudio &&
        options.outputFormat !== 'wav' &&
        operation !== 'to-wav'));

  const primaryFile = files[0] ?? null;

  const sourcePreviewUrl = useMemo(() => {
    if (!primaryFile || typeof URL.createObjectURL !== 'function') return null;
    return URL.createObjectURL(primaryFile);
  }, [primaryFile]);

  const outputPreviewUrls = useMemo(() => {
    if (!result || result.outputs.length === 0 || typeof URL.createObjectURL !== 'function') {
      return {} as Record<number, string>;
    }
    const created: Record<number, string> = {};
    result.outputs.forEach((output, idx) => {
      if (output.mimeType.startsWith('video/') || output.mimeType.startsWith('audio/')) {
        created[idx] = URL.createObjectURL(new Blob([output.buffer], { type: output.mimeType }));
      }
    });
    return created;
  }, [result]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      thumbRevokeRef.current?.();
      thumbRevokeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!sourcePreviewUrl) return;
    return () => {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(sourcePreviewUrl);
      }
    };
  }, [sourcePreviewUrl]);

  useEffect(() => {
    const urls = Object.values(outputPreviewUrls);
    if (urls.length === 0) return;
    return () => {
      if (typeof URL.revokeObjectURL === 'function') {
        urls.forEach((url) => URL.revokeObjectURL(url));
      }
    };
  }, [outputPreviewUrls]);

  useEffect(() => {
    if (kind !== 'audio' || !primaryFile || primaryFile.size > 50 * 1024 * 1024) {
      return;
    }
    let active = true;
    void decodeAudioFile(primaryFile)
      .then((decoded) => {
        if (!active) return;
        setWaveformState({
          file: primaryFile,
          peaks: computeWaveformPeaks(decoded.channelData, 100),
          duration: decoded.duration,
        });
      })
      .catch(() => {
        // Preview waveform is optional; do not block metadata/processing flows
      });

    return () => {
      active = false;
    };
  }, [primaryFile, kind]);

  useEffect(() => {
    if (
      kind !== 'video' ||
      !primaryFile ||
      (operation !== 'trim' && operation !== 'split') ||
      typeof document === 'undefined'
    ) {
      return;
    }
    const controller = new AbortController();
    let active = true;

    void probeVideoMetadata(primaryFile)
      .then(async (meta) => {
        if (!active || controller.signal.aborted) return;
        setVideoTimelineState({
          file: primaryFile,
          metadata: meta,
          thumbnails: [],
          loading: true,
        });
        const strip = await extractVideoThumbnails(primaryFile, meta, {
          count: 6,
          width: 120,
          signal: controller.signal,
        });
        if (!active || controller.signal.aborted) {
          strip.revokeAll();
          return;
        }
        thumbRevokeRef.current?.();
        thumbRevokeRef.current = strip.revokeAll;
        setVideoTimelineState({
          file: primaryFile,
          metadata: meta,
          thumbnails: strip.thumbnails,
          loading: false,
        });
      })
      .catch(() => {
        if (active) {
          setVideoTimelineState((prev) =>
            prev.file === primaryFile ? { ...prev, loading: false } : prev,
          );
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [primaryFile, kind, operation]);

  const audioPeaks = primaryFile && waveformState.file === primaryFile ? waveformState.peaks : [];
  const audioDuration =
    primaryFile && waveformState.file === primaryFile ? waveformState.duration : 0;
  const videoMeta =
    primaryFile && videoTimelineState.file === primaryFile ? videoTimelineState.metadata : null;
  const videoThumbs =
    primaryFile && videoTimelineState.file === primaryFile ? videoTimelineState.thumbnails : [];

  const updateOptions = (patch: Partial<MediaStudioOptions>) => {
    setOptions((current) => ({ ...current, ...patch }));
    setResult(null);
    setError(null);
  };

  const reset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    thumbRevokeRef.current?.();
    thumbRevokeRef.current = null;
    setFiles([]);
    setBusy(false);
    setProgress(null);
    setError(null);
    setCancelled(false);
    setResult(null);
  };

  const handleKindChange = (nextKind: MediaStudioKind) => {
    setKind(nextKind);
    setOperation('convert');
    setFiles([]);
    setResult(null);
    setError(null);
    updateOptions({ outputFormat: defaultFormat(nextKind, 'convert') });
  };

  const handleOperationChange = (nextOperation: MediaStudioOperation) => {
    setOperation(nextOperation);
    setResult(null);
    setError(null);
    if (nextOperation === 'merge') setFiles([]);
    updateOptions({ outputFormat: defaultFormat(kind, nextOperation) });
  };

  const moveSelectedFile = (index: number, direction: -1 | 1) => {
    setFiles((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
    setResult(null);
  };

  const removeSelectedFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setResult(null);
  };

  const handleProcess = async () => {
    const invalid = validateMediaStudioRequest({ kind, operation, files });
    if (invalid) {
      setError(invalid);
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    setCancelled(false);
    setError(null);
    setResult(null);
    setProgress({ percent: 0, message: 'Starting local media processing...' });

    try {
      const processed = await runMediaStudioRequest(
        { kind, operation, files, options },
        {
          signal: controller.signal,
          onProgress: setProgress,
        },
      );
      setResult(processed);
      showToast({
        title: 'Processing complete',
        description: processed.outputs.length
          ? `${processed.outputs.length} output${processed.outputs.length === 1 ? '' : 's'} ready to download.`
          : 'Media metadata is ready.',
        variant: 'success',
      });
    } catch (caught) {
      if (abortRef.current !== controller) return;
      if (controller.signal.aborted) {
        setCancelled(true);
      } else {
        setError(caught instanceof Error ? caught.message : 'Media processing failed.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setBusy(false);
      }
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
    setCancelled(true);
    setBusy(false);
    setProgress(null);
  };

  const chooseFiles = (selected: FileList | null) => {
    if (!selected) return;
    const nextFiles = Array.from(selected);
    setFiles(nextFiles);
    setResult(null);
    setError(null);
    setCancelled(false);
  };

  const handleDownloadAllZip = async () => {
    if (!result || result.outputs.length < 2) return;
    setZipping(true);
    try {
      const zip = await createZipFromOutputs(
        result.outputs.map((output, idx) => ({
          id: `studio-out-${idx}`,
          label: output.fileName,
          fileName: output.fileName,
          mimeType: output.mimeType,
          kind: 'file',
          blob: new Blob([output.buffer], { type: output.mimeType }),
          sizeBytes: output.buffer.byteLength,
        })),
        'tuttotools-media-studio-outputs.zip',
      );
      downloadBlob(zip.blob, zip.fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create ZIP archive.');
    } finally {
      setZipping(false);
    }
  };

  const renderOperationOptions = () => (
    <div className="grid gap-4 sm:grid-cols-2">
      {requiresFormat && (
        <label>
          <span className={labelClass}>Output format</span>
          <select
            className={inputClass}
            aria-label="Output format"
            value={options.outputFormat ?? defaultFormat(kind, operation)}
            onChange={(event) => updateOptions({ outputFormat: event.target.value })}
          >
            {formatChoices.map((format) => (
              <option key={format} value={format}>
                {format.toUpperCase()}
              </option>
            ))}
          </select>
        </label>
      )}

      {[
        'convert',
        'compress',
        'trim',
        'split',
        'merge',
        'rotate',
        'flip',
        'speed',
        'volume',
        'fade',
      ].includes(operation) && (
        <label>
          <span className={labelClass}>Encoding quality</span>
          <select
            className={inputClass}
            aria-label="Encoding quality"
            value={options.quality ?? 'medium'}
            onChange={(event) =>
              updateOptions({ quality: event.target.value as MediaStudioOptions['quality'] })
            }
          >
            <option value="low">Smaller output (low)</option>
            <option value="medium">Balanced</option>
            <option value="high">Higher quality</option>
          </select>
        </label>
      )}

      {kind === 'video' &&
        ['convert', 'compress', 'trim', 'split', 'rotate', 'flip', 'speed'].includes(operation) && (
          <label>
            <span className={labelClass}>Max video width</span>
            <select
              className={inputClass}
              aria-label="Max video width"
              value={options.maxWidth ?? 0}
              onChange={(event) => {
                const val = Number(event.target.value);
                updateOptions({ maxWidth: val > 0 ? val : undefined });
              }}
            >
              <option value={0}>Auto (up to 1280px)</option>
              <option value={1280}>720p HD (1280px)</option>
              <option value={854}>480p SD (854px)</option>
              <option value={640}>360p Compact (640px)</option>
            </select>
          </label>
        )}

      {operation === 'trim' && (
        <>
          <label>
            <span className={labelClass}>Start (seconds)</span>
            <input
              aria-label="Trim start seconds"
              className={inputClass}
              type="number"
              min="0"
              step="0.1"
              value={options.startSec ?? 0}
              onChange={(event) => updateOptions({ startSec: Number(event.target.value) })}
            />
          </label>
          <label>
            <span className={labelClass}>End (seconds)</span>
            <input
              aria-label="Trim end seconds"
              className={inputClass}
              type="number"
              min="0.1"
              step="0.1"
              value={options.endSec ?? ''}
              placeholder="Full duration"
              onChange={(event) =>
                updateOptions({
                  endSec: event.target.value === '' ? undefined : Number(event.target.value),
                })
              }
            />
          </label>
        </>
      )}

      {operation === 'split' && (
        <label>
          <span className={labelClass}>Split point (seconds)</span>
          <input
            aria-label="Split point seconds"
            className={inputClass}
            type="number"
            min="0.2"
            step="0.1"
            value={options.splitPointSec ?? 2}
            onChange={(event) => updateOptions({ splitPointSec: Number(event.target.value) })}
          />
        </label>
      )}

      {operation === 'rotate' && (
        <label>
          <span className={labelClass}>Rotation</span>
          <select
            aria-label="Rotation"
            className={inputClass}
            value={options.rotation ?? 90}
            onChange={(event) =>
              updateOptions({ rotation: Number(event.target.value) as 90 | 180 | 270 })
            }
          >
            <option value={90}>90° clockwise</option>
            <option value={180}>180°</option>
            <option value={270}>270° clockwise</option>
          </select>
        </label>
      )}

      {operation === 'flip' && (
        <div className="space-y-2 sm:col-span-2">
          <span className={labelClass}>Mirror / Flip direction</span>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(options.flipHorizontal)}
                onChange={(event) => updateOptions({ flipHorizontal: event.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-orange-600"
              />
              Flip horizontally (mirror)
            </label>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(options.flipVertical)}
                onChange={(event) => updateOptions({ flipVertical: event.target.checked })}
                className="h-4 w-4 rounded border-slate-300 text-orange-600"
              />
              Flip vertically
            </label>
          </div>
        </div>
      )}

      {operation === 'speed' && (
        <label>
          <span className={labelClass}>Playback speed</span>
          <select
            aria-label="Playback speed"
            className={inputClass}
            value={options.speed ?? 1}
            onChange={(event) => updateOptions({ speed: Number(event.target.value) })}
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((speed) => (
              <option key={speed} value={speed}>
                {speed}×
              </option>
            ))}
          </select>
        </label>
      )}

      {operation === 'volume' && (
        <label className="sm:col-span-2">
          <span className={labelClass}>Volume: {options.volumePercent ?? 100}%</span>
          <input
            aria-label="Volume percent"
            className="h-11 w-full accent-orange-600"
            type="range"
            min="0"
            max="200"
            step="5"
            value={options.volumePercent ?? 100}
            onChange={(event) => updateOptions({ volumePercent: Number(event.target.value) })}
          />
        </label>
      )}

      {operation === 'fade' && (
        <>
          <label>
            <span className={labelClass}>Fade in (seconds)</span>
            <input
              aria-label="Fade in seconds"
              className={inputClass}
              type="number"
              min="0"
              max="30"
              step="0.5"
              value={options.fadeInSec ?? 0}
              onChange={(event) => updateOptions({ fadeInSec: Number(event.target.value) })}
            />
          </label>
          <label>
            <span className={labelClass}>Fade out (seconds)</span>
            <input
              aria-label="Fade out seconds"
              className={inputClass}
              type="number"
              min="0"
              max="30"
              step="0.5"
              value={options.fadeOutSec ?? 0}
              onChange={(event) => updateOptions({ fadeOutSec: Number(event.target.value) })}
            />
          </label>
        </>
      )}

      {operation === 'frames' && (
        <label>
          <span className={labelClass}>Frame interval (seconds)</span>
          <input
            aria-label="Frame interval seconds"
            className={inputClass}
            type="number"
            min="0.5"
            max="60"
            step="0.5"
            value={options.frameIntervalSec ?? 2}
            onChange={(event) =>
              updateOptions({ frameIntervalSec: Number(event.target.value) })
            }
          />
        </label>
      )}
    </div>
  );

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6 dark:border-slate-800 dark:bg-slate-950">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">
                  Local Media Studio
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Browser-native decoding and encoding. Your media stays on this device.
                </p>
              </div>
              <button
                type="button"
                onClick={reset}
                className="min-h-11 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                Reset
              </button>
            </div>

            {showWebCodecsNotice && (
              <div
                role="note"
                className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
              >
                This browser does not expose full WebCodecs hardware encoding for{' '}
                {kind === 'video' ? 'video' : 'compressed audio'} in background workers. Metadata
                inspection and WAV export work everywhere; for full video/audio re-encoding, use a
                recent Chromium/Safari browser or the dedicated Video Trimmer / Audio Converter
                tools.
              </div>
            )}

            <fieldset
              disabled={busy}
              className="grid gap-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(280px,0.7fr)]"
            >
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={kind === 'video'}
                    onClick={() => handleKindChange('video')}
                    className={`flex min-h-14 items-center gap-3 rounded-xl border p-4 text-left transition ${kind === 'video' ? 'border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-950/30 dark:text-orange-100' : 'border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300'}`}
                  >
                    <Video size={20} />
                    <span>
                      <strong className="block text-sm">Video</strong>
                      <small>Convert, trim, split, merge, transform</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={kind === 'audio'}
                    onClick={() => handleKindChange('audio')}
                    className={`flex min-h-14 items-center gap-3 rounded-xl border p-4 text-left transition ${kind === 'audio' ? 'border-orange-500 bg-orange-50 text-orange-900 dark:bg-orange-950/30 dark:text-orange-100' : 'border-slate-200 text-slate-700 dark:border-slate-800 dark:text-slate-300'}`}
                  >
                    <AudioLines size={20} />
                    <span>
                      <strong className="block text-sm">Audio</strong>
                      <small>Convert, trim, split, merge, adjust</small>
                    </span>
                  </button>
                </div>

                <label>
                  <span className={labelClass}>Operation</span>
                  <select
                    aria-label="Media operation"
                    className={inputClass}
                    value={operation}
                    onChange={(event) =>
                      handleOperationChange(event.target.value as MediaStudioOperation)
                    }
                  >
                    {operations.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block cursor-pointer rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center transition hover:border-orange-400 dark:border-slate-700 dark:bg-slate-900/50">
                  <input
                    aria-label="Choose media files"
                    className="sr-only"
                    type="file"
                    accept={MEDIA_ACCEPT}
                    multiple={requiresMultipleFiles}
                    onChange={(event) => chooseFiles(event.currentTarget.files)}
                  />
                  <span className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-orange-600 shadow-sm dark:bg-slate-800 dark:text-orange-400">
                    {kind === 'video' ? <FileVideo2 size={20} /> : <FileAudio2 size={20} />}
                  </span>
                  <span className="block text-sm font-semibold text-slate-900 dark:text-white">
                    {requiresMultipleFiles ? 'Choose 2–5 media files' : 'Choose a media file'}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                    {requiresMultipleFiles
                      ? `2–5 files, ${kind === 'video' ? '200 MB video' : '100 MB audio'} combined`
                      : `Up to ${kind === 'video' ? '200 MB per video' : '100 MB per audio file'}`}{' '}
                    · codec support varies by browser
                  </span>
                </label>

                {files.length > 0 && (
                  <div className="space-y-3">
                    <ul
                      aria-label="Selected media files"
                      className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800"
                    >
                      {files.map((file, index) => (
                        <li
                          key={`${file.name}-${file.lastModified}-${index}`}
                          className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            {files.length > 1 && (
                              <span className="shrink-0 font-mono text-xs text-slate-400 tabular-nums">
                                #{index + 1}
                              </span>
                            )}
                            <span className="min-w-0 truncate text-slate-800 dark:text-slate-200">
                              {file.name}
                            </span>
                            <span className="shrink-0 font-mono text-xs text-slate-500 tabular-nums">
                              {formatFileSize(file.size)}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            {files.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  disabled={index === 0 || busy}
                                  aria-label={`Move ${file.name} up`}
                                  onClick={() => moveSelectedFile(index, -1)}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                                >
                                  <ArrowUp size={14} />
                                </button>
                                <button
                                  type="button"
                                  disabled={index === files.length - 1 || busy}
                                  aria-label={`Move ${file.name} down`}
                                  onClick={() => moveSelectedFile(index, 1)}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                                >
                                  <ArrowDown size={14} />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Remove ${file.name}`}
                              onClick={() => removeSelectedFile(index)}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>

                    {sourcePreviewUrl && (
                      <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Source Preview
                        </p>
                        {kind === 'video' ? (
                          <div className="space-y-2.5">
                            <video
                              controls
                              playsInline
                              src={sourcePreviewUrl}
                              className="max-h-56 w-full rounded bg-black"
                            />
                            {(operation === 'trim' || operation === 'split') && videoMeta && (
                              <VideoThumbnailTimeline
                                thumbnails={videoThumbs}
                                loading={videoTimelineState.loading}
                                duration={videoMeta.duration}
                                startSec={operation === 'trim' ? (options.startSec ?? 0) : 0}
                                endSec={
                                  operation === 'trim'
                                    ? (options.endSec ?? videoMeta.duration)
                                    : videoMeta.duration
                                }
                                splitPointSec={
                                  operation === 'split'
                                    ? (options.splitPointSec ?? videoMeta.duration / 2)
                                    : null
                                }
                                onStartChange={(sec) => updateOptions({ startSec: sec })}
                                onEndChange={(sec) => updateOptions({ endSec: sec })}
                              />
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            {audioPeaks.length > 0 && audioDuration > 0 && (
                              <AudioWaveformView
                                peaks={audioPeaks}
                                duration={audioDuration}
                                startSec={operation === 'trim' ? (options.startSec ?? 0) : 0}
                                endSec={
                                  operation === 'trim'
                                    ? (options.endSec ?? audioDuration)
                                    : audioDuration
                                }
                                splitPointsSec={
                                  operation === 'split' && options.splitPointSec
                                    ? [options.splitPointSec]
                                    : undefined
                                }
                                onStartChange={
                                  operation === 'trim'
                                    ? (sec) => updateOptions({ startSec: sec })
                                    : undefined
                                }
                                onEndChange={
                                  operation === 'trim'
                                    ? (sec) => updateOptions({ endSec: sec })
                                    : undefined
                                }
                                playheadSec={null}
                              />
                            )}
                            <audio controls src={sourcePreviewUrl} className="w-full" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <aside className="space-y-4">
                <CollapsibleMediaPanel title="Settings" defaultOpenMobile={true}>
                  <div className="space-y-4">
                    {renderOperationOptions()}
                    <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-900 dark:border-sky-900 dark:bg-sky-950/30 dark:text-sky-200">
                      <Info className="mb-1 inline" size={15} /> Codec availability depends on your
                      browser and device. Unsupported formats are reported before export. Compression
                      re-encodes media and may produce a larger file; output size is measured after
                      processing.
                    </div>
                  </div>
                </CollapsibleMediaPanel>
              </aside>
            </fieldset>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"
              >
                {error}
              </div>
            )}
            {cancelled && !busy && (
              <p role="status" className="mt-4 text-sm text-slate-600 dark:text-slate-300">
                Processing cancelled. Temporary worker resources were released.
              </p>
            )}

            {busy && (
              <div className="mt-5 space-y-3 rounded-xl border border-orange-200 bg-orange-50/60 p-4 dark:border-orange-900 dark:bg-orange-950/20">
                <div className="flex items-center justify-between gap-4">
                  <p
                    role="status"
                    className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-100"
                  >
                    <LoaderCircle className="animate-spin text-orange-600" size={17} />
                    {progress?.message ?? 'Processing locally...'}
                  </p>
                  <button
                    type="button"
                    onClick={handleCancel}
                    className="inline-flex min-h-11 items-center gap-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700"
                  >
                    <X size={14} /> Cancel
                  </button>
                </div>
                <progress
                  className="h-2 w-full accent-orange-600"
                  max="100"
                  value={progress?.percent ?? 0}
                >
                  {progress?.percent ?? 0}%
                </progress>
                <p className="text-right font-mono text-xs text-slate-500 tabular-nums">
                  {Math.round(progress?.percent ?? 0)}%
                </p>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => void handleProcess()}
                disabled={busy || Boolean(validationError)}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {operation === 'metadata' ? (
                  <Info size={17} />
                ) : operation === 'trim' ? (
                  <Scissors size={17} />
                ) : operation === 'split' ? (
                  <SplitSquareHorizontal size={17} />
                ) : operation === 'rotate' ? (
                  <RotateCw size={17} />
                ) : (
                  <FileVideo2 size={17} />
                )}
                {operation === 'metadata' ? 'Read metadata' : 'Process locally'}
              </button>
              {validationError && files.length > 0 && (
                <p className="self-center text-sm text-slate-500" role="status">
                  {validationError}
                </p>
              )}
            </div>
          </section>

          {kind === 'video' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
              Embedded subtitle extraction is not currently supported because the browser media
              engine does not expose subtitle tracks.
            </div>
          )}

          {result && (
            <section
              aria-label="Media processing results"
              className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-6 dark:border-emerald-900 dark:bg-slate-950"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                  {result.metadata ? 'Media metadata' : 'Your outputs'}
                </h3>
                {result.outputs.length > 1 && (
                  <button
                    type="button"
                    disabled={zipping}
                    onClick={() => void handleDownloadAllZip()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-orange-300 bg-orange-50 px-3.5 text-xs font-semibold text-orange-800 hover:bg-orange-100 disabled:opacity-50 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-200"
                  >
                    <Archive size={15} />
                    {zipping ? 'Bundling ZIP...' : `Download All (${result.outputs.length}) ZIP`}
                  </button>
                )}
              </div>
              {result.metadata && (
                <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                  {result.metadata.map(({ label, value }) => (
                    <div
                      key={`${label}-${value}`}
                      className="rounded-lg bg-slate-50 p-3 dark:bg-slate-900"
                    >
                      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        {label}
                      </dt>
                      <dd className="mt-1 break-words font-mono text-sm text-slate-900 dark:text-slate-100">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
              {result.note && (
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{result.note}</p>
              )}
              {result.outputs.length > 0 && (
                <ul className="mt-4 space-y-3">
                  {result.outputs.map((output, index) => (
                    <li
                      key={`${output.fileName}-${index}`}
                      className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-800"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                            {output.fileName}
                          </p>
                          <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                            {formatFileSize(output.buffer.byteLength)} · {output.mimeType}
                            {files.length === 1 && operation === 'compress'
                              ? ` · source ${formatFileSize(files[0].size)}`
                              : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            downloadBlob(
                              new Blob([output.buffer], { type: output.mimeType }),
                              output.fileName,
                            )
                          }
                          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-900"
                        >
                          <Download size={16} /> Download
                        </button>
                      </div>
                      {outputPreviewUrls[index] && output.mimeType.startsWith('video/') && (
                        <video
                          controls
                          playsInline
                          src={outputPreviewUrls[index]}
                          className="max-h-56 w-full rounded bg-black"
                        />
                      )}
                      {outputPreviewUrls[index] && output.mimeType.startsWith('audio/') && (
                        <audio controls src={outputPreviewUrls[index]} className="w-full" />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <p className="px-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            Processing is local and starts only after you choose an operation. Embedded subtitle
            extraction is not supported. This browser engine re-encodes audio/video rather than
            stream-copying; original files are never modified. Large or long media can use
            substantial device memory, so processing is capped at 5 minutes per input and a 5-minute
            merge. Video exports are limited to 1280 pixels per side.
          </p>
        </div>
      }
    />
  );
}
