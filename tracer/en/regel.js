// Regel de la neige : la nuit l'a-t-elle durcie, et à quelle heure le soleil la ramollit selon l'orientation. Un repère, jamais un feu vert.
'use strict';
const Regel = (() => {
  const MOD = Croise.MOD, V = { t: 'temperature_2m', td: 'dew_point_2m', nu: 'cloud_cover', mm: 'precipitation', iso: 'freezing_level_height', sn: 'snow_depth' }, R = Math.PI / 180;
  const EXPO = [['East', 90], ['South', 180], ['West', 270], ['North', 0]], SEUIL = { bon: 1.3, moyen: .7 };
  /* ---------- calculs ---------- */
  // froid accumulé par la surface, en degrés × heures : l'air sec et le ciel dégagé refroidissent la neige sous la température de l'air
  function nuit(h) { let f = 0, pl = 0; for (const x of h) { if (x.t == null) continue; const tw = x.td == null ? x.t : x.t - (x.t - x.td) / 3, s = tw - 4 * (1 - (x.nu ?? 100) / 100); f += Math.max(0, -s); if (tw > 0) pl += x.mm || 0; } let n = f >= 30 ? 2 : f >= 12 ? 1 : 0; if (pl > .5 && n) n--; return { f, n, pl }; }
  // heure à laquelle une pente de cette orientation a reçu assez de soleil ; ciel supposé dégagé, le cas le plus rapide
  function ramollit(H, p, jour, exp, inc, seuil, tAir) {
    const d0 = new Date(jour); d0.setHours(0, 0, 0, 0); let E = 0; const ci = Math.cos(inc * R), si = Math.sin(inc * R); for (let t = +d0 + 3 * 36e5; t < +d0 + 21 * 36e5; t += 6e5) { const s = Soleil.astre(t, p[1], p[0]); if (s.h < 1 || H && s.h < H.a(s.az)) continue; const c = Math.sin(s.h * R) * ci + Math.cos(s.h * R) * si * Math.cos((s.az - exp) * R), am = 1 / (Math.sin(s.h * R) + .05), T = tAir ? tAir(t) : 0; if (c > 0) E += 1.1 * .72 ** (am ** .678) * c / 6 * (T < -6 ? .3 : T < -2 ? .7 : 1); if (E >= seuil) return t; } return null;
  }
  /* ---------- prévisions ---------- */
  async function lit(p, z, jour) {
    const a = new Date(jour); a.setDate(a.getDate() - 1); const q = { latitude: p[1].toFixed(4), longitude: p[0].toFixed(4), elevation: Math.round(z), hourly: Object.values(V).join(','), timezone: 'auto', start_date: jourISO(a), end_date: jourISO(jour), models: Object.keys(MOD).join(',') }, j = await (await va(ADR.meteo + '?' + params(q))).json(), H = j.hourly.time, dec = (j.utc_offset_seconds || 0) * 1000, src = [];
    for (const m in MOD) { const s = H.map((h, i) => { const o = { h: Date.parse(h + ':00Z') - dec }; for (const k in V) o[k] = (j.hourly[V[k] + '_' + m] || [])[i] ?? null; return o; }); if (s.filter(x => x.t != null).length < 30) continue; const N = s.slice(18, 33), J = s.slice(33, 44); src.push({ nom: MOD[m], s, ...nuit(N), tmin: Math.min(...N.map(x => x.t ?? 99)), tmax: Math.max(...s.slice(8).map(x => x.t ?? -99)), isoN: Math.min(...N.map(x => x.iso ?? 1e5)), isoJ: Math.max(...J.map(x => x.iso ?? -1)), sn: Math.max(...s.map(x => x.sn ?? 0)) }); }
    if (!src.length) throw new Error('vide'); return src;
  }
  const memo = new Map();
  async function etudie(p, z, jour) {
    const src = await lit(p, z, jour), H = await Soleil.horizon(p).catch(() => null), n = Math.min(...src.map(s => s.n)), froid = src.every(s => s.tmax < -1), chaud = i => t => Math.max(...src.map(s => (s.s.find(x => x.h > t - 36e5) || {}).t ?? -99)); const q = froid ? 'froid' : ['mauvais', 'moyen', 'bon'][n], doux = (exp, inc) => q === 'mauvais' ? 0 : q === 'froid' ? null : ramollit(H, p, jour, exp, inc, SEUIL[q], chaud());
    return { t: Date.now(), p, z, jour: +new Date(jour), src, q, H, doux, expo: EXPO.map(([nom, a]) => ({ nom, h: doux(a, 35) })), sn: Math.max(...src.map(s => s.sn)) };
  }
  const hh = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), plage = (a, u) => { const l = Math.min(...a), h = Math.max(...a); return Math.round(l) === Math.round(h) ? nf(l) + u : `${nf(l)} to ${nf(h)}${u}`; };
  const DIT = { bon: ['ok', 'Good refreeze likely', 'The snow should be hard at daybreak.'], moyen: ['or', 'Weak refreeze', 'Thin crust: it may soon break under your weight.'], mauvais: ['no', 'Poor refreeze', 'The snow may stay soft all night. Avoid steep snowy slopes.'], froid: ['or', 'Cold snow', 'It is freezing even by day: refreeze does not matter. The danger comes mostly from wind and recent snow, read the avalanche bulletin.'] };
  function carteH(E) {
    const [c, t, s] = DIT[E.q], S = E.src, iso = S.filter(x => x.isoN < 1e5), ij = S.filter(x => x.isoJ >= 0), nb = S.filter(x => x.n === Math.min(...S.map(y => y.n))).length;
    return `<div class="bloc"><div class="ligne ctl"><span class="ctr ${c}">${{ ok: '✓', or: '!', no: '✕' }[c]}</span><span class="grow"><b>${t}</b><small>${s}</small></span></div>${iso.length ? `<div class="ligne souple"><span class="grow"><b>0 °C level</b><small>lowest at night, then highest by day</small></span><span class="fin"><b>${plage(iso.map(x => Math.round(x.isoN / 50) * 50), '\u00a0m')}</b><small>${ij.length ? plage(ij.map(x => Math.round(x.isoJ / 50) * 50), '\u00a0m') : ''}</small></span></div>` : ''}<div class="ligne"><span class="grow"><b>Air at night</b><small>at ${met(E.z)}</small></span><b>${plage(S.map(x => x.tmin), '°')}</b></div></div>
      ${E.q === 'bon' || E.q === 'moyen' ? `<h4>The snow softens around</h4><div class="tuiles expo">${E.expo.map(x => `<div><span>${x.nom}</span><b>${x.h ? hh(x.h) : 'hard'}</b></div>`).join('')}</div><p class="soft">For a 35° slope in the sun. Be off steep slopes at least half an hour before.</p>` : ''}
      <p class="${S.length < 2 ? 'orgt' : nb < S.length ? 'orgt' : 'good'}">${S.length < 2 ? 'Only one forecast available: allow a margin.' : nb < S.length ? `${nb} forecast${nb > 1 ? 's' : ''} out of ${S.length} ${nb > 1 ? 'give' : 'gives'} this result, the most cautious one: I keep it.` : `✓ ${S.length} forecasts agree.`}</p><p class="soft">An estimate from air, clouds and sun, not a measurement of the snow. Check on site before you commit.</p>`;
  }
  /* ---------- pour un lieu ---------- */
  const cleL = l => l.p.map(v => v.toFixed(4)).join();
  async function lieu() { const l = App.lieu; if (!l) return; const k = cleL(l); memo.set(k, 'charge'); App.rend(true); try { const r = l.alt ? null : await altitudes([l.p]), z = l.alt || r && r.z[0], j = new Date(); if (j.getHours() >= 12) j.setDate(j.getDate() + 1); memo.set(k, await etudie(l.p, z, j)); } catch (e) { console.warn(e); memo.set(k, 'erreur'); } App.rend(true); }
  function lieuH(l, z) { if (!(z >= 1200)) return ''; const m = memo.get(cleL(l)); return `<h3>Snow refreeze${App.aide('regel')}</h3>${!m ? '<button data-a="regelLieu">Estimate tonight’s refreeze</button>' : m === 'charge' ? '<p class="soft attend">Reading the night’s temperatures…</p>' : m === 'erreur' ? '<p class="bad">Not possible right now: you need a connection.</p><button data-a="regelLieu">Try again</button>' : `<p class="soft">Night of ${dateFr(m.jour - 864e5)} to ${dateFr(m.jour)}</p>` + (m.sn < .03 ? '<p>The models show no snow on the ground here.</p>' : '') + carteH(m)}`; }
  /* ---------- pour un tracé : les pentes raides enneigées, et l'heure de départ qui les passe à temps ---------- */
  const cleT = T => T.id + (T.depart ? T.depart.jour + T.depart.h : '') + T.prof.pts.length;
  async function trace() {
    const T = Trace.t, k = cleT(T); memo.set(k, 'charge'); App.rend(true); try {
      const q = T.prof.pts, tp = Trace.temps(T), hi = q.reduce((a, b) => b.z > a.z ? b : a), d = T.depart || {}, j = d.jour ? deISO(d.jour) : new Date(Date.now() + (new Date().getHours() >= 12 ? 864e5 : 0)), E = await etudie(hi.p, hi.z, j); let l = [];
      if (!T.nuits.length && (E.q === 'bon' || E.q === 'moyen')) { const pas = Math.max(1, Math.round(q.length / 400)), raide = q.map((x, i) => ({ x, i })).filter((o, n) => n % pas === 0 && o.x.inc >= 27 && o.x.z > Math.max(1200, hi.z - 1500)).slice(0, 80), c = raide.length ? await Soleil.pave(12, hi.p, Math.min(9000, Math.max(...raide.map(o => Calc.dist(hi.p, o.x.p))) + 200)) : null; for (const { x, i } of raide) { const e = Soleil.penteDe(c, x.p); if (!e) continue; const h = E.doux(e.exp, Math.max(30, x.inc)); if (h) l.push({ d: x.d, z: x.z, exp: e.exp, h, tp: tp[i] * 1000 * (T.act === 'rando' || T.act === 'alpi' ? 1.1 : 1) }); } }
      // au plus tard : chaque passage raide une demi-heure avant que sa neige ramollisse
      const lim = l.length ? l.reduce((a, b) => b.h - b.tp < a.h - a.tp ? b : a) : null, dep = d.h ? +deISO(d.jour || jourISO(j)) + d.h.split(':').reduce((a, b) => a * 60 + +b, 0) * 6e4 : null; memo.set(k, { E, lim, tard: lim ? Math.floor((lim.h - lim.tp - 18e5) / 3e5) * 3e5 : null, dep, multi: !!T.nuits.length });
    } catch (e) { console.warn(e); memo.set(k, 'erreur'); } App.rend(true);
  }
  const ROSE = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  function traceH(T) {
    if (T.act === 'route' || !T.prof.pts.some(x => x.z > 1500)) return ''; const m = memo.get(cleT(T)), t = `<h3>Snow refreeze${App.aide('regel')}</h3>`; if (!m) return t + '<button data-a="regelTrace">Estimate the refreeze and start time</button>'; if (m === 'charge') return t + '<p class="soft attend">Comparing forecasts and terrain…</p>'; if (m === 'erreur') return t + '<p class="bad">Not possible right now: you need a connection.</p><button data-a="regelTrace">Try again</button>';
    const tard = m.tard, trop = tard && m.dep && m.dep > tard, nuitP = tard && tard < m.E.jour; return `${t}<p class="soft">At the high point, ${met(m.E.z)}, night of ${dateFr(m.E.jour - 864e5)} to ${dateFr(m.E.jour)}</p>${m.E.sn < .03 ? '<p>The models show no snow on the ground at the high point.</p>' : tard ? `<div class="alerte ${trop ? 'bad' : 'org'}"><b>${nuitP ? 'Start the day before or bivouac higher up' : `Leave by ${hh(tard)} at the latest`}</b><span>To cross the ${ROSE[Math.round(m.lim.exp / 45) % 8]} slope at km ${nf(m.lim.d / 1000, 1)} before its snow softens, around ${hh(m.lim.h)}.${trop ? ' Your start time is too late.' : ''}</span></div>` : ''}${carteH(m.E)}${m.multi ? '<p class="soft">For several days, redo the estimate from a point on each stage.</p>' : ''}`;
  }
  Object.assign(App.actions, { regelLieu: lieu, regelTrace: trace }); return { nuit, ramollit, etudie, lieuH, traceH };
})();
