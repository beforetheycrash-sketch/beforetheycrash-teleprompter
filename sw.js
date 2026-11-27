/* Offline cache for Before They Crash Teleprompter.
   Bump CACHE when shipped files change so old copies drop out. */
const CACHE = 'btc-teleprompter-v2';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

function isHtmlRequest(request) {
  const url = new URL(request.url);
  const path = url.pathname;
  return request.mode === 'navigate' ||
    path.endsWith('/') ||
    path.endsWith('/index.html') ||
    request.destination === 'document';
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  // Network-first, especially for the HTML app shell. iOS Home Screen PWAs
  // cache aggressively, so HTML is fetched with cache: 'no-store'.
  const html = isHtmlRequest(request);
  const fetchRequest = html ? new Request(request, { cache: 'no-store' }) : request;

  event.respondWith(
    fetch(fetchRequest)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => cached || caches.match('./index.html'))
      )
  );
});
