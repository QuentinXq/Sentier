// Ce que mesurent les stations proches, comparé à ce que les modèles prévoyaient au même endroit et à la même heure.
'use strict';
const Stations = (() => {
  const memo = new Map(), F = {};
  // deux réseaux : Météo-France, et les stations de neige et de crête de l'institut des avalanches suisse (SLF)
  async function fichier(f) { const m = F[f]; if (m && Date.now() - m.q < 6e5) return m.j; const j = await Croise.prepare(f); if (Date.now() - Date.parse(j.t) > 3 * 36e5) throw new Error('mesures anciennes'); F[f] = { q: Date.now(), j }; return j; }
  // « RESTEFOND-NIVOSE » → « Restefond »
  const nom = s => s.replace(/[-_ ]+(NIVOSE|SAPC|AERO|SA|VILLE|CEMAGREF|EDF|DDE|RADOME)\b/gi, '').replace(/_/g, ' ').toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  // proches, et surtout à une altitude comparable : 40 m d'écart comptent comme 1 km
  function choisit(j, p, z, n = 3) {
    const o = []; for (const [id, no, la, lo, alt, t, ff, raf, dd, rr, sss, , h, neuf] of j.s) { if (Math.abs(la - p[1]) > .3 || Math.abs(lo - p[0]) > .45) continue; const d = Calc.dist(p, [lo, la]); if (d > 3e4) continue; o.push({ id, quand: Date.parse(h || j.t), ch: !!h, neuf: neuf || null, nom: h ? no : nom(no), p: [lo, la], alt, t, ff, raf, dd, rr, sss: sss >= 0 ? sss : null, d, k: d / 1000 + (z != null && alt != null ? Math.abs(alt - z) / 40 : 0) + (raf == null ? 12 : 0) }); }
    return n ? o.sort((a, b) => a.k - b.k).slice(0, n) : o;
  }
  async function pres(p, z) {
    // le réseau du pays doit répondre ; l'autre complète près de la frontière
    const P = paysDe(p), R = await Promise.allSettled(['observations.json', 'suisse-obs.json'].map(fichier)), ko = P === 'FR' ? 0 : P === 'CH' ? 1 : -1; if (ko >= 0 && R[ko].status === 'rejected') throw R[ko].reason;
    const l = R.flatMap(r => r.status === 'fulfilled' ? choisit(r.value, p, z, 0) : []).sort((a, b) => a.k - b.k).slice(0, 3); if (!l.length) return { t: 0, l }; const t = Math.min(...l.map(s => s.quand));
    try { const a = jourISO(new Date(t)), x = await Croise.modeles(l.map(s => ({ p: s.p, z: s.alt })), a, jourISO(new Date(Math.max(...l.map(s => s.quand)) + 864e5))); l.forEach((s, i) => { const h = new Date(s.quand + x[i].dec * 1000).toISOString().slice(0, 13), k = x[i].heures.findIndex(v => v.slice(0, 13) === h); if (k < 0) return; const c = Croise.heure(x[i], k); if (c && c.n) { s.pt = c.t; s.praf = c.raf; } }); } catch (e) {}
    return { t, l };
  }
  function vu(p, z) { const k = p.map(v => v.toFixed(2)).join() + Math.round((z || 0) / 100), m = memo.get(k); if (m && Date.now() - m.t < (m.v === 'erreur' ? 6e4 : 9e5)) return m.v; if (!navigator.onLine) return 'reseau'; const o = { t: Date.now(), v: 'charge' }; memo.set(k, o); o.p = pres(p, z).then(v => { o.v = v; }, () => { o.v = 'erreur'; }).then(() => App.rend(true)); return o.v; }
  // écarts qui changent une décision
  function ecarts(l) {
    const o = []; for (const s of l) { if (s.raf != null && s.praf != null && s.raf >= 40 && s.raf > s.praf + 20) o.push([s.raf >= 70 ? 'no' : 'or', `Vent plus fort que prévu à ${s.nom} : rafales à ${nf(s.raf)} km/h, ${nf(s.praf)} prévues.`]); else if (s.raf >= 70) o.push(['no', `Rafales à ${nf(s.raf)} km/h mesurées à ${s.nom}.`]); if (s.t != null && s.pt != null && s.t < s.pt - 5) o.push(['or', `Plus froid que prévu à ${s.nom} : ${nf(s.t)}°, ${nf(s.pt)}° prévus.`]); } return o;
  }
  function h(p, z) {
    const P = paysDe(p), v = vu(p, z); if (P !== 'FR' && P !== 'CH' && typeof v !== 'object') return ''; if (v === 'charge') return '<h3>Mesuré près d’ici</h3><p class="soft attend">Je lis les stations…</p>'; if (v === 'erreur') return '<h3>Mesuré près d’ici</h3><p class="orgt">Mesures pas à jour ou indisponibles.</p>'; if (v === 'reseau' || !v.l.length) return '';
    const E = ecarts(v.l), comp = v.l.some(s => s.praf != null && s.raf != null || s.pt != null && s.t != null), hh = new Date(v.t).toLocaleTimeString('fr-FR', { hour: 'numeric' });
    return `<h3>Mesuré près d’ici</h3>${E.length ? E.map(e => `<p class="${e[0] === 'no' ? 'bad' : 'orgt'}">${esc(e[1])}</p>`).join('') : comp ? '<p class="good">✓ Rien de plus fort ni de plus froid que prévu.</p>' : ''}<div class="bloc">${v.l.map(s => { const x = [s.raf != null ? `rafales ${nf(s.raf)} km/h${s.praf != null ? `, prévues ${nf(s.praf)}` : ''}` : '', s.sss > 0 ? `${nf(s.sss)} cm de neige${s.neuf >= 1 ? `, dont ${nf(s.neuf)} de fraîche au relevé du jour` : ''}` : '', s.rr >= .2 ? `${nf(s.rr, 1)} mm en une heure` : ''].filter(Boolean).join(' · '); return `<div class="ligne"><span class="grow"><b>${esc(s.nom)}${s.alt != null ? ', ' + met(s.alt) : ''}</b><small>à ${km(s.d, 0)}${x ? ' · ' + x : ''}</small></span><span class="fin"><b>${s.t != null ? nf(s.t) + '°' : '–'}</b>${s.pt != null ? `<small>prévu ${nf(s.pt)}°</small>` : ''}</span></div>`; }).join('')}</div><p class="soft">Stations ${[v.l.some(s => !s.ch) ? 'Météo-France' : '', v.l.some(s => s.ch) ? 'SLF (Suisse)' : ''].filter(Boolean).join(' et ')}, à ${hh}. Plus haut ou sur une crête, le vent est souvent plus fort.</p>${Methode.bt('mesure')}`;
  }
  return { h, vu, pres, choisit, ecarts, nom };
})();
