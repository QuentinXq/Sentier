// Satellite météo : ce que Meteosat voit vraiment, nuages et éclairs, en direct et dans le passé (EUMETSAT, service EUMETView).
// Leur serveur remplace sans le dire une heure absente par la plus proche : on lit donc d'abord les heures disponibles, et on n'en sort jamais.
'use strict';
const Meteosat = (() => {
  const W = 'https://view.eumetsat.int/geoserver/', C = { nu: ['mtg_fd', 'rgb_geocolour', 10, 'image/jpeg'], ec: ['mtg_fd', 'li_afa', 5, 'image/png'], hr: ['mtg_fd', 'vis06_hrfi', 10, 'image/jpeg'] }, MIN = 6e4, R = 6378137, H = 36e5;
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
    // inutile de demander plus fin que le satellite : 700 m par point pour les couleurs, 350 m pour le canal fin de jour
    const l = X(e) - X(o), h = Y(n) - Y(s), B = Math.max(l, h), T = k => [Math.max(16, Math.round(l / k)), Math.max(16, Math.round(h / k))]; return vue = { o, e, s, n, z, t: { nu: T(Math.max(700, B / 1100)), ec: T(Math.max(700, B / 1100)), hr: T(Math.max(350, B / 1400)) }, fin: B / 1400 < 800, cle: [o, s, e, n].map(v => v.toFixed(3)).join() };
  }
  const couvre = map => { if (!vue) return false; const b = map.getBounds(); return (b.getWest() >= vue.o || vue.o <= -60) && (b.getEast() <= vue.e || vue.e >= 60) && (b.getSouth() >= vue.s || vue.s <= -60) && (b.getNorth() <= vue.n || vue.n >= 72) && Math.abs(map.getZoom() - vue.z) < 1.2; };
  // hauteur du soleil, en degrés : le canal fin ne voit rien sans lui
  const soleil = (t, lo, la) => { const j = t / 864e5 - 10957.5, D = Math.PI / 180, g = (357.529 + .98560028 * j) * D, q = 280.459 + .98564736 * j, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * D, ob = 23.439 * D, dc = Math.asin(Math.sin(ob) * Math.sin(L)), ra = Math.atan2(Math.cos(ob) * Math.sin(L), Math.cos(L)), H = (18.697374558 + 24.06570982441908 * j) * 15 * D + lo * D - ra; return Math.asin(Math.sin(la * D) * Math.sin(dc) + Math.cos(la * D) * Math.cos(dc) * Math.cos(H)) / D; };
  const jourIci = (v, t) => [v.o, (v.o + v.e) / 2, v.e].some(x => [v.s, (v.s + v.n) / 2, v.n].some(y => soleil(t, x, y) > 6));
  // les couleurs disent la teinte, le canal fin apporte le détail : on multiplie par ce qui dépasse de sa version floue
  const flous = new Set(), lit = async (u, w, h) => { const b = await createImageBitmap(await (await fetch(u)).blob()), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, w, h); return { c, x }; };
  async function affine(t, v) {
    const [w, h] = v.t.hr, co = await image('nu', t), k = t + v.cle; let F; try { F = await image('hr', t); } catch (e) { flous.add(k); return URL.createObjectURL(await (await fetch(co)).blob()); } flous.delete(k);
    const a = await lit(co, w, h), f = await lit(F, w, h), p = document.createElement('canvas'); p.width = Math.max(2, Math.round(w / 5)); p.height = Math.max(2, Math.round(h / 5)); const y = p.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(f.c, 0, 0, p.width, p.height);
    const V = f.x.getImageData(0, 0, w, h).data; f.x.drawImage(p, 0, 0, w, h); const M = f.x.getImageData(0, 0, w, h).data, I = a.x.getImageData(0, 0, w, h), D = I.data;
    for (let i = 0; i < D.length; i += 4) { const l = M[i], j = l <= 20 ? 0 : l >= 40 ? 1 : (l - 20) / 20; if (!j) continue; const r = 1 + (Math.max(.55, Math.min(1.7, (V[i] + 6) / (l + 6))) - 1) * j; D[i] *= r; D[i + 1] *= r; D[i + 2] *= r; }
    a.x.putImageData(I, 0, 0); return URL.createObjectURL(await new Promise((ok, ko) => a.c.toBlob(b => b ? ok(b) : ko(new Error('image')), 'image/jpeg', .92)));
  }
  function image(c, t) {
    const v = vue, k = c + t + v.cle; let p = images.get(k); if (p) { images.delete(k); images.set(k, p); return p; } if (c === 'fi') p = affine(t, v); else { const [e, n, , f] = C[c], [w, h] = v.t[c];
    p = place(async () => { const r = await va(W + 'wms?' + params({ service: 'WMS', version: '1.3.0', request: 'GetMap', layers: `${e}:${n}`, styles: '', crs: 'EPSG:3857', bbox: [X(v.o), Y(v.s), X(v.e), Y(v.n)].map(Math.round).join(), width: w, height: h, format: f, transparent: c === 'ec', time: iso(t) }), { ms: 25000 }), b = await r.blob(); if (!/^image/.test(b.type)) throw new Error('image'); return URL.createObjectURL(b); }); }
    p.catch(() => images.delete(k)); images.set(k, p); while (images.size > 90) { const [q, u] = images.entries().next().value; images.delete(q); u.then(x => setTimeout(() => URL.revokeObjectURL(x), 5000)).catch(() => {}); } return p;
  }
  // vite : pendant le défilement, une seule image d'éclairs par heure
  // éclairs : l'heure choisie et les précédentes, de plus en plus pâles
  const parts = (mode, t, vite) => vite ? [...(mode === 'ec' ? [] : [['nu', t, .9]]), ...(mode === 'nu' ? [] : [['ec', t, 1]])] : mode === 'ec' ? [['ec', t - 10 * MIN, .35], ['ec', t - 5 * MIN, .6], ['ec', t, 1]] : mode === 'nu' ? [['fi', t, .92]] : [['fi', t, .92], ['ec', t - 5 * MIN, .8], ['ec', t, 1]];
  // → { src, l, manque } ; les éclairs absents sont signalés, jamais tus
  async function couches(map, mode, t, vite) {
    if (!couvre(map)) cadre(map); const v = vue, E = mode === 'nu' ? null : await heures('ec').catch(() => null), H6 = mode !== 'ec' && !vite && v.fin && jourIci(v, t) ? await heures('hr').catch(() => null) : null, P = parts(mode, t, vite).map(([c, q, o]) => [c === 'fi' && !(H6 && q >= H6.a && q <= H6.b) ? 'nu' : c, q, o]).filter(([c, q]) => c !== 'ec' || E && q >= E.a && q <= E.b), r = await Promise.allSettled(P.map(([c, q]) => image(c, q))), src = {}, l = [], co = [[v.o, v.n], [v.e, v.n], [v.e, v.s], [v.o, v.s]];
    if (P.some(([c], i) => c !== 'ec' && r[i].status === 'rejected') || !r.some(x => x.status === 'fulfilled')) throw new Error('image');
    r.forEach((x, i) => { if (x.status !== 'fulfilled') return; const id = 's' + i, [c, , op] = P[i]; src[id] = { type: 'image', url: x.value, coordinates: co }; l.push({ id, type: 'raster', source: id, paint: { 'raster-opacity': op, 'raster-fade-duration': 0, 'raster-resampling': c === 'ec' ? 'nearest' : 'linear' } }); });
    return { src, l, flou: mode !== 'ec' && !vite && v.fin && jourIci(v, t) && (!P.some(p => p[0] === 'fi') || flous.has(t + v.cle)), manque: mode !== 'nu' && P.filter(p => p[0] === 'ec').length !== r.filter((x, i) => P[i][0] === 'ec' && x.status === 'fulfilled').length || mode !== 'nu' && !P.some(p => p[0] === 'ec') };
  }
  const avance = (map, mode, l, vite) => { if (couvre(map)) for (const t of l) for (const [c, q] of parts(mode, t, vite)) image(c, q).catch(() => {}); };
  return { soleil, heures, temps, couches, avance, couvre, oublie: () => { file.length = 0; } };
})();
