import { CheckCircle2, Download, RefreshCw, Video, XCircle } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  MediaCapabilityBanner,
  MediaMetadataPanel,
  MediaProgressBar,
} from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize, ObjectUrlManager } from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import {
  detectMediaCapabilities,
  detectVideoInputSupport,
  formatMediaTime,
  MEDIA_LIMITS,
  type VideoExportFormatOption,
} from '../../services/media/codecSupportService';
import {
  detectMediaStudioCapabilities,
  runMediaStudioRequest,
} from '../../services/media/mediaStudioService';
import {
  probeVideoMetadata,
  reencodeVideoSegment,
  type VideoMetadata,
  type VideoReencodeResult,
} from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_CONVERT_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.mkv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

interface ConverterOutputOption {
  id: string;
  label: string;
  container: string;
  extension: string;
  engine: 'webcodecs-worker' | 'media-recorder';
  workerFormatId?: 'mp4' | 'webm' | 'mov' | 'mkv';
  recorderFormat?: VideoExportFormatOption;
  description: string;
}

const WEBCODECS_OUTPUT_OPTIONS: ConverterOutputOption[] = [
  {
    id: 'wc-mp4',
    label: 'MP4 (H.264 — WebCodecs Worker)',
    container: 'MP4',
    extension: '.mp4',
    engine: 'webcodecs-worker',
    workerFormatId: 'mp4',
    description: 'Hardware-accelerated off-main-thread MP4 container transcoding when WebCodecs allows.',
  },
  {
    id: 'wc-webm',
    label: 'WebM (VP9 / VP8 — WebCodecs Worker)',
    container: 'WebM',
    extension: '.webm',
    engine: 'webcodecs-worker',
    workerFormatId: 'webm',
    description: 'Off-main-thread WebM transcoding via WebCodecs in a dedicated Web Worker.',
  },
  {
    id: 'wc-mov',
    label: 'MOV (QuickTime — WebCodecs Worker)',
    container: 'MOV',
    extension: '.mov',
    engine: 'webcodecs-worker',
    workerFormatId: 'mov',
    description: 'QuickTime MOV container muxed locally via WebCodecs when supported.',
  },
  {
    id: 'wc-mkv',
    label: 'MKV (Matroska — WebCodecs Worker)',
    container: 'MKV',
    extension: '.mkv',
    engine: 'webcodecs-worker',
    workerFormatId: 'mkv',
    description: 'Matroska MKV container muxed locally via WebCodecs when supported.',
  },
];

export default function VideoFormatConverterTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectMediaCapabilities(), []);
  const studioCaps = useMemo(() => detectMediaStudioCapabilities(), []);
  const inputSupport = useMemo(() => detectVideoInputSupport(), []);

  const canUseWebCodecsWorker = studioCaps.hasWorker && studioCaps.hasWebCodecsVideo;
  const canUseRecorder =
    capabilities.hasMediaRecorder &&
    capabilities.hasCanvasCaptureStream &&
    capabilities.videoExportFormats.length > 0;

  const outputOptions = useMemo<ConverterOutputOption[]>(() => {
    const list: ConverterOutputOption[] = [];
    if (canUseWebCodecsWorker) {
      list.push(...WEBCODECS_OUTPUT_OPTIONS);
    }
    if (canUseRecorder) {
      for (const fmt of capabilities.videoExportFormats) {
        list.push({
          id: `mr-${fmt.id}`,
          label: `${fmt.label} (MediaRecorder)`,
          container: fmt.extension.replace('.', '').toUpperCase(),
          extension: fmt.extension,
          engine: 'media-recorder',
          recorderFormat: fmt,
          description: fmt.description,
        });
      }
    }
    return list;
  }, [canUseWebCodecsWorker, canUseRecorder, capabilities.videoExportFormats]);

  const canConvert = outputOptions.length > 0;

  const [urlManager] = useState(() => new ObjectUrlManager());
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);

  const [selectedOptionId, setSelectedOptionId] = useState<string>(outputOptions[0]?.id ?? '');
  const [maxWidth, setMaxWidth] = useState<number>(0);
  const [qualityPreset, setQualityPreset] = useState<'high' | 'medium' | 'low'>('medium');
  const [preserveAudio, setPreserveAudio] = useState<boolean>(true);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(VideoReencodeResult & { previewUrl: string }) | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const selectedOption = useMemo(
    () => outputOptions.find((f) => f.id === selectedOptionId) ?? outputOptions[0],
    [outputOptions, selectedOptionId],
  );

  const resetAll = () => {
    abortRef.current?.abort();
    urlManager.revokeAll();
    setFiles([]);
    setValidationErrors([]);
    setMetadata(null);
    setSourceUrl(null);
    setResult(null);
    setError(null);
  };

  const handleFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_CONVERT_RULE);
    if (checked.errors.length > 0) {
      setValidationErrors(checked.errors.map((e) => e.message));
      return;
    }
    const item = checked.accepted[0];
    if (!item) return;

    setFiles([item]);
    try {
      const probed = await probeVideoMetadata(item.file);
      if (probed.duration > MEDIA_LIMITS.MAX_VIDEO_COMPRESS_SECONDS) {
        setError(
          `Video duration (${formatMediaTime(probed.duration)}) exceeds the ${MEDIA_LIMITS.MAX_VIDEO_COMPRESS_SECONDS / 60}-minute browser conversion safeguard.`,
        );
        return;
      }
      setMetadata(probed);
      setSourceUrl(urlManager.create(item.file));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'This browser cannot decode the selected video codec or container. Try H.264 MP4 or VP8/VP9 WebM.',
      );
    }
  };

  const bitrateForPreset = qualityPreset === 'high' ? 5_000_000 : qualityPreset === 'low' ? 1_200_000 : 2_500_000;

  const handleConvert = async () => {
    if (!files[0] || !metadata || !selectedOption) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (result?.previewUrl) {
      urlManager.revoke(result.previewUrl);
      setResult(null);
    }

    setBusy(true);
    setError(null);
    setProgress({ percent: 5, message: `Starting local conversion to ${selectedOption.label}...` });

    try {
      if (selectedOption.engine === 'webcodecs-worker' && selectedOption.workerFormatId) {
        const workerResult = await runMediaStudioRequest(
          {
            kind: 'video',
            operation: preserveAudio ? 'convert' : 'mute',
            files: [files[0].file],
            options: {
              outputFormat: selectedOption.workerFormatId,
              quality: qualityPreset,
              maxWidth: maxWidth || undefined,
            },
          },
          {
            signal: controller.signal,
            onProgress: (p) => setProgress({ percent: p.percent ?? 50, message: p.message }),
          },
        );
        const out = workerResult.outputs[0];
        if (!out) {
          throw new Error('Video conversion returned no output file.');
        }
        const blob = new Blob([out.buffer], { type: out.mimeType });
        const previewUrl = urlManager.create(blob);
        setResult({
          blob,
          fileName: out.fileName,
          mimeType: out.mimeType,
          width: maxWidth > 0 ? Math.min(metadata.width, maxWidth) : metadata.width,
          height:
            maxWidth > 0 && metadata.width > maxWidth
              ? Math.round((metadata.height * maxWidth) / metadata.width)
              : metadata.height,
          durationSeconds: metadata.duration,
          sizeBytes: blob.size,
          audioIncluded: preserveAudio,
          note: 'Encoded off the main thread in a dedicated Web Worker via WebCodecs.',
          previewUrl,
        });
        showToast({
          title: 'Video converted locally',
          description: `Created ${out.fileName} (${formatFileSize(blob.size)}).`,
          variant: 'success',
        });
        return;
      }

      if (!selectedOption.recorderFormat) {
        throw new Error('Selected browser encoder is unavailable.');
      }

      const converted = await reencodeVideoSegment(files[0].file, metadata, {
        startSec: 0,
        endSec: metadata.duration,
        targetWidth: maxWidth || undefined,
        fps: 30,
        videoBitsPerSecond: bitrateForPreset,
        audioBitsPerSecond: 128_000,
        preserveAudio,
        format: selectedOption.recorderFormat,
        suffix: 'converted',
        signal: controller.signal,
        onProgress: (percent, message) => setProgress({ percent, message }),
      });
      const previewUrl = urlManager.create(converted.blob);
      setResult({ ...converted, previewUrl });
      showToast({
        title: 'Video converted locally',
        description: `Created ${converted.fileName} (${formatFileSize(converted.sizeBytes)}).`,
        variant: 'success',
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Video conversion failed because this browser could not decode or encode the requested codec.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <MediaCapabilityBanner
            title="Detected Browser Video Conversion Support"
            items={[
              {
                label: 'WebCodecs Worker',
                supported: canUseWebCodecsWorker,
                detail: canUseWebCodecsWorker
                  ? 'MP4, WebM, MOV, MKV off-main-thread'
                  : 'Unavailable — using MediaRecorder when supported',
              },
              {
                label: 'MediaRecorder Fallback',
                supported: canUseRecorder,
                detail: canUseRecorder
                  ? capabilities.videoExportFormats.slice(0, 2).map((f) => f.label).join(', ')
                  : 'No MediaRecorder codecs detected',
              },
              {
                label: 'Unsupported Codecs',
                supported: true,
                detail: 'Rejected honestly with codec diagnostics',
              },
            ]}
            warning="Only container and codec combinations genuinely supported by your current browser are enabled. Proprietary or DRM-protected codecs (such as certain HEVC/H.265 or ProRes profiles) may not be decodable in all browsers."
          />

          {/* Supported Input & Output Matrix */}
          <section
            aria-label="Supported input and output formats"
            className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 lg:grid-cols-2 dark:border-slate-800 dark:bg-[#0D172E]/85"
          >
            <div>
              <h2 className="font-display text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-slate-200">
                Browser Input Decode Support
              </h2>
              <ul className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {inputSupport.map((item) => {
                  const ok = item.level !== 'unsupported';
                  return (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-[#070E1D]/70"
                    >
                      <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                        {item.label}
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold ${
                          ok
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {item.level === 'probably'
                          ? 'Supported'
                          : item.level === 'maybe'
                            ? 'Partial'
                            : 'Unsupported'}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <h2 className="font-display text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-slate-200">
                Available Local Output Formats ({outputOptions.length})
              </h2>
              {outputOptions.length > 0 ? (
                <ul className="mt-2.5 space-y-1.5">
                  {outputOptions.slice(0, 6).map((opt) => (
                    <li
                      key={opt.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-[#070E1D]/70"
                    >
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {opt.label}
                      </span>
                      <span className="font-mono text-[11px] text-blue-700 dark:text-sky-400">
                        {opt.extension}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  This browser does not expose WebCodecs VideoEncoder or MediaRecorder video codecs.
                  Try an up-to-date Chromium, Edge, Firefox, or Safari release to convert video
                  formats locally.
                </p>
              )}
            </div>
          </section>

          <FileUploader
            files={files}
            onFilesSelected={handleFilesSelected}
            onRemoveFile={resetAll}
            onClearAll={resetAll}
            validationRules={VIDEO_CONVERT_RULE}
            validationErrors={validationErrors.map((msg) => ({
              code: 'UNSUPPORTED_MIME',
              message: msg,
            }))}
            multiple={false}
            title="Drop a local video to convert format (up to 200 MB, 4 min max)"
            description="Converts strictly between codecs supported by your browser. Files stay on your device."
          />

          {error && <DevErrorBanner title="Video Format Converter Error" message={error} />}

          {metadata && sourceUrl && (
            <div className="space-y-4">
              <MediaMetadataPanel
                items={[
                  { label: 'Source', value: `${metadata.width} × ${metadata.height}` },
                  { label: 'Duration', value: formatMediaTime(metadata.duration) },
                  { label: 'Source Size', value: formatFileSize(metadata.sizeBytes) },
                  { label: 'Target Format', value: selectedOption?.label ?? 'Unavailable' },
                ]}
              />

              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-[#0D172E]/85">
                <div>
                  <label
                    htmlFor="vfc-format"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Output Container / Codec
                  </label>
                  <select
                    id="vfc-format"
                    value={selectedOption?.id ?? ''}
                    disabled={busy || !canConvert}
                    onChange={(e) => setSelectedOptionId(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    {outputOptions.length > 0 ? (
                      outputOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))
                    ) : (
                      <option value="">No supported encoder in this browser</option>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="vfc-res"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Resolution
                  </label>
                  <select
                    id="vfc-res"
                    value={maxWidth}
                    disabled={busy}
                    onChange={(e) => setMaxWidth(Number(e.target.value))}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    <option value={0}>Keep Original ({metadata.width}×{metadata.height})</option>
                    <option value={1920}>1080p Full HD (max 1920px)</option>
                    <option value={1280}>720p HD (max 1280px)</option>
                    <option value={854}>480p SD (max 854px)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="vfc-bitrate"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Target Quality
                  </label>
                  <select
                    id="vfc-bitrate"
                    value={qualityPreset}
                    disabled={busy}
                    onChange={(e) => setQualityPreset(e.target.value as 'high' | 'medium' | 'low')}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    <option value="high">High Quality (~5 Mbps)</option>
                    <option value="medium">Balanced Social (~2.5 Mbps)</option>
                    <option value="low">Compact Web (~1.2 Mbps)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={preserveAudio}
                    disabled={busy}
                    onChange={(e) => setPreserveAudio(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  Keep audio track (when supported by selected codec)
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canConvert || busy}
                    onClick={() => void handleConvert()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Video className="h-4 w-4" aria-hidden="true" />
                    {busy ? 'Converting...' : 'Convert Video'}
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

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
                <video
                  src={sourceUrl}
                  controls
                  playsInline
                  aria-label="Source video preview"
                  className="mx-auto max-h-[300px] w-full"
                />
              </div>
            </div>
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
              <DevSuccessBanner
                title="Video format converted"
                detail={`${result.fileName} · ${result.width}×${result.height} · ${formatFileSize(result.sizeBytes)}${result.note ? ` · ${result.note}` : ''}`}
              />
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]/85">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {result.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadBlob(result.blob, result.fileName)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download Converted Video
                  </button>
                </div>
                <video
                  src={result.previewUrl}
                  controls
                  playsInline
                  aria-label="Converted video preview"
                  className="mt-3 max-h-[300px] w-full rounded-lg bg-black"
                />
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
