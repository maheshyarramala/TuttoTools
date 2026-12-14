import { Check, CheckCircle2, Copy, Download, FileText, Info, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DevErrorBanner } from '../../components/developer/DevCodePanel';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { MediaMetadataPanel, MediaProgressBar } from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import {
  detectMimeFromSignature,
  downloadBlob,
  formatFileSize,
  ObjectUrlManager,
  readFileHeaderBytes,
} from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import { formatMediaTime, MEDIA_LIMITS } from '../../services/media/codecSupportService';
import {
  detectMediaStudioCapabilities,
  runMediaStudioRequest,
  type DeepVideoMetadataReport,
} from '../../services/media/mediaStudioService';
import {
  assertValidVideoContainerSignature,
  probeVideoMetadata,
  type VideoMetadata,
} from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_INSPECT_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.mkv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_VIDEO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const temp = y;
    y = x % y;
    x = temp;
  }
  return x || 1;
}

function getCommonRatioLabel(width: number, height: number): string {
  if (width <= 0 || height <= 0) return 'Unavailable';
  const ratio = width / height;
  const known: Array<{ label: string; value: number }> = [
    { label: '16:9 (Widescreen)', value: 16 / 9 },
    { label: '9:16 (Vertical Reels / Shorts)', value: 9 / 16 },
    { label: '1:1 (Square)', value: 1 },
    { label: '4:5 (Portrait Feed)', value: 4 / 5 },
    { label: '4:3 (Classic)', value: 4 / 3 },
    { label: '21:9 (Ultrawide)', value: 21 / 9 },
  ];
  for (const item of known) {
    if (Math.abs(ratio - item.value) < 0.04) {
      return item.label;
    }
  }
  const d = gcd(width, height);
  return `${Math.round(width / d)}:${Math.round(height / d)}`;
}

function formatCodecLabel(codec?: string | null, param?: string | null): string {
  if (!codec) return 'Not exposed by browser / container';
  const normalized = codec.toLowerCase();
  const friendlyMap: Record<string, string> = {
    avc: 'H.264 / AVC',
    hevc: 'H.265 / HEVC',
    vp8: 'VP8',
    vp9: 'VP9',
    av1: 'AV1',
    aac: 'AAC',
    opus: 'Opus',
    mp3: 'MP3',
    flac: 'FLAC',
    vorbis: 'Vorbis',
    'pcm-s16': 'PCM 16-bit',
  };
  const base = friendlyMap[normalized] ?? codec.toUpperCase();
  return param ? `${base} (${param})` : base;
}

export default function VideoMetadataInspectorTool({ tool }: ToolWorkspaceProps) {
  const studioCaps = useMemo(() => detectMediaStudioCapabilities(), []);
  const [urlManager] = useState(() => new ObjectUrlManager());
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [deepMeta, setDeepMeta] = useState<DeepVideoMetadataReport | null>(null);
  const [signatureLabel, setSignatureLabel] = useState<string>('Unknown');
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const resetAll = () => {
    abortRef.current?.abort();
    urlManager.revokeAll();
    setFiles([]);
    setValidationErrors([]);
    setMetadata(null);
    setDeepMeta(null);
    setSignatureLabel('Unknown');
    setSourceUrl(null);
    setBusy(false);
    setError(null);
    setCopiedText(false);
    setCopiedJson(false);
  };

  const handleFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_INSPECT_RULE);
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
    try {
      await assertValidVideoContainerSignature(item.file);
      const headerBytes = await readFileHeaderBytes(item.file, 1024);
      const sig = detectMimeFromSignature(headerBytes);
      setSignatureLabel(
        sig ? `${sig.format} (${sig.mimeTypes[0] ?? 'unknown'})` : item.file.type || 'Unrecognized container',
      );

      // Run browser HTMLVideoElement probe and local Mediabunny Web Worker container demuxing in parallel
      const [browserProbeResult, workerProbeResult] = await Promise.allSettled([
        probeVideoMetadata(item.file),
        studioCaps.hasWorker
          ? runMediaStudioRequest(
              {
                kind: 'video',
                operation: 'metadata',
                files: [item.file],
                options: {},
              },
              { signal: controller.signal },
            )
          : Promise.resolve(null),
      ]);

      if (controller.signal.aborted) return;

      const workerMeta =
        workerProbeResult.status === 'fulfilled' ? workerProbeResult.value?.videoMetadata ?? null : null;
      setDeepMeta(workerMeta);

      if (browserProbeResult.status === 'fulfilled') {
        setMetadata(browserProbeResult.value);
        setSourceUrl(urlManager.create(item.file));
      } else if (workerMeta && workerMeta.video) {
        // Container parsed locally even if HTMLVideoElement cannot decode the codec (e.g., HEVC/MKV)
        setMetadata({
          width: workerMeta.video.width,
          height: workerMeta.video.height,
          duration: workerMeta.durationSeconds,
          sizeBytes: item.file.size,
          fileName: item.file.name,
          mimeType: item.file.type || workerMeta.containerMimeType || 'video/mp4',
        });
        setSourceUrl(null);
      } else {
        throw browserProbeResult.reason instanceof Error
          ? browserProbeResult.reason
          : new Error('Unable to inspect selected video.');
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : 'Unable to inspect selected video.');
      }
    } finally {
      setBusy(false);
    }
  };

  const computed = useMemo(() => {
    if (!metadata) return null;
    const ratio = metadata.width > 0 && metadata.height > 0 ? metadata.width / metadata.height : 1;
    const orientation =
      Math.abs(ratio - 1) < 0.04
        ? 'Square'
        : metadata.width > metadata.height
          ? 'Landscape (Horizontal)'
          : 'Portrait (Vertical)';
    const avgBitrateKbps = Math.round((metadata.sizeBytes * 8) / Math.max(0.1, metadata.duration) / 1000);
    const ratioLabel = getCommonRatioLabel(metadata.width, metadata.height);

    const frameRateLabel = deepMeta?.video?.frameRate
      ? `${deepMeta.video.frameRate} fps`
      : 'Not exposed by browser';
    const videoCodecLabel = deepMeta?.video
      ? formatCodecLabel(deepMeta.video.codec, deepMeta.video.codecParameterString)
      : 'Not exposed by browser';
    const audioCodecLabel = deepMeta?.audio
      ? `${formatCodecLabel(deepMeta.audio.codec, deepMeta.audio.codecParameterString)} · ${deepMeta.audio.sampleRate.toLocaleString()} Hz · ${deepMeta.audio.numberOfChannels} ch`
      : deepMeta
        ? 'No audio track detected'
        : 'Not exposed by browser';

    const platformChecks = [
      {
        platform: 'YouTube Standard (16:9)',
        fit: Math.abs(ratio - 16 / 9) < 0.06,
        note:
          Math.abs(ratio - 16 / 9) < 0.06
            ? 'Matches 16:9 widescreen framing'
            : 'Use Aspect Ratio Converter to frame 16:9',
      },
      {
        platform: 'Reels / TikTok / Shorts (9:16)',
        fit: Math.abs(ratio - 9 / 16) < 0.06 && metadata.duration <= 180,
        note:
          Math.abs(ratio - 9 / 16) < 0.06
            ? 'Vertical 9:16 framing ready for short-form feeds'
            : 'Convert to 9:16 vertical for full-screen mobile feeds',
      },
      {
        platform: 'Instagram Feed (1:1 or 4:5)',
        fit: Math.abs(ratio - 1) < 0.06 || Math.abs(ratio - 4 / 5) < 0.06,
        note:
          Math.abs(ratio - 1) < 0.06 || Math.abs(ratio - 4 / 5) < 0.06
            ? 'Ideal feed aspect ratio'
            : 'Fits best when cropped or padded to 4:5 or 1:1',
      },
    ];

    const report = {
      fileName: metadata.fileName,
      mimeType: metadata.mimeType,
      containerMimeType: deepMeta?.containerMimeType ?? metadata.mimeType,
      detectedContainer: signatureLabel,
      fileSizeBytes: metadata.sizeBytes,
      fileSizeFormatted: formatFileSize(metadata.sizeBytes),
      width: metadata.width,
      height: metadata.height,
      aspectRatio: ratioLabel,
      orientation,
      durationSeconds: Number(metadata.duration.toFixed(3)),
      durationFormatted: formatMediaTime(metadata.duration),
      frameRateFps: deepMeta?.video?.frameRate ?? null,
      videoCodec: deepMeta?.video?.codec ?? null,
      videoCodecParameters: deepMeta?.video?.codecParameterString ?? null,
      audioCodec: deepMeta?.audio?.codec ?? null,
      audioSampleRateHz: deepMeta?.audio?.sampleRate ?? null,
      audioChannels: deepMeta?.audio?.numberOfChannels ?? null,
      estimatedAverageBitrateKbps: avgBitrateKbps,
      tags: deepMeta?.tags ?? {},
    };

    const textReport = [
      `TuttoTools Video Metadata Report`,
      `--------------------------------`,
      `File Name: ${metadata.fileName}`,
      `MIME Type: ${metadata.mimeType}`,
      `Container Signature: ${signatureLabel}`,
      `File Size: ${formatFileSize(metadata.sizeBytes)} (${metadata.sizeBytes.toLocaleString()} bytes)`,
      `Duration: ${formatMediaTime(metadata.duration)} (${metadata.duration.toFixed(2)}s)`,
      `Resolution: ${metadata.width} × ${metadata.height}`,
      `Aspect Ratio: ${ratioLabel} (${orientation})`,
      `Frame Rate: ${frameRateLabel}`,
      `Video Codec: ${videoCodecLabel}`,
      `Audio Codec: ${audioCodecLabel}`,
      `Estimated Avg Bitrate: ~${avgBitrateKbps.toLocaleString()} kbps`,
    ].join('\n');

    return {
      orientation,
      avgBitrateKbps,
      ratioLabel,
      frameRateLabel,
      videoCodecLabel,
      audioCodecLabel,
      platformChecks,
      report,
      textReport,
    };
  }, [metadata, deepMeta, signatureLabel]);

  const handleCopyTextReport = async () => {
    if (!computed) return;
    try {
      await navigator.clipboard.writeText(computed.textReport);
      setCopiedText(true);
      showToast({ title: 'Metadata report copied', variant: 'success' });
      window.setTimeout(() => setCopiedText(false), 2000);
    } catch {
      showToast({
        title: 'Copy failed',
        description: 'Clipboard unavailable in this browser.',
        variant: 'error',
      });
    }
  };

  const handleCopyJson = async () => {
    if (!computed) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(computed.report, null, 2));
      setCopiedJson(true);
      showToast({ title: 'Metadata JSON copied', variant: 'success' });
      window.setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      showToast({
        title: 'Copy failed',
        description: 'Clipboard unavailable in this browser.',
        variant: 'error',
      });
    }
  };

  const handleDownloadJson = () => {
    if (!computed || !metadata) return;
    const blob = new Blob([JSON.stringify(computed.report, null, 2)], {
      type: 'application/json',
    });
    const baseName = metadata.fileName.replace(/\.[^.]+$/, '');
    downloadBlob(blob, `${baseName}-metadata.json`);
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
            validationRules={VIDEO_INSPECT_RULE}
            validationErrors={validationErrors.map((msg) => ({
              code: 'UNSUPPORTED_MIME',
              message: msg,
            }))}
            multiple={false}
            title="Drop a local video to inspect metadata (up to 200 MB)"
            description="Reads duration, dimensions, frame rate, video/audio codecs, MIME type, aspect ratio, and bitrate 100% locally."
          />

          {error && <DevErrorBanner title="Video Metadata Inspector Error" message={error} />}

          {busy && (
            <MediaProgressBar
              percent={50}
              message="Inspecting video container, codecs, and packet timing locally..."
              onCancel={() => abortRef.current?.abort()}
            />
          )}

          {metadata && computed && (
            <div className="space-y-5">
              <MediaMetadataPanel
                items={[
                  { label: 'Resolution', value: `${metadata.width} × ${metadata.height}` },
                  { label: 'Frame Rate', value: computed.frameRateLabel },
                  { label: 'Duration', value: formatMediaTime(metadata.duration) },
                  {
                    label: 'File Size',
                    value: `${formatFileSize(metadata.sizeBytes)} · ~${computed.avgBitrateKbps.toLocaleString()} kbps`,
                  },
                ]}
              />

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-black lg:col-span-5 dark:border-slate-800">
                  {sourceUrl ? (
                    <video
                      src={sourceUrl}
                      controls
                      playsInline
                      aria-label="Inspected video preview"
                      className="mx-auto max-h-[340px] w-full"
                    />
                  ) : (
                    <div className="flex h-full min-h-[200px] items-center justify-center p-6 text-center text-xs text-slate-300">
                      Container metadata was read locally, but this browser cannot play the video
                      codec inline.
                    </div>
                  )}
                </div>

                <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7 dark:border-slate-800 dark:bg-[#0D172E]/85">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                    <h2 className="font-display inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                      <Info className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      Local Video Metadata Report
                    </h2>
                    <button
                      type="button"
                      onClick={resetAll}
                      className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset
                    </button>
                  </div>

                  <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Aspect Ratio &amp; Orientation</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {computed.ratioLabel} · {computed.orientation}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">MIME Type</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {metadata.mimeType}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Video Codec</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {computed.videoCodecLabel}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Audio Codec</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {computed.audioCodecLabel}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Frame Rate</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {computed.frameRateLabel}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500 dark:text-slate-400">Container Signature</dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                        {signatureLabel}
                      </dd>
                    </div>
                  </dl>

                  {deepMeta && Object.keys(deepMeta.tags).length > 0 && (
                    <div className="space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                        Embedded Container Tags
                      </p>
                      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                        {Object.entries(deepMeta.tags).map(([k, v]) => (
                          <div key={k}>
                            <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
                            <dd className="font-medium text-slate-800 dark:text-slate-200">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  )}

                  <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                      Social Format Framing Check
                    </p>
                    {computed.platformChecks.map((check) => (
                      <div
                        key={check.platform}
                        className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-[#070E1D]/70"
                      >
                        <CheckCircle2
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            check.fit
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {check.platform}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400">{check.note}</p>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyTextReport()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      {copiedText ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Copied Report
                        </>
                      ) : (
                        <>
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy Report
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyJson()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      {copiedJson ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          Copied JSON
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy JSON
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadJson}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download JSON
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
