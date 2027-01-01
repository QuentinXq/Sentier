// Ce que les sorties apprennent à l'appli : temps personnalisés, ressenti et chaussures.
'use strict';
const Forme = (() => {
  let ap = null, cle = '';
  // recalculé seulement quand le carnet ou le rythme changent
  function appris() { if (!Regl.apprend) return null; const k = [Carnet.l.length, Carnet.version, Regl.marche, jourISO()].join(); if (k !== cle) { cle = k; try { ap = Calc.apprend(Carnet.l.filter(s => s.pts).map(s => ({ act: s.act, date: s.date, o: Bilan.act(s) })), Regl.base0(), new Date()); } catch (e) { console.error(e); ap = null; } } return ap; }
  const pc = v => nf(Math.abs(v) * 100) + '%';
  function apprisH() {
    const a = appris(), o = `<label class="case"><input type="checkbox" data-c="apprend" ${Regl.apprend ? 'checked' : ''}> Learn from my outings</label>`; if (!a) return o;
    const l = a.pret ? [['On steep climbs', a.m[4]], ['Uphill', a.m[3]], ['Downhill', a.m[1]], ['On steep descents', a.m[0]]].map(([t, m]) => `<div class="ligne"><span class="grow">${t}</span><b>${Math.abs(m - 1) < .03 ? 'as planned' : pc(m - 1) + (m > 1 ? ' slower' : ' faster')}</b></div>`).join('') : '';
    return `${o}${a.pret ? `<p>Your running times come from your ${a.n} GPS outings. On the latest ones, I would have been accurate to within <b>${pc(a.err)}</b> ${a.err0 > a.err + .01 ? `, versus ${pc(a.err0)} before` : ''}.</p><div class="bloc">${l}</div><p class="soft">Compared with an average runner who matches your speed on the flat.</p>` : `<p class="soft">${a.n ? `${a.n} outing${a.n > 1 ? 's' : ''} with GPS and elevation out of 3. ` : ''}From 3 runs with GPS, I adapt your times to your real uphill and downhill paces. Import your GPX files to get there faster.</p>`}${a.marche ? `<p class="soft">When hiking, you walk ${Math.abs(a.marche - 1) < .05 ? 'at signpost pace' : pc(1 - a.marche) + (a.marche < 1 ? ' faster' : ' slower') + ' than the signposts'}.</p>` : ''}`;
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
  function sortieH(s) { const l = Regl.chaussures.filter(c => !c.fin || c.id === s.ch); return `<h3>How it felt</h3><div class="opt trois">${RPE.map(([v, t]) => `<button data-a="rpe" data-v="${v}" aria-pressed="${s.rpe === v}">${t}</button>`).join('')}</div>${l.length ? `<label>Shoes<select data-c="chSortie"><option value="">None</option>${l.map(c => `<option value="${c.id}" ${s.ch === c.id ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>` : ''}`; }
  const garde = async s => { await DB.met('sorties', s); Carnet.touche(); App.rend(true); };
  Object.assign(App.actions, { chaussure, rpe: b => { const s = Bilan.s; s.rpe = s.rpe === +b.dataset.v ? 0 : +b.dataset.v; return garde(s); } });
  App.changements.chSortie = e => { Bilan.s.ch = e.value; garde(Bilan.s); }; App.changements.apprend = e => { Regl.apprend = e.checked; Regl.sauve(); cle = ''; App.rend(true); };
  return { appris, apprisH, chaussuresH, attribue, previent, sortieH };
})();
