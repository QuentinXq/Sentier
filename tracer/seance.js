// Séances guidées : la voix annonce chaque étape pendant l'enregistrement.
'use strict';
const Seance = (() => {
  let prete = null; const GEN = { seuil: 'Au seuil', cote: 'Côtes', vif: 'Vite', reprise: 'Course et marche' }, duree = s => s < 60 ? s + ' secondes' : s % 60 ? `${Math.floor(s / 60)} minute${s >= 120 ? 's' : ''} ${s % 60}` : `${s / 60} minute${s >= 120 ? 's' : ''}`, mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  async function prepare() {
    const r = Coach.seance, d = r && Calc.seance(r) || Regl.seance || { genre: 'seuil', ech: 15, n: 3, eff: 6, rec: 2, ret: 10 }, f = v => String(Math.round(v * 100) / 100).replace('.', ',');
    const v = await App.formulaire('Séance guidée', [{ n: 'genre', l: 'Type', v: d.genre, t: 'choix', o: GEN }, { n: 'ech', l: 'Échauffement (min)', v: f(d.ech), t: 'decimal' }, { n: 'n', l: 'Répétitions', v: d.n, t: 'decimal' }, { n: 'eff', l: 'Durée de l’effort (min)', v: f(d.eff), t: 'decimal' }, { n: 'rec', l: 'Récupération (min)', v: f(d.rec), t: 'decimal' }, { n: 'ret', l: 'Retour au calme (min)', v: f(d.ret), t: 'decimal' }]); if (!v) return;
    const n = (x, a, b) => { const y = parseFloat(String(x).replace(',', '.')); return Calc.borne(isFinite(y) ? y : a, a, b); }, o = { genre: v.genre, ech: n(v.ech, 0, 90), n: Math.round(n(v.n, 1, 40)), eff: n(v.eff, .15, 60), rec: n(v.rec, 0, 30), ret: n(v.ret, 0, 90) }; Regl.seance = o; Regl.sauve(); const e = Calc.etapesSeance(o), tot = e.at(-1).de + e.at(-1).sec;
    const nom = `${GEN[o.genre]} ${o.n} × ${o.eff < 1 ? Math.round(o.eff * 60) + ' s' : f(o.eff) + ' min'}`; if (!await demande(nom, `${Calc.hm(tot)} au total. La voix annonce chaque étape. Garde l’écran allumé : si le téléphone se verrouille, elle s’arrête. « Économiser la batterie » affiche un écran noir.`, [['go', 'Démarrer', 'go']])) return;
    prete = { e, nom, i: -1, dec: 0 }; Sortie.parle(Regl.voix ? 'C’est parti.' : ''); try { await Sortie.pars(o.genre === 'cote' ? 'trail' : 'route'); } finally { prete = null; }
  }
  function annonce(s, e) { const suite = s.e[s.i + 1]; return e.t === 'eff' ? `${e.nom}, ${e.k} sur ${e.n}. ${duree(e.sec)}.` : `${e.nom}. ${duree(e.sec)}.${e.t === 'rec' && suite && suite.k === suite.n ? ' La dernière arrive.' : ''}`; }
  // appelé chaque seconde par l'enregistreur ; t : secondes écoulées hors pause
  function tic(s, t) {
    t += s.dec; const F = s.e.at(-1), fin = F.de + F.sec; if (s.i >= s.e.length) return; if (t >= fin) { s.i = s.e.length; $('#nsX').textContent = 'Séance terminée'; Sortie.parle('Séance terminée. Bien joué.', true); return App.rend(true); } const i = s.e.findIndex(e => t < e.de + e.sec), e = s.e[i], r = Math.ceil(e.de + e.sec - t);
    if (i !== s.i) { s.i = i; s.b = 0; Sortie.parle(annonce(s, e), e.t === 'eff'); App.rend(true); } else if (r <= 3 && r > 0 && s.b !== r) { s.b = r; Sortie.bip(); }
    const f = (k, v) => { const x = document.getElementById(k); if (x && x.textContent !== v) x.textContent = v; }; f('zT', mmss(r)); f('nsX', titre(e) + ' · ' + mmss(r)); const b = document.getElementById('zB'); if (b) b.style.width = (t - e.de) / e.sec * 100 + '%';
  }
  const titre = e => e.nom + (e.k ? ` ${e.k}/${e.n}` : '');
  function rendu(s) { if (!s) return ''; if (s.i >= s.e.length) return '<div class="sea ret"><b>Séance terminée</b><small>Tu peux continuer ou terminer la sortie.</small></div>'; const e = s.e[Math.max(0, s.i)], n = s.e[Math.max(0, s.i) + 1]; return `<div class="sea ${e.t}"><div class="row"><b class="grow">${esc(titre(e))}</b><b id="zT" class="gros">${mmss(e.sec)}</b></div><div class="bar"><i id="zB" style="width:0"></i></div><div class="row"><small class="grow">${n ? 'Ensuite : ' + esc(titre(n).toLowerCase()) + ', ' + mmss(n.sec) : 'Dernière étape'}</small><button class="mini" data-a="passe">Passer</button></div></div>`; }
  App.actions.seance = prepare; App.actions.passe = () => { const S = Sortie.etat, s = S && S.seance; if (!s || s.i >= s.e.length) return; const e = s.e[Math.max(0, s.i)]; s.dec += e.de + e.sec - (S.sec + s.dec) + .01; Sortie.tic(); };
  return { tic, rendu, get prete() { return prete; } };
})();
