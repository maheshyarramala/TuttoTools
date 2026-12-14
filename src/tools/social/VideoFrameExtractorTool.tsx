import JSZip from 'jszip';
import { AlertTriangle, Camera, Clock, Download, Layers, RefreshCw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DevErrorBanner } from '../../components/developer/DevCodePanel';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { MediaMetadataPanel, MediaProgressBar } from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize, ObjectUrlManager } from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import {
  formatMediaTime,
  MEDIA_LIMITS,
  planIntervalFrames,
  supportsCanvasImageMime,
  validateTimestamp,
} from '../../services/media/codecSupportService';
import {
  extractSingleVideoFrame,
  extractVideoFramesAtTimestamps,
  probeVideoMetadata,
  type ExtractedVideoFrameResult,
  type VideoMetadata,
} from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_FRAME_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

const MAX_GALLERY_FRAMES = MEDIA_LIMITS.MAX_EXTRACTED_FRAMES;

interface CapturedFrameItem extends ExtractedVideoFrameResult {
  id: string;
  previewUrl: string;
}

export default function VideoFrameExtractorTool({ tool }: ToolWorkspaceProps) {
  const supportsWebp = useMemo(() => supportsCanvasImageMime('image/webp'), []);
  const [urlManager] = useState(() => new ObjectUrlManager());
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
  const [intervalSec, setIntervalSec] = useState<number>(2);
  const [manualTimestamp, setManualTimestamp] = useState<string>('0.0');
  const [frames, setFrames] = useState<CapturedFrameItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const remainingCapacity = Math.max(0, MAX_GALLERY_FRAMES - frames.length);

  const intervalPlan = useMemo(() => {
    if (!metadata) return null;
    return planIntervalFrames(metadata.duration, intervalSec, MAX_GALLERY_FRAMES);
  }, [metadata, intervalSec]);

  const resetAll = () => {
    abortRef.current?.abort();
    urlManager.revokeAll();
    setFiles([]);
    setValidationErrors([]);
    setMetadata(null);
    setSourceUrl(null);
    setFrames([]);
    setManualTimestamp('0.0');
    setError(null);
  };

  const clearGallery = () => {
    frames.forEach((f) => urlManager.revoke(f.previewUrl));
    setFrames([]);
  };

  const handleFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_FRAME_RULE);
    if (checked.errors.length > 0) {
      setValidationErrors(checked.errors.map((e) => e.message));
      return;
    }
    const item = checked.accepted[0];
    if (!item) return;

    setFiles([item]);
    try {
      const probed = await probeVideoMetadata(item.file);
      setMetadata(probed);
      setSourceUrl(urlManager.create(item.file));
      setManualTimestamp('0.0');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read selected video.');
    }
  };

  const extractManualTime = async (targetTime: number) => {
    if (!files[0] || !metadata) return;
    if (remainingCapacity <= 0) {
      setError(
        `Gallery limit of ${MAX_GALLERY_FRAMES} frames reached to protect browser memory. Remove or clear existing frames before extracting more.`,
      );
      return;
    }
    const timeCheck = validateTimestamp(targetTime, metadata.duration);
    if (!timeCheck.valid) {
      setError(timeCheck.error ?? 'Timestamp is outside the video duration.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBusy(true);
    setError(null);
    setProgress({ percent: 35, message: `Capturing frame at ${formatMediaTime(timeCheck.clampedSec)}...` });
    try {
      const frame = await extractSingleVideoFrame(files[0].file, metadata, timeCheck.clampedSec, {
        mimeType,
        quality: 0.94,
        signal: controller.signal,
      });
      const previewUrl = urlManager.create(frame.blob);
      setFrames((prev) => [
        { ...frame, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, previewUrl },
        ...prev,
      ]);
      showToast({
        title: 'Frame captured',
        description: `Saved full-resolution frame at ${formatMediaTime(frame.timeSec)}.`,
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Frame capture failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleCapturePlayhead = () => {
    const playhead = videoRef.current?.currentTime ?? 0;
    setManualTimestamp(playhead.toFixed(1));
    void extractManualTime(playhead);
  };

  const handleCaptureManualTimestamp = () => {
    const parsed = Number(manualTimestamp);
    void extractManualTime(parsed);
  };

  const handleExtractInterval = async () => {
    if (!files[0] || !metadata) return;
    if (remainingCapacity <= 0) {
      setError(
        `Gallery limit of ${MAX_GALLERY_FRAMES} frames reached to protect browser memory. Clear or remove frames first.`,
      );
      return;
    }
    const plan = planIntervalFrames(metadata.duration, intervalSec, remainingCapacity);
    if (!plan.valid || plan.timestamps.length === 0) {
      setError(plan.error ?? 'Choose a valid frame interval (at least 0.25s).');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBusy(true);
    setError(null);
    setProgress({
      percent: 5,
      message: `Preparing to extract ${plan.timestamps.length} frames every ${intervalSec}s...`,
    });

    try {
      const extractedBatch = await extractVideoFramesAtTimestamps(
        files[0].file,
        metadata,
        plan.timestamps,
        {
          mimeType,
          quality: 0.94,
          signal: controller.signal,
          onProgress: (percent, message) => setProgress({ percent, message }),
        },
      );
      const mapped: CapturedFrameItem[] = extractedBatch.map((frame, index) => ({
        ...frame,
        id: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
        previewUrl: urlManager.create(frame.blob),
      }));
      setFrames((prev) => [...mapped, ...prev]);
      showToast({
        title: `Extracted ${mapped.length} frames`,
        description: plan.truncated
          ? `Capped at ${mapped.length} frames to keep browser memory safe (limit: ${MAX_GALLERY_FRAMES}).`
          : 'Download individual frames or export all as a ZIP archive.',
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Interval frame extraction failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFrame = (id: string) => {
    setFrames((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) urlManager.revoke(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const handleDownloadZip = async () => {
    if (frames.length === 0 || isZipping) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      frames.forEach((frame, index) => {
        const ext =
          frame.mimeType === 'image/jpeg' ? 'jpg' : frame.mimeType === 'image/webp' ? 'webp' : 'png';
        const safeName = `frame-${String(index + 1).padStart(2, '0')}-${frame.timeSec.toFixed(1)}s.${ext}`;
        zip.file(safeName, frame.blob);
      });
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const baseName = (metadata?.fileName ?? 'video').replace(/\.[^.]+$/, '');
      downloadBlob(zipBlob, `${baseName}-frames.zip`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to package frames into ZIP.');
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <FileUploader
            files={files}
            onFilesSelected={handleFilesSelected}
            onRemoveFile={resetAll}
            onClearAll={resetAll}
            validationRules={VIDEO_FRAME_RULE}
            validationErrors={validationErrors.map((msg) => ({
              code: 'UNSUPPORTED_MIME',
              message: msg,
            }))}
            multiple={false}
            title="Drop a local video to extract still frames (up to 200 MB)"
            description={`Extract frames at custom intervals or exact timestamps locally. Memory safety cap: ${MAX_GALLERY_FRAMES} frames per gallery.`}
          />

          {error && <DevErrorBanner title="Video Frame Extractor Error" message={error} />}

          {metadata && sourceUrl && (
            <div className="space-y-5">
              <MediaMetadataPanel
                items={[
                  { label: 'Video Resolution', value: `${metadata.width} × ${metadata.height}` },
                  { label: 'Duration', value: formatMediaTime(metadata.duration) },
                  { label: 'Gallery Usage', value: `${frames.length} / ${MAX_GALLERY_FRAMES} frames` },
                  {
                    label: 'Output Format',
                    value:
                      mimeType === 'image/png'
                        ? 'PNG'
                        : mimeType === 'image/webp'
                          ? 'WebP'
                          : 'JPEG',
                  },
                ]}
              />

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
                <video
                  ref={videoRef}
                  src={sourceUrl}
                  controls
                  playsInline
                  aria-label="Source video preview"
                  onTimeUpdate={(e) => setManualTimestamp(e.currentTarget.currentTime.toFixed(1))}
                  className="mx-auto max-h-[340px] w-full"
                />
              </div>

              <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]/85">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor="frame-format"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Image Format
                    </label>
                    <select
                      id="frame-format"
                      value={mimeType}
                      disabled={busy}
                      onChange={(e) =>
                        setMimeType(e.target.value as 'image/png' | 'image/jpeg' | 'image/webp')
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                    >
                      <option value="image/png">PNG (Lossless)</option>
                      <option value="image/jpeg">JPEG (Compact 94%)</option>
                      {supportsWebp && <option value="image/webp">WebP (Compact 94%)</option>}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="frame-interval-sec"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Interval (seconds)
                    </label>
                    <input
                      id="frame-interval-sec"
                      type="number"
                      min={MEDIA_LIMITS.MIN_FRAME_INTERVAL_SECONDS}
                      max={Math.max(1, Math.ceil(metadata.duration))}
                      step={0.25}
                      value={intervalSec}
                      disabled={busy}
                      onChange={(e) => setIntervalSec(Number(e.target.value))}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="frame-manual-time"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Manual Timestamp (sec)
                    </label>
                    <div className="mt-1.5 flex gap-1.5">
                      <input
                        id="frame-manual-time"
                        type="number"
                        min={0}
                        max={Number(metadata.duration.toFixed(2))}
                        step={0.1}
                        value={manualTimestamp}
                        disabled={busy}
                        onChange={(e) => setManualTimestamp(e.target.value)}
                        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                      />
                      <button
                        type="button"
                        disabled={busy || remainingCapacity === 0}
                        onClick={handleCaptureManualTimestamp}
                        aria-label="Extract frame at manual timestamp"
                        className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Clock className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      disabled={busy || remainingCapacity === 0}
                      onClick={handleCapturePlayhead}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" />
                      Capture Playhead
                    </button>
                  </div>
                </div>

                {intervalPlan?.truncated && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Every {intervalSec}s across {formatMediaTime(metadata.duration)} would produce{' '}
                      {intervalPlan.requestedCount} frames. Extraction is capped at{' '}
                      <strong>{MAX_GALLERY_FRAMES} frames</strong> to protect device memory.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Interval preview:{' '}
                    {intervalPlan?.valid
                      ? `${Math.min(intervalPlan.timestamps.length, remainingCapacity)} frame(s) will be extracted (max ${MAX_GALLERY_FRAMES} total).`
                      : intervalPlan?.error ?? 'Enter an interval of 0.25s or more.'}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy || remainingCapacity === 0 || !intervalPlan?.valid}
                      onClick={() => void handleExtractInterval()}
                      className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-4 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50 dark:border-blue-800 dark:bg-blue-950/60 dark:text-sky-300 dark:hover:bg-blue-950"
                    >
                      <Layers className="h-4 w-4" aria-hidden="true" />
                      Extract Every {intervalSec}s
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={resetAll}
                      aria-label="Reset video"
                      className="inline-flex min-h-11 items-center justify-center rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    >
                      <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {busy && (
                <MediaProgressBar
                  percent={progress.percent}
                  message={progress.message}
                  onCancel={() => abortRef.current?.abort()}
                />
              )}

              {frames.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Extracted Frames ({frames.length} / {MAX_GALLERY_FRAMES})
                    </h2>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={clearGallery}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Clear Gallery
                      </button>
                      <button
                        type="button"
                        disabled={isZipping}
                        onClick={() => void handleDownloadZip()}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        {isZipping ? 'Creating ZIP...' : 'Download All as ZIP'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {frames.map((frame) => (
                      <div
                        key={frame.id}
                        className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D172E]/85"
                      >
                        <img
                          src={frame.previewUrl}
                          alt={`Extracted frame at ${formatMediaTime(frame.timeSec)}`}
                          className="aspect-video w-full bg-slate-950 object-contain"
                        />
                        <div className="flex items-center justify-between gap-2 p-3 text-xs">
                          <div>
                            <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {formatMediaTime(frame.timeSec)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {frame.width}×{frame.height} · {formatFileSize(frame.sizeBytes)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => downloadBlob(frame.blob, frame.fileName)}
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-blue-600 px-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFrame(frame.id)}
                              aria-label="Remove extracted frame"
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-rose-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      }
    />
  );
}
