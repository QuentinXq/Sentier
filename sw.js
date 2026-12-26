// Appli disponible sans réseau. Les cartes téléchargées sont servies depuis le téléphone, le reste passe par le réseau.
const V = 'sentier-appli-1', F = ['./', 'index.html', 'style.css', 'maplibre-gl.css', 'maplibre-gl.js', 'calc.js', 'base.js', 'services.js', 'carte.js', 'trace.js', 'coach.js', 'course.js', 'sortie.js', 'app.js', 'pays.json', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
const TUILES = /^(data\.geopf\.fr|wmts\.geo\.admin\.ch|www\.ign\.es|tiles\.mapterhorn\.com)$/;
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(F.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('sentier-appli-') && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) return e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
  if (TUILES.test(u.hostname)) e.respondWith(caches.open('sentier-cartes').then(c => c.match(e.request.url)).then(r => r || fetch(e.request)));
});
