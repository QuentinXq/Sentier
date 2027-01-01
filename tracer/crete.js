// Vent en altitude et orages à venir, d'après quatre modèles (Météo-France, DWD, ECMWF, NOAA).
// Vent : celui de l'air libre à la hauteur du point, que les prévisions au sol sous-estiment souvent sur une crête.
// Orage : l'énergie disponible (CAPE) croisée avec la pluie prévue. Un indice ajoute une alerte, il n'en retire jamais.
'use strict';
const Crete = (() => {
  const NIV = [950, 925, 900, 850, 800, 700, 600, 500], STD = [540, 762, 988, 1457, 1949, 3012, 4206, 5574], MOD = { meteofrance_seamless: 'Météo-France', icon_seamless: 'DWD (Allemagne)', ecmwf_ifs025: 'ECMWF (Europe)', gfs_seamless: 'NOAA (États-Unis)' }, H = 36e5, FORT = 60, NET = 40;
  const med = a => { const b = a.filter(v => v != null).sort((x, y) => x - y); return b.length ? b.length % 2 ? b[b.length >> 1] : (b[b.length / 2 - 1] + b[b.length / 2]) / 2 : null; }, max = a => { const b = a.filter(v => v != null); return b.length ? Math.max(...b) : null; }, he = t => new Date(t).getHours() + '\u00a0h', dix = v => nf(Math.round(v / 5) * 5);
  // les quatre niveaux de pression qui encadrent le point
  const niveaux = z => { let i = STD.findIndex(a => a > z); if (i < 0) i = STD.length; const a = Calc.borne(i - 2, 0, NIV.length - 4); return NIV.slice(a, a + 4); };
  // prof : [[altitude, km/h]…] ; rien si le point sort de la coupe
  function libre(prof, z) { const l = prof.filter(q => q[0] != null && q[1] != null).sort((a, b) => a[0] - b[0]); if (l.length < 2 || z < l[0][0] - 60 || z > l.at(-1)[0]) return null; if (z <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (z <= l[i][0]) { const [x, c] = l[i - 1], [y, d] = l[i]; return c + (d - c) * (z - x) / (y - x); } return null; }
  // avis d'un modèle sur l'orage : 2 il l'annonce ou réunit beaucoup d'énergie et de pluie, 1 il en réunit les conditions
  const avisO = x => x.code >= 95 || x.cape >= 1000 && x.mm >= .5 ? 2 : x.cape >= 300 && x.mm >= .1 || x.cape >= 1500 ? 1 : 0;
  function heure(l) {
    const a = l.map(x => x.air), n = a.filter(v => v != null).length, o = l.filter(x => x.cape != null || x.code != null), A = o.map(avisO), f = A.filter(v => v === 2).length, p = A.filter(Boolean).length;
    return { n, air: med(a), min: n ? Math.min(...a.filter(v => v != null)) : null, max: max(a), sol: med(l.map(x => x.v)), raf: max(l.map(x => x.raf)), no: o.length, cape: max(l.map(x => x.cape)), ann: o.filter(x => x.code >= 95).length, o: !o.length ? null : f * 2 >= o.length ? 3 : f || p * 2 >= o.length ? 2 : p ? 1 : 0 };
  }
  async function lis(p, z) {
    const N = niveaux(z), v = [...N.flatMap(k => [`wind_speed_${k}hPa`, `geopotential_height_${k}hPa`]), 'wind_speed_10m', 'wind_gusts_10m', 'cape', 'precipitation', 'weather_code'], j = await (await va(ADR.meteo + '?' + params({ latitude: p[1].toFixed(4), longitude: p[0].toFixed(4), elevation: Math.round(z), hourly: v.join(','), models: Object.keys(MOD).join(','), timeformat: 'unixtime', timezone: 'GMT', forecast_days: 3 }), { ms: 12000 })).json(), h = j.hourly, g = (k, m, i) => (h[k + '_' + m] || [])[i] ?? null, t0 = Math.floor(Date.now() / H) * H, noms = new Set();
    const l = h.time.map((t, i) => ({ t: t * 1000, ...heure(Object.keys(MOD).map(m => { const x = { air: libre(N.map(k => [g(`geopotential_height_${k}hPa`, m, i), g(`wind_speed_${k}hPa`, m, i)]), z), v: g('wind_speed_10m', m, i), raf: g('wind_gusts_10m', m, i), cape: g('cape', m, i), mm: g('precipitation', m, i), code: g('weather_code', m, i) }; if (x.air != null || x.cape != null) noms.add(MOD[m]); return x; })) })).filter(x => x.t >= t0);
    if (!l.some(x => x.n || x.no)) throw new Error('vide'); return { z, h: l, noms: [...noms] };
  }
  const memo = new Map(), cle = (p, z) => p.map(v => v.toFixed(3)).join() + ',' + Math.round(z / 50);
  function etat(p, z) { const k = cle(p, z), m = memo.get(k); if (m && Date.now() - m.t < (m.v === 'erreur' ? 6e4 : 18e5)) return m.v; if (!navigator.onLine) return m && typeof m.v === 'object' ? m.v : 'reseau'; const o = { t: Date.now(), v: 'charge' }; memo.set(k, o); while (memo.size > 16) memo.delete(memo.keys().next().value); o.p = lis(p, z).then(v => o.v = v, e => { console.warn('crêtes', e.message); return o.v = 'erreur'; }).then(v => { App.rend(true); return v; }); return o.v; }
  const attend = async (p, z) => { const v = etat(p, z), m = memo.get(cle(p, z)); return m && m.p ? m.p : v; };
  // le vent d'altitude change-t-il la décision ?
  const alerteV = x => !x || x.air == null ? 0 : x.air >= FORT ? 2 : x.air >= NET && (x.sol == null || x.air > x.sol * 1.5) ? 1 : 0;
  const pire = l => l.reduce((a, b) => !a || (b.air ?? -1) > (a.air ?? -1) ? b : a, null);
  const venteux = (x, z) => `Vers ${met(Math.round(z / 50) * 50)}, l’air file à ${dix(x.air)} km/h de moyenne${x.n > 1 && x.max - x.min >= 10 ? ` (de ${dix(x.min)} à ${dix(x.max)} selon ${x.n} modèles)` : ''}${x.sol != null ? `, contre ${dix(x.sol)} prévus près du sol` : ''}.`;
  // heures d'orage regroupées ; un trou d'une heure ne coupe pas la plage
  function plages(l, seuil = 2) { const o = []; for (const x of l) if (x.o >= seuil) { const d = o.at(-1); if (d && x.t - d.b <= H) { d.b = x.t + H; d.n = Math.max(d.n, x.o); d.cape = Math.max(d.cape, x.cape || 0); d.ann = Math.max(d.ann, x.ann); } else o.push({ a: x.t, b: x.t + H, n: x.o, cape: x.cape || 0, ann: x.ann }); } return o; }
  const NO = ['', 'peu probable', 'possible', 'probable'], ditP = P => P.map(q => `${NO[q.n]} de ${he(q.a)} à ${he(q.b)}`).join(', puis ');
  const deJour = (l, j) => l.filter(x => jourISO(new Date(x.t)) === j);
  function dessin(l) {
    const W = 340, HT = 104, X0 = 34, B = 82, w = (W - X0) / l.length, top = Math.max(80, max(l.map(x => x.max)) || 0), Y = v => B - (B - 8) * v / top; let r = '', s = '', g = ''; const L = [];
    l.forEach((x, i) => { const X = X0 + i * w; if (x.air != null) { r += `<rect x="${(X + .5).toFixed(1)}" y="${Y(x.air).toFixed(1)}" width="${(w - 1).toFixed(1)}" height="${(B - Y(x.air)).toFixed(1)}" rx="1" class="cv${x.air >= FORT ? 2 : x.air >= NET ? 1 : 0}"/>`; } if (x.sol != null) L.push(`${(X + w / 2).toFixed(1)} ${Y(x.sol).toFixed(1)}`); const d = new Date(x.t), q = d.getHours(); if (q % 6 || i > l.length - 2) return; s += `<path d="M${X} 6V${B}" class="${q ? 'eg' : 'ej'}"/><text x="${X}" y="${HT - 6}" text-anchor="middle">${q ? he(x.t) : d.toLocaleDateString('fr-FR', { weekday: 'short' })}</text>`; });
    for (let v = 0; v <= top; v += top > 120 ? 40 : 20) g += `<path d="M${X0} ${Y(v)}H${W}" class="eg"/><text x="${X0 - 4}" y="${Y(v) + 3.5}" text-anchor="end">${v}</text>`;
    return `<svg class="etg" viewBox="0 0 ${W} ${HT}" role="img" aria-label="Vent en altitude, sur 36 heures">${g}${r}${s}<path d="M${L.join('L')}" class="cs"/></svg><p class="soft">En km/h. Barres : vent de l’air libre à cette hauteur. Trait : vent moyen prévu près du sol.</p>`;
  }
  // fiche d'un lieu : le vent d'altitude n'a de sens que sur un relief
  function h(p, z, genre) {
    if (z == null) return ''; const E = etat(p, z), haut = genre === 'sommet' || genre === 'col' ? z >= 500 : z >= 1500, T = haut ? 'Vent sur les crêtes et orages' : 'Orages'; if (E === 'reseau') return ''; if (E === 'charge') return `<h3>${T}</h3><p class="soft attend">Je lis le vent d’altitude et l’énergie des orages…</p>`; if (E === 'erreur') return `<h3>${T}</h3><p class="orgt">Vent d’altitude et risque d’orage non vérifiés pour l’instant.</p>`;
    let o = `<h3>${T}</h3>`; if (haut) { const l = E.h.slice(0, 25), x = pire(l), n = alerteV(x), ic = E.h[0]; if (x && x.air != null) o += `<p class="${n > 1 ? 'bad' : n ? 'orgt' : ''}"><b>${n ? 'Vent fort sur les crêtes' : x.air < 20 ? 'Vent faible en altitude' : 'Vent modéré en altitude'}</b>${ic.air != null ? ` : ${dix(ic.air)} km/h en ce moment` : ''}, au plus fort ${jourISO(new Date(x.t)) === jourISO() ? 'aujourd’hui' : 'demain'} vers ${he(x.t)}.</p><p>${venteux(x, z)}${n ? ' Les rafales montent encore au-dessus.' : ''}</p>${x.n < 2 ? '<p class="orgt">Un seul avis disponible : prends de la marge.</p>' : ''}${dessin(E.h.slice(0, 37))}`; }
    const J = [0, 1, 2].map(i => { const d = new Date(); d.setDate(d.getDate() + i); return [i ? i > 1 ? 'Après-demain' : 'Demain' : 'Aujourd’hui', plages(deJour(E.h, jourISO(d)))]; }).filter(x => x[1].length), fa = E.h.some(x => x.o === 1);
    o += J.length ? J.map(([n, P]) => `<p class="${P.some(q => q.n > 2) ? 'bad' : 'orgt'}"><b>${n}, orage ${ditP(P)}.</b>${(a => a >= 100 ? ` Énergie jusqu’à ${nf(Math.round(a / 50) * 50)} J/kg.` : '')(Math.max(...P.map(q => q.cape)))}</p>`).join('') + '<p>Sois redescendu des crêtes avant la première heure annoncée, et regarde le ciel : un orage peut arriver plus tôt.</p>' : E.h.some(x => x.no) ? `<p class="soft">${fa ? 'Orage peu probable sur trois jours : un seul modèle en réunit les conditions.' : 'Pas de conditions d’orage dans les modèles sur trois jours.'}</p>` : '<p class="orgt">Risque d’orage non vérifié.</p>';
    return o + `<p class="soft">Calculé par Névé à partir de ${E.noms.map(esc).join(', ')}. Prévu, pas mesuré.</p>${Methode.bt('crete')}`;
  }
  // tracé : au point haut à l'heure de passage, et orage pendant toute la sortie. a, b : début et fin
  function bilan(pt, a, b) {
    const n0 = Date.now(); if (!pt || pt.z == null || b < n0 - H || a > n0 + 48 * H) return null; const E = etat(pt.p, pt.z); if (typeof E !== 'object') return E; const v = pt.z >= 500 ? pire(E.h.filter(x => Math.abs(x.t - pt.t) <= 1.5 * H)) : null, s = E.h.filter(x => x.t > a - H && x.t < b + H); return { z: pt.z, v: v && v.air != null ? v : null, nv: alerteV(v), P: plages(s), vu: s.some(x => x.no) };
  }
  function traceH(pt, a, b) {
    const r = bilan(pt, a, b); if (!r || r === 'reseau') return ''; if (r === 'charge') return '<p class="soft attend">Je lis le vent d’altitude et les orages…</p>'; if (r === 'erreur') return '<p class="orgt">Vent d’altitude et risque d’orage non vérifiés pour l’instant.</p>';
    return (r.P.length ? `<div class="alerte ${r.P.some(q => q.n > 2) ? 'bad' : 'org'}"><b>Orage pendant ta sortie</b><span>${ditP(r.P)[0].toUpperCase() + ditP(r.P).slice(1)}. Pars plus tôt ou choisis un autre jour : pas de crête à ces heures.</span></div>` : '') + (r.nv ? `<div class="alerte ${r.nv > 1 ? 'bad' : 'org'}"><b>Vent fort au point haut</b><span>${venteux(r.v, r.z)} Les rafales montent encore au-dessus.</span></div>` : '');
  }
  // contrôle avant départ : [état, titre, détail] ou null
  function points(pt, a, b) {
    const r = bilan(pt, a, b); if (!r || r === 'reseau') return []; if (r === 'charge') return [['at', 'Vent d’altitude et orages', 'Je lis les modèles…']]; if (r === 'erreur') return [['or', 'Vent d’altitude et orages', 'Non vérifiés pour l’instant.']];
    return [...(r.v ? [[['ok', 'or', 'no'][r.nv], 'Vent au point haut', venteux(r.v, r.z)]] : []), r.vu ? [r.P.some(q => q.n > 2) ? 'no' : r.P.length ? 'or' : 'ok', 'Orage', r.P.length ? (s => s[0].toUpperCase() + s.slice(1))(ditP(r.P)) + '.' : 'Pas de conditions d’orage dans les modèles pendant ta sortie.'] : ['or', 'Orage', 'Risque non vérifié.']];
  }
  return { lis, etat, attend, heure, avisO, libre, plages, alerteV, bilan, points, h, traceH };
})();
