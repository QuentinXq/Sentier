// Soleil et relief : position du soleil, horizon vu d'un point, ombres portées sur la carte, orientation des pentes.
'use strict';
const Soleil = (() => {
  const R = Math.PI / 180, TERRE = 6371000 / .87; // rayon corrigé de la réfraction
  // azimut (depuis le nord, sens des aiguilles) et hauteur du soleil, en degrés, pour un instant
  function astre(t, lat, lon) {
    const n = t / 864e5 - 10957.5, L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) * R, l = (L + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, e = (23.439 - 4e-7 * n) * R, asc = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l)), H = ((18.697374558 + 24.06570982441908 * n) % 24 * 15 + lon) * R - asc, a = lat * R;
    const h = Math.asin(Math.sin(a) * Math.sin(dec) + Math.cos(a) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(a) - Math.sin(a) * Math.cos(H)) / R; return { az: (az + 360) % 360, h: h / R };
  }
  /* ---------- relief : tuiles d'altitude, au grain voulu ---------- */
  const cache = new Map(), N = z => 2 ** z, X = (o, z) => (o + 180) / 360 * N(z), Y = (a, z) => (1 - Math.asinh(Math.tan(a * R)) / Math.PI) / 2 * N(z), LO = (x, z) => x / N(z) * 360 - 180, LA = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N(z)))) / R;
  async function charge(z, x, y) { const b = await createImageBitmap(await (await va(ADR.dem.replace('{z}', z).replace('{x}', x).replace('{y}', y))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data, o = new Float32Array(b.width * b.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768; return { o, w: b.width }; }
  function tuile(z, x, y) { const k = z + '/' + x + '/' + y; if (!cache.has(k)) { if (cache.size > 60) cache.delete(cache.keys().next().value); const p = charge(z, x, y); p.catch(() => cache.delete(k)); cache.set(k, p); } return cache.get(k); }
  async function pave(z, p, rayon) { const a = Calc.vers(p, rayon * 1.42, 315), b = Calc.vers(p, rayon * 1.42, 135), m = new Map(), l = []; for (let x = Math.floor(X(a[0], z)); x <= Math.floor(X(b[0], z)); x++) for (let y = Math.floor(Y(a[1], z)); y <= Math.floor(Y(b[1], z)); y++) l.push([x, y]); await Promise.all(l.map(async ([x, y]) => m.set(x + '/' + y, await tuile(z, x, y)))); return q => { const u = X(q[0], z), v = Y(q[1], z), i = Math.floor(u), j = Math.floor(v), t = m.get(i + '/' + j); if (!t) return null; const w = t.w, c = Calc.borne((u - i) * w - .5, 0, w - 1.001), d = Calc.borne((v - j) * w - .5, 0, w - 1.001), e = c | 0, f = d | 0, r = c - e, s = d - f, o = t.o; return (o[f * w + e] * (1 - r) + o[f * w + e + 1] * r) * (1 - s) + (o[(f + 1) * w + e] * (1 - r) + o[(f + 1) * w + e + 1] * r) * s; }; }
  // pente (degrés) et orientation : vers où elle regarde, 0 = nord
  const penteDe = (lit, p, d = 30) => { const [n, e, s, o] = [0, 90, 180, 270].map(a => lit(Calc.vers(p, d, a))); if ([n, e, s, o].some(v => v == null)) return null; const gx = (e - o) / (2 * d), gy = (n - s) / (2 * d); return { inc: Math.atan(Math.hypot(gx, gy)) / R, exp: (Math.atan2(-gx, -gy) / R + 360) % 360 }; };
  /* ---------- horizon : hauteur du relief dans chaque direction ---------- */
  const PAS = 3, vus = new Map();
  function horizon(p) {
    const k = p.map(v => v.toFixed(4)).join(); if (vus.has(k)) return vus.get(k); if (vus.size > 20) vus.delete(vus.keys().next().value);
    const f = (async () => { const pres = await pave(12, p, 3200), loin = await pave(10, p, 26000), z0 = pres(p), h = new Float32Array(360 / PAS).fill(-5); for (let i = 0; i < h.length; i++) { const a = i * PAS; for (let d = 60; d < 26000; d *= d < 3000 ? 1.1 : 1.05) { const z = (d < 3000 ? pres : loin)(Calc.vers(p, d, a)); if (z != null) h[i] = Math.max(h[i], Math.atan((z - z0 - d * d / (2 * TERRE)) / d) / R); } }
      return { z0, h, a: az => { const u = az / PAS, i = Math.floor(u) % h.length, j = (i + 1) % h.length; return h[i] + (h[j] - h[i]) * (u - Math.floor(u)); }, lit: pres, pente: penteDe(pres, p) }; })(); f.catch(() => vus.delete(k)); vus.set(k, f); return f;
  }
  // périodes de soleil direct d'une journée, relief compris : [[début, fin], …] en instants
  function periodes(H, p, jour) { const d0 = new Date(jour); d0.setHours(0, 0, 0, 0); const o = []; let a = null; for (let t = +d0; t <= +d0 + 864e5; t += 3e5) { const s = astre(t, p[1], p[0]), on = s.h > -.3 && s.h > H.a(s.az); if (on && a == null) a = t; if (!on && a != null) { o.push([a, t]); a = null; } } if (a != null) o.push([a, +d0 + 864e5]); return o.filter(x => x[1] - x[0] >= 6e5); }

  /* ---------- carte des ombres ---------- */
  const T = document.createElement('canvas'), G = 256; let g = null;
  async function grille(map) {
    const z = Math.round(Calc.borne(Math.floor(map.getZoom() + .4), 8, 12)), c = map.getCenter(), b = map.getBounds(), cx = X(c.lng, z), cy = Y(c.lat, z), lim = (v, m, d) => Calc.borne(v, m - d, m + d); // vue inclinée : on se limite au voisinage du centre
    const x0 = Math.floor(lim(X(b.getWest(), z), cx, 2) - .4), x1 = Math.floor(lim(X(b.getEast(), z), cx, 2) + .4), y0 = Math.floor(lim(Y(b.getNorth(), z), cy, 2.4) - .4), y1 = Math.floor(lim(Y(b.getSouth(), z), cy, 2.4) + .4), W = (x1 - x0 + 1) * G, H = (y1 - y0 + 1) * G, Z = new Float32Array(W * H).fill(0), l = [];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) l.push([x, y]); let n = 0; await Promise.all(l.map(async ([x, y]) => { try { const t = await tuile(z, x, y), f = t.w / G; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) Z[((y - y0) * G + j) * W + (x - x0) * G + i] = t.o[Math.floor((j + .5) * f) * t.w + Math.floor((i + .5) * f)]; n++; } catch (e) {} })); if (!n) throw new Error('relief');
    T.width = W; T.height = H; const lat = LA((y0 + y1 + 1) / 2, z); g = { z, W, H, Z, lat, lon: LO((x0 + x1 + 1) / 2, z), m: 40075016.7 * Math.cos(lat * R) / N(z) / G, S: new Float32Array(W * H), b: [LO(x0, z), LA(y1 + 1, z), LO(x1 + 1, z), LA(y0, z)] };
    return [[g.b[0], g.b[3]], [g.b[2], g.b[3]], [g.b[2], g.b[1]], [g.b[0], g.b[1]]];
  }
  // l'ombre avance d'une rangée à l'autre depuis le soleil : la plus haute crête derrière chaque point, abaissée selon la hauteur du soleil
  function ombres(t) {
    const { W, H, Z, S, m } = g, s = astre(t, g.lat, g.lon), I = new ImageData(W, H), D = new Uint32Array(I.data.buffer), NUIT = 0x8c4a2012; if (s.h <= .2) { D.fill(NUIT); return { I, s }; }
    const sx = Math.sin(s.az * R), sy = -Math.cos(s.az * R), tan = Math.tan(s.h * R), ch = Math.cos(s.h * R), sh = Math.sin(s.h * R), hor = Math.abs(sx) > Math.abs(sy), A = hor ? W : H, B = hor ? H : W, d = hor ? sx : sy, pas = Math.sign(d), der = (hor ? sy : sx) / Math.abs(d), baisse = m / Math.abs(d) * tan, at = hor ? (a, b) => b * W + a : (a, b) => a * W + b;
    for (let q = 0; q < A; q++) { const a = pas > 0 ? A - 1 - q : q, av = a + pas; for (let b = 0; b < B; b++) { const i = at(a, b); if (!q) { S[i] = -9999; continue; } const u = b + der, k = Math.floor(u), f = u - k; if (k < 0 || k + 1 >= B) { S[i] = -9999; continue; } const i0 = at(av, k), i1 = at(av, k + 1), v = Math.max(Z[i0], S[i0]) * (1 - f) + Math.max(Z[i1], S[i1]) * f; S[i] = v - baisse; } }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, gx = (Z[y * W + Math.min(W - 1, x + 1)] - Z[y * W + Math.max(0, x - 1)]) / (2 * m), gy = (Z[Math.min(H - 1, y + 1) * W + x] - Z[Math.max(0, y - 1) * W + x]) / (2 * m), c = (sh - ch * (gx * sx + gy * sy)) / Math.sqrt(1 + gx * gx + gy * gy); D[i] = c <= .02 || S[i] > Z[i] + 4 ? NUIT : (Math.round(18 + 70 * c) << 24 >>> 0) + 0x3cc4ff; }
    return { I, s };
  }
  function peint(t) { if (!g) return null; const { I, s } = ombres(t); T.getContext('2d').putImageData(I, 0, 0); return s; }
  const couvre = b => g && b.getWest() >= g.b[0] && b.getEast() <= g.b[2] && b.getSouth() >= g.b[1] && b.getNorth() <= g.b[3];
  // au soleil à cet endroit sur l'image affichée ?
  const auSoleil = p => { if (!g) return null; const x = Math.floor((X(p[0], g.z) - X(g.b[0], g.z)) * G), y = Math.floor((Y(p[1], g.z) - Y(g.b[3], g.z)) * G); if (x < 0 || y < 0 || x >= g.W || y >= g.H) return null; return T.getContext('2d').getImageData(x, y, 1, 1).data[0] > 128; };
  return { astre, horizon, periodes, penteDe, pave, grille, peint, couvre, auSoleil, ombres, toile: T, get g() { return g; } };
})();
