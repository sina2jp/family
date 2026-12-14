/* Contest Math service worker (6c3f1b9c44f0) */
const CACHE = 'pq-math-family-1227b0ea36bb';
const FILES = ["./","bank-2a1a9997bf-cx1.js","bank-2a1a9997bf-cx2.js","bank-2a1a9997bf-cx3.js","bank-f83e64706c-1.js","bank-f83e64706c-2.js","bank-f83e64706c-3.js","bank-f83e64706c-4.js","bank-meta.json","codex-pages-3a3b4bd73b.js","codex-widgets-a443035722.js","icons/apple-touch-icon.png","icons/favicon-32.png","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png","index.html","kit/CREDITS.md","kit/fonts.css","kit/kit.js","kit/pack.js","kit/places/deku_tree_inside.js","kit/places/dodongo_cavern.js","kit/places/fire_temple.js","kit/places/forest_temple.js","kit/places/ganon_castle.js","kit/places/goron_city.js","kit/places/jabu_jabu.js","kit/places/kakariko.js","kit/places/kokiri.js","kit/places/lake_hylia.js","kit/places/lon_lon_ranch.js","kit/places/lost_woods.js","kit/places/map.js","kit/places/shadow_temple.js","kit/places/spirit_temple.js","kit/places/temple_of_time.js","kit/places/water_temple.js","kit/places/zoras_domain.js","manifest.webmanifest","pq-hold-tokens.js","pq-nosync.js","pq-prelude.js","pq-snapshot.js","pq-sync.js","rank-swaps.json"];
const NETWORK_FIRST = ['./', 'index.html', 'pq-prelude.js', 'pq-sync.js', 'pq-nosync.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('pq-math-family-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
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
