/* M.S — شرائح الذاكرة: service worker (أوفلاين) */
const CACHE = 'chips-v2';
const SHELL = [
  './', 'index.html', 'style.css', 'app.js', 'ocr.js',
  'omar.js', 'merged.js', 'omar.json', 'merged.json',
  'manifest.json', 'icon-192.png', 'icon-512.png',
  'cairo-arabic.woff2', 'cairo-latin.woff2', 'plexmono.woff2',
  'tesseract.min.js', 'worker.min.js'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => {
      if (hit) {
        fetch(req).then(res => { if (res && res.status === 200) caches.open(CACHE).then(c => c.put(req, res.clone())).catch(() => {}); }).catch(() => {});
        return hit;
      }
      return fetch(req).then(res => {
        if (res && res.status === 200) { const cl = res.clone(); caches.open(CACHE).then(c => c.put(req, cl)).catch(() => {}); }
        return res;
      }).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : Response.error()));
    })
  );
});
