// Programme et coach, calculs purs : objectif, séances faites, reprise, allures et charge. Aucun accès à la page ni au réseau.
'use strict';
const Plan = (() => {
  const { borne, jours, lundi, equiv, hm } = Calc, cinq = v => Math.round(v / 5) * 5, cinquante = v => Math.round(v / 50) * 50, plus = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
  const interp = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t.at(-1)[1]; };
  /* ---------- modèle de 34 semaines : [séance min, détail, type, sortie longue min, D+, allégée, note] ----------
     La sortie longue y monte à 3 h 30 et +1000 m ; « adapte » la ramène à ce que demande la course. */
  const P = [
    [35, '', 'ef', 50], [40, '', 'ef', 55], [40, '', 'ef', 60], [30, '', 'ef', 45, 0, 1], [40, '4 lignes droites', 'ef', 65], [45, '4 lignes droites', 'ef', 70], [45, '6 lignes droites', 'ef', 75], [35, '', 'ef', 50, 0, 1],
    [45, 'fartlek 6 × 1 min', 'vite', 75], [45, 'fartlek 8 × 1 min', 'vite', 80], [50, '6 montées de 1 min', 'cote', 90], [40, '', 'ef', 60, 0, 1], [50, '3 × 6 min au seuil', 'vite', 90, 200], [50, '8 × 1 min 30 en montée', 'cote', 100, 200], [55, '3 × 8 min au seuil', 'vite', 105, 250], [40, '', 'ef', 70, 0, 1],
    [55, '8 × 2 min en montée', 'cote', 105, 300], [60, '3 × 10 min au seuil', 'vite', 120, 400], [60, '10 × 2 min en montée', 'cote', 135, 500], [45, '', 'ef', 90, 0, 1], [60, '4 × 8 min au seuil', 'vite', 150, 600], [60, '6 × 4 min en montée', 'cote', 150, 650], [60, '2 × 15 min au seuil', 'vite', 165, 700], [45, '', 'ef', 105, 0, 1],
    [60, '8 × 3 min en montée', 'cote', 180, 800], [60, '3 × 12 min au seuil', 'vite', 180, 800], [45, '', 'ef', 90, 0, 1], [60, '10 × 2 min en montée', 'cote', 195, 950], [60, '3 × 12 min au seuil', 'vite', 210, 1000, 0, 'Répétition générale : sac, tenue, ravitos'], [60, '6 × 4 min en montée', 'cote', 150, 500], [45, '', 'ef', 120, 0, 1], [50, '2 × 10 min au seuil', 'vite', 120], [40, '4 lignes droites', 'ef', 75], [30, '4 lignes droites', 'ef', 0, 0, 0, 'Course']
  ].map((l, i) => ({ s: i + 1, jeudi: { min: l[0], detail: l[1], type: l[2] }, longue: { min: l[3], dp: l[4] || 0, note: l[6] || '' }, allegee: !!l[5], phase: i < 8 ? 'Base' : i < 16 ? 'Développement' : i < 24 ? 'Spécifique' : 'Préparation course' }));

  // ce que demande la course. c : {km, dp, min : durée estimée}
  function cible(c) {
    if (!c || !(c.km > 0) || !(c.min > 0)) return { L: 210, dp: 1000, k: 1, plat: false, min: null };
    const L = cinq(interp([[60, 75], [120, 110], [240, 165], [360, 224], [485, 300]], c.min)), plat = (c.dp || 0) / c.km < 10;
    return { L, plat, min: c.min, k: c.min < 75 ? .8 : c.min < 150 ? .9 : c.min < 480 ? 1 : 1.2, dp: plat ? 0 : cinquante(Math.min(Math.max(c.dp * .55, Math.min(c.dp * .65, c.dp / c.min * L)), L / 60 * 500)) };
  }
  function adapte(x, b) {
    const j = { ...x.jeudi }, l = { ...x.longue };
    const g = Calc.seance(j); if (b.plat && j.type === 'cote') { j.detail = `${g.n} × ${Math.floor(g.eff)} min${g.eff % 1 ? ' 30' : ''} vite`; j.type = 'vite'; }
    const mini = g && g.genre !== 'reprise' ? 15 + g.n * g.eff + (g.n - 1) * g.rec + 5 : 0; j.min = Math.max(cinq(j.min * b.k), g && g.eff < 1 ? 0 : cinq(mini + 2));
    if (l.min) { l.min = cinq(50 + (l.min - 50) * (b.L - 50) / 160); l.dp = cinquante(l.dp * b.dp / 1000); } if (x.s === 29 && b.min && b.min < 180) l.note = ''; return { ...x, jeudi: j, longue: l };
  }
  // Course plus tard : on répète des blocs S21-S24. Course plus tôt : on enlève du développement, puis de la base, et la fin reste entière.
  function calendrier(debut, course) {
    let l = P.map(x => ({ ...x }));
    if (course) {
      const n = Math.max(1, Math.round(jours(lundi(debut), lundi(course.date)) / 7) + 1); let q = n - l.length;
      if (q > 0) { const bloc = P.slice(20, 24), ins = []; while (q >= 4) { ins.push(...bloc); q -= 4; } if (q) ins.push(...bloc.slice(4 - q)); l.splice(24, 0, ...ins.map(x => ({ ...x }))); }
      else if (q < 0) { let m = -q; const a = Math.min(m, 8); l.splice(16 - a, a); m -= a; if (m) { const b = Math.min(m, 7); l.splice(8 - b, b); m -= b; } if (m) l.splice(0, m); }
    }
    const b = cible(course); return l.map((x, i) => ({ ...adapte(x, b), n: i + 1 }));
  }

  /* ---------- lecture des sorties ---------- */
  const court = h => h.act !== 'rando' && h.act !== 'alpi', vaut = h => h.min * (court(h) ? 1 : .6);
  const lis = (histo, date) => histo.map(h => ({ ...h, j: jours(new Date(h.date), date) })).filter(h => h.j >= 0 && h.min >= 8).sort((a, b) => a.j - b.j || b.date - a.date);
  // durée que le corps connaît déjà : la plus longue des six dernières semaines, sinon la moitié d'avant
  function niveau(l) { const m = (a, b) => Math.max(0, ...l.filter(h => h.j >= a && h.j < b).map(vaut)); return Math.max(m(0, 42), m(42, 180) * .5) || null; }
  // dernière coupure de plus de 9 jours : la reprise dure 1, 3, 4 ou 6 semaines selon sa longueur
  function reprise(l) {
    const c = l.filter(court); if (!c.length) return null; const R = (g, j) => { const [k, d] = g > 56 ? [.4, 42] : g > 28 ? [.5, 28] : g > 14 ? [.6, 21] : [.8, 7]; return j < d ? { g, j, k, d } : null; };
    if (c[0].j > 9) return { ...R(c[0].j, 0), encours: true }; for (let i = 1; i < c.length && c[i - 1].j < 42; i++) if (c[i].j - c[i - 1].j > 9) { const r = R(c[i].j - c[i - 1].j, c[i - 1].j); return r && { ...r, m: Math.max(...c.slice(0, i).map(h => h.min)) }; } return null;
  }
  // moins de temps : moins de répétitions, et plus d'intensité du tout sous deux
  function tient(j) { if (j.type !== 'vite' && j.type !== 'cote') return; const g = Calc.seance(j); if (!g || !g.n) return; const n = Math.floor((j.min - 20 + g.rec + 3) / (g.eff + g.rec)); if (n >= g.n) return; if (n < 2) { j.detail = ''; j.type = 'ef'; } else j.detail = j.detail.replace(/\d+/, n); }
  const MARCHE = [[25, 3], [30, 5], [35, 8]];
  // une semaine du programme, ramenée à ce que le corps peut encaisser. cap : durée permise, r : reprise, av : jours d'avance
  function dose(x, cap, r, av) {
    // depuis le retour, jamais plus d'un tiers au-dessus de la plus longue sortie déjà refaite
    if (r && r.m && r.d > 7 && r.j < r.d) cap = Math.min(cap ?? 999, Math.max(40, r.m * 1.3 * Math.pow(1.2, av / 7)));
    const s = { ...x, jeudi: { ...x.jeudi }, longue: { ...x.longue } }, veut = x.longue.min; if (cap != null) { s.jeudi.min = Math.min(s.jeudi.min, Math.max(30, cap)); if (veut) s.longue.min = Math.min(veut, Math.max(35, cap)); }
    const j = r ? r.j + av : 0;
    if (r && j < r.d) {
      const w = Math.floor(j / 7); if (r.g > 56 && w < 3) { const [m, c] = MARCHE[w]; s.jeudi = { min: m, detail: `alterne ${c} min de course et 1 min de marche`, type: 'reprise' }; if (veut) s.longue = { ...s.longue, min: m + 5, dp: 0, note: '', marche: s.jeudi.detail }; s.reprise = true; return s; }
      const f = r.k + (1 - r.k) * j / r.d; s.jeudi.min *= f; if (s.longue.min) s.longue.min *= f; if (j < r.d / 2 || r.g > 56) { s.jeudi.detail = ''; s.jeudi.type = 'ef'; } s.reprise = true;
    }
    s.jeudi.min = Math.max(20, cinq(s.jeudi.min)); tient(s.jeudi); if (veut) { s.longue.min = Math.max(25, cinq(s.longue.min)); s.longue.dp = cinquante(s.longue.dp * Math.min(1, s.longue.min / veut)); if (s.longue.min < veut * .8) s.longue.note = ''; } return s;
  }
  // séance et sortie longue de la semaine, comparées aux sorties enregistrées : fait, court ou non
  function bilanSemaine(s, l) {
    const t = [...l].sort((a, b) => vaut(b) - vaut(a)), o = { n: l.length, longue: null, jeudi: null }; let reste = t;
    // une sortie seule en semaine compte comme la séance, sauf si elle est nettement plus longue
    if (s.longue.min) { const h = t[0], we = h && [0, 6].includes(new Date(h.date).getDay()), v = h && (we || t.length > 1 || vaut(h) >= s.jeudi.min * 1.25) ? vaut(h) / s.longue.min : 0; o.longue = v >= .75 ? 'fait' : v >= .5 && t.length > 1 ? 'court' : 'non'; if (o.longue !== 'non') reste = t.slice(1); }
    const q = reste.find(h => court(h)); o.jeudi = q && q.min >= s.jeudi.min * .6 ? 'fait' : q ? 'court' : 'non'; return o;
  }

  /* ---------- allures ---------- */
  // effort ressenti : une sortie « dure » va plus vite que l'allure facile, on la ramène
  const RAL = { 2: .98, 4: 1.03, 7: 1.12, 9: 1.22 };
  /* facile : réglage (s/km sur 5 km). histo : sorties, avec sec et eq (km ramenés au plat) quand le GPS les donne. vma : {v, j}
     rend la plage d'endurance et celle du seuil */
  function allures(l, facile, vma) {
    const e0 = facile * 1.13, x = []; for (const h of l) { if (h.j > 75 || !court(h) || !(h.km > 0)) continue; const eq = h.eq || equiv(h.km, h.dp || 0), a = (h.sec || h.min * 60) / eq; if (eq < 2.5 || a < 160 || a > 900) continue; x.push({ a: a * (RAL[h.rpe] || 1) / (eq > 12 ? Math.pow(eq / 12, .06) : 1), w: Math.pow(.5, h.j / 30) * (h.act === 'trail' ? .7 : 1) / (1 + (h.dp || 0) / h.km / 25) }); }
    const test = vma && vma.v > 0 && vma.j <= 120 ? 3600 / (vma.v * .66) : null; let E = e0, n = 0;
    if (x.length >= 3) { n = x.length; x.sort((p, q) => p.a - q.a); const W = x.reduce((s, p) => s + p.w, 0); let s = 0, m = x.at(-1).a; for (const p of x) { s += p.w; if (s >= W / 2) { m = p.a; break; } } const wt = test ? 1 : 0, w0 = test ? 0 : .4; E = Math.exp((W * Math.log(m) + wt * Math.log(test || 1) + w0 * Math.log(e0)) / (W + wt + w0)); } else if (test) E = test;
    const f = E / 1.13; return { n, test: !!test, src: n ? 'sorties' : test ? 'test' : 'reglage', E, facile: f, ef: [Math.round(E * .955), Math.round(E * 1.055)], seuil: test ? [Math.round(3600 / (vma.v * .89)), Math.round(3600 / (vma.v * .83))] : [Math.round(f * .88), Math.round(f * .93)] };
  }
  // kilomètres faits en « min » à l'allure e, montée comprise
  function distance(min, e, dp) { const q = min * 60 / e; if (!dp) return q; let a = 0, b = q * 1.2; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; equiv(m, dp) > q ? b = m : a = m; } return a; }

  /* ---------- charge : durée × effort ressenti, 7 derniers jours contre la moyenne des 4 semaines d'avant ---------- */
  const EFFORT = { route: 4, trail: 4, rando: 3, alpi: 4 }, poids = h => h.min * (h.rpe || h.rc || EFFORT[h.act] || 4);
  // autres sports : durée par défaut et part comptée, car ils fatiguent moins les jambes que la course
  const AUTRES = { salle: [60, .6], escalade: [90, .5], velo: [60, .7], natation: [45, .3], ski: [180, .8], collectif: [75, .9], bas: [20, .8], gainage: [15, .4], mobilite: [20, 0], autre: [60, .6] }, poidsA = a => { const t = AUTRES[a.k] || AUTRES.autre; return (a.min || t[0]) * (a.rpe || 4) * t[1]; };
  function charge(histo, autres, date) {
    const l = histo.map(h => ({ j: jours(new Date(h.date), date), c: poids(h) })), a = (autres || []).map(h => ({ j: jours(h.jour, date), c: poidsA(h) })).filter(h => h.c > 0 && h.j >= 0), som = (l, x, y) => l.filter(h => h.j >= x && h.j < y).reduce((s, h) => s + h.c, 0), tous = [...l, ...a].filter(h => h.j >= 0 && h.j < 35);
    // sport noté depuis moins de trois semaines : il se voit dans le graphique, mais ne fait pas encore monter l'alerte
    const u = a.some(h => h.j >= 21) ? tous : l.filter(h => h.j >= 0), sem = som(u, 0, 7), av = [1, 2, 3, 4].map(i => som(u, i * 7, i * 7 + 7)), hab = av.reduce((x, y) => x + y, 0) / 4, act = av.filter(x => x > 0).length, r = hab ? sem / hab : null;
    const jrs = Array.from({ length: 28 }, (_, i) => som(tous, 27 - i, 28 - i)); return { sem, hab, r, jrs, autre: som(a, 0, 7), neuf: a.length > 0 && u !== tous, etat: act < 2 || hab < 80 ? 'peu' : r > 1.5 ? 'vite' : r > 1.3 ? 'haut' : r < .7 ? 'bas' : 'ok' };
  }

  /* ---------- le programme, recalé sur les sorties ---------- */
  function programme({ date, debut, course, histo }) {
    const passee = course && jours(date, course.date) < 0 ? course : null; let c = passee ? null : course, recup = 0;
    if (passee) { const d = -jours(date, course.date); recup = !(course.min > 0) ? 10 : course.min < 75 ? 5 : course.min < 180 ? 10 : course.min < 480 ? 14 : 21; debut = lundi(plus(course.date, recup + 6)); recup = d <= recup ? { d, total: recup } : 0; }
    if (c && lundi(c.date) < lundi(debut)) debut = date;
    const cal = calendrier(debut, c), L0 = lundi(debut), L = lis(histo, date), W = Math.floor(jours(L0, lundi(date)) / 7), ici = (date.getDay() + 6) % 7, de = w => L.filter(h => { const x = Math.floor((h.j - ici + 6) / 7); return W - x === w; });
    // sans course datée, une semaine entière sans courir décale le programme au lieu d'être sautée
    const prem = L.filter(court).at(-1), w0 = prem ? Math.max(0, W - Math.floor((prem.j - ici + 6) / 7)) : W, vide = []; if (!c && prem) for (let w = w0; w < W; w++) if (!de(w).some(court)) vide.push(w);
    const idx = w => w - vide.filter(v => v < w).length, n = idx(W), fini = n >= cal.length, avant = W < 0;
    const l = cal.map((x, i) => ({ ...x, veut: x.longue.min, brut: x.jeudi })), k = borne(n, 0, cal.length - 1);
    // semaines passées : telles que le coach les demandait alors
    if (!avant && !fini) for (let w = Math.max(0, W - 6, prem ? w0 : W); w < W; w++) { if (vide.includes(w)) continue; const i = idx(w), t = lis(histo.filter(h => new Date(h.date) < plus(L0, w * 7)), plus(L0, w * 7)), nv = niveau(t), s = dose(cal[i], nv ? nv * 1.15 : c && cal.length < 34 ? 60 : null, reprise(t), 0); l[i] = { ...l[i], ...s, bilan: bilanSemaine(s, de(w)) }; }
    const B = l.slice(Math.max(0, n - 4), Math.max(0, n)).map(x => x.bilan).filter(Boolean), pts = B.flatMap(b => [b.jeudi, b.longue]).filter(Boolean), faits = pts.filter(x => x === 'fait').length, demi = pts.filter(x => x === 'court').length, reg = pts.length >= 4 ? { faits, demi, total: pts.length, r: (faits + demi / 2) / pts.length } : null;
    // semaine en cours et suivantes : montée de 12 % par semaine à partir de ce qui est déjà acquis
    const niv = niveau(L), rep = reprise(L), tenu = !!(reg && reg.r < .5); let cap = niv ? niv * (tenu || rep ? 1 : 1.15) : c && cal.length < 34 || !c && passee ? 60 : null;
    if (!fini) for (let i = k; i < l.length; i++) { l[i] = { ...l[i], ...dose(cal[i], cap, rep, avant ? 0 : (i - k) * 7) }; if (i === k && !avant) { l[i].bilan = bilanSemaine(l[i], de(W)); l[i].encours = true; if (cap != null) cap = Math.max(cap, niv || 0); } if (cap != null && !l[i].allegee) cap *= 1.12; }
    const b = cible(c), haut = Math.max(0, ...l.slice(k).map(x => x.longue.min)), hdp = Math.max(0, ...l.slice(k).map(x => x.longue.dp)); return { cal: l, n, k, W, avant, fini, recup, reg, niv, rep, tenu, vides: vide.length, L, vise: c, but: { ...b, haut, hdp, reste: c ? l.length - k : null } };
  }

  /* Le conseil du jour. forme : {sommeil:1-3, jambes:1-3, douleur:0-3, malade, pouls} ; autres : [{k, jour, min, rpe}] */
  function conseil({ date, debut, course, histo, autres = [], forme, facile, vma, long, place = null }) {
    const p = programme({ date, debut, course, histo }), { L, cal, rep } = p, S = cal[p.k], c = L.filter(court), arret = c.length ? c[0].j : null, al = allures(L, facile, vma), ef = [...al.ef], ch = charge(histo, autres, date), raisons = [], J = p.vise ? jours(date, p.vise.date) : null, b = S.bilan || {};
    const res = { ...p, semaine: S, total: cal.length, arret, raisons, ef, al, seuilA: al.seuil, charge: ch, type: 'ef', repos: false }, stop = (titre, ...r) => ({ ...res, repos: true, titre, raisons: r }), pl = n => n > 1 ? 's' : '';
    if (forme.malade) return stop('Repos', 'Tu te sens malade : pas de course aujourd’hui. Reprends en douceur une fois les symptômes passés, et vois un médecin si ça dure ou si tu as de la fièvre.');
    if (forme.douleur >= 2) return stop('Pas de course', forme.douleur >= 3 ? 'Une douleur qui te fait boiter impose l’arrêt. Consulte si elle ne passe pas en 2 ou 3 jours.' : 'La douleur gêne ta foulée : repos aujourd’hui. Consulte si elle persiste plus de 2 ou 3 jours.');
    if (J === 0) return { ...res, course: true, titre: 'Jour de course', type: 'course', min: 0, raisons: ['Suis ton plan du mode course.'] };
    if (arret === 0) return stop('Déjà couru aujourd’hui', 'Récupère : c’est là que tu progresses.');
    if (p.recup && p.recup.d <= p.recup.total / 3) return stop('Récupération', `Course il y a ${p.recup.d} jour${pl(p.recup.d)} : marche, dors et mange bien. Tu recourras doucement dans quelques jours.`);
    let { min, detail, type } = S.jeudi, dp = 0; if (long) { min = S.longue.min; detail = S.longue.marche || S.longue.note; type = S.longue.marche ? 'reprise' : 'long'; dp = S.longue.dp; if (!min) { min = 30; type = 'ef'; detail = ''; } }
    const pas = [{ t: 'Prévu au programme', min: long && S.veut ? S.veut : long ? min : S.brut.min, k: 0 }]; res.pas = pas;
    // chaque règle qui change la durée ou l'intensité laisse une ligne
    let der = long ? type : S.brut.type; const vu = t => { const m = Math.max(20, cinq(min)), v = pas.at(-1).min, i = (der === 'vite' || der === 'cote') && type !== 'vite' && type !== 'cote'; if (m !== v || i) pas.push({ t, min: m, pc: v ? Math.round((m / v - 1) * 100) : 0, doux: i }); der = type; };
    vu(rep ? 'Reprise après une coupure' : 'Selon tes dernières sorties');
    const doux = (m = min) => { type = 'ef'; detail = ''; dp = 0; min = Math.min(min, m); };
    if (p.recup) { doux(30); min = 30; raisons.push(`Ta course date de ${p.recup.d} jours : encore ${p.recup.total - p.recup.d + 1} jour${pl(p.recup.total - p.recup.d + 1)} de footings courts et faciles.`); }
    else if (J > 0 && J <= 2) { doux(25); raisons.push('Ta course est dans ' + J + ' jour' + pl(J) + ' : juste de quoi te dérouiller.'); }
    else if (long ? b.longue === 'fait' : b.jeudi === 'fait') { doux(40); raisons.push(long ? 'Ta sortie longue de la semaine est faite : un footing facile, ou du repos.' : 'Ta séance de la semaine est faite : un footing facile en plus, ou du repos.'); }
    vu(p.recup ? 'Récupération après ta course' : J > 0 && J <= 2 ? 'Course dans moins de trois jours' : 'Déjà fait cette semaine');
    if (place && place.allege && type !== 'reprise') { doux(); min *= .6; raisons.push('Un autre sport est prévu aujourd’hui : course plus courte et facile.'); vu('Autre sport le même jour'); } else if (place && place.doux && (type === 'vite' || type === 'cote')) { doux(); raisons.push('Autre effort juste avant ou juste après : pas d’intensité.'); vu('Effort dur à côté'); }
    if (arret == null) raisons.push('Aucune course enregistrée : je suis le programme tel quel. Ajoute tes dernières sorties pour un conseil ajusté.');
    else if (rep && rep.encours) raisons.push(rep.g > 56 ? `${rep.g} jours sans courir : on reprend en alternant course et marche, puis on remonte sur 6 semaines.` : `${rep.g} jours sans courir : on reprend plus court et sans intensité, puis on remonte sur ${rep.d / 7} semaine${pl(rep.d / 7)}.`);
    else if (rep && rep.d < 14) raisons.push(`Reprise après ${rep.g} jours d’arrêt : cette semaine, un peu plus court et sans forcer.`);
    else if (rep) raisons.push(`Reprise après ${rep.g} jours d’arrêt, semaine ${Math.floor(rep.j / 7) + 1} sur ${rep.d / 7} : la durée remonte peu à peu.`);
    if (arret > 0 && arret <= 3 && c[0].min >= 150) { doux(30); raisons.push('Tu as fait ' + hm(c[0].min * 60) + ' il y a ' + arret + ' jour' + pl(arret) + ' : un footing très court, ou du repos si les jambes sont lourdes.'); vu('Grosse sortie récente'); }
    const vif = () => type === 'vite' || type === 'cote', dur = c.filter(h => h.j <= 7 && h.rpe >= 7), jambes = autres.find(a => (a.k === 'bas' || a.k === 'salle' || a.k === 'velo') && a.rpe >= 7 && jours(a.jour, date) >= 0 && jours(a.jour, date) <= 1);
    if (vif() && arret === 1) { doux(); raisons.push('Tu as couru hier : l’intensité attendra.'); vu('Tu as couru hier'); }
    if (vif() && c.filter(h => h.j < 28).length < 4 && c.length) { doux(); if (!rep) raisons.push('Moins de 4 courses en 4 semaines : on construit d’abord l’endurance.'); vu('Endurance d’abord'); }
    if (c.length > 1 && dur.length > 1 && c[0].rpe >= 7 && c[1].rpe >= 7 || c.length && c[0].rpe >= 9 && arret <= 2) { doux(40); raisons.push(c[0].rpe >= 9 ? 'Ta dernière sortie était à fond : aujourd’hui, court et tranquille.' : 'Tes deux dernières sorties étaient dures : aujourd’hui, court et tranquille.'); vu('Dernières sorties dures'); }
    if (jambes && type !== 'reprise') { if (vif()) doux(); min *= .85; raisons.push('Muscu ou vélo intense juste avant : tes jambes ont déjà travaillé, on allège.'); vu('Muscu ou vélo intense'); }
    const q = []; if (forme.sommeil === 1) q.push('mauvaise nuit'); if (forme.jambes === 1) q.push('jambes lourdes'); if (forme.douleur === 1) q.push('petite gêne'); if (forme.pouls) q.push('cœur au repos plus haut que d’habitude');
    if (q.length) { if (type !== 'reprise') { if (vif() || type === 'long' && q.length > 1) { type = 'ef'; detail = ''; } dp = cinquante(dp * .6); } min *= q.length > 1 ? .6 : .8; const Q = q.join(', ').replace(/^./, c => c.toUpperCase()); raisons.unshift(Q + ' : plus court et tout en aisance.'); vu(Q); }
    if (ch.etat === 'vite' && type !== 'reprise') { type = 'ef'; detail = ''; min *= .7; dp = cinquante(dp * .7); raisons.push(`Ta charge des 7 derniers jours est ${Math.round((ch.r - 1) * 100)} % au-dessus de ton habitude : on allège.`); vu('Charge en forte hausse'); }
    if (p.tenu && !rep) raisons.push(`${p.reg.faits} séance${pl(p.reg.faits)} faite${pl(p.reg.faits)} sur ${p.reg.total} en 4 semaines : je garde la durée stable. Retrouve d’abord ton rythme.`);
    else if (type === 'long' && !rep && p.niv && S.longue.min < S.veut * .9) raisons.push(`Ta plus longue sortie récente vaut ${hm(p.niv * 60)} : j’allonge peu à peu, 15 % de plus au maximum.`);
    min = Math.max(20, cinq(min)); if (!raisons.length) raisons.push('Tu es dans le rythme : séance prévue par le programme.');
    if (arret > 14 || q.length > 1) { ef[0] += 15; ef[1] += 25; }
    const titre = type === 'reprise' ? 'Reprise douce' : type === 'long' ? 'Sortie longue' : vif() ? 'Séance qualité' : 'Footing facile'; return { ...res, titre, type, min, detail, dp, km: distance(min, (ef[0] + ef[1]) / 2 * (type === 'reprise' ? 1.15 : 1), dp) };
  }
  /* ---------- placement dans la semaine ----------
     s, l : minutes de la séance et de la sortie longue (0 : rien à placer). jours : jours permis, 0 lundi à 6 dimanche. acts : autres sports de chaque jour.
     Un autre sport prend le jour : la course va ailleurs, au plus près. Sans autre choix, elle reste et devient plus courte et facile. */
  const bloque = a => poidsA(a) >= 60, lourd = a => poidsA(a) >= 220;
  function place({ s, l, dur, jours: ok, acts, pref = null, fixe = {}, course = null, avant = null, faits = [], des = 0 }) {
    const J = [0, 1, 2, 3, 4, 5, 6], pris = J.map(d => acts[d].some(bloque)), veille = d => d > 0 && acts[d - 1].some(lourd), libre = d => d >= des && !faits.includes(d) && (course == null || d < course);
    const choix = (v, f) => !v ? [null] : f != null && libre(f) ? [f] : [...J.filter(d => libre(d) && ok.includes(d)), null], cp = pref ?? (ok.includes(6) || !ok.length ? 6 : ok.includes(5) ? 5 : ok.at(-1));
    const proche = d => faits.some(f => Math.abs(f - d) === 1) || avant != null && d - avant === 1, cout = (d, cible, dure) => (d === cible ? 0 : .4 + Math.abs(d - cible) * .3) + (pris[d] ? 20 : 0) + (proche(d) ? 4 : 0) + (dure && veille(d) ? 2 : 0) + (course != null && course - d <= 2 ? 6 : 0);
    let best = null; for (const a of choix(s, fixe.s)) for (const b of choix(l, fixe.l)) { if (a != null && a === b) continue; const c = (a == null ? s ? 45 : 0 : cout(a, 3, dur)) + (b == null ? l ? 70 : 0 : cout(b, cp, true)) + (a != null && b != null && Math.abs(a - b) === 1 ? 5 : 0); if (!best || c < best.c - 1e-9) best = { c, a, b }; }
    const dit = (d, autre) => d == null ? null : { d, allege: pris[d], doux: pris[d] || proche(d) || autre != null && Math.abs(autre - d) === 1 || veille(d) }; if (!best) return { s: null, l: null }; const o = { s: dit(best.a, best.b), l: dit(best.b, null) }; if (o.s && !dur) o.s.doux = o.s.allege; if (o.l) o.l.doux = o.l.allege; return o;
  }
  return { place, bloque, poidsA, cible, calendrier, programme, conseil, allures, charge, distance, reprise, niveau, lis, AUTRES };
})();
