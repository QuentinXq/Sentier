// Radar de pluie : relit les images de RainViewer, retrouve l'intensité mesurée et la peint avec les couleurs de la prévision.
'use strict';
const Radar = (() => {
  // table officielle « Universal Blue » de RainViewer, de −10 à 65 dBZ : une couleur (rvba) par décibel
  const T = '6361591466635a1969665c1e6c685d246f6b5f29726e612e75706234787364397c75653e7f786744827b6949857d6a4e88806c548b826d598e856f5e928871649e93756eaa9e7978b6a97e82c2b4828ccec08796d2c48ba0d6c88faadacc93b4ded097be88ddeeff6cd1ebff51c5e8ff36bae5ff1baee2ff00a3e0ff009ad5ff0091caff0088bfff007fb4ff0077aaff0070a3ff00699cff006295ff005b8eff005588ff005180ff004e78ff004a70ff004768ffffee00ffffe000ffffd200ffffc500ffffb700ffffaa00ffff9f00ffff9500ffff8b00ffff8100ffff4400fff23600ffe62800ffd91b00ffcd0d00ffc10000ffa80000ff8f0000ff760000ff5d0000ffffaaffffff9fffffff95ffffff8bffffff81ffffff77ffffff6cffffff62ffffff58ffffff4effffffffffff';
  const DE = -10, C = new Map(), RVB = []; for (let i = 0; i < T.length / 8; i++) { const n = parseInt(T.slice(i * 8, i * 8 + 6), 16); if (!C.has(n)) C.set(n, i + 1); RVB.push([n >> 16, n >> 8 & 255, n & 255]); }
  // réflectivité en pluie : formule de Marshall et Palmer, Z = 200 R^1,6
  const MM = Float32Array.from({ length: T.length / 8 + 1 }, (_, i) => i ? (10 ** ((DE + i - 1) / 10) / 200) ** (1 / 1.6) : 0);
  const Z = 7, VIEUX = 45 * 6e4, cache = new Map(); let L = null, tL = 0;
  async function liste() { if (L && Date.now() - tL < 6e4) return L; const j = await (await va('https://api.rainviewer.com/public/weather-maps.json')).json(), p = j.radar.past.map(x => ({ t: x.time * 1000, u: j.host + x.path })); if (!p.length || Date.now() - p.at(-1).t > VIEUX) throw new Error('radar ancien'); tL = Date.now(); return L = p; }
  async function pixels(b) { try { return await pngBrut(b); } catch (e) { const i = await createImageBitmap(b), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, n: 4 }; } }
  // une image en rangs de la table : 0 sans écho. Des couleurs inconnues en nombre : la table a changé, on ne devine pas
  function lis(u, x, y, z) {
    const k = `${u}/512/${z}/${x}/${y}/2/0_0.png`; let p = cache.get(k); if (p) { cache.delete(k); cache.set(k, p); return p; }
    p = va(k).then(r => r.blob()).then(pixels).then(({ d, w, h, n }) => {
      const o = new Uint8Array(w * h); let vus = 0, faux = 0; const autre = new Map(); for (let i = 0, q = 0; i < o.length; i++, q += n) { if (n === 4 && !d[q + 3]) continue; const c = d[q] << 16 | d[q + 1] << 8 | d[q + 2]; vus++; let v = C.get(c); if (!v) { v = autre.get(c); if (!v) { let m = 1e9; RVB.forEach((e, a) => { const s = (e[0] - d[q]) ** 2 + (e[1] - d[q + 1]) ** 2 + (e[2] - d[q + 2]) ** 2; if (s < m) { m = s; v = a + 1; } }); if (m > 300) v = -v; autre.set(c, v); } if (v < 0) { faux++; v = -v; } } o[i] = v; }
      if (faux > 20 && faux > vus * .05) throw new Error('couleurs du radar inconnues'); return { d: o, w, h };
    }); p.catch(() => cache.delete(k)); cache.set(k, p); while (cache.size > 120) cache.delete(cache.keys().next().value); return p;
  }
  // la même échelle que la carte de prévision affichée
  let pal = null; function echelle(s) { const c = s.colors, b = s.type === 'rgba' ? c.map((_, i) => s.min + (s.max - s.min) * i / (c.length - 1)) : s.breakpoints, net = s.type === 'breakpoint'; pal = new Uint8ClampedArray(MM.length * 4); MM.forEach((v, i) => { if (!i) return; let a = 0; while (a < b.length - 1 && v >= b[a + 1]) a++; const e = c[a], f = c[Math.min(a + 1, c.length - 1)], r = net || a >= b.length - 1 ? 0 : Math.max(0, Math.min(1, (v - b[a]) / (b[a + 1] - b[a]))); for (let q = 0; q < 4; q++) pal[i * 4 + q] = ((e[q] ?? 1) + ((f[q] ?? 1) - (e[q] ?? 1)) * r) * (q === 3 ? 255 : 1); }); }
  maplibregl.addProtocol('radar', async p => { const [, u, z, x, y] = /^radar:\/\/(.+)\/(\d+)\/(\d+)\/(\d+)$/.exec(p.url), k = await lis('https://' + u, +x, +y, +z), im = new ImageData(k.w, k.h), D = new Uint32Array(im.data.buffer), P = new Uint32Array(pal.buffer); for (let i = 0; i < D.length; i++) D[i] = P[k.d[i]]; return { data: await createImageBitmap(im) }; });
  // intensité mesurée en un point, en mm/h
  async function valeur(u, p) { const n = 2 ** Z, X = (p[0] + 180) / 360 * n, Y = (1 - Math.asinh(Math.tan(p[1] * Math.PI / 180)) / Math.PI) / 2 * n, k = await lis(u, Math.floor(X), Math.floor(Y), Z); return MM[k.d[Math.floor((Y % 1) * k.h) * k.w + Math.floor((X % 1) * k.w)]]; }
  const source = u => ({ type: 'raster', tiles: [u.replace('https://', 'radar://') + '/{z}/{x}/{y}'], tileSize: 512, maxzoom: Z, attribution: '<a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a>' });
  return { liste, valeur, source, echelle, MM };
})();
