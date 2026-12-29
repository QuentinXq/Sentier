// Parcours de plusieurs jours : où on en est, quelle étape vient ensuite, et le bilan jour après jour.
'use strict';
const Marche = (() => {
  const bornes = T => [0, ...T.nuits, T.prof.pts.at(-1).d], fin = T => T.prof.pts.at(-1).d;
  // l'avancement ne vaut que pour le tracé tel qu'il était : si sa longueur a changé, on repart de zéro
  const lit = T => T && T.prof && T.marche && Math.abs(T.marche.D - fin(T)) < 50 ? T.marche : null;
  const fait = T => { const m = lit(T); return m ? m.fait : 0; };
  // prochaine étape : null si le parcours tient en un jour, -1 s'il est terminé
  const prochain = T => !T || !T.prof || !T.nuits.length && !lit(T) ? null : bornes(T).slice(1).findIndex(d => d > fait(T) + 200);
  const estFait = (T, i) => !!lit(T) && lit(T).j.some(r => r.fait >= bornes(T)[i + 1] - 200 && r.deb < bornes(T)[i + 1] - 200);
  const nom = T => { const j = prochain(T); return j == null ? 'Partir' : j < 0 ? 'Refaire ce parcours' : `Partir pour le jour ${j + 1}`; };
  function etape(T, i) {
    const J = Prepa.journees(Trace.temps(T)).l, j = J[i], h = j.hut; return { j: i, n: J.length, a: j.a, c: j.c, nom: h ? h.nom : i === J.length - 1 ? 'l’arrivée' : 'ton bivouac', p: h && h.p || T.prof.pts[j.c].p, hut: !!h };
  }
  // la journée est finie : la nuit prévue suit l'endroit où l'on s'est vraiment arrêté
  function termine(T, s, o) {
    const et = s.et, D = fin(T), b = bornes(T), q = T.prof.pts, deb = b[et.j] ?? q[et.a].d, but = b[et.j + 1] ?? D; let d = s.i != null && s.ecart < 600 ? q[s.i].d : but, bouge = false; if (Math.abs(d - but) < 600) d = but; else if (D - d < 300) d = D;
    if (d !== but) { d = Math.round(Math.max(d, deb + 200)); T.nuits = d >= D ? T.nuits.slice(0, et.j) : [...T.nuits.slice(0, et.j), d, ...T.nuits.slice(et.j + 1).filter(x => x > d + 300)]; bouge = d < D; }
    const m = lit(T), av = m ? m.j.filter(r => r.fait <= deb + 200) : []; T.marche = { D, fait: d, j: [...av, { id: o.id, n: et.j + 1, date: s.debut, km: o.km, min: o.min, dp: o.dp, prevu: s.prevu, deb, fait: d }] };
    // les dates des jours suivants se calent sur la réalité
    const j0 = new Date(s.debut); j0.setDate(j0.getDate() - et.j); const h = new Date(s.debut), hh = String(h.getHours()).padStart(2, '0') + ':' + String(h.getMinutes()).padStart(2, '0'); T.depart = { ...T.depart, jour: jourISO(j0), h: et.j ? T.depart && T.depart.h || '08:00' : hh }; Etape.cache();
    return { bouge, d, reste: d < D - 200 };
  }
  function cadreH(T) {
    const m = lit(T); if (!m || !m.j.length) return ''; const D = fin(T), j = prochain(T), s = k => m.j.reduce((x, r) => x + (r[k] || 0), 0), pl = m.j.length > 1;
    return `<h3>${j < 0 ? 'Parcours terminé' : 'Ton avancement'}</h3><div class="avc" role="img" aria-label="${Math.round(m.fait / D * 100)} % du parcours"><i style="width:${Calc.borne(m.fait / D * 100, 2, 100).toFixed(1)}%"></i></div><p class="soft">${j < 0 ? `${km(D)} de tracé, bravo.` : `Km ${nf(m.fait / 1000, 1)} sur ${nf(D / 1000, 1)}. Reste ${km(D - m.fait)}.`}</p>
      <div class="bloc">${m.j.map(r => `<button class="ligne" data-a="sortie" data-i="${esc(r.id)}"><span class="jn" style="--j:${Trace.cj(r.n - 1)}">${r.n}</span><span class="grow"><b>${nf(r.km, 1)} km · +${met(r.dp || 0)}</b><small>${dateFr(r.date)}${r.prevu ? ` · prévu ${Calc.hm(r.prevu * 60)}` : ''}</small></span><b>${Calc.hm(r.min * 60)}</b></button>`).join('')}${pl ? `<div class="ligne"><span class="grow"><b>Total</b><small>${m.j.length} jours</small></span><span class="fin"><b>${nf(s('km'), 1)} km · +${met(s('dp'))}</b><small>${Calc.hm(s('min') * 60)}</small></span></div>` : ''}</div><button class="mini raz" data-a="marcheRaz">Remettre à zéro</button><hr>`;
  }
  Object.assign(App.actions, { marcheRaz: async () => { const T = Trace.t; if (!T || await demande('Remettre l’avancement à zéro ?', 'Tes sorties restent dans Activité. Le parcours repart du jour 1.', [['oui', 'Remettre à zéro', 'rouge']]) !== 'oui' || Trace.t !== T) return; T.marche = null; Trace.maj(); } });
  return { lit, prochain, estFait, nom, etape, termine, cadreH };
})();
