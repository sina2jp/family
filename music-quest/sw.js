/* music quest (family) service worker (9c99ee15d80c) */
const CACHE = 'pq-music-family-c0982055e874';
const FILES = ["./","README.md","app.css","app.js","art-1.js","art-2.js","family-wallet.js","icon-256.webp","index.html","kit.js","manifest.webmanifest","pq-hold-tokens.js","pq-nosync.js","pq-prelude.js","pq-snapshot.js","pq-sync.js"];
const NETWORK_FIRST = ['./', 'index.html', 'app.js', 'app.css', 'pq-prelude.js', 'pq-sync.js', 'pq-nosync.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pq-music-family-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  const rel = url.pathname.slice(self.registration.scope.replace(location.origin, '').length) || './';
  if (NETWORK_FIRST.includes(rel) || req.mode === 'navigate') {
    e.respondWith(fetch(req, { cache: 'no-store' }).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; }).catch(() => caches.match(req).then((r) => r || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })));
});
