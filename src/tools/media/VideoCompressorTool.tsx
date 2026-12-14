import { AlertTriangle, Download, Film, Layers, RefreshCw, Video } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { BatchQueuePanel } from '../../components/engine/BatchQueuePanel';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  CollapsibleMediaPanel,
  MediaCapabilityBanner,
  MediaMetadataPanel,
  MediaProgressBar,
} from '../../components/media/MediaShared';
import { useBatchProcessor } from '../../hooks/useBatchProcessor';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize, ObjectUrlManager } from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import {
  detectMediaCapabilities,
  formatMediaTime,
  MEDIA_LIMITS,
} from '../../services/media/codecSupportService';
import {
  calculateCompressionStats,
  calculateScaledDimensions,
  estimateVideoOutputBytes,
  probeVideoMetadata,
  reencodeVideoSegment,
  type VideoCompressionStats,
  type VideoMetadata,
  type VideoReencodeResult,
} from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_COMPRESS_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

const VIDEO_BATCH_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxTotalSizeBytes: 500 * 1024 * 1024,
  maxFiles: 8,
  verifySignature: false,
};

interface BitratePreset {
  id: string;
  label: string;
  videoBitsPerSecond: number;
  audioBitsPerSecond: number;
  fps: number;
  description: string;
}

const BITRATE_PRESETS: BitratePreset[] = [
  {
    id: 'high',
    label: 'High (2.5 Mbps)',
    videoBitsPerSecond: 2_500_000,
    audioBitsPerSecond: 128_000,
    fps: 30,
    description: 'Higher detail preservation; best for high-bitrate camera originals.',
  },
  {
    id: 'balanced',
    label: 'Balanced (1.2 Mbps)',
    videoBitsPerSecond: 1_200_000,
    audioBitsPerSecond: 96_000,
    fps: 24,
    description: 'Balanced visual clarity and reduced bitrate for typical HD clips.',
  },
  {
    id: 'smallest',
    label: 'Small Size (600 kbps)',
    videoBitsPerSecond: 600_000,
    audioBitsPerSecond: 64_000,
    fps: 24,
    description: 'Lower bitrate target for messaging apps and lightweight previews.',
  },
];

const RESOLUTION_PRESETS = [
  { value: 0, label: 'Keep Original Resolution' },
  { value: 1920, label: '1080p Full HD (max 1920px width)' },
  { value: 1280, label: '720p HD (max 1280px width)' },
  { value: 854, label: '480p SD (max 854px width)' },
  { value: 640, label: '360p Compact (max 640px width)' },
];

type CompressMode = 'single' | 'batch';

export default function VideoCompressorTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectMediaCapabilities(), []);
  const videoFormats = capabilities.videoExportFormats;
  const canEncodeVideo =
    capabilities.hasMediaRecorder && capabilities.hasCanvasCaptureStream && videoFormats.length > 0;

  const [urlManager] = useState(() => new ObjectUrlManager());
  const [mode, setMode] = useState<CompressMode>('single');

  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);

  const [resolutionWidth, setResolutionWidth] = useState<number>(854);
  const [presetId, setPresetId] = useState<string>('balanced');
  const [selectedFormatId, setSelectedFormatId] = useState<string>(videoFormats[0]?.id ?? '');
  const [preserveAudio, setPreserveAudio] = useState<boolean>(true);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<
    (VideoReencodeResult & { previewUrl: string; stats: VideoCompressionStats }) | null
  >(null);

  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const selectedFormat = useMemo(
    () => videoFormats.find((f) => f.id === selectedFormatId) ?? videoFormats[0],
    [videoFormats, selectedFormatId],
  );

  const activePreset = useMemo(
    () => BITRATE_PRESETS.find((p) => p.id === presetId) ?? BITRATE_PRESETS[1],
    [presetId],
  );

  const targetDims = useMemo(() => {
    if (!metadata) return null;
    return calculateScaledDimensions(metadata.width, metadata.height, resolutionWidth || undefined);
  }, [metadata, resolutionWidth]);

  const estimatedBytes = useMemo(() => {
    if (!metadata) return null;
    return estimateVideoOutputBytes(
      metadata.duration,
      activePreset.videoBitsPerSecond,
      activePreset.audioBitsPerSecond,
      preserveAudio,
    );
  }, [metadata, activePreset, preserveAudio]);

  const batch = useBatchProcessor({
    validation: VIDEO_BATCH_RULE,
    concurrency: 1,
    zipFileName: 'tuttotools-compressed-videos.zip',
    processor: async ({ item, signal, reportProgress }) => {
      if (!canEncodeVideo || !selectedFormat) {
        throw new Error('This browser does not expose a supported MediaRecorder video codec.');
      }
      reportProgress(5);
      const probed = await probeVideoMetadata(item.file);
      if (probed.duration > MEDIA_LIMITS.MAX_VIDEO_COMPRESS_SECONDS) {
        throw new Error(
          `Duration (${formatMediaTime(probed.duration)}) exceeds ${MEDIA_LIMITS.MAX_VIDEO_COMPRESS_SECONDS / 60}-minute browser safeguard.`,
        );
      }
      const compressed = await reencodeVideoSegment(item.file, probed, {
        startSec: 0,
        endSec: probed.duration,
        targetWidth: resolutionWidth || undefined,
        fps: activePreset.fps,
        videoBitsPerSecond: activePreset.videoBitsPerSecond,
        audioBitsPerSecond: activePreset.audioBitsPerSecond,
        preserveAudio,
        format: selectedFormat,
        suffix: 'compressed',
        signal,
        onProgress: (pct) => reportProgress(pct),
      });
      const stats = calculateCompressionStats(probed.sizeBytes, compressed.sizeBytes);
      return {
        blob: compressed.blob,
        fileName: compressed.fileName,
        mimeType: compressed.mimeType,
        sizeBytes: compressed.sizeBytes,
        summary: stats.isLargerOrEqual
          ? `${compressed.width}×${compressed.height} · ${formatFileSize(compressed.sizeBytes)} (not smaller)`
          : `${compressed.width}×${compressed.height} · -${stats.reductionPercent.toFixed(1)}% (${formatFileSize(compressed.sizeBytes)})`,
      };
    },
  });

  const resetAll = () => {
    abortRef.current?.abort();
    urlManager.revokeAll();
    setFiles([]);
    setValidationErrors([]);
    setMetadata(null);
    setSourceUrl(null);
    setError(null);
    setResult(null);
  };

  const handleFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_COMPRESS_RULE);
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
      if (probed.duration > MEDIA_LIMITS.MAX_VIDEO_COMPRESS_SECONDS) {
        setError(
          `Video duration (${formatMediaTime(probed.duration)}) exceeds the ${MEDIA_LIMITS.MAX_VIDEO_COMPRESS_SECONDS / 60}-minute browser re-encoding safeguard. Trim the clip first or select a shorter video.`,
        );
        return;
      }
      const url = urlManager.create(item.file);
      setMetadata(probed);
      setSourceUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read selected video.');
    }
  };

  const handleCompress = async () => {
    if (!files[0] || !metadata || !selectedFormat) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (result?.previewUrl) {
      urlManager.revoke(result.previewUrl);
      setResult(null);
    }

    setBusy(true);
    setError(null);
    setProgress({ percent: 5, message: 'Starting browser-local video compression...' });

    try {
      const compressed = await reencodeVideoSegment(files[0].file, metadata, {
        startSec: 0,
        endSec: metadata.duration,
        targetWidth: resolutionWidth || undefined,
        fps: activePreset.fps,
        videoBitsPerSecond: activePreset.videoBitsPerSecond,
        audioBitsPerSecond: activePreset.audioBitsPerSecond,
        preserveAudio,
        format: selectedFormat,
        suffix: 'compressed',
        signal: controller.signal,
        onProgress: (percent, message) => setProgress({ percent, message }),
      });

      const stats = calculateCompressionStats(metadata.sizeBytes, compressed.sizeBytes);
      const previewUrl = urlManager.create(compressed.blob);
      setResult({ ...compressed, previewUrl, stats });

      showToast({
        title: stats.isLargerOrEqual ? 'Re-encode finished (not smaller)' : 'Video compressed locally',
        description: stats.isLargerOrEqual
          ? `Measured output (${formatFileSize(compressed.sizeBytes)}) was not smaller than the original.`
          : `Reduced by ${stats.reductionPercent.toFixed(1)}% (${formatFileSize(metadata.sizeBytes)} → ${formatFileSize(compressed.sizeBytes)}).`,
        variant: stats.isLargerOrEqual ? 'info' : 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Video compression failed.');
    } finally {
      setBusy(false);
    }
  };

  const controlsDisabled = busy || batch.isRunning;

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <MediaCapabilityBanner
            title="Detected Browser Video Compression Support"
            items={[
              {
                label: 'Canvas Resizing & Stream',
                supported: capabilities.hasCanvasCaptureStream,
              },
              {
                label: 'MediaRecorder Encoding',
                supported: canEncodeVideo,
                detail: canEncodeVideo
                  ? videoFormats.slice(0, 2).map((f) => f.label).join(', ')
                  : 'Unavailable',
              },
              {
                label: 'Batch Video Queue',
                supported: true,
                detail: 'Sequential memory-safe processing (up to 8 clips)',
              },
            ]}
            warning="Compression runs 100% locally in real time via Canvas scaling and MediaRecorder bitrate targets. Reduction percentages are reported strictly after measuring the actual encoded output file. Highly compressed source videos may not shrink further unless you lower resolution or bitrate."
          />

          {/* Single vs Batch Switcher */}
          <div
            role="tablist"
            aria-label="Video compression mode"
            className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-100 p-1 sm:w-auto dark:border-slate-800 dark:bg-slate-900"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              onClick={() => setMode('single')}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition sm:flex-initial ${
                mode === 'single'
                  ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Film className="h-4 w-4" aria-hidden="true" />
              Single Video
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'batch'}
              onClick={() => setMode('batch')}
              className={`inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-4 text-xs font-semibold transition sm:flex-initial ${
                mode === 'batch'
                  ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-800 dark:text-indigo-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Layers className="h-4 w-4" aria-hidden="true" />
              Batch Video Queue
            </button>
          </div>

          <CollapsibleMediaPanel
            title="Compression Preset, Resolution & Format"
            summary={`${RESOLUTION_PRESETS.find((r) => r.value === resolutionWidth)?.label.split(' ')[0] ?? 'Original'} · ${activePreset.label.split(' (')[0]} · ${preserveAudio ? 'With audio' : 'Muted'}`}
            defaultOpenMobile={true}
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="compress-resolution"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Output Resolution
                  </label>
                  <select
                    id="compress-resolution"
                    value={resolutionWidth}
                    disabled={controlsDisabled}
                    onChange={(e) => setResolutionWidth(Number(e.target.value))}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {RESOLUTION_PRESETS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="compress-preset"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Bitrate / Quality Preset
                  </label>
                  <select
                    id="compress-preset"
                    value={presetId}
                    disabled={controlsDisabled}
                    onChange={(e) => setPresetId(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {BITRATE_PRESETS.map((preset) => (
                      <option key={preset.id} value={preset.id}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="compress-format"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Output Format
                  </label>
                  <select
                    id="compress-format"
                    value={selectedFormat?.id ?? ''}
                    disabled={controlsDisabled || !canEncodeVideo}
                    onChange={(e) => setSelectedFormatId(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {videoFormats.length > 0 ? (
                      videoFormats.map((fmt) => (
                        <option key={fmt.id} value={fmt.id}>
                          {fmt.label}
                        </option>
                      ))
                    ) : (
                      <option value="">No supported video encoder</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activePreset.description}
                </p>
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={preserveAudio}
                    disabled={controlsDisabled}
                    onChange={(e) => setPreserveAudio(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Keep audio track (when supported)
                </label>
              </div>
            </div>
          </CollapsibleMediaPanel>

          {mode === 'single' ? (
            <>
              <FileUploader
                files={files}
                onFilesSelected={handleFilesSelected}
                onRemoveFile={resetAll}
                onClearAll={resetAll}
                validationRules={VIDEO_COMPRESS_RULE}
                validationErrors={validationErrors.map((msg) => ({
                  code: 'UNSUPPORTED_MIME',
                  message: msg,
                }))}
                multiple={false}
                title="Drop a browser-playable video to compress (up to 200 MB, 4 min max)"
                description="Supports browser-decoded MP4, WebM, and MOV videos. Never uploaded."
              />

              {error && <DevErrorBanner title="Video Compressor Error" message={error} />}

              {metadata && sourceUrl && (
                <>
                  <MediaMetadataPanel
                    items={[
                      { label: 'Source', value: `${metadata.width} × ${metadata.height} · ${formatFileSize(metadata.sizeBytes)}` },
                      {
                        label: 'Target',
                        value: targetDims ? `${targetDims.width} × ${targetDims.height}` : '—',
                      },
                      { label: 'Duration', value: formatMediaTime(metadata.duration) },
                      {
                        label: 'Est. Output Size',
                        value: estimatedBytes ? `~${formatFileSize(estimatedBytes)}` : '—',
                      },
                    ]}
                  />

                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
                    <video
                      src={sourceUrl}
                      controls
                      playsInline
                      className="mx-auto max-h-[340px] w-full"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={!canEncodeVideo || busy}
                      onClick={() => void handleCompress()}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-700 px-5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <Video className="h-4 w-4" aria-hidden="true" />
                      {busy ? 'Compressing Locally...' : 'Compress Video'}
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
                </>
              )}

              {busy && (
                <MediaProgressBar
                  percent={progress.percent}
                  message={progress.message}
                  onCancel={() => abortRef.current?.abort()}
                />
              )}

              {result && (
                <div className="space-y-3">
                  {result.stats.isLargerOrEqual ? (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="font-semibold">
                          Output file ({formatFileSize(result.stats.outputBytes)}) is not smaller than
                          the original ({formatFileSize(result.stats.originalBytes)}).
                        </p>
                        <p className="mt-1">
                          Your source video is already tightly compressed at a lower bitrate than the
                          selected browser encoder preset. Try choosing a smaller resolution (480p or
                          360p) and the Smallest File preset, or keep your original file.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <DevSuccessBanner
                      title={`Reduced file size by ${result.stats.reductionPercent.toFixed(1)}%`}
                      detail={`Original: ${formatFileSize(result.stats.originalBytes)} → Compressed: ${formatFileSize(result.stats.outputBytes)} (Saved ${formatFileSize(result.stats.savedBytes)}) · ${result.width}×${result.height}`}
                    />
                  )}

                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                      <div>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {result.fileName}
                        </span>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Original: {formatFileSize(result.stats.originalBytes)} · Compressed:{' '}
                          {formatFileSize(result.stats.outputBytes)} ·{' '}
                          {result.stats.isLargerOrEqual
                            ? `+${Math.abs(result.stats.reductionPercent).toFixed(1)}% larger`
                            : `-${result.stats.reductionPercent.toFixed(1)}% smaller`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadBlob(result.blob, result.fileName)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download Compressed Video
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                      {sourceUrl && (
                        <div>
                          <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                            <span>Before (Original)</span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {metadata ? `${metadata.width}×${metadata.height} · ` : ''}
                              {formatFileSize(result.stats.originalBytes)}
                            </span>
                          </div>
                          <video
                            src={sourceUrl}
                            controls
                            playsInline
                            aria-label="Original video preview before compression"
                            className="max-h-[280px] w-full rounded-lg bg-black"
                          />
                        </div>
                      )}
                      <div>
                        <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span>After (Compressed)</span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {result.width}×{result.height} · {formatFileSize(result.stats.outputBytes)}
                          </span>
                        </div>
                        <video
                          src={result.previewUrl}
                          controls
                          playsInline
                          aria-label="Compressed video preview after compression"
                          className="max-h-[280px] w-full rounded-lg bg-black"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <FileUploader
                files={batch.items.map((item) => item.fileItem)}
                onFilesSelected={(incoming) => void batch.addFiles(incoming)}
                onRemoveFile={(id) => batch.removeItem(id)}
                onClearAll={batch.clearAll}
                validationRules={VIDEO_BATCH_RULE}
                validationErrors={batch.validationErrors}
                validationWarnings={batch.validationWarnings}
                multiple
                title="Drop multiple videos to compress (up to 8 clips, 4 min max each)"
                description="Videos process sequentially to protect device memory. Failed or cancelled files do not stop other queued jobs."
              />

              <BatchQueuePanel
                items={batch.items}
                summary={batch.summary}
                isRunning={batch.isRunning}
                isZipping={batch.isZipping}
                batchError={batch.batchError}
                onRun={() => void batch.runQueue()}
                onCancel={batch.cancelQueue}
                onCancelItem={batch.cancelItem}
                onRetryItem={(id) => void batch.retryItem(id)}
                onRetryFailed={() => void batch.retryFailed()}
                onRemoveItem={batch.removeItem}
                onMoveItem={batch.moveItem}
                onClearAll={batch.clearAll}
                onDownloadItem={batch.downloadItem}
                onDownloadAllZip={() => void batch.downloadAllZip()}
                actionLabel={
                  batch.items.length > 1
                    ? `Compress ${batch.items.length} Videos`
                    : 'Compress Video'
                }
              />

              {batch.items.some((item) => item.status === 'completed' && item.output?.objectUrl) && (
                <div className="space-y-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <Film className="h-3.5 w-3.5" aria-hidden="true" /> Compressed Video Previews
                  </p>
                  {batch.items
                    .filter((item) => item.status === 'completed' && item.output?.objectUrl)
                    .map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/70"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white">
                            {item.output!.fileName}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {item.output!.summary}
                          </span>
                        </div>
                        <video
                          controls
                          playsInline
                          src={item.output!.objectUrl}
                          className="mt-2 max-h-60 w-full rounded bg-black"
                        />
                      </div>
                    ))}
                </div>
              )}
            </>
          )}
        </div>
      }
    />
  );
}
