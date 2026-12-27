// Appli disponible sans réseau. Une nouvelle version s'installe en attente : c'est le bouton de l'appli qui l'active.
const V = new URL(self.location).searchParams.get('v') || 'secours', NOM = 'sentier-v-' + V;
const F = ['./', 'index.html', 'style.css', 'maplibre-gl.css', 'maplibre-gl.js', 'maplibre-worker.js', 'maplibre-contour.js', 'fond.js', 'croise.js', 'satellite.js', 'vues.jpg', 'calc.js', 'base.js', 'services.js', 'carte.js', 'zones.js', 'trace.js', 'coach.js', 'course.js', 'sortie.js', 'bilan.js', 'prepa.js', 'lieu.js', 'forme.js', 'seance.js', 'securite.js', 'vent.js', 'graphe.js', 'cieux.js', 'modeles.js', 'etape.js', 'marche.js', 'decor.js', 'depart.js', 'partage.js', 'massifs.json', 'maj.js', 'app.js', 'pays.json', 'version.json', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
const TUILES = /^(tiles\.openfreemap\.org|tiles\.mapterhorn\.com|data\.geopf\.fr|wmts\.geo\.admin\.ch|www\.ign\.es|mapsneu\.wien\.gv\.at|geoportale\.agea\.gov\.it)$/, PLANETE = 'https://tiles.openfreemap.org/planet';
const cle = u => u.replace(/\/planet\/[^/]+\/(\d+\/\d+\/\d+\.pbf)$/, '/planet/$1');
self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(NOM); await Promise.all(F.map(async u => { const r = await fetch(u + '?v=' + V, { cache: 'reload' }); if (!r.ok) throw new Error(u); await c.put(u, r); }));
  // les premières versions n'avaient pas de bouton : on prend la main tout de suite
  if ((await caches.keys()).some(n => /^sentier-appli-\d+$/.test(n))) await self.skipWaiting();
})()));
self.addEventListener('message', e => { if (e.data === 'active') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => /^sentier-(appli|v)-/.test(n) && n !== NOM).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) { if (u.searchParams.has('n')) return; return e.respondWith(caches.open(NOM).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); }
  // description de la carte : réseau d'abord, dernière version connue sinon
  if (e.request.url === PLANETE) return e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open('sentier-cartes').then(c => c.put(PLANETE, k))); } return r; }).catch(() => caches.open('sentier-cartes').then(c => c.match(PLANETE)).then(r => r || Response.error())));
  if (TUILES.test(u.hostname)) e.respondWith(caches.open('sentier-cartes').then(c => c.match(cle(e.request.url))).then(r => r || fetch(e.request)));
});
