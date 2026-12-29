// Deux prévisions qui ne passent pas par Open-Meteo : MétéoSuisse (modèles fins des Alpes) et le service allemand DWD (Bright Sky).
// Elles s'ajoutent aux autres, et les remplacent si Open-Meteo ne répond pas. Trop loin ou trop différentes en altitude, elles sont écartées.
'use strict';
const Voies = (() => {
  const CH = 'MétéoSuisse (Alpes)', BS = 'DWD en direct', VIDE = 255, H = 36e5, PENTE = .0065;
  const neuve = n => { const s = {}; for (const k of ['t', 'r', 'mm', 'neige', 'v', 'raf', 'code', 'iso']) s[k] = Array(n).fill(null); return s; };
  const utc = x => x.heures.map(h => Date.parse(h + ':00Z') - x.dec * 1000);
  /* ---------- MétéoSuisse : blocs préparés par meteo/suisse.py ---------- */
  const RACINE = SITE ? 'https://raw.githubusercontent.com/QuentinXq/Sentier/suisse/' : (window.Natif ? 'sentier://localhost' : '') + '/_m/';
  let ind = null, tI = 0, enC = null; const blocs = new Map();
  async function index() {
    if (ind && Date.now() - tI < 6e5) return ind; if (enC) return enC;
    return enC = (async () => { try { const j = await (await va(RACINE + 'suisse.json', { ms: 9000, cache: 'no-store' })).json(); if (j.v !== 1) throw new Error('version'); for (const k in j.modeles) { const m = j.modeles[k]; m.deb = [0]; m.g = m.g || j.g; for (const n of m.n) m.deb.push(m.deb.at(-1) + n); } ind = j; tI = Date.now(); return j; } finally { enC = null; } })();
  }
  function bloc(m, i) {
    const cle = m.f + i; let p = blocs.get(cle); if (p) return p; const adr = SITE ? `${RACINE}${m.d}/${i}` : `${RACINE}${m.f}/${m.deb[i]}-${m.deb[i + 1] - 1}`;
    p = va(adr, { ms: 9000 }).then(async r => new Uint8Array(await new Response((await r.blob()).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())); p.catch(() => blocs.delete(cle)); blocs.set(cle, p); while (blocs.size > 60) blocs.delete(blocs.keys().next().value); return p;
  }
  const car = h => q => (q / 254) ** 2 * h, LIT = { t: q => q * .4 - 50, mm: car(60), neige: car(15), v: q => q, raf: q => q, nu: q => q * .5, iso: q => q * 25, lpi: q => q * .5, plaf: q => q * 25 };
  // le point du modèle le plus proche en altitude parmi ses voisins : en montagne, la maille d'à côté peut être 500 m plus bas
  async function maille(m, p, z) { const g = m.g;
    const x = (p[0] - m.lon) / m.dx, y = (m.lat - p[1]) / m.dy, B = m.b, xi = Math.round(x), yi = Math.round(y); if (xi < 0 || yi < 0 || xi >= m.nx || yi >= m.ny) return null;
    const bx = xi / B | 0, by = yi / B | 0, d = await bloc(m, by * (m.nx / B) + bx), N = B * B, alt = k => d[2 * k] | d[2 * k + 1] << 8; if (d.length !== N * 2 + g.length * N * m.h) throw new Error('bloc'); let best = null;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const a = xi + i, b = yi + j; if (a < bx * B || a >= (bx + 1) * B || b < by * B || b >= (by + 1) * B) continue; const k = (b - by * B) * B + a - bx * B, km_ = Calc.dist(p, [m.lon + a * m.dx, m.lat - b * m.dy]) / 1000; if (km_ > 2.6) continue; const c = km_ * 60 + (z == null ? km_ * 1e4 : Math.abs(alt(k) - z)); if (!best || c < best.c) best = { c, k, alt: alt(k) }; }
    if (!best || z != null && Math.abs(best.alt - z) > 400) return null;
    const v = {}; g.forEach((n, w) => { let q = 0; const o = N * 2 + (w * N + best.k) * m.h; v[n] = Array.from({ length: m.h }, (_, h) => { q = q + d[o + h] & 255; return q === VIDE ? null : LIT[n](q); }); }); return { v, alt: best.alt };
  }
  // base des nuages sur les mailles voisines, vallées et crêtes : rend t → [{ alt, plaf, km }]
  async function voisins(p) {
    if (p[0] < 4.8 || p[0] > 16 || p[1] < 43.4 || p[1] > 48.2) return null; const j = await index(), L = [];
    for (const nom of ['ch1', 'ch2']) {
      const m = j.modeles[nom], g = m && m.g.indexOf('plaf'); if (!m || g < 0 || Date.now() / 1000 - m.ref > 30 * 3600) continue; const x = Math.round((p[0] - m.lon) / m.dx), y = Math.round((m.lat - p[1]) / m.dy), B = m.b, N = B * B; if (x < 0 || y < 0 || x >= m.nx || y >= m.ny) continue;
      const bx = x / B | 0, by = y / B | 0; let d; try { d = await bloc(m, by * (m.nx / B) + bx); } catch (e) { continue; } if (d.length !== N * 2 + m.g.length * N * m.h) continue; const M = [];
      for (let k = 0; k < N; k++) { const o = N * 2 + (g * N + k) * m.h, v = new Uint8Array(m.h); let q = 0; for (let h = 0; h < m.h; h++) v[h] = q = q + d[o + h] & 255; M.push({ v, alt: d[2 * k] | d[2 * k + 1] << 8, km: Calc.dist(p, [m.lon + (bx * B + k % B) * m.dx, m.lat - (by * B + (k / B | 0)) * m.dy]) / 1000 }); } L.push([m, M]);
    }
    return t => { for (const [m, M] of L) { const h = Math.round(t / H - m.ref / 3600); if (h >= 0 && h < m.h) return M.map(c => ({ alt: c.alt, km: c.km, plaf: c.v[h] === VIDE ? null : LIT.plaf(c.v[h]) })); } return null; };
  }
  const code = (mm, ne, nu, or) => or ? 95 : ne >= .1 ? 73 : mm >= .1 ? 63 : nu == null ? null : nu > 85 ? 3 : nu > 45 ? 2 : nu > 15 ? 1 : 0;
  async function suisse(x, { p, z }) {
    if (p[0] < 4.8 || p[0] > 16 || p[1] < 43.4 || p[1] > 48.2) return; const j = await index(), T = utc(x), s = neuve(T.length); let vu = false;
    // le plus fin en dernier : il remplace l'autre tant qu'il porte
    for (const nom of ['ch2', 'ch1']) {
      const m = j.modeles[nom]; if (!m || Date.now() / 1000 - m.ref > 30 * 3600) continue; let q; try { q = await maille(m, p, z); } catch (e) { continue; } if (!q) continue; const dz = z == null ? 0 : (q.alt - z) * PENTE, V = q.v;
      T.forEach((t, i) => { const h = Math.round(t / H - m.ref / 3600); if (h < 1 || h >= m.h || V.t[h] == null) return; vu = true; s.t[i] = V.t[h] + dz; s.mm[i] = V.mm[h]; s.neige[i] = V.neige[h]; s.v[i] = V.v[h]; s.raf[i] = V.raf[h]; s.iso[i] = V.iso[h]; s.code[i] = code(V.mm[h], V.neige[h], V.nu[h], V.lpi[h] >= 3); });
    }
    if (vu) x.src[CH] = s;
  }
  /* ---------- service météo allemand, par Bright Sky : des points choisis, pas une grille ---------- */
  const pres = new Map(), prev = new Map(), garde = (M, k, ms, f) => { const v = M.get(k); if (v && Date.now() - v.t < ms) return v.p; const o = { t: Date.now(), p: f() }; o.p.catch(() => { if (M.get(k) === o) M.delete(k); }); M.set(k, o); while (M.size > 40) M.delete(M.keys().next().value); return o.p; };
  const autour = p => garde(pres, p.map(v => v.toFixed(1)).join(), 6 * H, async () => { try { return (await (await va('https://api.brightsky.dev/sources?' + params({ lat: p[1].toFixed(1), lon: p[0].toFixed(1), max_dist: 25000 }), { ms: 9000 })).json()).sources.filter(s => s.observation_type === 'forecast'); } catch (e) { if (e.statut === 404) return []; throw e; } });
  const choisit = (l, p, z) => l.map(s => ({ s, d: Calc.dist(p, [s.lon, s.lat]) / 1000, e: z == null ? 0 : Math.abs(s.height - z) })).filter(o => z == null ? o.d <= 4 : o.d <= 15 && o.e <= 250).sort((a, b) => a.d + a.e / 25 - b.d - b.e / 25)[0];
  const CIELB = { dry: null, fog: 45, rain: 63, sleet: 67, snow: 73, hail: 96, thunderstorm: 95 };
  async function allemand(x, { p, z }) {
    const c = choisit(await autour(p), p, z); if (!c) return; const T = utc(x), iso = t => new Date(t).toISOString().slice(0, 19) + '+00:00', dz = z == null ? 0 : (c.s.height - z) * PENTE;
    const l = await garde(prev, [c.s.id, T[0], T.at(-1)].join(), H / 2, async () => (await (await va('https://api.brightsky.dev/weather?' + params({ source_id: c.s.id, date: iso(T[0]), last_date: iso(T.at(-1) + H) }), { ms: 9000 })).json()).weather), ix = new Map(T.map((t, i) => [t, i])), s = neuve(T.length);
    for (const w of l) { const i = ix.get(Date.parse(w.timestamp)); if (i == null || w.temperature == null) continue; s.t[i] = w.temperature + dz; s.mm[i] = w.precipitation; s.v[i] = w.wind_speed; s.raf[i] = w.wind_gust_speed; s.neige[i] = w.condition === 'snow' ? (w.precipitation || 0) * .7 : w.precipitation == null ? null : 0; s.code[i] = CIELB[w.condition] ?? code(0, 0, w.cloud_cover); }
    if (s.t.some(v => v != null)) x.src[BS] = s;
  }
  const ajoute = (x, pt) => Promise.all([suisse(x, pt).catch(() => {}), allemand(x, pt).catch(() => {})]);
  return { ajoute, voisins, suisse, allemand, index, choisit, autour, NOMS: new Set([CH, BS]), CH, BS };
})();
