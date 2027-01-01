// Air, pollens et sable du Sahara (Copernicus CAMS, 11 modèles européens, maille de 10 km), et danger de feu de forêt (Météo-France et ONF).
'use strict';
const Air = (() => {
  const POL = { alder_pollen: 'aulne', birch_pollen: 'bouleau', grass_pollen: 'graminées', mugwort_pollen: 'armoise', olive_pollen: 'olivier', ragweed_pollen: 'ambroisie' }, memo = new Map(), H = 36e5;
  // échelle de l'indice européen, avec les mots de l’indice Atmo français
  const QUAL = [[20, 'bonne', 0], [40, 'acceptable', 0], [60, 'dégradée', 1], [80, 'mauvaise', 1], [100, 'très mauvaise', 2], [Infinity, 'extrêmement mauvaise', 2]], qual = v => QUAL.find(q => v <= q[0]), sable = v => v >= 100 ? 2 : v >= 40 ? 1 : 0, pollen = v => v >= 50 ? 'élevé' : v >= 10 ? 'modéré' : v >= 1 ? 'faible' : '';
  async function lis(p) {
    const j = await (await va('https://air-quality-api.open-meteo.com/v1/air-quality?' + params({ latitude: p[1].toFixed(3), longitude: p[0].toFixed(3), hourly: ['european_aqi', 'pm2_5', 'ozone', 'dust', ...Object.keys(POL)].join(','), domains: 'cams_europe', timeformat: 'unixtime', timezone: 'GMT', forecast_days: 4 }), { ms: 12000 })).json(), h = j.hourly, J = new Map();
    h.time.forEach((t, i) => { if (t * 1000 < Date.now() - H) return; const k = jourISO(new Date(t * 1000)), d = J.get(k) || { j: k, n: 0, aqi: null, dust: null, o3: null, pm: null, pol: {} }; J.set(k, d); const m = (c, q) => { const v = (h[q] || [])[i]; if (v != null) d[c] = Math.max(d[c] ?? 0, v); }; if ((h.european_aqi || [])[i] != null) d.n++; m('aqi', 'european_aqi'); m('dust', 'dust'); m('o3', 'ozone'); m('pm', 'pm2_5'); for (const q in POL) { const v = (h[q] || [])[i]; if (v != null) d.pol[q] = Math.max(d.pol[q] ?? 0, v); } });
    const l = [...J.values()].filter(d => d.n >= 1).slice(0, 4); if (!l.length) throw new Error('vide'); return l;
  }
  function vu(p) { const k = p.map(v => v.toFixed(1)).join(), m = memo.get(k); if (m && Date.now() - m.t < (m.v === 'erreur' ? 6e4 : 36e5)) return m.v; if (!navigator.onLine) return 'reseau'; const o = { t: Date.now(), v: 'charge' }; memo.set(k, o); o.p = lis(p).then(v => o.v = v, () => o.v = 'erreur').then(() => App.rend(true)); return o.v; }
  const pols = d => Object.entries(d.pol).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${POL[k]} (${pollen(v)})`);
  function h(p) {
    const v = vu(p), T = '<h3>Air, pollens et sable</h3>'; if (v === 'reseau') return ''; if (v === 'charge') return T + '<p class="soft attend">Je lis la qualité de l’air…</p>'; if (v === 'erreur') return T + '<p class="soft">Qualité de l’air indisponible pour l’instant.</p>';
    const sais = v.some(d => Object.keys(d.pol).length), po = v.some(d => pols(d).length); return `${T}<div class="bloc">${v.map((d, i) => { const q = d.aqi != null ? qual(d.aqi) : null, s = sable(d.dust || 0), l = pols(d); return `<div class="ligne"><i class="pv a${q ? q[2] : 0}"></i><span class="grow"><b>${d.j === jourISO() ? 'Aujourd’hui' : dateFr(deISO(d.j))}</b><small>${s ? `<span class="${s > 1 ? 'bad' : 'orgt'}">${s > 1 ? 'beaucoup de sable du Sahara' : 'sable du Sahara'}</span>` : 'pas de sable notable'}${l.length ? ' · pollens : ' + l.slice(0, 3).join(', ') : ''}</small></span><span class="fin"><b>${q ? q[1] : '–'}</b>${d.aqi != null ? `<small>indice ${nf(d.aqi)}</small>` : ''}</span></div>`; }).join('')}</div>${v.some(d => d.aqi > 60) ? '<p class="orgt">Air chargé : baisse l’intensité, surtout si tu as de l’asthme.</p>' : ''}<p class="soft">${!sais ? 'Pas de prévision de pollens en ce moment. ' : !po ? 'Pas de pollens notables prévus. ' : 'Si tu es allergique, même une quantité faible peut suffire. '}Au pire de chaque journée, sur des carrés de 10 km : l’air d’un sommet et celui d’une vallée peuvent différer. Source Copernicus.</p>${Methode.bt('air')}`;
  }
  // contrôle avant départ : seulement quand l'air change quelque chose
  function points(p, j) { const v = vu(p), d = Array.isArray(v) && v.find(x => x.j === j); if (!d) return []; const q = d.aqi != null ? qual(d.aqi) : null, s = sable(d.dust || 0), o = [...(q && q[0] > 60 ? [`qualité ${q[1]} (indice ${nf(d.aqi)})`] : []), ...(s ? [s > 1 ? 'beaucoup de sable du Sahara' : 'sable du Sahara, ciel voilé'] : [])]; return o.length ? [['or', 'Air', (t => t[0].toUpperCase() + t.slice(1))(o.join(', ')) + '.']] : []; }
  return { lis, vu, h, points, qual, sable };
})();
const Incendie = (() => {
  const NOM = ['', 'faible', 'modéré', 'élevé', 'très élevé'], LIEN = '<a href="https://meteofrance.com/meteo-des-forets" target="_blank" rel="noopener">Météo des forêts</a>', memo = new Map(); let F = null;
  const saison = j => { const m = +(j || jourISO()).slice(5, 7); return m >= 6 && m <= 9; };
  async function fichier() { if (F && Date.now() - F.q < 9e5) return F.j; const j = await Croise.prepare('feux.json'); F = { q: Date.now(), j }; return j; }
  async function lis(p) { const [j, v] = await Promise.all([fichier(), Croise.vigiSur(p)]); if (!v) throw new Error('département'); if (v.hors) return { hors: true }; const vieux = !j.emis || Date.now() - Date.parse(j.emis) > 30 * 36e5, d = j.d[v.code]; return { dep: v.dep, vieux, l: d && !vieux ? j.j.map((x, i) => ({ j: x, n: d[i] })).filter(x => x.n) : [] }; }
  function vu(p) { const k = p.map(v => v.toFixed(2)).join(), m = memo.get(k); if (m && Date.now() - m.t < (m.v === 'erreur' ? 6e4 : 9e5)) return m.v; if (!navigator.onLine) return 'reseau'; const o = { t: Date.now(), v: 'charge' }; memo.set(k, o); lis(p).then(v => o.v = v, () => o.v = 'erreur').then(() => App.rend(true)); return o.v; }
  const REGLE = 'Certains massifs ferment ces jours-là : vérifie sur le site de la préfecture. Ni feu, ni réchaud, ni cigarette en forêt ou à ses abords.';
  // hors saison, le service ne publie rien : on n'affiche rien
  function h(p) {
    if (!saison() || paysDe(p) !== 'FR') return ''; const v = vu(p), T = '<h3>Danger de feu de forêt</h3>'; if (v === 'reseau' || v.hors) return ''; if (v === 'charge') return T + '<p class="soft attend">Je lis la Météo des forêts…</p>'; if (v === 'erreur' || !v.l.length) return `${T}<p class="orgt">Danger de feu non vérifié : regarde la ${LIEN}.</p>`;
    return `${T}<div class="bloc">${v.l.map(x => `<div class="ligne"><i class="pv f${x.n}"></i><span class="grow"><b>${x.j === jourISO() ? 'Aujourd’hui' : dateFr(deISO(x.j))}</b><small>${esc(v.dep)}</small></span><span class="fin"><b>${NOM[x.n]}</b></span></div>`).join('')}</div>${v.l.some(x => x.n > 2) ? `<p class="orgt">${REGLE}</p>` : ''}<p class="soft">Niveau du département entier, par Météo-France et l’ONF. ${LIEN}.</p>`;
  }
  function points(p, j) { if (!saison(j) || paysDe(p) !== 'FR') return []; const v = vu(p); if (v === 'reseau' || v.hors) return []; if (v === 'charge') return [['at', 'Feu de forêt', 'Je lis la Météo des forêts…']]; const d = v.l && v.l.find(x => x.j === j); return [d ? [d.n > 2 ? d.n > 3 ? 'no' : 'or' : 'ok', 'Feu de forêt', `Danger ${NOM[d.n]} (${v.dep}).${d.n > 2 ? ' ' + REGLE : ''}`] : ['or', 'Feu de forêt', 'Non vérifié pour ce jour : regarde meteofrance.com, la veille après 17 h.']]; }
  return { lis, vu, h, points, saison };
})();
