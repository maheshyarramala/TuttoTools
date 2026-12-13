import { Download, RefreshCw, Share, WifiOff, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { applyServiceWorkerUpdate, SW_UPDATE_EVENT } from '../../pwa/registerServiceWorker';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const IOS_INSTALL_DISMISSED_KEY = 'toolora_ios_install_dismissed';

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaMatch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return mediaMatch || navStandalone;
}

function detectIosSafari(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(ua);
}

export function PwaStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [isInstalled, setIsInstalled] = useState(() => detectStandalone());
  const [isIos] = useState(() => detectIosSafari());
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [iosBannerDismissed, setIosBannerDismissed] = useState(() => {
    try {
      return window.sessionStorage.getItem(IOS_INSTALL_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });
  const iosModalRef = useRef<HTMLDivElement>(null);

  useFocusTrap(iosModalRef, showIosGuide, () => setShowIosGuide(false));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsInstalled(true);
      setInstallPrompt(null);
    };
    const handleSwUpdate = () => setUpdateAvailable(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    window.addEventListener(SW_UPDATE_EVENT, handleSwUpdate);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
      window.removeEventListener(SW_UPDATE_EVENT, handleSwUpdate);
    };
  }, []);

  const install = async () => {
    if (!installPrompt || isInstalling) return;
    setIsInstalling(true);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
      setInstallPrompt(null);
    } finally {
      setIsInstalling(false);
    }
  };

  const handleApplyUpdate = () => {
    const applied = applyServiceWorkerUpdate();
    if (!applied) {
      window.location.reload();
    }
  };

  const dismissIosBanner = () => {
    setIosBannerDismissed(true);
    try {
      window.sessionStorage.setItem(IOS_INSTALL_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage access errors
    }
  };

  const showIosPrompt = isOnline && !updateAvailable && !isInstalled && !installPrompt && isIos && !iosBannerDismissed;
  const showInstallBanner = isOnline && !updateAvailable && !isInstalled && Boolean(installPrompt);

  if (isOnline && !updateAvailable && !showInstallBanner && !showIosPrompt && !showIosGuide) {
    return null;
  }

  return (
    <>
      {(!isOnline || updateAvailable || showInstallBanner || showIosPrompt) && (
        <div
          className="toolora-pwa-status"
          role={isOnline ? 'status' : 'alert'}
          aria-live={isOnline ? 'polite' : 'assertive'}
        >
          {!isOnline ? (
            <div className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>
                You&apos;re offline. Cached app files remain available; tools that require external network access may not work.
              </span>
            </div>
          ) : updateAvailable ? (
            <>
              <span className="min-w-0 flex-1">
                A newer version of TuttoTools is ready. Refresh to load the latest tools.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleApplyUpdate}
                  className="inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Update Now
                </button>
                <button
                  type="button"
                  className="toolora-pwa-dismiss"
                  onClick={() => setUpdateAvailable(false)}
                  aria-label="Dismiss update notification"
                >
                  ×
                </button>
              </div>
            </>
          ) : showInstallBanner ? (
            <>
              <span className="min-w-0 flex-1">Install TuttoTools for faster offline-ready access.</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void install()}
                  disabled={isInstalling}
                  className="inline-flex items-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {isInstalling ? 'Opening…' : 'Install TuttoTools'}
                </button>
                <button
                  type="button"
                  className="toolora-pwa-dismiss"
                  onClick={() => setInstallPrompt(null)}
                  aria-label="Dismiss install prompt"
                >
                  ×
                </button>
              </div>
            </>
          ) : showIosPrompt ? (
            <>
              <span className="min-w-0 flex-1">Add TuttoTools to your Home Screen for app-style access.</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowIosGuide(true)}
                  className="inline-flex items-center gap-1.5"
                >
                  <Share className="h-3.5 w-3.5" aria-hidden="true" />
                  Install on iOS
                </button>
                <button
                  type="button"
                  className="toolora-pwa-dismiss"
                  onClick={dismissIosBanner}
                  aria-label="Dismiss iOS install prompt"
                >
                  ×
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {showIosGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-guide-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            ref={iosModalRef}
            tabIndex={-1}
            className="max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-950"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <h2
                id="ios-install-guide-title"
                className="font-display text-base font-bold text-slate-950 dark:text-white"
              >
                Install TuttoTools on iPhone / iPad
              </h2>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                aria-label="Close iOS install instructions"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
              <li>
                1. Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.
              </li>
              <li>
                2. Scroll down and choose <strong>Add to Home Screen</strong>.
              </li>
              <li>
                3. Tap <strong>Add</strong> to launch TuttoTools like a standalone app.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIosGuide(false)}
              className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
