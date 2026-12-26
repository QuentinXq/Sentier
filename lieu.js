// Fiche d'un lieu touché sur la carte : altitude, météo, soleil, résumé, et départ ou arrivée d'un tracé.
'use strict';
const Lieu = (() => {
  const COUCHES = ['n-sommet', 'n-col', 'n-lac', 'n-lac-l', 'n-hameau', 'n-village', 'n-petite', 'n-ville'], info = new Map(); let but = null, vu = null;
  const cle = l => l.nom + l.p.map(v => v.toFixed(4)).join(), nomDe = q => q['name:fr'] || q['name:latin'] || q.name || '', plat = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const point = g => g.type === 'Point' ? g.coordinates : g.type === 'MultiPoint' ? g.coordinates[0] : (c => c[c.length >> 1])(g.type === 'MultiLineString' ? g.coordinates[0] : g.coordinates);
  // le nom touché, ou le plus proche du doigt
  function sous(e, r = 14) {
    const m = Carte.map, ids = COUCHES.filter(i => m.getLayer(i)); if (!ids.length) return null; const l = m.queryRenderedFeatures([[e.point.x - r, e.point.y - r], [e.point.x + r, e.point.y + r]], { layers: ids }).filter(f => nomDe(f.properties)); if (!l.length) return null;
    const f = l.map(f => { const p = point(f.geometry), q = m.project(p); return { f, p, d: Math.hypot(q.x - e.point.x, q.y - e.point.y) }; }).sort((a, b) => a.d - b.d)[0], q = f.f.properties, i = f.f.layer.id, z = parseFloat(q.ele);
    return { d: f.d, genre: i === 'n-sommet' ? 'sommet' : i === 'n-col' ? 'col' : /lac/.test(i) ? 'lac' : 'village', sorte: { hamlet: 'Hameau', isolated_dwelling: 'Lieu-dit', village: 'Village', town: 'Ville', city: 'Ville', suburb: 'Quartier', quarter: 'Quartier', neighbourhood: 'Quartier' }[q.class] || '', nom: nomDe(q), p: [+f.p[0].toFixed(6), +f.p[1].toFixed(6)], alt: isFinite(z) ? z : null, src: 'OpenStreetMap' };
  }
  /* ---------- informations chargées à l'ouverture ---------- */
  async function charge(l) {
    const k = cle(l), a = info.get(k); if (a && Date.now() - a.t < 18e5 && a.meteo && a.meteo !== 'erreur') return; const x = { t: Date.now(), alt: l.alt || a && a.alt || null, meteo: null, wiki: a && a.wiki || null }; info.set(k, x); const maj = () => App.ficheOuverte(l) && App.rend(true);
    if (x.alt == null) try { const r = await altitudes([l.p]); if (r) { x.alt = Math.round(r.z[0]); maj(); } } catch (e) {}
    const met7 = async () => { try { const j = await (await va(ADR.meteo + '?' + params({ latitude: l.p[1].toFixed(4), longitude: l.p[0].toFixed(4), ...(x.alt != null ? { elevation: Math.round(x.alt) } : {}), current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,wind_gusts_10m', hourly: 'freezing_level_height', daily: 'weather_code,temperature_2m_min,temperature_2m_max,precipitation_sum,snowfall_sum,wind_gusts_10m_max', forecast_days: 5, timezone: 'auto' }))).json(); if (!j.current || !j.daily) throw new Error('vide'); const h = (j.hourly && j.hourly.time || []).findIndex(t => t.slice(0, 13) === j.current.time.slice(0, 13)); x.meteo = { c: j.current, d: j.daily, iso: h >= 0 ? j.hourly.freezing_level_height[h] : null }; } catch (e) { x.meteo = 'erreur'; } maj(); };
    // résumé Wikipédia : seulement si une page toute proche porte le même nom
    const wiki = async () => { if (x.wiki || !navigator.onLine || /refuge|cabane|gite|abri|eau|source/.test(l.genre)) return; try { const j = await (await va('https://fr.wikipedia.org/w/api.php?' + params({ action: 'query', format: 'json', origin: '*', generator: 'geosearch', ggscoord: l.p[1] + '|' + l.p[0], ggsradius: l.genre === 'village' ? 5000 : 2500, ggslimit: 20, prop: 'extracts|info', inprop: 'url', exintro: 1, explaintext: 1, exlimit: 20 }))).json(), n = plat(l.nom), P = Object.values(j.query && j.query.pages || {}), t = q => plat(q.title.replace(/\(.*\)/, '')), q = P.find(q => t(q) === n) || P.find(q => n.length > 5 && (' ' + t(q) + ' ').includes(' ' + n + ' ')) || P.find(q => t(q).length > 5 && (' ' + n + ' ').includes(' ' + t(q) + ' ')); if (q && q.extract) { let s = q.extract.trim(); if (s.length > 420) { s = s.slice(0, 420); const i = s.lastIndexOf('. '); s = i > 120 ? s.slice(0, i + 1) : s.replace(/\s\S*$/, '…'); } x.wiki = { s, u: q.fullurl || 'https://fr.wikipedia.org/?curid=' + q.pageid }; maj(); } } catch (e) {} };
    await Promise.all([met7(), wiki()]);
  }
  const ROSE = ['le nord', 'le nord-est', 'l’est', 'le sud-est', 'le sud', 'le sud-ouest', 'l’ouest', 'le nord-ouest'], T = (l, v, x = '') => `<div><span>${l}</span><b>${v}</b>${x ? `<small>${x}</small>` : ''}</div>`;
  function tuiles(l) { const x = info.get(cle(l)) || {}, z = l.alt || x.alt, i = Carte.ici, s = Calc.soleil(new Date(), l.p[1], l.p[0]); return `<div class="tuiles">${T('Altitude', z != null ? met(z) : '…')}${i ? T('Distance', km(Calc.dist(i, l.p)), 'vers ' + ROSE[Math.round(Calc.cap(i, l.p) / 45 + 8) % 8]) : ''}${s ? T('Soleil', Calc.heure(s.lever), 'jusqu’à ' + Calc.heure(s.coucher)) : ''}</div>`; }
  function meteoH(l) {
    const x = info.get(cle(l)) || {}, m = x.meteo; if (m === 'erreur') return `<h3>Météo</h3><p class="soft">${navigator.onLine ? 'Météo indisponible pour l’instant.' : 'Pas de météo sans réseau.'}</p><button data-a="lieuMeteo">Réessayer</button>`; if (!m) return '<h3>Météo</h3><p class="soft attend">Je regarde la météo…</p>'; const c = m.c, d = m.d, t = v => nf(v) + '°';
    return `<h3>Météo${l.alt || x.alt ? ' à ' + met(l.alt || x.alt) : ''}</h3><div class="mnow"><b>${t(c.temperature_2m)}</b><div><b>${TEMPS(c.weather_code)}</b><small>Ressenti ${t(c.apparent_temperature)} · vent ${nf(c.wind_speed_10m)}, rafales ${nf(c.wind_gusts_10m)} km/h${m.iso != null ? ` · 0° à ${met(Math.round(m.iso / 50) * 50)}` : ''}</small></div></div><div class="bloc">${d.time.map((j, i) => { const p = d.precipitation_sum[i], n = d.snowfall_sum[i]; return `<div class="ligne"><span class="grow"><b>${i ? dateFr(deISO(j)) : 'Aujourd’hui'}</b><small>${TEMPS(d.weather_code[i])}${n >= .5 ? ` · ${nf(n)} cm de neige` : p >= .3 ? ` · ${nf(p, p < 10 ? 1 : 0)} mm` : ''}</small></span><span class="fin"><b>${t(d.temperature_2m_min[i])} / ${t(d.temperature_2m_max[i])}</b><small class="${d.wind_gusts_10m_max[i] >= 60 ? 'bad' : ''}">rafales ${nf(d.wind_gusts_10m_max[i])} km/h</small></span></div>`; }).join('')}</div>`;
  }
  const resume = l => { const w = (info.get(cle(l)) || {}).wiki; return w ? `<div class="note"><p>${esc(w.s)}</p><a href="${esc(w.u)}" target="_blank" rel="noopener">Lire sur Wikipédia</a></div>` : ''; };
  const boutons = l => Sortie.active ? '' : Trace.edition ? '<button class="go" data-a="allerIci">Passer par ici</button>' : '<div class="row"><button class="go grow" data-a="lieuVers">Y aller</button><button class="grow" data-a="lieuDepuis">Partir d’ici</button></div>';
  /* ---------- tracés ---------- */
  async function libere() { const t = Trace.t; if (!t || !t.segs.length || t.garde) return true; const r = await demande('Garder ton tracé en cours ?', 'Il n’est pas encore enregistré.', [['oui', 'L’enregistrer d’abord', 'go'], ['non', 'L’abandonner', 'rouge']]); if (r === 'oui') await Trace.sauve(true); return !!r; }
  const haut = () => [0, innerWidth < 820 ? -innerHeight * .2 : 0];
  async function vers() {
    const l = App.lieu, i = Carte.ici, d = i && Calc.dist(i, l.p); let r = 'carte'; if (i && d > 60 && d < 80000) { r = await demande('Aller à ' + l.nom, 'D’où pars-tu ?', [['moi', `De ma position, à ${km(d)}`, 'go'], ['carte', 'Choisir le départ sur la carte']]); if (!r) return; } if (!await libere()) return;
    Trace.nouveau('rando'); Trace.t.nom = l.nom; if (r === 'moi') { Carte.cadre([i, l.p]); await Trace.ajoute(i.map(v => +v.toFixed(6))); await Trace.ajoute(l.p); const t = Trace.t; if (t && t.prof) Carte.cadre(t.prof.pts.map(q => q.p)); return; }
    but = l; Carte.map.easeTo({ center: l.p, zoom: Math.min(13, Math.max(12, Carte.map.getZoom())), offset: haut(), duration: 500 }); marque(l); dit('Touche ton point de départ : je trace jusqu’à ' + l.nom + '.', 8000);
  }
  async function depuis() { const l = App.lieu; if (!await libere()) return; Trace.nouveau('rando'); await Trace.ajoute(l.p); Carte.map.easeTo({ center: l.p, zoom: Math.max(12.5, Carte.map.getZoom()), offset: haut(), duration: 500 }); dit('Départ : ' + l.nom + '. Touche la suite du parcours.', 7000); }
  // en dessin : un appui sur un sommet ou un col s'accroche au point exact
  async function touche(e) {
    if (Zones.mode) return; if (Trace.edition && Trace.t) { const s = sous(e, 12), p = s && s.d < 18 && /sommet|col/.test(s.genre) ? s.p : [+e.lngLat.lng.toFixed(6), +e.lngLat.lat.toFixed(6)]; if (but && !Trace.t.cp.length) { const b = but; but = null; await Trace.ajoute(p); await Trace.ajoute(b.p); marque(null); const t = Trace.t; if (t && t.prof) Carte.cadre(t.prof.pts.map(q => q.p)); return; } but = null; return Trace.ajoute(p); }
    const l = sous(e); if (l) App.fiche(l); else if (App.lieu) App.actions.fermeFiche();
  }
  function marque(l) { if (l === vu) return; vu = l; Carte.pret.then(() => Carte.pose('lieu', vu ? [Carte.pt(vu.p)] : null)); }
  Carte.map.on('click', touche); Object.assign(App.actions, { lieuVers: vers, lieuDepuis: depuis, lieuMeteo: () => { const l = App.lieu; info.delete(cle(l)); App.rend(true); charge(l); } });
  return { charge, tuiles, meteoH, resume, boutons, marque, get but() { return but; }, oublie: () => { but = null; } };
})();
