// Satellite météo : ce que Meteosat voit vraiment, nuages et éclairs, en direct et dans le passé (EUMETSAT, service EUMETView).
// Leur serveur remplace sans le dire une heure absente par la plus proche : on lit donc d'abord les heures disponibles, et on n'en sort jamais.
'use strict';
const Meteosat = (() => {
  const W = 'https://view.eumetsat.int/geoserver/', C = { nu: ['mtg_fd', 'rgb_geocolour', 10, 'image/jpeg'], ec: ['mtg_fd', 'li_afa', 5, 'image/png'] }, MIN = 6e4, R = 6378137, H = 36e5;
  const X = lo => lo * Math.PI / 180 * R, Y = la => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) * R, iso = t => new Date(t).toISOString().slice(0, 19) + 'Z';
  // première et dernière heure de chaque produit, relues toutes les deux minutes
  const lus = {}; function heures(c) {
    const m = lus[c]; if (m && Date.now() - m.t < 2 * MIN) return m.p; const [e, n] = C[c], o = { t: Date.now(), p: va(`${W}${e}/${n}/wms?` + params({ service: 'WMS', version: '1.3.0', request: 'GetCapabilities' }), { ms: 15000 }).then(r => r.text()).then(x => { const d = /<Dimension name="time"[^>]*>([^<]+)</.exec(x), [a, b] = d ? d[1].trim().split('/').map(Date.parse) : []; if (!a || !b) throw new Error('heures illisibles'); return { a, b }; }) };
    o.p.catch(() => { if (lus[c] === o) delete lus[c]; }); return (lus[c] = o).p;
  }
  // heures à montrer : les trois dernières heures, ou une journée entière du passé
  async function temps(mode, jour) {
    const c = mode === 'ec' ? 'ec' : 'nu', P = C[c][2] * MIN, { a, b } = await heures(c); let d = b - 3 * H, f = b; if (jour) { d = +deISO(jour); f = Math.min(b, +new Date(new Date(d).setHours(23, 59))); d = Math.max(a, d); }
    const l = []; for (let t = Math.ceil(d / P) * P; t <= f; t += P) l.push(t); if (!l.length) throw new Error('vide'); return l;
  }
  /* ---------- images : une seule par couche, un peu plus large que l'écran ---------- */
  let vue = null; const images = new Map(); let encours = 0; const file = [];
  const tour = () => { while (encours < 6 && file.length) { encours++; file.shift()(); } }, place = f => new Promise((ok, ko) => { file.push(() => f().then(ok, ko).finally(() => { encours--; tour(); })); tour(); });
  function cadre(map) {
    const b = map.getBounds(), z = map.getZoom(), mx = (b.getEast() - b.getWest()) * .25, my = (b.getNorth() - b.getSouth()) * .25, o = Math.max(-60, b.getWest() - mx), e = Math.min(60, b.getEast() + mx), s = Math.max(-60, b.getSouth() - my), n = Math.min(72, b.getNorth() + my); if (e <= o || n <= s) throw new Error('zone');
    // inutile de demander plus fin que le satellite : 700 m par point environ
    const l = X(e) - X(o), h = Y(n) - Y(s), k = Math.max(700, Math.max(l, h) / 1100), w = Math.max(16, Math.round(l / k)), g = Math.max(16, Math.round(h / k)); return vue = { o, e, s, n, z, w, h: g, cle: [o, s, e, n].map(v => v.toFixed(3)).join() };
  }
  const couvre = map => { if (!vue) return false; const b = map.getBounds(); return (b.getWest() >= vue.o || vue.o <= -60) && (b.getEast() <= vue.e || vue.e >= 60) && (b.getSouth() >= vue.s || vue.s <= -60) && (b.getNorth() <= vue.n || vue.n >= 72) && Math.abs(map.getZoom() - vue.z) < 1.2; };
  function image(c, t) {
    const v = vue, k = c + t + v.cle; let p = images.get(k); if (p) { images.delete(k); images.set(k, p); return p; } const [e, n, , f] = C[c];
    p = place(async () => { const r = await va(W + 'wms?' + params({ service: 'WMS', version: '1.3.0', request: 'GetMap', layers: `${e}:${n}`, styles: '', crs: 'EPSG:3857', bbox: [X(v.o), Y(v.s), X(v.e), Y(v.n)].map(Math.round).join(), width: v.w, height: v.h, format: f, transparent: c === 'ec', time: iso(t) }), { ms: 25000 }), b = await r.blob(); if (!/^image/.test(b.type)) throw new Error('image'); return URL.createObjectURL(b); });
    p.catch(() => images.delete(k)); images.set(k, p); while (images.size > 90) { const [q, u] = images.entries().next().value; images.delete(q); u.then(x => setTimeout(() => URL.revokeObjectURL(x), 5000)).catch(() => {}); } return p;
  }
  // vite : pendant le défilement, une seule image d'éclairs par heure
  // éclairs : l'heure choisie et les précédentes, de plus en plus pâles
  const parts = (mode, t, vite) => vite ? [...(mode === 'ec' ? [] : [['nu', t, .9]]), ...(mode === 'nu' ? [] : [['ec', t, 1]])] : mode === 'ec' ? [['ec', t - 10 * MIN, .35], ['ec', t - 5 * MIN, .6], ['ec', t, 1]] : mode === 'nu' ? [['nu', t, .9]] : [['nu', t, .9], ['ec', t - 5 * MIN, .8], ['ec', t, 1]];
  // → { src, l, manque } ; les éclairs absents sont signalés, jamais tus
  async function couches(map, mode, t, vite) {
    if (!couvre(map)) cadre(map); const v = vue, E = mode === 'nu' ? null : await heures('ec').catch(() => null), P = parts(mode, t, vite).filter(([c, q]) => c !== 'ec' || E && q >= E.a && q <= E.b), r = await Promise.allSettled(P.map(([c, q]) => image(c, q))), src = {}, l = [], co = [[v.o, v.n], [v.e, v.n], [v.e, v.s], [v.o, v.s]];
    if (P.some(([c], i) => c === 'nu' && r[i].status === 'rejected') || !r.some(x => x.status === 'fulfilled')) throw new Error('image');
    r.forEach((x, i) => { if (x.status !== 'fulfilled') return; const id = 's' + i, [c, , op] = P[i]; src[id] = { type: 'image', url: x.value, coordinates: co }; l.push({ id, type: 'raster', source: id, paint: { 'raster-opacity': op, 'raster-fade-duration': 0, 'raster-resampling': c === 'ec' ? 'nearest' : 'linear' } }); });
    return { src, l, manque: mode !== 'nu' && P.filter(p => p[0] === 'ec').length !== r.filter((x, i) => P[i][0] === 'ec' && x.status === 'fulfilled').length || mode !== 'nu' && !P.some(p => p[0] === 'ec') };
  }
  const avance = (map, mode, l, vite) => { if (couvre(map)) for (const t of l) for (const [c, q] of parts(mode, t, vite)) image(c, q).catch(() => {}); };
  return { heures, temps, couches, avance, couvre, oublie: () => { file.length = 0; } };
})();
