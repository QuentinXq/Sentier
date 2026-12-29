// Neige au sol réellement vue par Sentinel-2 (Copernicus, produit officiel FSC), préparée par meteo/neige.py.
// Chaque point garde la dernière vue sans nuage, avec son jour. Vu enneigé ne dit ni l'épaisseur, ni la dureté.
'use strict';
const Enneige = (() => {
  const P = 1024, RACINE = SITE ? 'https://raw.githubusercontent.com/QuentinXq/Sentier/neige/' : (window.Natif ? 'sentier://localhost' : '') + '/_m/', TEINTE = [[176, 150, 104, 80], [150, 200, 246, 150], [104, 168, 236, 155], [66, 134, 220, 155], [28, 88, 188, 160]], NOM = ['sans neige', 'quelques plaques de neige', 'neige par endroits', 'neige presque partout', 'neige partout'], memo = new Map();
  const auj = () => Math.floor(Date.now() / 864e5), age = o => ((auj() - (o - 1) % 24) % 24 + 24) % 24, classe = o => Math.floor((o - 1) / 48), faible = o => Math.floor((o - 1) / 24) % 2 === 1;
  let I = null, cours = null;
  async function index() { if (I && Date.now() - I.q < 9e5) return I.j; if (cours) return cours; return cours = (async () => { try { const j = await (await va(RACINE + 'neige20.json', { cache: 'no-store' })).json(); if (j.v !== 1) throw new Error('version'); if (Date.now() - Date.parse(j.t) > 5 * 864e5) throw new Error('images anciennes'); if (I && I.j.f !== j.f) memo.clear(); I = { q: Date.now(), j }; return j; } finally { cours = null; } })(); }
  // un bloc de 1024 points, déplié en octets ; null hors des massifs suivis
  function bloc(j, z, x, y) {
    const k = `${z}/${x}/${y}`, r = j.b[k]; if (!r) return null; const m = memo.get(k); if (m) { memo.delete(k); memo.set(k, m); return m; }
    const p = (async () => { const b = await (await va(SITE ? `${RACINE}${z}-${x}-${y}.png?${j.f.slice(8, 20)}` : `${RACINE}${j.f}/${r[0]}-${r[0] + r[1] - 1}`, { ms: 25000 })).blob(), i = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = c.height = P; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, P, P).data, o = new Uint8Array(P * P); for (let q = 0; q < o.length; q++) o[q] = d[q * 4]; return o; })();
    p.catch(() => memo.delete(k)); memo.set(k, p); while (memo.size > 24) memo.delete(memo.keys().next().value); return p;
  }
  // tuiles de 256 points : le niveau 7 jusqu'au zoom 9, le niveau 10 ensuite
  async function tuile(z, x, y) {
    const j = await index(), N = z >= 10 ? 10 : 7, c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), im = g.createImageData(256, 256), e = 2 ** (N - z) * P / 256, X0 = x * 256 * e, Y0 = y * 256 * e, B = {}; const l = [];
    for (let a = Math.floor(X0 / P); a * P < X0 + 256 * e; a++) for (let b = Math.floor(Y0 / P); b * P < Y0 + 256 * e; b++) { const p = bloc(j, N, a, b); if (p) l.push(p.then(o => B[a + '/' + b] = o)); } if (!l.length) return createImageBitmap(c); await Promise.all(l);
    for (let v = 0; v < 256; v++) { const Y = Math.floor(Y0 + (v + .5) * e), b = Math.floor(Y / P); for (let u = 0; u < 256; u++) { const X = Math.floor(X0 + (u + .5) * e), a = Math.floor(X / P), o = B[a + '/' + b]; if (!o) continue; const q = o[(Y - b * P) * P + X - a * P]; if (!q) continue; const t = TEINTE[classe(q)], i = (v * 256 + u) * 4; im.data[i] = t[0]; im.data[i + 1] = t[1]; im.data[i + 2] = t[2]; im.data[i + 3] = t[3]; } }
    g.putImageData(im, 0, 0); return createImageBitmap(c);
  }
  maplibregl.addProtocol('neigesat', async ({ url }) => { const [z, x, y] = url.replace('neigesat://', '').split('/').map(Number); return { data: await tuile(z, x, y) }; });
  // { c : classe, age, faible } ; null si jamais vu depuis 16 jours, undefined hors des massifs suivis
  async function lit(p, j) { j = j || await index(); const n = 2 ** 10 * P, X = Math.floor((p[0] + 180) / 360 * n), Y = Math.floor((1 - Math.asinh(Math.tan(p[1] * Math.PI / 180)) / Math.PI) / 2 * n), b = bloc(j, 10, X >> 10, Y >> 10); if (!b) return undefined; const o = (await b)[(Y & 1023) * P + (X & 1023)]; return o ? { c: classe(o), age: age(o), faible: faible(o) } : null; }
  const il = a => a < 1 ? 'aujourd’hui' : a === 1 ? 'hier' : `il y a ${a} jours`;
  const dit = v => v === undefined ? 'Pas suivi ici : seulement les Alpes, les Pyrénées, la Corse, le Massif central, le Jura et les Vosges.' : !v ? 'Pas vu ici depuis au moins 16 jours : nuages, ou plan d’eau.' : `Vu ${il(v.age)} : ${NOM[v.c]}.${v.faible ? ' Mesure peu sûre (ombre ou forêt).' : ''}${v.age > 3 ? ' Il a pu neiger ou fondre depuis.' : ''}`;
  /* ---------- le long d'un tracé ---------- */
  const vus = new Map();
  async function long(pts) {
    const j = await index(), pas = Math.max(1, Math.floor(pts.length / 1500)), l = []; for (let i = 0; i < pts.length; i += pas) l.push([pts[i].d, pts[i].z, await lit(pts[i].p, j)]); const L = pts.at(-1).d, o = { tot: L, su: 0, enn: 0, flou: 0, vieux: 0, jeune: 99, bas: null, hors: l.every(x => x[2] === undefined) };
    l.forEach(([d, z, v], i) => { const s = (l[i + 1] ? l[i + 1][0] : L) - d; if (!v) return; o.su += s; if (v.faible) o.flou += s; o.jeune = Math.min(o.jeune, v.age); if (v.c >= 2) { o.enn += s; o.vieux = Math.max(o.vieux, v.age); if (o.bas == null || z < o.bas) o.bas = z; } else o.vieux = Math.max(o.vieux, v.age); }); return o;
  }
  function etat(T) { const q = T.prof.pts, k = T.id + Math.round(q.at(-1).d) + q[q.length >> 1].p.map(v => v.toFixed(4)), m = vus.get(k); if (m && Date.now() - m.t < (m.v === 'erreur' ? 6e4 : 18e5)) return m.v; if (!navigator.onLine) return m && typeof m.v === 'object' ? m.v : 'reseau'; const o = { t: Date.now(), v: 'charge' }; vus.set(k, o); while (vus.size > 8) vus.delete(vus.keys().next().value); long(q).then(v => o.v = v, e => { console.warn('neige vue', e.message); o.v = 'erreur'; }).then(() => App.rend(true)); return o.v; }
  function traceH(T) {
    const v = etat(T); if (v === 'reseau' || v.hors) return ''; const t = '<h3>Neige vue par satellite</h3>'; if (v === 'charge') return t + '<p class="soft attend">Je lis la neige le long du tracé…</p>'; if (v === 'erreur') return t + '<p class="soft">Images de neige indisponibles pour l’instant.</p>'; if (v.su < v.tot * .1) return t + '<p class="orgt">Tracé caché par les nuages depuis au moins 16 jours : neige non vérifiée par satellite.</p>';
    const manque = v.tot - v.su; return `${t}<p>${v.enn > 50 ? `Environ <b>${km(v.enn)}</b> enneigés${v.bas != null ? `, à partir de ${met(Math.round(v.bas / 50) * 50)}` : ''}.` : '<b>Pas de neige vue</b> sur le tracé.'} ${v.jeune === v.vieux ? `Vu ${il(v.jeune)}` : `Vu il y a ${v.jeune} à ${v.vieux} jours`}.</p>${manque > v.tot * .1 ? `<p class="orgt">${km(manque)} non vus, cachés par les nuages.</p>` : ''}${v.flou > v.su * .3 ? '<p class="orgt">Mesure peu sûre sur une bonne part du tracé (ombre ou forêt).</p>' : ''}<button data-a="cx" data-k="nsat">Voir sur la carte</button><p class="soft">Copernicus Sentinel-2, points d’environ 25 m. La neige sous les arbres peut être manquée, et l’épaisseur n’est pas mesurée.</p>`;
  }
  return { index, bloc, tuile, lit, long, dit, il, traceH, TEINTE, NOM };
})();
