// Calculs purs de Sentier : distances, dénivelé, temps, ravitaillement, programme et coach. Aucun accès à la page ni au réseau.
'use strict';
const Calc = (() => {
  const R = 6371008.8, rad = Math.PI / 180, borne = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => { const s = Math.sin((b[1] - a[1]) * rad / 2), t = Math.sin((b[0] - a[0]) * rad / 2); return 2 * R * Math.asin(Math.min(1, Math.sqrt(s * s + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * t * t))); };
  const cap = (a, b) => { const y = Math.sin((b[0] - a[0]) * rad) * Math.cos(b[1] * rad), x = Math.cos(a[1] * rad) * Math.sin(b[1] * rad) - Math.sin(a[1] * rad) * Math.cos(b[1] * rad) * Math.cos((b[0] - a[0]) * rad); return (Math.atan2(y, x) / rad + 360) % 360; };
  const vers = (p, m, deg) => { const d = m / R, b = deg * rad, la = p[1] * rad, lb = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b)); return [p[0] + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(lb)) / rad, lb / rad]; };
  const longueur = l => { let s = 0; for (let i = 1; i < l.length; i++) s += dist(l[i - 1], l[i]); return s; };
  // points régulièrement espacés le long d'une ligne ; garde l'altitude interpolée et l'indice du segment d'origine
  function echantillonne(l, pas) {
    if (l.length < 2) return l.map(p => ({ p, d: 0, i: 0 }));
    const L = longueur(l), n = Math.max(2, Math.ceil(L / pas) + 1), out = []; let i = 1, d0 = 0, seg = dist(l[0], l[1]);
    for (let k = 0; k < n; k++) {
      const d = L * k / (n - 1);
      while (d0 + seg < d - 1e-6 && i < l.length - 1) { d0 += seg; i++; seg = dist(l[i - 1], l[i]); }
      const t = seg ? borne((d - d0) / seg, 0, 1) : 0, a = l[i - 1], b = l[i];
      out.push({ p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], z: a[2] != null && b[2] != null ? a[2] + (b[2] - a[2]) * t : null, d, i: i - 1 });
    }
    return out;
  }
  // lissage léger puis seuil : évite de compter le bruit de l'altitude comme du dénivelé
  function lisse(z, r = 1) { return z.map((_, i) => { let s = 0, n = 0; for (let k = -r; k <= r; k++) if (z[i + k] != null) { s += z[i + k]; n++; } return n ? s / n : 0; }); }
  function denivele(z, seuil = 4) {
    let dp = 0, dm = 0, ref = z[0]; const cp = [0], cm = [0];
    for (let i = 1; i < z.length; i++) { const e = z[i] - ref; if (e >= seuil) { dp += e; ref = z[i]; } else if (e <= -seuil) { dm -= e; ref = z[i]; } cp.push(dp); cm.push(dm); }
    const reste = z[z.length - 1] - ref; if (reste > 0) dp += reste; else dm -= reste; cp[cp.length - 1] = dp; cm[cm.length - 1] = dm;
    return { dp, dm, cp, cm };
  }
  // Coût de la course selon la pente (Minetti et al., 2002), rapporté au plat. En descente le terrain limite : on ne descend pas sous 0,9.
  function facteurCourse(g) {
    const i = borne(g, -.45, .45), c = (((((155.4 * i - 30.4) * i - 43.3) * i + 46.3) * i + 19.5) * i + 3.6) / 3.6;
    if (g >= 0) return c;
    return g > -.12 ? Math.max(.9, c) : Math.max(.9 + (-g - .12) * 3.2, c);
  }
  // Marche : 4 km/h à plat, 300 m/h en montée, 500 m/h en descente ; on ajoute la moitié du plus petit des deux temps (règle des panneaux de randonnée)
  function secMarche(dx, dz) { const h = dx / 4000, v = dz > 0 ? dz / 300 : -dz / 500; return 3600 * (Math.max(h, v) + Math.min(h, v) / 2); }
  const TECH = [1, 1, 1.05, 1.15, 1.35, 1.65, 2];
  // Distance « à plat » équivalente d'une sortie de référence : moitié en montée, moitié en descente
  const equiv = (km, dp) => { const g = km > 0 ? borne(dp / (km * 500), 0, .45) : 0; return km / 2 * (facteurCourse(g) + facteurCourse(-g)); };
  /* temps cumulé (secondes) en chaque point. pts : {d, z, t:niveau de difficulté 0-6}
     profil : { facile: s/km à plat, refKm, refDp, refMin, marche: multiplicateur } */
  // corrections personnelles du modèle de pente, apprises sur les sorties enregistrées
  const PENTES = [-.25, -.1, 0, .1, .25], corr = (m, g) => { if (!m) return 1; if (g <= PENTES[0]) return m[0]; for (let i = 1; i < 5; i++) if (g <= PENTES[i]) return m[i - 1] + (m[i] - m[i - 1]) * (g - PENTES[i - 1]) / (PENTES[i] - PENTES[i - 1]); return m[4]; };
  const ancien = (eq, act, p) => { if (act === 'trail' && p.refKm > 0 && p.refMin > 0) { const er = equiv(p.refKm, p.refDp || 0); return Math.max(eq * p.facile, p.refMin * 60 * Math.pow(eq / er, eq > er ? 1.08 : 1.03)); } return eq * p.facile * (eq > 12 ? Math.pow(eq / 12, .06) : 1); };
  // moyenne des sorties, ramenées à la longueur voulue ; les récentes et les plus proches en effort comptent le plus. L'ancienne formule sert de garde-fou.
  function predit(eq, act, p, sauf = -1) { let s = .5 * Math.log(ancien(eq, act, p)), w = .5; p.appris.a.forEach((x, i) => { if (i === sauf) return; const r = Math.log(eq / x.eq), k = x.w * (x.act === act ? 1 : .35) * Math.exp(-r * r / .98); s += k * Math.log(x.sec * Math.pow(eq / x.eq, 1.06)); w += k; }); return Math.exp(s / w); }
  // l : [{act, date, o: activite()}]
  function apprend(l, profil, date) {
    const S = [], M = []; for (const x of l) { const o = x.o; if (!o || o[0].z == null || o.at(-1).d < 2000) continue; const age = jours(new Date(x.date), date), w = Math.pow(.5, Math.max(0, age) / 75), D = o.at(-1).d, n = Math.max(8, Math.round(D / 60)), t = []; if (age < 0 || age > 400) continue; let a = [lit(o, 'd', 0, 'z'), lit(o, 'd', 0, 'mv')]; for (let i = 1; i <= n; i++) { const b = [lit(o, 'd', D * i / n, 'z'), lit(o, 'd', D * i / n, 'mv')]; t.push({ dx: D / n, dz: b[0] - a[0], g: (b[0] - a[0]) / (D / n), sec: b[1] - a[1] }); a = b; }
      if (x.act === 'rando' || x.act === 'alpi') { const r = o.at(-1).mv / t.reduce((s, q) => s + secMarche(q.dx, q.dz), 0) / (x.act === 'alpi' ? 1.25 : 1); if (r > .25 && r < 3) M.push({ r, w }); } else { const al = o.at(-1).mv / (D / 1000); if (al > 150 && al < 1500) S.push({ t, w, act: x.act, sec: o.at(-1).mv }); } }
    const res = { n: S.length, nm: M.length, m: [1, 1, 1, 1, 1], a: [], marche: null }; if (M.length >= 2) { let s = 0, w = 0; M.forEach(x => { s += x.w * Math.log(x.r); w += x.w; }); s += Math.log(profil.marche || 1); res.marche = borne(Math.exp(s / (w + 1)), .45, 1.8); }
    if (S.length < 3) return { ...res, n: S.length, pret: false }; const bac = g => { let k = 0; PENTES.forEach((p, i) => { if (Math.abs(g - p) < Math.abs(g - PENTES[k])) k = i; }); return k; }, E = (x, m) => x.t.reduce((s, q) => s + q.dx / 1000 * facteurCourse(q.g) * corr(m, q.g), 0);
    for (let k = 0; k < 4; k++) { const u = [0, 0, 0, 0, 0], v = [0, 0, 0, 0, 0]; for (const x of S) { const al = x.sec / E(x, res.m); for (const q of x.t) { const b = bac(q.g); u[b] += x.w * q.sec; v[b] += x.w * q.dx / 1000 * facteurCourse(q.g) * al; } } const N = 1500, r = u.map((q, i) => (q + N) / (v[i] + N)); res.m = r.map((q, i) => i === 2 ? 1 : borne(q / r[2], .65, 1.6)); }
    res.a = S.map(x => ({ act: x.act, w: x.w, sec: x.sec, eq: E(x, res.m) })); res.pret = true; const p = { ...profil, appris: res }, er = res.a.map((x, i) => [Math.abs(predit(x.eq, x.act, p, i) / x.sec - 1), Math.abs(ancien(E(S[i], null), x.act, profil) / x.sec - 1)]).slice(0, 12), med = k => { const q = er.map(e => e[k]).sort((a, b) => a - b); return q[q.length >> 1]; }; res.err = med(0); res.err0 = med(1); return res;
  }
  function temps(pts, act, profil) {
    const cum = [0], ap = profil.appris && profil.appris.pret ? profil.appris : null; let eq = 0;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].d - pts[i - 1].d, dz = pts[i].z - pts[i - 1].z, k = TECH[pts[i].t || 0];
      if (act === 'rando' || act === 'alpi') cum.push(cum[i - 1] + secMarche(dx, dz) * k * (profil.marche || 1) * (act === 'alpi' ? 1.25 : 1));
      else { const e = dx / 1000 * facteurCourse(dx ? dz / dx : 0) * k * (ap ? corr(ap.m, dx ? dz / dx : 0) : 1); eq += e; cum.push(cum[i - 1] + e); }
    }
    if (act === 'rando' || act === 'alpi') return cum;
    let total; if (ap && eq) total = predit(eq, act, profil);
    else if (act === 'trail' && profil.refKm > 0 && profil.refMin > 0) { const er = equiv(profil.refKm, profil.refDp || 0); total = Math.max(eq * profil.facile, profil.refMin * 60 * Math.pow(eq / er, eq > er ? 1.08 : 1.03)); }
    else total = eq * profil.facile * (eq > 12 ? Math.pow(eq / 12, .06) : 1);
    return cum.map(v => eq ? v / eq * total : 0);
  }
  const hm = s => { s = Math.round(s / 60); const h = Math.floor(s / 60), m = s % 60; return h ? h + ' h ' + String(m).padStart(2, '0') : m + ' min'; };
  const heure = m => { m = Math.round(m); const j = Math.floor(m / 1440); m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0') + (j > 0 ? ' (J+' + j + ')' : ''); };
  const allure = s => { s = Math.round(s); return Math.floor(s / 60) + "'" + String(s % 60).padStart(2, '0'); };

  /* ---------- ravitaillement ---------- */
  // Repères : 30-50 g de glucides/h et 450-750 ml/h en course très longue, sodium autour de 575 mg/L (ISSN, 2019) ; 30-60 g/h sur 2-3 h d'effort.
  function besoins({ min, act, temp = 15, habitue = 'regulier', course = false }) {
    let g = 0;
    if (act === 'rando' || act === 'alpi') g = min < 90 ? 0 : 30;
    else if (min < 75) g = 0; else if (min < 150) g = 35; else g = 45;
    if (g && course && min >= 150) g += 5;
    if (habitue === 'jamais') g = Math.min(g, 30); else if (habitue === 'mal') g = Math.min(g, 35);
    let eau = min < 45 ? 0 : temp < 8 ? 400 : temp < 18 ? 500 : temp < 25 ? 600 : 750;
    if (act === 'rando' && eau) eau = Math.max(400, eau - 100);
    return { g, eau, sel: min >= 120 || temp >= 25 ? 575 : 0 };
  }
  /* Plan : gorgées régulières, puis gels et barres pour compléter les glucides de la boisson.
     stops : [{min, nom, eau}] où l'on peut remplir. produits : [{id, nom, type:'gel|barre|boisson|sel', g, na, ml}] */
  function planRavito({ min, g, eau, sel, produits, stops = [], partBoisson = .5 }) {
    const ev = [], total = {}, aj = (p, n) => { total[p.id] = (total[p.id] || 0) + n; };
    const boisson = produits.find(p => p.type === 'boisson' && p.ml > 0), solides = produits.filter(p => (p.type === 'gel' || p.type === 'barre') && p.g > 0), sels = produits.find(p => p.type === 'sel' && p.na > 0);
    const h = min / 60, gB = boisson && g ? eau * partBoisson / boisson.ml * boisson.g : 0, naB = boisson ? eau * (g ? partBoisson : 0) / boisson.ml * boisson.na : 0;
    const pasEau = 20, gorgee = Math.round(eau / 3 / 10) * 10;
    if (eau) for (let t = pasEau; t <= min - 8; t += pasEau) ev.push({ t, type: 'boire', txt: 'Bois environ ' + gorgee + ' ml', ml: gorgee });
    const reste = Math.max(0, g - gB); let pris = 0, na = 0, pas = 0;
    if (reste > 4 && solides.length) {
      const moy = solides.reduce((s, p) => s + p.g, 0) / solides.length; pas = borne(Math.round(moy / reste * 60 / 5) * 5, 20, 75);
      let k = 0;
      for (let t = Math.min(30, pas); t <= min - 15; t += pas) {
        const gels = solides.filter(p => p.type === 'gel'), barres = solides.filter(p => p.type === 'barre'), tard = t > min * .7;
        const p = tard && gels.length ? gels[k % gels.length] : k % 2 && gels.length || !barres.length ? gels[(k >> 1) % (gels.length || 1)] : barres[(k >> 1) % barres.length]; k++;
        ev.push({ t, type: 'manger', p: p.id, txt: p.nom, g: p.g, avecEau: p.type === 'gel' }); aj(p, 1); pris += p.g; na += p.na;
      }
    }
    const litres = eau * h / 1000, flasques = boisson && gB ? litres * 1000 * partBoisson / boisson.ml : 0; if (flasques) aj(boisson, Math.ceil(flasques - .15)); na += naB * h;
    const cible = sel * litres; let nSel = 0;
    if (sels && cible > na + sels.na * .5) { nSel = Math.round((cible - na) / sels.na); const pasSel = min / (nSel + 1); for (let i = 1; i <= nSel; i++) ev.push({ t: Math.round(pasSel * i / 5) * 5, type: 'sel', p: sels.id, txt: sels.nom }); if (nSel) aj(sels, nSel); }
    for (const s of stops) if (s.min > 0 && s.min < min) ev.push({ t: s.min, type: 'stop', txt: s.nom, stop: s });
    ev.sort((a, b) => a.t - b.t || (a.type === 'stop' ? -1 : 1));
    // eau à porter entre deux points de remplissage
    const pleins = [{ min: 0, nom: 'Départ' }, ...stops.filter(s => s.eau && s.min > 0 && s.min < min).sort((a, b) => a.min - b.min), { min, nom: 'Arrivée' }], portions = [];
    for (let i = 1; i < pleins.length; i++) portions.push({ de: pleins[i - 1].nom, a: pleins[i].nom, min: pleins[i].min - pleins[i - 1].min, ml: Math.round(eau * (pleins[i].min - pleins[i - 1].min) / 60 / 50) * 50 });
    return { ev, total, portions, gH: h ? Math.round(pris / h + gB) : 0, eauTot: litres, naL: litres ? Math.round((na + nSel * (sels ? sels.na : 0)) / litres) : 0, pas };
  }

  /* ---------- soleil : lever et coucher (minutes locales), précision de l'ordre de deux minutes ---------- */
  function soleil(date, lat, lon) {
    const j = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 864e5 - 10957.5 + .5, n = j - lon / 360, M = (357.5291 + .98560028 * n) % 360, C = 1.9148 * Math.sin(M * rad) + .02 * Math.sin(2 * M * rad) + .0003 * Math.sin(3 * M * rad), L = (M + C + 282.9372) % 360;
    const midi = n + .0053 * Math.sin(M * rad) - .0069 * Math.sin(2 * L * rad), dec = Math.asin(Math.sin(L * rad) * Math.sin(23.44 * rad)), c = (Math.sin(-.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
    if (Math.abs(c) > 1) return null; const w = Math.acos(c) / rad / 360, loc = x => { const d = new Date((x + 10957.5) * 864e5); return d.getHours() * 60 + d.getMinutes(); };
    return { lever: loc(midi - w), coucher: loc(midi + w) };
  }

  /* ---------- programme trail de 34 semaines : [jeudi min, détail, type, sortie longue min, D+] ---------- */
  const P = [
    [35, '', 'ef', 50], [40, '', 'ef', 55], [40, '', 'ef', 60], [30, '', 'ef', 45, 0, 1], [40, '4 lignes droites', 'ef', 65], [45, '4 lignes droites', 'ef', 70], [45, '6 lignes droites', 'ef', 75], [35, '', 'ef', 50, 0, 1],
    [45, 'fartlek 6 × 1 min', 'vite', 75], [45, 'fartlek 8 × 1 min', 'vite', 80], [50, '6 montées de 1 min', 'cote', 90], [40, '', 'ef', 60, 0, 1], [50, '3 × 6 min au seuil', 'vite', 90, 200], [50, '8 × 1 min 30 en montée', 'cote', 100], [55, '3 × 8 min au seuil', 'vite', 105], [40, '', 'ef', 70, 0, 1],
    [55, '8 × 2 min en montée', 'cote', 105, 300], [60, '3 × 10 min au seuil', 'vite', 120, 400], [60, '10 × 2 min en montée', 'cote', 135, 500], [45, '', 'ef', 90, 0, 1], [60, '4 × 8 min au seuil', 'vite', 150, 600], [60, '6 × 4 min en montée', 'cote', 150, 650], [60, '2 × 15 min au seuil', 'vite', 165, 700], [45, '', 'ef', 105, 0, 1],
    [60, '8 × 3 min en montée', 'cote', 180, 800], [60, '3 × 12 min au seuil', 'vite', 180, 800, 0, 'Trail test de 20 à 25 km'], [45, '', 'ef', 90, 0, 1], [60, '10 × 2 min en montée', 'cote', 195, 950], [60, '3 × 12 min au seuil', 'vite', 210, 1000, 0, 'Simulation complète : sac, tenue, ravitos'], [60, '6 × 4 min en montée', 'cote', 150], [45, '', 'ef', 120, 0, 1], [50, '2 × 10 min au seuil', 'vite', 120], [40, '4 lignes droites', 'ef', 75], [30, '4 lignes droites', 'ef', 0, 0, 0, 'Course']
  ].map((l, i) => ({ s: i + 1, jeudi: { min: l[0], detail: l[1], type: l[2] }, longue: { min: l[3], dp: l[4] || 0, note: l[6] || '' }, allegee: !!l[5], phase: i < 8 ? 'Base' : i < 16 ? 'Développement' : i < 24 ? 'Spécifique trail' : 'Préparation course' }));
  const jour0 = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()), jours = (a, b) => Math.round((jour0(b) - jour0(a)) / 864e5), lundi = d => { const x = jour0(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
  // Course plus tard : on répète des blocs S21-S24. Course plus tôt : on raccourcit la phase 2, puis la phase 1.
  function calendrier(debut, course) {
    let l = P.map(x => ({ ...x }));
    if (course) {
      const n = Math.round(jours(lundi(debut), lundi(course)) / 7) + 1; let plus = n - l.length;
      if (plus > 0) { const bloc = P.slice(20, 24), ins = []; while (plus >= 4) { ins.push(...bloc); plus -= 4; } if (plus) ins.push(...bloc.slice(4 - plus)); l.splice(24, 0, ...ins.map(x => ({ ...x, bis: true }))); }
      else if (plus < 0 && n >= 10) { let m = -plus; const a = Math.min(m, 8); l.splice(16 - a, a); m -= a; if (m) { const b = Math.min(m, 7); l.splice(8 - b, b); m -= b; } if (m) l.splice(1, m); }
    }
    return l.map((x, i) => ({ ...x, n: i + 1 }));
  }
  /* Le coach : part de la séance prévue et l'allège selon l'arrêt, la forme et la plus longue sortie récente.
     forme : {sommeil:1-3, jambes:1-3, douleur:0-3, malade:bool} */
  /* ---------- charge : durée × effort ressenti (0 à 10), 7 derniers jours contre la moyenne des 4 semaines d'avant ---------- */
  const EFFORT = { route: 4, trail: 4, rando: 3, alpi: 4 }, poids = h => h.min * (h.rpe || EFFORT[h.act] || 4);
  function charge(histo, date) {
    const l = histo.map(h => ({ j: jours(new Date(h.date), date), c: poids(h) })).filter(h => h.j >= 0 && h.j < 35), som = (a, b) => l.filter(h => h.j >= a && h.j < b).reduce((s, h) => s + h.c, 0), sem = som(0, 7), av = [1, 2, 3, 4].map(i => som(i * 7, i * 7 + 7)), hab = av.reduce((a, b) => a + b, 0) / 4, actives = av.filter(x => x > 0).length, r = hab ? sem / hab : null;
    const jrs = Array.from({ length: 28 }, (_, i) => l.filter(h => h.j === 27 - i).reduce((s, h) => s + h.c, 0)); return { sem, hab, r, jrs, etat: actives < 2 || hab < 80 ? 'peu' : r > 1.5 ? 'vite' : r > 1.3 ? 'haut' : r < .7 ? 'bas' : 'ok' };
  }
  /* ---------- séance guidée : le texte du programme devient une suite d'étapes ---------- */
  function seance({ detail = '', type, min }) {
    const s = String(detail), r = { genre: 'plat', ech: 15, n: 0, eff: 0, rec: 0, ret: 5 }; let m;
    if ((m = /alterne (\d+) min de course et (\d+) min de marche/.exec(s))) return { genre: 'reprise', ech: 0, n: Math.max(3, Math.round(min / (+m[1] + +m[2]))), eff: +m[1], rec: +m[2], ret: 0 };
    if ((m = /(\d+) lignes droites/.exec(s))) return { ...r, genre: 'vif', n: +m[1], eff: 1 / 3, rec: 1, ech: Math.max(10, Math.round(min - +m[1] * 4 / 3 - 5)) };
    if ((m = /(\d+)\s*(?:×|montées de)\s*(\d+)\s*min(?:\s*(\d+))?/.exec(s))) { r.n = +m[1]; r.eff = +m[2] + (+m[3] || 0) / 60; r.genre = /mont/.test(s) ? 'cote' : /seuil/.test(s) ? 'seuil' : 'vif'; r.rec = r.genre === 'seuil' ? (r.eff >= 10 ? 3 : 2) : r.genre === 'cote' ? (r.eff >= 3 ? r.eff : Math.round(r.eff * 1.25 * 2) / 2) : r.eff; r.ret = Math.max(5, Math.round((min || 0) - 15 - r.n * r.eff - (r.n - 1) * r.rec)); return r; }
    return null;
  }
  function etapesSeance(x) {
    const N = { cote: ['Montée', 'Redescends en trottinant'], seuil: ['Au seuil', 'Trottine'], vif: ['Vite', 'Trottine'], reprise: ['Cours', 'Marche'], plat: ['Vite', 'Trottine'] }[x.genre] || ['Effort', 'Récupère'], l = []; if (x.ech > 0) l.push({ t: 'ech', nom: 'Échauffement', sec: Math.round(x.ech * 60) });
    for (let i = 1; i <= x.n; i++) { l.push({ t: 'eff', nom: N[0], k: i, n: x.n, sec: Math.round(x.eff * 60) }); if (i < x.n && x.rec > 0) l.push({ t: 'rec', nom: N[1], sec: Math.round(x.rec * 60) }); } if (x.ret > 0) l.push({ t: 'ret', nom: 'Retour au calme', sec: Math.round(x.ret * 60) }); let d = 0; for (const e of l) { e.de = d; d += e.sec; } return l;
  }
  function conseil({ date, debut, course, histo, forme, facile, long, charge: ch }) {
    const cal = calendrier(debut, course), n = Math.floor(jours(lundi(debut), lundi(date)) / 7), raisons = [];
    const S = cal[borne(n, 0, cal.length - 1)], avant = n < 0, fini = n >= cal.length, passe = histo.filter(h => h.act !== 'rando' && h.act !== 'alpi' && h.min >= 8 && jours(new Date(h.date), date) >= 0).sort((a, b) => b.date - a.date);
    const arret = passe.length ? jours(new Date(passe[0].date), date) : null, ef = [facile + 30, facile + 75];
    const jourCourse = course && jours(date, course); 
    const res = { semaine: S, n, total: cal.length, avant, fini, arret, raisons, ef, type: 'ef', repos: false, cal, seuil: false };
    if (forme.malade) return { ...res, repos: true, titre: 'Repos', raisons: ['Tu te sens malade : pas de course aujourd’hui. Reprends en douceur une fois les symptômes passés, et vois un médecin si ça dure ou si tu as de la fièvre.'] };
    if (forme.douleur >= 2) return { ...res, repos: true, titre: 'Pas de course', raisons: [forme.douleur >= 3 ? 'Une douleur qui te fait boiter impose l’arrêt. Consulte si elle ne passe pas en 2 ou 3 jours.' : 'La douleur gêne ta foulée : repos aujourd’hui. Consulte si elle persiste plus de 2 ou 3 jours.'] };
    if (jourCourse === 0) return { ...res, repos: false, course: true, titre: 'Jour de course', type: 'course', min: 0, raisons: ['Suis ton plan du mode course.'] };
    const base = long ? { min: S.longue.min, detail: S.longue.note, type: 'long', dp: S.longue.dp } : { ...S.jeudi, dp: 0 }; let { min, detail, type, dp } = base, k = 1;
    if (long && !min) { min = 30; type = 'ef'; detail = ''; }
    if (jourCourse > 0 && jourCourse <= 2) { min = Math.min(min, 25); type = 'ef'; detail = ''; dp = 0; raisons.push('Ta course est dans ' + jourCourse + ' jour' + (jourCourse > 1 ? 's' : '') + ' : juste de quoi te dérouiller.'); }
    if (arret == null) raisons.push('Aucune course dans ton carnet : je suis le programme tel quel. Ajoute tes dernières sorties pour un conseil ajusté.');
    else if (arret === 0) return { ...res, repos: true, titre: 'Déjà couru aujourd’hui', raisons: ['Récupère : c’est là que tu progresses.'] };
    else if (arret > 56) { k = 0; min = 25; detail = 'alterne 3 min de course et 1 min de marche'; type = 'reprise'; dp = 0; raisons.push(arret + ' jours sans courir : on reprend en alternant course et marche.'); }
    else if (arret > 28) { k = .5; raisons.push(arret + ' jours sans courir : durée divisée par deux, sans intensité.'); }
    else if (arret > 14) { k = .65; raisons.push(arret + ' jours sans courir : un tiers de moins, sans intensité.'); }
    else if (arret > 9) { k = .8; raisons.push(arret + ' jours sans courir : un peu plus court, sans intensité.'); }
    if (arret > 9 && arret <= 56) { min *= k; detail = ''; type = 'ef'; dp = Math.round(dp * k / 50) * 50; }
    if (arret > 0 && arret <= 3 && passe[0].min >= 150) { min = 30; type = 'ef'; detail = ''; dp = 0; raisons.push('Tu as fait ' + hm(passe[0].min * 60) + ' il y a ' + arret + ' jour' + (arret > 1 ? 's' : '') + ' : un footing très court, ou du repos si les jambes sont lourdes.'); }
    if (arret === 1 && (type === 'vite' || type === 'cote')) { type = 'ef'; detail = ''; raisons.push('Tu as couru hier : l’intensité attendra.'); }
    const fatigue = (forme.sommeil === 1) + (forme.jambes === 1) + (forme.douleur === 1);
    if (fatigue && type !== 'reprise') { if (type === 'vite' || type === 'cote') { type = 'ef'; detail = ''; } min *= fatigue > 1 ? .6 : .8; const q = []; if (forme.sommeil === 1) q.push('mauvaise nuit'); if (forme.jambes === 1) q.push('jambes lourdes'); if (forme.douleur === 1) q.push('petite gêne'); raisons.push(q.join(', ').replace(/^./, c => c.toUpperCase()) + ' : plus court et tout en aisance.'); }
    const mois = passe.filter(h => jours(new Date(h.date), date) <= 30 && h.min > 0), maxi = mois.length >= 2 ? Math.max(...mois.map(h => h.min)) : 0;
    if (maxi && min > Math.max(30, maxi * 1.15)) { min = Math.max(30, maxi * 1.15); raisons.push('Ta plus longue sortie du mois fait ' + Math.round(maxi) + ' min : je ne dépasse pas 15 % de plus.'); }
    if (ch && ch.etat === 'vite' && type !== 'reprise') { type = 'ef'; detail = ''; min *= .7; dp = Math.round(dp * .7 / 50) * 50; raisons.push(`Ta charge des 7 derniers jours est ${Math.round((ch.r - 1) * 100)} % au-dessus de ton habitude : on allège.`); }
    min = Math.max(20, Math.round(min / 5) * 5); if (!raisons.length) raisons.push('Tu es dans le rythme : séance prévue par le programme.');
    const lent = arret > 14 || fatigue > 1; if (lent) { ef[0] += 15; ef[1] += 25; }
    const titre = type === 'reprise' ? 'Reprise douce' : type === 'long' ? 'Sortie longue' : type === 'vite' || type === 'cote' ? 'Séance qualité' : 'Footing facile';
    return { ...res, titre, type, min, detail, dp, seuilA: [Math.round(facile * .88), Math.round(facile * .93)], km: min * 60 / ((ef[0] + ef[1]) / 2) };
  }
  // projection d'un point sur une trace échantillonnée ; « vers » favorise la suite quand la trace repasse au même endroit
  function surTrace(pts, p, avant = null) {
    let m = Infinity, k = 0; for (let i = 0; i < pts.length; i++) { let d = dist(pts[i].p, p); if (avant != null) d += Math.abs(i - avant) > 0 ? Math.min(60, Math.abs(pts[i].d - pts[avant].d) * .02) : 0; if (d < m) { m = d; k = i; } }
    return { i: k, ecart: dist(pts[k].p, p) };
  }
  /* ---------- lecture d'une activité enregistrée ---------- */
  // points nettoyés : distance cumulée, altitude lissée, temps en mouvement (les arrêts de plus de 20 s sont retirés)
  function activite(pts) {
    const q = pts.filter(p => p.h), o = []; if (q.length < 3) return null; const zb = q.every(p => p.z != null) ? lisse(q.map(p => p.z), 4) : null; let d = 0, mv = 0;
    q.forEach((p, i) => { if (i) { const m = dist(q[i - 1].p, p.p), t = Math.max(0, (p.h - q[i - 1].h) / 1000); d += m; if (!(t > 20 && m / t < .35)) mv += t; } o.push({ p: p.p, d, t: (p.h - q[0].h) / 1000, mv, z: zb ? zb[i] : null }); }); return o;
  }
  const lit = (o, k, v, r) => { let a = 0, b = o.length - 1; if (v <= o[0][k]) return o[0][r]; if (v >= o[b][k]) return o[b][r]; while (b - a > 1) { const m = (a + b) >> 1; o[m][k] <= v ? a = m : b = m; } const e = o[b][k] - o[a][k]; return e ? o[a][r] + (o[b][r] - o[a][r]) * (v - o[a][k]) / e : o[a][r]; };
  // un bloc par kilomètre : temps, dénivelé, allure ramenée au plat
  function kilometres(o) {
    const D = o.at(-1).d, l = []; for (let k = 0; k * 1000 < D - 50; k++) { const a = k * 1000, b = Math.min(D, a + 1000), sec = lit(o, 'd', b, 'mv') - lit(o, 'd', a, 'mv'); let dp = 0, dm = 0, eq = 0; if (o[0].z != null) { const e = []; for (let x = a; x < b; x += 50) e.push(lit(o, 'd', x, 'z')); e.push(lit(o, 'd', b, 'z')); const n = denivele(e, 3); dp = n.dp; dm = n.dm; const pas = (b - a) / (e.length - 1); for (let i = 1; i < e.length; i++) eq += pas * facteurCourse((e[i] - e[i - 1]) / pas); } else eq = b - a; l.push({ n: k + 1, m: b - a, sec, dp, dm, al: sec / (b - a) * 1000, plat: sec / eq * 1000 }); } return l;
  }
  // meilleur temps sur chaque distance, départ n'importe où
  function records(o, dists = [400, 1000, 5000, 10000, 21097, 42195]) { const r = {}; for (const L of dists) { if (o.at(-1).d < L) continue; let j = 0, m = Infinity, w = 0; for (let i = 0; i < o.length; i++) { while (j < o.length && o[j].d - o[i].d < L) j++; if (j >= o.length) break; const x = o[j].d - o[j - 1].d, t = o[j].t - (x ? (o[j].d - o[i].d - L) / x * (o[j].t - o[j - 1].t) : 0) - o[i].t; if (t < m) { m = t; w = i; } } if (isFinite(m) && L / m < 9) r[L] = { sec: m, de: o[w].d }; } return r; }
  // montées franches : au moins 25 m de gain et 3 % de moyenne ; un petit replat ne les coupe pas
  function montees(o) {
    if (!o || o[0].z == null) return []; const pas = 25, D = o.at(-1).d, z = [], l = []; for (let x = 0; x <= D; x += pas) z.push(lit(o, 'd', x, 'z')); let i0 = 0, hi = 0;
    const clot = () => { let a = i0; while (a < hi - 4 && z[a + 4] - z[a] < 1.8) a++; const g = z[hi] - z[a], L = (hi - a) * pas; if (g >= 25 && L >= 200 && g / L >= .03) { l.push({ a: a * pas, b: hi * pas, L: (hi - a) * pas, dp: z[hi] - z[a] }); } };
    for (let i = 1; i < z.length; i++) { if (z[i] > z[hi]) hi = i; const g = z[hi] - z[i0], chute = z[hi] - z[i]; if (z[i] <= z[i0] && g < 25) { i0 = hi = i; } else if (chute > Math.max(10, g * .18)) { clot(); i0 = hi = i; } else if ((i - hi) * pas > 500) { clot(); i0 = hi = i; } } clot(); return l;
  }
  // temps mis par une activité sur une montée repérée ailleurs, ou null si elle n'y passe pas dans le bon sens
  function passage(o, m) { const pr = (p, de) => { let k = -1, e = 45; for (let i = de; i < o.length; i++) { const x = dist(o[i].p, p); if (x < e) { e = x; k = i; } else if (k >= 0 && x > 150) break; } return k; }; let a = pr(m.p0, 0), best = null; for (let essai = 0; a >= 0 && essai < 6; essai++) { const c = pr(m.pm, a), b = c > 0 ? pr(m.p1, c) : -1; if (b > a) { const L = o[b].d - o[a].d; if (Math.abs(L - m.L) < Math.max(80, m.L * .18)) { const s = o[b].t - o[a].t; if (s > 0 && (best == null || s < best)) best = s; } } let n = a + 1; while (n < o.length && dist(o[n].p, m.p0) < 90) n++; a = n < o.length ? pr(m.p0, n) : -1; } return best; }

  /* ---------- pendant la sortie : heure d'arrivée recalculée ---------- */
  // est : secondes estimées en chaque point. L'allure du jour prend le dessus à mesure qu'on avance.
  function projette(est, i, ecoule, but) { const tot = est.at(-1), fait = est[i]; if (!(tot > 0)) return null; const base = but ? but / tot : 1, reel = fait > 300 ? borne(ecoule / fait, .5, 3) : base, w = fait < 300 ? 0 : borne(fait / (tot * .3), .25, 1), k = base * (1 - w) + reel * w; return { k, reste: (tot - fait) * k, a: j => ecoule + (est[j] - fait) * k, avance: but ? fait * base - ecoule : null }; }

  /* ---------- « suis-je prêt ? » : l'objectif comparé aux six dernières semaines ---------- */
  function pret({ min, dp, km, histo, date, jour }) {
    const poids = h => h.act === 'rando' || h.act === 'alpi' ? .6 : 1, l = histo.map(h => ({ ...h, j: jours(new Date(h.date), date) })).filter(h => h.j >= 0 && h.j < 42 && h.min >= 15), sem = Array.from({ length: 6 }, (_, i) => l.filter(h => Math.floor(h.j / 7) === i));
    const long = Math.max(0, ...l.map(h => h.min * poids(h))), dmax = Math.max(0, ...l.map(h => h.dp || 0)), vol = sem.slice(0, 4).reduce((s, x) => s + x.reduce((a, h) => a + h.min * poids(h), 0), 0) / 4, dvol = sem.slice(0, 4).reduce((s, x) => s + x.reduce((a, h) => a + (h.dp || 0), 0), 0) / 4, reg = sem.filter(x => x.length >= 2).length;
    const but = { long: min < 90 ? min * .8 : borne(min * .62, 75, 300), dmax: dp * .55, vol: borne(min * (min < 180 ? 1.1 : .85), 60, 540), dvol: dp * .5, reg: 5 };
    const c = [{ k: 'long', nom: 'Plus longue sortie', a: long, b: but.long, u: 'min', p: .32 }, { k: 'dmax', nom: 'Plus gros dénivelé d’un coup', a: dmax, b: but.dmax, u: 'm', p: dp > km * 12 ? .22 : 0 }, { k: 'vol', nom: 'Volume par semaine', a: vol, b: but.vol, u: 'min', p: .22 }, { k: 'dvol', nom: 'Dénivelé par semaine', a: dvol, b: but.dvol, u: 'm', p: dp > km * 12 ? .12 : 0 }, { k: 'reg', nom: 'Semaines avec 2 sorties', a: reg, b: 5, u: 'sur 6', p: .12 }].filter(x => x.p).map(x => ({ ...x, r: x.b > 0 ? Math.min(1, x.a / x.b) : 1 }));
    const P = c.reduce((s, x) => s + x.p, 0), score = c.reduce((s, x) => s + x.r * x.p, 0) / P, mini = Math.min(...c.filter(x => x.k === 'long' || x.k === 'dmax').map(x => x.r)), reste = jour ? jours(date, jour) : null, manque = [...c].sort((a, b) => (1 - b.r) * b.p - (1 - a.r) * a.p)[0];
    // durée de sortie longue atteignable d'ici là : +10 % par semaine, une semaine sur quatre allégée, deux semaines d'affûtage
    const sems = reste != null ? Math.max(0, Math.floor(reste / 7) - 2) : null, att = sems != null ? Math.max(long, 40) * Math.pow(1.1, sems * .75) : null;
    return { score, niveau: !l.length ? 'vide' : score >= .85 && mini >= .8 ? 'oui' : score >= .62 && mini >= .5 ? 'presque' : 'non', c, manque, reste, faisable: att == null ? null : score >= .85 || att >= but.long, n: l.length };
  }

  /* ---------- meilleur créneau : chaque départ possible est noté sur toute sa durée ---------- */
  // h : heures {pluie, code, raf, res, neige} au point haut ; rend le meilleur départ du jour
  // plusieurs prévisions pour un même moment : médiane pour l'affichage, pire cas pour la sécurité, et liste des désaccords
  function croise(src) {
    const g = k => src.map(s => s[k]).filter(v => v != null && isFinite(v)).sort((a, b) => a - b), med = k => { const a = g(k); return a.length ? a.length % 2 ? a[a.length >> 1] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2 : null; }, mx = k => { const a = g(k); return a.length ? a.at(-1) : null; }, mn = k => { const a = g(k); return a.length ? a[0] : null; }, c = g('code'), or = c.filter(x => x >= 95).length, div = [], R = Math.round;
    if (or && or < c.length) div.push(`orage selon ${or} source${or > 1 ? 's' : ''} sur ${c.length}`); if (mx('raf') >= 45 && mx('raf') - mn('raf') >= 25) div.push(`rafales de ${R(mn('raf'))} à ${R(mx('raf'))} km/h`); if (mx('mm') >= 3 && mx('mm') - mn('mm') >= Math.max(3, mx('mm') * .6)) div.push(`pluie de ${R(mn('mm'))} à ${R(mx('mm'))} mm`); if (mx('neige') >= 5 && mx('neige') - mn('neige') >= mx('neige') * .6) div.push(`neige de ${R(mn('neige'))} à ${R(mx('neige'))} cm`); if (g('t').length > 1 && mx('t') - mn('t') >= 6) div.push(`température de ${R(mn('t'))} à ${R(mx('t'))}°`);
    return { n: src.length, src, div, or, nor: c.length, t: med('t'), tmin: mn('tmin'), r: mn('r'), mm: med('mm'), mmMax: mx('mm'), neige: med('neige'), neigeMax: mx('neige'), v: med('v'), raf: mx('raf'), iso: med('iso'), code: or ? 95 : c.length ? c[Math.min(c.length - 1, c.length >> 1)] : null };
  }
  // signaux nivologiques simples ; retenus dès qu'une majorité de modèles les voit, ou qu'un seul en voit beaucoup
  function signes(M) {
    if (!M.length) return []; const o = [], md = k => { const a = M.map(m => m[k]).sort((x, y) => x - y); return a[a.length >> 1]; }, mx = k => Math.max(...M.map(m => m[k])), R = Math.round, n = Math.max(md('n72'), mx('n72') * .7); if (n >= 25) o.push(`environ ${R(n)} cm de neige fraîche en 3 jours`); else if (md('n24') >= 15) o.push(`environ ${R(md('n24'))} cm de neige fraîche en 24 h`);
    if (mx('vent') >= 50 && md('n72') >= 5) o.push(`vent jusqu’à ${R(mx('vent'))} km/h sur neige récente : plaques possibles`); if (md('doux') >= 6 && md('tx') > -1) o.push(`redoux de ${R(md('doux'))}° en 24 h`); if (md('pl') >= 3) o.push(`${R(md('pl'))} mm de pluie sur la neige`); return o;
  }
  function creneau(h, jour, duree, sol) {
    let best = null; const n = Math.max(1, Math.ceil(Math.min(duree, 14 * 60) / 60)); for (let d = 5; d <= 16; d++) {
      const f = h.slice(jour * 24 + d, jour * 24 + d + n + 1); if (f.length < n) break; const mx = k => Math.max(...f.map(x => x[k] ?? 0)), mn = k => Math.min(...f.map(x => x[k] ?? 99)), pl = f.reduce((s, x) => s + (x.pluie || 0), 0), fin = d * 60 + duree, r = []; let p = 0; const aj = (v, t, g) => { p += v; r.push({ t, g }); };
      { const og = f.filter(x => x.code >= 95), w = og.length ? Math.max(...og.map(x => x.or ? x.or / x.nor : 1)) : 0; if (w >= .4) aj(60, 'orage prévu', 2); else if (w) aj(32, 'orage possible', 1); } const raf = mx('raf'); if (raf >= 70) aj(45, `rafales à ${Math.round(raf)} km/h`, 2); else if (raf >= 45) aj(18, `rafales à ${Math.round(raf)} km/h`, 1); if (pl >= 8) aj(30, `${Math.round(pl)} mm de pluie`, 2); else if (pl >= 1.5) aj(8 + pl * 2, `${Math.round(pl)} mm de pluie`, 1);
      const fr = mn('res'), ch = mx('res'); if (fr <= -15) aj(35, `ressenti ${Math.round(fr)} °C`, 2); else if (fr <= -7) aj(12, `ressenti ${Math.round(fr)} °C`, 1); if (ch >= 33) aj(35, `ressenti ${Math.round(ch)} °C`, 2); else if (ch >= 28) aj(14, `ressenti ${Math.round(ch)} °C`, 1); if (f.some(x => x.code === 45 || x.code === 48)) aj(12, 'brouillard', 1);
      if (sol && duree < 14 * 60) { if (fin > sol.coucher) aj(fin > sol.coucher + 60 ? 40 : 22, `arrivée de nuit (${heure(fin)})`, fin > sol.coucher + 60 ? 2 : 1); if (d * 60 < sol.lever - 20) aj(6 + (sol.lever - d * 60) / 20, 'départ à la frontale', 1); } p += Math.abs(d - 9) * .6; if (!best || p < best.p) best = { p, d: d * 60, fin, r: r.sort((a, b) => b.g - a.g) }; }
    if (best) best.feu = best.r.some(x => x.g === 2) || best.p > 45 ? 'rouge' : best.r.length ? 'orange' : 'vert'; return best;
  }

  /* ---------- plusieurs jours : coupe le parcours en étapes de durée voisine, si possible à un refuge ---------- */
  function decoupe(cum, D, minJour, refuges) { const T = cum.at(-1), n = Math.max(1, Math.ceil(T / 60 / minJour - .15)), a = d => cum[borne(Math.round(d / D * (cum.length - 1)), 0, cum.length - 1)], dist_ = t => { let i = cum.findIndex(x => x >= t); return i / (cum.length - 1) * D; }, o = []; let deb = 0; for (let k = 1; k < n; k++) { const ideal = deb + (T - deb) / (n - k + 1), tol = (T / n) * .4, c = refuges.map(r => ({ r, t: a(r.d) })).filter(x => x.t > deb + T / n * .35 && Math.abs(x.t - ideal) < tol).sort((x, y) => Math.abs(x.t - ideal) - Math.abs(y.t - ideal))[0]; const d = c ? c.r.d : dist_(ideal); o.push({ d: Math.round(d), refuge: !!c }); deb = a(d); } return o; }
  const dansPoly = (p, polys) => polys.some(po => { let d = false; for (const r of po) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) d = !d; return d; });
  return { croise, signes, dist, cap, vers, longueur, echantillonne, lisse, denivele, facteurCourse, secMarche, temps, equiv, apprend, charge, poids, seance, etapesSeance, hm, heure, allure, besoins, planRavito, soleil, calendrier, conseil, surTrace, dansPoly, activite, lit, kilometres, records, montees, passage, projette, pret, creneau, decoupe, borne, jours, lundi, P };
})();
if (typeof module !== 'undefined') module.exports = Calc;
