/* Tradefy service worker — network first, cache as fallback, works offline */
const CACHE = 'tradefy-v2';
const ASSETS = [
  './', 'index.html', 'admin.html', 'manifest.webmanifest',
  'assets/styles.css', 'assets/config.js', 'assets/api.js', 'assets/feed.js',
  'assets/core.js', 'assets/chart.js', 'assets/app.js', 'assets/admin.js',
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
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('index.html')))
  );
});
