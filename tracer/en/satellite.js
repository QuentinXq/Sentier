// Vue satellite sans coutures : une image de toute la Terre (Sentinel-2), affinée de près par les photos aériennes de chaque pays,
// découpées à la frontière et fondues l'une dans l'autre avant d'arriver sur la carte.
'use strict';
const Satellite = (() => {
  const SRC = {
    FR: { url: () => ['https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}'], max: 19 },
    CH: { url: () => ['https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg'], max: 19 },
    ES: { url: () => ['https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}'], max: 19 },
    AT: { url: () => ['https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg'], max: 19 },
    // Italie : trois campagnes de vol, chacune couvrant une partie des régions
    IT: { url: () => [2024, 2023, 2022].map(a => `https://geoportale.agea.gov.it/image/rest/services/AgEA/Ortofoto_AgEA_${a}/ImageServer/WMTS/tile/1.0.0/AgEA_Ortofoto_AgEA_${a}/default/GoogleMapsCompatible/{z}/{y}/{x}`), max: 18, trous: true }
  };
  SRC.MC = SRC.FR; SRC.AD = SRC.ES;
  const T = 256, lonlat = (x, y, z) => { const n = 2 ** z; return [x / n * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI]; }, pix = (p, x, y, z) => { const n = 2 ** z, s = Math.sin(p[1] * Math.PI / 180); return [((p[0] + 180) / 360 * n - x) * T, ((.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n - y) * T]; };
  const toile = (t = T) => { const c = document.createElement('canvas'); c.width = c.height = t; return c; };
  let vide = null; const rien = async () => createImageBitmap(vide || (vide = toile(8)));
  async function image(gab, x, y, z, max, signal) {
    let k = Math.max(0, z - max), X, Y, r = null;
    // sans réseau, on se contente du niveau téléchargé le plus proche, agrandi
    for (const fin = navigator.onLine ? k : Math.min(z - 12, k + 6); k <= fin && !r; k++) { X = x >> k; Y = y >> k; try { r = await fetch(gab.replace('{z}', z - k).replace('{x}', X).replace('{y}', Y), { signal }); if (!r.ok) { const s = r.status; r = null; throw new Error('Response ' + s); } break; } catch (e) { if (k >= fin || e.name === 'AbortError') throw e; } }
    const b = await createImageBitmap(await r.blob()); if (!k) return b; const c = toile(), n = 2 ** k, s = b.width / n; c.getContext('2d').drawImage(b, (x - X * n) * s, (y - Y * n) * s, s, s, 0, 0, T, T); return c;
  }
  // les photos d'un pays, avec le blanc ou le noir de remplissage rendu transparent près des frontières
  const ordre = new Map();
  async function photo(pays, x, y, z, signal, bord) {
    const s = SRC[pays], urls = s.url(), zone = pays + (z > 8 ? (x >> (z - 8)) + '/' + (y >> (z - 8)) : ''), l = ordre.get(zone) || urls.map((_, i) => i), c = toile(), g = c.getContext('2d', { willReadFrequently: true }); let ok = false;
    for (const i of l) { let im; try { im = await image(urls[i], x, y, z, s.max, signal); } catch (e) { if (e.name === 'AbortError') throw e; continue; } g.globalCompositeOperation = 'destination-over'; g.drawImage(im, 0, 0, T, T); if (!s.trous) { ok = true; break; } const d = g.getImageData(0, 0, T, T).data; let v = 0; for (let k = 3; k < d.length; k += 64) if (d[k] < 250) v++; if (v * 64 < d.length * .97) { ok = true; if (l[0] !== i) ordre.set(zone, [i, ...l.filter(q => q !== i)]); } if (!v) break; }
    if (!ok) return null; if (bord) { g.globalCompositeOperation = 'source-over'; const d = g.getImageData(0, 0, T, T), a = d.data; for (let k = 0; k < a.length; k += 4) if (a[k] > 253 && a[k + 1] > 253 && a[k + 2] > 253 || a[k] + a[k + 1] + a[k + 2] < 4) a[k + 3] = 0; g.putImageData(d, 0, 0); } return c;
  }
  function voisins(x, y, z) { const vu = {}, n = 12; for (let i = -3; i <= n + 3; i++) for (let j = -3; j <= n + 3; j++) { const p = paysDe(lonlat(x + i / n, y + j / n, z)); vu[p] = (vu[p] || 0) + 1; } return vu; }
  // pays dont il faut les photos pour une tuile, avec une mémoire par grande case
  const memo = new Map(); function pays(x, y, z) { const k = Math.max(0, z - 11), c = (x >> k) + '/' + (y >> k); if (!memo.has(c)) memo.set(c, Object.keys(voisins(x >> k, y >> k, z - k))); const v = memo.get(c); return (v.length === 1 ? v : Object.keys(voisins(x, y, z))).filter(p => SRC[p]).sort().filter((p, i, a) => a.findIndex(q => SRC[q] === SRC[p]) === i); }
  async function tuile(x, y, z, signal) {
    await chargePays; if (!Pays) return rien();
    // loin des frontières, ce qui est presque toujours le cas : la photo telle quelle, sans tester les pays ni repasser par un dessin
    const g1 = Math.max(0, z - 11), cle = (x >> g1) + '/' + (y >> g1); if (g1 && !memo.has(cle)) memo.set(cle, Object.keys(voisins(x >> g1, y >> g1, 11))); const seul = g1 && memo.get(cle).length === 1 ? memo.get(cle)[0] : '', S1 = SRC[seul];
    if (S1 && !S1.trous) { try { const im = await image(S1.url()[0], x, y, z, S1.max, signal); return im instanceof ImageBitmap ? im : createImageBitmap(im); } catch (e) { if (e.name === 'AbortError') throw e; return rien(); } }
    const v = voisins(x, y, z), l = Object.keys(v).filter(p => SRC[p]).sort(); if (!l.length) return rien();
    if (l.length === 1 && Object.keys(v).length === 1) { const c = await photo(l[0], x, y, z, signal, false); return c ? createImageBitmap(c) : rien(); }
    const c = toile(), g = c.getContext('2d'), ims = await Promise.all(l.map(p => photo(p, x, y, z, signal, true).catch(e => { if (e.name === 'AbortError') throw e; return null; })));
    l.forEach((p, i) => { if (!ims[i]) return; const t = 32, m = toile(t), h = m.getContext('2d'), e = t / T; h.beginPath(); for (const po of Pays[p]) for (const a of po) { let dep = true; for (const q of a) { const [X, Y] = pix(q, x, y, z); dep ? h.moveTo(X * e, Y * e) : h.lineTo(X * e, Y * e); dep = false; } h.closePath(); } h.fill('evenodd'); h.lineWidth = Math.min(5, 1.5 + 30 * 2 ** (z - 16) * e * 4); h.lineJoin = 'round'; h.stroke();
      const o = toile(), k = o.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(ims[i], 0, 0); k.globalCompositeOperation = 'destination-in'; k.drawImage(m, 0, 0, T, T); g.drawImage(o, 0, 0); });
    return createImageBitmap(c);
  }
  maplibregl.addProtocol('photos', async ({ url }, ac) => { const [z, x, y] = url.replace('photos://', '').split('/').map(Number); return { data: await tuile(x, y, z, ac.signal) }; });
  const fin = (window.devicePixelRatio || 1) > 1.5;
  const sources = {
    terreSat: { type: 'raster', tiles: ['https://tiles.mapterhorn.com/imagery/{z}/{x}/{y}.webp'], tileSize: fin ? 256 : 512, maxzoom: 12, attribution: '<a href="https://mapterhorn.com/attribution">© Mapterhorn</a>, Copernicus Sentinel-2' },
    photos: { type: 'raster', tiles: ['photos://{z}/{x}/{y}'], tileSize: fin ? 160 : 256, minzoom: 12, maxzoom: 19, attribution: 'Photos © IGN, © swisstopo, PNOA CC-BY 4.0 scne.es, © AGEA, © basemap.at' }
  };
  const teinte = { 'raster-saturation': .12, 'raster-contrast': .06, 'raster-brightness-min': .02, 'raster-brightness-max': .97, 'raster-fade-duration': 250, 'raster-resampling': 'linear' };
  const couches = [{ id: 'sat-terre', type: 'raster', source: 'terreSat', layout: { visibility: 'none' }, paint: teinte }, { id: 'sat-photos', type: 'raster', source: 'photos', minzoom: 11.500, layout: { visibility: 'none' }, paint: { ...teinte, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 11.600, 0, 13, 1] } }];
  return { sources, couches, tuile, image, pays, SRC };
})();
