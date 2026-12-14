export const SW_UPDATE_EVENT = 'tuttotools:sw-update-available';

let waitingWorker: ServiceWorker | null = null;
let userRequestedUpdate = false;
let reloadingForUpdate = false;

function notifyUpdateAvailable(worker: ServiceWorker) {
  waitingWorker = worker;
  window.dispatchEvent(new Event(SW_UPDATE_EVENT));
}

export function applyServiceWorkerUpdate(): boolean {
  if (!waitingWorker) return false;
  userRequestedUpdate = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

export function shouldReloadOnControllerChange(): boolean {
  return userRequestedUpdate && !reloadingForUpdate;
}

export function resetServiceWorkerUpdateStateForTests(): void {
  waitingWorker = null;
  userRequestedUpdate = false;
  reloadingForUpdate = false;
}

export function registerServiceWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .then((registration) => {
        if (registration.waiting) {
          notifyUpdateAvailable(registration.waiting);
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdateAvailable(installing);
            }
          });
        });
      })
      .catch((error: unknown) => {
        // Service worker failure must never prevent the website from working.
        if (import.meta.env.DEV) console.warn('TuttoTools offline support could not start:', error);
      });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!shouldReloadOnControllerChange()) return;
      reloadingForUpdate = true;
      window.location.reload();
    });
  });
}
