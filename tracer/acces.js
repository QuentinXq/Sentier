// Y aller, et ce que d'autres ont vu : routes de montagne fermées, commentaires récents des refuges.
'use strict';
const Acces = (() => {
  let R = null, tR = 0, enR = null; const LOIN = 4e4;
  function routes() { if (R && Date.now() - tR < 18e5 || enR || !navigator.onLine) return R; enR = Croise.prepare('acces.json').then(j => { R = j; tR = Date.now(); }, () => { R = R || { ko: 1 }; tR = Date.now() - 17e5; }).then(() => { enR = null; App.rend(true); }); return R; }
  const fermee = ([a, b, c, d], t) => { const k = (t.getMonth() + 1) * 100 + t.getDate(), x = a * 100 + b, y = c * 100 + d; return x > y ? k >= x || k <= y : k >= x && k <= y; };
  const jm = (m, d) => dateFr(new Date(2027, m - 1, d), { day: 'numeric', month: 'long' }).replace(/^1 /, EN ? '1 ' : '1er ');
  // en direct d'abord ; une fermeture habituelle au même endroit ferait doublon
  function pres(p, loin = LOIN, t = new Date()) {
    const j = routes(); if (!j || j.ko) return j; const d = x => Calc.dist(p, x.p), f = j.f.map(x => ({ ...x, d: d(x) })).filter(x => x.d < loin && (!x.b || Date.parse(x.b) > +t) && (!x.a || Date.parse(x.a) <= +t)).sort((a, b) => a.d - b.d), h = [];
    for (const x of j.h.map(x => ({ ...x, d: d(x) })).filter(x => x.d < loin && (/[a-z]/i.test(x.r) || x.n) && fermee(x.s, t)).sort((a, b) => a.d - b.d)) if (!f.some(y => Calc.dist(x.p, y.p) < 9000) && !h.some(y => x.r && y.r === x.r || x.n && y.n === x.n)) h.push(x); return { f, h, vieux: Date.now() - Date.parse(j.lu) > 24 * 36e5, lu: Date.parse(j.lu) };
  }
  const nomR = x => [/[a-z]/i.test(x.r) && x.r, x.n].filter(Boolean).join(', ');
  function routesH(p) {
    const x = pres(p), T = '<h3>Routes de montagne</h3>', pied = `<p class="soft">Les routes départementales n’ont pas de source nationale en direct : vérifie auprès du département.</p>${Methode.bt('acces')}`; if (!x) return navigator.onLine ? T + '<p class="soft attend">Je lis les fermetures…</p>' : ''; if (x.ko) return T + '<p class="orgt">Fermetures indisponibles pour l’instant.</p>'; if (!x.f.length && !x.h.length) return ['FR', 'IT', 'CH'].includes(paysDe(p)) ? T + '<p class="soft">Aucune fermeture connue à moins de 40 km. Ce n’est pas une garantie.</p>' + pied : '';
    const l = [...x.f.slice(0, 5).map(y => `<div class="ligne"><span class="ctr no" aria-hidden="true">✕</span><span class="grow"><b>${esc(y.t.split(/\. |\.$/)[0] || y.r)}</b><small>à ${km(y.d, 0)}${y.b ? ` · annoncé jusqu’au ${dateFr(y.b, { day: 'numeric', month: 'long' })}` : ''}</small></span></div>`), ...x.h.slice(0, Math.max(2, 6 - x.f.length)).map(y => `<div class="ligne"><span class="ctr or" aria-hidden="true">!</span><span class="grow"><b>${esc(nomR(y))}</b><small>à ${km(y.d, 0)} · fermée en principe du ${jm(y.s[0], y.s[1])} au ${jm(y.s[2], y.s[3])}</small></span></div>`)];
    return `${T}<div class="bloc">${l.join('')}</div>${x.vieux ? '<p class="orgt">Relevé de plus d’un jour : à vérifier.</p>' : ''}${pied}`;
  }
  function res(p) { const x = pres(p); if (!x) return ''; if (x.ko) return 'Fermetures indisponibles pour l’instant.'; const n = x.f.length, h = Math.min(x.h.length, Math.max(2, 6 - n)); return n || h ? [n ? `${nf(n)} fermée${n > 1 ? 's' : ''}` : '', h ? `${nf(h)} fermée${h > 1 ? 's' : ''} en principe` : ''].filter(Boolean).join(', ') + ', à moins de 40 km' : 'Aucune fermeture connue à moins de 40 km'; }
  // contrôle avant départ : seulement ce qui est tout près du point de départ
  function points(p, t) { const x = pres(p, 12e3, t); if (!x || x.ko) return []; if (x.f.length) return [['or', 'Route d’accès', `${x.f[0].t.split(/\. |\.$/)[0]}, à ${km(x.f[0].d, 0)} du départ.`]]; return x.h.length ? [['or', 'Route d’accès', `${nomR(x.h[0])}, à ${km(x.h[0].d, 0)} du départ : fermée en principe jusqu’au ${jm(x.h[0].s[2], x.h[0].s[3])}.`]] : []; }

  /* ---------- vu sur place ---------- */
  const memo = new Map(), FRAIS = 180 * 864e5;
  async function lit(p) {
    const dx = .28 / Math.cos(p[1] * Math.PI / 180), b = [p[0] - dx, p[1] - .2, p[0] + dx, p[1] + .2].map(v => v.toFixed(3)).join(), j = await (await va(ADR.refuges + '?' + params({ bbox: b, nb_points: 150, format: 'geojson', detail: 'simple' }))).json(), L = (j.features || []).map(f => ({ id: f.id ?? f.properties.id, nom: f.properties.nom, lien: f.properties.lien, d: Calc.dist(p, f.geometry.coordinates) })).sort((a, b) => a.d - b.d).slice(0, 90); if (!L.length) return [];
    const c = await (await va('https://www.refuges.info/api/commentaires?' + params({ id_point: L.map(x => x.id).join(','), format_texte: 'texte' }))).json(), q = new Map(L.map(x => [+x.id, x]));
    return Object.values(c).filter(x => x && x.texte_commentaire && q.has(+x.id_point)).map(x => ({ ...q.get(+x.id_point), t: Date.parse(x.date_commentaire.replace(' ', 'T').replace(/\.\d+/, '').replace(/([+-]\d\d)$/, '$1:00')), x: x.texte_commentaire.replace(/\s+/g, ' ').trim(), a: x.auteur_commentaire || '', c: x.id_commentaire })).filter(x => Date.now() - x.t < FRAIS && x.x.length > 8).sort((a, b) => b.t - a.t).slice(0, 4);
  }
  function vu(p) { const k = p.map(v => v.toFixed(1)).join(), m = memo.get(k); if (m && Date.now() - m.t < (m.v === 'erreur' ? 6e4 : 36e5)) return m.v; if (!navigator.onLine) return 'reseau'; const o = { t: Date.now(), v: 'charge' }; memo.set(k, o); lit(p).then(v => { o.v = v; }, () => { o.v = 'erreur'; }).then(() => App.rend(true)); return o.v; }
  // Camptocamp : ses sorties ne se recopient pas (licence non commerciale), on ouvre donc sa page sur la bonne zone
  const merc = ([x, y]) => [x * 111319.49, Math.log(Math.tan((90 + y) * Math.PI / 360)) * 6378137].map(Math.round), c2c = p => { const [x, y] = merc(p), r = 28e3; return `https://www.camptocamp.org/outings?bbox=${[x - r, y - r, x + r, y + r].join()}`; };
  function terrainH(p) {
    const v = vu(p), l = Array.isArray(v) ? v : null, f = t => dateFr(t, { day: 'numeric', month: 'long', ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
    return `<h3>Vu sur place</h3>${v === 'charge' ? '<p class="soft attend">Je cherche les derniers commentaires…</p>' : l && l.length ? `<div class="bloc">${l.map(x => `<a class="ligne" href="${esc(x.lien)}#C${+x.c}" target="_blank" rel="noopener"><span class="grow"><b>${esc(x.nom)}</b><small>${f(x.t)}${x.a ? ', ' + esc(x.a) : ''} · à ${km(x.d, 0)}</small><small class="cit">${esc(x.x.length > 200 ? x.x.slice(0, 190).replace(/\s\S*$/, '') + '…' : x.x)}</small></span></a>`).join('')}</div><p class="soft">Commentaires de refuges.info (CC BY-SA). Un avis, pas une vérification : regarde la date.</p>` : v === 'erreur' ? '<p class="orgt">refuges.info ne répond pas pour l’instant.</p>' : l ? '<p class="soft">Aucun commentaire de refuge depuis six mois autour d’ici.</p>' : ''}<a class="bt" href="${c2c(p)}" target="_blank" rel="noopener">Sorties récentes sur Camptocamp</a>`;
  }
  return { routesH, res, pres, points, terrainH, fermee, c2c, vu, lit, routes };
})();
