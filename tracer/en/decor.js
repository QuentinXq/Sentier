// Le décor : la silhouette du vrai parcours, sous un ciel qui suit l'heure et la météo. Et les vignettes des listes.
'use strict';
const Decor = (() => {
  const f1 = v => v.toFixed(1), met_ = new Map(), TON = { rando: 'bleu', trail: 'orange', route: 'violet', alpi: 'rose' };
  // haut et bas du ciel, montagne lointaine, montagne (haut, bas), texte clair ou sombre
  const CIEL = { nuit: ['#1b183c', '#6a5a9a', '#5a5392', '#24584a', '#0e2a20', 1], aube: ['#b3a8d8', '#f8dfd0', '#b5a0c8', '#3f7d60', '#1b5a3c', 0], jour: ['#dcd7ee', '#f6f3fa', '#c0b7dd', '#3f7d60', '#1b5a3c', 0], soir: ['#3b3170', '#d9a0ad', '#7c5f9c', '#2a5a4b', '#0e2a20', 1], gris: ['#cfd0dc', '#eef0f2', '#b4b6cc', '#4a7a64', '#24553d', 0] };
  /* ---------- l'heure et la météo du moment, au point haut ---------- */
  function phase(p, t = new Date()) { const s = Calc.soleil(t, p[1], p[0]), m = t.getHours() * 60 + t.getMinutes(); if (!s) return 'jour'; return m < s.lever - 40 || m > s.coucher + 40 ? 'nuit' : m < s.lever + 50 ? 'aube' : m > s.coucher - 60 ? 'soir' : 'jour'; }
  const clef = p => p.map(v => v.toFixed(2)).join();
  function meteo(p, z, demande = true) {
    const k = clef(p), a = met_.get(k); if (a && Date.now() - a.t < 18e5) return a.v; if (!demande || !navigator.onLine) return a && Date.now() - a.t < 72e5 ? a.v : null; const o = { t: Date.now(), v: a ? a.v : null }; met_.set(k, o);
    Croise.point(p, Math.round(z), jourISO(), jourISO()).then(w => { const loc = new Date(Date.now() + w.dec * 1000).toISOString().slice(0, 13), i = w.heures.findIndex(t => t.slice(0, 13) === loc), c = i < 0 ? null : Croise.heure(w, i); if (c && c.n) { o.v = c; App.rend(true); } }).catch(() => { o.t = Date.now() - 15e5; }); return o.v;
  }
  const temps = c => { const k = c && c.code; return k == null ? '' : k >= 95 ? 'orage' : k >= 71 && k <= 77 || k === 85 || k === 86 ? 'neige' : k >= 51 ? 'pluie' : k === 45 || k === 48 || k === 3 ? 'gris' : ''; };
  const palette = (p, c) => { return CIEL[Charte.phase(phase(p), temps(c))]; };
  /* ---------- silhouettes ---------- */
  // courbe d'altitude ramenée à n points, dans une boîte ; la hauteur reste modeste quand le terrain est plat
  function points(q, w, h, n = 90) { const D = q.at(-1).d - q[0].d || 1, o = []; let j = 0, lo = 1e9, hi = -1e9; for (const x of q) { if (x.z < lo) lo = x.z; if (x.z > hi) hi = x.z; } const e = Math.max(hi - lo, 150); for (let k = 0; k <= n; k++) { const d = q[0].d + D * k / n; while (j < q.length - 1 && q[j].d < d) j++; o.push([w * k / n, h - (q[j].z - lo) / e * h]); } return o; }
  const trace = o => 'M' + o.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L');
  let nS = 0;
  // la scène entière : ciel, astre, montagne lointaine, parcours ; « part » : fraction déjà parcourue
  function scene(q, c, P, h, pied, part = null) {
    const id = 'dc' + ++nS, W = 390, H = h, haut = H - pied, o = points(q, W, haut * .9).map(p => [p[0], p[1] + haut * .1]), l = trace(o), loin = points(q, W, haut * .5, 24).reverse().map((p, i) => [i * W / 24, p[1] + haut * .3]), t = temps(c), g = phase(q[0].p) === 'nuit', fixe = 'vector-effect="non-scaling-stroke"'; let tomb = '';
    if (t === 'pluie' || t === 'orage' || t === 'neige') for (let k = 0; k < 34; k++) { const al = n => { const v = Math.sin(k * n + 3) * 9973; return v - Math.floor(v); }, x = f1(al(12.9) * W), y = al(78.2) * haut * .92; tomb += t === 'neige' ? `<circle cx="${x}" cy="${f1(y)}" r="${1.4 + k % 3 * .5}" fill="#fff" fill-opacity=".9"/>` : `<path d="M${x} ${f1(y)}l-4 13" stroke="${P[5] ? '#dfeaf7' : '#4f6b86'}" stroke-opacity=".55" stroke-width="1.5" ${fixe}/>`; }
    const etoiles = g && !t ? Array.from({ length: 22 }, (_, k) => `<circle cx="${(k * 83 + 17) % W}" cy="${(k * 47 + 9) % (haut * .9) | 0}" r="${.8 + k % 3 * .4}" fill="#fff" fill-opacity="${.4 + k % 4 * .15}"/>`).join('') : '';
    return `<svg class="dscene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P[3]}"/><stop offset="1" stop-color="${P[4]}"/></linearGradient>${part != null ? `<clipPath id="${id}c"><rect class="dpart" width="${f1(W * part)}" height="${H}"/></clipPath>` : ''}</defs>${etoiles}<g transform="scale(1.6)" opacity=".5"><path d="${Charte._.LC}" fill="none" stroke="${P[5] ? '#a79bd8' : '#a497d6'}" stroke-width="1.2"/></g><path d="${trace(loin)}V${H}H0Z" fill="${P[2]}"/><path d="${l}V${H}H0Z" fill="url(#${id})" ${part != null ? 'fill-opacity=".55"' : ''}/>${part != null ? `<path d="${l}V${H}H0Z" fill="url(#${id})" clip-path="url(#${id}c)"/>` : ''}<path d="${l}" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round" ${fixe}/>${tomb}</svg>`;
  }
  const astre = (P, c, p) => { const h = phase(p), t = temps(c); return t && t !== 'gris' || t === 'gris' && h !== 'nuit' ? '' : `<i class="astre ${h}"></i>`; };
  const fond = P => `linear-gradient(180deg,${P[0]},${P[1]})`;
  // haut d'une fiche : titre dans le ciel, chiffres sur la montagne
  function hero({ q, titre, sous, boutons = '', chiffres, demande = true }) {
    const hi = q.reduce((a, b) => b.z > a.z ? b : a), c = meteo(hi.p, hi.z, demande), P = palette(hi.p, c), nuit = phase(hi.p) === 'nuit';
    return `<div class="heros ${P[5] ? 'clair' : ''}" data-ciel="${P[0]}" style="background:${fond(P)}">${astre(P, c, hi.p)}${scene(q, c, P, 150, 58)}<div class="htete"><div class="grow"><h2>${titre}</h2><p>${sous}</p>${c && c.t != null ? `<p class="hmet">${emo(c.code ?? 3, nuit)}<span>${nf(c.t).replace('-', '−')}° at ${met(hi.z)}, ${ciel(c).toLowerCase()}</span></p>` : ''}</div>${boutons}</div><div class="hchif${chiffres.some(x => x[1].length > 8) ? ' long' : ''}">${chiffres.map(([t, v, s]) => `<div><b>${v}</b><span>${t}${s ? ' · ' + s : ''}</span></div>`).join('')}</div></div>`;
  }
  // écran de marche : un grand chiffre dans le ciel, et la position sur la montagne
  function avance(q, i) { const x = q[Calc.borne(i ?? 0, 0, q.length - 1)], hi = q.reduce((a, b) => b.z > a.z ? b : a), c = meteo(hi.p, hi.z, false), P = palette(x.p, c); return { P, fond: fond(P), h: scene(q, c, P, 96, 12, 0) + '<i class="dmoi" hidden></i>' }; }
  function place(q, i) { const b = document.querySelector('#avance .dpart'), m = document.querySelector('#avance .dmoi'); if (!b || !m) return; const k = (q[i].d - q[0].d) / (q.at(-1).d - q[0].d || 1), haut = 84; let lo = 1e9, hi = -1e9; for (const x of q) { if (x.z < lo) lo = x.z; if (x.z > hi) hi = x.z; } b.setAttribute('width', f1(390 * k)); m.hidden = false; m.style.left = k * 100 + '%'; m.style.bottom = f1(12 + (q[i].z - lo) / Math.max(hi - lo, 150) * haut * .9) + 'px'; }
  /* ---------- vignettes ---------- */
  const formes = new Map(); function forme(id, l) {
    const v = formes.get(id); if (v && v.n === l.length) return v.d; const n = Math.max(1, Math.floor(l.length / 70)), o = l.filter((_, i) => i % n === 0 || i === l.length - 1), k = Math.cos(o[0][1] * Math.PI / 180), X = o.map(p => p[0] * k), Y = o.map(p => -p[1]), a = Math.min(...X), b = Math.min(...Y), e = Math.max(Math.max(...X) - a, Math.max(...Y) - b, 1e-6), dx = (1 - (Math.max(...X) - a) / e) / 2, dy = (1 - (Math.max(...Y) - b) / e) / 2, d = 'M' + o.map((_, i) => f1(8 + ((X[i] - a) / e + dx) * 40) + ' ' + f1(8 + ((Y[i] - b) / e + dy) * 40)).join('L'); formes.set(id, { n: l.length, d }); return d;
  }
  const tuile = (id, act, l) => `<span class="vign ${TON[act] || 'bleu'}" aria-hidden="true">${l && l.length > 1 ? `<svg viewBox="0 0 56 56" width="56" height="56"><path d="${forme(id, l)}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>` : `<i>${SPORT[act] || ''}</i>`}</span>`;
  const reliefs = new Map(); function relief(id, act, q) { if (!q || q.length < 3 || q.some(x => x.z == null)) return ''; let r = reliefs.get(id); if (!r || r.n !== q.length) { const l = trace(points(q, 200, 19, 50).map(p => [p[0], p[1] + 2])); reliefs.set(id, r = { n: q.length, l }); } return `<svg class="vrel ${TON[act] || 'bleu'}" viewBox="0 0 200 22" preserveAspectRatio="none" aria-hidden="true"><path d="${r.l}V22H0Z" fill="currentColor" fill-opacity=".2"/><path d="${r.l}" fill="none" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`; }
  // une sortie enregistrée : distance cumulée depuis les points GPS
  const sorties = new Map(); function deSortie(s) { if (!s.pts || s.pts.length < 3) return null; let v = sorties.get(s.id); if (!v || v.n !== s.pts.length) { const n = Math.max(1, Math.floor(s.pts.length / 150)); let d = 0; const o = s.pts.filter((_, i) => i % n === 0).map((x, i, a) => ({ d: d += i ? Calc.dist(a[i - 1].p, x.p) : 0, z: x.z, p: x.p })); sorties.set(s.id, v = { n: s.pts.length, o }); } return v.o; }
  return { hero, avance, place, tuile, relief, deSortie, phase, temps, _met: met_ };
})();
