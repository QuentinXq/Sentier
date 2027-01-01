// Météo et vigilance là où tu es, en tête de Conditions, et la meilleure heure pour une sortie d'une heure.
'use strict';
const Jour = (() => {
  const K = 'sentier.ici'; let W = null, cours = false, der = null; try { der = JSON.parse(localStorage.getItem(K)); } catch (e) {}
  // position du moment, sinon la dernière connue : la page ne demande jamais l'accord d'elle-même
  const lieu = () => Carte.ici ? { p: Carte.ici, vieux: false } : der && Array.isArray(der.p) ? { p: der.p, vieux: true } : null;
  function bouge(p) { const loin = !der || Calc.dist(der.p, p) > 1500, neuf = !Carte.ici; if (loin) { der = { p: p.map(v => +v.toFixed(2)), t: Date.now() }; try { localStorage.setItem(K, JSON.stringify(der)); } catch (e) {} if (typeof Widget !== 'undefined') Widget.bientot(); if (typeof Frais !== 'undefined') Frais.guette(); } if (neuf && !loin && typeof Frais !== 'undefined') Frais.guette(); if ((loin || neuf) && App.onglet === 'conditions') setTimeout(() => App.onglet === 'conditions' && App.rend(true)); }
  function lit(p) {
    const k = p.map(v => v.toFixed(2)).join(), age = W && W.k === k ? Date.now() - W.t : Infinity; if (cours || age < (W && W.x ? 18e5 : 6e4) || !navigator.onLine) return; cours = true; const f = new Date(); f.setDate(f.getDate() + 1);
    Croise.point(p, null, jourISO(), jourISO(f)).then(x => { if (!x.heures.length) throw new Error('vide'); W = { k, t: Date.now(), x }; }).catch(() => { W = W && W.k === k && W.x ? { ...W, t: Date.now() - 17e5 } : { k, t: Date.now(), x: null }; }).then(() => { cours = false; if (App.onglet === 'conditions') App.rend(true); });
  }
  const deg = v => v == null ? '–' : nf(v).replace('-', '−') + '°';
  // le créneau de la séance : aujourd'hui s'il reste du temps, sinon demain
  function creneau(x, p, min) {
    const now = new Date(Date.now() + x.dec * 1000), H = now.getUTCHours(), h = x.heures.map((t, i) => { const c = Croise.heure(x, i); return { pluie: c.mm == null ? 0 : (c.mm + c.mmMax) / 2, code: c.code, raf: c.raf, res: c.r ?? c.t, or: c.or, nor: c.nor }; });
    for (const j of [0, 1]) { const d = new Date(); d.setDate(d.getDate() + j); const l = j ? h : h.map((q, i) => i <= H ? { ...q, code: 99, raf: 200 } : q), c = (!j && H >= 20) ? null : Calc.creneau(l, j, Math.max(30, min || 45), Calc.soleil(d, p[1], p[0]), j ? 16 : 20); if (c && (j || c.d > H * 60)) return { ...c, j }; } return null;
  }
  // ava : { n } niveau du massif où l'on est ; n absent, pas encore lu
  function h(min = 60, l = lieu(), ava = null) {
    if (!l) return `<h3>Météo</h3><p class="soft">Je peux te dire la météo, la vigilance et la meilleure heure pour sortir, là où tu es.</p><button data-a="jourIci">Utiliser ma position</button>`; lit(l.p); const k = l.p.map(v => v.toFixed(2)).join(), x = W && W.k === k ? W.x : null, vig = Croise.vigiH([l.p]);
    if (!x) return `<h3>Météo</h3>${vig}${!navigator.onLine ? '<p class="soft">Pas de météo sans réseau.</p>' : W && W.k === k ? '<p class="orgt">Météo indisponible pour l’instant.</p><button data-a="jourMeteo">Réessayer</button>' : '<p class="soft attend">Je regarde la météo…</p>'}`;
    const loc = new Date(Date.now() + x.dec * 1000).toISOString().slice(0, 13), i = x.heures.findIndex(t => t.slice(0, 13) === loc), c = i < 0 ? null : Croise.heure(x, i); if (!c || !c.n) return `<h3>Météo</h3>${vig}<p class="orgt">Météo indisponible pour l’instant.</p><button data-a="jourMeteo">Réessayer</button>`;
    // pas de bonne heure pendant une vigilance orange ou rouge ; pas de feu vert tant qu'elle n'est pas confirmée
    const m = Math.round((Date.now() - W.t) / 6e4), neige = ava && ava.n >= 3, grave = /vig[34]"/.test(vig) || neige || ava && ava.n == null, doute = !grave && !vig.startsWith('<p class="soft">✓') && !/vig2"/.test(vig), q = min && !grave ? creneau(x, l.p, min) : null, r = q ? q.r.slice(0, 2).map(y => y.t).join(', ') : '';
    // une alerte passe avant tout ; quand tout va bien, elle tient en dessous
    const calme = vig.startsWith('<p class="soft">✓'); return `<h3>Météo</h3>${calme ? '' : vig}<div class="mnow">${emo(c.code ?? 3, Decor.phase(l.p) === 'nuit')}<b>${deg(c.t)}</b><div><b>${ciel(c)}</b><small>${c.r != null ? `Ressenti ${deg(c.r)} · ` : ''}vent ${nf(c.v || 0)}${c.raf != null ? `, rafales jusqu’à ${nf(c.raf)}` : ''} km/h</small></div></div>${q ? `<div class="heureb"><span class="feu ${doute && q.feu === 'vert' ? 'orange' : q.feu}" aria-hidden="true"></span><span class="grow"><b>${q.j ? 'Demain' : 'Meilleure heure'}, ${Calc.heure(q.d)}</b><small>${r ? esc(r.replace(/^./, y => y.toUpperCase())) : doute ? 'Beau créneau, mais la vigilance n’est pas confirmée' : 'Rien à signaler pour une sortie d’une heure'}</small></span></div>` : ''}${neige ? `<p class="bad">Risque d’avalanche ${ava.n} sur 5 : pas de «\u00a0meilleure heure\u00a0» à te proposer en montagne.</p>` : ''}${calme ? vig : ''}${Methode.bt('meteo')}<p class="soft">${l.vieux ? 'À ta dernière position connue. ' : ''}${m < 10 ? '' : `Lue il y a ${m} min.`}</p>`.replace(/<p class="soft"><\/p>$/, '');
  }
  // le temps qu'il fait maintenant, pour le résumé ; null : pas encore lu
  function maint(l) { lit(l.p); const k = l.p.map(v => v.toFixed(2)).join(), x = W && W.k === k ? W.x : undefined; if (!x) return x; const t = new Date(Date.now() + x.dec * 1000).toISOString().slice(0, 13), i = x.heures.findIndex(y => y.slice(0, 13) === t), c = i < 0 ? null : Croise.heure(x, i); return c && c.n ? c : null; }
  Object.assign(App.actions, { jourIci: async () => { await Carte.position(); App.rend(true); }, jourMeteo: () => { W = null; App.rend(true); } });
  return { h, maint, deg, bouge, lieu, get W() { return W; }, set W(v) { W = v; } };
})();
window.JourPret = true;
