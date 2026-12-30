// Coach : séance du jour, programme, et boucles autour de la position.
'use strict';
const Coach = (() => {
  let forme = { sommeil: 2, jambes: 2, douleur: 0, malade: false }, long = null, res = null, boucles = null, km0 = null, pref = 'chemins', cherche = '', arretBoucle = 0, ouvert = false;
  const auj = () => new Date(), PREF = { chemins: 'Trails', denivele: 'Climbing', simple: 'Any' };
  const RENFO = { A: ['Strength A, lower body', ['Slow squats 3 × 12, 3 s on the way down', 'Forward lunges 3 × 10 per leg', 'Single-leg glute bridge 3 × 10', 'Step-downs 3 × 8 per leg', 'Eccentric calf raises 3 × 12']], B: ['Strength B, core', ['Plank 3 × 30 to 45 s', 'Side plank 3 × 30 s per side', 'Dead bug 3 × 10 per side', 'Single-leg balance 3 × 30 s', 'Superman 3 × 12']] };
  // la fiche du matin règle la forme du jour
  let dormi = ''; const dort = () => { forme = { sommeil: 2, jambes: 2, douleur: 0, malade: false, ...(typeof Suivi === 'undefined' ? {} : Suivi.forme()) }; dormi = jourISO(); };
  const entree = (date = auj()) => { const c = Regl.course; return { date, debut: deISO(Regl.debut), course: c.date ? { date: deISO(c.date), km: c.km, dp: c.dp, min: Prepa.minObjectif() } : null, histo: lues() }; };
  let quandMeme = ''; // jour où l'on veut courir alors que le calendrier ne prévoit rien
  function calcule() {
    if (dormi !== jourISO()) { dort(); long = null; } const R = Agenda.regle(), J = R ? Agenda.du(auj()) : null, L = long ?? (R ? !!J && J.q === 'longue' : [0, 6].includes(auj().getDay())), r = Plan.conseil({ ...entree(), autres: Suivi.autres(), forme, facile: Regl.facile, vma: Suivi.test(), long: L, place: J });
    r.long = L; if (R && !J && !r.repos && !r.course && !r.avant && !r.fini && !r.recup && quandMeme !== jourISO()) { r.libre = Agenda.sports(auj()); r.suite = Agenda.prochaine(); } return r;
  }
  // sorties avec leur temps en mouvement et leurs kilomètres ramenés au plat, quand le GPS les donne
  let vues = [], cleV = ''; function lues() { const k = [Carnet.version, Carnet.l.length, jourISO(), Regl.apprend].join(); if (k !== cleV) { cleV = k; vues = Carnet.l.map(s => { if (!s.pts || s.act !== 'route' && s.act !== 'trail' || Calc.jours(new Date(s.date), auj()) > 75) return s; try { const o = Bilan.act(s); if (!o) return s; const K = Calc.kilometres(o); return { ...s, sec: K.reduce((t, x) => t + x.sec, 0), eq: K.reduce((t, x) => t + x.sec / x.plat, 0) }; } catch (e) { return s; } }); } return Regl.apprend ? vues : Carnet.l.map(s => ({ ...s, km: 0 })); }
  // le calcul de la séance, ligne par ligne : ce qui était prévu, ce qui l'a changé, ce qu'il en reste
  function pourquoi(r) {
    const n = r.pas || [], L = (t, v, c = '', x = '') => `<div class="pasl ${c}"><span class="grow">${t}</span>${x ? `<small>${x}</small>` : ''}<b>${v}</b></div>`;
    return `<details class="prq" data-d="pourquoi" ${plis.has('pourquoi') ? 'open' : ''}><summary><span class="grow"><b>${esc(r.raisons[0])}</b><small>Why this session?</small></span></summary>${n.length ? `<div class="pas2">${n.map((p, i) => L(esc(p.t), Calc.hm(p.min * 60), '', i ? [p.pc ? (p.pc > 0 ? '+' : '−') + nf(Math.abs(p.pc)) + '%' : '', p.doux ? 'no intensity' : ''].filter(Boolean).join(', ') : '')).join('')}${L('Your session', Calc.hm(r.min * 60), 'tot')}</div>` : ''}${r.raisons.slice(1).map(x => `<p>${esc(x)}</p>`).join('')}<p class="soft">${r.type === 'cote' ? 'Uphill, run by effort, not by pace; jog back down.' : r.type === 'vite' ? 'Warm up for 15 min at an easy pace before the blocks, and finish with 5 to 10 relaxed minutes.' : 'You should be able to speak in full sentences. If you can’t, slow down or walk.'}</p><p class="soft">${r.al.src === 'sorties' ? `Paces worked out from your last ${r.al.n} runs${r.al.test ? ' and your 6-minute test' : ''}, adjusted to flat ground.` : r.al.src === 'test' ? 'Paces taken from your 6-minute test.' : 'Paces taken from the easy pace in your profile. With 3 recent runs, I work them out myself.'}</p></details>`;
  }
  // le calendrier ne prévoit pas de course aujourd'hui
  function libreH(r) { const a = r.libre, p = r.suite, meme = p && jourISO(Calc.lundi(p.date)) === jourISO(Calc.lundi(auj())); return `<div class="hero nuit"><small>No run planned</small><b>${a.length ? esc(a.map(Agenda.nomA).join(' et ')) : 'Rest'}</b></div>${p ? `<p>Next run ${dateFr(p.date, { weekday: 'long' })}: ${Agenda.titreC(p).toLowerCase()}, ${Calc.hm(p.min * 60)}.</p>` : ''}${meme ? `<button data-a="agDeplace" data-q="${p.q}" data-j="${jourISO()}">Run today instead</button>` : '<button data-a="quandMeme">Run anyway</button>'}`; }
  function seance(r) {
    const type = r.recup || r.fini || r.avant ? '' : `<div class="seg" role="group" aria-label="Session type"><button data-a="long" data-v="" aria-pressed="${!r.long}">Session</button><button data-a="long" data-v="1" aria-pressed="${r.long}">Long run</button></div>`;
    if (r.repos || r.course) return `<div class="hero ${r.repos ? 'nuit' : 'jour'}"><small>${r.course ? 'Today is the day' : 'No run'}</small><b>${esc(r.titre)}</b></div>${r.raisons.map(x => `<p>${esc(x)}</p>`).join('')}`;
    const f = Calc.allure, e = r.type === 'vite' ? r.seuilA : r.ef; return `${type}<div class="hero jour"><small>${esc(r.titre)}</small><b>${Calc.hm(r.min * 60)}</b>${r.detail ? `<span>${esc(r.detail)}</span>` : ''}<span class="hl"><span>${r.type === 'vite' ? 'Threshold ' : ''}${f(e[0])} to ${f(e[1])} /km</span><span>${nf(r.km, 1)} km</span>${r.dp ? `<span>+${r.dp} m</span>` : ''}</span></div>${pourquoi(r)}
      <div class="duo"><button class="go" data-a="boucleSeance">Find a route</button><button data-a="seance">Guided session</button></div>`;
  }
  // la forme en une ligne ; la fiche du matin la règle
  function formeH() {
    const m = Suivi.recup().auj, F = forme, l = [['', 'bad night', 'fair night', 'good night'][F.sommeil], ['', 'heavy legs', 'normal legs', 'fresh legs'][F.jambes], ['no pain', 'slight niggle', 'bothersome pain', 'limping'][F.douleur], F.malade ? 'ill' : '', F.pouls ? 'high heart rate' : ''].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase());
    return m ? `<h3>How you feel</h3><div class="ligne plate"><span class="grow">${l}</span><button class="mini" data-a="suMatin">Edit</button></div>` : `<h3>How you feel</h3><div class="ligne plate"><span class="grow">Not logged yet this morning</span><button class="mini" data-a="suMatin">Log</button></div>`;
  }
  const plis = new Set(), pli = (k, t, etat, h) => `<details class="pli" data-d="${k}" ${plis.has(k) ? 'open' : ''}><summary><span class="grow">${t}</span>${etat ? `<small>${etat}</small>` : ''}</summary>${plis.has(k) ? h() : ''}</details>`;
  for (const k of ['but', 'charge', 'prog', 'renfo']) App.plis[k] = o => { if (o === plis.has(k)) return; o ? plis.add(k) : plis.delete(k); App.rend(true); };
  App.plis.pourquoi = o => { o ? plis.add('pourquoi') : plis.delete('pourquoi'); };
  const ETAT = { fait: ['✓ Faite', 'good'], court: ['Cut short', 'orgt'], non: ['Not done', 'soft'] };
  const regH = r => r.reg && !r.avant && !r.fini && !r.recup ? `<p class="soft">Last four weeks: <b>${r.reg.faits} of ${r.reg.total}</b> sessions done${r.reg.demi ? `, ${r.reg.demi} cut short` : ''}.</p>` : '';
  // ce que la course demande, et jusqu'où le programme peut monter d'ici là
  function butH(r) {
    const b = r.but, c = Regl.course; if (!r.vise) return ''; if (!b.min) return '<p class="soft">Add your race distance and elevation gain in the Race tab: the plan will adapt to it.</p>';
    const v = Calc.hm(b.haut * 60), juste = b.reste > 4 && b.haut < b.L * .85; return `<p>${nf(c.km, c.km % 1 ? 1 : 0)} km · +${met(c.dp || 0)}, about ${Calc.hm(b.min * 60)} at your level. Until then, your longest outing builds up to <b>${v}</b>${b.hdp ? ` with <b>+${b.hdp} m</b>` : ''}.</p>${juste ? `<div class="alerte org"><b>Time is short</b>${Calc.hm(b.L * 60)} would be ideal. I am not rushing the build-up, to avoid injury: start gently on the day, or aim for a shorter race.</div>` : ''}${b.min >= 480 ? '<p class="soft">For an ultra, two runs a week is a minimum: add hikes with elevation gain when you can.</p>' : ''}`;
  }
  function programme(r) {
    const c = r.cal; return `<div class="bloc prog">${c.map((s, i) => `<div class="ligne ${i === r.n && !r.avant ? 'ici' : ''}"><span class="num">${s.n}</span><span class="grow"><b>${s.jeudi.min} min${s.jeudi.detail ? ' · ' + esc(s.jeudi.detail) : ' easy'}</b><small>${s.longue.min ? 'Long ' + Calc.hm(s.longue.min * 60) + (s.longue.dp ? ` · +${s.longue.dp} m` : '') : ''}${s.longue.note ? (s.longue.min ? ' · ' : '') + esc(s.longue.note) : ''}${s.allegee ? ' · easy week' : ''}${s.reprise ? ' · reprise' : ''}</small></span><small>${s.bilan && !s.encours ? [['Session', s.bilan.jeudi], ['Long', s.bilan.longue]].filter(x => x[1]).map(([t, e]) => `<span class="${ETAT[e][1]}">${t} ${{ fait: '✓', court: '~', non: '✕' }[e]}</span>`).join('<br>') : esc(s.phase)}</small></div>`).join('')}</div>`;
  }
  function rendu() {
    const r = res = calcule(), c = Regl.course;
    const ks = Agenda.sports(auj()).map(a => a.k), jour = ks.includes('bas') ? 'A' : ks.includes('gainage') ? 'B' : null, ph = r.recup ? 'Recovering from your race. Pick a new goal whenever you like.' : r.avant ? 'The programme hasn’t started yet.' : r.fini ? 'Programme finished. Set a new goal in the settings.' : `Week ${r.n + 1} of ${r.total} · ${r.semaine.phase}${r.semaine.allegee ? ' · easy' : ''}${r.vides ? ` · shifted by ${r.vides} week${r.vides > 1 ? 's' : ''} without running` : ''}`;
    const M = Frais.manque(), J = c.date ? Calc.jours(auj(), deISO(c.date)) : null, ch = r.charge;
    return { h: `<div>${App.tetiere('Coach', `<button class="rondb" data-a="compte" aria-label="Account and settings">${App.pic('compte', 21)}</button>`, true)}${App.partieC('coach')}<p class="soft">${dateFr(auj(), { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, x => x.toUpperCase())}. ${esc(ph)}</p></div>
      ${M.length ? `<button class="alerte org urg" data-a="etatDonnees"><b>${M.map(x => x[0]).join(', ')}: out of date</b><span>${M[0][1]}</span></button>` : ''}${r.libre ? libreH(r) : seance(r)}
      ${Jour.h(r.repos || r.libre ? 0 : r.min)}${formeH()}${Agenda.h()}${regH(r)}<hr>
      ${r.vise ? pli('but', 'Towards your race', `in ${J} day${J > 1 ? 's' : ''}`, () => butH(r)) : ''}
      ${Carnet.l.length || ch.autre ? pli('charge', 'Training load', Forme.ETATS[ch.etat], () => `${Forme.chargeH(true)}<button data-a="aide" data-k="charge">How it is calculated</button>`) : ''}
      ${pli('renfo', 'Strength', jour ? 'planned today' : '', () => `${(jour ? [jour] : ['A', 'B']).map(k => `<div class="note"><b>${RENFO[k][0]}, 15 to 20 min</b><ul>${RENFO[k][1].map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('')}<p class="soft">Twice a week is enough. Add them to the calendar: “Leg strength” and “Core”.</p><button data-a="suAutre">Log a finished session</button>`)}
      ${pli('prog', 'Full plan', r.fini ? '' : `${r.total} weeks`, () => programme(r))}
      <p class="soft">General training guidance, not medical advice. Chest pain, feeling faint or unusual breathlessness: stop and call 112 (15 in France).</p>` };
  }

  /* ---------- boucles ---------- */
  const COUL = ['#0071eb', '#e8590c', '#8e44ad'];
  function renduBoucles() {
    return { bas: true, h: `<div class="row"><h2 class="grow">Near me</h2><button id="x" class="rondb" data-a="fermeBoucles" aria-label="Close">✕</button></div>
      ${boucles && boucles.length ? `<div class="bloc">${boucles.map((b, i) => `<button class="ligne" data-a="prendBoucle" data-i="${i}"><span class="sw" style="background:${COUL[i]}"></span><span class="grow"><b>${km(b.L)}${b.dp != null ? ` · +${met(b.dp)}` : ''}</b><small>${nf(b.che * 100)}% on trails · towards ${b.dir}</small></span><em>Open</em></button>`).join('')}</div><button data-a="oublieBoucles">Clear these loops</button>` : '<p class="soft">I start from your GPS position. Without one, I start from the centre of the map.</p>'}
      <label>Distance<div class="row"><input type="range" id="bk" min="3" max="40" step="0.5" value="${km0}" data-i="bk" class="grow"><b id="bkv" class="val">${nf(km0, 1)} km</b></div></label>
      <div class="opt">${Object.entries(PREF).map(([k, v]) => `<button data-a="pref" data-v="${k}" aria-pressed="${pref === k}">${v}</button>`).join('')}</div>
      ${cherche ? `<p class="soft attend">${esc(cherche)}</p><button data-a="stopBoucles">Stop</button>` : `<button class="go" data-a="chercheBoucles">${boucles && boucles.length ? 'Find more' : 'Find loops'}</button>`}` };
  }
  const ROSE = ['the north', 'the northeast', 'the east', 'the southeast', 'the south', 'the southwest', 'the west', 'the northwest'];
  async function une(dep, cible, dir, sens, act, jeton) {
    let r = cible / (2 * Math.PI) / 1.28, best = null;
    for (let e = 0; e < 3; e++) {
      const c = Calc.vers(dep, r, dir), pts = [dep, ...[1, 2, 3, 4].map(k => Calc.vers(c, r, dir + 180 + sens * k * 72)), dep]; let v; try { v = await Route.entre(pts, act); } catch (x) { if (/50[0-9]|429/.test(x.message)) throw x; dir += 25; if (jeton !== arretBoucle) return null; continue; }
      if (jeton !== arretBoucle) return null; const s = Trace.sansEpi(v.c, v.t, v.ch), L = Calc.longueur(s.c), b = { ...s, L, dirN: ((dir % 360) + 360) % 360 }; if (s.c.length > 5 && (!best || Math.abs(L - cible) < Math.abs(best.L - cible))) best = b; if (Math.abs(L - cible) / cible < .08) break; r *= Calc.borne(cible / Math.max(L, 200), .45, 1.8);
    }
    if (!best) return null; let ch = 0; for (let i = 1; i < best.c.length; i++) if (best.ch[i]) ch += Calc.dist(best.c[i - 1], best.c[i]); best.che = ch / best.L; const e = Calc.echantillonne(best.c, 40); best.dp = e.every(q => q.z != null) ? Calc.denivele(Calc.lisse(e.map(q => q.z), 2)).dp : null; best.dir = ROSE[Math.round(best.dirN / 45) % 8]; return best;
  }
  async function lance() {
    const jeton = ++arretBoucle, avant = boucles || []; boucles = []; ouvert = true; dessineB(); cherche = 'Finding your position…'; App.va('traces'); let dep; try { dep = await Carte.position(); } catch (e) { const c = Carte.map.getCenter(); dep = [c.lng, c.lat]; dit(e.message + ' Starting from the centre of the map.', 6000); } if (jeton !== arretBoucle) return;
    let dirs = [0, 45, 90, 135, 180, 225, 270, 315]; const d0 = Math.random() * 45; dirs = dirs.map(d => d + d0);
    if (pref === 'denivele') try { const r = km0 * 1000 / 8, rel = await Promise.all(dirs.map(async d => { const z = await Dem.altitudes([.3, .7, 1, 1.4, 1.8].flatMap(k => [-20, 0, 20].map(a => Calc.vers(dep, r * k, d + a)))); return [d, Math.max(...z) - Math.min(...z)]; })); dirs = rel.sort((a, b) => b[1] - a[1]).map(x => x[0]); } catch (e) {} else dirs.sort(() => Math.random() - .5);
    const n = pref === 'simple' ? 3 : 5; let ko = 0, trop = false, err = null;
    for (const d of dirs.slice(0, n)) { if (jeton !== arretBoucle) return; cherche = `Calculating loops… ${boucles.length} found`; App.rend(); try { const b = await une(dep, km0 * 1000, d, Math.random() < .5 ? 1 : -1, 'trail', jeton); if (jeton !== arretBoucle) return; if (b && Math.abs(b.L / 1000 - km0) / km0 < .35) { boucles.push(b); boucles.sort((a, b) => pref === 'denivele' ? (b.dp || 0) - (a.dp || 0) : pref === 'chemins' ? b.che - a.che : Math.abs(a.L / 1000 - km0) - Math.abs(b.L / 1000 - km0)); boucles.length = Math.min(3, boucles.length); dessineB(); if (visible()) Carte.aPlat(boucles.flatMap(b => b.c)); } else ko++; } catch (e) { err = e; break; } }
    if (jeton !== arretBoucle) return; cherche = ''; const neuf = boucles.length; if (!neuf) { boucles = avant; dessineB(); } if (!neuf) dit(err ? 'Routing isn’t responding. Try again in a moment.' : 'I couldn’t find a loop of that length here. Try another distance.'); garde(); App.rend(); if (boucles.length && visible()) Carte.aPlat(boucles.flatMap(b => b.c));
  }
  // la séance d'un des prochains jours, comme si rien n'était fait d'ici là
  const pour = n => { if (!n) { const r = calcule(); return r.libre ? repos(r, r.libre) : r; } if (dormi !== jourISO()) dort(); const d = auj(); d.setDate(d.getDate() + n); const R = Agenda.regle(), J = R ? Agenda.du(d) : null, r = Plan.conseil({ ...entree(d), autres: Suivi.autres(), forme: { ...forme, sommeil: 2, jambes: 2, pouls: false }, facile: Regl.facile, vma: Suivi.test(), long: R ? !!J && J.q === 'longue' : [0, 6].includes(d.getDay()), place: J }); r.long = R ? !!J && J.q === 'longue' : [0, 6].includes(d.getDay()); return R && !J && !r.course ? repos(r, Agenda.sports(d)) : r; };
  const repos = (r, a) => ({ ...r, repos: true, min: 0, titre: a.length ? a.map(Agenda.nomA).join(' et ') : 'Rest' });
  // la séance qui reste à faire aujourd'hui, ou rien
  const duJour = () => { try { const r = calcule(), b = r.semaine && r.semaine.bilan || {}; return r.libre || r.repos || r.course || r.avant || r.fini || !(r.min > 0) || (r.long ? b.longue : b.jeudi) === 'fait' ? null : res = r; } catch (e) { return null; } };
  const visible = () => ouvert && !Trace.t && !Sortie.active;
  // les boucles proposées restent en mémoire, même après avoir fermé l'appli
  const garde = () => (boucles && boucles.length ? DB.met('divers', { id: 'boucles', km0, pref, boucles }) : DB.ote('divers', 'boucles')).catch(() => {});
  async function recharge() { try { const d = await DB.lit('divers', 'boucles'); if (d && !boucles) { ({ km0, pref, boucles } = d); if (App.onglet === 'coach') App.rend(true); } } catch (e) {} }
  const dessineB = () => Carte.pret.then(() => Carte.pose('candidats', (visible() && boucles || []).map((b, i) => Carte.li(b.c.map(p => p.slice(0, 2)), { c: COUL[i], o: 1 })).reverse()));
  Object.assign(App.actions, { quandMeme: () => { quandMeme = jourISO(); App.rend(true); },
    forme: b => { const n = b.dataset.n; forme[n] = n === 'ill' ? b.dataset.v === '1' : +b.dataset.v; Suivi.note(n, forme[n]); App.rend(true); }, long: b => { long = !!b.dataset.v; App.rend(true); },
    ouvreBoucles: () => { km0 = km0 || 8; boucles = boucles || []; ouvert = true; dessineB(); App.va('traces'); if (boucles.length && visible()) Carte.aPlat(boucles.flatMap(b => b.c)); }, oublieBoucles: () => { arretBoucle++; cherche = ''; boucles = []; garde(); dessineB(); App.rend(); }, boucleSeance: () => { km0 = Calc.borne(Math.round(res.km * 2) / 2, 3, 40); pref = res.dp || res.type === 'cote' ? 'denivele' : 'chemins'; lance(); }, pref: b => { pref = b.dataset.v; App.rend(true); },
    chercheBoucles: lance, stopBoucles: () => { arretBoucle++; cherche = ''; garde(); App.rend(); }, fermeBoucles: () => { if (cherche) { arretBoucle++; cherche = ''; garde(); } ouvert = false; dessineB(); App.rend(); },
    prendBoucle: async b => { const o = boucles[+b.dataset.i]; arretBoucle++; cherche = ''; garde(); const a = o.c[0].slice(0, 2); await Trace.depuisLigne({ nom: 'Loop of ' + km(o.L, 0), act: 'trail', segs: [{ c: o.c, t: o.t, ch: o.ch }], cp: [{ p: a }, { p: o.c.at(-1).slice(0, 2) }] }); }
  });
  App.glisse.bk = e => { km0 = +e.value; $('#bkv').textContent = nf(km0, 1) + ' km'; };
  return { entree, get seance() { return res; }, conseil: () => res = calcule(), duJour, pour, dort, rendu, renduBoucles, recharge, dessineB, get visible() { return visible(); }, get ouvert() { return ouvert; } };
})();
