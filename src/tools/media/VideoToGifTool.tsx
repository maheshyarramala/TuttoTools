import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Clapperboard,
  Download,
  Film,
  Images,
  Play,
  RefreshCw,
  Square,
  Trash2,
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
  downloadBlob,
  formatFileSize,
  generateOutputFilename,
  ObjectUrlManager,
} from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import {
  detectMediaCapabilities,
  formatMediaTime,
  MEDIA_LIMITS,
  validateTrimRange,
} from '../../services/media/codecSupportService';
import {
  encodeFramesToGif,
  estimateGifSizeBytes,
  type GifEncodeResult,
} from '../../services/media/gifEncoderService';
import {
  calculateScaledDimensions,
  extractImageSequenceFramesForGif,
  extractVideoFramesForGif,
  extractVideoThumbnails,
  probeVideoMetadata,
  type VideoMetadata,
  type VideoTimelineThumbnail,
} from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_GIF_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

const IMAGE_SEQUENCE_RULE: FileValidationRule = {
  allowedExtensions: ['.png', '.jpg', '.jpeg', '.webp'],
  allowedMimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
  maxFileSizeBytes: 25 * 1024 * 1024,
  maxTotalSizeBytes: 150 * 1024 * 1024,
  maxFiles: 100,
  verifySignature: false,
};

type GifSourceMode = 'video' | 'images';

interface SequenceImageItem {
  fileItem: ValidatedFileItem;
  previewUrl: string;
}

const LARGE_GIF_WARNING_BYTES = 5 * 1024 * 1024;
const LARGE_GIF_WARNING_FRAMES = 150;

export default function VideoToGifTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectMediaCapabilities(), []);

  const [urlManager] = useState(() => new ObjectUrlManager());
  const [sourceMode, setSourceMode] = useState<GifSourceMode>('video');

  // Video source state
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [thumbnails, setThumbnails] = useState<VideoTimelineThumbnail[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [playheadSec, setPlayheadSec] = useState<number | null>(null);
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);

  // Image sequence state
  const [sequenceItems, setSequenceItems] = useState<SequenceImageItem[]>([]);
  const [seqPreviewPlaying, setSeqPreviewPlaying] = useState(false);
  const [seqPreviewIdx, setSeqPreviewIdx] = useState(0);

  // Shared GIF settings
  const [fps, setFps] = useState(10);
  const [targetWidth, setTargetWidth] = useState(480);
  const [maxColors, setMaxColors] = useState<64 | 128 | 256>(128);
  const [quality, setQuality] = useState<'fast' | 'balanced' | 'high'>('balanced');
  const [loop, setLoop] = useState(true);

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [error, setError] = useState<string | null>(null);
  const [gifResult, setGifResult] = useState<
    (GifEncodeResult & { previewUrl: string; fileName: string; width: number; height: number }) | null
  >(null);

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
    if (!seqPreviewPlaying || sequenceItems.length < 2) return;
    const intervalMs = Math.max(50, Math.round(1000 / Math.max(1, fps)));
    const timer = window.setInterval(() => {
      setSeqPreviewIdx((prev) => (prev + 1) % sequenceItems.length);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [seqPreviewPlaying, sequenceItems.length, fps]);

  const rangeValidation = useMemo(
    () =>
      metadata
        ? validateTrimRange(startSec, endSec, metadata.duration, {
            minSegmentSec: 0.2,
            maxSegmentSec: MEDIA_LIMITS.MAX_GIF_DURATION_SECONDS,
          })
        : { valid: false, segmentDuration: 0 },
    [metadata, startSec, endSec],
  );

  const outputPlan = useMemo(() => {
    if (sourceMode === 'video') {
      if (!metadata) return null;
      const dims = calculateScaledDimensions(metadata.width, metadata.height, targetWidth);
      const frameCount = Math.max(2, Math.round(rangeValidation.segmentDuration * fps));
      const estBytes = estimateGifSizeBytes(dims.width, dims.height, frameCount, maxColors);
      return {
        width: dims.width,
        height: dims.height,
        frameCount,
        exceedsFrames: frameCount > MEDIA_LIMITS.MAX_GIF_FRAMES,
        estBytes,
        isLargeWarning:
          estBytes > LARGE_GIF_WARNING_BYTES || frameCount > LARGE_GIF_WARNING_FRAMES,
      };
    }

    if (sequenceItems.length === 0) return null;
    const estHeight = Math.round((targetWidth * 9) / 16);
    const frameCount = sequenceItems.length;
    const estBytes = estimateGifSizeBytes(targetWidth, estHeight, frameCount, maxColors);
    return {
      width: targetWidth,
      height: estHeight,
      frameCount,
      exceedsFrames: frameCount > MEDIA_LIMITS.MAX_GIF_FRAMES,
      estBytes,
      isLargeWarning:
        estBytes > LARGE_GIF_WARNING_BYTES || frameCount > LARGE_GIF_WARNING_FRAMES,
    };
  }, [sourceMode, metadata, targetWidth, rangeValidation.segmentDuration, fps, maxColors, sequenceItems.length]);

  const stopPreview = () => {
    videoElRef.current?.pause();
    setIsPreviewing(false);
    setSeqPreviewPlaying(false);
  };

  const resetAll = () => {
    stopPreview();
    abortRef.current?.abort();
    thumbAbortRef.current?.abort();
    thumbRevokeRef.current?.();
    thumbRevokeRef.current = null;
    urlManager.revokeAll();
    setFiles([]);
    setSequenceItems([]);
    setSeqPreviewIdx(0);
    setValidationErrors([]);
    setMetadata(null);
    setSourceUrl(null);
    setThumbnails([]);
    setLoadingThumbs(false);
    setPlayheadSec(null);
    setStartSec(0);
    setEndSec(0);
    setError(null);
    setGifResult(null);
  };

  const handleVideoFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_GIF_RULE);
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
      setEndSec(
        Number(Math.min(probed.duration, 5, MEDIA_LIMITS.MAX_GIF_DURATION_SECONDS).toFixed(2)),
      );
      setTargetWidth(Math.min(480, probed.width));

      const thumbController = new AbortController();
      thumbAbortRef.current = thumbController;
      setLoadingThumbs(true);
      void extractVideoThumbnails(item.file, probed, {
        count: 8,
        width: 140,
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
          // Graceful fallback if thumbnails cannot be extracted
        })
        .finally(() => {
          if (!thumbController.signal.aborted) setLoadingThumbs(false);
        });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load selected video.');
    }
  };

  const handleSequenceFilesSelected = async (incoming: File[] | FileList) => {
    setError(null);
    const existingFileItems = sequenceItems.map((item) => item.fileItem);
    const checked = await validateFiles(
      Array.from(incoming),
      existingFileItems,
      IMAGE_SEQUENCE_RULE,
    );
    if (checked.errors.length > 0) {
      setValidationErrors(checked.errors.map((e) => e.message));
    } else {
      setValidationErrors([]);
    }
    if (checked.accepted.length === 0) return;

    const added: SequenceImageItem[] = checked.accepted.map((fileItem) => ({
      fileItem,
      previewUrl: urlManager.create(fileItem.file),
    }));
    setSequenceItems((prev) => [...prev, ...added]);
    setGifResult(null);
  };

  const removeSequenceItem = (id: string) => {
    setSeqPreviewPlaying(false);
    setSequenceItems((prev) => {
      const target = prev.find((i) => i.fileItem.id === id);
      if (target) urlManager.revoke(target.previewUrl);
      const next = prev.filter((i) => i.fileItem.id !== id);
      setSeqPreviewIdx((idx) => (next.length === 0 ? 0 : Math.min(idx, next.length - 1)));
      return next;
    });
  };

  const moveSequenceItem = (index: number, direction: -1 | 1) => {
    setSequenceItems((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleTogglePreview = () => {
    const el = videoElRef.current;
    if (!el || !rangeValidation.valid) return;
    if (isPreviewing) {
      stopPreview();
      return;
    }
    el.currentTime = startSec;
    setPlayheadSec(startSec);
    setIsPreviewing(true);
    void el.play().catch(() => setIsPreviewing(false));
  };

  const handleSeek = (sec: number) => {
    setPlayheadSec(sec);
    if (videoElRef.current) videoElRef.current.currentTime = sec;
  };

  const handleTimeUpdate = () => {
    const el = videoElRef.current;
    if (!el) return;
    setPlayheadSec(el.currentTime);
    if (isPreviewing && el.currentTime >= endSec) {
      el.pause();
      setIsPreviewing(false);
    }
  };

  const handleGenerateGif = async () => {
    if (sourceMode === 'video' && (!files[0] || !metadata || !rangeValidation.valid)) return;
    if (sourceMode === 'images' && sequenceItems.length < 2) {
      setError('Add at least 2 images to build an animated GIF sequence.');
      return;
    }
    if (outputPlan?.exceedsFrames) return;

    stopPreview();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (gifResult?.previewUrl) {
      urlManager.revoke(gifResult.previewUrl);
      setGifResult(null);
    }

    setBusy(true);
    setError(null);
    setProgress({ percent: 2, message: 'Preparing frame extraction...' });

    try {
      const extracted =
        sourceMode === 'video'
          ? await extractVideoFramesForGif(files[0].file, metadata!, {
              startSec,
              endSec,
              fps,
              targetWidth,
              signal: controller.signal,
              onProgress: (percent, message) => setProgress({ percent, message }),
            })
          : await extractImageSequenceFramesForGif(
              sequenceItems.map((s) => s.fileItem.file),
              {
                fps,
                targetWidth,
                signal: controller.signal,
                onProgress: (percent, message) => setProgress({ percent, message }),
              },
            );

      const encoded = await encodeFramesToGif(extracted.frames, {
        width: extracted.width,
        height: extracted.height,
        delayMs: extracted.delayMs,
        maxColors,
        quality,
        loop,
        signal: controller.signal,
        onProgress: (percent, message) => setProgress({ percent, message }),
      });

      const previewUrl = urlManager.create(encoded.blob);
      const baseName =
        sourceMode === 'video' ? files[0].name : sequenceItems[0]?.fileItem.name ?? 'sequence';
      const fileName = generateOutputFilename(baseName, 'animated', '.gif');
      setGifResult({
        ...encoded,
        previewUrl,
        fileName,
        width: extracted.width,
        height: extracted.height,
      });
      showToast({
        title: 'Animated GIF ready',
        description: `Encoded ${encoded.frameCount} frames (${formatFileSize(encoded.sizeBytes)}).`,
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'GIF conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  const activeSequencePreview = sequenceItems[seqPreviewIdx] ?? sequenceItems[0] ?? null;

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <MediaCapabilityBanner
            title="Local GIF Maker (GIF89a)"
            items={[
              {
                label: 'Video & Image Sequence Support',
                supported: true,
                detail: `Max ${MEDIA_LIMITS.MAX_GIF_DURATION_SECONDS}s / ${MEDIA_LIMITS.MAX_GIF_FRAMES} frames`,
              },
              {
                label: 'GIF89a Worker Encoding',
                supported: capabilities.hasWorker,
                detail: capabilities.hasWorker
                  ? 'Off-main-thread Web Worker'
                  : 'Main-thread fallback',
              },
            ]}
            warning="GIF files store palette-indexed frames and grow rapidly in size. Exports are memory-guarded to 300 frames (max width 960px) and can be cancelled at any time."
          />

          {/* Source Mode Switcher */}
          <div
            role="tablist"
            aria-label="GIF source mode"
            className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-100 p-1 sm:w-auto dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'video'}
              onClick={() => {
                setSourceMode('video');
                setError(null);
                setSeqPreviewPlaying(false);
              }}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition sm:flex-initial ${
                sourceMode === 'video'
                  ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Film className="h-4 w-4" aria-hidden="true" />
              From Video
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'images'}
              onClick={() => {
                setSourceMode('images');
                setError(null);
                stopPreview();
              }}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition sm:flex-initial ${
                sourceMode === 'images'
                  ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Images className="h-4 w-4" aria-hidden="true" />
              From Image Sequence
            </button>
          </div>

          {sourceMode === 'video' ? (
            <FileUploader
              files={files}
              onFilesSelected={handleVideoFilesSelected}
              onRemoveFile={resetAll}
              onClearAll={resetAll}
              validationRules={VIDEO_GIF_RULE}
              validationErrors={validationErrors.map((msg) => ({
                code: 'UNSUPPORTED_MIME',
                message: msg,
              }))}
              multiple={false}
              title="Drop a short video clip (MP4, WebM, MOV — up to 200 MB)"
              description="Frames are extracted and encoded into GIF89a 100% locally in your browser."
            />
          ) : (
            <FileUploader
              files={sequenceItems.map((s) => s.fileItem)}
              onFilesSelected={handleSequenceFilesSelected}
              onRemoveFile={removeSequenceItem}
              onClearAll={resetAll}
              validationRules={IMAGE_SEQUENCE_RULE}
              validationErrors={validationErrors.map((msg) => ({
                code: 'UNSUPPORTED_MIME',
                message: msg,
              }))}
              multiple
              title="Drop 2–100 PNG, JPEG, or WebP images to animate"
              description="Reorder frames, preview animation timing, and encode into GIF89a locally."
            />
          )}

          {error && <DevErrorBanner title="GIF Maker Error" message={error} />}

          {/* Video Source Stage */}
          {sourceMode === 'video' && metadata && sourceUrl && (
            <>
              <MediaMetadataPanel
                items={[
                  { label: 'Source Size', value: `${metadata.width} × ${metadata.height}` },
                  { label: 'Duration', value: formatMediaTime(metadata.duration) },
                  {
                    label: 'Output GIF Size',
                    value: outputPlan ? `${outputPlan.width} × ${outputPlan.height}` : '—',
                  },
                  {
                    label: 'Est. Frames / Size',
                    value: outputPlan
                      ? `${outputPlan.frameCount} fr · ~${formatFileSize(outputPlan.estBytes)}`
                      : '—',
                  },
                ]}
              />

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
                <video
                  ref={videoElRef}
                  src={sourceUrl}
                  controls
                  playsInline
                  muted
                  onTimeUpdate={handleTimeUpdate}
                  onPause={() => setIsPreviewing(false)}
                  onEnded={() => setIsPreviewing(false)}
                  className="mx-auto max-h-[340px] w-full"
                />
              </div>

              <VideoThumbnailTimeline
                thumbnails={thumbnails}
                loading={loadingThumbs}
                duration={metadata.duration}
                startSec={startSec}
                endSec={endSec}
                playheadSec={playheadSec}
                onStartChange={setStartSec}
                onEndChange={setEndSec}
                onSeek={handleSeek}
              />

              <MediaTimelineControls
                duration={metadata.duration}
                startSec={startSec}
                endSec={endSec}
                onStartChange={setStartSec}
                onEndChange={setEndSec}
                validation={rangeValidation}
                isPreviewing={isPreviewing}
                onTogglePreview={handleTogglePreview}
                maxSegmentHint={`Max ${MEDIA_LIMITS.MAX_GIF_DURATION_SECONDS}s clip`}
              />
            </>
          )}

          {/* Image Sequence Stage */}
          {sourceMode === 'images' && sequenceItems.length > 0 && (
            <div className="space-y-4">
              <MediaMetadataPanel
                items={[
                  { label: 'Frames', value: `${sequenceItems.length} images` },
                  {
                    label: 'Animation Length',
                    value: formatMediaTime(sequenceItems.length / Math.max(1, fps)),
                  },
                  { label: 'Target Width', value: `${targetWidth} px` },
                  {
                    label: 'Est. GIF Size',
                    value: outputPlan ? `~${formatFileSize(outputPlan.estBytes)}` : '—',
                  },
                ]}
              />

              {/* Live Animated Sequence Preview */}
              {activeSequencePreview && (
                <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Live Frame Preview
                      </h3>
                      <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        Frame {seqPreviewIdx + 1} / {sequenceItems.length} · {fps} FPS
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={sequenceItems.length < 2}
                      onClick={() => setSeqPreviewPlaying((p) => !p)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {seqPreviewPlaying ? (
                        <>
                          <Square className="h-3.5 w-3.5" aria-hidden="true" />
                          Stop Preview
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          Play Sequence
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex justify-center rounded-lg bg-slate-100 p-3 dark:bg-slate-950">
                    <img
                      src={activeSequencePreview.previewUrl}
                      alt={`Frame ${seqPreviewIdx + 1}: ${activeSequencePreview.fileItem.name}`}
                      className="max-h-64 rounded object-contain"
                    />
                  </div>
                </section>
              )}

              {/* Reorderable Frame List */}
              <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
                  Frame Order ({sequenceItems.length})
                </h3>
                <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {sequenceItems.map((item, idx) => (
                    <li
                      key={item.fileItem.id}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="w-6 shrink-0 font-mono text-xs text-slate-500 tabular-nums">
                          #{idx + 1}
                        </span>
                        <img
                          src={item.previewUrl}
                          alt={item.fileItem.name}
                          className="h-10 w-10 shrink-0 rounded border border-slate-200 object-cover dark:border-slate-700"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                            {item.fileItem.name}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {formatFileSize(item.fileItem.size)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0 || busy}
                          aria-label={`Move ${item.fileItem.name} up`}
                          onClick={() => moveSequenceItem(idx, -1)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sequenceItems.length - 1 || busy}
                          aria-label={`Move ${item.fileItem.name} down`}
                          onClick={() => moveSequenceItem(idx, 1)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Remove ${item.fileItem.name}`}
                          onClick={() => removeSequenceItem(item.fileItem.id)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}

          {/* Shared GIF Encoding Settings */}
          {((sourceMode === 'video' && metadata) ||
            (sourceMode === 'images' && sequenceItems.length > 0)) && (
            <CollapsibleMediaPanel
              title="GIF Frame Rate, Size & Quality"
              summary={`${fps} FPS · ${targetWidth}px · ${maxColors} colors · ${loop ? 'Loop' : 'Once'}`}
              defaultOpenMobile={true}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="gif-fps"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Frame Rate ({fps} FPS)
                    </label>
                    <input
                      id="gif-fps"
                      type="range"
                      min={sourceMode === 'images' ? 1 : 2}
                      max={20}
                      step={1}
                      value={fps}
                      disabled={busy}
                      onChange={(e) => setFps(Number(e.target.value))}
                      className="mt-1.5 h-11 w-full accent-indigo-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="gif-width"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Output Width ({targetWidth}px)
                    </label>
                    <input
                      id="gif-width"
                      type="range"
                      min={MEDIA_LIMITS.MIN_GIF_WIDTH}
                      max={
                        sourceMode === 'video' && metadata
                          ? Math.min(MEDIA_LIMITS.MAX_GIF_WIDTH, metadata.width)
                          : MEDIA_LIMITS.MAX_GIF_WIDTH
                      }
                      step={16}
                      value={
                        sourceMode === 'video' && metadata
                          ? Math.min(targetWidth, metadata.width)
                          : targetWidth
                      }
                      disabled={busy}
                      onChange={(e) => setTargetWidth(Number(e.target.value))}
                      className="mt-1.5 h-11 w-full accent-indigo-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="gif-colors"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Color Palette
                    </label>
                    <select
                      id="gif-colors"
                      value={maxColors}
                      disabled={busy}
                      onChange={(e) => setMaxColors(Number(e.target.value) as 64 | 128 | 256)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value={64}>64 Colors (Smallest)</option>
                      <option value={128}>128 Colors (Balanced)</option>
                      <option value={256}>256 Colors (Best Quality)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="gif-quality"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Quantization Mode
                    </label>
                    <select
                      id="gif-quality"
                      value={quality}
                      disabled={busy}
                      onChange={(e) => setQuality(e.target.value as 'fast' | 'balanced' | 'high')}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value="fast">Fast (RGB444)</option>
                      <option value="balanced">Balanced (RGB565)</option>
                      <option value="high">High (RGB565)</option>
                    </select>
                  </div>
                </div>

                {outputPlan?.exceedsFrames && (
                  <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                    {outputPlan.frameCount} frames exceeds the {MEDIA_LIMITS.MAX_GIF_FRAMES}-frame
                    limit. Reduce FPS or shorten the clip.
                  </p>
                )}

                {outputPlan && !outputPlan.exceedsFrames && outputPlan.isLargeWarning && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Large GIF warning: estimated ~{formatFileSize(outputPlan.estBytes)} (
                      {outputPlan.frameCount} frames). Lowering output width, FPS, or color palette
                      will reduce file size and encoding time.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={loop}
                      disabled={busy}
                      onChange={(e) => setLoop(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Loop GIF infinitely
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        busy ||
                        Boolean(outputPlan?.exceedsFrames) ||
                        (sourceMode === 'video'
                          ? !rangeValidation.valid
                          : sequenceItems.length < 2)
                      }
                      onClick={() => void handleGenerateGif()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-700 px-5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <Clapperboard className="h-4 w-4" aria-hidden="true" />
                      {busy ? 'Generating GIF...' : 'Create Animated GIF'}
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
          )}

          {busy && (
            <MediaProgressBar
              percent={progress.percent}
              message={progress.message}
              onCancel={() => abortRef.current?.abort()}
            />
          )}

          {gifResult && (
            <div className="space-y-3">
              <DevSuccessBanner
                title="Animated GIF created locally"
                detail={`${gifResult.fileName} · ${gifResult.width}×${gifResult.height} · ${gifResult.frameCount} frames · Actual size: ${formatFileSize(gifResult.sizeBytes)}`}
              />
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {gifResult.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadBlob(gifResult.blob, gifResult.fileName)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download GIF
                  </button>
                </div>
                <div className="mt-3 flex justify-center rounded-lg bg-slate-100 p-4 dark:bg-slate-950">
                  <img
                    src={gifResult.previewUrl}
                    alt="Generated animated GIF preview"
                    className="max-h-[340px] rounded border border-slate-200 dark:border-slate-800"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
