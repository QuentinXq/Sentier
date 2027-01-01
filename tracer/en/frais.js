// Fraîcheur des données : de quand date chaque source, et un signal quand il manque de quoi vérifier la sécurité.
'use strict';
const Frais = (() => {
  const H = 36e5, hh = t => new Date(t).toLocaleString('en-GB', { ...(Date.now() - t > 20 * H ? { weekday: 'long' } : {}), hour: '2-digit', minute: '2-digit' }), saison = () => { const m = new Date().getMonth(); return m > 9 || m < 5; };
  const age = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 1 ? 'just now' : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
  const lu = f => async () => { const j = await Croise.prepare(f); return Math.min(Date.parse(j.lu), Date.parse(j.t || j.lu)); };
  // [groupe, nom, à quoi elle sert, âge maximal, lecture → heure de la donnée, simple secours]
  // un secours muet depuis trois jours est arrêté : ce n'est plus une alerte, et il n'est pas utilisé
  const L = [
    ['vig', 'Météo-France warnings', 'Read directly from Météo-France', 4 * H, lu('vigilance.json')],
    ['vig', 'MeteoAlarm warnings', 'European network of weather services', 3 * H, async () => (await Croise.alarm('FR')).maj],
    ['vig', 'Opendatasoft warnings', 'Copie publique, en secours', 30 * H, async () => (await Croise.parOD('74')).t, true],
    ['ava', 'Avalanche bulletins', 'Météo-France, by mountain range', 12 * H, lu('avalanche.json')],
    ['obs', 'Weather stations', 'Measured wind, temperature and snow', 3 * H, lu('observations.json')],
    ['obs', 'Stations suisses SLF', 'Measured snow and wind, nearly 200 stations', 3 * H, lu('suisse-obs.json'), true],
    ['ciel', 'Copernicus snow', 'Snow seen by Sentinel-2, about 25 m detail', 72 * H, async () => Date.parse((await Enneige.index()).t), true],
    ['pluie', 'RainViewer radar', 'Pluie en cours', .75 * H, async () => (await (await va('https://api.rainviewer.com/public/weather-maps.json')).json()).radar.past.at(-1).time * 1000],
    ['pluie', 'Météo-France radar', 'Second opinion, if under 25 minutes old', 2 * H, lu('radar.json')],
    ['ciel', 'Meteosat satellite', 'Observed clouds', 1 * H, async () => (await Meteosat.heures('nu')).b],
    ['ciel', 'Meteosat lightning', 'Observed storms', 1 * H, async () => (await Meteosat.heures('ec')).b],
    ['prev', 'AROME forecasts', 'Météo-France’s fine-scale model', 12 * H, async () => (await (await va('https://api.open-meteo.com/data/meteofrance_arome_france_hd/static/meta.json')).json()).last_run_availability_time * 1000],
    ['prev', 'ECMWF forecasts', 'European model', 18 * H, async () => (await (await va('https://api.open-meteo.com/data/ecmwf_ifs025/static/meta.json')).json()).last_run_availability_time * 1000],
    ['indep', 'MeteoSwiss forecasts', 'Fine Alpine models, without Open-Meteo', 18 * H, async () => { const m = (await Voies.index()).modeles; return Math.max(...Object.values(m).map(x => x.ref)) * 1000; }, true],
    ['indep', 'DWD forecasts, direct', 'Local points, without Open-Meteo', 14 * H, async () => Math.max(...(await Voies.autour([6.87, 45.92])).map(s => Date.parse(s.first_record))), true],
    ['air', 'Copernicus air and pollen', 'European forecast, once a day', 40 * H, async () => (await (await va('https://air-quality-api.open-meteo.com/data/cams_europe/static/meta.json')).json()).last_run_availability_time * 1000, true],
    ...(Incendie.saison() ? [['feu', 'Météo des forêts', 'Wildfire danger, published around 5 pm', 30 * H, async () => { const j = await Croise.prepare('feux.json'); return Date.parse(j.emis); }]] : []),
    ['carte', 'Animated weather maps', 'Vent, pluie, neige, nuages', 8 * H, async () => { const j = await Croise.prepare('index.json', 'fait'); return j.fait * 1000; }]
  ].filter(x => !SITE || x[0] !== 'carte');
  let E = L.map(() => null), quand = 0, cours = null;
  function verifie() {
    if (cours) return cours; if (!navigator.onLine) { pastille(); return Promise.resolve(); } const N = L.map(() => null);
    return cours = Promise.all(L.map(async ([, , , max, f], i) => { try { const t = await f(); if (!isFinite(t)) throw new Error('no date'); N[i] = { t, ok: Date.now() - t < max }; } catch (e) { N[i] = { t: 0, ok: false, ko: 1 }; } })).then(() => { E = N; quand = Date.now(); cours = null; pastille(); if (Carnet.vue === 'etat') App.rend(true); if (SITE) Site.donnees(true); });
  }
  const bons = g => L.reduce((n, x, i) => n + (x[0] === g && E[i] && E[i].ok ? 1 : 0), 0);
  // ce qui manque pour vérifier la sécurité ; une source de secours en panne ne suffit pas à alerter
  function manque() {
    if (!quand) return []; const o = [], v = bons('vig'); if (v < 2) o.push(v ? ['Warnings', 'Only one source is up to date: confirm on vigilance.meteofrance.fr.'] : ['Warnings', 'No source is up to date: check vigilance.meteofrance.fr before you leave.']);
    if (saison() && !bons('ava')) o.push(['Avalanche', 'Bulletins out of date: read the one for your range on meteofrance.com.']); if (!bons('prev')) o.push(['Forecasts', 'The latest model runs are old or not responding: allow a margin.']); if (!bons('pluie')) o.push(['Radar', 'No recent image: watch the sky.']); return o;
  }
  // rien n'a répondu : c'est le réseau du téléphone, pas les sources
  const muet = () => quand > 0 && E.every(e => e && e.ko);
  // sur la carte : d'abord une vigilance orange ou rouge là où tu es, sinon des données en retard
  let vig = null; async function guette() { const l = typeof Jour === 'undefined' || SITE ? null : Jour.lieu(); if (!l || !navigator.onLine) return; const v = await Croise.vigiSur(l.p).catch(() => null), L = v && !v.hors && v.l ? v.l.filter(x => x.c >= 3 && x.a < Date.now() + 12 * H && x.b > Date.now()) : [], c = Math.max(0, ...L.map(x => x.c)); vig = c ? { c, n: [...new Set(L.filter(x => x.c === c).map(x => Croise.PHEN[x.ph] || 'weather danger'))], b: Math.max(...L.map(x => x.b)) } : null; pastille(); }
  function pastille() { const e = $('#ret'); if (!e) return; if (vig && vig.b < Date.now()) vig = null; const g = vig && !Sortie.active, m = navigator.onLine ? manque() : []; e.hidden = !g && !m.length; e.classList.toggle('grave', !!g); e.dataset.a = g ? 'vigiCarte' : 'etatDonnees'; if (g) e.textContent = `${vig.c > 3 ? 'red' : 'orange'} warning: ${vig.n.slice(0, 2).join(', ')}`; else if (m.length) e.textContent = muet() ? 'Weak network: data not checked' : m.length > 1 ? `${m.length} data sources out of date` : `${m[0][0]}: out of date`; }
  function h() {
    const m = manque(), tete = !navigator.onLine ? '<div class="alerte org"><b>No signal</b><span>Nothing can be checked right now.</span></div>' : muet() ? '<div class="alerte org"><b>Network too weak</b><span>No source could be read. This is not a green light: try again with better signal.</span></div>' : !quand ? '<p class="soft attend">Checking each source…</p>' : m.length ? m.map(([t, x]) => `<div class="alerte org"><b>${t}</b><span>${x}</span></div>`).join('') : '<p class="good">✓ Everything that matters for your safety is up to date.</p>';
    const lig = ([, n, u, , , sec], i) => { const e = E[i], fini = sec && e && e.t && Date.now() - e.t > 72 * H, k = !e ? 'at' : e.ok ? 'ok' : fini ? 'arret' : 'or'; return `<div class="ligne ctl"><span class="ctr ${k}">${{ at: '…', ok: '✓', or: '!', arret: '–' }[k]}</span><span class="grow"><b>${n}</b><small>${!e ? u : fini ? `Source discontinued, not used. Last data ${age(e.t)}` : e.t ? `${e.ok ? '' : 'Late: '}${hh(e.t)}, ${age(e.t)}` : 'Not responding'}</small></span></div>`; };
    return `${tete}<div class="bloc">${L.map(lig).join('')}</div><button data-a="fraisRelance" ${cours ? 'disabled' : ''}>${cours ? 'Checking…' : 'Check now'}</button><p class="soft">Out-of-date data is never shown as reliable: the app tells you wherever it uses it.${quand ? ` Checked at ${hh(quand)}.` : ''}</p>`;
  }
  const resume = () => { const m = manque(); return !quand ? 'How recent each source is' : muet() ? 'Network too weak to check' : m.length ? m.map(x => x[0]).join(', ') + ': out of date' : 'Everything is up to date'; };
  const vieux = () => { if (Date.now() - quand > (muet() ? 4 : 30) * 6e4) verifie(); };
  addEventListener('load', () => { setTimeout(verifie, 6000); setTimeout(guette, 2500); }); setInterval(guette, 15 * 6e4); setInterval(vieux, 5 * 6e4); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { vieux(); guette(); } }); addEventListener('online', () => setTimeout(verifie, 2000)); addEventListener('offline', pastille);
  Object.assign(App.actions, { vigiCarte: async () => { await Conditions.ici(); await App.va('conditions'); const e = document.querySelector('#panel .alerte'); if (e) e.scrollIntoView({ block: 'center' }); }, fraisRelance: () => { const p = verifie(); App.rend(true); return p; }, etatDonnees: async () => { await App.actions.compte(); App.actions.vue({ dataset: { v: 'etat' } }); } });
  return { verifie, guette, manque, h, resume, get E() { return L.map((x, i) => [x[1], E[i], x[0]]); } };
})();
