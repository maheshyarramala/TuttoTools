import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  Film,
  Image as ImageIcon,
  KeyRound,
  Link2,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Slash,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../hooks/useToast';
import {
  analyzeMediaUrl,
  getPlatformAdapterById,
  type CapabilityAvailability,
  type MediaLinkAnalysis,
  type SocialPlatformId,
} from '../../services/social/platformAdapters';
import {
  buildYouTubeOfficialPreview,
  requestConfiguredSocialMetadata,
  type ResolvedSocialMetadata,
  type YouTubeThumbnailOption,
} from '../../services/social/socialResolverService';
import type { SocialApiErrorCode } from '../../services/social/urlSecurityService';
import { PlatformLogo, PlatformSupportBadge } from './PlatformBadge';
import { SocialMediaUrlInput } from './SocialMediaUrlInput';

interface PlatformPresetOption {
  id: SocialPlatformId;
  label: string;
  sampleUrl: string;
  placeholder: string;
}

const PLATFORM_SELECTOR_PRESETS: PlatformPresetOption[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    sampleUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=tracking123',
    placeholder: 'https://www.youtube.com/watch?v=... or https://youtu.be/...',
  },
  {
    id: 'instagram',
    label: 'Instagram',
    sampleUrl: 'https://www.instagram.com/reel/C8example123/?igsh=sampletrack',
    placeholder: 'https://www.instagram.com/reel/... or /p/...',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    sampleUrl: 'https://www.facebook.com/watch/?v=1234567890&fbclid=sample',
    placeholder: 'https://www.facebook.com/watch/?v=... or https://fb.watch/...',
  },
  {
    id: 'x',
    label: 'X (Twitter)',
    sampleUrl: 'https://x.com/tuttotools/status/1800000000000000000?s=20&utm_source=share',
    placeholder: 'https://x.com/username/status/...',
  },
  {
    id: 'direct-media',
    label: 'Direct Media URL',
    sampleUrl: 'https://example.com/media/sample-clip.mp4?utm_medium=social',
    placeholder: 'https://example.com/path/video.mp4 or image.jpg',
  },
];

const LOCAL_CREATOR_ALTERNATIVES = [
  { label: 'Video Compressor', to: '/tools/video-compressor' },
  { label: 'Video to Audio', to: '/tools/video-to-audio-converter' },
  { label: 'Video Thumbnail Extractor', to: '/tools/video-thumbnail-extractor' },
  { label: 'Video Frame Extractor', to: '/tools/video-frame-extractor' },
  { label: '9:16 Aspect Ratio Converter', to: '/tools/video-aspect-ratio-converter' },
  { label: 'Video Metadata Inspector', to: '/tools/video-metadata-inspector' },
];

const CAPABILITY_BADGE: Record<
  CapabilityAvailability,
  { label: string; className: string; icon: 'check' | 'key' | 'server' | 'slash' }
> = {
  available: {
    label: 'Available',
    className:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/70',
    icon: 'check',
  },
  'requires-authorization': {
    label: 'Requires Auth',
    className:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/70',
    icon: 'key',
  },
  'requires-backend': {
    label: 'Optional · Disabled',
    className:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    icon: 'server',
  },
  unsupported: {
    label: 'Unsupported',
    className:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/80 dark:text-slate-300 dark:border-slate-700',
    icon: 'slash',
  },
};

interface SocialLinkProcessorProps {
  initialUrl?: string;
  idPrefix?: string;
  endpoint?: string;
  /** Optional external platform API lookups are disabled by default so zero API keys are required. */
  optionalApiEnabled?: boolean;
}

export function SocialLinkProcessor({
  initialUrl = '',
  idPrefix = 'social-link-processor',
  endpoint = '/api/social/resolve',
  optionalApiEnabled = false,
}: SocialLinkProcessorProps) {
  const [selectedPresetId, setSelectedPresetId] = useState<SocialPlatformId | null>(null);
  const [urlValue, setUrlValue] = useState(initialUrl);
  const [analysis, setAnalysis] = useState<MediaLinkAnalysis | null>(() =>
    initialUrl.trim() ? analyzeMediaUrl(initialUrl) : null,
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Explicit opt-in preview states (NEVER auto-loaded on paste/typing)
  const [showDirectPreview, setShowDirectPreview] = useState(false);
  const [directPreviewFailed, setDirectPreviewFailed] = useState(false);
  const [showYoutubeEmbed, setShowYoutubeEmbed] = useState(false);
  const [selectedThumbId, setSelectedThumbId] = useState<YouTubeThumbnailOption['id']>('hqdefault');
  const [showYoutubeThumb, setShowYoutubeThumb] = useState(false);
  const [youtubeThumbFailed, setYoutubeThumbFailed] = useState(false);

  // Optional configured server API metadata lookup state
  const [apiBusy, setApiBusy] = useState(false);
  const [apiMetadata, setApiMetadata] = useState<ResolvedSocialMetadata | null>(null);
  const [apiError, setApiError] = useState<{
    code?: SocialApiErrorCode;
    message: string;
    retryAfterSeconds?: number;
  } | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const resetPreviewAndApiState = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setCopiedKey(null);
    setShowDirectPreview(false);
    setDirectPreviewFailed(false);
    setShowYoutubeEmbed(false);
    setShowYoutubeThumb(false);
    setYoutubeThumbFailed(false);
    setSelectedThumbId('hqdefault');
    setApiBusy(false);
    setApiMetadata(null);
    setApiError(null);
  };

  const handleAnalyze = (next: MediaLinkAnalysis) => {
    resetPreviewAndApiState();
    setAnalysis(next);
    if (next.valid && next.platformId !== 'unknown') {
      setSelectedPresetId(next.platformId);
    }
  };

  const handleResetAll = () => {
    resetPreviewAndApiState();
    setUrlValue('');
    setAnalysis(null);
    setSelectedPresetId(null);
  };

  const handleSelectPlatformPreset = (preset: PlatformPresetOption) => {
    setSelectedPresetId(preset.id);
  };

  const handleLoadSample = (sampleUrl: string, platformId: SocialPlatformId) => {
    setSelectedPresetId(platformId);
    setUrlValue(sampleUrl);
    handleAnalyze(analyzeMediaUrl(sampleUrl));
  };

  const handleCopyText = async (text: string, key: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      showToast({
        title: `${label} copied`,
        description: 'Copied cleanly to your clipboard.',
        variant: 'success',
      });
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    } catch {
      showToast({
        title: 'Copy unavailable',
        description: 'Select and copy the URL manually.',
        variant: 'error',
      });
    }
  };

  const handleFetchApiMetadata = async () => {
    if (!optionalApiEnabled || !analysis?.cleanUrl) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setApiBusy(true);
    setApiError(null);
    setApiMetadata(null);

    const outcome = await requestConfiguredSocialMetadata(analysis.cleanUrl, {
      endpoint,
      apiEnabled: optionalApiEnabled,
      signal: controller.signal,
    });

    if (controller.signal.aborted) {
      setApiBusy(false);
      return;
    }

    setApiBusy(false);
    if (outcome.ok && outcome.metadata) {
      setApiMetadata(outcome.metadata);
    } else {
      setApiError({
        code: outcome.errorCode,
        message: outcome.errorMessage ?? 'Could not retrieve official API metadata.',
        retryAfterSeconds: outcome.retryAfterSeconds,
      });
    }
  };

  const activeAdapter = useMemo(
    () => (analysis ? getPlatformAdapterById(analysis.platformId) : undefined),
    [analysis],
  );

  const youtubePreview = useMemo(
    () => (analysis ? buildYouTubeOfficialPreview(analysis) : null),
    [analysis],
  );

  const selectedYoutubeThumb = useMemo(() => {
    if (!youtubePreview) return null;
    return (
      youtubePreview.thumbnails.find((item) => item.id === selectedThumbId) ??
      youtubePreview.thumbnails[0]
    );
  }, [youtubePreview, selectedThumbId]);

  const activePlaceholder =
    PLATFORM_SELECTOR_PRESETS.find((p) => p.id === selectedPresetId)?.placeholder ??
    'Paste a public YouTube, Instagram, Facebook, X, or direct media URL...';

  return (
    <div className="space-y-6">
      {/* Stage 1: Platform Selection & Paste-Link Input */}
      <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-6 dark:border-slate-800 dark:bg-[#070E1D]/70">
        <div className="mb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
              Select Platform Context or Paste Any Public Link
            </span>
            {(urlValue || analysis) && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Platform selection"
            className="mt-2.5 flex flex-wrap gap-2"
          >
            {PLATFORM_SELECTOR_PRESETS.map((preset) => {
              const adapter = getPlatformAdapterById(preset.id);
              const status = adapter?.supportStatus ?? 'supported';
              const isSelected = selectedPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectPlatformPreset(preset)}
                  aria-pressed={isSelected}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-xs dark:border-blue-500 dark:bg-blue-950/60 dark:text-sky-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:border-blue-500/60'
                  }`}
                >
                  <PlatformLogo platformId={preset.id} className="h-3.5 w-3.5 shrink-0" />
                  <span>{preset.label}</span>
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
          submitLabel="Inspect Link"
          placeholder={activePlaceholder}
          label="Paste a public social media or direct media link"
          helperText="Works completely free with zero API keys or logins. URL validation, platform detection, and tracking cleanup run 100% locally in your browser."
          isProcessing={apiBusy}
          idPrefix={idPrefix}
        />

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Try sample links:
          </span>
          {PLATFORM_SELECTOR_PRESETS.map((preset) => (
            <button
              key={`sample-${preset.id}`}
              type="button"
              onClick={() => handleLoadSample(preset.sampleUrl, preset.id)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-300 dark:hover:border-blue-500/60"
            >
              <PlatformLogo platformId={preset.id} className="h-3 w-3 shrink-0" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Stage 2: Validated Link Analysis & Platform Capabilities */}
      {analysis && analysis.valid && (
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#0D172E]/85">
          {/* Header Row */}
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
                {analysis.guidance}
              </p>
            </div>
          </div>

          {/* Parsed Metadata Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#070E1D]/70">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                Host
              </p>
              <p className="mt-1 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {analysis.hostname}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#070E1D]/70">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                Content Type
              </p>
              <p className="mt-1 truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {analysis.contentType}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#070E1D]/70">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                Parsed ID
              </p>
              <p className="mt-1 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {analysis.contentId ?? '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#070E1D]/70">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                Tracking Params Stripped
              </p>
              <p className="mt-1 font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                {analysis.removedTrackingParams.length > 0
                  ? analysis.removedTrackingParams.join(', ')
                  : 'None detected'}
              </p>
            </div>
          </div>

          {/* Clean Canonical URL Box */}
          {analysis.cleanUrl && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-[#070E1D]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <Link2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  Cleaned Canonical URL
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyText(analysis.cleanUrl!, 'clean-url', 'Clean URL')}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100 dark:hover:border-blue-500/60"
                >
                  {copiedKey === 'clean-url' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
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

          {/* YouTube Official Opt-In Preview & Thumbnail Quality Selector */}
          {youtubePreview && (
            <div className="space-y-4 rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 sm:p-5 dark:border-rose-900/60 dark:bg-rose-950/20">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                    <PlatformLogo platformId="youtube" className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                    Free YouTube Thumbnail Extractor &amp; Official Embed
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    No API key needed. Nothing loads automatically — clicking below connects your browser
                    directly to YouTube&apos;s public thumbnail CDN (<code className="font-mono">i.ytimg.com</code>)
                    or privacy-enhanced embed player (<code className="font-mono">youtube-nocookie.com</code>).
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setYoutubeThumbFailed(false);
                      setShowYoutubeThumb((prev) => !prev);
                    }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 transition-colors hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                    {showYoutubeThumb ? 'Hide Thumbnails' : 'Preview Official Thumbnails'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowYoutubeEmbed((prev) => !prev)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500"
                  >
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    {showYoutubeEmbed ? 'Hide Embedded Player' : 'Load Official Embed Player'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyText(youtubePreview.embedHtmlSnippet, 'yt-embed', 'Embed HTML')
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:border-blue-300 hover:bg-blue-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                  >
                    {copiedKey === 'yt-embed' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                        Copied Embed HTML
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Copy Embed HTML
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Opt-in Thumbnail Quality Selector */}
              {showYoutubeThumb && selectedYoutubeThumb && (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D172E]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Available Official Thumbnail Sizes
                    </span>
                    <div role="group" aria-label="YouTube thumbnail size options" className="flex flex-wrap gap-1.5">
                      {youtubePreview.thumbnails.map((thumb) => (
                        <button
                          key={thumb.id}
                          type="button"
                          onClick={() => {
                            setYoutubeThumbFailed(false);
                            setSelectedThumbId(thumb.id);
                          }}
                          aria-pressed={selectedThumbId === thumb.id}
                          className={`min-h-8 rounded-lg border px-2.5 text-xs font-semibold transition-colors ${
                            selectedThumbId === thumb.id
                              ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-sky-200'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                          }`}
                        >
                          {thumb.resolution}
                        </button>
                      ))}
                    </div>
                  </div>

                  {youtubeThumbFailed ? (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        This video may not provide the {selectedYoutubeThumb.resolution} thumbnail variant
                        (or may be private/unavailable). Try selecting 480 × 360 (High Quality).
                      </span>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-950 dark:border-slate-800">
                      <img
                        src={selectedYoutubeThumb.url}
                        alt={`YouTube thumbnail preview (${selectedYoutubeThumb.resolution})`}
                        referrerPolicy="no-referrer"
                        onError={() => setYoutubeThumbFailed(true)}
                        className="mx-auto max-h-72 w-full object-contain"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      {selectedYoutubeThumb.label} · {selectedYoutubeThumb.resolution}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(selectedYoutubeThumb.url, 'yt-thumb', 'Thumbnail URL')
                        }
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {copiedKey === 'yt-thumb' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            Copied URL
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copy Thumbnail URL
                          </>
                        )}
                      </button>
                      <a
                        href={selectedYoutubeThumb.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Open Official Thumbnail
                      </a>
                    </div>
                  </div>
                </div>
              )}

              {/* Opt-in Official Privacy-Enhanced Embed Player */}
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

              <div className="flex items-start gap-2 rounded-lg border border-rose-200/80 bg-white/80 p-3 text-xs text-slate-700 dark:border-rose-900/50 dark:bg-[#0D172E]/80 dark:text-slate-300">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                <span>
                  Direct YouTube video downloading is not provided in compliance with YouTube Terms of
                  Service and DRM protections. To compress, reframe, trim, or extract audio from your own
                  videos, upload your local file to TuttoTools&apos;s browser-local tools below.
                </span>
              </div>
            </div>
          )}

          {/* Direct Public Media URL Opt-In Preview */}
          {analysis.capability === 'direct-media-url' && analysis.cleanUrl && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                    Optional Direct Media Preview
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-800/85 dark:text-emerald-300/85">
                    TuttoTools never auto-fetches external links. Click below if you want your browser
                    to load this direct {analysis.directMediaKind} URL directly from its host.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDirectPreviewFailed(false);
                    setShowDirectPreview((prev) => !prev);
                  }}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  {showDirectPreview ? 'Hide Preview' : 'Preview Direct Media'}
                </button>
              </div>

              {showDirectPreview && (
                <div className="mt-4">
                  {directPreviewFailed ? (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Your browser could not load a direct preview from this remote host (it may block
                        hotlinking, require authorization, or be unreachable).
                      </span>
                    </div>
                  ) : analysis.directMediaKind === 'image' ? (
                    <img
                      src={analysis.cleanUrl}
                      alt="Direct media preview"
                      referrerPolicy="no-referrer"
                      onError={() => setDirectPreviewFailed(true)}
                      className="mx-auto max-h-80 rounded-lg border border-slate-200 object-contain dark:border-slate-800"
                    />
                  ) : analysis.directMediaKind === 'audio' ? (
                    <audio
                      src={analysis.cleanUrl}
                      controls
                      onError={() => setDirectPreviewFailed(true)}
                      className="w-full"
                    />
                  ) : (
                    <video
                      src={analysis.cleanUrl}
                      controls
                      playsInline
                      onError={() => setDirectPreviewFailed(true)}
                      className="mx-auto max-h-80 w-full rounded-lg bg-black"
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* Platform Capabilities & Transparent Support Scope */}
          {activeAdapter && analysis.capability !== 'restricted-or-private' && (
            <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 dark:border-slate-800 dark:bg-[#070E1D]/60">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                    {activeAdapter.name} Supported Features &amp; Platform Limits
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {activeAdapter.authorization.mechanism}
                  </p>
                </div>

                {optionalApiEnabled && activeAdapter.enabled && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={apiBusy}
                      onClick={() => void handleFetchApiMetadata()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-blue-800 dark:bg-[#0D172E] dark:text-sky-300 dark:hover:bg-blue-950/40"
                    >
                      {apiBusy ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          <span>Querying API...</span>
                        </>
                      ) : (
                        <>
                          <Server className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Fetch Official API Metadata</span>
                        </>
                      )}
                    </button>
                    {apiError && !apiBusy && (
                      <button
                        type="button"
                        onClick={() => void handleFetchApiMetadata()}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Retry
                      </button>
                    )}
                  </div>
                )}
              </div>

              {optionalApiEnabled && activeAdapter.enabled && (
                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Remote disclosure: clicking <strong>Fetch Official API Metadata</strong> sends this cleaned
                  public URL to TuttoTools&apos;s optional server endpoint (<code className="font-mono">/api/social/resolve</code>).
                  No API keys exist in browser code and TuttoTools never asks for your password.
                </p>
              )}

              {/* API Metadata Result */}
              {apiMetadata && (
                <div
                  role="region"
                  aria-label="Official platform API metadata"
                  className="rounded-xl border border-emerald-200 bg-white p-4 dark:border-emerald-900/60 dark:bg-[#0D172E]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Official API Metadata Retrieved ({apiMetadata.provider})
                    </span>
                    {apiMetadata.mediaKind && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {apiMetadata.mediaKind}
                      </span>
                    )}
                  </div>
                  <dl className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    {apiMetadata.title && (
                      <div className="sm:col-span-2">
                        <dt className="font-semibold text-slate-500 dark:text-slate-400">Title / Text</dt>
                        <dd className="mt-0.5 text-slate-900 dark:text-slate-100">{apiMetadata.title}</dd>
                      </div>
                    )}
                    {apiMetadata.authorName && (
                      <div>
                        <dt className="font-semibold text-slate-500 dark:text-slate-400">Author / Channel</dt>
                        <dd className="mt-0.5 text-slate-900 dark:text-slate-100">
                          {apiMetadata.authorName} {apiMetadata.authorHandle ? `(${apiMetadata.authorHandle})` : ''}
                        </dd>
                      </div>
                    )}
                    {apiMetadata.durationIso && (
                      <div>
                        <dt className="font-semibold text-slate-500 dark:text-slate-400">Duration (ISO 8601)</dt>
                        <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100">{apiMetadata.durationIso}</dd>
                      </div>
                    )}
                  </dl>
                  <p className="mt-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {apiMetadata.disclaimer}
                  </p>
                </div>
              )}

              {/* API Error / Auth-Required / Unconfigured State */}
              {apiError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-semibold">
                      {apiError.code === 'AUTH_REQUIRED'
                        ? 'Official Platform Authorization Required'
                        : apiError.code === 'BACKEND_NOT_CONFIGURED'
                          ? 'Server-Side API Endpoint Not Configured'
                          : apiError.code === 'RATE_LIMITED'
                            ? `Rate Limited${apiError.retryAfterSeconds ? ` (Retry in ${apiError.retryAfterSeconds}s)` : ''}`
                            : apiError.code === 'TIMEOUT'
                              ? 'Request Timed Out'
                              : 'API Metadata Unavailable'}
                    </p>
                    <p className="leading-relaxed">{apiError.message}</p>
                  </div>
                </div>
              )}

              {/* Capability Matrix Rows */}
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {activeAdapter.capabilities.map((cap) => {
                  const badge = CAPABILITY_BADGE[cap.availability];
                  const Icon =
                    badge.icon === 'check'
                      ? CheckCircle2
                      : badge.icon === 'key'
                        ? KeyRound
                        : badge.icon === 'server'
                          ? Server
                          : Slash;
                  return (
                    <div
                      key={cap.key}
                      className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-[#0D172E]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {cap.label}
                        </span>
                        <span
                          className={`inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          <Icon className="h-2.5 w-2.5" aria-hidden="true" />
                          {badge.label}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                        {cap.note}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Official Documentation & Server Cost Notes */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {activeAdapter.authorization.costNote}
                </span>
                <div className="flex flex-wrap gap-3">
                  {activeAdapter.documentationLinks.map((doc) => (
                    <a
                      key={doc.url}
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-blue-400"
                    >
                      {doc.label}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Legitimate Local Alternatives for User-Owned Files */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-[#070E1D]/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <Film className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                Have your own video or image file? Process it 100% locally:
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
              {LOCAL_CREATOR_ALTERNATIVES.map((alt) => (
                <Link
                  key={alt.to}
                  to={alt.to}
                  className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:text-blue-700 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200 dark:hover:border-blue-500/60 dark:hover:text-blue-400"
                >
                  {alt.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Privacy Guarantee Footer */}
          <p className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>{analysis.privacyNote}</span>
          </p>
        </div>
      )}
    </div>
  );
}
