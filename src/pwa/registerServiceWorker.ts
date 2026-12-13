export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((error: unknown) => {
      // Service worker failure must never prevent the website from working.
      if (import.meta.env.DEV) console.warn('Toolora offline support could not start:', error);
    });
  });
}
