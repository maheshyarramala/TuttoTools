import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ToolWorkspace } from '../../components/engine/ToolWorkspace';
import { PlatformLogo, PlatformSupportBadge } from '../../components/social/PlatformBadge';
import { SocialMediaUrlInput } from '../../components/social/SocialMediaUrlInput';
import { useToast } from '../../hooks/useToast';
import { downloadBlob, formatFileSize, ObjectUrlManager } from '../../services/fileService';
import {
  analyzeMediaUrl,
  getPlatformAdapterById,
  type MediaLinkAnalysis,
  type SocialPlatformId,
} from '../../services/social/platformAdapters';
import {
  fetchVerifiedRemoteMedia,
  MAX_REMOTE_VIDEO_BYTES,
  PLATFORM_CAPABILITY_MATRIX,
  probeVideoBlobMetadata,
  type ProbedVideoMetadata,
  type RemoteMediaErrorCode,
  type RemoteMediaProgress,
  type VerifiedRemoteMedia,
} from '../../services/social/remoteMediaService';
import { buildYouTubeOfficialPreview } from '../../services/social/socialResolverService';
import type { ToolWorkspaceProps } from '../../types/tool';

interface QuickPlatformOption {
  id: SocialPlatformId;
  label: string;
  placeholder: string;
}

const PLATFORM_OPTIONS: QuickPlatformOption[] = [
  {
    id: 'direct-media',
    label: 'Direct Video URL',
    placeholder: 'https://example.com/clips/sample.mp4 or .webm',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    placeholder: 'https://www.youtube.com/watch?v=... or https://youtu.be/...',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    placeholder: 'https://www.instagram.com/reel/...',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    placeholder: 'https://www.facebook.com/watch/?v=...',
  },
  {
    id: 'x',
    label: 'X (Twitter)',
    placeholder: 'https://x.com/username/status/...',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    placeholder: 'https://www.tiktok.com/@creator/video/...',
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    placeholder: 'https://www.pinterest.com/pin/...',
  },
  {
    id: 'reddit',
    label: 'Reddit',
    placeholder: 'https://www.reddit.com/r/.../comments/...',
  },
];

const LOCAL_VIDEO_TOOLS = [
  { label: 'Video Compressor', to: '/tools/video-compressor' },
  { label: 'Video Format Converter', to: '/tools/video-format-converter' },
  { label: 'Video to Audio Converter', to: '/tools/video-to-audio-converter' },
  { label: 'Video Frame Extractor', to: '/tools/video-frame-extractor' },
  { label: 'Video Thumbnail Extractor', to: '/tools/video-thumbnail-extractor' },
  { label: 'Video Metadata Inspector', to: '/tools/video-metadata-inspector' },
];

function formatDurationSeconds(seconds?: number): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return 'Unknown';
  }
  const rounded = Math.round(seconds);
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function VideoLinkDownloaderTool({ tool }: ToolWorkspaceProps) {
  const [searchParams] = useSearchParams();
  const initialParam = searchParams.get('url') ?? '';

  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatformId | null>(null);
  const [urlValue, setUrlValue] = useState(initialParam);
  const [analysis, setAnalysis] = useState<MediaLinkAnalysis | null>(() =>
    initialParam.trim() ? analyzeMediaUrl(initialParam) : null,
  );

  // Remote direct-video fetch & verification state
  const [fetchBusy, setFetchBusy] = useState(false);
  const [progress, setProgress] = useState<RemoteMediaProgress | null>(null);
  const [verifiedVideo, setVerifiedVideo] = useState<VerifiedRemoteMedia | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoMeta, setVideoMeta] = useState<ProbedVideoMetadata>({});
  const [fetchError, setFetchError] = useState<{
    code: RemoteMediaErrorCode;
    message: string;
    corsLikely?: boolean;
  } | null>(null);

  // Opt-in YouTube embed state (zero auto-load)
  const [showYoutubeEmbed, setShowYoutubeEmbed] = useState(false);
  const [copiedCleanUrl, setCopiedCleanUrl] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const [urlManager] = useState(() => new ObjectUrlManager());

  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const clearFetchedMedia = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    urlManager.revokeAll();
    setFetchBusy(false);
    setProgress(null);
    setVerifiedVideo(null);
    setVideoPreviewUrl(null);
    setVideoMeta({});
    setFetchError(null);
    setShowYoutubeEmbed(false);
    setCopiedCleanUrl(false);
  };

  const handleAnalyze = (next: MediaLinkAnalysis) => {
    clearFetchedMedia();
    setAnalysis(next);
    if (next.valid && next.platformId !== 'unknown') {
      setSelectedPlatform(next.platformId);
    }
  };

  const handleReset = () => {
    clearFetchedMedia();
    setUrlValue('');
    setAnalysis(null);
    setSelectedPlatform(null);
  };

  const handleCancelFetch = () => {
    abortRef.current?.abort();
  };

  const handleCopyCleanUrl = async () => {
    if (!analysis?.cleanUrl) return;
    try {
      await navigator.clipboard.writeText(analysis.cleanUrl);
      setCopiedCleanUrl(true);
      showToast({
        title: 'Clean URL copied',
        description: 'Tracking-free URL copied to your clipboard.',
        variant: 'success',
      });
      window.setTimeout(() => setCopiedCleanUrl(false), 2000);
    } catch {
      showToast({
        title: 'Copy unavailable',
        description: 'Copy the cleaned URL manually from the box below.',
        variant: 'error',
      });
    }
  };

  const handleFetchDirectVideo = async (autoDownloadAfterVerify: boolean) => {
    const targetUrl = analysis?.cleanUrl ?? analysis?.normalizedUrl;
    if (!targetUrl) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    urlManager.revokeAll();
    setVideoPreviewUrl(null);
    setVerifiedVideo(null);
    setVideoMeta({});
    setFetchError(null);
    setFetchBusy(true);
    setProgress({ loadedBytes: 0, totalBytes: null, percent: null });

    const result = await fetchVerifiedRemoteMedia(targetUrl, {
      expectedKind: 'video',
      maxBytes: MAX_REMOTE_VIDEO_BYTES,
      signal: controller.signal,
      fallbackStem: 'tuttotools-video',
      onProgress: (nextProgress) => {
        setProgress(nextProgress);
      },
    });

    if (controller.signal.aborted && (!result.ok && result.errorCode === 'CANCELLED')) {
      setFetchBusy(false);
      setProgress(null);
      setFetchError({ code: 'CANCELLED', message: 'Download cancelled.' });
      return;
    }

    setFetchBusy(false);

    if (!result.ok) {
      setFetchError({
        code: result.errorCode,
        message: result.errorMessage,
        corsLikely: result.corsLikely,
      });
      return;
    }

    const previewObjectUrl = urlManager.create(result.media.blob);
    setVerifiedVideo(result.media);
    setVideoPreviewUrl(previewObjectUrl);
    setProgress({
      loadedBytes: result.media.sizeBytes,
      totalBytes: result.media.sizeBytes,
      percent: 100,
    });

    const probed = await probeVideoBlobMetadata(result.media.blob);
    if (!controller.signal.aborted) {
      setVideoMeta(probed);
    }

    if (autoDownloadAfterVerify) {
      const savedName = downloadBlob(result.media.blob, result.media.fileName);
      showToast({
        title: 'Video downloaded',
        description: `Saved verified ${result.media.format} file as ${savedName}.`,
        variant: 'success',
      });
    } else {
      showToast({
        title: 'Video verified & ready',
        description: `Verified ${result.media.format} (${formatFileSize(result.media.sizeBytes)}) in your browser.`,
        variant: 'success',
      });
    }
  };

  const handleSaveVerifiedVideo = () => {
    if (!verifiedVideo) return;
    const savedName = downloadBlob(verifiedVideo.blob, verifiedVideo.fileName);
    showToast({
      title: 'Video downloaded',
      description: `Saved ${savedName} (${formatFileSize(verifiedVideo.sizeBytes)}).`,
      variant: 'success',
    });
  };

  const activeAdapter = useMemo(
    () => (analysis ? getPlatformAdapterById(analysis.platformId) : undefined),
    [analysis],
  );

  const youtubePreview = useMemo(
    () => (analysis ? buildYouTubeOfficialPreview(analysis) : null),
    [analysis],
  );

  const isDirectVideoUrl =
    Boolean(analysis?.valid) &&
    analysis?.capability === 'direct-media-url' &&
    analysis.directMediaKind === 'video';

  const isDirectImageUrl =
    Boolean(analysis?.valid) &&
    analysis?.capability === 'direct-media-url' &&
    analysis.directMediaKind === 'image';

  const activePlaceholder =
    PLATFORM_OPTIONS.find((item) => item.id === selectedPlatform)?.placeholder ??
    'Paste a direct public video URL (.mp4, .webm, .mov, .ogv) or social media link...';

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-6">
          {/* Stage 1: Source Selector + URL Input */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-6 dark:border-slate-800 dark:bg-[#070E1D]/70">
            <div className="mb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
                  Source Detection &amp; Platform Capabilities
                </span>
                {(urlValue || analysis) && (
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Reset
                  </button>
                )}
              </div>

              <div
                role="group"
                aria-label="Video source capability selector"
                className="mt-2.5 flex flex-wrap gap-2"
              >
                {PLATFORM_OPTIONS.map((option) => {
                  const adapter = getPlatformAdapterById(option.id);
                  const status = adapter?.supportStatus ?? 'supported';
                  const isSelected = selectedPlatform === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setSelectedPlatform(option.id)}
                      aria-pressed={isSelected}
                      className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-xs dark:border-blue-500 dark:bg-blue-950/60 dark:text-sky-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:border-blue-500/60'
                      }`}
                    >
                      <PlatformLogo platformId={option.id} className="h-3.5 w-3.5 shrink-0" />
                      <span>{option.label}</span>
                      <PlatformSupportBadge status={status} />
                    </button>
                  );
                })}
              </div>
            </div>

            <SocialMediaUrlInput
              value={urlValue}
              onChange={setUrlValue}
              onAnalyze={handleAnalyze}
              submitLabel="Inspect Video Link"
              placeholder={activePlaceholder}
              label="Paste a public direct video URL or social link"
              helperText="Direct public MP4, WebM, MOV, and OGV files download straight in your browser with magic-byte verification (up to 100 MB). Zero API keys, zero proxy servers, and zero unauthorized platform scraping."
              isProcessing={fetchBusy}
              idPrefix="video-link-downloader"
            />
          </div>

          {/* Stage 2: Validated Link Analysis & Action Panel */}
          {analysis && analysis.valid && (
            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#0D172E]/85">
              {/* Detected Source Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                      <PlatformLogo platformId={analysis.platformId} className="h-3.5 w-3.5" />
                      {analysis.platformName}
                    </span>
                    <PlatformSupportBadge status={analysis.supportStatus} />
                    <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      {analysis.contentType}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {isDirectVideoUrl
                      ? 'Direct public video URL detected. Click Load & Verify Video to inspect real video metadata and preview locally, or Download Video directly with binary signature verification.'
                      : analysis.guidance}
                  </p>
                </div>
              </div>

              {/* Clean URL Bar */}
              {analysis.cleanUrl && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#070E1D]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Link2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      Cleaned Canonical URL
                      {analysis.removedTrackingParams.length > 0 && (
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          (removed: {analysis.removedTrackingParams.join(', ')})
                        </span>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyCleanUrl()}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                    >
                      {copiedCleanUrl ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Copy Clean URL
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-2 break-all font-mono text-xs text-slate-800 dark:text-slate-200">
                    {analysis.cleanUrl}
                  </p>
                </div>
              )}

              {/* CASE A: Direct Public Video URL — Genuine Browser Fetch, Preview & Verified Download */}
              {isDirectVideoUrl && analysis.cleanUrl && (
                <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                        Direct Public Video Retrieval &amp; Verification
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        Downloads directly from the public host into browser memory, verifies binary video
                        magic bytes (MP4, WebM, MOV, or OGV), and saves with a sanitized filename.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!verifiedVideo ? (
                        <>
                          <button
                            type="button"
                            disabled={fetchBusy}
                            onClick={() => void handleFetchDirectVideo(false)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-4 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-700 dark:bg-[#0D172E] dark:text-emerald-300 dark:hover:bg-emerald-950/50"
                          >
                            {fetchBusy ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                <span>Fetching...</span>
                              </>
                            ) : (
                              <>
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Load &amp; Verify Preview</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={fetchBusy}
                            onClick={() => void handleFetchDirectVideo(true)}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Download Video</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={handleSaveVerifiedVideo}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Download Verified {verifiedVideo.format}</span>
                        </button>
                      )}

                      {fetchBusy && (
                        <button
                          type="button"
                          onClick={handleCancelFetch}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-[#0D172E] dark:text-rose-300"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Live Streaming Progress Bar */}
                  {fetchBusy && progress && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#0D172E]">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span>Streaming directly in browser...</span>
                        <span className="font-mono">
                          {formatFileSize(progress.loadedBytes)}
                          {progress.totalBytes ? ` / ${formatFileSize(progress.totalBytes)}` : ''}
                          {progress.percent !== null ? ` (${progress.percent}%)` : ''}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Video download progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress.percent ?? undefined}
                        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                      >
                        <div
                          className="h-full rounded-full bg-emerald-600 transition-all duration-150"
                          style={{ width: `${progress.percent ?? 35}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Error / CORS / Disguised File State with Retry */}
                  {fetchError && !fetchBusy && (
                    <div
                      role="alert"
                      className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <div className="space-y-1">
                          <p className="font-semibold">
                            {fetchError.code === 'DISGUISED_HTML'
                              ? 'HTML Webpage Rejected (Not a Video File)'
                              : fetchError.code === 'CORS_OR_NETWORK_BLOCKED'
                                ? 'Blocked by Remote Host CORS Policy or Network Error'
                                : fetchError.code === 'UNSAFE_REDIRECT'
                                  ? 'Unsafe Redirect Blocked'
                                  : fetchError.code === 'TOO_LARGE'
                                    ? 'File Exceeds Browser Safety Cap'
                                    : fetchError.code === 'CANCELLED'
                                      ? 'Download Cancelled'
                                      : 'Unable to Verify Remote Video'}
                          </p>
                          <p className="leading-relaxed">{fetchError.message}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void handleFetchDirectVideo(false)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-[#0D172E] dark:text-amber-200"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          Retry
                        </button>
                        {fetchError.corsLikely && (
                          <a
                            href={analysis.cleanUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            Open Direct File in New Tab
                          </a>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Verified Video Preview & Downloadable Format Table */}
                  {verifiedVideo && videoPreviewUrl && (
                    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          Verified {verifiedVideo.format} Video Ready to Save
                        </span>
                        <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                          {verifiedVideo.fileName}
                        </span>
                      </div>

                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
                        <video
                          src={videoPreviewUrl}
                          controls
                          playsInline
                          className="mx-auto max-h-80 w-full"
                        />
                      </div>

                      {/* Real Detected Media Metadata */}
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#070E1D]">
                          <p className="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                            Format
                          </p>
                          <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                            {verifiedVideo.format} ({verifiedVideo.mimeType})
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#070E1D]">
                          <p className="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                            File Size
                          </p>
                          <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                            {formatFileSize(verifiedVideo.sizeBytes)}
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#070E1D]">
                          <p className="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                            Resolution
                          </p>
                          <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                            {videoMeta.width && videoMeta.height
                              ? `${videoMeta.width} × ${videoMeta.height}`
                              : 'Direct Stream'}
                          </p>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-[#070E1D]">
                          <p className="text-[11px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                            Duration
                          </p>
                          <p className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                            {formatDurationSeconds(videoMeta.durationSeconds)}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CASE B: Direct Image URL pasted into Video Link Downloader */}
              {isDirectImageUrl && analysis.cleanUrl && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 dark:border-blue-900/60 dark:bg-blue-950/25">
                  <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                    <p className="font-bold text-slate-950 dark:text-white">
                      Direct Image File Detected
                    </p>
                    <p>
                      This URL points to a public image file rather than a video. Open it in Social Media
                      Image Saver to preview dimensions, convert to PNG/JPEG/WebP, and download safely.
                    </p>
                  </div>
                  <Link
                    to={`/tools/social-media-image-saver?url=${encodeURIComponent(analysis.cleanUrl)}`}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    Open in Image Saver
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              )}

              {/* CASE C: YouTube Link — Honest No-Video-Download Policy + Permitted Embed & Thumbnail Handoff */}
              {youtubePreview && (
                <div className="space-y-4 rounded-xl border border-rose-200 bg-rose-50/40 p-4 sm:p-5 dark:border-rose-900/60 dark:bg-rose-950/20">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                      <p className="font-bold text-slate-950 dark:text-white">
                        YouTube Direct Video Downloading Is Not Supported
                      </p>
                      <p className="leading-relaxed">
                        In compliance with YouTube Terms of Service and DRM protections, TuttoTools does
                        not extract or download YouTube video streams. You can preview the video via
                        YouTube&apos;s official privacy-enhanced embed player below or download its public
                        thumbnails in Social Media Image Saver.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setShowYoutubeEmbed((prev) => !prev)}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      {showYoutubeEmbed ? 'Hide Official Embed Player' : 'Load Official Embed Player'}
                    </button>
                    <Link
                      to={`/tools/social-media-image-saver?url=${encodeURIComponent(analysis.cleanUrl ?? youtubePreview.watchUrl)}`}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                      Save Public YouTube Thumbnails
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  {showYoutubeEmbed && (
                    <div className="overflow-hidden rounded-xl border border-slate-200 bg-black dark:border-slate-800">
                      <div className="aspect-video w-full">
                        <iframe
                          title={`YouTube embedded video player (${youtubePreview.videoId})`}
                          src={youtubePreview.embedUrl}
                          className="h-full w-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          allowFullScreen
                          referrerPolicy="strict-origin-when-cross-origin"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* CASE D: Social Platform Requiring Authorization or Unsupported */}
              {!isDirectVideoUrl && !isDirectImageUrl && !youtubePreview && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      {analysis.capability === 'restricted-or-private'
                        ? 'Private or Login-Gated Content Is Blocked'
                        : activeAdapter?.supportStatus === 'requires-authorization'
                          ? `${activeAdapter.name} Direct Video Downloading Requires Official Authorization`
                          : 'Direct Video Downloading Is Unsupported for This URL'}
                    </p>
                    <p className="leading-relaxed">
                      {activeAdapter
                        ? activeAdapter.errorGuidance.unsupportedDownload
                        : 'Only direct public video file URLs (.mp4, .webm, .mov, .ogv) that permit browser CORS access can be downloaded here.'}
                    </p>
                  </div>
                </div>
              )}

              {/* Local Creator Utilities Handoff */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#070E1D]/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <Film className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    Working with your own video file? Edit 100% locally in your browser:
                  </span>
                  <Link
                    to="/tools/social"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                  >
                    All Social Media Tools
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {LOCAL_VIDEO_TOOLS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:text-blue-400"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Stage 3: Transparent Platform Capability Matrix */}
          <section
            aria-labelledby="video-downloader-capability-matrix"
            className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#0D172E]/80"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2
                  id="video-downloader-capability-matrix"
                  className="font-display text-base font-bold text-slate-950 dark:text-white"
                >
                  Supported Sources &amp; Honest Platform Capability Matrix
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  URL detection is never presented as download support. TuttoTools downloads only genuine,
                  permitted direct public media files verified by binary magic bytes.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Zero API Keys · Zero Scraping
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {PLATFORM_CAPABILITY_MATRIX.filter((row) => row.id !== 'direct-image').map((row) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-[#070E1D]/70"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-950 dark:text-white">{row.name}</span>
                    <PlatformSupportBadge status={row.supportStatus} />
                  </div>
                  <dl className="mt-2.5 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    <div>
                      <dt className="inline font-semibold text-slate-800 dark:text-slate-200">
                        Download:{' '}
                      </dt>
                      <dd className="inline">{row.downloadCapability}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-slate-800 dark:text-slate-200">
                        Preview:{' '}
                      </dt>
                      <dd className="inline">{row.previewCapability}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-slate-800 dark:text-slate-200">
                        Limitations:{' '}
                      </dt>
                      <dd className="inline">{row.explanation}</dd>
                    </div>
                  </dl>
                </div>
              ))}
            </div>
          </section>
        </div>
      }
    />
  );
}
