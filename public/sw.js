const CACHE_PREFIX = 'toolora-shell-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/toolora-icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never intercept uploads, mutations, cross-origin requests, or non-GET traffic.
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // App navigation: prefer the network so users receive current app code.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy));
        }
        return response;
      }).catch(async () => {
        const cached = await caches.match('/index.html');
        return cached || new Response('Toolora is offline. Reconnect and try again.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      })
    );
    return;
  }

  // Cache only versioned build assets and small app-shell resources. User files,
  // blob URLs, API responses and arbitrary tool outputs are deliberately excluded.
  const isBuildAsset = url.pathname.startsWith('/assets/');
  const isShellAsset = ['/manifest.webmanifest', '/icons/toolora-icon.svg', '/favicon.svg'].includes(url.pathname);
  if (!isBuildAsset && !isShellAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
