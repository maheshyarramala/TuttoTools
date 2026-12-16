import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Upload,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileUploader, ToolWorkspace } from '../../components/engine';
import { PlatformLogo, PlatformSupportBadge } from '../../components/social/PlatformBadge';
import { SocialMediaUrlInput } from '../../components/social/SocialMediaUrlInput';
import { useProcessingLifecycle } from '../../hooks/useProcessingLifecycle';
import { useToast } from '../../hooks/useToast';
import {
  downloadBlob,
  formatFileSize,
  generateOutputFilename,
  ObjectUrlManager,
  sanitizeFilename,
} from '../../services/fileService';
import { loadImageSource } from '../../services/image/imageLoader';
import { compressImage } from '../../services/image/imageTransforms';
import {
  getExtensionForMime,
  getSupportedExportFormats,
  SINGLE_IMAGE_VALIDATION,
  type SupportedExportMime,
} from '../../services/image/imageValidation';
import {
  analyzeMediaUrl,
  getPlatformAdapterById,
  type MediaLinkAnalysis,
} from '../../services/social/platformAdapters';
import {
  fetchVerifiedRemoteMedia,
  MAX_REMOTE_IMAGE_BYTES,
  type RemoteMediaErrorCode,
  type RemoteMediaProgress,
} from '../../services/social/remoteMediaService';
import {
  buildYouTubeOfficialPreview,
  type YouTubeThumbnailOption,
} from '../../services/social/socialResolverService';
import type { ToolWorkspaceProps } from '../../types/tool';

type ImageSaverMode = 'url' | 'upload';
type OutputFormatChoice = 'original' | SupportedExportMime;

interface VerifiedLoadedImage {
  sourceKind: 'remote-url' | 'local-upload';
  blob: Blob;
  previewUrl: string;
  fileName: string;
  detectedFormat: string;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
  isSanitizedLocalSvg: boolean;
  sourceUrl?: string;
}

const MAX_WIDTH_OPTIONS = [
  { value: 0, label: 'Original Width' },
  { value: 1920, label: 'Max 1920 px (Full HD)' },
  { value: 1280, label: 'Max 1280 px (HD / YouTube)' },
  { value: 1080, label: 'Max 1080 px (Social Square/Portrait)' },
  { value: 800, label: 'Max 800 px (Web Compact)' },
] as const;

export default function SocialMediaImageSaverTool({ tool }: ToolWorkspaceProps) {
  const [searchParams] = useSearchParams();
  const initialParam = searchParams.get('url') ?? '';

  const [mode, setMode] = useState<ImageSaverMode>('url');
  const [urlValue, setUrlValue] = useState(initialParam);
  const [analysis, setAnalysis] = useState<MediaLinkAnalysis | null>(() =>
    initialParam.trim() ? analyzeMediaUrl(initialParam) : null,
  );
  const [selectedThumbId, setSelectedThumbId] = useState<YouTubeThumbnailOption['id']>('hqdefault');

  // Remote image fetch state
  const [fetchBusy, setFetchBusy] = useState(false);
  const [progress, setProgress] = useState<RemoteMediaProgress | null>(null);
  const [fetchError, setFetchError] = useState<{
    code: RemoteMediaErrorCode;
    message: string;
    corsLikely?: boolean;
    failedUrl?: string;
  } | null>(null);
  const [copiedCleanUrl, setCopiedCleanUrl] = useState(false);

  // Loaded & verified image (shared across both Remote URL and Local Upload)
  const [loadedImage, setLoadedImage] = useState<VerifiedLoadedImage | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // Export & local format conversion controls
  const supportedFormats = useMemo(
    () =>
      getSupportedExportFormats().filter(
        (fmt) =>
          fmt.supportedByBrowser &&
          (fmt.mime === 'image/png' || fmt.mime === 'image/jpeg' || fmt.mime === 'image/webp'),
      ),
    [],
  );

  const [outputChoice, setOutputChoice] = useState<OutputFormatChoice>('original');
  const [quality, setQuality] = useState<number>(90);
  const [maxWidth, setMaxWidth] = useState<number>(0);
  const [converting, setConverting] = useState(false);
  const [convertedResult, setConvertedResult] = useState<{
    blob: Blob;
    width: number;
    height: number;
    sizeBytes: number;
    mimeType: string;
    fileName: string;
  } | null>(null);

  const lifecycle = useProcessingLifecycle({
    validation: SINGLE_IMAGE_VALIDATION,
    multiple: false,
  });

  const abortRef = useRef<AbortController | null>(null);
  const [urlManager] = useState(() => new ObjectUrlManager());

  const { showToast } = useToast();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      urlManager.revokeAll();
    };
  }, [urlManager]);

  const clearLoadedImageState = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    urlManager.revokeAll();
    setLoadedImage(null);
    setConvertedResult(null);
    setFetchBusy(false);
    setProgress(null);
    setFetchError(null);
    setLocalError(null);
    setOutputChoice('original');
    setMaxWidth(0);
  };

  const handleAnalyzeUrl = (next: MediaLinkAnalysis) => {
    clearLoadedImageState();
    setCopiedCleanUrl(false);
    setSelectedThumbId('hqdefault');
    setAnalysis(next);
  };

  const handleResetAll = () => {
    clearLoadedImageState();
    lifecycle.clearFiles();
    setUrlValue('');
    setAnalysis(null);
    setCopiedCleanUrl(false);
  };

  const handleModeChange = (nextMode: ImageSaverMode) => {
    if (nextMode === mode) return;
    clearLoadedImageState();
    lifecycle.clearFiles();
    setMode(nextMode);
  };

  const handleCopyCleanUrl = async () => {
    if (!analysis?.cleanUrl) return;
    try {
      await navigator.clipboard.writeText(analysis.cleanUrl);
      setCopiedCleanUrl(true);
      showToast({
        title: 'Clean URL copied',
        description: 'Copied tracking-free URL to your clipboard.',
        variant: 'success',
      });
      window.setTimeout(() => setCopiedCleanUrl(false), 2000);
    } catch {
      showToast({
        title: 'Copy unavailable',
        description: 'Please copy the URL manually.',
        variant: 'error',
      });
    }
  };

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

  const activeAdapter = useMemo(
    () => (analysis ? getPlatformAdapterById(analysis.platformId) : undefined),
    [analysis],
  );

  const isDirectImageUrl =
    Boolean(analysis?.valid) &&
    analysis?.capability === 'direct-media-url' &&
    analysis.directMediaKind === 'image';

  const loadRemoteImageUrl = async (targetUrl: string, fallbackStem: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    urlManager.revokeAll();
    setLoadedImage(null);
    setConvertedResult(null);
    setFetchError(null);
    setFetchBusy(true);
    setProgress({ loadedBytes: 0, totalBytes: null, percent: null });

    const res = await fetchVerifiedRemoteMedia(targetUrl, {
      expectedKind: 'image',
      maxBytes: MAX_REMOTE_IMAGE_BYTES,
      signal: controller.signal,
      fallbackStem,
      onProgress: (p) => setProgress(p),
    });

    if (controller.signal.aborted && (!res.ok && res.errorCode === 'CANCELLED')) {
      setFetchBusy(false);
      setProgress(null);
      setFetchError({ code: 'CANCELLED', message: 'Image fetch was cancelled.', failedUrl: targetUrl });
      return;
    }

    if (!res.ok) {
      setFetchBusy(false);
      setFetchError({
        code: res.errorCode,
        message: res.errorMessage,
        corsLikely: res.corsLikely,
        failedUrl: targetUrl,
      });
      return;
    }

    const previewUrl = urlManager.create(res.media.blob);
    setLoadedImage({
      sourceKind: 'remote-url',
      blob: res.media.blob,
      previewUrl,
      fileName: res.media.fileName,
      detectedFormat: res.media.format,
      mimeType: res.media.mimeType,
      sizeBytes: res.media.sizeBytes,
      width: 0,
      height: 0,
      isSanitizedLocalSvg: false,
      sourceUrl: targetUrl,
    });
    setOutputChoice('original');
    setMaxWidth(0);
    setFetchBusy(false);
    setProgress({
      loadedBytes: res.media.sizeBytes,
      totalBytes: res.media.sizeBytes,
      percent: 100,
    });

    showToast({
      title: 'Image verified & loaded',
      description: `${res.media.format} (${formatFileSize(res.media.sizeBytes)}) ready to save or convert.`,
      variant: 'success',
    });

    // Decode verified image dimensions asynchronously with a safety timeout for non-media environments
    void Promise.race([
      loadImageSource(res.media.blob, res.media.mimeType).then((decoded) => {
        const dims = { width: decoded.width, height: decoded.height };
        decoded.dispose();
        return dims;
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2_500)),
    ])
      .then((dims) => {
        if (!dims || controller.signal.aborted) return;
        setLoadedImage((prev) =>
          prev && prev.previewUrl === previewUrl
            ? { ...prev, width: dims.width, height: dims.height }
            : prev,
        );
      })
      .catch(() => {
        // Dimensions remain hidden cleanly if browser cannot bitmap-decode
      });
  };

  const handleLocalFilesSelected = async (fileList: FileList | File[]) => {
    clearLoadedImageState();
    await lifecycle.addFiles(fileList);
  };

  const uploadedItem = lifecycle.files[0] ?? null;

  useEffect(() => {
    if (mode !== 'upload' || !uploadedItem) return;

    let cancelled = false;
    const file = uploadedItem.file;
    const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
    const safeName = sanitizeFilename(file.name, 'tuttotools-image.png');

    urlManager.revokeAll();
    const previewUrl = urlManager.create(file);

    void Promise.resolve().then(() => {
      if (cancelled) return;
      setLoadedImage({
        sourceKind: 'local-upload',
        blob: file,
        previewUrl,
        fileName: safeName,
        detectedFormat: uploadedItem.detectedFormat ?? (isSvg ? 'SVG (Sanitized)' : 'Image'),
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        width: 0,
        height: 0,
        isSanitizedLocalSvg: isSvg,
      });
      // For local SVGs, default to PNG raster export so downloaded output is always a safe raster image
      setOutputChoice(isSvg ? 'image/png' : 'original');
    });

    void Promise.race([
      loadImageSource(file, file.type).then((decoded) => {
        const dims = { width: decoded.width, height: decoded.height };
        decoded.dispose();
        return dims;
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 2_500)),
    ])
      .then((dims) => {
        if (cancelled || !dims) return;
        setLoadedImage((prev) =>
          prev && prev.previewUrl === previewUrl
            ? { ...prev, width: dims.width, height: dims.height }
            : prev,
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setLocalError(
            err instanceof Error
              ? err.message
              : 'Could not decode the selected image file in your browser.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [mode, uploadedItem, urlManager]);

  const needsConversion = Boolean(
    loadedImage &&
      (loadedImage.isSanitizedLocalSvg ||
        outputChoice !== 'original' ||
        (maxWidth > 0 && loadedImage.width > maxWidth)),
  );

  // Re-encode automatically whenever user selects a converted format, quality, or resize cap
  useEffect(() => {
    if (!loadedImage || !needsConversion) {
      return;
    }

    let cancelled = false;
    const needsResize = maxWidth > 0 && loadedImage.width > maxWidth;
    const targetMime: SupportedExportMime =
      outputChoice === 'original'
        ? loadedImage.mimeType === 'image/jpeg'
          ? 'image/jpeg'
          : loadedImage.mimeType === 'image/webp'
            ? 'image/webp'
            : 'image/png'
        : outputChoice;

    void Promise.resolve()
      .then(() => {
        if (!cancelled) setConverting(true);
        return compressImage(loadedImage.blob, {
          outputMime: targetMime,
          quality: quality / 100,
          maxWidth: needsResize ? maxWidth : undefined,
          backgroundHex: '#ffffff',
        });
      })
      .then((encoded) => {
        if (cancelled) return;
        const ext = getExtensionForMime(encoded.mimeType);
        const suffix = needsResize ? `${encoded.width}w` : '';
        const outName = generateOutputFilename(loadedImage.fileName, suffix, ext);
        setConvertedResult({
          blob: encoded.blob,
          width: encoded.width,
          height: encoded.height,
          sizeBytes: encoded.sizeBytes,
          mimeType: encoded.mimeType,
          fileName: outName,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setConvertedResult(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setConverting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [loadedImage, needsConversion, outputChoice, quality, maxWidth]);

  const activeConvertedResult = needsConversion ? convertedResult : null;

  const handleDownloadActiveImage = () => {
    if (!loadedImage) return;
    if (activeConvertedResult) {
      const savedName = downloadBlob(activeConvertedResult.blob, activeConvertedResult.fileName);
      showToast({
        title: 'Image saved',
        description: `Downloaded ${savedName} (${formatFileSize(activeConvertedResult.sizeBytes)}).`,
        variant: 'success',
      });
      return;
    }
    const savedName = downloadBlob(loadedImage.blob, loadedImage.fileName);
    showToast({
      title: 'Image saved',
      description: `Downloaded verified ${loadedImage.detectedFormat} as ${savedName}.`,
      variant: 'success',
    });
  };

  const activeFormatInfo = supportedFormats.find((f) => f.mime === outputChoice);
  const showQualitySlider = Boolean(activeFormatInfo?.supportsQuality);

  return (
    <ToolWorkspace
      tool={tool}
      workspaceOverride={
        <div className="space-y-6">
          {/* Mode Tabs: Public Image URL vs Upload Local Image */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Image source mode"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'url'}
                onClick={() => handleModeChange('url')}
                className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
                  mode === 'url'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                From Public Image URL
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'upload'}
                onClick={() => handleModeChange('upload')}
                className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition-colors ${
                  mode === 'upload'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:border-slate-800 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload Local Image
              </button>
            </div>

            {(urlValue || analysis || loadedImage || lifecycle.files.length > 0) && (
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>

          {/* TAB 1: FROM PUBLIC IMAGE URL */}
          {mode === 'url' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-6 dark:border-slate-800 dark:bg-[#070E1D]/70">
                <SocialMediaUrlInput
                  value={urlValue}
                  onChange={setUrlValue}
                  onAnalyze={handleAnalyzeUrl}
                  submitLabel="Inspect Image Link"
                  placeholder="Paste a public image URL (.png, .jpg, .webp, i.redd.it) or YouTube video URL..."
                  label="Public image URL or YouTube thumbnail link"
                  helperText="Supports direct public PNG, JPEG, WebP, GIF, AVIF, BMP URLs, i.redd.it image links, and YouTube video URLs (4 official thumbnail sizes). Zero API keys and zero server proxying."
                  isProcessing={fetchBusy}
                  idPrefix="social-media-image-saver"
                />
              </div>

              {analysis && analysis.valid && (
                <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#0D172E]/85">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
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

                    {analysis.cleanUrl && (
                      <button
                        type="button"
                        onClick={() => void handleCopyCleanUrl()}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                      >
                        {copiedCleanUrl ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                            Copied Clean URL
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            Copy Clean URL
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Direct Public Image URL Action */}
                  {isDirectImageUrl && analysis.cleanUrl && (
                    <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold text-slate-950 dark:text-white">
                            Public Direct Image URL Ready
                          </p>
                          <p className="mt-1 break-all font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {analysis.cleanUrl}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={fetchBusy}
                            onClick={() =>
                              void loadRemoteImageUrl(analysis.cleanUrl!, 'tuttotools-image')
                            }
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-emerald-700 px-4 text-xs font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                          >
                            {fetchBusy ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                <span>Loading...</span>
                              </>
                            ) : (
                              <>
                                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Load &amp; Inspect Image</span>
                              </>
                            )}
                          </button>
                          {fetchBusy && (
                            <button
                              type="button"
                              onClick={() => abortRef.current?.abort()}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:bg-[#0D172E] dark:text-rose-300"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* YouTube Official Public Thumbnails (4 Resolutions) */}
                  {youtubePreview && selectedYoutubeThumb && (
                    <div className="space-y-4 rounded-xl border border-rose-200 bg-rose-50/40 p-4 sm:p-5 dark:border-rose-900/60 dark:bg-rose-950/20">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <h2 className="font-display flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
                            <PlatformLogo
                              platformId="youtube"
                              className="h-4 w-4 text-rose-600 dark:text-rose-400"
                            />
                            Official Public YouTube Thumbnails (No API Key)
                          </h2>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                            Select a public <code className="font-mono">i.ytimg.com</code> thumbnail
                            resolution, then load it to preview dimensions, convert to PNG/JPEG/WebP, and
                            download.
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={fetchBusy}
                          onClick={() =>
                            void loadRemoteImageUrl(
                              selectedYoutubeThumb.url,
                              `youtube-${youtubePreview.videoId}-${selectedYoutubeThumb.id}`,
                            )
                          }
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {fetchBusy ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              <span>Loading Thumbnail...</span>
                            </>
                          ) : (
                            <>
                              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Load &amp; Verify Thumbnail</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div
                        role="group"
                        aria-label="YouTube thumbnail resolutions"
                        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                      >
                        {youtubePreview.thumbnails.map((thumb) => (
                          <button
                            key={thumb.id}
                            type="button"
                            onClick={() => setSelectedThumbId(thumb.id)}
                            aria-pressed={selectedThumbId === thumb.id}
                            className={`rounded-xl border p-2.5 text-left transition-colors ${
                              selectedThumbId === thumb.id
                                ? 'border-rose-600 bg-white text-slate-950 shadow-xs dark:border-rose-500 dark:bg-[#0D172E] dark:text-white'
                                : 'border-slate-200 bg-white/70 text-slate-700 hover:border-rose-300 dark:border-slate-800 dark:bg-[#0D172E]/70 dark:text-slate-300'
                            }`}
                          >
                            <p className="text-xs font-bold">{thumb.resolution}</p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {thumb.label}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Unsupported / Auth-Required Webpage URL Notice */}
                  {!isDirectImageUrl && !youtubePreview && (
                    <div
                      role="status"
                      className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
                    >
                      <div className="flex items-start gap-2.5">
                        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        <div className="space-y-1">
                          <p className="font-bold">
                            {analysis.capability === 'restricted-or-private'
                              ? 'Private or Login-Gated Page Blocked'
                              : activeAdapter
                                ? `${activeAdapter.name} Post Pages Cannot Be Scraped for Images`
                                : 'This URL Is Not a Direct Public Image File'}
                          </p>
                          <p className="leading-relaxed">
                            TuttoTools does not scrape social webpages or bypass logins. Paste a direct
                            public image URL ending in <code className="font-mono">.png</code>,{' '}
                            <code className="font-mono">.jpg</code>,{' '}
                            <code className="font-mono">.webp</code>,{' '}
                            <code className="font-mono">.gif</code>, or{' '}
                            <code className="font-mono">.avif</code> (or a public YouTube link for official
                            thumbnails), or switch to <strong>Upload Local Image</strong> to convert any
                            image on your device.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleModeChange('upload')}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-800 dark:bg-[#0D172E] dark:text-amber-200"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        Upload Image From Your Device Instead
                      </button>
                    </div>
                  )}

                  {/* Progress Bar during Remote Image Fetch */}
                  {fetchBusy && progress && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-[#070E1D]">
                      <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300">
                        <span>Downloading &amp; verifying image signature...</span>
                        <span className="font-mono">
                          {formatFileSize(progress.loadedBytes)}
                          {progress.totalBytes ? ` / ${formatFileSize(progress.totalBytes)}` : ''}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label="Image download progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progress.percent ?? undefined}
                        className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
                      >
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-150"
                          style={{ width: `${progress.percent ?? 40}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Fetch Error / CORS / HTML-Disguised / Unsafe SVG Alert */}
                  {fetchError && !fetchBusy && (
                    <div
                      role="alert"
                      className="space-y-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-200"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                        <div className="space-y-1">
                          <p className="font-bold">
                            {fetchError.code === 'DISGUISED_HTML'
                              ? 'HTML Webpage Rejected (Not an Image File)'
                              : fetchError.code === 'UNSAFE_SVG'
                                ? 'Remote SVG Blocked for Security'
                                : fetchError.code === 'CORS_OR_NETWORK_BLOCKED'
                                  ? 'Blocked by Remote Host CORS Policy or Network Error'
                                  : fetchError.code === 'HTTP_ERROR'
                                    ? 'Remote Image Unavailable'
                                    : 'Unable to Load Remote Image'}
                          </p>
                          <p className="leading-relaxed">{fetchError.message}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {fetchError.failedUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              void loadRemoteImageUrl(fetchError.failedUrl!, 'tuttotools-image')
                            }
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-900 hover:bg-rose-100 dark:border-rose-800 dark:bg-[#0D172E] dark:text-rose-200"
                          >
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            Retry
                          </button>
                        )}
                        {youtubePreview && selectedThumbId === 'maxresdefault' && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedThumbId('hqdefault');
                              const hq = youtubePreview.thumbnails.find((t) => t.id === 'hqdefault');
                              if (hq) {
                                void loadRemoteImageUrl(
                                  hq.url,
                                  `youtube-${youtubePreview.videoId}-hqdefault`,
                                );
                              }
                            }}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                          >
                            Try 480 × 360 Thumbnail
                          </button>
                        )}
                        {fetchError.corsLikely && fetchError.failedUrl && (
                          <a
                            href={fetchError.failedUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            Open Image URL Directly
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleModeChange('upload')}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          Upload Local Image
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: UPLOAD LOCAL IMAGE (100% LOCAL ALTERNATIVE) */}
          {mode === 'upload' && (
            <div className="space-y-4">
              <FileUploader
                files={lifecycle.files}
                onFilesSelected={handleLocalFilesSelected}
                onRemoveFile={(id) => {
                  lifecycle.removeFile(id);
                  clearLoadedImageState();
                }}
                onClearAll={() => {
                  lifecycle.clearFiles();
                  clearLoadedImageState();
                }}
                validationRules={SINGLE_IMAGE_VALIDATION}
                validationErrors={lifecycle.validationErrors}
                validationWarnings={lifecycle.validationWarnings}
                multiple={false}
                isValidating={lifecycle.status === 'validating'}
                title="Upload an image from your device"
                description="Inspect actual dimensions, convert between PNG, JPEG, and WebP, optionally downscale for social posts, and save 100% locally with zero uploads."
              />

              {localError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/35 dark:text-rose-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{localError}</span>
                </div>
              )}
            </div>
          )}

          {/* VERIFIED IMAGE PREVIEW + CONVERSION & EXPORT STUDIO */}
          {loadedImage && (
            <div className="space-y-5 rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6 dark:border-emerald-900/60 dark:bg-[#0D172E]/90">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                    Verified Image Preview &amp; Export
                  </h2>
                </div>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  {activeConvertedResult ? activeConvertedResult.fileName : loadedImage.fileName}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left: Preview & Actual Metadata */}
                <div className="space-y-3 lg:col-span-6">
                  <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2 dark:border-slate-800 dark:bg-slate-950">
                    <img
                      src={loadedImage.previewUrl}
                      alt={`Verified preview of ${loadedImage.fileName}`}
                      className="mx-auto max-h-80 w-full rounded-lg object-contain"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#070E1D]">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                        Format
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                        {loadedImage.detectedFormat}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#070E1D]">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                        Dimensions
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                        {loadedImage.width > 0 && loadedImage.height > 0
                          ? `${loadedImage.width} × ${loadedImage.height}`
                          : 'Verified'}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-[#070E1D]">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                        Original Size
                      </p>
                      <p className="mt-0.5 text-xs font-bold text-slate-900 dark:text-white">
                        {formatFileSize(loadedImage.sizeBytes)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Right: Local Conversion & Download Controls */}
                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 lg:col-span-6 dark:border-slate-800 dark:bg-[#070E1D]/70">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                    <Sliders className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    Export Format &amp; Size Options
                  </div>

                  {/* Format Buttons */}
                  <div>
                    <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Output Format
                    </p>
                    <div
                      role="group"
                      aria-label="Output image format"
                      className="grid grid-cols-2 gap-2"
                    >
                      {!loadedImage.isSanitizedLocalSvg && (
                        <button
                          type="button"
                          onClick={() => setOutputChoice('original')}
                          aria-pressed={outputChoice === 'original'}
                          className={`min-h-10 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                            outputChoice === 'original'
                              ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-sky-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200'
                          }`}
                        >
                          Original ({loadedImage.detectedFormat})
                        </button>
                      )}
                      {supportedFormats.map((fmt) => (
                        <button
                          key={fmt.mime}
                          type="button"
                          onClick={() => setOutputChoice(fmt.mime)}
                          aria-pressed={outputChoice === fmt.mime}
                          className={`min-h-10 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                            outputChoice === fmt.mime
                              ? 'border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-sky-200'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-200'
                          }`}
                        >
                          {fmt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quality Slider (Lossy Formats Only) */}
                  {showQualitySlider && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <label
                          htmlFor="image-saver-quality"
                          className="font-semibold text-slate-700 dark:text-slate-300"
                        >
                          Export Quality
                        </label>
                        <span className="font-mono font-bold text-slate-900 dark:text-white">
                          {quality}%
                        </span>
                      </div>
                      <input
                        id="image-saver-quality"
                        type="range"
                        min={15}
                        max={100}
                        step={5}
                        value={quality}
                        onChange={(e) => setQuality(Number(e.target.value))}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  )}

                  {/* Optional Downscale Max Width (Never Upscales) */}
                  {loadedImage.width > 0 && (
                    <div>
                      <label
                        htmlFor="image-saver-max-width"
                        className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        Optional Resize (Downscale Only)
                      </label>
                      <select
                        id="image-saver-max-width"
                        value={maxWidth}
                        onChange={(e) => setMaxWidth(Number(e.target.value))}
                        className="min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-[#0D172E] dark:text-slate-100"
                      >
                        {MAX_WIDTH_OPTIONS.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            disabled={opt.value > 0 && loadedImage.width <= opt.value}
                          >
                            {opt.label}
                            {opt.value > 0 && loadedImage.width <= opt.value ? ' (source is smaller)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Output Summary & Download Button */}
                  <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-[#0D172E]">
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                      <span>Output ready:</span>
                      <span className="font-semibold text-slate-950 dark:text-white">
                        {converting
                          ? 'Converting locally...'
                          : activeConvertedResult
                            ? `${activeConvertedResult.width} × ${activeConvertedResult.height} · ${formatFileSize(activeConvertedResult.sizeBytes)}`
                            : `${loadedImage.width > 0 ? `${loadedImage.width} × ${loadedImage.height} · ` : ''}${formatFileSize(loadedImage.sizeBytes)}`}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={converting}
                    onClick={handleDownloadActiveImage}
                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                  >
                    {converting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Encoding Image...</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>
                          Download{' '}
                          {activeConvertedResult
                            ? activeConvertedResult.mimeType.replace('image/', '').toUpperCase()
                            : loadedImage.detectedFormat}
                        </span>
                      </>
                    )}
                  </button>

                  <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                    <span>
                      Magic-byte verified. Conversion runs 100% locally in your browser using Canvas
                      encoding — your images are never uploaded to TuttoTools servers.
                    </span>
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Concise Supported Sources Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D172E]/80">
            <h2 className="font-display flex items-center gap-2 text-sm font-bold text-slate-950 dark:text-white">
              <Link2 className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
              What Social Media Image Saver Supports
            </h2>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#070E1D]/70">
                <p className="font-bold text-emerald-700 dark:text-emerald-400">
                  Direct Public Image URLs
                </p>
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                  Direct public PNG, JPEG, WebP, GIF, AVIF, and BMP links (including{' '}
                  <code className="font-mono">i.redd.it</code> and{' '}
                  <code className="font-mono">i.ytimg.com</code>) when the host allows browser CORS.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#070E1D]/70">
                <p className="font-bold text-rose-700 dark:text-rose-400">
                  Official YouTube Thumbnails
                </p>
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                  Paste any public YouTube video, Shorts, or Live URL to load and convert its 4 official
                  public thumbnail sizes (1280×720 down to 320×180) with zero API keys.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-[#070E1D]/70">
                <p className="font-bold text-blue-700 dark:text-sky-400">
                  Local Device Images
                </p>
                <p className="mt-1 leading-relaxed text-slate-600 dark:text-slate-300">
                  Upload any image from your device to inspect dimensions, sanitize SVGs, convert to
                  PNG/JPEG/WebP, resize, and download 100% locally.
                </p>
              </div>
            </div>
          </div>
        </div>
      }
    />
  );
}
