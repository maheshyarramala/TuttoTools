import { Crop, Download, RefreshCw } from 'lucide-react';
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
  formatMediaTime,
  MEDIA_LIMITS,
} from '../../services/media/codecSupportService';
import {
  probeVideoMetadata,
  reencodeVideoSegment,
  type VideoMetadata,
  type VideoReencodeResult,
} from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_RATIO_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

interface AspectPreset {
  id: string;
  label: string;
  platforms: string;
  width: number;
  height: number;
  cssAspect: string;
}

const ASPECT_PRESETS: AspectPreset[] = [
  {
    id: '9-16',
    label: '9:16 Vertical',
    platforms: 'Reels, TikTok, YouTube Shorts',
    width: 720,
    height: 1280,
    cssAspect: '9 / 16',
  },
  {
    id: '1-1',
    label: '1:1 Square',
    platforms: 'Instagram, Facebook, LinkedIn Feed',
    width: 720,
    height: 720,
    cssAspect: '1 / 1',
  },
  {
    id: '4-5',
    label: '4:5 Portrait',
    platforms: 'Instagram Vertical Feed',
    width: 720,
    height: 900,
    cssAspect: '4 / 5',
  },
  {
    id: '16-9',
    label: '16:9 Widescreen',
    platforms: 'YouTube, X / Twitter Landscape',
    width: 1280,
    height: 720,
    cssAspect: '16 / 9',
  },
];

export default function VideoAspectRatioConverterTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectMediaCapabilities(), []);
  const videoFormats = capabilities.videoExportFormats;
  const canEncode =
    capabilities.hasMediaRecorder && capabilities.hasCanvasCaptureStream && videoFormats.length > 0;

  const [urlManager] = useState(() => new ObjectUrlManager());
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);

  const [presetId, setPresetId] = useState<string>('9-16');
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [backgroundColor, setBackgroundColor] = useState<string>('#050A16');
  const [selectedFormatId, setSelectedFormatId] = useState<string>(videoFormats[0]?.id ?? '');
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

  const activePreset = useMemo(
    () => ASPECT_PRESETS.find((p) => p.id === presetId) ?? ASPECT_PRESETS[0],
    [presetId],
  );
  const selectedFormat = useMemo(
    () => videoFormats.find((f) => f.id === selectedFormatId) ?? videoFormats[0],
    [videoFormats, selectedFormatId],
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
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_RATIO_RULE);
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
          `Video duration (${formatMediaTime(probed.duration)}) exceeds the ${MEDIA_LIMITS.MAX_VIDEO_COMPRESS_SECONDS / 60}-minute browser safeguard.`,
        );
        return;
      }
      setMetadata(probed);
      setSourceUrl(urlManager.create(item.file));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read selected video.');
    }
  };

  const handleConvertRatio = async () => {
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
    setProgress({ percent: 5, message: `Reframing video to ${activePreset.label}...` });

    try {
      const converted = await reencodeVideoSegment(files[0].file, metadata, {
        startSec: 0,
        endSec: metadata.duration,
        fps: 30,
        videoBitsPerSecond: 2_500_000,
        audioBitsPerSecond: 128_000,
        preserveAudio,
        aspectRatio: {
          outputWidth: activePreset.width,
          outputHeight: activePreset.height,
          fit: fitMode,
          backgroundColor,
        },
        format: selectedFormat,
        suffix: activePreset.id,
        signal: controller.signal,
        onProgress: (percent, message) => setProgress({ percent, message }),
      });
      const previewUrl = urlManager.create(converted.blob);
      setResult({ ...converted, previewUrl });
      showToast({
        title: `Converted to ${activePreset.label}`,
        description: `Exported ${converted.width}×${converted.height} (${formatFileSize(converted.sizeBytes)}).`,
        variant: 'success',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aspect ratio conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5">
          <MediaCapabilityBanner
            title="Detected Browser Aspect Ratio Conversion Support"
            items={[
              {
                label: 'Canvas Framing & Crop/Pad',
                supported: capabilities.hasCanvasCaptureStream,
              },
              {
                label: 'MediaRecorder Encoding',
                supported: canEncode,
                detail: canEncode ? videoFormats[0]?.label : 'Unavailable',
              },
            ]}
            warning="Aspect ratio conversion runs locally in real time via Canvas crop/pad and MediaRecorder (up to 4 minutes per clip)."
          />

          <FileUploader
            files={files}
            onFilesSelected={handleFilesSelected}
            onRemoveFile={resetAll}
            onClearAll={resetAll}
            validationRules={VIDEO_RATIO_RULE}
            validationErrors={validationErrors.map((msg) => ({
              code: 'UNSUPPORTED_MIME',
              message: msg,
            }))}
            multiple={false}
            title="Drop a local video to reframe for social media (up to 200 MB)"
            description="Convert to 9:16 Reels/TikTok/Shorts, 1:1 Square, 4:5 Portrait, or 16:9 YouTube locally."
          />

          {error && <DevErrorBanner title="Video Aspect Ratio Converter Error" message={error} />}

          {metadata && sourceUrl && (
            <div className="space-y-5">
              <MediaMetadataPanel
                items={[
                  { label: 'Original', value: `${metadata.width} × ${metadata.height}` },
                  { label: 'Target Preset', value: `${activePreset.label} (${activePreset.width}×${activePreset.height})` },
                  { label: 'Framing Mode', value: fitMode === 'cover' ? 'Crop to Fill' : 'Fit with Backdrop Pad' },
                  { label: 'Duration', value: formatMediaTime(metadata.duration) },
                ]}
              />

              {/* Aspect Preset Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {ASPECT_PRESETS.map((preset) => {
                  const selected = preset.id === activePreset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={busy}
                      onClick={() => setPresetId(preset.id)}
                      className={`min-h-11 rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600 dark:border-blue-400 dark:bg-blue-950/50 dark:ring-blue-400'
                          : 'border-slate-200 bg-white hover:border-blue-300 dark:border-slate-800 dark:bg-[#0D172E] dark:hover:border-blue-500/60'
                      }`}
                    >
                      <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {preset.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {preset.platforms}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-blue-700 dark:text-sky-400">
                        {preset.width} × {preset.height}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Framing & Output Controls */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-[#0D172E]/85">
                <div>
                  <label
                    htmlFor="ratio-fit-mode"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Framing Mode
                  </label>
                  <select
                    id="ratio-fit-mode"
                    value={fitMode}
                    disabled={busy}
                    onChange={(e) => setFitMode(e.target.value as 'cover' | 'contain')}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    <option value="cover">Crop to Fill (Full-screen center crop)</option>
                    <option value="contain">Fit with Backdrop Pad (No cropping)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ratio-bg-color"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Backdrop Pad Color
                  </label>
                  <div className="mt-1.5 flex items-center gap-2">
                    <input
                      id="ratio-bg-color"
                      type="color"
                      value={backgroundColor}
                      disabled={busy || fitMode === 'cover'}
                      onChange={(e) => setBackgroundColor(e.target.value)}
                      className="h-11 w-14 cursor-pointer rounded-lg border border-slate-300 bg-white p-1 disabled:opacity-40 dark:border-slate-700 dark:bg-[#070E1D]"
                    />
                    <span className="font-mono text-xs text-slate-600 dark:text-slate-400">
                      {fitMode === 'cover' ? 'Used in Fit mode' : backgroundColor}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ratio-format"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Output Format
                  </label>
                  <select
                    id="ratio-format"
                    value={selectedFormat?.id ?? ''}
                    disabled={busy || !canEncode}
                    onChange={(e) => setSelectedFormatId(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    {videoFormats.length > 0 ? (
                      videoFormats.map((fmt) => (
                        <option key={fmt.id} value={fmt.id}>
                          {fmt.label}
                        </option>
                      ))
                    ) : (
                      <option value="">No supported encoder</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Framing Preview Stage */}
              <div className="rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-800 dark:bg-[#050A16]">
                <p className="mb-2 text-center text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Live Framing Preview ({activePreset.label} · {fitMode === 'cover' ? 'Crop to Fill' : 'Fit with Pad'})
                </p>
                <div
                  className="mx-auto max-h-[340px] overflow-hidden rounded-lg border border-slate-300 dark:border-slate-700"
                  style={{
                    aspectRatio: activePreset.cssAspect,
                    backgroundColor,
                  }}
                >
                  <video
                    src={sourceUrl}
                    controls
                    playsInline
                    className={`h-full w-full ${fitMode === 'cover' ? 'object-cover' : 'object-contain'}`}
                  />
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
                  Keep audio track (when supported)
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canEncode || busy}
                    onClick={() => void handleConvertRatio()}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Crop className="h-4 w-4" aria-hidden="true" />
                    {busy ? 'Reframing Video...' : `Export ${activePreset.label}`}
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
                title="Aspect ratio video ready"
                detail={`${result.fileName} · ${result.width}×${result.height} · ${formatFileSize(result.sizeBytes)}`}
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
                    Download Reframed Video
                  </button>
                </div>
                <video
                  src={result.previewUrl}
                  controls
                  playsInline
                  className="mx-auto mt-3 max-h-[340px] w-full rounded-lg bg-black"
                />
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
