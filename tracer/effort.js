// Pendant l'effort : écran à gros chiffres, vibrations, passage automatique au sombre, taille du texte de l'iPhone.
'use strict';
const Effort = (() => {
  /* ---------- vibrations ---------- */
  const MOTIF = { depart: 260, pause: [90, 90, 90], reprise: 90, fin: [90, 90, 90, 90, 320], virage: [260, 120, 260], hors: [90, 70, 90, 70, 90, 70, 90, 70, 90], km: 40, leger: 12 };
  const V = () => ({ on: true, virage: true, km: false, ...(Regl.vib || {}) });
  function vibre(k) { const v = V(); if (!v.on || k === 'virage' && !v.virage || k === 'km' && !v.km) return; if (window.Natif) return void Natif.appel('vibre', { k }).catch(() => {}); try { navigator.vibrate && navigator.vibrate(MOTIF[k]); } catch (e) {} }
  // un léger retour sous le doigt pour les boutons qui comptent
  document.addEventListener('click', e => { if (e.target.closest('#nav button,#rec,button.go,button.depart,#noir')) vibre('leger'); }, true);

  /* ---------- virages, lus dans la forme du tracé ---------- */
  let vK = '', vL = []; const virages = (id, pts) => { if (vK !== id) { vK = id; vL = Calc.virages(pts); } return vL; };

  /* ---------- écran ---------- */
  const E = document.createElement('section'); E.id = 'course'; E.hidden = true; E.setAttribute('aria-label', 'Écran course');
  E.innerHTML = `<div class="ec1"><i id="ecI"></i><div class="grow"><b id="ecT"></b><span id="ecS"></span></div><button data-a="effFerme" aria-label="Voir la carte">${trait('carte', 28)}</button></div><button class="ec2" data-a="effGrand" aria-label="Changer le grand chiffre"><span id="ecL"></span><b id="ecV">–</b></button><div class="ec3"><div><span id="ecAl">Allure</span><b id="ecA">–</b></div><div><span id="ecHl">Temps</span><b id="ecH">0:00</b></div></div><div class="ec4"><div><span>D+</span><b id="ecD">0 m</b></div><button data-a="effBut"><span id="ecOl">Objectif</span><b id="ecO">Fixer</b></button></div><div class="ec5"><button id="ecP" data-a="pause">${trait('pas', 38)}Pause</button><button id="ecR" data-a="pause">Reprendre</button><button id="ecF"><i></i><span>Terminer<small>reste appuyé</small></span></button></div>`;
  document.body.append(E);
  const x = {}; for (const i of ['I', 'T', 'S', 'L', 'V', 'A', 'Al', 'H', 'Hl', 'D', 'O', 'Ol', 'P', 'R', 'F']) x[i] = E.querySelector('#ec' + i);
  const met1 = (e, v) => { if (e.textContent !== v) e.textContent = v; }; let icV = '';
  const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const duree = s => s < 3600 ? mmss(s) : Math.floor(s / 3600) + ' h ' + String(Math.floor(s / 60) % 60).padStart(2, '0');
  // le grand chiffre : distance au départ, un appui passe au suivant
  const GR = { dist: 'Distance, km', reste: 'Reste, km', monte: 'Reste à monter, m', temps: 'Temps' }, choix = suivi => { const l = suivi ? ['dist', 'reste', 'monte', 'temps'] : ['dist', 'temps']; return { l, k: l.includes(Regl.geantC) ? Regl.geantC : 'dist' }; };
  let der = null;
  function tic(o) {
    der = o; const { S, suivi } = o; soir(S);
    // vibrations liées au parcours, même quand cet écran est fermé
    const pts = suivi && suivi.prof ? suivi.prof.pts : null, ok = pts && S.i != null; let v = null, dv = 0;
    if (ok && S.dessus && !S.pause) { const l = virages(suivi.id + '|' + pts.length + '|' + pts.at(-1).d, pts), d = pts[S.i].d, fin = o.bout.d; v = l.find(q => q.d > d + 6 && q.d < fin); dv = v ? v.d - d : 0; if (v && !v.lacets && dv <= 55 && S.virage !== v.d) { S.virage = v.d; vibre('virage'); } }
    const k = Math.floor(S.d / 1000); if (S.kmV == null) S.kmV = k; else if (k > S.kmV) { S.kmV = k; vibre('km'); }
    if (E.hidden) return;
    let l; const dir = q => q.s === 'd' ? 'À droite' : 'À gauche', arr = m => m < 100 ? Math.round(m / 10) * 10 : Math.round(m / 20) * 20;
    if (S.pause) l = ['pas', 'En pause depuis ' + mmss((Date.now() - S.pause) / 1000), 'Rien n’est compté'];
    else if (S.prec == null) l = ['pos', 'Recherche du GPS…', 'Attends un instant à ciel ouvert'];
    else if (S.hors >= 3) l = ['alerte', 'Tu es à ' + met(S.ecart) + ' du tracé', 'Regarde la carte pour le rejoindre', 'bad'];
    else if (Date.now() % 24e3 < 16e3 && (l = Vigie.bref()));
    else if (S.seance && S.seance.i >= 0 && S.seance.i < S.seance.e.length) { const e = S.seance.e[S.seance.i], r = e.de + e.sec - (o.sec + S.seance.dec), n = S.seance.e[S.seance.i + 1]; l = ['heure', e.nom + (e.k ? ` ${e.k}/${e.n}` : '') + ' : ' + mmss(r), n ? 'Ensuite : ' + n.nom.toLowerCase() : 'Dernière étape']; }
    else if (o.mange && o.mange.dans <= 2) l = ['goutte', o.mange.txt, o.mange.dans < 1 ? 'Maintenant' : 'Dans 2 minutes'];
    else if (ok && !S.dessus) l = ['trace', 'Rejoins le tracé', met(S.ecart) + ' à parcourir'];
    else if (ok) { const sous = S.pj && S.pj.suite || S.nom || 'Tu suis ton tracé'; l = v && dv < 600 ? [v.lacets ? 'lacets' : v.s === 'd' ? 'droite' : 'gauche', (v.lacets ? 'Lacets' : dir(v)) + ' dans ' + arr(dv) + '\u00a0m', sous] : ['droit', 'Suis le chemin' + (v ? ' ' + km(dv) : ''), sous]; }
    else l = ['pos', S.nom || ACT[S.act] || 'Sortie', 'GPS à ' + Math.round(S.prec) + ' m près'];
    if (icV !== l[0]) { icV = l[0]; x.I.innerHTML = trait(l[0], 32, 2.4); } met1(x.T, l[1]); met1(x.S, l[2]); E.classList.toggle('hors', l[3] === 'bad'); E.classList.toggle('arret', !!S.pause);
    const g = choix(ok).k; met1(x.L, GR[g]); const val = g === 'temps' ? o.chrono : g === 'dist' ? nf(S.d / 1000, 2) : g === 'reste' ? nf(Math.max(0, o.bout.d - pts[S.i].d) / 1000, 1) : nf(Math.round(Math.max(0, o.bout.dp - pts[S.i].dp))); met1(x.V, val); E.style.setProperty('--gl', Math.max(4, val.length + (val.includes(' ') ? .3 : 0)));
    // le temps ne s'affiche pas deux fois : la distance prend sa place
    met1(x.A, o.al); met1(x.Hl, g === 'temps' ? 'Distance, km' : 'Temps'); const h = g === 'temps' ? nf(S.d / 1000, 2) : o.chrono; met1(x.H, h); x.H.style.setProperty('--n', Math.max(4.500, h.length)); x.A.style.setProperty('--n', Math.max(4.500, o.al.length));
    met1(x.D, met(montee(S, pts))); const av = avance(o); E.dataset.av = av == null ? '' : av > 15 ? 'av' : av < -15 ? 're' : 'ok'; met1(x.Ol, av == null ? 'Objectif' : av > 15 ? 'En avance' : av < -15 ? 'En retard' : 'Objectif'); met1(x.O, av == null ? (but(o) ? '–' : 'Fixer') : Math.abs(av) <= 15 ? 'À l’heure' : duree(Math.abs(av)));
  }
  // sur le tracé, la montée vient du relief ; ailleurs, du baromètre ou du GPS
  const montee = (S, pts) => pts && S.i != null && S.i0 != null && S.dessus ? Math.max(0, pts[S.i].dp - pts[S.i0].dp) : S.monte || 0;
  const but = ({ S, suivi }) => suivi && S.i != null || S.vise;
  // secondes d'avance sur l'objectif : temps visé, sinon temps prévu pour ce parcours, sinon allure choisie
  function avance({ S, suivi, est, sec, rang, vise }) {
    if (suivi && est && S.i != null) { if (!S.dessus) return null; const tot = est.at(-1); return tot > 0 ? est[rang] * (vise ? vise * 60 / tot : 1) - sec : null; }
    return S.vise && S.d > 100 ? S.d / 1000 * S.vise - sec : null;
  }
  async function fixe() {
    if (!der) return; const { S, suivi, est, vise } = der, t = suivi && est;
    const r = await App.formulaire(t ? 'Temps visé pour ce parcours' : 'Allure visée', [t ? { n: 'v', l: 'Heures et minutes, par exemple 2h40', v: Calc.hm((vise ? vise * 60 : est.at(-1))).replace(/\s/g, '') } : { n: 'v', l: 'Minutes et secondes par km, par exemple 5:30', v: mmss(S.vise || Regl.viseA || Regl.facile) }], (t ? S.viseT : S.vise) ? 'Enlever l’objectif' : ''); if (!r) return;
    if (r === 'supprime') { delete S.vise; delete S.viseT; } else { const m = /^\s*(\d{1,3})\s*[:h'’.,]?\s*(\d{0,2})/.exec(r.v); if (!m) return dit('Je n’ai pas compris ce temps.'); if (t) { const n = /h|:/.test(r.v) ? +m[1] * 60 + +(m[2] || 0) : +(/^\s*(\d+)/.exec(r.v)[1]); if (n < 5 || n > 6000) return dit('Vérifie le temps visé.'); S.viseT = n; } else { const n = +m[1] * 60 + +(m[2] || 0); if (n < 120 || n > 1800) return dit('Vérifie l’allure visée.'); S.vise = Regl.viseA = n; Regl.sauve(); } }
    Sortie.tic();
  }
  /* « Terminer » demande un appui long ; au clavier ou avec VoiceOver, un appui simple suffit */
  let tF = 0; const lache = () => { if (!tF) return; clearTimeout(tF); tF = 0; x.F.classList.remove('tient'); };
  x.F.addEventListener('pointerdown', e => { if (e.button) return; x.F.classList.add('tient'); tF = setTimeout(() => { tF = 0; x.F.classList.remove('tient'); vibre('leger'); App.actions.arrete(); }, 900); });
  x.F.addEventListener('pointerup', () => { if (tF) dit('Reste appuyé pour terminer.', 2200); lache(); }); x.F.addEventListener('pointercancel', lache); x.F.addEventListener('pointerleave', lache); x.F.addEventListener('click', e => { if (!e.detail) App.actions.arrete(); }); E.addEventListener('contextmenu', e => e.preventDefault());
  function ouvre() { if (!Sortie.active) return; E.hidden = false; document.body.classList.add('encourse'); icV = ''; Sortie.tic(); }
  function ferme() { E.hidden = true; document.body.classList.remove('encourse'); }
  Object.assign(App.actions, { effOuvre: () => { Sortie.note({ ecran: 1 }); ouvre(); }, effFerme: () => { Sortie.note({ ecran: 0 }); ferme(); }, effBut: fixe, effGrand: () => { const { l, k } = choix(der && der.suivi && der.S.i != null); Regl.geantC = l[(l.indexOf(k) + 1) % l.length]; Regl.sauve(); Sortie.tic(); } });

  /* ---------- sombre dès la nuit pendant une sortie, sinon comme l'iPhone ---------- */
  let vuN = 0; const nuit = p => { const n = new Date(), s = Calc.soleil(n, p[1], p[0]), m = n.getHours() * 60 + n.getMinutes(); return !!s && (m > s.coucher + 15 || m < s.lever - 15); };
  function peint() { Carte.pret.then(repeint); }
  function repeint() { Carte.applique(); Cieux.repeint(); if (window.Natif) Natif.appel('theme', { sombre: document.documentElement.dataset.theme === 'dark' }).catch(() => {}); }
  function soir(S) { if (S && !S.p || S && Date.now() - vuN < 3e4 && Nuit.vu) return; vuN = Date.now(); const s = !!S && nuit(S.p); Nuit.vu = !!S; if (s === Nuit.soir) return; Nuit.soir = s; peint(); }
  Nuit.mq.addEventListener('change', peint); Carte.pret.then(() => setTimeout(peint, 300));
  App.changements.theme = e => { Regl.theme = e.value; Regl.sauve(); peint(); }; App.changements.accueil = e => { Regl.accueil = e.value; Regl.sauve(); }; App.changements.ecranAuto = e => { Regl.ecranAuto = e.checked; Regl.sauve(); }; App.changements.vib = e => { Regl.vib = { ...V(), [e.dataset.k]: e.checked }; Regl.sauve(); if (e.checked) vibre(e.dataset.k === 'on' ? 'depart' : e.dataset.k); App.rend(true); };

  /* ---------- taille du texte réglée sur l'iPhone ---------- */
  function taille() { let f = 1; if (CSS.supports('font', '-apple-system-body')) { const s = document.createElement('span'); s.style.cssText = 'font:-apple-system-body;position:absolute;visibility:hidden'; s.textContent = 'a'; document.body.append(s); f = parseFloat(getComputedStyle(s).fontSize) / 17 || 1; s.remove(); } document.documentElement.style.setProperty('--zt', Calc.borne(f, 1, 1.3).toFixed(3)); document.documentElement.classList.toggle('grandt', f > 1.12); }
  taille(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { taille(); soir(der && Sortie.active ? der.S : null); } });

  if (window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--dk', $('#dock').offsetHeight + 'px')).observe($('#dock'));

  const reglagesH = () => { const v = V(), c = (k, t, s) => `<label class="ligne case"><span class="grow"><b>${t}</b><small>${s}</small></span><input type="checkbox" data-c="vib" data-k="${k}" ${v[k] ? 'checked' : ''}></label>`; return `<h3>Écran course</h3><div class="bloc"><label class="ligne case"><span class="grow"><b>L’ouvrir au départ</b><small>En course et en trail. Sinon, la carte s’affiche.</small></span><input type="checkbox" data-c="ecranAuto" ${Regl.ecranAuto !== false ? 'checked' : ''}></label></div><h3>Apparence</h3><label>Ouvrir l’appli sur<select data-c="accueil">${[['jour', 'Aujourd’hui'], ['carte', 'La carte']].map(([k, t]) => `<option value="${k}" ${(Regl.accueil || 'jour') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Couleurs<select data-c="theme">${[['auto', 'Automatique'], ['clair', 'Toujours clair'], ['sombre', 'Toujours sombre']].map(([k, t]) => `<option value="${k}" ${(Regl.theme || 'auto') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><p class="soft">En automatique : comme ton iPhone, et sombre dès la nuit pendant une sortie.</p><h3>Vibrations</h3><div class="bloc">${c('on', 'Vibrations', 'Départ, pause, arrivée, sortie du tracé')}${v.on ? c('virage', 'Avant un virage', 'À 50 m, sauf dans les lacets') + c('km', 'À chaque kilomètre', 'Un coup léger') : ''}</div>`; };
  return { vibre, tic, ouvre, reglagesH, taille,
    debut: S => { if (S.ecran == null) S.ecran = Regl.ecranAuto !== false && (S.act === 'route' || S.act === 'trail') ? 1 : 0; S.ecran ? ouvre() : ferme(); }, fin: garde => { ferme(); der = null; if (garde) vibre('fin'); soir(null); } };
})();
