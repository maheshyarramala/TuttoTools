import { RefreshCw, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { applyServiceWorkerUpdate, SW_UPDATE_EVENT } from '../../pwa/registerServiceWorker';

export function PwaStatus() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleSwUpdate = () => setUpdateAvailable(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener(SW_UPDATE_EVENT, handleSwUpdate);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener(SW_UPDATE_EVENT, handleSwUpdate);
    };
  }, []);

  const handleApplyUpdate = () => {
    const applied = applyServiceWorkerUpdate();
    if (!applied) window.location.reload();
  };

  if (isOnline && !updateAvailable) return null;

  return (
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
      ) : (
        <>
          <span className="min-w-0 flex-1">
            A newer version of TuttoTools is ready. Refresh to load the latest tools.
          </span>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={handleApplyUpdate} className="inline-flex items-center gap-1.5">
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
      )}
    </div>
  );
}
