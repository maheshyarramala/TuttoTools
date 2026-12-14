import { Camera, Download, Image as ImageIcon, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { MediaMetadataPanel, MediaProgressBar } from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize, ObjectUrlManager } from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import {
  formatMediaTime,
  MEDIA_LIMITS,
  supportsCanvasImageMime,
  validateTimestamp,
} from '../../services/media/codecSupportService';
import {
  extractSingleVideoFrame,
  extractVideoThumbnails,
  probeVideoMetadata,
  type ExtractedVideoFrameResult,
  type FrameCaptureDimensions,
  type VideoMetadata,
  type VideoTimelineThumbnail,
} from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_THUMB_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

interface ThumbnailDimensionPreset {
  id: string;
  label: string;
  maxWidth?: number;
  targetDimensions?: FrameCaptureDimensions;
}

const DIMENSION_PRESETS: ThumbnailDimensionPreset[] = [
  {
    id: 'youtube-hd',
    label: '1280 × 720 (YouTube HD 16:9)',
    targetDimensions: { width: 1280, height: 720, fit: 'cover' },
  },
  {
    id: 'social-square',
    label: '1080 × 1080 (Social Square 1:1)',
    targetDimensions: { width: 1080, height: 1080, fit: 'cover' },
  },
  {
    id: 'vertical-cover',
    label: '1080 × 1920 (Reels / Shorts 9:16)',
    targetDimensions: { width: 1080, height: 1920, fit: 'cover' },
  },
  {
    id: 'original',
    label: 'Original Video Resolution',
    maxWidth: 0,
  },
  {
    id: 'compact-720',
    label: '720px Max Width (Compact)',
    maxWidth: 720,
  },
];

export default function VideoThumbnailExtractorTool({ tool }: ToolWorkspaceProps) {
  const supportsWebp = useMemo(() => supportsCanvasImageMime('image/webp'), []);
  const [urlManager] = useState(() => new ObjectUrlManager());
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [thumbnails, setThumbnails] = useState<VideoTimelineThumbnail[]>([]);
  const [selectedTime, setSelectedTime] = useState(0);
  const [timestampInput, setTimestampInput] = useState('0.0');
  const [mimeType, setMimeType] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [dimensionPresetId, setDimensionPresetId] = useState<string>('youtube-hd');
  const [busy, setBusy] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [extracted, setExtracted] = useState<(ExtractedVideoFrameResult & { previewUrl: string }) | null>(null);

  const revokeStripRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokeStripRef.current?.();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const activePreset = useMemo(
    () => DIMENSION_PRESETS.find((p) => p.id === dimensionPresetId) ?? DIMENSION_PRESETS[0],
    [dimensionPresetId],
  );

  const resetAll = () => {
    abortRef.current?.abort();
    revokeStripRef.current?.();
    revokeStripRef.current = null;
    urlManager.revokeAll();
    setFiles([]);
    setValidationErrors([]);
    setMetadata(null);
    setSourceUrl(null);
    setThumbnails([]);
    setSelectedTime(0);
    setTimestampInput('0.0');
    setExtracted(null);
    setError(null);
    setProgressMsg('');
  };

  const handleFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_THUMB_RULE);
    if (checked.errors.length > 0) {
      setValidationErrors(checked.errors.map((e) => e.message));
      return;
    }
    const item = checked.accepted[0];
    if (!item) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setFiles([item]);
    setBusy(true);
    setProgressMsg('Probing video metadata and generating cover timeline...');
    try {
      const probed = await probeVideoMetadata(item.file);
      if (controller.signal.aborted) return;
      const defaultTime = Number(Math.min(probed.duration / 2, Math.max(0, probed.duration - 0.1)).toFixed(2));
      setMetadata(probed);
      setSourceUrl(urlManager.create(item.file));
      setSelectedTime(defaultTime);
      setTimestampInput(defaultTime.toFixed(1));

      const strip = await extractVideoThumbnails(item.file, probed, {
        count: 8,
        width: 180,
        signal: controller.signal,
      });
      if (controller.signal.aborted) {
        strip.revokeAll();
        return;
      }
      revokeStripRef.current = strip.revokeAll;
      setThumbnails(strip.thumbnails);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read selected video.');
    } finally {
      setBusy(false);
      setProgressMsg('');
    }
  };

  const handleCapture = async (targetTime: number) => {
    if (!files[0] || !metadata) return;
    const validation = validateTimestamp(targetTime, metadata.duration);
    if (!validation.valid) {
      setError(validation.error ?? 'Selected timestamp is outside the video duration.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBusy(true);
    setError(null);
    setProgressMsg(`Extracting thumbnail at ${formatMediaTime(validation.clampedSec)}...`);
    try {
      const frame = await extractSingleVideoFrame(files[0].file, metadata, validation.clampedSec, {
        mimeType,
        maxWidth: activePreset.maxWidth || undefined,
        targetDimensions: activePreset.targetDimensions,
        quality: 0.92,
        signal: controller.signal,
      });
      if (extracted?.previewUrl) {
        urlManager.revoke(extracted.previewUrl);
      }
      const previewUrl = urlManager.create(frame.blob);
      setExtracted({ ...frame, previewUrl });
      showToast({
        title: 'Thumbnail captured',
        description: `Extracted ${frame.width}×${frame.height} thumbnail at ${formatMediaTime(frame.timeSec)}.`,
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract thumbnail.');
    } finally {
      setBusy(false);
      setProgressMsg('');
    }
  };

  const handleTimestampInputChange = (raw: string) => {
    setTimestampInput(raw);
    const parsed = Number(raw);
    if (metadata && Number.isFinite(parsed) && parsed >= 0 && parsed <= metadata.duration) {
      setSelectedTime(parsed);
      if (videoRef.current) {
        videoRef.current.currentTime = parsed;
      }
    }
  };

  const captureSelectedTimestamp = () => {
    const parsed = Number(timestampInput);
    const target = Number.isFinite(parsed) ? parsed : selectedTime;
    void handleCapture(target);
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
            validationRules={VIDEO_THUMB_RULE}
            validationErrors={validationErrors.map((msg) => ({
              code: 'UNSUPPORTED_MIME',
              message: msg,
            }))}
            multiple={false}
            title="Drop a local video to extract cover thumbnails (up to 200 MB)"
            description="Scrub or enter an exact timestamp to export crisp JPEG, PNG, or WebP thumbnails locally."
          />

          {error && <DevErrorBanner title="Video Thumbnail Extractor Error" message={error} />}

          {busy && progressMsg && (
            <MediaProgressBar
              percent={60}
              message={progressMsg}
              onCancel={() => abortRef.current?.abort()}
            />
          )}

          {metadata && sourceUrl && (
            <div className="space-y-5">
              <MediaMetadataPanel
                items={[
                  { label: 'Source Video', value: `${metadata.width} × ${metadata.height}` },
                  { label: 'Duration', value: formatMediaTime(metadata.duration) },
                  { label: 'Selected Time', value: formatMediaTime(selectedTime) },
                  { label: 'File Size', value: formatFileSize(metadata.sizeBytes) },
                ]}
              />

              <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]/85">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="thumb-timestamp"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Timestamp (seconds, 0 – {metadata.duration.toFixed(1)}s)
                    </label>
                    <input
                      id="thumb-timestamp"
                      type="number"
                      min={0}
                      max={Number(metadata.duration.toFixed(2))}
                      step={0.1}
                      value={timestampInput}
                      disabled={busy}
                      onChange={(e) => handleTimestampInputChange(e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-mono text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="thumb-format"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Image Format
                    </label>
                    <select
                      id="thumb-format"
                      value={mimeType}
                      disabled={busy}
                      onChange={(e) =>
                        setMimeType(e.target.value as 'image/jpeg' | 'image/png' | 'image/webp')
                      }
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                    >
                      <option value="image/jpeg">JPEG (92% — ideal for YouTube/Social)</option>
                      <option value="image/png">PNG (Lossless full detail)</option>
                      {supportsWebp && <option value="image/webp">WebP (92% — modern compact)</option>}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="thumb-dimensions"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Thumbnail Dimensions
                    </label>
                    <select
                      id="thumb-dimensions"
                      value={dimensionPresetId}
                      disabled={busy}
                      onChange={(e) => setDimensionPresetId(e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                    >
                      {DIMENSION_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.id === 'original'
                            ? `Original (${metadata.width} × ${metadata.height})`
                            : preset.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                    <label htmlFor="thumb-scrubber" className="font-medium">
                      Scrub Timestamp
                    </label>
                    <span className="font-mono">
                      {formatMediaTime(selectedTime)} / {formatMediaTime(metadata.duration)}
                    </span>
                  </div>
                  <input
                    id="thumb-scrubber"
                    type="range"
                    min={0}
                    max={Math.max(0.1, metadata.duration)}
                    step={0.1}
                    value={Math.min(metadata.duration, Math.max(0, selectedTime))}
                    disabled={busy}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSelectedTime(val);
                      setTimestampInput(val.toFixed(1));
                      if (videoRef.current) videoRef.current.currentTime = val;
                    }}
                    className="h-2 w-full cursor-pointer accent-blue-600"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={captureSelectedTimestamp}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    {busy ? 'Extracting...' : `Extract Thumbnail (${formatMediaTime(selectedTime)})`}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={resetAll}
                    className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
                <video
                  ref={videoRef}
                  src={sourceUrl}
                  controls
                  playsInline
                  aria-label="Source video preview"
                  onTimeUpdate={(e) => {
                    const current = e.currentTarget.currentTime;
                    setSelectedTime(current);
                    setTimestampInput(current.toFixed(1));
                  }}
                  className="mx-auto max-h-[340px] w-full"
                />
              </div>

              {thumbnails.length > 0 && (
                <div>
                  <p className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <ImageIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    Quick Cover Candidates — click any frame to capture full resolution
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {thumbnails.map((thumb) => (
                      <button
                        key={thumb.timeSec}
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setSelectedTime(thumb.timeSec);
                          setTimestampInput(thumb.timeSec.toFixed(1));
                          if (videoRef.current) videoRef.current.currentTime = thumb.timeSec;
                          void handleCapture(thumb.timeSec);
                        }}
                        className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-all hover:border-blue-400 dark:border-slate-800 dark:bg-[#0D172E] dark:hover:border-blue-500"
                      >
                        <img
                          src={thumb.url}
                          alt={`Video thumbnail at ${formatMediaTime(thumb.timeSec)}`}
                          className="aspect-video w-full object-cover"
                        />
                        <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          <span className="font-mono">{formatMediaTime(thumb.timeSec)}</span>
                          <span className="text-blue-600 group-hover:underline dark:text-blue-400">
                            Extract
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {extracted && (
                <div className="space-y-3">
                  <DevSuccessBanner
                    title="Cover thumbnail ready"
                    detail={`${extracted.width} × ${extracted.height} · ${formatFileSize(extracted.sizeBytes)} · captured at ${formatMediaTime(extracted.timeSec)}`}
                  />
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]/85">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {extracted.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => downloadBlob(extracted.blob, extracted.fileName)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        Download Thumbnail
                      </button>
                    </div>
                    <img
                      src={extracted.previewUrl}
                      alt="Extracted high-resolution video thumbnail"
                      className="mx-auto mt-3 max-h-[340px] rounded-lg border border-slate-200 object-contain dark:border-slate-800"
                    />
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
