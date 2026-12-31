// Fréquence cardiaque : lue dans un GPX de montre, et dans Apple Santé quand l'appli en a le droit. Rien ne quitte le téléphone.
'use strict';
const Coeur = (() => {
  const Z = [['Very easy', .6, '#7aa7d9'], ['Easy', .7, '#34a853'], ['Moderate', .8, '#a3c313'], ['Hard', .9, '#f07a13'], ['Maximum', Infinity, '#d9301a']], bon = v => v >= 30 && v <= 240;
  const max = () => bon(Regl.fcMax) ? Regl.fcMax : null, moy = l => l.reduce((a, x) => a + x, 0) / l.length;
  // effort estimé d'après la part de la fréquence maximale ; ton ressenti passe toujours avant
  const effort = m => { const k = max(); if (!k || !m) return null; const r = m / k; return r < .65 ? 2 : r < .75 ? 3 : r < .82 ? 4.5 : r < .88 ? 6.5 : r < .93 ? 8 : 9; };
  // pose le résumé sur la sortie, à partir des battements de ses points
  function resume(s) { const l = (s.pts || []).filter(p => bon(p.fc)).map(p => p.fc); if (l.length < 10 || l.length < s.pts.length * .3) return false; s.fcm = Math.round(moy(l)); const t = [...l].sort((a, b) => a - b); s.fcx = t[Math.floor((t.length - 1) * .995)]; return true; }
  // mesures [heure, battements] réparties sur les points, à dix secondes près au plus proche
  function pose(s, l) { const m = l.filter(x => bon(x[1])).sort((a, b) => a[0] - b[0]); if (m.length < 10) return false; let j = 0; for (const p of s.pts) { while (j < m.length - 1 && Math.abs(m[j + 1][0] - p.h) <= Math.abs(m[j][0] - p.h)) j++; if (Math.abs(m[j][0] - p.h) <= 12e3) p.fc = Math.round(m[j][1]); } return resume(s); }
  /* ---------- Apple Santé : absent tant que l'appli n'a pas l'autorisation d'Apple ---------- */
  let dispo = false; if (window.Natif) setTimeout(() => Natif.appel('santeEtat').then(v => { dispo = v === true; if (dispo) App.rend(true); }).catch(() => {}), 1500);
  const essaye = new Set(); async function complete(s) {
    if (!dispo || !Regl.sante || s.fcm || !s.pts || s.pts.length < 10 || essaye.has(s.id) || Date.now() - s.date > 90 * 864e5) return; essaye.add(s.id); try { const h = s.pts.filter(p => p.h), l = await Natif.appel('santeCoeur', { de: h[0].h, a: h.at(-1).h }); if (Array.isArray(l) && pose(s, l)) { await DB.met('sorties', s); Analyse.oublie(s); App.rend(true); } } catch (e) { console.warn('santé', e); }
  }
  App.changements.sante = async e => { Regl.sante = e.checked; if (e.checked && !await Natif.appel('santeDemande').catch(() => false)) { Regl.sante = false; dit('Apple Health didn’t respond. Check Settings > Health > Data Access > Névé.', 8000); } Regl.sauve(); App.rend(true); };
  const reglageH = () => dispo ? `<label class="ligne case"><span class="grow"><b>Read my heart rate from Apple Health</b><small>The heart rate your watch measures during your outings. Nothing is written to Health and nothing leaves your phone.</small></span><input type="checkbox" data-c="sante" ${Regl.sante ? 'checked' : ''}></label>` : '';
  /* ---------- dans la fiche ---------- */
  // dérive : le cœur monte alors que l'allure ramenée au plat ne change pas, signe de fatigue ou de chaleur
  function derive(A) { const g = A.g.filter(x => x.f && x.v > 1); if (A.mv < 2400 || g.length < 40) return null; const f = l => { let t = 0, e = 0, c = 0; for (const x of l) { t++; c += x.f; e += x.v * Calc.facteurCourse(Calc.borne(x.g, -.3, .3)); } return e / c; }, m = g.length >> 1, a = f(g.slice(0, m)), b = f(g.slice(m)); return (a / b - 1) * 100; }
  function h(s, A, parts) {
    if (!A.fc) return ''; const k = max(), d = derive(A), T = (l, v, x = '') => `<div><span>${l}</span><b>${v}</b>${x ? `<small>${x}</small>` : ''}</div>`; return `<h3>Heart rate</h3><div class="tuiles">${T('Average', nf(s.fcm || A.fcM), 'bpm')}${T('Maximum', nf(s.fcx || A.fcX), 'bpm')}${d != null ? T('Drift', (d < 0 ? '−' : '+') + nf(Math.abs(d)) + '%', d < 5 ? 'stable' : d < 10 ? 'slight' : 'marked') : ''}</div>${d != null && d >= 10 ? '<p>Your heart rate rose at the same pace: fatigue, heat or not enough water. Start slower and drink more.</p>' : ''}${k ? parts('Time in each zone', Z.map(([n, v, c]) => [n, v * k, c]), A, x => x.f || 0, `<p class="soft">Zones based on your maximum heart rate of ${nf(k)}.</p>`) : `<button data-a="fcMax">Set my maximum heart rate</button><p class="soft">It is used to work out your zones. Use the highest you have seen at the end of a very hard effort rather than an age formula.</p>`}`;
  }
  App.actions.fcMax = async () => { const vu = Math.max(0, ...Carnet.l.map(s => s.fcx || 0)), v = await App.saisie('Maximum heart rate (beats per minute)', String(Regl.fcMax || (vu > 150 ? vu : ''))); if (v == null) return; const n = Math.round(parseFloat(String(v).replace(',', '.'))); if (!(n >= 120 && n <= 230)) return dit('It is usually between 120 and 230.'); Regl.fcMax = n; Regl.sauve(); for (const s of Carnet.l) if (s.fcm) s.rc = effort(s.fcm); App.rend(true); };
  return { resume, pose, effort, complete, reglageH, h, max, derive, get dispo() { return dispo; } };
})();
