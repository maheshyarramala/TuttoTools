import { useEffect, useState } from 'react';

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

export function PwaStatus() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState(false);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    const handleInstalled = () => setInstallPrompt(null);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const install = async () => {
    if (!installPrompt || isInstalling) return;
    setIsInstalling(true);
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } finally {
      setIsInstalling(false);
    }
  };

  if (isOnline && !installPrompt) return null;

  return (
    <div className="toolora-pwa-status" role="status" aria-live="polite">
      {!isOnline ? (
        <span>You're offline. Previously loaded app files may still be available; tools that need the internet may not work.</span>
      ) : (
        <>
          <span>Use Toolora like an app on your device.</span>
          <button type="button" onClick={install} disabled={isInstalling}>
            {isInstalling ? 'Opening…' : 'Install Toolora'}
          </button>
          <button type="button" className="toolora-pwa-dismiss" onClick={() => setInstallPrompt(null)} aria-label="Dismiss install prompt">×</button>
        </>
      )}
    </div>
  );
}
