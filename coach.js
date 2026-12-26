// Coach : séance du jour, programme, et boucles autour de la position.
'use strict';
const Coach = (() => {
  let forme = { sommeil: 2, jambes: 2, douleur: 0, malade: false }, long = null, res = null, voir = '', boucles = null, km0 = null, pref = 'chemins', cherche = '', arretBoucle = 0, ouvert = false;
  const auj = () => new Date(), PREF = { chemins: 'Chemins', denivele: 'Dénivelé', simple: 'Peu importe' };
  const RENFO = { A: ['Renfo A, bas du corps', ['Squats lents 3 × 12, descente en 3 s', 'Fentes avant 3 × 10 par jambe', 'Pont fessier une jambe 3 × 10', 'Descente de marche 3 × 8 par jambe', 'Mollets excentriques 3 × 12']], B: ['Renfo B, gainage', ['Planche 3 × 30 à 45 s', 'Planche latérale 3 × 30 s par côté', 'Dead bug 3 × 10 par côté', 'Équilibre sur une jambe 3 × 30 s', 'Superman 3 × 12']] };
  function calcule() { if (long === null) long = [0, 6].includes(auj().getDay()); const c = Regl.course.date ? deISO(Regl.course.date) : null; return Calc.conseil({ date: auj(), debut: deISO(Regl.debut), course: c && Calc.jours(auj(), c) >= 0 ? c : null, histo: Carnet.l, forme, facile: Regl.facile, long, charge: Forme.charge() }); }
  const choix = (n, l) => `<div class="opt trois">${l.map(([v, t]) => `<button data-a="forme" data-n="${n}" data-v="${v}" aria-pressed="${forme[n] === v}">${t}</button>`).join('')}</div>`;
  function seance(r) {
    if (r.repos || r.course) return `<div class="hero ${r.repos ? 'nuit' : 'jour'}"><small>Aujourd’hui</small><b>${esc(r.titre)}</b></div>${r.raisons.map(x => `<p>${esc(x)}</p>`).join('')}`;
    const f = Calc.allure; return `<div class="hero jour"><small>Aujourd’hui</small><b>${Calc.hm(r.min * 60)}</b><span>${esc(r.titre)}${r.detail ? ' : ' + esc(r.detail) : ''}</span></div>
      <div class="tuiles"><div><span>Allure facile</span><b>${f(r.ef[0])}</b><small>à ${f(r.ef[1])}/km</small></div>${r.type === 'vite' ? `<div><span>Au seuil</span><b>${f(r.seuilA[0])}</b><small>à ${f(r.seuilA[1])}/km</small></div>` : ''}<div><span>Distance</span><b>${nf(r.km, 1)}</b><small>km environ</small></div>${r.dp ? `<div><span>Dénivelé</span><b>+${r.dp}</b><small>m si possible</small></div>` : ''}</div>
      ${r.raisons.map(x => `<p>${esc(x)}</p>`).join('')}<p class="soft">${r.type === 'cote' ? 'En montée, cours à l’effort et pas à l’allure ; redescends en trottinant.' : r.type === 'vite' ? 'Échauffe-toi 15 min en aisance avant les blocs, et finis par 5 à 10 min tranquilles.' : 'Tu dois pouvoir parler en phrases complètes. Si tu ne peux pas, ralentis ou marche.'}</p>
      <button class="go" data-a="boucleSeance">Me trouver un parcours de ${nf(r.km, 1)} km</button><button data-a="seance">${Calc.seance(r) ? 'Lancer la séance guidée' : 'Créer une séance guidée'}</button>`;
  }
  function programme(r) {
    const c = r.cal; return `<h3>Programme</h3><div class="bloc prog">${c.map((s, i) => `<div class="ligne ${i === r.n ? 'ici' : ''}"><span class="num">${s.n}</span><span class="grow"><b>${s.jeudi.min} min${s.jeudi.detail ? ' · ' + esc(s.jeudi.detail) : ' faciles'}</b><small>${s.longue.min ? 'Longue ' + Calc.hm(s.longue.min * 60) + (s.longue.dp ? ` · +${s.longue.dp} m` : '') : ''}${s.longue.note ? (s.longue.min ? ' · ' : '') + esc(s.longue.note) : ''}${s.allegee ? ' · semaine allégée' : ''}</small></span><small>${esc(s.phase)}</small></div>`).join('')}</div>`;
  }
  function rendu() {
    if (ouvert) return renduBoucles(); const r = res = calcule(), d = auj().getDay(), c = Regl.course;
    const jour = d === 1 ? 'A' : d === 5 ? 'B' : null, ph = r.avant ? 'Le programme n’a pas encore commencé.' : r.fini ? 'Programme terminé. Fixe un nouvel objectif dans les réglages.' : `Semaine ${r.n + 1} sur ${r.total} · ${r.semaine.phase}${r.semaine.allegee ? ' · allégée' : ''}`;
    return { h: `<div><h2>Coach</h2><p class="soft">${esc(ph)}${c.date ? `<br>${esc(c.nom || 'Ta course')} : ${Calc.jours(auj(), deISO(c.date)) >= 0 ? 'dans ' + Calc.jours(auj(), deISO(c.date)) + ' jours' : 'passée'}` : ''}</p></div>
      ${seance(r)}
      <h3>Ta forme aujourd’hui</h3><div class="grille"><span>Type</span><div class="opt trois"><button data-a="long" data-v="" aria-pressed="${!long}">Semaine</button><button data-a="long" data-v="1" aria-pressed="${long}">Longue</button></div><span>Sommeil</span>${choix('sommeil', [[1, 'Mauvais'], [2, 'Correct'], [3, 'Bon']])}<span>Jambes</span>${choix('jambes', [[1, 'Lourdes'], [2, 'Normales'], [3, 'Fraîches']])}<span>Douleur</span>${choix('douleur', [[0, 'Non'], [1, 'Légère'], [2, 'Gênante'], [3, 'Je boite']])}<span>Malade</span><div class="opt trois"><button data-a="forme" data-n="malade" data-v="0" aria-pressed="${!forme.malade}">Non</button><button data-a="forme" data-n="malade" data-v="1" aria-pressed="${!!forme.malade}">Oui</button></div></div>
      ${Forme.chargeH()}${Prepa.pretObjectif()}
      ${jour ? `<div class="note"><b>${RENFO[jour][0]}, 15 à 20 min</b><ul>${RENFO[jour][1].map(x => `<li>${x}</li>`).join('')}</ul></div>` : d === 2 ? '<div class="note"><b>Mardi : escalade</b><p>Si tu cours aussi, garde ça court et facile.</p></div>' : ''}
      <button data-a="ouvreBoucles">${boucles && boucles.length ? `Revoir ${boucles.length > 1 ? 'les ' + boucles.length + ' boucles proposées' : 'la boucle proposée'}` : 'Parcours autour de moi'}</button>${voir === 'prog' ? programme(r) : '<button data-a="voirProg">Voir tout le programme</button>'}
      <p class="soft">Repères d’entraînement généraux, pas un avis médical. Douleur à la poitrine, malaise ou essoufflement anormal : arrête-toi et appelle le 15 ou le 112.</p>` };
  }

  /* ---------- boucles ---------- */
  const COUL = ['#0071eb', '#e8590c', '#8e44ad'];
  function renduBoucles() {
    return { bas: true, h: `<div class="row"><h2 class="grow">Autour de moi</h2><button id="x" class="rondb" data-a="fermeBoucles" aria-label="Fermer">✕</button></div>
      ${boucles && boucles.length ? `<div class="bloc">${boucles.map((b, i) => `<button class="ligne" data-a="prendBoucle" data-i="${i}"><span class="sw" style="background:${COUL[i]}"></span><span class="grow"><b>${km(b.L)}${b.dp != null ? ` · +${met(b.dp)}` : ''}</b><small>${nf(b.che * 100)} % sur chemin · vers ${b.dir}</small></span><em>Ouvrir</em></button>`).join('')}</div><button data-a="oublieBoucles">Effacer ces boucles</button>` : '<p class="soft">Je pars de ta position GPS. Sans position, je pars du centre de la carte.</p>'}
      <label>Distance<div class="row"><input type="range" id="bk" min="3" max="40" step="0.5" value="${km0}" data-i="bk" class="grow"><b id="bkv" class="val">${nf(km0, 1)} km</b></div></label>
      <div class="opt">${Object.entries(PREF).map(([k, v]) => `<button data-a="pref" data-v="${k}" aria-pressed="${pref === k}">${v}</button>`).join('')}</div>
      ${cherche ? `<p class="soft attend">${esc(cherche)}</p><button data-a="stopBoucles">Arrêter</button>` : `<button class="go" data-a="chercheBoucles">${boucles && boucles.length ? 'En chercher d’autres' : 'Chercher des boucles'}</button>`}` };
  }
  const ROSE = ['le nord', 'le nord-est', 'l’est', 'le sud-est', 'le sud', 'le sud-ouest', 'l’ouest', 'le nord-ouest'];
  async function une(dep, cible, dir, sens, act, jeton) {
    let r = cible / (2 * Math.PI) / 1.28, best = null;
    for (let e = 0; e < 3; e++) {
      const c = Calc.vers(dep, r, dir), pts = [dep, ...[1, 2, 3, 4].map(k => Calc.vers(c, r, dir + 180 + sens * k * 72)), dep]; let v; try { v = await Route.entre(pts, act); } catch (x) { if (/50[0-9]|429/.test(x.message)) throw x; dir += 25; if (jeton !== arretBoucle) return null; continue; }
      if (jeton !== arretBoucle) return null; const s = Trace.sansEpi(v.c, v.t, v.ch), L = Calc.longueur(s.c), b = { ...s, L, dirN: ((dir % 360) + 360) % 360 }; if (s.c.length > 5 && (!best || Math.abs(L - cible) < Math.abs(best.L - cible))) best = b; if (Math.abs(L - cible) / cible < .08) break; r *= Calc.borne(cible / Math.max(L, 200), .45, 1.8);
    }
    if (!best) return null; let ch = 0; for (let i = 1; i < best.c.length; i++) if (best.ch[i]) ch += Calc.dist(best.c[i - 1], best.c[i]); best.che = ch / best.L; const e = Calc.echantillonne(best.c, 40); best.dp = e.every(q => q.z != null) ? Calc.denivele(Calc.lisse(e.map(q => q.z), 2)).dp : null; best.dir = ROSE[Math.round(best.dirN / 45) % 8]; return best;
  }
  async function lance() {
    const jeton = ++arretBoucle, avant = boucles || []; boucles = []; ouvert = true; dessineB(); cherche = 'Je cherche ta position…'; App.rend(); let dep; try { dep = await Carte.position(); } catch (e) { const c = Carte.map.getCenter(); dep = [c.lng, c.lat]; dit(e.message + ' Je pars du centre de la carte.', 6000); } if (jeton !== arretBoucle) return;
    let dirs = [0, 45, 90, 135, 180, 225, 270, 315]; const d0 = Math.random() * 45; dirs = dirs.map(d => d + d0);
    if (pref === 'denivele') try { const r = km0 * 1000 / 8, rel = await Promise.all(dirs.map(async d => { const z = await Dem.altitudes([.3, .7, 1, 1.4, 1.8].flatMap(k => [-20, 0, 20].map(a => Calc.vers(dep, r * k, d + a)))); return [d, Math.max(...z) - Math.min(...z)]; })); dirs = rel.sort((a, b) => b[1] - a[1]).map(x => x[0]); } catch (e) {} else dirs.sort(() => Math.random() - .5);
    const n = pref === 'simple' ? 3 : 5; let ko = 0, trop = false, err = null;
    for (const d of dirs.slice(0, n)) { if (jeton !== arretBoucle) return; cherche = `Je calcule des boucles… ${boucles.length} trouvée${boucles.length > 1 ? 's' : ''}`; App.rend(); try { const b = await une(dep, km0 * 1000, d, Math.random() < .5 ? 1 : -1, 'trail', jeton); if (jeton !== arretBoucle) return; if (b && Math.abs(b.L / 1000 - km0) / km0 < .35) { boucles.push(b); boucles.sort((a, b) => pref === 'denivele' ? (b.dp || 0) - (a.dp || 0) : pref === 'chemins' ? b.che - a.che : Math.abs(a.L / 1000 - km0) - Math.abs(b.L / 1000 - km0)); boucles.length = Math.min(3, boucles.length); dessineB(); if (visible()) Carte.aPlat(boucles.flatMap(b => b.c)); } else ko++; } catch (e) { err = e; break; } }
    if (jeton !== arretBoucle) return; cherche = ''; const neuf = boucles.length; if (!neuf) { boucles = avant; dessineB(); } if (!neuf) dit(err ? 'Le calcul d’itinéraire ne répond pas. Réessaie dans un instant.' : 'Je n’ai pas trouvé de boucle de cette longueur ici. Essaie une autre distance.'); garde(); App.rend(); if (boucles.length && visible()) Carte.aPlat(boucles.flatMap(b => b.c));
  }
  const visible = () => ouvert && !Trace.t && !Sortie.active;
  // les boucles proposées restent en mémoire, même après avoir fermé l'appli
  const garde = () => (boucles && boucles.length ? DB.met('divers', { id: 'boucles', km0, pref, boucles }) : DB.ote('divers', 'boucles')).catch(() => {});
  async function recharge() { try { const d = await DB.lit('divers', 'boucles'); if (d && !boucles) { ({ km0, pref, boucles } = d); if (App.onglet === 'coach') App.rend(true); } } catch (e) {} }
  const dessineB = () => Carte.pret.then(() => Carte.pose('candidats', (visible() && boucles || []).map((b, i) => Carte.li(b.c.map(p => p.slice(0, 2)), { c: COUL[i], o: 1 })).reverse()));
  Object.assign(App.actions, {
    forme: b => { const n = b.dataset.n; forme[n] = n === 'malade' ? b.dataset.v === '1' : +b.dataset.v; App.rend(true); }, long: b => { long = !!b.dataset.v; App.rend(true); }, voirProg: () => { voir = 'prog'; App.rend(true); },
    ouvreBoucles: () => { km0 = km0 || 8; boucles = boucles || []; ouvert = true; dessineB(); App.rend(); if (boucles.length && visible()) Carte.aPlat(boucles.flatMap(b => b.c)); }, oublieBoucles: () => { arretBoucle++; cherche = ''; boucles = []; garde(); dessineB(); App.rend(); }, boucleSeance: () => { km0 = Calc.borne(Math.round(res.km * 2) / 2, 3, 40); pref = res.dp || res.type === 'cote' ? 'denivele' : 'chemins'; lance(); }, pref: b => { pref = b.dataset.v; App.rend(true); },
    chercheBoucles: lance, stopBoucles: () => { arretBoucle++; cherche = ''; garde(); App.rend(); }, fermeBoucles: () => { if (cherche) { arretBoucle++; cherche = ''; garde(); } ouvert = false; dessineB(); App.rend(); },
    prendBoucle: async b => { const o = boucles[+b.dataset.i]; arretBoucle++; cherche = ''; garde(); const a = o.c[0].slice(0, 2); await Trace.depuisLigne({ nom: 'Boucle de ' + km(o.L, 0), act: 'trail', segs: [{ c: o.c, t: o.t, ch: o.ch }], cp: [{ p: a }, { p: o.c.at(-1).slice(0, 2) }] }); }
  });
  App.glisse.bk = e => { km0 = +e.value; $('#bkv').textContent = nf(km0, 1) + ' km'; };
  return { get seance() { return res; }, rendu, renduBoucles, recharge, dessineB, get visible() { return visible(); } };
})();
