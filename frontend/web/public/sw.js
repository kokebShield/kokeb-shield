const SHELL_CACHE = 'calc-plus-shell-v1';
const CONTENT_CACHE = 'calc-plus-content-v1';
const AUDIO_CACHE = 'calc-plus-audio-v1';

const SHELL_ASSETS = ['/', '/index.html', '/offline.html', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .catch(() => undefined),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Cache static picture/cards/audio manifest responses
  if (
    url.pathname.startsWith('/api/v1/picture-options') ||
    url.pathname.startsWith('/api/v1/cards') ||
    url.pathname === '/api/v1/audio/manifest'
  ) {
    event.respondWith(
      caches.open(CONTENT_CACHE).then(async (cache) => {
        try {
          const networkRes = await fetch(request);
          if (networkRes.ok) cache.put(request, networkRes.clone());
          return networkRes;
        } catch {
          return (await cache.match(request)) || Response.error();
        }
      }),
    );
    return;
  }

  // Audio files: never precached; cached only after the first play request
  if (url.pathname.startsWith('/api/v1/audio/')) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        if (cached) return cached;
        const networkRes = await fetch(request);
        if (networkRes.ok) cache.put(request, networkRes.clone());
        return networkRes;
      }),
    );
    return;
  }

  // App shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(
        async () => (await caches.match('/index.html')) || caches.match('/offline.html'),
      ),
    );
  }
});
