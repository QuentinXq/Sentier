// Ce que les sorties apprennent à l'appli : temps personnalisés, charge, ressenti et chaussures.
'use strict';
const Forme = (() => {
  let ap = null, cle = '';
  // recalculé seulement quand le carnet ou le niveau changent
  function appris() { if (!Regl.apprend) return null; const k = [Carnet.l.length, Carnet.version, Regl.facile, Regl.refKm, Regl.refDp, Regl.refMin, Regl.marche, jourISO()].join(); if (k !== cle) { cle = k; try { ap = Calc.apprend(Carnet.l.filter(s => s.pts).map(s => ({ act: s.act, date: s.date, o: Bilan.act(s) })), Regl.base0(), new Date()); } catch (e) { console.error(e); ap = null; } } return ap; }
  const pc = v => nf(Math.abs(v) * 100) + '%';
  function apprisH() {
    const a = appris(), o = `<label class="case"><input type="checkbox" data-c="apprend" ${Regl.apprend ? 'checked' : ''}> Learn from my outings</label>`; if (!a) return o;
    const l = a.pret ? [['On steep climbs', a.m[4]], ['Uphill', a.m[3]], ['Downhill', a.m[1]], ['On steep descents', a.m[0]]].map(([t, m]) => `<div class="ligne"><span class="grow">${t}</span><b>${Math.abs(m - 1) < .03 ? 'as planned' : pc(m - 1) + (m > 1 ? ' slower' : ' faster')}</b></div>`).join('') : '';
    return `${o}${a.pret ? `<p>Your running times come from your ${a.n} GPS outings. On the latest ones, I would have been accurate to within <b>${pc(a.err)}</b> ${a.err0 > a.err + .01 ? `, versus ${pc(a.err0)} before` : ''}.</p><div class="bloc">${l}</div><p class="soft">Differences from an average runner of your level on flat ground. These times reflect your usual training pace: in a race, aim faster with the slider.</p>` : `<p class="soft">${a.n ? `${a.n} outing${a.n > 1 ? 's' : ''} with GPS and elevation out of 3. ` : ''}From 3 runs with GPS, I adapt your times to your real uphill and downhill paces. Import your GPX files to get there faster.</p>`}${a.marche ? `<p class="soft">When hiking, you walk ${Math.abs(a.marche - 1) < .05 ? 'at signpost pace' : pc(1 - a.marche) + (a.marche < 1 ? ' faster' : ' slower') + ' than the signposts'}.</p>` : ''}`;
  }
  /* ---------- charge ---------- */
  // durée × effort ressenti : les 7 derniers jours contre la moyenne des 4 semaines d'avant
  const EFFORT = { route: 4, trail: 4, rando: 3, alpi: 4 }, poids = h => h.min * (h.rpe || h.rc || EFFORT[h.act] || 4);
  function charge(date = new Date()) {
    const l = Carnet.l.map(h => ({ j: Calc.jours(new Date(h.date), date), c: poids(h) })).filter(h => h.j >= 0 && h.j < 35), som = (x, y) => l.filter(h => h.j >= x && h.j < y).reduce((s, h) => s + h.c, 0);
    const sem = som(0, 7), av = [1, 2, 3, 4].map(i => som(i * 7, i * 7 + 7)), hab = av.reduce((x, y) => x + y, 0) / 4, act = av.filter(x => x > 0).length, r = hab ? sem / hab : null;
    return { sem, hab, r, jrs: Array.from({ length: 28 }, (_, i) => som(27 - i, 28 - i)), etat: act < 2 || hab < 80 ? 'peu' : r > 1.5 ? 'vite' : r > 1.3 ? 'haut' : r < .7 ? 'bas' : 'ok' };
  }
  function chargeH() {
    const c = charge(); if (!Carnet.l.length) return ''; const mx = Math.max(...c.jrs, 1), E = { peu: ['No baseline yet', '#8a8f98', 'I need at least two weeks of outings to compare.'], bas: ['Below your usual', '#0b7fd6', 'Fine if this is a planned easy week.'], ok: ['Within your usual', '#2fb457', 'Your week looks like the previous ones.'], haut: ['Rising', '#e08a00', 'Avoid adding intensity this week.'], vite: ['Too fast', '#d9301a', 'Ease off for a few days.'] }[c.etat];
    return `<h3>Training load${App.aide('charge')}</h3><div class="pret"><div class="row"><span class="feu" style="background:${E[1]}"></span><b class="grow">${E[0]}</b>${c.etat !== 'peu' ? `<b>${c.r >= 1 ? '+' : '−'}${pc(c.r - 1)}</b>` : ''}</div><div class="cjours" role="img" aria-label="Daily load over four weeks">${c.jrs.map((v, i) => `<i style="height:${v ? 6 + v / mx * 46 : 3}px;${v ? (i > 20 ? `background:${E[1]}` : '') : 'opacity:.25'}"></i>`).join('')}</div><p class="soft">${E[2]} Last 7 days: ${nf(c.sem)}${c.hab ? `, usually ${nf(c.hab)}` : ''} (minutes × perceived effort). A simple guide, not an injury forecast.</p></div>${Methode.bt('pret')}`;
  }
  /* ---------- progression, lue dans les sorties ---------- */
  function progres() {
    const l = Carnet.l, dans = (a, b) => l.filter(s => { const j = Calc.jours(new Date(s.date), new Date()); return j >= a && j < b; }), bil = x => ({ km: x.reduce((a, s) => a + s.km, 0), dp: x.reduce((a, s) => a + (s.dp || 0), 0), min: x.reduce((a, s) => a + s.min, 0), n: x.length, lg: Math.max(0, ...x.map(s => s.km)) }), a = bil(dans(0, 28)), b = bil(dans(28, 56)); if (!a.n && !b.n) return ''; const ev = (x, y) => y > 0 ? `${x >= y ? '+' : '−'}${nf(Math.abs(x / y - 1) * 100)}%` : 'no comparison';
    // allure ramenée au plat : elle seule se compare d'un parcours à l'autre
    const al = x => { const v = x.filter(s => s.act === 'route' || s.act === 'trail').map(s => Bilan.act(s)).filter(o => o && o.at(-1).d > 2000).map(o => { const K = Calc.kilometres(o); return [K.reduce((t, k) => t + k.sec, 0), K.reduce((t, k) => t + k.sec / k.plat * 1000, 0)]; }); return v.length ? v.reduce((t, k) => t + k[0], 0) / v.reduce((t, k) => t + k[1], 0) * 1000 : null; }, p = al(dans(0, 28)), q = al(dans(28, 56));
    const L = (t, v, x) => `<div class="ligne"><span class="grow"><b>${t}</b><small>${x}</small></span><span class="fin"><b>${v}</b></span></div>`; return `<h3>Progress over 4 weeks</h3><div class="bloc">${L('Distance', nf(a.km) + ' km', ev(a.km, b.km) + ' vs the previous 4')}${L('Climbing', '+' + nf(a.dp) + ' m', ev(a.dp, b.dp))}${L('Time', Calc.hm(a.min * 60), ev(a.min, b.min))}${L('Longest outing', nf(a.lg, 1) + ' km', b.lg ? 'before: ' + nf(b.lg, 1) + ' km' : '')}${p ? L('Flat-equivalent pace', Calc.allure(p) + ' /km', q ? `before: ${Calc.allure(q)}, ${Math.abs(p / q - 1) < .01 ? 'stable' : p < q ? 'you’re getting faster' : 'you’re getting slower'}` : 'first measurement') : ''}</div>`;
  }
  /* ---------- chaussures ---------- */
  const kmDe = c => (c.km0 || 0) + Carnet.l.reduce((s, x) => s + (x.ch === c.id ? x.km : 0), 0), pour = act => (Regl.chaussures.find(c => !c.fin && c.pour && c.pour[act]) || {}).id;
  function attribue(o) { if (o.ch === undefined) { const i = pour(o.act); if (i) o.ch = i; } return o; }
  function previent(o) { const c = Regl.chaussures.find(x => x.id === o.ch); if (!c) return; const k = kmDe(c), av = k - o.km; if (av < c.max && k >= c.max) dit(`${c.nom}: ${nf(k)} km. Think about replacing them.`, 8000); else if (av < c.max * .85 && k >= c.max * .85) dit(`${c.nom}: ${nf(k)} km out of ${nf(c.max)}. Plan the next pair.`, 8000); }
  function chaussuresH() {
    const l = Regl.chaussures, ligne = c => { const k = kmDe(c), r = k / c.max; return `<button class="ligne" data-a="chaussure" data-i="${c.id}"><span class="grow"><b>${esc(c.nom)}</b><small>${c.fin ? 'Retired' : Object.keys(c.pour || {}).filter(a => c.pour[a]).map(a => ACT[a]).join(', ') || 'No default activity'}</small><span class="bar"><i style="width:${Math.min(100, r * 100)}%;background:${r >= 1 ? '#e5392b' : r >= .85 ? '#f5a301' : '#2fb457'}"></i></span></span><span class="fin"><b>${nf(k)} km</b><small>of ${nf(c.max)}</small></span></button>`; };
    return { h: `<button id="x" class="rondb" data-a="vue" data-v="" aria-label="Close">✕</button><div class="tete"><h2>My shoes</h2><p class="soft">Each new outing is added to the pair chosen for that activity.</p></div>${l.length ? `<div class="bloc">${[...l].sort((a, b) => !!a.fin - !!b.fin).map(ligne).join('')}</div>` : ''}<button class="go" data-a="chaussure">Add a pair</button><p class="soft">Many pairs wear out between 500 and 800 km, depending on your weight, the terrain and the model. Also trust the sole and how they feel.</p>` };
  }
  async function chaussure(b) {
    const c = Regl.chaussures.find(x => x.id === b.dataset.i), v = await App.formulaire(c ? c.nom : 'New pair', [{ n: 'nom', l: 'Model', v: c ? c.nom : '' }, { n: 'km0', l: 'Kilometres already done' + (c ? ' outside the log' : ''), v: c ? c.km0 : 0, t: 'decimal' }, { n: 'max', l: 'Replace at about (km)', v: c ? c.max : 700, t: 'decimal' }, ...Object.entries(ACT).map(([k, t]) => ({ n: 'p_' + k, l: 'Default for ' + t.toLowerCase(), v: c ? c.pour && c.pour[k] : k === 'trail' && !pour('trail'), t: 'case' })), ...(c ? [{ n: 'fin', l: 'Retired, I no longer wear them', v: c.fin, t: 'case' }] : [])], c && 'Delete this pair'); if (!v) return;
    if (v === 'supprime') { const i = Regl.chaussures.indexOf(c); Regl.chaussures = Regl.chaussures.filter(x => x !== c); annulable('Pair deleted', () => { Regl.chaussures.splice(i, 0, c); Regl.sauve(); App.rend(true); }); }
    else { const n = (x, d) => { const y = parseFloat(String(x).replace(',', '.')); return isFinite(y) && y >= 0 ? y : d; }, o = c || { id: nid() }; Object.assign(o, { nom: v.nom.trim() || 'My pair', km0: n(v.km0, 0), max: Math.max(50, n(v.max, 700)), fin: !!v.fin, pour: Object.fromEntries(Object.keys(ACT).map(k => [k, !!v['p_' + k] && !v.fin])) }); for (const x of Regl.chaussures) if (x !== o && x.pour) for (const k in o.pour) if (o.pour[k]) x.pour[k] = false; if (!c) Regl.chaussures.push(o); }
    Regl.sauve(); App.rend(true);
  }
  // bas de la fiche d'une sortie : ressenti et chaussures
  const RPE = [[2, 'Easy'], [4, 'Moderate'], [7, 'Hard'], [9, 'All out']];
  function sortieH(s) { const l = Regl.chaussures.filter(c => !c.fin || c.id === s.ch); return `<h3>How it felt</h3><div class="opt trois">${RPE.map(([v, t]) => `<button data-a="rpe" data-v="${v}" aria-pressed="${s.rpe === v}">${t}</button>`).join('')}</div>${s.rpe ? '' : `<p class="soft">${s.rc ? 'Without an answer, I use your heart rate for your training load.' : 'Without an answer, I count a moderate effort in your load.'}</p>`}${l.length ? `<label>Shoes<select data-c="chSortie"><option value="">None</option>${l.map(c => `<option value="${c.id}" ${s.ch === c.id ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>` : ''}`; }
  const garde = async s => { await DB.met('sorties', s); Carnet.touche(); App.rend(true); };
  Object.assign(App.actions, { chaussure, rpe: b => { const s = Bilan.s; s.rpe = s.rpe === +b.dataset.v ? 0 : +b.dataset.v; return garde(s); } });
  App.changements.chSortie = e => { Bilan.s.ch = e.value; garde(Bilan.s); }; App.changements.apprend = e => { Regl.apprend = e.checked; Regl.sauve(); cle = ''; App.rend(true); };
  return { progres, appris, apprisH, charge, chargeH, chaussuresH, attribue, previent, sortieH };
})();
