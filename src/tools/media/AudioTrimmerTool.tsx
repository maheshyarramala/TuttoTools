import {
  Archive,
  Download,
  Plus,
  RefreshCw,
  Scissors,
  Sparkles,
  SplitSquareHorizontal,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DevErrorBanner, DevSuccessBanner } from '../../components/developer/DevCodePanel';
import { FileUploader } from '../../components/engine/FileUploader';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import {
  AudioWaveformView,
  CollapsibleMediaPanel,
  MediaCapabilityBanner,
  MediaMetadataPanel,
  MediaProgressBar,
  MediaTimelineControls,
} from '../../components/media/MediaShared';
import { useToast } from '../../hooks/useToast';
import {
  createZipFromOutputs,
  downloadBlob,
  formatFileSize,
  ObjectUrlManager,
} from '../../services/fileService';
import { validateFiles } from '../../services/fileValidationService';
import {
  computeWaveformPeaks,
  decodeAudioFile,
  detectAudioSilence,
  estimateAudioOutputBytes,
  splitAudioAtPoints,
  trimDecodedAudio,
  type AudioConversionResult,
  type AudioSilenceDetectionResult,
  type DecodedAudioData,
} from '../../services/media/audioEngineService';
import {
  detectMediaCapabilities,
  formatMediaTime,
  MEDIA_LIMITS,
  validateTrimRange,
} from '../../services/media/codecSupportService';
import type { FileValidationRule, ValidatedFileItem } from '../../types/engine';
import type { ToolWorkspaceProps } from '../../types/tool';

const SINGLE_AUDIO_RULE: FileValidationRule = {
  allowedExtensions: ['.mp3', '.wav', '.ogg', '.m4a', '.webm', '.flac', '.aac'],
  allowedMimeTypes: ['audio/*', 'video/webm'],
  maxFileSizeBytes: MEDIA_LIMITS.MAX_AUDIO_FILE_BYTES,
  maxFiles: 1,
  verifySignature: false,
};

type AudioEditMode = 'trim' | 'split';

interface ExportedAudioClip extends AudioConversionResult {
  previewUrl: string;
  label: string;
}

export default function AudioTrimmerTool({ tool }: ToolWorkspaceProps) {
  const capabilities = useMemo(() => detectMediaCapabilities(), []);
  const formats = capabilities.audioExportFormats;

  const [urlManager] = useState(() => new ObjectUrlManager());
  const [files, setFiles] = useState<ValidatedFileItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [decoding, setDecoding] = useState(false);
  const [decoded, setDecoded] = useState<DecodedAudioData | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);

  const [mode, setMode] = useState<AudioEditMode>('trim');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(0);
  const [splitPointsSec, setSplitPointsSec] = useState<number[]>([]);
  const [newSplitInput, setNewSplitInput] = useState('');

  const [selectedFormatId, setSelectedFormatId] = useState<string>(formats[0]?.id ?? 'wav-pcm16');
  const [gainPercent, setGainPercent] = useState(100);
  const [fadeInSec, setFadeInSec] = useState(0);
  const [fadeOutSec, setFadeOutSec] = useState(0);
  const [speed, setSpeed] = useState(1);

  const [silenceResult, setSilenceResult] = useState<AudioSilenceDetectionResult | null>(null);
  const [removeSilenceEnabled, setRemoveSilenceEnabled] = useState(false);
  const [silenceThresholdDb, setSilenceThresholdDb] = useState(-40);
  const [minSilenceSec, setMinSilenceSec] = useState(0.5);

  const [isPreviewing, setIsPreviewing] = useState(false);
  const [playheadSec, setPlayheadSec] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [zipping, setZipping] = useState(false);
  const [progress, setProgress] = useState({ percent: 0, message: '' });
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ExportedAudioClip[]>([]);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  useEffect(() => {
    if (audioElRef.current) {
      audioElRef.current.playbackRate = speed;
    }
  }, [speed, sourceUrl]);

  const selectedFormat = useMemo(
    () => formats.find((f) => f.id === selectedFormatId) ?? formats[0],
    [formats, selectedFormatId],
  );

  const rangeValidation = useMemo(
    () =>
      decoded
        ? validateTrimRange(startSec, endSec, decoded.duration, { minSegmentSec: 0.1 })
        : { valid: false, segmentDuration: 0 },
    [decoded, startSec, endSec],
  );

  const splitRanges = useMemo(() => {
    if (!decoded) return [];
    const sorted = Array.from(
      new Set(
        splitPointsSec
          .filter((pt) => Number.isFinite(pt) && pt > 0.05 && pt < decoded.duration - 0.05)
          .map((pt) => Number(pt.toFixed(2))),
      ),
    ).sort((a, b) => a - b);
    const boundaries = [0, ...sorted, decoded.duration];
    const parts: { index: number; startSec: number; endSec: number; durationSec: number }[] = [];
    for (let i = 0; i < boundaries.length - 1; i += 1) {
      const s = boundaries[i];
      const e = boundaries[i + 1];
      if (e - s >= 0.05) {
        parts.push({ index: i + 1, startSec: s, endSec: e, durationSec: e - s });
      }
    }
    return parts;
  }, [decoded, splitPointsSec]);

  const estimatedExport = useMemo(() => {
    if (!decoded || !selectedFormat) return null;
    const rawDuration =
      mode === 'trim' ? Math.max(0, rangeValidation.segmentDuration) : decoded.duration;
    const silenceAdjustment =
      removeSilenceEnabled && silenceResult ? Math.min(rawDuration * 0.9, silenceResult.totalSilenceSec) : 0;
    const adjustedDuration = Math.max(0.05, (rawDuration - silenceAdjustment) / Math.max(0.5, speed));
    const estBytes = estimateAudioOutputBytes(
      adjustedDuration,
      decoded.sampleRate,
      decoded.numberOfChannels,
      selectedFormat,
    );
    return { durationSeconds: adjustedDuration, estBytes };
  }, [decoded, selectedFormat, mode, rangeValidation.segmentDuration, removeSilenceEnabled, silenceResult, speed]);

  const stopPreview = () => {
    const el = audioElRef.current;
    if (el) el.pause();
    setIsPreviewing(false);
  };

  const clearResults = () => {
    results.forEach((item) => urlManager.revoke(item.previewUrl));
    setResults([]);
  };

  const resetAll = () => {
    stopPreview();
    abortRef.current?.abort();
    urlManager.revokeAll();
    setFiles([]);
    setValidationErrors([]);
    setDecoded(null);
    setPeaks([]);
    setSourceUrl(null);
    setStartSec(0);
    setEndSec(0);
    setSplitPointsSec([]);
    setNewSplitInput('');
    setSilenceResult(null);
    setRemoveSilenceEnabled(false);
    setPlayheadSec(null);
    setError(null);
    setResults([]);
  };

  const handleFilesSelected = async (incoming: File[] | FileList) => {
    resetAll();
    const checked = await validateFiles(Array.from(incoming), [], SINGLE_AUDIO_RULE);
    if (checked.errors.length > 0) {
      setValidationErrors(checked.errors.map((e) => e.message));
      return;
    }
    const item = checked.accepted[0];
    if (!item) return;

    setFiles([item]);
    setDecoding(true);
    setError(null);

    try {
      const audioData = await decodeAudioFile(item.file);
      const nextUrl = urlManager.create(item.file);
      setDecoded(audioData);
      setPeaks(computeWaveformPeaks(audioData.channelData, 140));
      setSourceUrl(nextUrl);
      setStartSec(0);
      setEndSec(Number(audioData.duration.toFixed(2)));
      setSplitPointsSec(
        audioData.duration >= 1 ? [Number((audioData.duration / 2).toFixed(2))] : [],
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to decode selected audio file.');
    } finally {
      setDecoding(false);
    }
  };

  const handleTogglePreview = () => {
    const el = audioElRef.current;
    if (!el || !rangeValidation.valid) return;
    if (isPreviewing) {
      stopPreview();
      return;
    }
    el.playbackRate = speed;
    el.currentTime = mode === 'trim' ? startSec : 0;
    setPlayheadSec(el.currentTime);
    setIsPreviewing(true);
    void el.play().catch(() => {
      setIsPreviewing(false);
    });
  };

  const handleSeek = (sec: number) => {
    const el = audioElRef.current;
    setPlayheadSec(sec);
    if (el) {
      el.currentTime = sec;
    }
  };

  const handleTimeUpdate = () => {
    const el = audioElRef.current;
    if (!el) return;
    setPlayheadSec(el.currentTime);
    if (mode === 'trim' && isPreviewing && el.currentTime >= endSec) {
      el.pause();
      setIsPreviewing(false);
    }
  };

  const handleDetectSilence = () => {
    if (!decoded) return;
    const detected = detectAudioSilence(decoded.channelData, decoded.sampleRate, {
      thresholdDb: silenceThresholdDb,
      minSilenceSec,
    });
    setSilenceResult(detected);
    showToast({
      title:
        detected.regions.length > 0
          ? `Detected ${detected.regions.length} silent section${detected.regions.length === 1 ? '' : 's'}`
          : 'No silent sections detected',
      description:
        detected.regions.length > 0
          ? `Total silence: ${formatMediaTime(detected.totalSilenceSec)} at ${silenceThresholdDb} dB.`
          : `Try raising the silence threshold above ${silenceThresholdDb} dB.`,
      variant: 'info',
    });
  };

  const handleAddSplitPoint = (candidateSec?: number) => {
    if (!decoded) return;
    const value =
      typeof candidateSec === 'number'
        ? candidateSec
        : Number(newSplitInput || (playheadSec ?? decoded.duration / 2));
    if (!Number.isFinite(value) || value <= 0.1 || value >= decoded.duration - 0.1) {
      setError('Split point must be inside the audio duration (at least 0.1s from either edge).');
      return;
    }
    setError(null);
    const rounded = Number(value.toFixed(2));
    setSplitPointsSec((prev) =>
      Array.from(new Set([...prev, rounded])).sort((a, b) => a - b),
    );
    setNewSplitInput('');
  };

  const handleRemoveSplitPoint = (pt: number) => {
    setSplitPointsSec((prev) => prev.filter((item) => item !== pt));
  };

  const handleExport = async () => {
    if (!decoded || !files[0] || !selectedFormat) return;
    if (mode === 'trim' && !rangeValidation.valid) return;
    if (mode === 'split' && splitRanges.length < 2) {
      setError('Add at least one split point inside the audio track before splitting.');
      return;
    }

    stopPreview();
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    clearResults();

    setBusy(true);
    setError(null);

    const silenceConfig = removeSilenceEnabled
      ? { enabled: true, thresholdDb: silenceThresholdDb, minSilenceSec }
      : undefined;

    try {
      if (mode === 'trim') {
        setProgress({ percent: 10, message: 'Trimming audio segment...' });
        const trimmed = await trimDecodedAudio(decoded, files[0].name, {
          startSec,
          endSec,
          format: selectedFormat,
          gainPercent,
          fadeInSec,
          fadeOutSec,
          speed,
          removeSilence: silenceConfig,
          signal: controller.signal,
          onProgress: (percent, message) => setProgress({ percent, message }),
        });
        const previewUrl = urlManager.create(trimmed.blob);
        setResults([{ ...trimmed, previewUrl, label: trimmed.fileName }]);
        showToast({
          title: 'Audio trimmed locally',
          description: `Exported ${formatMediaTime(trimmed.durationSeconds)} segment as ${trimmed.fileName}.`,
          variant: 'success',
        });
      } else {
        const segments = splitAudioAtPoints(decoded.channelData, decoded.sampleRate, splitPointsSec);
        if (segments.length < 2) {
          throw new Error('Add at least one valid split point inside the track duration.');
        }

        const exportedParts: ExportedAudioClip[] = [];
        for (let i = 0; i < segments.length; i += 1) {
          if (controller.signal.aborted) {
            throw new DOMException('Audio splitting cancelled.', 'AbortError');
          }
          const segment = segments[i];
          const partBasePct = Math.round((i / segments.length) * 100);
          const partSpanPct = Math.max(1, Math.round(100 / segments.length));
          const part = await trimDecodedAudio(decoded, files[0].name, {
            startSec: segment.startSec,
            endSec: segment.endSec,
            format: selectedFormat,
            gainPercent,
            fadeInSec,
            fadeOutSec,
            speed,
            removeSilence: silenceConfig,
            suffix: `part-${i + 1}`,
            signal: controller.signal,
            onProgress: (pct, message) =>
              setProgress({
                percent: Math.min(99, partBasePct + Math.round((pct / 100) * partSpanPct)),
                message: `Part ${i + 1}/${segments.length}: ${message}`,
              }),
          });
          exportedParts.push({
            ...part,
            previewUrl: urlManager.create(part.blob),
            label: `Part ${i + 1} (${formatMediaTime(segment.startSec)} – ${formatMediaTime(segment.endSec)})`,
          });
        }
        setResults(exportedParts);
        showToast({
          title: `Audio split into ${exportedParts.length} parts`,
          description: 'Preview or download each part individually or as a ZIP archive.',
          variant: 'success',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process audio.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadAllZip = async () => {
    if (results.length < 2) return;
    setZipping(true);
    try {
      const zip = await createZipFromOutputs(
        results.map((item, idx) => ({
          id: `audio-part-${idx}`,
          label: item.label,
          fileName: item.fileName,
          mimeType: item.mimeType,
          kind: 'file',
          blob: item.blob,
          sizeBytes: item.sizeBytes,
        })),
        'tuttotools-split-audio.zip',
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
            title="Local Audio Studio Engine"
            items={[
              {
                label: 'Web Audio Waveform, Trim & Split',
                supported: capabilities.hasAudioContext,
                detail: capabilities.hasAudioContext ? 'Sample-accurate PCM' : 'Unavailable',
              },
              {
                label: 'Silence Detection & Speed DSP',
                supported: true,
                detail: '100% browser-local',
              },
              {
                label: 'Lossless WAV Export',
                supported: true,
                detail: 'Instant offline PCM',
              },
            ]}
          />

          <FileUploader
            files={files}
            onFilesSelected={handleFilesSelected}
            onRemoveFile={resetAll}
            onClearAll={resetAll}
            validationRules={SINGLE_AUDIO_RULE}
            validationErrors={validationErrors.map((msg) => ({
              code: 'UNSUPPORTED_MIME',
              message: msg,
            }))}
            multiple={false}
            title="Drop an audio file to trim or split (up to 100 MB)"
            description="Supports browser-decodable MP3, WAV, OGG, M4A/AAC, FLAC, and WebM audio."
          />

          {decoding && <MediaProgressBar percent={45} message="Decoding audio waveform locally..." />}
          {error && <DevErrorBanner title="Audio Studio Error" message={error} />}

          {decoded && files[0] && (
            <>
              <MediaMetadataPanel
                items={[
                  { label: 'Duration', value: formatMediaTime(decoded.duration) },
                  { label: 'Sample Rate', value: `${decoded.sampleRate.toLocaleString()} Hz` },
                  {
                    label: 'Channels',
                    value:
                      decoded.numberOfChannels === 1
                        ? 'Mono (1)'
                        : `Stereo (${decoded.numberOfChannels})`,
                  },
                  {
                    label: 'Est. Output',
                    value: estimatedExport
                      ? `${formatMediaTime(estimatedExport.durationSeconds)} · ~${formatFileSize(estimatedExport.estBytes)}`
                      : formatFileSize(files[0].size),
                  },
                ]}
              />

              {/* Mode Switcher: Trim vs Split */}
              <div
                role="tablist"
                aria-label="Audio editing mode"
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
                  Trim Single Clip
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
                  Split Audio
                </button>
              </div>

              <AudioWaveformView
                peaks={peaks}
                duration={decoded.duration}
                startSec={mode === 'trim' ? startSec : 0}
                endSec={mode === 'trim' ? endSec : decoded.duration}
                playheadSec={playheadSec}
                splitPointsSec={mode === 'split' ? splitPointsSec : undefined}
                silenceRegions={silenceResult?.regions}
                onStartChange={mode === 'trim' ? setStartSec : undefined}
                onEndChange={mode === 'trim' ? setEndSec : undefined}
                onSeek={handleSeek}
              />

              {sourceUrl && (
                <audio
                  ref={audioElRef}
                  controls
                  src={sourceUrl}
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setIsPreviewing(false)}
                  onPause={() => setIsPreviewing(false)}
                  className="w-full"
                />
              )}

              {mode === 'trim' ? (
                <MediaTimelineControls
                  duration={decoded.duration}
                  startSec={startSec}
                  endSec={endSec}
                  onStartChange={setStartSec}
                  onEndChange={setEndSec}
                  validation={rangeValidation}
                  isPreviewing={isPreviewing}
                  onTogglePreview={handleTogglePreview}
                />
              ) : (
                <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Split Points ({splitRanges.length} resulting clips)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Tap the waveform to position the playhead, then add one or more split markers.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAddSplitPoint(playheadSec ?? decoded.duration / 2)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-3.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Split at Playhead ({formatMediaTime(playheadSec ?? decoded.duration / 2)})
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      aria-label="Custom split time in seconds"
                      min={0.1}
                      max={Math.max(0.2, decoded.duration - 0.1)}
                      step={0.1}
                      placeholder={`Time in sec (0.1 – ${decoded.duration.toFixed(1)})`}
                      value={newSplitInput}
                      onChange={(e) => setNewSplitInput(e.target.value)}
                      className="min-h-11 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleAddSplitPoint()}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Add Split Marker
                    </button>
                  </div>

                  {splitPointsSec.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {splitPointsSec.map((pt) => (
                        <div
                          key={pt}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        >
                          <span>{formatMediaTime(pt)}</span>
                          <button
                            type="button"
                            aria-label={`Remove split at ${pt}s`}
                            onClick={() => handleRemoveSplitPoint(pt)}
                            className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {splitRanges.length > 0 && (
                    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {splitRanges.map((part) => (
                        <li
                          key={part.index}
                          className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs tabular-nums dark:border-slate-800 dark:bg-slate-950/60"
                        >
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Part {part.index}
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {formatMediaTime(part.startSec)} → {formatMediaTime(part.endSec)} (
                            {formatMediaTime(part.durationSec)})
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </section>
              )}

              <CollapsibleMediaPanel
                title="Audio Adjustments, Silence Removal & Export"
                summary={`Vol ${gainPercent}% · ${speed}× · Fade ${fadeInSec}s/${fadeOutSec}s${removeSilenceEnabled ? ' · Silence removal on' : ''}`}
                defaultOpenMobile={false}
              >
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Volume Gain ({gainPercent}%)
                      <input
                        aria-label="Trim volume gain"
                        type="range"
                        min={0}
                        max={200}
                        step={5}
                        value={gainPercent}
                        onChange={(e) => setGainPercent(Number(e.target.value))}
                        disabled={busy}
                        className="mt-1.5 h-11 w-full accent-indigo-600"
                      />
                    </label>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Audio Speed ({speed}×)
                      <select
                        aria-label="Audio playback speed"
                        value={speed}
                        onChange={(e) => setSpeed(Number(e.target.value))}
                        disabled={busy}
                        className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((factor) => (
                          <option key={factor} value={factor}>
                            {factor}× {factor === 1 ? '(Normal)' : factor < 1 ? '(Slower)' : '(Faster)'}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Fade-In (sec)
                      <input
                        aria-label="Trim fade-in seconds"
                        type="number"
                        min={0}
                        max={15}
                        step={0.25}
                        value={fadeInSec}
                        onChange={(e) => setFadeInSec(Math.max(0, Number(e.target.value) || 0))}
                        disabled={busy}
                        className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </label>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Fade-Out (sec)
                      <input
                        aria-label="Trim fade-out seconds"
                        type="number"
                        min={0}
                        max={15}
                        step={0.25}
                        value={fadeOutSec}
                        onChange={(e) => setFadeOutSec(Math.max(0, Number(e.target.value) || 0))}
                        disabled={busy}
                        className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                      />
                    </label>
                  </div>

                  {/* Silence detection and removal */}
                  <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          Silence Detection & Removal
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {silenceResult
                            ? `${silenceResult.regions.length} quiet region${silenceResult.regions.length === 1 ? '' : 's'} detected (${formatMediaTime(silenceResult.totalSilenceSec)} total)`
                            : 'Scan the decoded waveform for silent pauses before exporting.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleDetectSilence}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                        Detect Silence
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={removeSilenceEnabled}
                          disabled={busy}
                          onChange={(e) => setRemoveSilenceEnabled(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                        />
                        Remove silent sections on export
                      </label>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Threshold ({silenceThresholdDb} dB)
                        <input
                          aria-label="Silence threshold dB"
                          type="range"
                          min={-55}
                          max={-15}
                          step={1}
                          value={silenceThresholdDb}
                          onChange={(e) => setSilenceThresholdDb(Number(e.target.value))}
                          disabled={busy}
                          className="mt-1 h-9 w-full accent-indigo-600"
                        />
                      </label>
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Min Pause (sec)
                        <input
                          aria-label="Minimum silence duration seconds"
                          type="number"
                          min={0.2}
                          max={3}
                          step={0.1}
                          value={minSilenceSec}
                          onChange={(e) =>
                            setMinSilenceSec(Math.max(0.2, Number(e.target.value) || 0.5))
                          }
                          disabled={busy}
                          className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end justify-between gap-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <div className="min-w-[220px] flex-1">
                      <label
                        htmlFor="trim-audio-format"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Output Format
                      </label>
                      <select
                        id="trim-audio-format"
                        value={selectedFormat?.id ?? 'wav-pcm16'}
                        onChange={(e) => setSelectedFormatId(e.target.value)}
                        disabled={busy}
                        className="mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                      >
                        {formats.map((fmt) => (
                          <option key={fmt.id} value={fmt.id}>
                            {fmt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          busy ||
                          (mode === 'trim' ? !rangeValidation.valid : splitRanges.length < 2)
                        }
                        onClick={() => void handleExport()}
                        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-indigo-700 px-5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        {mode === 'trim' ? (
                          <Scissors className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <SplitSquareHorizontal className="h-4 w-4" aria-hidden="true" />
                        )}
                        {busy
                          ? mode === 'trim'
                            ? 'Exporting Clip...'
                            : 'Splitting Audio...'
                          : mode === 'trim'
                            ? 'Export Trimmed Audio'
                            : `Export ${splitRanges.length} Split Parts`}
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

          {results.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <DevSuccessBanner
                    title={
                      results.length === 1
                        ? 'Trimmed audio exported'
                        : `${results.length} audio segments exported`
                    }
                    detail={
                      results.length === 1
                        ? `${results[0].fileName} · ${formatMediaTime(results[0].durationSeconds)} · ${formatFileSize(results[0].sizeBytes)}`
                        : `Total output: ${formatFileSize(results.reduce((acc, r) => acc + r.sizeBytes, 0))}`
                    }
                  />
                </div>
                {results.length > 1 && (
                  <button
                    type="button"
                    disabled={zipping}
                    onClick={() => void handleDownloadAllZip()}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-4 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-200"
                  >
                    <Archive className="h-4 w-4" aria-hidden="true" />
                    {zipping ? 'Bundling ZIP...' : `Download All (${results.length}) ZIP`}
                  </button>
                )}
              </div>

              {results.map((item, idx) => (
                <div
                  key={`${item.fileName}-${idx}`}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {item.label}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {item.fileName} · {formatMediaTime(item.durationSeconds)} ·{' '}
                        {formatFileSize(item.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadBlob(item.blob, item.fileName)}
                      className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-indigo-700 px-4 text-xs font-semibold text-white hover:bg-indigo-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </button>
                  </div>
                  <audio controls src={item.previewUrl} className="mt-3 w-full" />
                </div>
              ))}
            </div>
          )}
        </div>
      }
    />
  );
}
