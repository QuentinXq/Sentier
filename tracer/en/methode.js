// « Sources et méthode » : d'où vient chaque information, quelle règle est appliquée, et ce qu'elle ne dit pas.
// Les textes servent à trois endroits : le bouton « D'où ça vient ? », la page du compte, et neve-app.fr/sources.
// Un seuil changé dans le code se change aussi ici : essais/m83.py compare les deux.
'use strict';
const Methode = (() => {
  // origine d'une règle : un organisme officiel, une étude publiée, ou un choix de Névé
  const TAG = { off: 'Official', etu: 'Published study', nev: 'Névé’s choice' };
  // f : groupes de « État des données » ; s : sources ; r : règles [origine, texte] ; l : limites
  const T = {
    depart: { t: 'Start not advised', f: ['vig', 'ava', 'prev'],
      p: 'One red point is enough for Névé to advise against setting off. Points don’t cancel out: bright sunshine doesn’t erase an avalanche risk.',
      s: ['Combined weather, official warnings, avalanche bulletin, snow, weather stations and sunset, each explained in “Sources and method”'],
      r: [['nev', 'Red: orange or red weather warning, avalanche risk of 3 or more out of 5, or very high fire danger. The levels are official, the threshold is ours.'], ['nev', 'Red: a thunderstorm forecast during the outing, even by a single source.'], ['nev', 'Red: gusts of 70 km/h or more, forecast or measured, or an average wind of 60 km/h or more at the high point.'], ['nev', 'Red: 30 cm of snow on the ground or more in the middle model.'], ['nev', 'Red: arrival more than an hour after sunset, or a glacier on the route, except for mountaineering.'], ['nev', 'Orange: 50 km/h gusts, 2 mm of rain in an hour, a feels-like of −12 °C, a yellow warning, avalanche risk of 1 or 2, snow on the route, a start more than 5 days away, or forecasts that disagree.'], ['nev', 'Also orange: anything that couldn’t be checked. Missing data is never a green light.']],
      l: ['“Nothing blocking found” doesn’t mean it is safe.', 'Névé doesn’t know your group, your gear or the state of the path.'] },
    meteo: { t: 'Weather for a place or a route', f: ['prev', 'indep'],
      p: 'Up to seven forecasts are read and compared, hour by hour, at the altitude of the point.',
      s: ['Météo-France: AROME, then ARPEGE', 'DWD (Germany): ICON, and station forecasts', 'ECMWF (Europe): IFS', 'NOAA (United States): GFS', 'MeteoSwiss: ICON-CH1 and CH2, in the Alps', 'MET Norway'],
      r: [['nev', 'Temperature, rain and wind: the middle value.'], ['nev', 'Gusts: the strongest. Feels-like: the lowest. Thunderstorms: as soon as one source forecasts them.'], ['nev', 'Forecasts “disagree” from a gap of 25 km/h in gusts, 6 °C in temperature, or 3 mm of rain with a gap of at least 60%.'], ['nev', 'In the mountains, temperature follows the free air at the height of the point, up to 85%, instead of the valley floor. Tuned on 91 Météo-France and SLF stations over 7 weeks in 2026.']],
      l: ['Several services start from the same big models: their agreement is reassuring but guarantees nothing.', 'A model sees smoothed terrain: a gully, a notch or the bottom of a small valley can be quite different.', 'Beyond 5 days, a forecast only shows a trend.'] },
    vig: { t: 'Warnings', f: ['vig'],
      p: 'The colours come from the official service. Névé doesn’t work out any of them.',
      s: ['Météo-France, directly', 'MeteoAlarm, the European network, also for neighbouring countries', 'Opendatasoft, a public copy, as a backup'],
      r: [['off', 'Yellow, orange and red: Météo-France levels, by department.'], ['nev', 'If the sources differ, the most severe is kept.'], ['nev', 'A reading more than 4 hours old, or a bulletin more than 20 hours old, can no longer be used to say “no warnings”.']],
      l: ['It covers a whole department, for today and tomorrow only.', 'Outside France, warnings are given for the whole country.', 'The official map at vigilance.meteofrance.fr prevails.'] },
    ava: { t: 'Avalanche risk', f: ['ava'],
      p: 'The level comes from official bulletins. Névé doesn’t calculate any avalanche risk.',
      s: ['Météo-France, bulletins by mountain range, full text included', 'avalanche.report, which brings European services together', 'SLF, the Swiss institute, directly'],
      r: [['off', 'Level from 1 to 5, the European avalanche danger scale.'], ['nev', 'Up to three ranges crossed by the route. If two sources differ, the higher is kept.'], ['nev', 'An expired bulletin is flagged, never used.'], ['off', 'Texts, slopes and snow depth: copied word for word from the bulletin, not summarised.'], ['nev', 'Outside a monitored range, the nearest one is shown, within 60 km.'], ['nev', 'Danger signs added from the weather: 25 cm of fresh snow in 3 days, 15 cm in 24 hours, 50 km/h wind on recent snow, a 6 °C warm-up, or 3 mm of rain on snow.'], ['nev', 'Checked from November to May, as soon as the route goes above 1,000 m.']],
      l: ['The level describes a whole range, not the slope you are on.', 'Read the whole bulletin: aspects, altitudes and the type of snow matter as much as the number.', 'With no bulletin, the risk is unknown, not zero.'] },
    crete: { t: 'Ridge wind and thunderstorms', f: ['prev'],
      p: 'Wind forecast near the ground is often too weak for a ridge. Névé reads the free-air wind at the height of the point.',
      s: ['AROME and ARPEGE, ICON, IFS, GFS, on four pressure levels around the point'],
      r: [['nev', 'Wind: the middle value of the models. Orange from 40 km/h if it is half as strong again as the wind forecast near the ground, red from 60 km/h.'], ['nev', 'A model sees a possible thunderstorm if the energy in the air (CAPE) reaches 300 J/kg with rain, or 1,500 J/kg without rain.'], ['nev', 'Its opinion becomes strong if it forecasts the storm itself, or at 1,000 J/kg with at least 0.5 mm of rain.'], ['nev', '“Likely” when half the models have a strong opinion. “Possible” as soon as one has a strong opinion, or half have the conditions in place.']],
      l: ['This is an average wind: gusts go higher still.', 'An isolated storm can form without any model having seen it.'] },
    neige: { t: 'Snow depth', f: ['ciel'],
      p: 'Two different things: depth, calculated by models, and the presence of snow, seen by satellite.',
      s: ['Depth: ICON, IFS and GFS', 'Seen by satellite: Sentinel-2, a Copernicus product, to about 25 m'],
      r: [['nev', 'Depth: the range of the models, at the altitude of each point. The detail shows the highest.'], ['off', 'Satellite: share of snow-covered ground, calculated by Copernicus.'], ['nev', 'A point counts as snowy once a quarter of the ground is covered. The image date is always given.']],
      l: ['The models ignore wind-blown snow, drifts and sheets of ice.', 'The satellite can’t see under clouds, sees poorly under trees, and doesn’t measure depth.', 'The satellite covers the Alps, the Pyrenees, Corsica, the Massif Central, the Jura and the Vosges.'] },
    regel: { t: 'Overnight refreeze of the snow', f: ['prev'],
      p: 'An estimate of how hard the snow is in the morning, and of when the sun softens it.',
      s: ['AROME and ARPEGE, ICON, IFS, GFS: overnight temperature, humidity, cloud and rain', 'Terrain and position of the sun, calculated by Névé'],
      r: [['nev', 'Overnight cold is added up hour by hour. Clear skies and dry air count for more.'], ['nev', '“Good” from 30 degree-hours of cold, “fragile” from 12. More than 0.5 mm of rain drops it one level.'], ['nev', 'The most cautious model is used.'], ['nev', 'The softening time is worked out for a 35° slope under clear skies, the fastest case.']],
      l: ['Nobody has touched the snow: check on the spot before committing.', 'A good refreeze doesn’t remove the slab risk.'] },
    nuages: { t: 'Clouds by altitude', f: ['ciel', 'indep'],
      p: 'In, above or below the clouds, hour by hour.',
      s: ['AROME and ARPEGE, ICON, GFS: a vertical slice of the atmosphere', 'MeteoSwiss, in the Alps: cloud base in the valleys and on the ridges'],
      r: [['nev', 'A layer counts as cloud from 50% cover.'], ['nev', 'A single “in the clouds” opinion is enough to warn you.']],
      l: ['The top of a sea of clouds can be off by a few hundred metres.'] },
    mesure: { t: 'Measured near here', f: ['obs'],
      p: 'What stations actually measured, next to what was forecast at the same place.',
      s: ['Météo-France stations, including the Nivôse ones in the mountains', 'SLF stations, in Switzerland'],
      r: [['nev', 'Three stations less than 30 km away, chosen mainly for their altitude: 40 m of difference counts as 1 km.'], ['nev', 'An alert if gusts exceed the forecast by more than 20 km/h, if they reach 70 km/h, or if it is more than 5 °C colder than forecast.'], ['nev', 'A measurement more than 3 hours old is no longer shown.']],
      l: ['The station isn’t on your route.', 'In Switzerland, fresh snow isn’t measured: it comes from an SLF model.'] },
    fiab: { t: 'Forecast reliability', f: [],
      p: 'The day before, each service gives a value. The next day, mountain stations measure the real one. Névé compares the two over the last 14 known days.',
      s: ['Measurements: hourly climate data from Météo-France', 'Day-before forecasts: Météo-France, DWD, ECMWF and NOAA, archived by Open-Meteo'],
      r: [['nev', 'Temperature: average gap, hour by hour, between the middle value and the measurement.'], ['nev', 'Gusts: the strongest of the day, compared with the strongest forecast. “Much stronger” means more than 20 km/h above.'], ['nev', 'A wind of 60 km/h counts as forecast if the forecast reached 50 km/h.'], ['nev', 'A measurement that Météo-France flags as doubtful is left out.']],
      l: ['Two past weeks don’t tell you how good tomorrow’s forecast is.', 'The mountain temperature correction isn’t counted here: these are the services’ raw forecasts.', 'Stations are often sheltered on a slope or in a ski resort, rarely on a ridge.'] },
    acces: { t: 'Roads, glaciers and fords', f: [],
      p: 'What can stop you before the trail, or on it.',
      s: ['Current closures: French interdepartmental road offices, through Bison Futé', 'Usual winter closures, glaciers and fords: OpenStreetMap', 'Commentaires : refuges.info'],
      r: [['off', 'Red cross: closure currently announced by the road operator.'], ['nev', 'Orange: usual closure period. The actual opening depends on the snow.'], ['nev', 'A glacier counts from 30 m of route. It advises against leaving, except for mountaineering, where it is to be reviewed.'], ['nev', 'A ford turns orange with 5 mm of rain in an hour, or during the melt, from April to July above 1,500 m.'], ['nev', 'Comments less than six months old, within about twenty kilometres.']],
      l: ['No national source gives the live state of departmental roads, or local access bans.', 'A glacier’s outline may be several years old.', 'A stream with no ford marked on the map doesn’t appear.'] },
    air: { t: 'Air, pollen, dust and fires', f: ['air', 'feu'],
      p: 'Forecasts at regional scale, shown when they change something.',
      s: ['Copernicus CAMS, 11 European models, 10 km grid', 'Forest fire forecast: Météo-France and ONF'],
      r: [['off', 'Air quality: the European index. Fire danger: the department’s official level, from June to September.'], ['nev', 'Pollen: low from 1, moderate from 10, high from 50 grains/m³. Saharan dust: from 40, a lot from 100 µg/m³.']],
      l: ['Check access to a forest area with the local prefecture.'] },
    creneau: { t: 'Best time and weekend', f: ['prev'],
      p: 'Every possible start time is scored over the whole outing. The one with the fewest penalties wins.',
      s: ['Combined forecasts at the high point', 'Sunrise and sunset'],
      r: [['nev', 'Red: thunderstorms in at least 40% of sources, 70 km/h gusts, 8 mm of rain, a feels-like of −15 °C or 33 °C, or finishing more than an hour after sunset.'], ['nev', 'Orange: thunderstorms in a minority of sources, 45 km/h gusts, 1.5 mm of rain, a feels-like of −7 °C or 28 °C, fog, or finishing in the dark.'], ['nev', '“Where to go this weekend?” is never green above 1,000 m from November to May.']],
      l: ['This sorts by weather alone: the route page checks the rest.'] },
    temps: { t: 'Route times', f: [],
      p: 'Moving time, without breaks, for your level.',
      s: ['Terrain: IGN in France, Mapterhorn elsewhere', 'Routing: BRouter, on OpenStreetMap', 'Your recorded outings, which stay on your phone'],
      r: [['etu', 'Running and trail: energy cost by slope, Minetti et al., 2002. Downhill, the gain is capped because the terrain slows you down.'], ['off', 'Hiking: the signpost rule, 4 km/h on the flat, 300 m/h up, 500 m/h down, plus half of the smaller of the two times.'], ['nev', 'Mountaineering: 25% more than hiking.'], ['nev', 'From 3 runs recorded with GPS, your real speeds correct the estimate, slope by slope.'], ['nev', 'Elevation gain: a change of less than 4 m isn’t counted, to remove terrain noise.']],
      l: ['The estimate knows nothing of mud, snow or technical sections.'] },
    pret: { t: 'Am I ready, and training load', f: [],
      p: 'A comparison between what a route demands and what you have done in recent weeks.',
      s: ['Your recorded outings, on your phone'],
      r: [['nev', 'Six weeks compared: longest outing, biggest climb, volume, weekly climbing and consistency. The longest outing weighs the most.'], ['nev', 'Hiking counts for 60% of a run.'], ['nev', 'Load: duration × perceived effort. The last 7 days are compared with the 4 weeks before: “rising” above 30%, “too fast” above 50%.']],
      l: ['This is neither a guarantee of finishing, nor an injury forecast, nor medical advice.'] },
    ravito: { t: 'Drink and eat', f: [],
      p: 'Guidelines for preparing a race, to be tested in training.',
      s: ['ISSN recommendations for long races, 2019'],
      r: [['etu', '30 to 60 g of carbs and 450 to 750 ml of water per hour in long races.'], ['nev', 'Névé suggests 30 to 50 g per hour depending on duration and what you are used to, and 400 to 750 ml of water depending on temperature.']],
      l: ['Drink to thirst: drinking too much is dangerous too.'] }
  };
  const ORDRE = [['Deciding to go', ['depart', 'creneau', 'acces']], ['Weather', ['meteo', 'vig', 'crete', 'nuages', 'mesure', 'fiab', 'air']], ['Snow', ['ava', 'neige', 'regel']], ['You and your route', ['temps', 'pret', 'ravito']]];
  // modèles : nom, calculs réels, maille, portée
  const MODELES = [['Météo-France', 'AROME, then ARPEGE', '1.3 to 2.5 km, then 11 to 25 km', '2 days, then 4'], ['DWD (Germany)', 'ICON-D2, ICON-EU, then global ICON', '2, 6.5, then 13 km', '2, 5, then 7 days'], ['ECMWF (Europe)', 'IFS', '9 km on maps, 25 km on place pages', '5 days shown'], ['NOAA (United States)', 'GFS', '13 to 25 km', '5 days shown'], ['MeteoSwiss', 'ICON-CH1, then ICON-CH2', '1 km, then 2 km', '33 hours, then 5 days'], ['DWD direct', 'Station forecasts (MOSMIX)', 'one point per station', '5 days shown'], ['MET Norway', 'A blend of models', 'depends on the place', '5 days shown']];
  const IGNORE = ['The real state of the path, a washed-out bridge, a rockfall, logging or a closure that day.', 'Crevasses, cornices, falling rocks and ice.', 'How solid a particular snow slope is.', 'Your experience, your fatigue and your group’s.', 'Anything that changes after the last reading, especially without a signal.'];
  const LICENCES = [['Maps', 'Névé map: OpenFreeMap, © OpenMapTiles, © OpenStreetMap contributors (ODbL). Terrain: Mapterhorn, IGN RGE ALTI. National maps: IGN, swisstopo, IGN España. Waymarked paths and long-distance routes: Waymarked Trails, from OpenStreetMap. Routing: BRouter. Search: Photon.'],
    ['Images', 'Satellite: Mapterhorn and Copernicus Sentinel-2. Aerial photos: IGN BD ORTHO, swisstopo, PNOA (CC BY 4.0 scne.es), AGEA (CC BY 4.0), basemap.at. Clouds and lightning: EUMETSAT Meteosat (CC BY 4.0). Photo of the day: NASA EOSDIS GIBS, VIIRS.'],
    ['Weather', 'Open-Meteo (CC BY 4.0), from Météo-France, DWD, ECMWF, NOAA and Copernicus CAMS. MET Norway. MeteoSwiss (CC BY 4.0). Deutscher Wetterdienst (CC BY 4.0), via Bright Sky. Radar: RainViewer and Météo-France. Stations: Météo-France (Licence Ouverte) and SLF (CC BY 4.0).'],
    ['Warnings', 'Warnings and avalanche bulletins: Météo-France (Licence Ouverte). MeteoAlarm (EUMETNET, CC BY 4.0). Opendatasoft (Licence Ouverte). avalanche.report. Roads: Bison Futé (Licence Ouverte). Mountain ranges: EAWS (CC0) and SLF (CC BY 4.0).'],
    ['Places', 'Huts: © refuges.info contributors (CC BY-SA) and OpenStreetMap (ODbL). Summaries: Wikipedia (CC BY-SA). Departments: geo.api.gouv.fr.'],
    ['Studies', 'Minetti et al., 2002, energy cost by slope. ISSN, 2019, nutrition for long races.']];
  const INTRO = 'Névé combines public sources and shows the most cautious when they differ. This page says which ones, with what rules, and what they don’t tell you.', SEUILS = 'Thresholds marked “Névé’s choice” are our own. They are deliberately cautious, but no official body has validated them.';

  /* ---------- rendu, commun à l'appli et au site ---------- */
  // espaces insécables : un chiffre ne quitte pas son unité, ni un guillemet son mot
  const e = s => s.replace(/(\d) (?=(?:°C|km|mm|cm|m|h|%|J|g|ml|heures?|jours?|hours?|days?)(?![a-zà-ÿ]))/g, '$1\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/« /g, '«\u00a0').replace(/ ([»:?;!])/g, '\u00a0$1'), li = l => `<ul>${l.map(x => `<li>${e(x)}</li>`).join('')}</ul>`;
  const regles = r => `<div class="mreg">${Object.keys(TAG).filter(k => r.some(x => x[0] === k)).map(k => `<div><span class="mtag ${k}">${TAG[k]}</span>${li(r.filter(x => x[0] === k).map(x => x[1]))}</div>`).join('')}</div>`;
  // vif : ce que les sources disent en ce moment ; heures : de quand elles datent. Dans l'appli seulement
  const corps = (k, vif = '', heures = '') => { const x = T[k]; return `<p>${e(x.p)}</p>${vif}<h4>Rule applied</h4>${regles(x.r)}<h4>Limits</h4>${li(x.l)}<h4>Sources</h4>${li(x.s)}${heures}`; };
  const modelesH = () => MODELES.map(([n, m, g, d]) => `<div class="ligne"><span class="grow"><b>${n}</b><small>${m}</small><small>${g} · ${d}</small></span></div>`).join('');
  return { e, T, TAG, ORDRE, MODELES, IGNORE, LICENCES, INTRO, SEUILS, corps, li, modelesH, bt: k => `<button class="nu dou" data-a="dou" data-k="${k}">Where does this come from?</button>` };
})();

if (typeof App !== 'undefined') (() => {
  const M = Methode, H = t => new Date(t).toLocaleString('en-GB', { ...(Date.now() - t > 72e6 ? { weekday: 'long' } : {}), hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0');
  let ouverte = '';
  // l'heure de chaque source utile à ce sujet
  function heures(k) {
    const g = M.T[k].f; if (!g.length) return ''; const l = Frais.E.filter(x => g.includes(x[2])); if (!l.length) return ''; const pret = l.some(x => x[1]);
    return `<h4>How recent they are</h4>${pret ? `<div class="bloc">${l.map(([n, x]) => `<div class="ligne ctl"><span class="ctr ${!x ? 'at' : x.ok ? 'ok' : 'or'}">${!x ? '…' : x.ok ? '✓' : '!'}</span><span class="grow"><b>${n}</b><small>${!x ? 'Not read yet' : x.t ? (x.ok ? '' : 'En retard : ') + H(x.t) : 'Not responding'}</small></span></div>`).join('')}</div>` : `<p class="soft">${navigator.onLine ? 'I haven’t read the sources’ times yet.' : 'No signal: the sources’ times aren’t known.'}</p>`}`;
  }
  // le point et l'heure dont parle l'écran : un lieu ouvert, sinon le point haut du tracé au moment du départ
  function sujet() {
    const t = Trace.t; if (App.lieu) return { p: App.lieu.p, z: App.lieu.alt || null, q: new Date(), n: App.lieu.nom };
    if (t && t.prof && App.onglet === 'carte') { const h = t.prof.pts.reduce((a, b) => b.z > a.z ? b : a), d = t.depart && deISO(t.depart.jour); if (d) d.setHours(+t.depart.h.slice(0, 2)); return { p: h.p, z: Math.round(h.z), q: d && d > Date.now() ? d : new Date(), n: 'High point of the route' }; }
    const l = Jour.lieu(); if (l) return { p: l.p, z: null, q: new Date(), n: 'Around you' };
    const c = Carte.map && Carte.map.getCenter(); return c ? { p: [c.lng, c.lat], z: null, q: new Date(), n: 'Map centre' } : null;
  }
  // chaque prévision côte à côte, avec ce que Névé retient
  async function ecarts() {
    const s = sujet(), b = () => document.getElementById('mvif'); if (!b()) return; if (!s || !navigator.onLine) { b().innerHTML = ''; return; } const j = jourISO(s.q); if (Calc.jours(new Date(), deISO(j)) > 6) { b().innerHTML = ''; return; }
    try {
      const x = await Croise.point(s.p, s.z, j, j), w = new Date(+s.q + x.dec * 1000).toISOString().slice(0, 13), i = x.heures.findIndex(h => h.slice(0, 13) === w), c = i < 0 ? null : Croise.heure(x, i); if (!c || !c.n || !b()) throw new Error('vide'); const v = (a, u, d = 0) => a == null ? '–' : nf(a, d).replace('-', '−') + u;
      b().innerHTML = `<h4>What each source says</h4><p class="soft">${esc(s.n)}${s.z ? ', ' + met(s.z) : ''}, ${H(+s.q)}</p><div class="mtab"><table><thead><tr><th>Service</th><th>Temp.</th><th>Rain</th><th>Gusts</th></tr></thead><tbody>${c.src.map(y => `<tr><td>${esc(y.nom)}${y.code >= 95 ? ' <span class="bad">orage</span>' : ''}</td><td>${v(y.t, '°')}</td><td>${v(y.mm, '', 1)}</td><td>${v(y.raf, '')}</td></tr>`).join('')}<tr class="ret"><td><b>Used</b>${c.code >= 95 ? ' <span class="bad">orage</span>' : ''}</td><td>${v(c.t, '°')}</td><td>${v(c.mm, '', 1)}</td><td>${v(c.raf, '')}</td></tr></tbody></table></div><p class="soft">Rain in mm per hour, gusts in km/h. “–”: not provided by this source.</p>`;
    } catch (x) { const d = b(); if (d) d.innerHTML = '<p class="orgt">Forecast details unavailable for now.</p>'; }
  }
  // bulletins lus pour le tracé ouvert, massif par massif
  function massifs() { const a = Trace.t && Trace.t.ava; return a && a.o && a.o.length ? `<h4>Read for this route</h4><div class="bloc">${a.o.map(m => `<div class="ligne"><span class="grow"><b>${esc(m.nom)}</b><small>${m.src.map(y => `${esc(y[0])} : ${y[1]}`).join(', ')}</small></span><b>${m.n} out of 5</b></div>`).join('')}</div>` : ''; }
  function ouvre(k, aide) {
    if (!M.T[k]) return; const D = $('#dialogue'); ouverte = k; const ferme = () => { D.hidden = true; D.innerHTML = ''; ouverte = ''; };
    D.innerHTML = `<div class="card envoi metho"><div class="row entete"><h3 class="grow">${M.T[k].t}</h3><button class="rondb" data-f="x" aria-label="Close">✕</button></div>${aide && App.AIDES[aide] ? `<p>${App.AIDES[aide][1]}</p>` : ''}${M.corps(k, (k === 'meteo' ? '<div id="mvif"><p class="soft attend">Comparing the forecasts…</p></div>' : k === 'ava' ? massifs() : ''), heures(k))}<div class="pile">${SITE ? `<a class="bt" href="../${document.documentElement.lang === 'en' ? '../' : ''}sources/${document.documentElement.lang === 'en' ? 'en/' : ''}" target="_blank" rel="noopener">Sources and method</a>` : '<button data-f="tout">Sources and method</button>'}</div></div>`;
    D.hidden = false; D.querySelector('.card').scrollTop = 0; D.querySelector('[data-f=x]').focus({ preventScroll: true }); if (k === 'meteo') ecarts();
    D.onclick = async ev => { const b = ev.target.closest('button'); if (ev.target === D || b && b.dataset.f === 'x') return ferme(); if (b && b.dataset.f === 'tout') { ferme(); await App.actions.compte(); App.actions.vue({ dataset: { v: 'sources' } }); } };
  }
  App.actions.dou = b => ouvre(b.dataset.k, b.dataset.h);
  const plis = new Set();
  Methode.page = () => `<p>${M.e(M.INTRO)}</p><div class="note"><b>What Névé doesn’t know</b>${M.li(M.IGNORE)}</div>${M.ORDRE.map(([t, l]) => `<h3>${t}</h3>${l.map(k => `<details class="pli" data-d="me_${k}" ${plis.has(k) ? 'open' : ''}><summary><span class="grow">${M.T[k].t}</span></summary>${M.corps(k)}</details>`).join('')}`).join('')}<h3>The weather models</h3><div class="bloc">${M.modelesH()}</div><h3>Licences</h3>${M.LICENCES.map(([t, x]) => `<details class="pli"><summary><span class="grow">${t}</span></summary><p class="soft">${x}</p></details>`).join('')}<p class="soft">${M.e(M.SEUILS)}</p>`;
  for (const k in M.T) App.plis['me_' + k] = o => { o ? plis.add(k) : plis.delete(k); };
})();
