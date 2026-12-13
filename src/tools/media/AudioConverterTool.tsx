import { Combine, Download, Music, Sliders } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { BatchQueuePanel } from '../../components/engine/BatchQueuePanel';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  CollapsibleMediaPanel,
  MediaCapabilityBanner,
} from '../../components/media/MediaShared';
import { useBatchProcessor } from '../../hooks/useBatchProcessor';
import { useToast } from '../../hooks/useToast';
import {
  downloadBlob,
  formatFileSize,
  ObjectUrlManager,
} from '../../services/fileService';
import {
  adjustAudioSpeed,
  applyAudioFade,
  applyAudioGain,
  convertAudioFile,
  decodeAudioFile,
  encodeWavFromChannels,
  mergeDecodedAudioBuffers,
  removeAudioSilence,
} from '../../services/media/audioEngineService';
import {
  detectMediaCapabilities,
  formatMediaTime,
  MEDIA_LIMITS,
} from '../../services/media/codecSupportService';
import type { FileValidationRule } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const AUDIO_VALIDATION: FileValidationRule = {
  allowedExtensions: ['.mp3', '.wav', '.ogg', '.m4a', '.webm', '.flac', '.aac'],
  allowedMimeTypes: ['audio/*', 'video/webm'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_AUDIO_FILE_BYTES,
  maxTotalSizeBytes: 200 * 1024 * 1024,
  maxFiles: 12,
  verifySignature: false,
};

export default function AudioConverterTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectMediaCapabilities(), []);
  const formats = capabilities.audioExportFormats;

  const [urlManager] = useState(() => new ObjectUrlManager());
  const [selectedFormatId, setSelectedFormatId] = useState<string>(formats[0]?.id ?? 'wav-pcm16');
  const [sampleRate, setSampleRate] = useState<number>(0);
  const [channels, setChannels] = useState<'original' | 'mono' | 'stereo'>('original');
  const [bitrateKbps, setBitrateKbps] = useState<number>(128);
  const [gainPercent, setGainPercent] = useState<number>(100);
  const [speed, setSpeed] = useState<number>(1);
  const [fadeInSec, setFadeInSec] = useState<number>(0);
  const [fadeOutSec, setFadeOutSec] = useState<number>(0);
  const [removeSilenceEnabled, setRemoveSilenceEnabled] = useState<boolean>(false);
  const [silenceThresholdDb, setSilenceThresholdDb] = useState<number>(-40);

  const [merging, setMerging] = useState(false);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [mergedOutput, setMergedOutput] = useState<{
    blob: Blob;
    fileName: string;
    durationSeconds: number;
    sampleRate: number;
    channels: number;
    previewUrl: string;
  } | null>(null);

  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const selectedFormat = useMemo(
    () => formats.find((f) => f.id === selectedFormatId) ?? formats[0],
    [formats, selectedFormatId],
  );

  const batch = useBatchProcessor({
    validation: AUDIO_VALIDATION,
    concurrency: 1,
    zipFileName: 'tuttotools-converted-audio.zip',
    processor: async ({ item, signal, reportProgress }) => {
      if (!selectedFormat) {
        throw new Error('Select an output audio format.');
      }
      const converted = await convertAudioFile(item.file, {
        format: selectedFormat,
        sampleRate,
        channels,
        audioBitsPerSecond: bitrateKbps * 1000,
        gainPercent,
        fadeInSec,
        fadeOutSec,
        speed,
        removeSilence: removeSilenceEnabled
          ? { enabled: true, thresholdDb: silenceThresholdDb, minSilenceSec: 0.5 }
          : undefined,
        signal,
        onProgress: (pct) => reportProgress(pct),
      });
      return {
        blob: converted.blob,
        fileName: converted.fileName,
        mimeType: converted.mimeType,
        sizeBytes: converted.sizeBytes,
        summary: `${formatMediaTime(converted.durationSeconds)} · ${converted.sampleRate.toLocaleString()} Hz · ${converted.numberOfChannels === 1 ? 'Mono' : 'Stereo'}`,
      };
    },
  });

  const handleMergeClips = async () => {
    if (batch.items.length < 2) return;
    setMerging(true);
    setMergeError(null);
    if (mergedOutput?.previewUrl) {
      urlManager.revoke(mergedOutput.previewUrl);
      setMergedOutput(null);
    }

    try {
      const decodedClips = [];
      for (const item of batch.items) {
        decodedClips.push(await decodeAudioFile(item.fileItem.file));
      }
      const targetRate = sampleRate > 0 ? sampleRate : decodedClips[0].sampleRate;
      const merged = await mergeDecodedAudioBuffers(decodedClips, targetRate, channels);
      let dspChannels = merged.channelData;
      if (removeSilenceEnabled) {
        dspChannels = removeAudioSilence(dspChannels, merged.sampleRate, {
          thresholdDb: silenceThresholdDb,
          minSilenceSec: 0.5,
        }).channelData;
      }
      if (Math.abs(speed - 1) > 0.01) {
        dspChannels = adjustAudioSpeed(dspChannels, merged.sampleRate, speed).channelData;
      }
      if (gainPercent !== 100) dspChannels = applyAudioGain(dspChannels, gainPercent);
      if (fadeInSec > 0 || fadeOutSec > 0) {
        dspChannels = applyAudioFade(dspChannels, merged.sampleRate, fadeInSec, fadeOutSec);
      }
      const finalDuration = (dspChannels[0]?.length ?? 0) / merged.sampleRate;
      const wavBuffer = encodeWavFromChannels(dspChannels, merged.sampleRate, 16);
      const blob = new Blob([wavBuffer], { type: 'audio/wav' });
      const previewUrl = urlManager.create(blob);
      setMergedOutput({
        blob,
        fileName: 'tuttotools-merged-audio.wav',
        durationSeconds: finalDuration,
        sampleRate: merged.sampleRate,
        channels: merged.numberOfChannels,
        previewUrl,
      });
      showToast({
        title: 'Audio clips merged locally',
        description: `Merged ${decodedClips.length} tracks (${formatMediaTime(finalDuration)}) into a single WAV file.`,
        variant: 'success',
      });
    } catch (err) {
      setMergeError(err instanceof Error ? err.message : 'Unable to merge audio clips.');
    } finally {
      setMerging(false);
    }
  };

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          <MediaCapabilityBanner
            title="Detected Browser Audio Capabilities"
            items={[
              {
                label: 'Web Audio Decode',
                supported: capabilities.hasAudioContext,
                detail: capabilities.hasAudioContext ? 'MP3/WAV/OGG/AAC/FLAC' : 'Unavailable',
              },
              {
                label: 'PCM WAV & Multi-Clip Merge',
                supported: true,
                detail: 'Instant offline 16/32-bit + DSP',
              },
              {
                label: 'Browser Compressed Export',
                supported: formats.some((f) => f.engine === 'media-recorder'),
                detail:
                  formats
                    .filter((f) => f.engine === 'media-recorder')
                    .map((f) => f.label)
                    .join(', ') || 'WAV only in this browser',
              },
            ]}
            warning="TuttoTools performs real audio decoding, gain/fade/speed/silence DSP, reorderable multi-track merging, and re-encoding locally—never fake file renaming. WAV exports run instantaneously offline. MP3 encoding is intentionally omitted here because native browser MediaRecorder does not provide an MP3 encoder (use Media Studio for MP3 via worker)."
          />

          <FileUploader
            files={batch.items.map((item) => item.fileItem)}
            onFilesSelected={(incoming) => void batch.addFiles(incoming)}
            onRemoveFile={(id) => batch.removeItem(id)}
            onClearAll={() => {
              batch.clearAll();
              if (mergedOutput?.previewUrl) urlManager.revoke(mergedOutput.previewUrl);
              setMergedOutput(null);
              setMergeError(null);
            }}
            validationRules={AUDIO_VALIDATION}
            validationErrors={batch.validationErrors}
            validationWarnings={batch.validationWarnings}
            multiple
            title="Drop audio files here (up to 12 files, 100 MB each)"
            description="Supports batch conversion, reorderable multi-track merge, speed, volume, fade, and silence removal locally."
          />

          <CollapsibleMediaPanel
            title="Output Format & Audio DSP Settings"
            summary={`${selectedFormat?.label ?? 'WAV'} · Vol ${gainPercent}% · ${speed}×${removeSilenceEnabled ? ' · Trim silence' : ''}`}
            defaultOpenMobile={false}
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="audio-format"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Output Format
                  </label>
                  <select
                    id="audio-format"
                    value={selectedFormat?.id ?? 'wav-pcm16'}
                    onChange={(e) => setSelectedFormatId(e.target.value)}
                    disabled={batch.isRunning || merging}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {formats.map((fmt) => (
                      <option key={fmt.id} value={fmt.id}>
                        {fmt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="audio-sample-rate"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Sample Rate
                  </label>
                  <select
                    id="audio-sample-rate"
                    value={sampleRate}
                    onChange={(e) => setSampleRate(Number(e.target.value))}
                    disabled={batch.isRunning || merging}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value={0}>Keep Original</option>
                    <option value={48000}>48,000 Hz (Video / Studio)</option>
                    <option value={44100}>44,100 Hz (CD Quality)</option>
                    <option value={22050}>22,050 Hz (Voice / Compact)</option>
                    <option value={16000}>16,000 Hz (Speech)</option>
                    <option value={8000}>8,000 Hz (Telephony)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="audio-channels"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Channels
                  </label>
                  <select
                    id="audio-channels"
                    value={channels}
                    onChange={(e) => setChannels(e.target.value as 'original' | 'mono' | 'stereo')}
                    disabled={batch.isRunning || merging}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="original">Keep Original</option>
                    <option value="mono">Mono (1 ch)</option>
                    <option value="stereo">Stereo (2 ch)</option>
                  </select>
                </div>

                {selectedFormat?.supportsBitrate ? (
                  <div>
                    <label
                      htmlFor="audio-bitrate"
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                    >
                      Target Bitrate
                    </label>
                    <select
                      id="audio-bitrate"
                      value={bitrateKbps}
                      onChange={(e) => setBitrateKbps(Number(e.target.value))}
                      disabled={batch.isRunning || merging}
                      className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      <option value={64}>64 kbps (Voice)</option>
                      <option value={128}>128 kbps (Standard)</option>
                      <option value={192}>192 kbps (High)</option>
                      <option value={256}>256 kbps (Very High)</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex items-end">
                    <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-400">
                      Uncompressed PCM WAV preserves exact decoded audio without lossy bitrate compression.
                    </p>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1">
                      <Sliders className="h-3.5 w-3.5" aria-hidden="true" /> Volume Gain
                    </span>
                    <span className="font-mono tabular-nums">{gainPercent}%</span>
                  </span>
                  <input
                    aria-label="Audio gain percent"
                    type="range"
                    min={0}
                    max={200}
                    step={5}
                    value={gainPercent}
                    onChange={(e) => setGainPercent(Number(e.target.value))}
                    disabled={batch.isRunning || merging}
                    className="mt-1.5 h-11 w-full accent-indigo-600"
                  />
                </label>

                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Playback Speed ({speed}×)
                  <select
                    aria-label="Batch audio speed"
                    value={speed}
                    onChange={(e) => setSpeed(Number(e.target.value))}
                    disabled={batch.isRunning || merging}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                  >
                    {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((factor) => (
                      <option key={factor} value={factor}>
                        {factor}×
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Fade-In (seconds)
                  <input
                    aria-label="Fade-in seconds"
                    type="number"
                    min={0}
                    max={30}
                    step={0.25}
                    value={fadeInSec}
                    onChange={(e) => setFadeInSec(Math.max(0, Number(e.target.value) || 0))}
                    disabled={batch.isRunning || merging}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>

                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Fade-Out (seconds)
                  <input
                    aria-label="Fade-out seconds"
                    type="number"
                    min={0}
                    max={30}
                    step={0.25}
                    value={fadeOutSec}
                    onChange={(e) => setFadeOutSec(Math.max(0, Number(e.target.value) || 0))}
                    disabled={batch.isRunning || merging}
                    className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={removeSilenceEnabled}
                    disabled={batch.isRunning || merging}
                    onChange={(e) => setRemoveSilenceEnabled(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Remove silent pauses ({silenceThresholdDb} dB, ≥ 0.5s)
                </label>
                {removeSilenceEnabled && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Threshold
                    <input
                      aria-label="Batch silence threshold dB"
                      type="range"
                      min={-55}
                      max={-15}
                      step={1}
                      value={silenceThresholdDb}
                      onChange={(e) => setSilenceThresholdDb(Number(e.target.value))}
                      disabled={batch.isRunning || merging}
                      className="w-32 accent-indigo-600"
                    />
                  </label>
                )}
              </div>

              {batch.items.length >= 2 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Use the queue arrows below to order tracks, then combine all {batch.items.length}{' '}
                    clips sequentially into one continuous WAV track.
                  </p>
                  <button
                    type="button"
                    disabled={merging || batch.isRunning || !capabilities.hasAudioContext}
                    onClick={() => void handleMergeClips()}
                    className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-indigo-300 bg-indigo-50 px-4 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                  >
                    <Combine className="h-3.5 w-3.5" aria-hidden="true" />
                    {merging ? 'Merging Clips...' : `Merge ${batch.items.length} Clips to WAV`}
                  </button>
                </div>
              )}
            </div>
          </CollapsibleMediaPanel>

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
            actionLabel={batch.items.length > 1 ? `Convert ${batch.items.length} Files` : 'Convert Audio'}
          />

          {batch.items.some((item) => item.status === 'completed' && item.output?.objectUrl) && (
            <div className="space-y-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Music className="h-3.5 w-3.5" aria-hidden="true" /> Converted Audio Previews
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
                    <audio controls src={item.output!.objectUrl} className="mt-2 w-full" />
                  </div>
                ))}
            </div>
          )}

          {mergeError && <DevErrorBanner title="Audio Merge Error" message={mergeError} />}
          {mergedOutput && (
            <div className="space-y-3">
              <DevSuccessBanner
                title="Merged WAV ready"
                detail={`${mergedOutput.fileName} · ${formatMediaTime(mergedOutput.durationSeconds)} · ${mergedOutput.sampleRate.toLocaleString()} Hz · ${formatFileSize(mergedOutput.blob.size)}`}
              />
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {mergedOutput.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => downloadBlob(mergedOutput.blob, mergedOutput.fileName)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download Merged WAV
                  </button>
                </div>
                <audio controls src={mergedOutput.previewUrl} className="mt-3 w-full" />
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}
