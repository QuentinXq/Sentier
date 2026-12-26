// Appli disponible sans réseau. Les cartes téléchargées sont servies depuis le téléphone, le reste passe par le réseau.
const V = 'sentier-appli-3', F = ['./', 'index.html', 'style.css', 'maplibre-gl.css', 'maplibre-gl.js', 'maplibre-worker.js', 'maplibre-contour.js', 'fond.js', 'satellite.js', 'vues.jpg', 'calc.js', 'base.js', 'services.js', 'carte.js', 'trace.js', 'coach.js', 'course.js', 'sortie.js', 'app.js', 'pays.json', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
const TUILES = /^(tiles\.openfreemap\.org|tiles\.mapterhorn\.com)$/, PLANETE = 'https://tiles.openfreemap.org/planet';
const cle = u => u.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, '/planet/$1');
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sentier-appli-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) return e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
  // description de la carte : réseau d'abord, dernière version connue sinon
  if (e.request.url === PLANETE) return e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open('sentier-cartes').then(c => c.put(PLANETE, k))); } return r; }).catch(() => caches.open('sentier-cartes').then(c => c.match(PLANETE)).then(r => r || Response.error())));
  if (TUILES.test(u.hostname)) e.respondWith(caches.open('sentier-cartes').then(c => c.match(cle(e.request.url))).then(r => r || fetch(e.request)));
});
