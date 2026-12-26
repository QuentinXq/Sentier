// Ce que les sorties apprennent à l'appli : temps personnalisés, charge, ressenti et chaussures.
'use strict';
const Forme = (() => {
  let ap = null, cle = '';
  // recalculé seulement quand le carnet ou le niveau changent
  function appris() { if (!Regl.apprend) return null; const k = [Carnet.l.length, Carnet.version, Regl.facile, Regl.refKm, Regl.refDp, Regl.refMin, Regl.marche, jourISO()].join(); if (k !== cle) { cle = k; try { ap = Calc.apprend(Carnet.l.filter(s => s.pts).map(s => ({ act: s.act, date: s.date, o: Bilan.act(s) })), Regl.base0(), new Date()); } catch (e) { console.error(e); ap = null; } } return ap; }
  const pc = v => nf(Math.abs(v) * 100) + ' %';
  function apprisH() {
    const a = appris(), o = `<label class="case"><input type="checkbox" data-c="apprend" ${Regl.apprend ? 'checked' : ''}> Apprendre de mes sorties</label>`; if (!a) return o;
    const l = a.pret ? [['En forte montée', a.m[4]], ['En montée', a.m[3]], ['En descente', a.m[1]], ['En forte descente', a.m[0]]].map(([t, m]) => `<div class="ligne"><span class="grow">${t}</span><b>${Math.abs(m - 1) < .03 ? 'comme prévu' : pc(m - 1) + (m > 1 ? ' plus lent' : ' plus rapide')}</b></div>`).join('') : '';
    return `${o}${a.pret ? `<p>Tes temps de course viennent de tes ${a.n} sorties avec GPS. Sur les dernières, j’aurais visé juste à <b>${pc(a.err)}</b> près${a.err0 > a.err + .01 ? `, contre ${pc(a.err0)} avant` : ''}.</p><div class="bloc">${l}</div><p class="soft">Écarts par rapport à un coureur moyen de ton niveau sur le plat. Ces temps reflètent ton allure habituelle à l’entraînement : en course, vise plus vite avec le curseur.</p>` : `<p class="soft">${a.n ? `${a.n} sortie${a.n > 1 ? 's' : ''} avec GPS et altitude sur 3. ` : ''}À partir de 3 sorties courues avec GPS, j’adapte tes temps à tes vraies allures en montée et en descente. Importe tes GPX pour aller plus vite.</p>`}${a.marche ? `<p class="soft">En rando, tu marches ${Math.abs(a.marche - 1) < .05 ? 'au rythme des panneaux' : pc(1 - a.marche) + (a.marche < 1 ? ' plus vite' : ' plus lentement') + ' que les panneaux'}.</p>` : ''}`;
  }
  /* ---------- charge ---------- */
  const charge = () => Calc.charge(Carnet.l, new Date());
  function chargeH() {
    const c = charge(); if (!Carnet.l.length) return ''; const mx = Math.max(...c.jrs, 1), E = { peu: ['Pas encore d’habitude', '#8a8f98', 'Il me faut au moins deux semaines de sorties pour comparer.'], bas: ['En dessous de ton habitude', '#0b7fd6', 'Bien si c’est une semaine légère voulue.'], ok: ['Dans ton habitude', '#2fb457', 'Tu peux suivre le programme.'], haut: ['Ça monte', '#e08a00', 'Évite d’ajouter de l’intensité cette semaine.'], vite: ['Trop vite', '#d9301a', 'Allège quelques jours : le coach en tient compte.'] }[c.etat];
    return `<h3>Charge</h3><div class="pret"><div class="row"><span class="feu" style="background:${E[1]}"></span><b class="grow">${E[0]}</b>${c.etat !== 'peu' ? `<b>${c.r >= 1 ? '+' : '−'}${pc(c.r - 1)}</b>` : ''}</div><div class="cjours" role="img" aria-label="Charge par jour sur quatre semaines">${c.jrs.map((v, i) => `<i style="height:${v ? 6 + v / mx * 46 : 3}px;${v ? (i > 20 ? `background:${E[1]}` : '') : 'opacity:.25'}"></i>`).join('')}</div><p class="soft">${E[2]} 7 derniers jours : ${nf(c.sem)}${c.hab ? `, d’habitude ${nf(c.hab)}` : ''} (minutes × effort ressenti). L’escalade et la muscu ne sont pas comptées. Simple repère, pas une prévision de blessure.</p></div>`;
  }
  /* ---------- chaussures ---------- */
  const kmDe = c => (c.km0 || 0) + Carnet.l.reduce((s, x) => s + (x.ch === c.id ? x.km : 0), 0), pour = act => (Regl.chaussures.find(c => !c.fin && c.pour && c.pour[act]) || {}).id;
  function attribue(o) { if (o.ch === undefined) { const i = pour(o.act); if (i) o.ch = i; } return o; }
  function previent(o) { const c = Regl.chaussures.find(x => x.id === o.ch); if (!c) return; const k = kmDe(c), av = k - o.km; if (av < c.max && k >= c.max) dit(`${c.nom} : ${nf(k)} km. Pense à les remplacer.`, 8000); else if (av < c.max * .85 && k >= c.max * .85) dit(`${c.nom} : ${nf(k)} km sur ${nf(c.max)}. Prévois la paire suivante.`, 8000); }
  function chaussuresH() {
    const l = Regl.chaussures, ligne = c => { const k = kmDe(c), r = k / c.max; return `<button class="ligne" data-a="chaussure" data-i="${c.id}"><span class="grow"><b>${esc(c.nom)}</b><small>${c.fin ? 'Rangées' : Object.keys(c.pour || {}).filter(a => c.pour[a]).map(a => ACT[a]).join(', ') || 'Aucune activité par défaut'}</small><span class="bar"><i style="width:${Math.min(100, r * 100)}%;background:${r >= 1 ? '#e5392b' : r >= .85 ? '#f5a301' : '#2fb457'}"></i></span></span><span class="fin"><b>${nf(k)} km</b><small>sur ${nf(c.max)}</small></span></button>`; };
    return { h: `<button id="x" class="rondb" data-a="vue" data-v="" aria-label="Fermer">✕</button><div class="tete"><h2>Mes chaussures</h2><p class="soft">Chaque nouvelle sortie s’ajoute à la paire choisie pour l’activité.</p></div>${l.length ? `<div class="bloc">${[...l].sort((a, b) => !!a.fin - !!b.fin).map(ligne).join('')}</div>` : ''}<button class="go" data-a="chaussure">Ajouter une paire</button><p class="soft">Beaucoup de paires s’usent entre 500 et 800 km, selon ton poids, le terrain et le modèle. Fie-toi aussi à la semelle et à tes sensations.</p>` };
  }
  async function chaussure(b) {
    const c = Regl.chaussures.find(x => x.id === b.dataset.i), v = await App.formulaire(c ? c.nom : 'Nouvelle paire', [{ n: 'nom', l: 'Modèle', v: c ? c.nom : '' }, { n: 'km0', l: 'Kilomètres déjà faits' + (c ? ' hors carnet' : ''), v: c ? c.km0 : 0, t: 'decimal' }, { n: 'max', l: 'À remplacer vers (km)', v: c ? c.max : 700, t: 'decimal' }, ...Object.entries(ACT).map(([k, t]) => ({ n: 'p_' + k, l: 'Par défaut en ' + t.toLowerCase(), v: c ? c.pour && c.pour[k] : k === 'trail' && !pour('trail'), t: 'case' })), ...(c ? [{ n: 'fin', l: 'Rangées, je ne les mets plus', v: c.fin, t: 'case' }] : [])], c && 'Supprimer cette paire'); if (!v) return;
    if (v === 'supprime') { if (!await demande('Supprimer cette paire ?', 'Tes sorties restent dans le carnet.', [['oui', 'Supprimer', 'rouge']])) return; Regl.chaussures = Regl.chaussures.filter(x => x !== c); }
    else { const n = (x, d) => { const y = parseFloat(String(x).replace(',', '.')); return isFinite(y) && y >= 0 ? y : d; }, o = c || { id: nid() }; Object.assign(o, { nom: v.nom.trim() || 'Ma paire', km0: n(v.km0, 0), max: Math.max(50, n(v.max, 700)), fin: !!v.fin, pour: Object.fromEntries(Object.keys(ACT).map(k => [k, !!v['p_' + k] && !v.fin])) }); for (const x of Regl.chaussures) if (x !== o && x.pour) for (const k in o.pour) if (o.pour[k]) x.pour[k] = false; if (!c) Regl.chaussures.push(o); }
    Regl.sauve(); App.rend(true);
  }
  // bas de la fiche d'une sortie : ressenti et chaussures
  const RPE = [[2, 'Facile'], [4, 'Moyen'], [7, 'Dur'], [9, 'À fond']];
  function sortieH(s) { const l = Regl.chaussures.filter(c => !c.fin || c.id === s.ch); return `<h3>Ton ressenti</h3><div class="opt trois">${RPE.map(([v, t]) => `<button data-a="rpe" data-v="${v}" aria-pressed="${s.rpe === v}">${t}</button>`).join('')}</div>${s.rpe ? '' : '<p class="soft">Sans réponse, je compte un effort moyen dans ta charge.</p>'}${l.length ? `<label>Chaussures<select data-c="chSortie"><option value="">Aucune</option>${l.map(c => `<option value="${c.id}" ${s.ch === c.id ? 'selected' : ''}>${esc(c.nom)}</option>`).join('')}</select></label>` : ''}`; }
  const garde = async s => { await DB.met('sorties', s); Carnet.touche(); App.rend(true); };
  Object.assign(App.actions, { chaussure, rpe: b => { const s = Bilan.s; s.rpe = s.rpe === +b.dataset.v ? 0 : +b.dataset.v; return garde(s); } });
  App.changements.chSortie = e => { Bilan.s.ch = e.value; garde(Bilan.s); }; App.changements.apprend = e => { Regl.apprend = e.checked; Regl.sauve(); cle = ''; App.rend(true); };
  return { appris, apprisH, charge, chargeH, chaussuresH, attribue, previent, sortieH };
})();
