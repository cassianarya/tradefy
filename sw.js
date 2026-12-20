/* Tradefy service worker — network first, cache as fallback */
const CACHE = 'tradefy-v3';
const ASSETS = [
  './', 'index.html', 'admin.html', 'manifest.webmanifest',
  'assets/styles.css?v=3', 'assets/config.js?v=3', 'assets/api.js?v=3',
  'assets/feed.js?v=3', 'assets/core.js?v=3', 'assets/chart.js?v=3',
  'assets/app.js?v=3', 'assets/admin.js?v=3',
  'assets/icon.svg', 'assets/icon-maskable.svg'
];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).catch(() => {}));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.pathname.startsWith('/api/')) return; /* never cache the book */
  e.respondWith(
    fetch(e.request, { cache: 'no-store' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('index.html')))
  );
});
