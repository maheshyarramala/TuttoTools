import {
  Archive,
  Camera,
  Download,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Music,
  RefreshCw,
  RotateCw,
  Scissors,
  SplitSquareHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  CollapsibleMediaPanel,
  MediaCapabilityBanner,
  MediaMetadataPanel,
  MediaProgressBar,
  MediaTimelineControls,
  VideoThumbnailTimeline,
} from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import {
  createZipFromOutputs,
  downloadBlob,
  formatFileSize,
  generateOutputFilename,
  ObjectUrlManager,
} from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import { decodeAudioFile, encodeWavFromChannels } from '../../services/media/audioEngineService';
import { runMediaStudioRequest } from '../../services/media/mediaStudioService';
import {
  detectMediaCapabilities,
  formatMediaTime,
  MEDIA_LIMITS,
  validateTrimRange,
} from '../../services/media/codecSupportService';
import {
  estimateVideoOutputBytes,
  extractSingleVideoFrame,
  extractVideoThumbnails,
  probeVideoMetadata,
  reencodeVideoSegment,
  type ExtractedVideoFrameResult,
  type VideoMetadata,
  type VideoReencodeResult,
  type VideoTimelineThumbnail,
} from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

type VideoEditMode = 'trim' | 'split';

interface ExportedVideoClip extends VideoReencodeResult {
  previewUrl: string;
  label: string;
}

export default function VideoTrimmerTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectMediaCapabilities(), []);
  const videoFormats = capabilities.videoExportFormats;
  const canEncodeVideo =
    capabilities.hasMediaRecorder && capabilities.hasCanvasCaptureStream && videoFormats.length > 0;

  const [urlManager] = useState(() => new ObjectUrlManager());
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [thumbnails, setThumbnails] = useState<VideoTimelineThumbnail[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);

  const [mode, setMode] = useState<VideoEditMode>('trim');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [splitPointSec, setSplitPointSec] = useState(0);
  const [playheadSec, setPlayheadSec] = useState<number | null>(null);

  const [selectedFormatId, setSelectedFormatId] = useState<string>(videoFormats[0]?.id ?? '');
  const [preserveAudio, setPreserveAudio] = useState(true);
  const [volumePercent, setVolumePercent] = useState(100);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [flipHorizontal, setFlipHorizontal] = useState(false);
  const [flipVertical, setFlipVertical] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [targetWidth, setTargetWidth] = useState<number>(0);

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [extractingQuick, setExtractingQuick] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ExportedVideoClip[]>([]);
  const [extractedFrame, setExtractedFrame] = useState<
    (ExtractedVideoFrameResult & { previewUrl: string }) | null
  >(null);
  const [extractedAudio, setExtractedAudio] = useState<{
    blob: Blob;
    fileName: string;
    durationSeconds: number;
    previewUrl: string;
  } | null>(null);

  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const thumbAbortRef = useRef<AbortController | null>(null);
  const thumbRevokeRef = useRef<(() => void) | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      thumbAbortRef.current?.abort();
      thumbRevokeRef.current?.();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;
    el.playbackRate = playbackSpeed;
    el.muted = !preserveAudio || volumePercent === 0;
    el.volume = Math.min(1, Math.max(0, volumePercent / 100));
  }, [playbackSpeed, preserveAudio, volumePercent, sourceUrl]);

  const selectedFormat = useMemo(
    () => videoFormats.find((f) => f.id === selectedFormatId) ?? videoFormats[0],
    [videoFormats, selectedFormatId],
  );

  const rangeValidation = useMemo(
    () =>
      metadata
        ? validateTrimRange(startSec, endSec, metadata.duration, {
            minSegmentSec: 0.2,
            maxSegmentSec: MEDIA_LIMITS.MAX_VIDEO_TRIM_SECONDS,
          })
        : { valid: false, segmentDuration: 0 },
    [metadata, startSec, endSec],
  );

  const splitValid = useMemo(() => {
    if (!metadata) return false;
    const part1 = splitPointSec;
    const part2 = metadata.duration - splitPointSec;
    return (
      part1 >= 0.2 &&
      part2 >= 0.2 &&
      part1 <= MEDIA_LIMITS.MAX_VIDEO_TRIM_SECONDS &&
      part2 <= MEDIA_LIMITS.MAX_VIDEO_TRIM_SECONDS
    );
  }, [metadata, splitPointSec]);

  const estimatedOutput = useMemo(() => {
    if (!metadata) return null;
    const rawDuration = mode === 'trim' ? rangeValidation.segmentDuration : metadata.duration;
    const outDuration = Math.max(0.1, rawDuration / Math.max(0.5, playbackSpeed));
    const estBytes = estimateVideoOutputBytes(
      outDuration,
      4_000_000,
      128_000,
      preserveAudio && volumePercent > 0,
    );
    return { durationSeconds: outDuration, estBytes };
  }, [metadata, mode, rangeValidation.segmentDuration, playbackSpeed, preserveAudio, volumePercent]);

  const previewTransformStyle = useMemo(() => {
    const transforms: string[] = [];
    if (rotation !== 0) transforms.push(`rotate(${rotation}deg)`);
    if (flipHorizontal) transforms.push('scaleX(-1)');
    if (flipVertical) transforms.push('scaleY(-1)');
    return transforms.length > 0 ? { transform: transforms.join(' ') } : undefined;
  }, [rotation, flipHorizontal, flipVertical]);

  const stopPreview = () => {
    videoElRef.current?.pause();
    setIsPreviewing(false);
  };

  const clearExportResults = () => {
    results.forEach((r) => urlManager.revoke(r.previewUrl));
    setResults([]);
  };

  const resetAll = () => {
    stopPreview();
    abortRef.current?.abort();
    thumbAbortRef.current?.abort();
    thumbRevokeRef.current?.();
    thumbRevokeRef.current = null;
    urlManager.revokeAll();
    setFiles([]);
    setValidationErrors([]);
    setMetadata(null);
    setSourceUrl(null);
    setThumbnails([]);
    setLoadingThumbs(false);
    setStartSec(0);
    setEndSec(0);
    setSplitPointSec(0);
    setPlayheadSec(null);
    setRotation(0);
    setFlipHorizontal(false);
    setFlipVertical(false);
    setPlaybackSpeed(1);
    setVolumePercent(100);
    setPreserveAudio(true);
    setTargetWidth(0);
    setError(null);
    setResults([]);
    setExtractedFrame(null);
    setExtractedAudio(null);
  };

  const handleFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_RULE);
    if (checked.errors.length > 0) {
      setValidationErrors(checked.errors.map((e) => e.message));
      return;
    }
    const item = checked.accepted[0];
    if (!item) return;

    setFiles([item]);
    setError(null);
    try {
      const probed = await probeVideoMetadata(item.file);
      const url = urlManager.create(item.file);
      setMetadata(probed);
      setSourceUrl(url);
      setStartSec(0);
      setEndSec(Number(Math.min(probed.duration, MEDIA_LIMITS.MAX_VIDEO_TRIM_SECONDS).toFixed(2)));
      setSplitPointSec(Number((probed.duration / 2).toFixed(2)));

      // Extract filmstrip thumbnails in the background without blocking editing
      const thumbController = new AbortController();
      thumbAbortRef.current = thumbController;
      setLoadingThumbs(true);
      void extractVideoThumbnails(item.file, probed, {
        count: 8,
        width: 160,
        signal: thumbController.signal,
      })
        .then((strip) => {
          if (thumbController.signal.aborted) {
            strip.revokeAll();
            return;
          }
          thumbRevokeRef.current = strip.revokeAll;
          setThumbnails(strip.thumbnails);
        })
        .catch(() => {
          // Thumbnails are progressive enhancement; keep timeline functional even if seeking fails
        })
        .finally(() => {
          if (!thumbController.signal.aborted) setLoadingThumbs(false);
        });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read video metadata.');
    }
  };

  const handleTogglePreview = () => {
    const el = videoElRef.current;
    if (!el || !rangeValidation.valid) return;
    if (isPreviewing) {
      stopPreview();
      return;
    }
    el.playbackRate = playbackSpeed;
    el.currentTime = mode === 'trim' ? startSec : 0;
    setPlayheadSec(el.currentTime);
    setIsPreviewing(true);
    void el.play().catch(() => setIsPreviewing(false));
  };

  const handleSeek = (sec: number) => {
    const el = videoElRef.current;
    setPlayheadSec(sec);
    if (el) el.currentTime = sec;
  };

  const handleTimeUpdate = () => {
    const el = videoElRef.current;
    if (!el) return;
    setPlayheadSec(el.currentTime);
    if (mode === 'trim' && isPreviewing && el.currentTime >= endSec) {
      el.pause();
      setIsPreviewing(false);
    }
  };

  const handleExport = async () => {
    if (!files[0] || !metadata || !selectedFormat) return;
    if (mode === 'trim' && !rangeValidation.valid) return;
    if (mode === 'split' && !splitValid) {
      setError(
        `Both split parts must be between 0.2s and ${MEDIA_LIMITS.MAX_VIDEO_TRIM_SECONDS}s.`,
      );
      return;
    }

    stopPreview();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    clearExportResults();

    setBusy(true);
    setError(null);
    setProgress({ percent: 5, message: 'Starting local video re-encoding...' });

    const commonOpts = {
      targetWidth: targetWidth > 0 ? targetWidth : undefined,
      videoBitsPerSecond: 4_000_000,
      audioBitsPerSecond: 128_000,
      preserveAudio: preserveAudio && volumePercent > 0,
      volumePercent,
      rotation,
      flipHorizontal,
      flipVertical,
      playbackSpeed,
      format: selectedFormat,
      signal: controller.signal,
    };

    try {
      if (mode === 'trim') {
        const trimmed = await reencodeVideoSegment(files[0].file, metadata, {
          ...commonOpts,
          startSec,
          endSec,
          suffix: 'trimmed',
          onProgress: (percent, message) => setProgress({ percent, message }),
        });
        const previewUrl = urlManager.create(trimmed.blob);
        setResults([{ ...trimmed, previewUrl, label: trimmed.fileName }]);
        showToast({
          title: 'Video exported locally',
          description: `Exported ${formatMediaTime(trimmed.durationSeconds)} clip (${formatFileSize(trimmed.sizeBytes)}).`,
          variant: 'success',
        });
      } else {
        const part1 = await reencodeVideoSegment(files[0].file, metadata, {
          ...commonOpts,
          startSec: 0,
          endSec: splitPointSec,
          suffix: 'part-1',
          onProgress: (pct, msg) =>
            setProgress({ percent: Math.round(pct * 0.5), message: `Part 1/2: ${msg}` }),
        });
        const part2 = await reencodeVideoSegment(files[0].file, metadata, {
          ...commonOpts,
          startSec: splitPointSec,
          endSec: metadata.duration,
          suffix: 'part-2',
          onProgress: (pct, msg) =>
            setProgress({ percent: 50 + Math.round(pct * 0.5), message: `Part 2/2: ${msg}` }),
        });
        const out: ExportedVideoClip[] = [
          {
            ...part1,
            previewUrl: urlManager.create(part1.blob),
            label: `Part 1 (00:00.0 – ${formatMediaTime(splitPointSec)})`,
          },
          {
            ...part2,
            previewUrl: urlManager.create(part2.blob),
            label: `Part 2 (${formatMediaTime(splitPointSec)} – ${formatMediaTime(metadata.duration)})`,
          },
        ];
        setResults(out);
        showToast({
          title: 'Video split into 2 clips',
          description: 'Download each clip individually or bundle both as a ZIP.',
          variant: 'success',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video processing failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtractFrame = async () => {
    if (!files[0] || !metadata) return;
    setExtractingQuick(true);
    setError(null);
    if (extractedFrame?.previewUrl) {
      urlManager.revoke(extractedFrame.previewUrl);
      setExtractedFrame(null);
    }
    try {
      const targetTime = playheadSec ?? startSec;
      const frame = await extractSingleVideoFrame(files[0].file, metadata, targetTime, {
        mimeType: 'image/png',
      });
      const previewUrl = urlManager.create(frame.blob);
      setExtractedFrame({ ...frame, previewUrl });
      showToast({
        title: 'Frame captured',
        description: `Captured ${frame.width}×${frame.height} PNG at ${formatMediaTime(frame.timeSec)}.`,
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract video frame.');
    } finally {
      setExtractingQuick(false);
    }
  };

  const handleExtractAudio = async () => {
    if (!files[0]) return;
    setExtractingQuick(true);
    setError(null);
    if (extractedAudio?.previewUrl) {
      urlManager.revoke(extractedAudio.previewUrl);
      setExtractedAudio(null);
    }
    try {
      let blob: Blob;
      let durationSeconds = metadata?.duration ?? 0;
      const fileName = generateOutputFilename(files[0].name, 'audio', '.wav');

      try {
        const decoded = await decodeAudioFile(files[0].file);
        const wavBuffer = encodeWavFromChannels(decoded.channelData, decoded.sampleRate, 16);
        blob = new Blob([wavBuffer], { type: 'audio/wav' });
        durationSeconds = decoded.duration;
      } catch {
        // Fallback for browsers (e.g. Safari/Firefox) where AudioContext.decodeAudioData
        // cannot demux raw MP4/MOV/WebM containers directly: demux via Media Studio worker.
        const workerResult = await runMediaStudioRequest({
          kind: 'video',
          operation: 'extract-audio',
          files: [files[0].file],
          options: { outputFormat: 'wav' },
        });
        const firstOutput = workerResult.outputs[0];
        if (!firstOutput || firstOutput.buffer.byteLength === 0) {
          throw new Error(
            'Could not extract an audio track from this video. The clip may be silent or use an unsupported audio codec.',
          );
        }
        blob = new Blob([firstOutput.buffer], { type: firstOutput.mimeType || 'audio/wav' });
      }

      const previewUrl = urlManager.create(blob);
      setExtractedAudio({ blob, fileName, durationSeconds, previewUrl });
      showToast({
        title: 'Audio extracted to WAV',
        description: `${fileName} (${formatMediaTime(durationSeconds)}, ${formatFileSize(blob.size)}).`,
        variant: 'success',
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'This browser could not decode an audio track from this video container.',
      );
    } finally {
      setExtractingQuick(false);
    }
  };

  const handleDownloadSplitZip = async () => {
    if (results.length < 2) return;
    setZipping(true);
    try {
      const zip = await createZipFromOutputs(
        results.map((r, i) => ({
          id: `video-part-${i}`,
          label: r.label,
          fileName: r.fileName,
          mimeType: r.mimeType,
          kind: 'file',
          blob: r.blob,
          sizeBytes: r.sizeBytes,
        })),
        'tuttotools-split-video.zip',
      );
      downloadBlob(zip.blob, zip.fileName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create ZIP archive.');
    } finally {
      setZipping(false);
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <MediaCapabilityBanner
            title="Detected Browser Video Studio Support"
            items={[
              {
                label: 'Canvas Stream Capture & Transforms',
                supported: capabilities.hasCanvasCaptureStream,
              },
              {
                label: 'MediaRecorder Video Export',
                supported: canEncodeVideo,
                detail: canEncodeVideo
                  ? videoFormats.slice(0, 2).map((f) => f.label).join(', ')
                  : 'Unsupported in this browser',
              },
              {
                label: 'Audio Track Preservation & Gain',
                supported: capabilities.hasAudioContext,
                detail: capabilities.hasAudioContext ? 'Via Web Audio capture' : 'Video only',
              },
            ]}
            warning="Browser-local video editing re-encodes the selected segment in real time using Canvas + MediaRecorder (not lossless stream-copy). Maximum clip length per export is 3 minutes to keep browser memory safe."
          />

          <FileUploader
            files={files}
            onFilesSelected={handleFilesSelected}
            onRemoveFile={resetAll}
            onClearAll={resetAll}
            validationRules={VIDEO_RULE}
            validationErrors={validationErrors.map((msg) => ({
              code: 'UNSUPPORTED_MIME',
              message: msg,
            }))}
            multiple={false}
            title="Drop a browser-playable video file (MP4, WebM, MOV — up to 200 MB)"
            description="Trim, split, rotate, flip, adjust speed/volume, or extract frames & WAV audio locally."
          />

          {error && <DevErrorBanner title="Video Studio Error" message={error} />}

          {metadata && sourceUrl && (
            <>
              <MediaMetadataPanel
                items={[
                  { label: 'Resolution', value: `${metadata.width} × ${metadata.height}` },
                  { label: 'Duration', value: formatMediaTime(metadata.duration) },
                  { label: 'Source Size', value: formatFileSize(metadata.sizeBytes) },
                  {
                    label: 'Est. Output',
                    value: estimatedOutput
                      ? `${formatMediaTime(estimatedOutput.durationSeconds)} · ~${formatFileSize(estimatedOutput.estBytes)}`
                      : metadata.mimeType,
                  },
                ]}
              />

              {/* Mode Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Video editing mode"
                  className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-100 p-1 sm:w-auto dark:border-slate-800 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'trim'}
                    onClick={() => {
                      setMode('trim');
                      setError(null);
                    }}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition sm:flex-initial ${
                      mode === 'trim'
                        ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <Scissors className="h-4 w-4" aria-hidden="true" />
                    Trim Clip
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'split'}
                    onClick={() => {
                      setMode('split');
                      setError(null);
                    }}
                    className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition sm:flex-initial ${
                      mode === 'split'
                        ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                    }`}
                  >
                    <SplitSquareHorizontal className="h-4 w-4" aria-hidden="true" />
                    Split Video
                  </button>
                </div>

                {/* Quick Frame & Audio Extraction */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || extractingQuick}
                    onClick={() => void handleExtractFrame()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    Extract Frame (PNG)
                  </button>
                  <button
                    type="button"
                    disabled={busy || extractingQuick || !capabilities.hasAudioContext}
                    onClick={() => void handleExtractAudio()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    <Music className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                    Extract Audio (WAV)
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
                <video
                  ref={videoElRef}
                  src={sourceUrl}
                  controls
                  playsInline
                  onTimeUpdate={handleTimeUpdate}
                  onPause={() => setIsPreviewing(false)}
                  onEnded={() => setIsPreviewing(false)}
                  style={previewTransformStyle}
                  className="mx-auto max-h-[380px] w-full transition-transform duration-150"
                />
              </div>

              <VideoThumbnailTimeline
                thumbnails={thumbnails}
                loading={loadingThumbs}
                duration={metadata.duration}
                startSec={mode === 'trim' ? startSec : 0}
                endSec={mode === 'trim' ? endSec : metadata.duration}
                playheadSec={playheadSec}
                splitPointSec={mode === 'split' ? splitPointSec : null}
                onStartChange={setStartSec}
                onEndChange={setEndSec}
                onSeek={handleSeek}
              />

              {mode === 'trim' ? (
                <MediaTimelineControls
                  duration={metadata.duration}
                  startSec={startSec}
                  endSec={endSec}
                  onStartChange={setStartSec}
                  onEndChange={setEndSec}
                  validation={rangeValidation}
                  isPreviewing={isPreviewing}
                  onTogglePreview={handleTogglePreview}
                  maxSegmentHint={`Max ${MEDIA_LIMITS.MAX_VIDEO_TRIM_SECONDS}s per export`}
                />
              ) : (
                <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Split Point
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        Part 1: 00:00.0 → {formatMediaTime(splitPointSec)} · Part 2:{' '}
                        {formatMediaTime(splitPointSec)} → {formatMediaTime(metadata.duration)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setSplitPointSec(
                          Number((playheadSec ?? metadata.duration / 2).toFixed(2)),
                        )
                      }
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                    >
                      Set Split at Playhead ({formatMediaTime(playheadSec ?? metadata.duration / 2)})
                    </button>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      aria-label="Video split point slider"
                      min={0.2}
                      max={Math.max(0.4, metadata.duration - 0.2)}
                      step={0.1}
                      value={splitPointSec}
                      onChange={(e) => setSplitPointSec(Number(e.target.value))}
                      className="h-11 w-full accent-indigo-600"
                    />
                    <input
                      type="number"
                      aria-label="Video split point seconds"
                      min={0.2}
                      max={Math.max(0.4, metadata.duration - 0.2)}
                      step={0.1}
                      value={Number(splitPointSec.toFixed(2))}
                      onChange={(e) => setSplitPointSec(Number(e.target.value) || 0.2)}
                      className="min-h-11 w-24 shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </section>
              )}

              <CollapsibleMediaPanel
                title="Transform, Speed, Audio & Export"
                summary={`${rotation}°${flipHorizontal ? ' · Flip H' : ''}${flipVertical ? ' · Flip V' : ''} · ${playbackSpeed}× · ${preserveAudio ? `Vol ${volumePercent}%` : 'Muted'}`}
                defaultOpenMobile={false}
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Rotation & Flip
                      </span>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            setRotation((r) => (((r + 90) % 360) as 0 | 90 | 180 | 270))
                          }
                          aria-label="Rotate video 90 degrees"
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                          {rotation}°
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-pressed={flipHorizontal}
                          onClick={() => setFlipHorizontal((v) => !v)}
                          className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-xs font-semibold ${
                            flipHorizontal
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200'
                              : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                          }`}
                        >
                          <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Flip H
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-pressed={flipVertical}
                          onClick={() => setFlipVertical((v) => !v)}
                          className={`inline-flex min-h-11 items-center gap-1 rounded-lg border px-3 text-xs font-semibold ${
                            flipVertical
                              ? 'border-indigo-500 bg-indigo-50 text-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200'
                              : 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
                          }`}
                        >
                          <FlipVertical2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Flip V
                        </button>
                      </div>
                    </div>

                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Playback Speed ({playbackSpeed}×)
                      <select
                        aria-label="Video playback speed"
                        value={playbackSpeed}
                        disabled={busy}
                        onChange={(e) => setPlaybackSpeed(Number(e.target.value))}
                        className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {[0.5, 0.75, 1, 1.25, 1.5, 2].map((factor) => (
                          <option key={factor} value={factor}>
                            {factor}× {factor === 1 ? '(Normal)' : ''}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Resolution Limit
                      <select
                        aria-label="Output resolution limit"
                        value={targetWidth}
                        disabled={busy}
                        onChange={(e) => setTargetWidth(Number(e.target.value))}
                        className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        <option value={0}>Keep Original ({metadata.width}×{metadata.height})</option>
                        <option value={1920}>1080p Full HD (max 1920px)</option>
                        <option value={1280}>720p HD (max 1280px)</option>
                        <option value={854}>480p SD (max 854px)</option>
                      </select>
                    </label>

                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          {preserveAudio && volumePercent > 0 ? (
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          Audio Volume
                        </span>
                        <span className="font-mono tabular-nums">
                          {preserveAudio ? `${volumePercent}%` : 'Muted'}
                        </span>
                      </div>
                      <input
                        aria-label="Video audio volume"
                        type="range"
                        min={0}
                        max={200}
                        step={5}
                        value={preserveAudio ? volumePercent : 0}
                        disabled={busy}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setVolumePercent(val);
                          setPreserveAudio(val > 0);
                        }}
                        className="mt-1.5 h-11 w-full accent-indigo-600"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <div className="flex flex-wrap items-end gap-4">
                      <div>
                        <label
                          htmlFor="trim-video-format"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Output Container / Codec
                        </label>
                        <select
                          id="trim-video-format"
                          value={selectedFormat?.id ?? ''}
                          onChange={(e) => setSelectedFormatId(e.target.value)}
                          disabled={busy || !canEncodeVideo}
                          className="mt-1.5 min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          {videoFormats.length > 0 ? (
                            videoFormats.map((fmt) => (
                              <option key={fmt.id} value={fmt.id}>
                                {fmt.label}
                              </option>
                            ))
                          ) : (
                            <option value="">No supported MediaRecorder video codec</option>
                          )}
                        </select>
                      </div>

                      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={!preserveAudio}
                          onChange={(e) => setPreserveAudio(!e.target.checked)}
                          disabled={busy}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        Mute video audio
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          !canEncodeVideo ||
                          busy ||
                          (mode === 'trim' ? !rangeValidation.valid : !splitValid)
                        }
                        onClick={() => void handleExport()}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-700 px-5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        <Film className="h-4 w-4" aria-hidden="true" />
                        {busy
                          ? 'Re-encoding Video...'
                          : mode === 'trim'
                            ? 'Export Trimmed Video'
                            : 'Export 2 Split Videos'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={resetAll}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reset
                      </button>
                    </div>
                  </div>
                </div>
              </CollapsibleMediaPanel>
            </>
          )}

          {busy && (
            <MediaProgressBar
              percent={progress.percent}
              message={progress.message}
              onCancel={() => abortRef.current?.abort()}
            />
          )}

          {extractedFrame && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Extracted Frame ({extractedFrame.width}×{extractedFrame.height})
                  </p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {extractedFrame.fileName} · {formatMediaTime(extractedFrame.timeSec)} ·{' '}
                    {formatFileSize(extractedFrame.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadBlob(extractedFrame.blob, extractedFrame.fileName)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download PNG
                </button>
              </div>
              <img
                src={extractedFrame.previewUrl}
                alt={`Captured frame at ${formatMediaTime(extractedFrame.timeSec)}`}
                className="mt-3 max-h-64 rounded-lg border border-slate-200 object-contain dark:border-slate-800"
              />
            </div>
          )}

          {extractedAudio && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Extracted Audio Track
                  </p>
                  <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {extractedAudio.fileName} · {formatMediaTime(extractedAudio.durationSeconds)} ·{' '}
                    {formatFileSize(extractedAudio.blob.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadBlob(extractedAudio.blob, extractedAudio.fileName)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download WAV
                </button>
              </div>
              <audio controls src={extractedAudio.previewUrl} className="mt-3 w-full" />
            </div>
          )}

          {results.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <DevSuccessBanner
                    title={
                      results.length === 1
                        ? 'Trimmed video ready'
                        : `${results.length} split video clips ready`
                    }
                    detail={
                      results.length === 1
                        ? `${results[0].fileName} · ${results[0].width}×${results[0].height} · ${formatMediaTime(results[0].durationSeconds)} · ${formatFileSize(results[0].sizeBytes)} · ${results[0].audioIncluded ? 'Audio preserved' : 'Video only'}`
                        : `Total output: ${formatFileSize(results.reduce((acc, r) => acc + r.sizeBytes, 0))}`
                    }
                  />
                </div>
                {results.length > 1 && (
                  <button
                    type="button"
                    disabled={zipping}
                    onClick={() => void handleDownloadSplitZip()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-4 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                  >
                    <Archive className="h-4 w-4" aria-hidden="true" />
                    {zipping ? 'Bundling ZIP...' : 'Download Both (ZIP)'}
                  </button>
                )}
              </div>

              {results.map((item, idx) => (
                <div
                  key={`${item.fileName}-${idx}`}
                  className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  {item.note && (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
                      {item.note}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {item.label}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {item.fileName} · {item.width}×{item.height} ·{' '}
                        {formatMediaTime(item.durationSeconds)} · {formatFileSize(item.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadBlob(item.blob, item.fileName)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download Video
                    </button>
                  </div>
                  <video
                    src={item.previewUrl}
                    controls
                    playsInline
                    className="max-h-[320px] w-full rounded-lg bg-black"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      }
    />
  );
}
