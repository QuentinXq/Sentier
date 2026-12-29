// Chemin calculé sur l'appareil, à partir des sentiers déjà dessinés sur la carte : immédiat, et possible sans réseau là où la carte est téléchargée.
// C'est un premier résultat : le calcul complet (BRouter), qui connaît la difficulté des sentiers, le confirme ou le remplace ensuite.
'use strict';
const Rapide = (() => {
  const Z = 14, E = 4096, N = 2 ** Z, K = 2 ** 26, MAXT = 90;
  const xy = p => { const s = Math.sin(p[1] * Math.PI / 180); return [(p[0] + 180) / 360 * N * E, (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N * E]; }, ll = (x, y) => [+(x / N / E * 360 - 180).toFixed(6), +(Math.atan(Math.sinh(Math.PI * (1 - 2 * y / N / E))) * 180 / Math.PI).toFixed(6)];
  // coût au mètre selon le genre de voie, réglé pour choisir les mêmes chemins que le calcul complet (essais/rapide.mjs) ; absent : interdit à pied
  const COUT = { path: 1, track: 1.2, footway: 1.02, pedestrian: 1.05, steps: 1.1, bridleway: 1.03, cycleway: 1.12, minor: 1.5, service: 1.15, busway: 2, tertiary: 2.2, secondary: 2.4, primary: 3, raceway: 3 }, SENTIER = new Set(['path', 'track', 'footway', 'bridleway', 'steps']);
  /* ---------- lecture d'une tuile : la couche des voies seulement ---------- */
  function lit(buf) {
    const u = new Uint8Array(buf), D = new TextDecoder(); let p = 0; const v = () => { let r = 0, m = 1, b; do { b = u[p++]; r += (b & 127) * m; m *= 128; } while (b > 127); return r; }, saute = t => { if (t === 0) v(); else if (t === 1) p += 8; else if (t === 2) { const n = v(); p += n; } else if (t === 5) p += 4; else throw new Error('tuile'); }, texte = () => { const n = v(), s = D.decode(u.subarray(p, p + n)); p += n; return s; }, o = [];
    while (p < u.length) {
      const k = v(); if (k !== 26) { saute(k & 7); continue; } const n = v(), fin = p + n; let nom = '', et = E; const cles = [], vals = [], fe = []; const deb = p;
      while (p < fin) { const c = v(), f = c >> 3; if (f === 1) { nom = texte(); if (nom !== 'transportation') break; } else if (f === 2) { const m = v(); fe.push([p, p + m]); p += m; } else if (f === 3) cles.push(texte()); else if (f === 4) { const m = v(), z = p + m; let x = null; while (p < z) { const q = v(); if (q >> 3 === 1) x = texte(); else if (q >> 3 > 3 && (q & 7) === 0) x = v(); else saute(q & 7); } vals.push(x); } else if (f === 5) et = v(); else saute(c & 7); }
      p = fin; if (nom !== 'transportation' || deb < 0) continue;
      for (const [a, z] of fe) {
        p = a; let type = 0, tg = null, g = null; while (p < z) { const c = v(), f = c >> 3; if (f === 3) type = v(); else if (f === 2 || f === 4) { const m = v(); if (f === 2) tg = [p, p + m]; else g = [p, p + m]; p += m; } else saute(c & 7); } if (type !== 2 || !g) continue;
        const A = {}; if (tg) { p = tg[0]; while (p < tg[1]) { const i = v(), j = v(); A[cles[i]] = vals[j]; } } const cl = A.class === 'path' ? COUT[A.subclass] ? A.subclass : 'path' : A.class, w = COUT[cl]; if (!w || A.foot === 'no' || A.foot === 'private' || A.access === 'no' && !/yes|designated|permissive/.test(A.foot)) continue;
        p = g[0]; let x = 0, y = 0, l = null; const e = E / et; while (p < g[1]) { const c = v(), n = c >> 3; if ((c & 7) === 7) continue; for (let i = 0; i < n; i++) { const dx = v(), dy = v(); x += dx % 2 ? -(dx + 1) / 2 : dx / 2; y += dy % 2 ? -(dy + 1) / 2 : dy / 2; if ((c & 7) === 1) { l = []; o.push({ l, w, s: SENTIER.has(cl) ? 1 : 0 }); } l.push([x * e, y * e]); } }
      }
      p = fin;
    }
    return o;
  }
  // une ligne coupée net au bord de la tuile : la suite se trouve dans la tuile voisine
  function coupe(l) {
    const o = []; let c = null; for (let i = 1; i < l.length; i++) { const [x0, y0] = l[i - 1], [x1, y1] = l[i], dx = x1 - x0, dy = y1 - y0; let a = 0, b = 1, ok = true; for (const [q, r] of [[-dx, x0], [dx, E - x0], [-dy, y0], [dy, E - y0]]) { if (!q) { if (r < 0) ok = false; } else { const t = r / q; if (q < 0) a = Math.max(a, t); else b = Math.min(b, t); } } if (!ok || a >= b) { c = null; continue; } if (!c || a > 0) o.push(c = [[x0 + a * dx, y0 + a * dy]]); c.push([x0 + b * dx, y0 + b * dy]); if (b < 1) c = null; } return o;
  }
  const tuiles = new Map(); let gab = null;
  async function adresse() { if (gab) return gab; const s = Carte.map.getSource('monde'), t = s && s.tiles && s.tiles[0]; return gab = t || (await (await va(Fond.PLANETE)).json()).tiles[0]; }
  function tuile(x, y) {
    const k = x + '/' + y; if (tuiles.has(k)) { const p = tuiles.get(k); tuiles.delete(k); tuiles.set(k, p); return p; }
    const p = (async () => { const u = (await adresse()).replace('{z}', Z).replace('{x}', x).replace('{y}', y); let r; try { r = await va(u, { ms: 8000 }); } catch (e) { if (e.statut === 404 || e.statut === 204) return []; throw e; } return lit(await r.arrayBuffer()).flatMap(f => coupe(f.l).map(l => ({ w: f.w, s: f.s, l: l.map(q => [Math.round(q[0]) + x * E, Math.round(q[1]) + y * E]) }))); })();
    p.catch(() => tuiles.delete(k)); tuiles.set(k, p); while (tuiles.size > 220) tuiles.delete(tuiles.keys().next().value); return p;
  }
  /* ---------- réseau ---------- */
  // nœuds aux sommets des lignes ; un bout de ligne qui touche presque une autre voie y est rattaché
  function reseau(L) {
    const id = new Map(), X = [], Y = [], A = [], C = 64, G = new Map(), noeud = (x, y) => { const k = x * K + y; let n = id.get(k); if (n == null) { n = X.length; id.set(k, n); X.push(x); Y.push(y); A.push([]); } return n; }, S = [], bouts = new Set();
    const lie = (a, b, w, s) => { if (a === b) return; const d = Math.hypot(X[a] - X[b], Y[a] - Y[b]); A[a].push(b, d * w, s); A[b].push(a, d * w, s); };
    for (const f of L) { let p = -1; f.l.forEach((q, i) => { const n = noeud(q[0], q[1]); if (p >= 0 && p !== n) S.push([p, n, f.w, f.s]); if (!i || i === f.l.length - 1) bouts.add(n); p = n; }); }
    S.forEach((s, i) => { const x0 = Math.min(X[s[0]], X[s[1]]) - 4 >> 6, x1 = Math.max(X[s[0]], X[s[1]]) + 4 >> 6, y0 = Math.min(Y[s[0]], Y[s[1]]) - 4 >> 6, y1 = Math.max(Y[s[0]], Y[s[1]]) + 4 >> 6; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x * K + y, g = G.get(k); g ? g.push(i) : G.set(k, [i]); } });
    const surS = (x, y, s) => { const ax = X[s[0]], ay = Y[s[0]], dx = X[s[1]] - ax, dy = Y[s[1]] - ay, t = Calc.borne(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return [Math.hypot(ax + t * dx - x, ay + t * dy - y), t]; }, coupes = new Map();
    for (const n of bouts) for (const i of G.get((X[n] >> 6) * K + (Y[n] >> 6)) || []) { const s = S[i]; if (s[0] === n || s[1] === n) continue; const [d, t] = surS(X[n], Y[n], s); if (d <= 3) { const c = coupes.get(i); c ? c.push([t, n]) : coupes.set(i, [[t, n]]); } }
    S.forEach((s, i) => { const c = coupes.get(i); if (!c) return lie(...s); let p = s[0]; for (const [, n] of c.sort((a, b) => a[0] - b[0])) { lie(p, n, s[2], s[3]); p = n; } lie(p, s[1], s[2], s[3]); });
    // accroche un point à la voie la plus proche
    function accroche(q, max) { const [x, y] = q; let m = null; for (let r = 0; r * C <= max + C; r++) { const cx = x >> 6, cy = y >> 6; for (let u = -r; u <= r; u++) for (let w = -r; w <= r; w++) if (Math.max(Math.abs(u), Math.abs(w)) === r) for (const i of G.get((cx + u) * K + cy + w) || []) { const [d, t] = surS(x, y, S[i]); if (d <= max && (!m || d < m.d)) m = { d, t, i }; } if (m && m.d < r * C) break; } if (!m) return null; const s = S[m.i], n = X.length; X.push(X[s[0]] + m.t * (X[s[1]] - X[s[0]])); Y.push(Y[s[0]] + m.t * (Y[s[1]] - Y[s[0]])); A.push([]); lie(n, s[0], s[2], s[3]); lie(n, s[1], s[2], s[3]); m.n = n; m.s = s; return m; }
    return { X, Y, A, S, accroche, lie };
  }
  function plusCourt(R, a, b) {
    const { X, Y, A } = R, n = X.length, G = new Float64Array(n).fill(Infinity), P = new Int32Array(n).fill(-1), Q = new Uint8Array(n), F = new Uint8Array(n), H = [], h = i => Math.hypot(X[i] - X[b], Y[i] - Y[b]);
    const met = (f, i) => { let k = H.length; H.push([f, i]); while (k) { const p = k - 1 >> 1; if (H[p][0] <= H[k][0]) break; [H[p], H[k]] = [H[k], H[p]]; k = p; } }, prend = () => { const r = H[0], d = H.pop(); if (H.length) { H[0] = d; let k = 0; for (;;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < H.length && H[c][0] < H[m][0]) m = c; if (m === k) break; [H[m], H[k]] = [H[k], H[m]]; k = m; } } return r; };
    G[a] = 0; met(h(a), a); while (H.length) { const [, i] = prend(); if (F[i]) continue; F[i] = 1; if (i === b) { const c = [], ch = []; for (let k = b; k >= 0; k = P[k]) { c.push(k); ch.push(Q[k]); } ch.at(-1); c.reverse(); ch.reverse(); if (ch.length > 1) ch[0] = ch[1]; return { c, ch, g: G[b] }; } const l = A[i]; for (let k = 0; k < l.length; k += 3) { const j = l[k], g = G[i] + l[k + 1]; if (g < G[j]) { G[j] = g; P[j] = i; Q[j] = l[k + 2]; met(g + h(j), j); } } } return null;
  }
  let dern = null;
  async function entre(a, b) {
    const d = Calc.dist(a, b); if (d < 8 || d > 14000) return null; const m = Math.max(700, d * .3), u = xy(a), v = xy(b), t = 40075017 * Math.cos(a[1] * Math.PI / 180) / N / E, r = m / t, T = q => Math.floor(q / E), x0 = T(Math.min(u[0], v[0]) - r), x1 = T(Math.max(u[0], v[0]) + r), y0 = T(Math.min(u[1], v[1]) - r), y1 = T(Math.max(u[1], v[1]) + r); if ((x1 - x0 + 1) * (y1 - y0 + 1) > MAXT) return null;
    const cle = [x0, x1, y0, y1].join(); let L = dern && dern.cle === cle ? dern.L : null; if (!L) { const l = []; for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) l.push(tuile(x, y)); const o = await Promise.allSettled(l); if (o.every(z => z.status === 'rejected')) throw new Error('carte absente'); L = o.flatMap(z => z.value || []); dern = { cle, L }; }
    const R = reseau(L), A = R.accroche(u, 300 / t), B = A && R.accroche(v, 300 / t); if (!A || !B) return null; if (A.i === B.i) R.lie(A.n, B.n, A.s[2], A.s[3]);
    const s = plusCourt(R, A.n, B.n); if (!s) return null; const c = s.c.map(i => ll(R.X[i], R.Y[i])); if (c.length < 2 || Calc.longueur(c) > d * 6 + 1500) return null; return { c, t: c.map(() => 0), ch: s.ch };
  }
  // les sentiers autour du départ sont lus d'avance : le premier tronçon n'attend pas
  function prepare(p) { const [x, y] = xy(p).map(v => Math.floor(v / E)); for (let u = -1; u < 2; u++) for (let w = -1; w < 2; w++) tuile(x + u, y + w).catch(() => {}); }
  return { entre, prepare, lit, oublie: () => { dern = null; } };
})();
