// Fraîcheur des données : de quand date chaque source, et un signal quand il manque de quoi vérifier la sécurité.
'use strict';
const Frais = (() => {
  const H = 36e5, hh = t => new Date(t).toLocaleString('fr-FR', { ...(Date.now() - t > 20 * H ? { weekday: 'long' } : {}), hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0'), saison = () => { const m = new Date().getMonth(); return m > 9 || m < 5; };
  const age = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 1 ? 'à l’instant' : m < 90 ? `il y a ${m} min` : m < 2880 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} jours`; };
  const lu = f => async () => { const j = await Croise.prepare(f); return Math.min(Date.parse(j.lu), Date.parse(j.t || j.lu)); };
  // [groupe, nom, à quoi elle sert, âge maximal, lecture → heure de la donnée, simple secours]
  // un secours muet depuis trois jours est arrêté : ce n'est plus une alerte, et il n'est pas utilisé
  const L = [
    ['vig', 'Vigilance Météo-France', 'Lue chez Météo-France', 4 * H, lu('vigilance.json')],
    ['vig', 'Vigilance MeteoAlarm', 'Réseau européen des services météo', 3 * H, async () => (await Croise.alarm('FR')).maj],
    ['vig', 'Vigilance Opendatasoft', 'Copie publique, en secours', 30 * H, async () => (await Croise.parOD('74')).t, true],
    ['ava', 'Bulletins d’avalanche', 'Météo-France, par massif', 12 * H, lu('avalanche.json')],
    ['obs', 'Stations de mesure', 'Vent, température et neige mesurés', 3 * H, lu('observations.json')],
    ['obs', 'Stations suisses SLF', 'Neige et vent mesurés, près de 200 stations', 3 * H, lu('suisse-obs.json'), true],
    ['ciel', 'Neige Copernicus', 'Neige vue par Sentinel-2, à 25 m près', 72 * H, async () => Date.parse((await Enneige.index()).t), true],
    ['pluie', 'Radar RainViewer', 'Pluie en cours', .75 * H, async () => (await (await va('https://api.rainviewer.com/public/weather-maps.json')).json()).radar.past.at(-1).time * 1000],
    ['pluie', 'Radar Météo-France', 'Deuxième avis, s’il a moins de 25 minutes', 2 * H, lu('radar.json')],
    ['ciel', 'Satellite Meteosat', 'Nuages observés', 1 * H, async () => (await Meteosat.heures('nu')).b],
    ['ciel', 'Éclairs Meteosat', 'Orages observés', 1 * H, async () => (await Meteosat.heures('ec')).b],
    ['prev', 'Prévisions AROME', 'Modèle fin de Météo-France', 12 * H, async () => (await (await va('https://api.open-meteo.com/data/meteofrance_arome_france_hd/static/meta.json')).json()).last_run_availability_time * 1000],
    ['prev', 'Prévisions ECMWF', 'Modèle européen', 18 * H, async () => (await (await va('https://api.open-meteo.com/data/ecmwf_ifs025/static/meta.json')).json()).last_run_availability_time * 1000],
    ['indep', 'Prévisions MétéoSuisse', 'Modèles fins des Alpes, sans Open-Meteo', 18 * H, async () => { const m = (await Voies.index()).modeles; return Math.max(...Object.values(m).map(x => x.ref)) * 1000; }, true],
    ['indep', 'Prévisions DWD en direct', 'Points locaux, sans Open-Meteo', 14 * H, async () => Math.max(...(await Voies.autour([6.87, 45.92])).map(s => Date.parse(s.first_record))), true],
    ['air', 'Air et pollens Copernicus', 'Prévision européenne, une fois par jour', 40 * H, async () => (await (await va('https://air-quality-api.open-meteo.com/data/cams_europe/static/meta.json')).json()).last_run_availability_time * 1000, true],
    ...(Incendie.saison() ? [['feu', 'Météo des forêts', 'Danger de feu, publié vers 17 h', 30 * H, async () => { const j = await Croise.prepare('feux.json'); return Date.parse(j.emis); }]] : []),
    ['carte', 'Cartes météo animées', 'Vent, pluie, neige, nuages', 8 * H, async () => { const j = await Croise.prepare('index.json', 'fait'); return j.fait * 1000; }]
  ].filter(x => !SITE || x[0] !== 'carte');
  let E = L.map(() => null), quand = 0, cours = null;
  function verifie() {
    if (cours) return cours; if (!navigator.onLine) { pastille(); return Promise.resolve(); } const N = L.map(() => null);
    return cours = Promise.all(L.map(async ([, , , max, f], i) => { try { const t = await f(); if (!isFinite(t)) throw new Error('sans date'); N[i] = { t, ok: Date.now() - t < max }; } catch (e) { N[i] = { t: 0, ok: false, ko: 1 }; } })).then(() => { E = N; quand = Date.now(); cours = null; pastille(); if (Carnet.vue === 'etat') App.rend(true); if (SITE) Site.donnees(true); });
  }
  const bons = g => L.reduce((n, x, i) => n + (x[0] === g && E[i] && E[i].ok ? 1 : 0), 0);
  // ce qui manque pour vérifier la sécurité ; une source de secours en panne ne suffit pas à alerter
  function manque() {
    if (!quand) return []; const o = [], v = bons('vig'); if (v < 2) o.push(v ? ['Vigilance', 'Une seule source est à jour : confirme sur vigilance.meteofrance.fr.'] : ['Vigilance', 'Aucune source à jour : regarde vigilance.meteofrance.fr avant de partir.']);
    if (saison() && !bons('ava')) o.push(['Avalanche', 'Bulletins pas à jour : lis celui de ton massif sur meteofrance.com.']); if (!bons('prev')) o.push(['Prévisions', 'Les derniers calculs sont anciens ou ne répondent pas : prends de la marge.']); if (!bons('pluie')) o.push(['Radar', 'Pas d’image récente : regarde le ciel.']); return o;
  }
  // rien n'a répondu : c'est le réseau du téléphone, pas les sources
  const muet = () => quand > 0 && E.every(e => e && e.ko);
  // sur la carte : d'abord une vigilance orange ou rouge là où tu es, sinon des données en retard
  let vig = null; async function guette() { const l = typeof Jour === 'undefined' || SITE ? null : Jour.lieu(); if (!l || !navigator.onLine) return; const v = await Croise.vigiSur(l.p).catch(() => null), L = v && !v.hors && v.l ? v.l.filter(x => x.c >= 3 && x.a < Date.now() + 12 * H && x.b > Date.now()) : [], c = Math.max(0, ...L.map(x => x.c)); vig = c ? { c, n: [...new Set(L.filter(x => x.c === c).map(x => Croise.PHEN[x.ph] || 'danger météo'))], b: Math.max(...L.map(x => x.b)) } : null; pastille(); }
  function pastille() { const e = $('#ret'); if (!e) return; if (vig && vig.b < Date.now()) vig = null; const g = vig && !Sortie.active, m = navigator.onLine ? manque() : []; e.hidden = !g && !m.length; e.classList.toggle('grave', !!g); e.dataset.a = g ? 'vigiCarte' : 'etatDonnees'; if (g) e.textContent = `Vigilance ${vig.c > 3 ? 'rouge' : 'orange'} : ${vig.n.slice(0, 2).join(', ')}`; else if (m.length) e.textContent = muet() ? 'Réseau faible : données non vérifiées' : m.length > 1 ? `${m.length} données en retard` : `${m[0][0]} : pas à jour`; }
  function h() {
    const m = manque(), tete = !navigator.onLine ? '<div class="alerte org"><b>Pas de réseau</b><span>Rien ne peut être vérifié pour l’instant.</span></div>' : muet() ? '<div class="alerte org"><b>Réseau trop faible</b><span>Aucune source n’a pu être lue. Ce n’est pas un feu vert : réessaie avec plus de réseau.</span></div>' : !quand ? '<p class="soft attend">Je vérifie chaque source…</p>' : m.length ? m.map(([t, x]) => `<div class="alerte org"><b>${t}</b><span>${x}</span></div>`).join('') : '<p class="good">✓ Tout ce qui compte pour ta sécurité est à jour.</p>';
    const lig = ([, n, u, , , sec], i) => { const e = E[i], fini = sec && e && e.t && Date.now() - e.t > 72 * H, k = !e ? 'at' : e.ok ? 'ok' : fini ? 'arret' : 'or'; return `<div class="ligne ctl"><span class="ctr ${k}">${{ at: '…', ok: '✓', or: '!', arret: '–' }[k]}</span><span class="grow"><b>${n}</b><small>${!e ? u : fini ? `Source arrêtée, non utilisée. Dernière donnée ${age(e.t)}` : e.t ? `${e.ok ? '' : 'En retard : '}${hh(e.t)}, ${age(e.t)}` : 'Ne répond pas'}</small></span></div>`; };
    return `${tete}<div class="bloc">${L.map(lig).join('')}</div><button data-a="fraisRelance" ${cours ? 'disabled' : ''}>${cours ? 'Vérification…' : 'Vérifier maintenant'}</button><p class="soft">Une donnée en retard n’est jamais présentée comme sûre : l’appli te le dit à l’endroit où elle s’en sert.${quand ? ` Vérifié à ${hh(quand)}.` : ''}</p>`;
  }
  const resume = () => { const m = manque(); return !quand ? 'De quand date chaque source' : muet() ? 'Réseau trop faible pour vérifier' : m.length ? m.map(x => x[0]).join(', ') + ' : pas à jour' : 'Tout est à jour'; };
  const vieux = () => { if (Date.now() - quand > (muet() ? 4 : 30) * 6e4) verifie(); };
  addEventListener('load', () => { setTimeout(verifie, 6000); setTimeout(guette, 2500); }); setInterval(guette, 15 * 6e4); setInterval(vieux, 5 * 6e4); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { vieux(); guette(); } }); addEventListener('online', () => setTimeout(verifie, 2000)); addEventListener('offline', pastille);
  Object.assign(App.actions, { vigiCarte: async () => { await Conditions.ici(); await App.va('conditions'); const e = document.querySelector('#panel .alerte'); if (e) e.scrollIntoView({ block: 'center' }); }, fraisRelance: () => { const p = verifie(); App.rend(true); return p; }, etatDonnees: async () => { await App.actions.compte(); App.actions.vue({ dataset: { v: 'etat' } }); } });
  return { verifie, guette, manque, h, resume, get E() { return L.map((x, i) => [x[1], E[i], x[0]]); } };
})();
