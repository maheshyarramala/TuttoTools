import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Share2,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  formatFileSize,
  INAPP_DOWNLOAD_EVENT,
  type InAppDownloadEventDetail,
} from '../../services/fileService';
import {
  buildExternalBrowserHref,
  canNativeShareFile,
  detectInAppBrowser,
  shareFileNatively,
} from '../../services/inAppBrowserService';

interface PendingInAppDownload extends InAppDownloadEventDetail {
  previewUrl: string;
}

export function InAppDownloadAssistant() {
  const [browserInfo] = useState(() => detectInAppBrowser());
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [pending, setPending] = useState<PendingInAppDownload | null>(null);
  const [copiedBanner, setCopiedBanner] = useState(false);
  const [copiedModal, setCopiedModal] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const activePreviewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const handleInAppDownload = (event: Event) => {
      const customEvent = event as CustomEvent<InAppDownloadEventDetail>;
      const detail = customEvent.detail;
      if (!detail?.blob) return;

      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
        activePreviewUrlRef.current = null;
      }

      const previewUrl = URL.createObjectURL(detail.blob);
      activePreviewUrlRef.current = previewUrl;
      setShareNote(null);
      setCopiedModal(false);
      setPending({ ...detail, previewUrl });
    };

    window.addEventListener(INAPP_DOWNLOAD_EVENT, handleInAppDownload);
    return () => {
      window.removeEventListener(INAPP_DOWNLOAD_EVENT, handleInAppDownload);
      if (activePreviewUrlRef.current) {
        URL.revokeObjectURL(activePreviewUrlRef.current);
        activePreviewUrlRef.current = null;
      }
    };
  }, []);

  const closeModal = () => {
    if (activePreviewUrlRef.current) {
      URL.revokeObjectURL(activePreviewUrlRef.current);
      activePreviewUrlRef.current = null;
    }
    setPending(null);
    setShareNote(null);
  };

  if (!browserInfo.isInApp && !pending) {
    return null;
  }

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';
  const externalHref = buildExternalBrowserHref(
    currentUrl,
    pending?.platform ?? browserInfo.platform,
  );
  const appLabel = pending?.appName ?? browserInfo.appName ?? 'In-App Browser';
  const activePlatform = pending?.platform ?? browserInfo.platform;

  const copyPageLink = async (source: 'banner' | 'modal') => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      if (source === 'banner') {
        setCopiedBanner(true);
        window.setTimeout(() => setCopiedBanner(false), 2500);
      } else {
        setCopiedModal(true);
        window.setTimeout(() => setCopiedModal(false), 2500);
      }
    } catch {
      setShareNote('Copy the address bar link and paste it into Chrome or Safari.');
    }
  };

  const handleNativeShare = async () => {
    if (!pending || sharing) return;
    setSharing(true);
    setShareNote(null);
    try {
      const shared = await shareFileNatively(pending.blob, pending.fileName);
      if (!shared) {
        setShareNote('Share cancelled. You can also open this page in Chrome or Safari below.');
      }
    } catch {
      setShareNote(
        `${appLabel} blocked direct file sharing. Open this page in Chrome or Safari to download directly.`,
      );
    } finally {
      setSharing(false);
    }
  };

  const supportsFileShare = pending
    ? canNativeShareFile(pending.blob, pending.fileName)
    : false;
  const isPdf = pending?.blob.type === 'application/pdf' || pending?.fileName.toLowerCase().endsWith('.pdf');
  const isImage = pending?.blob.type.startsWith('image/');

  return (
    <>
      {browserInfo.isInApp && !bannerDismissed && (
        <div
          role="region"
          aria-label="In-app browser download notice"
          className="border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-100 print:hidden"
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <TriangleAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <p className="min-w-0 leading-snug">
                <span className="font-semibold">Viewing in {appLabel} Browser:</span>{' '}
                built-in browsers often block PDF &amp; file downloads. Open in Chrome or Safari for direct saving.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {externalHref && (
                <a
                  href={externalHref}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md bg-amber-900 px-2.5 text-[11px] font-semibold whitespace-nowrap text-white hover:bg-amber-800 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Open in Chrome
                </a>
              )}
              <button
                type="button"
                onClick={() => void copyPageLink('banner')}
                className="inline-flex min-h-9 items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 text-[11px] font-semibold whitespace-nowrap text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-200"
              >
                {copiedBanner ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    Copy Link
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss browser notice"
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-amber-800 hover:bg-amber-200/70 dark:text-amber-300 dark:hover:bg-amber-900/50"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inapp-download-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:items-center print:hidden"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400">
                  <TriangleAlert className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="inapp-download-title"
                    className="text-sm font-bold text-slate-950 dark:text-white"
                  >
                    {appLabel} Browser Blocked Direct Save
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                    {pending.fileName} · {formatFileSize(pending.blob.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close download assistant"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {appLabel}&apos;s built-in viewer ignores standard browser downloads. Your file was generated cleanly — use one of the options below to save it:
            </p>

            {isImage && (
              <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-2 text-center dark:border-slate-800 dark:bg-slate-950">
                <img
                  src={pending.previewUrl}
                  alt={pending.fileName}
                  className="mx-auto max-h-40 rounded object-contain"
                />
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  Tip: Touch and hold the image to save it directly.
                </p>
              </div>
            )}

            <div className="mt-4 space-y-2">
              {(supportsFileShare || typeof navigator !== 'undefined' && typeof navigator.share === 'function') && (
                <button
                  type="button"
                  disabled={sharing}
                  onClick={() => void handleNativeShare()}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Share2 className="h-4 w-4" aria-hidden="true" />
                  {sharing ? 'Opening Share Sheet...' : 'Save or Share File'}
                </button>
              )}

              {isPdf && (
                <a
                  href={pending.previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-300"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  Open PDF in Viewer
                </a>
              )}

              {externalHref && (
                <a
                  href={externalHref}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:hover:bg-slate-200"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Open Page in Chrome / Browser
                </a>
              )}

              <button
                type="button"
                onClick={() => void copyPageLink('modal')}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {copiedModal ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    Link Copied — Paste in Chrome / Safari
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    Copy Tool Link to Open in Browser
                  </>
                )}
              </button>
            </div>

            {shareNote && (
              <p className="mt-2.5 rounded-lg bg-rose-50 px-3 py-2 text-[11px] text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                {shareNote}
              </p>
            )}

            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600 dark:bg-slate-950/70 dark:text-slate-400">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                How to open in your main browser:
              </p>
              {activePlatform === 'ios' ? (
                <p className="mt-0.5">
                  Tap <strong>⋯</strong> at the bottom or top right of {appLabel}, then choose <strong>Open in Safari</strong> (or <strong>Open in External Browser</strong>).
                </p>
              ) : (
                <p className="mt-0.5">
                  Tap <strong>⋮</strong> in the top-right corner of {appLabel}, then choose <strong>Open in External Browser</strong> or <strong>Open in Chrome</strong>.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
