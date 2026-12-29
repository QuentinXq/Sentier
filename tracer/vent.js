// Vent animé : des flèches qui coulent dans le sens du vent, plus vite quand il est plus fort. Les positions sont géographiques : rien ne bave quand la carte bouge.
'use strict';
const Vent = (() => {
  const map = Carte.map, N = 13, PAS = 65; let cv = null, cx = null, champ = null, P = [], raf = 0, der = 0, jeton = 0, lit = null, tM = 0, cam = 0; const vire = () => { cam++; };
  const mx = lo => (lo + 180) / 360, my = la => .5 - Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)) / (2 * Math.PI), lo = x => x * 360 - 180, la = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180 / Math.PI;
  const calme = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  function vue() { const b = map.getBounds(), x0 = mx(b.getWest()), x1 = mx(b.getEast()), y0 = my(Math.min(85, b.getNorth())), y1 = my(Math.max(-85, b.getSouth())), a = (x1 - x0) * .12, c = (y1 - y0) * .12; return [x0 - a, y0 - c, x1 + a, y1 + c]; }
  // relevé du vent sur une grille qui couvre la vue ; l'ancien champ reste en place jusqu'à la fin du calcul
  async function releve() {
    const j = ++jeton, f = lit, [x0, y0, x1, y1] = vue(), W = 22, H = Math.max(12, Math.min(40, Math.round(W * (y1 - y0) / (x1 - x0)))), u = new Float32Array(W * H).fill(NaN), v = new Float32Array(W * H).fill(NaN); let t = performance.now();
    for (let r = 0; r < H; r++) { await Promise.all(Array.from({ length: W }, async (_, c) => { const q = await f(la(y0 + (y1 - y0) * r / (H - 1)), lo(x0 + (x1 - x0) * c / (W - 1))); if (!q || !isFinite(q.value) || q.direction == null) return; const d = q.direction * Math.PI / 180; u[r * W + c] = -q.value * Math.sin(d); v[r * W + c] = q.value * Math.cos(d); })); if (j !== jeton) return; if (performance.now() - t > 8) { await new Promise(k => setTimeout(k)); t = performance.now(); if (j !== jeton) return; } }
    champ = { x0, y0, x1, y1, W, H, u, v };
  }
  function en(x, y) { const c = champ, a = (x - c.x0) / (c.x1 - c.x0) * (c.W - 1), b = (y - c.y0) / (c.y1 - c.y0) * (c.H - 1); if (!(a >= 0 && b >= 0 && a < c.W - 1 && b < c.H - 1)) return null; const i = a | 0, k = b | 0, p = a - i, q = b - k, n = k * c.W + i, m = z => (z[n] * (1 - p) + z[n + 1] * p) * (1 - q) + (z[n + c.W] * (1 - p) + z[n + c.W + 1] * p) * q, u = m(c.u), v = m(c.v); return isFinite(u) && isFinite(v) ? [u, v] : null; }
  function nait(p, b, neuf) { p.x = b[0] + Math.random() * (b[2] - b[0]); p.y = b[1] + Math.random() * (b[3] - b[1]); p.vie = 1800 + Math.random() * 2600; p.age = neuf ? Math.random() * p.vie * .7 : 0; p.t = [[p.x, p.y]]; p.h = 0; }
  // à plat, une simple transformation suffit ; incliné ou en relief, on demande à la carte
  function projette() { if (map.getPitch() > .5 || map.getTerrain()) return (x, y) => { const q = map.project([lo(x), la(y)]); return [q.x, q.y]; }; const c = map.getCenter(), X = mx(c.lng), Y = my(c.lat), e = 60 / (512 * 2 ** map.getZoom()), o = map.project(c), a = map.project([lo(X + e), c.lat]), b = map.project([c.lng, la(Y + e)]), ax = (a.x - o.x) / e, ay = (a.y - o.y) / e, bx = (b.x - o.x) / e, by = (b.y - o.y) / e; return (x, y) => [o.x + (x - X) * ax + (y - Y) * bx, o.y + (x - X) * ay + (y - Y) * by]; }
  function image(t) {
    raf = requestAnimationFrame(image); const dt = Math.min(50, t - der || 16); der = t; if (!champ) return; const w = cv.clientWidth, h = cv.clientHeight, r = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
    const relief = map.getPitch() > .5 || !!map.getTerrain(), nb = Math.round(Math.min(620, w * h / (relief ? 2600 : 950))), b = vue(), pr = projette(), monde = 512 * 2 ** map.getZoom(); while (P.length < nb) { const p = {}; nait(p, b, true); P.push(p); } P.length = nb;
    cx.setTransform(r, 0, 0, r, 0, 0); cx.clearRect(0, 0, w, h); if (relief && map.isMoving()) return; const L = [[], [], [], []], S = [[], [], [], []];
    for (const p of P) {
      p.age += dt; const f = p.age < p.vie && p.x > b[0] && p.x < b[2] && p.y > b[1] && p.y < b[3] ? en(p.x, p.y) : null; if (!f) { nait(p, b); continue; } const s = Math.hypot(f[0], f[1]); if (s < .2) { nait(p, b); continue; }
      const k = Math.min(150, 14 + 5.5 * s) * dt / 1000 / monde / s; p.x += f[0] * k; p.y += f[1] * k; p.h += dt; if (p.h > PAS) { p.h = 0; p.t.push([p.x, p.y]); if (p.t.length > N) p.t.shift(); }
      const al = Math.min(1, p.age / 350, (p.vie - p.age) / 450) * Math.min(1, .45 + s / 9), q = p.t.map(z => !relief ? pr(z[0], z[1]) : z[3] === cam ? z[2] : (z[3] = cam, z[2] = pr(z[0], z[1]))); q.push(pr(p.x, p.y)); const n = q.length, e = q[n - 1], d = q[Math.max(0, n - 4)], g = Math.hypot(e[0] - d[0], e[1] - d[1]); if (g < 1.5) continue;
      for (let i = 1; i < n; i++) S[Math.max(0, Math.min(3, Math.floor(i / n * al * 4)))].push(q[i - 1], q[i]); const ux = (e[0] - d[0]) / g, uy = (e[1] - d[1]) / g, m = 4.5; L[Math.max(0, Math.min(3, Math.floor(al * 4)))].push([e[0] - m * ux - m * .75 * uy, e[1] - m * uy + m * .75 * ux], e, [e[0] - m * ux + m * .75 * uy, e[1] - m * uy - m * .75 * ux]);
    }
    cx.lineCap = cx.lineJoin = 'round'; cx.lineWidth = 1.7; const co = document.documentElement.dataset.theme === 'dark' ? '255,255,255' : '16,32,58';
    for (let i = 0; i < 4; i++) { cx.strokeStyle = `rgba(${co},${[.14, .34, .58, .85][i]})`; cx.beginPath(); for (let k = 0; k < S[i].length; k += 2) { cx.moveTo(S[i][k][0], S[i][k][1]); cx.lineTo(S[i][k + 1][0], S[i][k + 1][1]); } for (let k = 0; k < L[i].length; k += 3) { cx.moveTo(L[i][k][0], L[i][k][1]); cx.lineTo(L[i][k + 1][0], L[i][k + 1][1]); cx.lineTo(L[i][k + 2][0], L[i][k + 2][1]); } cx.stroke(); }
  }
  const bouge = () => { clearTimeout(tM); tM = setTimeout(() => lit && releve().catch(() => {}), 120); };
  function lance(f) { lit = f; if (!cv) { cv = document.createElement('canvas'); cv.id = 'vent'; cv.setAttribute('aria-hidden', 'true'); map.getCanvas().after(cv); cx = cv.getContext('2d'); map.on('moveend', bouge); map.on('move', vire); map.on('terrain', vire); map.on('idle', bouge); } if (!raf) { der = 0; raf = requestAnimationFrame(image); } return releve(); }
  function stop() { jeton++; lit = null; champ = null; P = []; cancelAnimationFrame(raf); raf = 0; clearTimeout(tM); if (cv) { map.off('moveend', bouge); map.off('move', vire); map.off('terrain', vire); map.off('idle', bouge); cv.remove(); cv = null; } }
  return { lance, stop, calme, get etat() { return { n: P.length, champ, p: P[0] }; } };
})();
