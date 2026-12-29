// « Me prévenir » : la sortie prévue est confiée à l'iPhone, qui rappelle la veille et le matin, et vérifie entre les deux quand iOS le permet.
'use strict';
const Veille = (() => {
  const V = { peut: () => !!window.Natif, moi: null };
  // le prochain jour de marche du tracé ouvert : heure, point haut, départements et massifs à surveiller
  async function prepare(T) {
    const multi = T.nuits.length > 0, i = Math.max(0, Marche.prochain(T) || 0), J = multi ? Etape.jours().l[i] : null, q = multi ? T.prof.pts.slice(J.a, J.c + 1) : T.prof.pts, hi = q.reduce((a, b) => b.z > a.z ? b : a), d = multi ? new Date(J.date) : deISO(T.depart.jour), [h, m] = T.depart.h.split(':').map(Number); d.setHours(h, m, 0, 0);
    const vg = await Promise.all([q[0].p, hi.p].map(p => Croise.vigiSur(p).catch(() => null))), tp = Trace.temps(T), dur = multi ? Math.max(60, (J.fin || 0) - (h * 60 + m)) * 6e4 : tp.at(-1) * 1300;
    return { t: +d, fin: +d + Math.max(36e5, dur), lat: +hi.p[1].toFixed(3), lon: +hi.p[0].toFixed(3), alt: Math.round(hi.z), dep: [...new Set(vg.filter(v => v && v.code).map(v => v.code))], mas: T.ava ? T.ava.o.map(x => x.id).filter(x => /^FR-/.test(x)) : [] };
  }
  const liste = async () => (await DB.tout('traces')).filter(t => t.veille && t.veille.t > Date.now() - 36e5).sort((a, b) => a.veille.t - b.veille.t).slice(0, 5).map(t => ({ id: t.id, nom: t.nom || 'Tracé', ...t.veille }));
  async function synchro(demande = false) { if (!window.Natif) return true; try { return await Natif.appel('veilles', { l: await liste(), demande }); } catch (e) { console.warn('veille', e); return false; } }
  // la date ou l'heure a changé : la surveillance suit
  async function suit(T) { if (!T || !T.veille || !T.depart) return; T.veille = await prepare(T); if (T.garde) await Trace.sauve(true); await synchro(); App.rend(true); }
  const h = T => V.peut() ? `<div class="bloc"><label class="ligne case"><span class="grow"><b>Me prévenir si ça se dégrade</b><small>${T.veille ? resume(T) : 'Vigilance, avalanche, vent et orage, jusqu’au départ'}</small></span><input type="checkbox" data-c="veille" ${T.veille ? 'checked' : ''}></label></div>` : '';
  const quand = t => new Date(t).toLocaleString('fr-FR', { weekday: 'long', hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0');
  // mêmes heures que Veille.swift
  function rappels(t) { const v = new Date(t); v.setDate(v.getDate() - 1); v.setHours(18, 30, 0, 0); return [+v, t - 90 * 6e4].filter(x => x > Date.now()); }
  function resume(T) { const r = rappels(T.veille.t); return (r.length ? `Rappel ${r.map(quand).join(', puis ')}. ` : '') + 'Entre-temps, l’iPhone vérifie quand il le peut : relance ce contrôle avant de partir.'; }
  App.changements.veille = async e => {
    const T = Trace.t; if (!e.checked) { T.veille = null; await Trace.sauve(true); await synchro(); return App.rend(true); }
    T.veille = await prepare(T); if (T.veille.t < Date.now()) { T.veille = null; dit('Choisis d’abord une date de départ à venir.'); return App.rend(true); }
    await Trace.sauve(true); const ok = await synchro(true); if (!ok) { T.veille = null; await Trace.sauve(true); dit('Autorise les notifications dans Réglages > Apps > Névé, puis recommence.', 8000); } App.rend(true);
  };
  // la notification touchée ouvre le contrôle avant départ de la prochaine sortie surveillée
  V.moi = async () => { const l = await liste(); if (!l.length || Sortie.active) return App.va('carte'); const T = await DB.lit('traces', l[0].id); if (!T) return; Trace.ouvre(T); await App.va('carte'); Depart.lance(); };
  addEventListener('load', () => setTimeout(() => synchro(), 9000));
  return Object.assign(V, { h, prepare, liste, synchro, suit, rappels });
})();
