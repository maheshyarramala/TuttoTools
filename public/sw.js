const CACHE_PREFIX = 'tuttotools-shell-';
const LEGACY_CACHE_PREFIXES = ['toolora-shell-'];
const CACHE_NAME = `${CACHE_PREFIX}v4`;
const MAX_RUNTIME_ASSET_ENTRIES = 180;
const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/tuttotools-icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
];

const OFFLINE_FALLBACK_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>TuttoTools — Offline</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #070e1d; color: #f8fafc; margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 1.5rem; }
    main { max-width: 28rem; background: #0d172e; border: 1px solid #1e3a8a; border-radius: 1rem; padding: 1.75rem; text-align: center; }
    h1 { margin: 0 0 0.75rem; font-size: 1.25rem; }
    p { margin: 0 0 1.25rem; font-size: 0.92rem; line-height: 1.55; color: #cbd5e1; }
    button { background: #2563eb; color: #fff; border: 0; border-radius: 0.65rem; padding: 0.75rem 1.25rem; font-weight: 700; cursor: pointer; min-height: 2.75rem; }
  </style>
</head>
<body>
  <main>
    <h1>You're currently offline</h1>
    <p>TuttoTools's cached workspace was not ready for this page yet. Reconnect to the internet and tap retry to load TuttoTools.</p>
    <button type="button" onclick="window.location.reload()">Try Again</button>
  </main>
</body>
</html>`;

async function cacheShellResiliently(cache) {
  await Promise.allSettled(
    APP_SHELL.map(async (assetUrl) => {
      try {
        const response = await fetch(assetUrl, { cache: 'no-cache' });
        if (response.ok) {
          await cache.put(assetUrl, response.clone());
        }
      } catch {
        // Resilient install: ignore single-asset transient failures so cache updates recover cleanly.
      }
    }),
  );
}

async function trimRuntimeCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length <= MAX_RUNTIME_ASSET_ENTRIES) return;
    const removable = keys.filter((req) => {
      const path = new URL(req.url).pathname;
      return !APP_SHELL.includes(path);
    });
    const excess = keys.length - MAX_RUNTIME_ASSET_ENTRIES;
    for (let i = 0; i < Math.min(excess, removable.length); i += 1) {
      await cache.delete(removable[i]);
    }
  } catch {
    // Ignore cache trimming errors
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cacheShellResiliently(cache)),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) =>
              (key.startsWith(CACHE_PREFIX) || LEGACY_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) &&
              key !== CACHE_NAME,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never intercept uploads, mutations, blob/data URLs, cross-origin requests, or non-GET traffic.
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.protocol === 'blob:' ||
    url.protocol === 'data:'
  ) {
    return;
  }

  // App navigation: network-first with resilient cache fallback so users always get fresh code when online.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put('/index.html', copy))
              .catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached =
            (await caches.match('/index.html')) || (await caches.match('/'));
          if (cached) return cached;
          return new Response(OFFLINE_FALLBACK_HTML, {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }),
    );
    return;
  }

  // Cache ONLY versioned static build assets, thumbnail studio static assets, and small app-shell icons/manifest.
  // Private user files, tool processing outputs, and arbitrary dynamic responses are never cached.
  const isBuildAsset = url.pathname.startsWith('/assets/');
  const isShellAsset = APP_SHELL.includes(url.pathname) || url.pathname.startsWith('/icons/');
  if (!isBuildAsset && !isShellAsset) return;

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches
              .open(CACHE_NAME)
              .then(async (cache) => {
                await cache.put(request, copy);
                await trimRuntimeCache(cache);
              })
              .catch(() => {});
          }
          return response;
        })
        .catch(
          () =>
            new Response('Offline static asset unavailable', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            }),
        );
    }),
  );
});
