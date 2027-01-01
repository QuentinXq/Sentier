// Nuages par altitude : dedans, au-dessus ou en dessous, heure par heure.
// Deux méthodes : le terrain de MétéoSuisse dans les Alpes (base des nuages en vallée et sur les crêtes voisines),
// et la coupe verticale de trois modèles (Météo-France, DWD, NOAA) partout ailleurs. Un seul avis « dans les nuages » suffit à prévenir.
'use strict';
const Etages = (() => {
  const NIV = [950, 925, 900, 850, 800, 750, 700, 650, 600, 550], MOD = { meteofrance_seamless: 'Météo-France', icon_seamless: 'DWD (Allemagne)', gfs_seamless: 'NOAA (États-Unis)' }, H = 36e5, MAX = 5000, NB = 48;
  const med = a => { const b = a.filter(v => v != null).sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; }, cent = v => nf(Math.round(v / 100) * 100) + '\u00a0m';
  /* ---------- coupe d'un modèle ---------- */
  // prof : [[altitude, % de nuages]…] du bas vers le haut
  function coupe(prof, z) {
    if (prof.length < 4) return null; const a = h => { if (h <= prof[0][0]) return prof[0][1]; for (let i = 1; i < prof.length; i++) if (h <= prof[i][0]) { const [x, c] = prof[i - 1], [y, d] = prof[i]; return c + (d - c) * (h - x) / (y - x); } return prof.at(-1)[1]; };
    const passe = i => { const [x, c] = prof[i - 1], [y, d] = prof[i]; return x + (y - x) * (50 - c) / (d - c); }, L = []; let b = prof[0][1] >= 50 ? prof[0][0] : null;
    for (let i = 1; i < prof.length; i++) { const c = prof[i - 1][1], d = prof[i][1]; if (c < 50 && d >= 50) b = passe(i); if (c >= 50 && d < 50) { L.push([b, passe(i)]); b = null; } } if (b != null) L.push([b, Infinity]);
    // la couche la plus haute sous le point, et la première au-dessus
    const s = L.filter(l => l[1] < z).at(-1), d = L.find(l => l[0] > z), ici = a(z), dessus = s && z - s[1] < 3000; return { ici, e: ici >= 50 ? 'dans' : dessus ? 'dessus' : 'hors', base: dessus ? s[0] : null, haut: dessus ? s[1] : null, plaf: d ? d[0] : null };
  }
  async function modeles(p, z) {
    const v = NIV.flatMap(n => [`cloud_cover_${n}hPa`, `geopotential_height_${n}hPa`]), j = await (await va(ADR.meteo + '?' + params({ latitude: p[1].toFixed(4), longitude: p[0].toFixed(4), hourly: v.join(','), models: Object.keys(MOD).join(','), timeformat: 'unixtime', timezone: 'GMT', forecast_days: 3 }), { ms: 12000 })).json(), h = j.hourly, o = {};
    for (const m in MOD) o[MOD[m]] = h.time.map((t, i) => { const pr = NIV.map(n => [(h[`geopotential_height_${n}hPa_${m}`] || [])[i], (h[`cloud_cover_${n}hPa_${m}`] || [])[i]]).filter(q => q[0] > 0 && q[1] != null); return { t: t * 1000, pr: pr.every((q, k) => !k || q[0] > pr[k - 1][0]) ? pr : [] }; });
    return o;
  }
  /* ---------- terrain de MétéoSuisse ---------- */
  // M : altitudes et bases des mailles voisines. Une maille dont la base touche le sol est dans les nuages.
  function terrain(M, z) {
    const c = M.filter(m => m.plaf != null); if (c.length < 20) return null; const dans = m => m.plaf - m.alt < 90, pres = c.filter(m => Math.abs(m.alt - z) <= 200 && m.km <= 7).sort((a, b) => a.km - b.km).slice(0, 9), bas = c.filter(m => m.alt < z - 200), r = { ici: null, base: null, haut: null, plaf: null };
    const fond = [...bas].sort((a, b) => a.alt - b.alt).slice(0, Math.max(10, Math.ceil(bas.length / 4))), sous = fond.filter(m => m.plaf < z), nb = pres.filter(dans).length, br = c.filter(m => dans(m) && m.alt < z);
    if (pres.length < 3 && bas.length < 20) return null; if (pres.length >= 3 && nb >= pres.length / 2) r.e = 'dans'; else if (bas.length >= 10 && sous.length >= fond.length / 2) { r.e = 'dessus'; r.base = med(sous.map(m => m.plaf)); const h = br.map(m => m.alt).sort((a, b) => b - a); r.haut = h.length >= 3 ? Math.max(r.base, h[Math.floor(h.length * .1)]) : null; if (pres.length < 3 && r.haut == null) return null; } else r.e = 'hors';
    if (r.e !== 'dans') { const l = pres.length >= 3 ? pres : c.sort((a, b) => b.alt - a.alt).slice(0, 9), q = med(l.map(m => m.plaf)); if (q > z && q < 6300) r.plaf = q; } return r;
  }
  /* ---------- réunion des avis ---------- */
  function avis(l) {
    const n = l.length, d = l.filter(x => x.e === 'dans'), s = l.filter(x => x.e === 'dessus'); if (!n) return null;
    const e = d.length * 2 >= n ? 'dans' : d.length ? 'peut' : s.length * 2 >= n ? 'dessus' : 'hors'; return { e, n, nd: d.length, ns: s.length, haut: med(s.map(x => x.haut)), base: med(s.map(x => x.base)), plaf: med(l.map(x => x.plaf)) };
  }
  const memo = new Map();
  // p : lieu, z : altitude → { t0, h: [{ t, a: avis, prof }] } ; t0 : heure entière en cours
  function etudie(p, z) {
    const k = [p[0].toFixed(3), p[1].toFixed(3), Math.round(z / 50)].join(), v = memo.get(k); if (v && Date.now() - v.t < 18e5) return v.p;
    const o = { t: Date.now(), p: (async () => {
      const [m, s] = await Promise.all([modeles(p, z).catch(e => { console.warn('nuages', e.message, e.texte || ''); return {}; }), Voies.voisins(p).catch(() => null)]), t0 = Math.floor(Date.now() / H) * H, h = [], noms = new Set();
      for (let i = 0; i < NB; i++) { const t = t0 + i * H, l = [], P = []; for (const nom in m) { const q = m[nom].find(x => x.t === t), c = q && coupe(q.pr, z); if (c) { l.push({ nom, ...c }); P.push(q.pr); noms.add(nom); } } const V = s && s(t), c = V && terrain(V, z); if (c) { l.push({ nom: Voies.CH, ...c }); noms.add(Voies.CH); } h.push({ t, a: avis(l), P, l }); }
      if (!h.some(x => x.a)) throw new Error('nuages indisponibles'); return { z, h, noms: [...noms] };
    })() }; o.p.catch(() => memo.delete(k)); memo.set(k, o); while (memo.size > 12) memo.delete(memo.keys().next().value); return o.p;
  }
  const mer = a => a.haut != null ? `mer de nuages jusque vers ${cent(a.haut)}` : 'des nuages plus bas';
  function phrase(a) { return !a ? '' : a.e === 'dans' ? 'Dans les nuages' : a.e === 'peut' ? `Peut-être dans les nuages (${a.nd} avis sur ${a.n})` : a.e === 'dessus' ? `Au-dessus des nuages : ${mer(a)}` : a.plaf != null ? `Sous les nuages : leur base est vers ${cent(a.plaf)}` : 'Pas de nuages à cette altitude'; }
  // plages de la journée utile (7 h à 20 h) : aujourd'hui s'il en reste, sinon demain
  function journee(E, j) {
    const l = E.h.filter(x => { const d = new Date(x.t); return x.a && jourISO(d) === j && d.getHours() >= 7 && d.getHours() <= 20; }), o = []; if (l.length < 3) return ''; const G = l.map(x => x.a.e === 'peut' ? 'dans' : x.a.e === 'hors' && x.a.plaf != null && x.a.plaf < E.z + 2000 ? 'base' : x.a.e);
    // une heure isolée ne coupe pas la phrase, sauf si elle met dans les nuages
    for (let i = 1; i < G.length - 1; i++) if (G[i] !== 'dans' && G[i - 1] === G[i + 1]) G[i] = G[i - 1]; for (const [i, x] of l.entries()) { const g = G[i], d = o.at(-1); if (d && d.g === g) { d.b = x.t + H; d.l.push(x.a); } else o.push({ g, a: x.t, b: x.t + H, l: [x.a] }); }
    const he = t => new Date(t).getHours() + '\u00a0h', nom = { dans: s => s.l.every(a => a.e === 'peut') ? 'peut-être dans les nuages' : 'dans les nuages', dessus: s => { const m = med(s.l.map(a => a.haut)); return m != null ? `au-dessus, nuages jusque vers ${cent(m)}` : 'au-dessus des nuages'; }, base: s => `sous les nuages, base vers ${cent(med(s.l.map(a => a.plaf)) ?? E.z)}`, hors: () => 'dégagé à cette altitude' };
    return o.length === 1 ? nom[o[0].g](o[0]) + ' toute la journée' : o.slice(0, 5).map(s => `${nom[s.g](s)} de ${he(s.a)} à ${he(s.b)}`).join(' ; ');
  }
  // dessin : le temps de gauche à droite, l'altitude de bas en haut, les nuages en gris, ta hauteur en vert
  function dessin(E) {
    const l = E.h.slice(0, 37), W = 340, HT = 150, X0 = 34, Y = a => 8 + (HT - 26) * (1 - (a - 500) / (MAX - 500)), w = (W - X0) / l.length, pas = 250; let r = '', g = '';
    l.forEach((x, i) => { if (!x.P.length) return; for (let a = 500; a < MAX; a += pas) { const m = a + pas / 2, v = x.P.map(p => { if (m < p[0][0]) return p[0][1]; for (let k = 1; k < p.length; k++) if (m <= p[k][0]) { const [q, c] = p[k - 1], [s, d] = p[k]; return c + (d - c) * (m - q) / (s - q); } return p.at(-1)[1]; }), c = v.reduce((s, q) => s + q, 0) / v.length; if (c >= 12) r += `<rect x="${(X0 + i * w).toFixed(1)}" y="${Y(a + pas).toFixed(1)}" width="${w.toFixed(1)}" height="${(Y(a) - Y(a + pas) ).toFixed(1)}" opacity="${Math.min(.95, c / 100).toFixed(2)}"/>`; } });
    for (const a of [1000, 2000, 3000, 4000]) g += `<path d="M${X0} ${Y(a)}H${W}" class="eg"/><text x="${X0 - 4}" y="${Y(a) + 3.5}" text-anchor="end">${nf(a)}</text>`; l.forEach((x, i) => { const d = new Date(x.t), h = d.getHours(); if (h % 6 || i > l.length - 2) return; g += `<path d="M${X0 + i * w} 8V${HT - 18}" class="${h ? 'eg' : 'ej'}"/><text x="${X0 + i * w}" y="${HT - 5}" text-anchor="middle">${h ? h + '\u00a0h' : d.toLocaleDateString('fr-FR', { weekday: 'short' })}</text>`; });
    const z = Math.max(500, Math.min(MAX, E.z)); return `<svg class="etg" viewBox="0 0 ${W} ${HT}" role="img" aria-label="Nuages selon l’altitude, sur 36 heures"><g class="en" shape-rendering="crispEdges">${r}</g>${g}<path d="M${X0} ${Y(z)}H${W}" class="ez"/><text x="${W - 2}" y="${Y(z) - 4 < 14 ? Y(z) + 12 : Y(z) - 4}" text-anchor="end" class="ezt">${met(E.z)}</text></svg>`;
  }
  const vues = new Map(), cleV = (p, z) => p.map(v => v.toFixed(3)).join() + Math.round(z / 50);
  function etat(p, z) { const k = cleV(p, z), v = vues.get(k); if (v && Date.now() - v.t < (v.r === 'erreur' ? 6e4 : 18e5)) return v.r; if (!navigator.onLine) return v && typeof v.r === 'object' ? v.r : 'reseau'; const o = { t: Date.now(), r: 'charge' }; vues.set(k, o); etudie(p, z).then(r => o.r = r, () => o.r = 'erreur').then(() => App.rend(true)); return o.r; }
  // fiche d'un lieu
  function h(p, z) {
    if (z == null) return ''; const E = etat(p, z), T = '<h3>Nuages selon l’altitude</h3>'; if (E === 'reseau') return ''; if (E === 'charge') return T + '<p class="soft attend">Je regarde à quelle hauteur sont les nuages…</p>'; if (E === 'erreur') return T + '<p class="soft">La hauteur des nuages n’est pas disponible pour l’instant.</p>';
    const a = (E.h.find(x => x.a) || {}).a, d = new Date(), tard = d.getHours() >= 17, j = new Date(+d + (tard ? 864e5 : 0)), J = journee(E, jourISO(j)), dem = tard ? '' : journee(E, jourISO(new Date(+d + 864e5)));
    return `${T}<p class="${a.e === 'dans' || a.e === 'peut' ? 'orgt' : ''}"><b>${phrase(a)}</b> en ce moment.</p>${E.noms.length < 2 ? '<p class="orgt">Un seul avis disponible : prends de la marge.</p>' : ''}${E.h.some(x => x.P.length) ? dessin(E) : ''}${J ? `<p><b>${tard ? 'Demain' : 'Aujourd’hui'}</b> : ${J}.</p>` : ''}${dem ? `<p><b>Demain</b> : ${dem}.</p>` : ''}<p class="soft">${E.noms.includes(Voies.CH) ? 'Le texte croise aussi MétéoSuisse, qui suit le relief à 1 ou 2 km près.' : 'Estimation : ces modèles lissent le relief.'} Prévu, pas observé : la limite peut se tromper de quelques centaines de mètres. (${E.noms.map(esc).join(', ')})</p>${Methode.bt('nuages')}`;
  }
  // tracé : le point haut, à l'heure où tu y passes
  function traceH(pt) {
    if (!pt || pt.t < Date.now() - H || pt.t > Date.now() + (NB - 1) * H) return ''; const E = etat(pt.p, pt.z); if (typeof E !== 'object') return E === 'charge' ? '<p class="soft attend">Je regarde la hauteur des nuages…</p>' : ''; const x = E.h.find(q => q.t === Math.round(pt.t / H) * H), a = x && x.a; if (!a) return ''; const ou = `Point haut (${met(pt.z)}) vers ${new Date(pt.t).getHours()}\u00a0h`;
    return a.e === 'dans' || a.e === 'peut' ? `<div class="alerte org"><b>${a.e === 'dans' ? 'Dans les nuages au point haut' : 'Nuages possibles au point haut'}</b><span>${ou} : ${a.nd} avis sur ${a.n}. On y voit mal : garde le tracé hors ligne et une boussole.</span></div>` : `<p>${ou} : ${(s => s[0].toLowerCase() + s.slice(1))(phrase(a))}.</p>`;
  }
  return { etudie, coupe, terrain, avis, phrase, journee, dessin, h, traceH };
})();
