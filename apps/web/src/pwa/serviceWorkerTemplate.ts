/**
 * Template service worker Sela Tugas Web (PWA Offline Polish, Issue #15).
 *
 * Strategi:
 * - Precache app shell + aset hasil build (hash) saat `install`.
 * - Navigasi: network-first, jatuh ke `index.html` dari cache saat offline.
 * - Aset statis same-origin: cache-first lalu simpan salinan baru (runtime cache).
 * - Request lintas origin (mis. Supabase di M2) tidak pernah di-cache di sini.
 */
export function buildServiceWorkerSource(assets: string[], version: string): string {
  const assetList = JSON.stringify(assets, null, 2);
  return `/* Sela Tugas Web service worker — dihasilkan otomatis saat build. */
const CACHE_NAME = ${JSON.stringify(version)};
const PRECACHE_ASSETS = ${assetList};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const landingPath = new URL('kenalan/', self.registration.scope).pathname;
  // The landing page is served directly, outside the offline app shell.
  if (url.pathname === landingPath.slice(0, -1) || url.pathname.startsWith(landingPath)) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() =>
          caches.match('./index.html').then((cached) => cached || caches.match('./'))
        )
    );
    return;
  }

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
`;
}
