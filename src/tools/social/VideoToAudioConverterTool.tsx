import { Download, Music, RefreshCw } from 'lucide-react';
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
import { convertAudioFile, type AudioConversionResult } from '../../services/media/audioEngineService';
import {
  detectMediaCapabilities,
  formatMediaTime,
  MEDIA_LIMITS,
  type AudioExportFormatOption,
} from '../../services/media/codecSupportService';
import {
  detectMediaStudioCapabilities,
  runMediaStudioRequest,
} from '../../services/media/mediaStudioService';
import { probeVideoMetadata, type VideoMetadata } from '../../services/media/videoEngineService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const VIDEO_AUDIO_RULE: FileValidationRule = {
  allowedExtensions: ['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.mkv'],
  allowedMimeTypes: ['video/*'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_AUDIO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

interface VideoAudioFormatChoice {
  id: string;
  label: string;
  extension: string;
  mimeType: string;
  engine: 'mp3-worker' | 'wav-pcm' | 'media-recorder';
  supportsBitrate: boolean;
  description: string;
  nativeFormat?: AudioExportFormatOption;
}

const BITRATE_OPTIONS = [
  { value: 96_000, label: '96 kbps (Compact voice)' },
  { value: 128_000, label: '128 kbps (Standard web)' },
  { value: 192_000, label: '192 kbps (High quality)' },
  { value: 256_000, label: '256 kbps (Music & creator)' },
  { value: 320_000, label: '320 kbps (Maximum MP3)' },
];

export default function VideoToAudioConverterTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectMediaCapabilities(), []);
  const studioCaps = useMemo(() => detectMediaStudioCapabilities(), []);
  const canEncodeMp3Worker = studioCaps.hasWorker;

  const formatChoices = useMemo<VideoAudioFormatChoice[]>(() => {
    const list: VideoAudioFormatChoice[] = [];
    if (canEncodeMp3Worker) {
      list.push({
        id: 'mp3-worker',
        label: 'MP3 (LAME / Web Worker Encoder)',
        extension: '.mp3',
        mimeType: 'audio/mpeg',
        engine: 'mp3-worker',
        supportsBitrate: true,
        description:
          'Genuine MP3 audio encoded off the main thread in a dedicated Web Worker via @mediabunny/mp3-encoder.',
      });
    }
    for (const fmt of capabilities.audioExportFormats) {
      list.push({
        id: fmt.id,
        label: fmt.label,
        extension: fmt.extension,
        mimeType: fmt.mimeType,
        engine: fmt.engine,
        supportsBitrate: fmt.supportsBitrate,
        description: fmt.description,
        nativeFormat: fmt,
      });
    }
    return list;
  }, [canEncodeMp3Worker, capabilities.audioExportFormats]);

  const [urlManager] = useState(() => new ObjectUrlManager());
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [selectedFormatId, setSelectedFormatId] = useState<string>(formatChoices[0]?.id ?? 'wav-pcm16');
  const [audioBitrate, setAudioBitrate] = useState<number>(192_000);
  const [sampleRate, setSampleRate] = useState<number>(0);
  const [channels, setChannels] = useState<'original' | 'stereo' | 'mono'>('original');

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(AudioConversionResult & { previewUrl: string }) | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const selectedFormat = useMemo(
    () => formatChoices.find((f) => f.id === selectedFormatId) ?? formatChoices[0],
    [formatChoices, selectedFormatId],
  );

  const resetAll = () => {
    abortRef.current?.abort();
    urlManager.revokeAll();
    setFiles([]);
    setValidationErrors([]);
    setMetadata(null);
    setResult(null);
    setError(null);
  };

  const handleFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], VIDEO_AUDIO_RULE);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read selected video.');
    }
  };

  const handleExtractAudio = async () => {
    if (!files[0] || !selectedFormat) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (result?.previewUrl) {
      urlManager.revoke(result.previewUrl);
      setResult(null);
    }

    setBusy(true);
    setError(null);
    setProgress({
      percent: 5,
      message:
        selectedFormat.engine === 'mp3-worker'
          ? 'Extracting and encoding MP3 in a background Web Worker...'
          : 'Decoding audio track locally via Web Audio API...',
    });

    try {
      if (selectedFormat.engine === 'mp3-worker') {
        const channelCount = channels === 'mono' ? 1 : channels === 'stereo' ? 2 : undefined;
        const workerResult = await runMediaStudioRequest(
          {
            kind: 'video',
            operation: 'extract-audio',
            files: [files[0].file],
            options: {
              outputFormat: 'mp3',
              audioBitrate,
              sampleRate: sampleRate || undefined,
              numberOfChannels: channelCount,
            },
          },
          {
            signal: controller.signal,
            onProgress: (p) => setProgress({ percent: p.percent ?? 50, message: p.message }),
          },
        );
        const output = workerResult.outputs[0];
        if (!output) {
          throw new Error('MP3 audio extraction produced no output.');
        }
        const blob = new Blob([output.buffer], { type: 'audio/mpeg' });
        const previewUrl = urlManager.create(blob);
        setResult({
          blob,
          fileName: output.fileName,
          mimeType: 'audio/mpeg',
          durationSeconds: metadata?.duration ?? 0,
          sampleRate: sampleRate || 48_000,
          numberOfChannels: channelCount ?? 2,
          sizeBytes: blob.size,
          previewUrl,
        });
        showToast({
          title: 'MP3 audio extracted locally',
          description: `Created ${output.fileName} (${formatFileSize(blob.size)}).`,
          variant: 'success',
        });
        return;
      }

      if (!selectedFormat.nativeFormat) {
        throw new Error('Selected audio format is unavailable in this browser.');
      }

      const converted = await convertAudioFile(files[0].file, {
        format: selectedFormat.nativeFormat,
        sampleRate,
        channels,
        audioBitsPerSecond: selectedFormat.supportsBitrate ? audioBitrate : undefined,
        signal: controller.signal,
        onProgress: (percent, message) => setProgress({ percent, message }),
      });
      const previewUrl = urlManager.create(converted.blob);
      setResult({ ...converted, previewUrl });
      showToast({
        title: 'Audio extracted locally',
        description: `Created ${converted.fileName} (${formatFileSize(converted.sizeBytes)}).`,
        variant: 'success',
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not extract audio from this video. The video may have no audio track or use an unsupported codec.',
      );
    } finally {
      setBusy(false);
    }
  };

  const canExtract =
    selectedFormat?.engine === 'mp3-worker' ? canEncodeMp3Worker : capabilities.hasAudioContext;

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <MediaCapabilityBanner
            title="Detected Browser Audio Extraction Support"
            items={[
              {
                label: 'MP3 Encoder (Worker)',
                supported: canEncodeMp3Worker,
                detail: canEncodeMp3Worker
                  ? 'Genuine MP3 encoding via lazy Web Worker (96–320 kbps)'
                  : 'Web Worker unavailable in this environment',
              },
              {
                label: 'WAV PCM Export',
                supported: capabilities.hasAudioContext,
                detail: 'Instant offline 16-bit / 32-bit RIFF WAV',
              },
              {
                label: 'Browser Native Compressed',
                supported: capabilities.audioExportFormats.some((f) => f.engine === 'media-recorder'),
                detail:
                  capabilities.audioExportFormats
                    .filter((f) => f.engine === 'media-recorder')
                    .map((f) => f.label)
                    .join(', ') || 'MP3 & WAV available',
              },
            ]}
            warning="Audio is genuinely decoded and re-encoded 100% locally on your device — never merely renamed. MP3 runs in a lazily loaded Web Worker that terminates immediately when finished or cancelled."
          />

          <FileUploader
            files={files}
            onFilesSelected={handleFilesSelected}
            onRemoveFile={resetAll}
            onClearAll={resetAll}
            validationRules={VIDEO_AUDIO_RULE}
            validationErrors={validationErrors.map((msg) => ({
              code: 'UNSUPPORTED_MIME',
              message: msg,
            }))}
            multiple={false}
            title="Drop a local video to extract its audio track (up to 100 MB)"
            description="Supports browser-decoded MP4, WebM, MOV, and MKV videos with an audio track."
          />

          {error && <DevErrorBanner title="Video to Audio Error" message={error} />}

          {metadata && (
            <div className="space-y-4">
              <MediaMetadataPanel
                items={[
                  { label: 'Source Video', value: metadata.fileName },
                  { label: 'Dimensions', value: `${metadata.width} × ${metadata.height}` },
                  { label: 'Duration', value: formatMediaTime(metadata.duration) },
                  { label: 'Source Size', value: formatFileSize(metadata.sizeBytes) },
                ]}
              />

              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-[#0D172E]/85">
                <div>
                  <label
                    htmlFor="v2a-format"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Audio Output Format
                  </label>
                  <select
                    id="v2a-format"
                    value={selectedFormat?.id ?? ''}
                    disabled={busy}
                    onChange={(e) => setSelectedFormatId(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    {formatChoices.map((fmt) => (
                      <option key={fmt.id} value={fmt.id}>
                        {fmt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="v2a-bitrate"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Audio Bitrate
                  </label>
                  <select
                    id="v2a-bitrate"
                    value={audioBitrate}
                    disabled={busy || !selectedFormat?.supportsBitrate}
                    onChange={(e) => setAudioBitrate(Number(e.target.value))}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    {selectedFormat?.supportsBitrate ? (
                      BITRATE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))
                    ) : (
                      <option value={audioBitrate}>Uncompressed PCM (Lossless WAV)</option>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="v2a-rate"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Sample Rate
                  </label>
                  <select
                    id="v2a-rate"
                    value={sampleRate}
                    disabled={busy}
                    onChange={(e) => setSampleRate(Number(e.target.value))}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    <option value={0}>Keep Original Sample Rate</option>
                    <option value={48000}>48,000 Hz (Video Standard)</option>
                    <option value={44100}>44,100 Hz (Music / Podcast)</option>
                    <option value={22050}>22,050 Hz (Voice Compact)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="v2a-channels"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Channels
                  </label>
                  <select
                    id="v2a-channels"
                    value={channels}
                    disabled={busy}
                    onChange={(e) => setChannels(e.target.value as 'original' | 'stereo' | 'mono')}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-[#070E1D] dark:text-slate-100"
                  >
                    <option value="original">Keep Original Channels</option>
                    <option value="stereo">Stereo (2 channels)</option>
                    <option value="mono">Mono (1 channel — smaller)</option>
                  </select>
                </div>
              </div>

              {selectedFormat && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedFormat.description}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={!canExtract || busy}
                  onClick={() => void handleExtractAudio()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500"
                >
                  <Music className="h-4 w-4" aria-hidden="true" />
                  {busy ? 'Extracting Audio...' : 'Extract Audio'}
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
                title="Audio track extracted"
                detail={`${result.fileName} · ${formatMediaTime(result.durationSeconds)} · ${result.sampleRate.toLocaleString()} Hz · ${formatFileSize(result.sizeBytes)}`}
              />
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]/85">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {result.fileName}
                    </span>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      Output size: {formatFileSize(result.sizeBytes)} · {result.mimeType}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadBlob(result.blob, result.fileName)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    Download Audio
                  </button>
                </div>
                <audio
                  src={result.previewUrl}
                  controls
                  aria-label="Extracted audio preview"
                  className="mt-3 w-full"
                />
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
