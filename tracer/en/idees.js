// « Où aller ce week-end ? » : tes tracés gardés, classés selon la météo de samedi et dimanche. Une aide discrète, jamais un feu vert.
'use strict';
const Idees = (() => {
  let ouvert = false, R = null, cours = 0; const MAX = 8, JOURMN = 864e5;
  // le week-end qui vient ; le dimanche matin compte encore
  function jours() { const d = new Date(), j = (d.getDay() + 6) % 7, plus = n => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); return x; }; return j === 6 ? d.getHours() < 11 ? [plus(0)] : [plus(6), plus(7)] : j === 5 && d.getHours() >= 13 ? [plus(1)] : [plus(5 - j), plus(6 - j)]; }
  const bons = l => l.filter(t => t.prof && t.prof.pts && t.prof.pts.length > 1 && !(t.nuits && t.nuits.length)).sort((a, b) => !!b.fav - !!a.fav || (b.maj || 0) - (a.maj || 0)).slice(0, MAX);
  const cle = l => jours().map(d => jourISO(d)).join() + '|' + l.map(t => t.id + (t.maj || '')).join();
  async function juge(t, J) {
    const q = t.prof.pts, hi = q.reduce((a, b) => b.z > a.z ? b : a), min = Trace.temps(t).at(-1) / 60, x = await Croise.point(hi.p, Math.round(hi.z), jourISO(J[0]), jourISO(J.at(-1))); if (!x.heures.length) throw new Error('vide'); const n0 = new Date(Date.now() + x.dec * 1000).toISOString().slice(0, 13);
    const h = x.heures.map((k, i) => { const c = Croise.heure(x, i), v = k.slice(0, 13) <= n0; return { pluie: c.mm == null ? 0 : (c.mm + c.mmMax) / 2, code: v ? 99 : c.code, raf: v ? 200 : c.raf, res: c.r ?? c.t, or: c.or, nor: c.nor, n: c.n }; });
    const m = J[0].getMonth(), hiver = t.act !== 'route' && hi.z > 1000 && (m > 9 || m < 5), raide = q.some(p => p.inc >= 30); let best = null;
    J.forEach((d, i) => { if (!h.slice(i * 24 + 8, i * 24 + 17).some(k => k.n)) return; const c = Calc.creneau(h, i, Math.max(30, min), Calc.soleil(d, q[0].p[1], q[0].p[0]), 14); if (!c) return; const r = c.r.map(y => y.t); // en premier : la liste est coupée à trois raisons, celle-ci ne doit jamais disparaître
      if (hiver) r.unshift(raide ? 'check avalanche risk the day before' : 'check snow the day before'); const v = { jour: jourISO(d), d: c.d, p: c.p + (hiver ? raide ? 14 : 6 : 0), feu: c.feu === 'vert' && hiver ? 'orange' : c.feu, r }; if (!best || v.p < best.p) best = v; });
    if (!best) throw new Error('vide'); return best;
  }
  async function cherche(l) {
    const L = bons(l), k = cle(L), J = jours(), n = ++cours; R = { k, l: [], ko: 0, fini: false }; const file = [...L], un = async () => { while (file.length) { const t = file.shift(); try { const v = await juge(t, J); if (n !== cours) return; R.l.push({ t, ...v }); } catch (e) { if (n !== cours) return; R.ko++; } const f = { vert: 0, orange: 1, rouge: 2 }; R.l.sort((a, b) => f[a.feu] - f[b.feu] || a.p - b.p); if (ouvert) App.rend(true); } };
    await Promise.all([un(), un(), un()]); if (n !== cours) return; R.fini = true; R.h = Date.now(); if (ouvert) App.rend(true);
  }
  // une simple ligne de texte, tout en bas des tracés
  const lienH = l => bons(l).length < 2 ? '' : '<hr><button class="nu idee" data-a="ideesVoir">Where to go this weekend?</button>';
  const FEU = { vert: 'favourable', orange: 'caution', rouge: 'not advised' };
  function rendu() {
    const J = jours(), lo = d => dateFr(d, { weekday: 'long', day: 'numeric', month: 'long' }), r = R || { l: [], ko: 0 };
    return { h: `<button id="x" class="rondb" data-a="ideesFerme" aria-label="Back to routes">✕</button><div class="tete"><h2>This weekend</h2><p class="soft">${J.map(lo).join(' and ').replace(/^./, c => c.toUpperCase())}. Your routes, by the weather at their highest point.</p></div>${!navigator.onLine && !r.l.length ? '<p class="orgt">You need a connection to compare.</p>' : ''}${r.l.length ? `<div class="bloc">${r.l.map((x, i) => `<button class="ligne" data-a="ideesOuvre" data-i="${i}"><span class="feu ${x.feu}" role="img" aria-label="${FEU[x.feu]}"></span><span class="grow"><b>${esc(x.t.nom)}</b><small>${km(x.t.prof.pts.at(-1).d)} · +${met(x.t.prof.dp)}</small><small>${dateFr(deISO(x.jour), { weekday: 'long' }).replace(/^./, c => c.toUpperCase())}, start around ${Calc.heure(x.d)}</small><small>${x.r.length ? esc(x.r.slice(0, 3).join(', ').replace(/^./, c => c.toUpperCase())) : 'Nothing notable'}</small></span><i class="chev" aria-hidden="true"></i></button>`).join('')}</div>` : ''}${!r.fini && navigator.onLine ? '<p class="soft attend">Comparing your routes…</p>' : ''}${r.ko && r.fini ? `<p class="orgt">${r.ko} route${r.ko > 1 ? 's' : ''} without a forecast for now.</p><button data-a="ideesRe">Try again</button>` : ''}<p class="soft">A first sort, not a green light: the route page checks warnings, snow and avalanche risk.</p>${Methode.bt('creneau')}` };
  }
  let L0 = []; Object.assign(App.actions, {
    ideesVoir: async () => { ouvert = true; L0 = await DB.tout('traces'); App.rend(); if (!navigator.onLine) return; if (!R || R.k !== cle(bons(L0)) || Date.now() - (R.h || 0) > 18e5) cherche(L0); }, ideesFerme: () => { ouvert = false; App.rend(); }, ideesRe: () => cherche(L0),
    ideesOuvre: b => { const x = R.l[+b.dataset.i]; ouvert = false; Trace.ouvre(x.t); Trace.t.depart = { jour: x.jour, h: String(Math.floor(x.d / 60)).padStart(2, '0') + ':' + String(Math.round(x.d % 60)).padStart(2, '0') }; Depart.refais(); App.rend(true); }
  });
  return { lienH, rendu, jours, get ouvert() { return ouvert; }, ferme: () => { ouvert = false; } };
})();
