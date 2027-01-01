// « Sources et méthode » : d'où vient chaque information, quelle règle est appliquée, et ce qu'elle ne dit pas.
// Les textes servent à trois endroits : le bouton « D'où ça vient ? », la page du compte, et neve-app.fr/sources.
// Un seuil changé dans le code se change aussi ici : essais/m83.py compare les deux.
'use strict';
const Methode = (() => {
  // origine d'une règle : un organisme officiel, une étude publiée, ou un choix de Névé
  const TAG = { off: 'Officiel', etu: 'Étude publiée', nev: 'Choix de Névé' };
  // f : groupes de « État des données » ; s : sources ; r : règles [origine, texte] ; l : limites
  const T = {
    depart: { t: 'Départ déconseillé', f: ['vig', 'ava', 'prev'],
      p: 'Un seul point rouge suffit pour que Névé déconseille un départ. Les points ne se compensent pas : un grand soleil n’efface pas un risque d’avalanche.',
      s: ['Météo croisée, vigilance, bulletin d’avalanche, neige, stations et coucher du soleil, expliqués un par un dans « Sources et méthode »'],
      r: [['nev', 'Rouge : vigilance orange ou rouge, risque d’avalanche de 3 ou plus sur 5, ou danger de feu très élevé. Les niveaux sont officiels, le seuil est le nôtre.'], ['nev', 'Rouge : orage annoncé pendant la sortie, même par une seule source.'], ['nev', 'Rouge : rafales de 70 km/h ou plus, prévues ou mesurées, ou vent moyen de 60 km/h ou plus au point haut.'], ['nev', 'Rouge : 30 cm de neige au sol ou plus selon le modèle du milieu.'], ['nev', 'Rouge : arrivée plus d’une heure après le coucher du soleil, ou glacier sur le tracé, sauf en alpinisme.'], ['nev', 'Orange : rafales de 50 km/h, 2 mm de pluie en une heure, ressenti de −12 °C, vigilance jaune, risque d’avalanche de 1 ou 2, neige sur le parcours, départ dans plus de 5 jours, ou prévisions qui divergent.'], ['nev', 'Orange aussi : tout ce qui n’a pas pu être vérifié. Une donnée absente n’est jamais un feu vert.']],
      l: ['« Rien de bloquant repéré » ne veut pas dire sans danger.', 'Névé ne connaît ni ton groupe, ni ton matériel, ni l’état du sentier.'] },
    meteo: { t: 'Météo d’un lieu ou d’un tracé', f: ['prev', 'indep'],
      p: 'Jusqu’à sept prévisions sont lues et comparées, heure par heure, à l’altitude du point.',
      s: ['Météo-France : AROME, puis ARPEGE', 'DWD (Allemagne) : ICON, et prévisions par station', 'ECMWF (Europe) : IFS', 'NOAA (États-Unis) : GFS', 'MétéoSuisse : ICON-CH1 et CH2, dans les Alpes', 'MET Norway (Norvège)'],
      r: [['nev', 'Température, pluie et vent : la valeur du milieu.'], ['nev', 'Rafales : la plus forte. Ressenti : le plus bas. Orage : dès qu’une source l’annonce.'], ['nev', 'Les prévisions « divergent » à partir de 25 km/h d’écart sur les rafales, 6 °C sur la température, ou 3 mm de pluie avec un écart d’au moins 60 %.'], ['nev', 'En montagne, la température suit l’air libre à la hauteur du point, jusqu’à 85 %, au lieu du fond de vallée. Réglé sur 91 stations de Météo-France et du SLF, pendant 7 semaines de 2026.']],
      l: ['Plusieurs services partent des mêmes grands modèles : leur accord rassure, sans rien garantir.', 'Un modèle voit un relief lissé : un couloir, une brèche ou un fond de vallon peuvent être bien différents.', 'Au-delà de 5 jours, une prévision ne donne qu’une tendance.'] },
    vig: { t: 'Vigilance', f: ['vig'],
      p: 'Les couleurs sont celles du service officiel. Névé n’en calcule aucune.',
      s: ['Météo-France, en direct', 'MeteoAlarm, le réseau européen, aussi pour les pays voisins', 'Opendatasoft, copie publique, en secours'],
      r: [['off', 'Jaune, orange et rouge : niveaux de Météo-France, par département.'], ['nev', 'Si les sources diffèrent, la plus sévère est gardée.'], ['nev', 'Un relevé de plus de 4 heures, ou un bulletin de plus de 20 heures, ne sert plus à dire « aucune vigilance ».']],
      l: ['Elle couvre un département entier, aujourd’hui et demain seulement.', 'Hors de France, l’alerte est donnée pour tout le pays.', 'La carte officielle de vigilance.meteofrance.fr fait foi.'] },
    ava: { t: 'Risque d’avalanche', f: ['ava'],
      p: 'Le niveau vient des bulletins officiels. Névé ne calcule pas de risque d’avalanche.',
      s: ['Météo-France, bulletins par massif, textes compris', 'avalanche.report, qui réunit les services européens', 'SLF, l’institut suisse, en direct'],
      r: [['off', 'Niveau de 1 à 5, échelle européenne du risque d’avalanche.'], ['nev', 'Jusqu’à trois massifs traversés par le tracé. Si deux sources diffèrent, la plus élevée est gardée.'], ['nev', 'Un bulletin périmé est signalé, jamais utilisé.'], ['off', 'Textes, versants et neige au sol : copiés mot pour mot du bulletin, sans résumé.'], ['nev', 'Hors d’un massif suivi, le plus proche est montré, à moins de 60 km.'], ['nev', 'Signes de danger ajoutés d’après la météo : 25 cm de neige fraîche en 3 jours, 15 cm en 24 heures, vent de 50 km/h sur neige récente, redoux de 6 °C, ou 3 mm de pluie sur la neige.'], ['nev', 'Cherché de novembre à mai, dès que le tracé passe 1 000 m.']],
      l: ['Le niveau décrit tout un massif, pas la pente où tu es.', 'Lis le bulletin entier : orientations, altitudes et type de neige comptent autant que le chiffre.', 'Sans bulletin, le risque est inconnu, pas nul.'] },
    crete: { t: 'Vent sur les crêtes et orages', f: ['prev'],
      p: 'Le vent annoncé au sol est souvent trop faible sur une crête. Névé lit celui de l’air libre, à la hauteur du point.',
      s: ['AROME et ARPEGE, ICON, IFS, GFS, sur quatre niveaux de pression autour du point'],
      r: [['nev', 'Vent : valeur du milieu des modèles. Orange dès 40 km/h s’il dépasse de moitié le vent prévu au sol, rouge dès 60 km/h.'], ['nev', 'Un modèle voit un orage possible si l’énergie de l’air (CAPE) atteint 300 J/kg avec de la pluie, ou 1 500 J/kg sans pluie.'], ['nev', 'Son avis devient fort s’il annonce lui-même l’orage, ou à 1 000 J/kg avec au moins 0,5 mm de pluie.'], ['nev', '« Probable » quand la moitié des modèles ont un avis fort. « Possible » dès qu’un seul a un avis fort, ou que la moitié réunit les conditions.']],
      l: ['C’est un vent moyen : les rafales montent encore au-dessus.', 'Un orage isolé peut se former sans qu’aucun modèle ne l’ait vu.'] },
    neige: { t: 'Neige au sol', f: ['ciel'],
      p: 'Deux informations différentes : l’épaisseur, calculée par des modèles, et la présence de neige, vue par satellite.',
      s: ['Épaisseur : ICON, IFS et GFS', 'Vue par satellite : Sentinel-2, produit Copernicus, à environ 25 m près'],
      r: [['nev', 'Épaisseur : fourchette des modèles, à l’altitude de chaque point. Le détail montre le plus haut.'], ['off', 'Satellite : part du sol enneigée, calculée par Copernicus.'], ['nev', 'Un point compte comme enneigé à partir d’un quart du sol couvert. La date de l’image est toujours donnée.']],
      l: ['Les modèles ignorent la neige soufflée, les congères et les plaques de glace.', 'Le satellite ne voit ni sous les nuages, ni bien sous les arbres, et ne mesure pas l’épaisseur.', 'Le satellite est suivi dans les Alpes, les Pyrénées, la Corse, le Massif central, le Jura et les Vosges.'] },
    regel: { t: 'Regel de la neige', f: ['prev'],
      p: 'Une estimation de la dureté de la neige au matin, et de l’heure où le soleil la ramollit.',
      s: ['AROME et ARPEGE, ICON, IFS, GFS : température, humidité, nuages et pluie de la nuit', 'Relief et position du soleil, calculés par Névé'],
      r: [['nev', 'Le froid de la nuit est additionné heure par heure. Un ciel clair et un air sec comptent davantage.'], ['nev', '« Bon » à partir de 30 degrés-heures de froid, « fragile » à partir de 12. Plus de 0,5 mm de pluie fait perdre un cran.'], ['nev', 'Le modèle le plus prudent est retenu.'], ['nev', 'L’heure de ramollissement est calculée pour une pente de 35°, sous un ciel dégagé, le cas le plus rapide.']],
      l: ['Personne n’a touché la neige : vérifie sur place avant de t’engager.', 'Un bon regel n’efface pas le risque de plaque.'] },
    nuages: { t: 'Nuages selon l’altitude', f: ['ciel', 'indep'],
      p: 'Dedans, au-dessus ou en dessous des nuages, heure par heure.',
      s: ['AROME et ARPEGE, ICON, GFS : coupe verticale de l’atmosphère', 'MétéoSuisse, dans les Alpes : base des nuages en vallée et sur les crêtes'],
      r: [['nev', 'Une couche est un nuage à partir de 50 % de couverture.'], ['nev', 'Un seul avis « dans les nuages » suffit pour te prévenir.']],
      l: ['La limite d’une mer de nuages peut se tromper de quelques centaines de mètres.'] },
    mesure: { t: 'Mesuré près d’ici', f: ['obs'],
      p: 'Ce que des stations ont vraiment mesuré, à côté de ce qui était prévu au même endroit.',
      s: ['Stations Météo-France, dont les Nivôse en montagne', 'Stations du SLF, en Suisse'],
      r: [['nev', 'Trois stations à moins de 30 km, choisies surtout pour leur altitude : 40 m d’écart comptent comme 1 km.'], ['nev', 'Alerte si les rafales dépassent la prévision de plus de 20 km/h, si elles atteignent 70 km/h, ou s’il fait plus de 5 °C plus froid que prévu.'], ['nev', 'Une mesure de plus de 3 heures n’est plus affichée.']],
      l: ['La station n’est pas sur ton tracé.', 'En Suisse, la neige fraîche n’est pas mesurée : elle vient d’un modèle du SLF.'] },
    fiab: { t: 'Fiabilité des prévisions', f: [],
      p: 'La veille, chaque service annonce une valeur. Le lendemain, les stations de montagne mesurent la vraie. Névé compare les deux, sur les 14 derniers jours connus.',
      s: ['Mesures : données climatologiques horaires de Météo-France', 'Prévisions de la veille : Météo-France, DWD, ECMWF et NOAA, archivées par Open-Meteo'],
      r: [['nev', 'Température : écart moyen, heure par heure, entre la valeur du milieu et la mesure.'], ['nev', 'Rafales : la plus forte de la journée, comparée à la prévision la plus forte. « Bien plus fortes » veut dire plus de 20 km/h au-dessus.'], ['nev', 'Un coup de vent de 60 km/h compte comme annoncé si la prévision atteignait 50 km/h.'], ['nev', 'Une mesure que Météo-France juge douteuse est écartée.']],
      l: ['Deux semaines passées ne disent pas ce que vaudra demain.', 'La correction de température en montagne n’est pas comptée ici : ce sont les prévisions brutes des services.', 'Les stations sont souvent à l’abri d’un versant ou dans une station de ski, rarement sur une crête.'] },
    acces: { t: 'Routes, glaciers et gués', f: [],
      p: 'Ce qui peut t’arrêter avant le sentier, ou dessus.',
      s: ['Fermetures en cours : directions interdépartementales des routes, par Bison Futé', 'Fermetures d’hiver habituelles, glaciers et gués : OpenStreetMap', 'Commentaires : refuges.info'],
      r: [['off', 'Croix rouge : fermeture annoncée en ce moment par le gestionnaire de la route.'], ['nev', 'Orange : période de fermeture habituelle. L’ouverture réelle dépend de la neige.'], ['nev', 'Un glacier compte à partir de 30 m de tracé. Il déconseille le départ, sauf en alpinisme, où il est à voir.'], ['nev', 'Un gué passe en orange avec 5 mm de pluie en une heure, ou pendant la fonte, d’avril à juillet au-dessus de 1 500 m.'], ['nev', 'Commentaires de moins de six mois, à une vingtaine de kilomètres.']],
      l: ['Aucune source nationale ne donne en direct l’état des routes départementales, ni les arrêtés des communes.', 'Le contour d’un glacier peut dater de plusieurs années.', 'Un ruisseau sans gué noté sur la carte n’apparaît pas.'] },
    air: { t: 'Air, pollens, sable et feux', f: ['air', 'feu'],
      p: 'Des prévisions à l’échelle d’une région, affichées quand elles changent quelque chose.',
      s: ['Copernicus CAMS, 11 modèles européens, maille de 10 km', 'Météo des forêts : Météo-France et ONF'],
      r: [['off', 'Qualité de l’air : indice européen. Danger de feu : niveau officiel du département, de juin à septembre.'], ['nev', 'Pollens : faible dès 1, modéré dès 10, élevé dès 50 grains/m³. Sable du Sahara : dès 40, beaucoup dès 100 µg/m³.']],
      l: ['L’accès à un massif se vérifie auprès de la préfecture.'] },
    creneau: { t: 'Meilleure heure et week-end', f: ['prev'],
      p: 'Chaque heure de départ possible est notée sur toute la durée de la sortie. La moins pénalisée gagne.',
      s: ['Prévisions croisées au point haut', 'Lever et coucher du soleil'],
      r: [['nev', 'Rouge : orage selon au moins 40 % des sources, rafales de 70 km/h, 8 mm de pluie, ressenti de −15 °C ou de 33 °C, ou arrivée plus d’une heure après le coucher.'], ['nev', 'Orange : orage selon une minorité de sources, rafales de 45 km/h, 1,5 mm de pluie, ressenti de −7 °C ou de 28 °C, brouillard, ou arrivée de nuit.'], ['nev', '« Où aller ce week-end ? » n’est jamais vert au-dessus de 1 000 m de novembre à mai.']],
      l: ['C’est un tri sur la météo seule : la fiche du tracé vérifie le reste.'] },
    temps: { t: 'Temps de parcours', f: [],
      p: 'Un temps en mouvement, sans les pauses, pour ton niveau.',
      s: ['Relief : IGN en France, Mapterhorn ailleurs', 'Itinéraires : BRouter, sur OpenStreetMap', 'Tes sorties enregistrées, qui restent sur ton téléphone'],
      r: [['etu', 'Course et trail : coût de l’effort selon la pente, Minetti et al., 2002. En descente, le gain est limité, car le terrain freine.'], ['off', 'Rando : règle des panneaux, 4 km/h à plat, 300 m/h en montée, 500 m/h en descente, plus la moitié du plus petit des deux temps.'], ['nev', 'Alpinisme : 25 % de plus que la rando.'], ['nev', 'À partir de 3 sorties courues avec GPS, tes vraies vitesses corrigent le calcul, pente par pente.'], ['nev', 'D+ : une variation de moins de 4 m n’est pas comptée, pour écarter le bruit du relief.']],
      l: ['Le calcul ne connaît ni la boue, ni la neige, ni les passages techniques.'] },
    pret: { t: 'Suis-je prêt, et charge', f: [],
      p: 'Une comparaison entre ce que demande un parcours et ce que tu as fait ces dernières semaines.',
      s: ['Tes sorties enregistrées, sur ton téléphone'],
      r: [['nev', 'Six semaines comparées : plus longue sortie, plus gros dénivelé, volume, dénivelé par semaine et régularité. La plus longue sortie pèse le plus.'], ['nev', 'La rando compte pour 60 % d’une course.'], ['nev', 'Charge : durée × effort ressenti. Les 7 derniers jours sont comparés aux 4 semaines d’avant : « ça monte » au-delà de 30 %, « trop vite » au-delà de 50 %.']],
      l: ['Ce n’est ni une garantie de finir, ni une prévision de blessure, ni un avis médical.'] },
    ravito: { t: 'Boire et manger', f: [],
      p: 'Des repères pour préparer une course, à tester à l’entraînement.',
      s: ['Recommandations ISSN pour les courses longues, 2019'],
      r: [['etu', '30 à 60 g de glucides et 450 à 750 ml d’eau par heure sur les courses longues.'], ['nev', 'Névé propose 30 à 50 g par heure selon la durée et ton habitude, et 400 à 750 ml d’eau selon la température.']],
      l: ['Bois à la soif : trop boire est dangereux aussi.'] }
  };
  const ORDRE = [['Décider de partir', ['depart', 'creneau', 'acces']], ['Météo', ['meteo', 'vig', 'crete', 'nuages', 'mesure', 'fiab', 'air']], ['Neige', ['ava', 'neige', 'regel']], ['Toi et ton parcours', ['temps', 'pret', 'ravito']]];
  // modèles : nom, calculs réels, maille, portée
  const MODELES = [['Météo-France', 'AROME, puis ARPEGE', '1,3 à 2,5 km, puis 11 à 25 km', '2 jours, puis 4'], ['DWD (Allemagne)', 'ICON-D2, ICON-EU, puis ICON mondial', '2, 6,5, puis 13 km', '2, 5, puis 7 jours'], ['ECMWF (Europe)', 'IFS', '9 km sur les cartes, 25 km sur les fiches', '5 jours affichés'], ['NOAA (États-Unis)', 'GFS', '13 à 25 km', '5 jours affichés'], ['MétéoSuisse', 'ICON-CH1, puis ICON-CH2', '1 km, puis 2 km', '33 heures, puis 5 jours'], ['DWD en direct', 'Prévision par station (MOSMIX)', 'un point par station', '5 jours affichés'], ['MET Norway', 'Mélange de modèles', 'selon le lieu', '5 jours affichés']];
  const IGNORE = ['L’état réel du sentier, un pont emporté, un éboulement, une coupe de bois ou une interdiction du jour.', 'Les crevasses, les corniches, les chutes de pierres et la glace.', 'La solidité d’une pente enneigée précise.', 'Ton expérience, ta fatigue et celle de ton groupe.', 'Ce qui change après la dernière lecture, surtout sans réseau.'];
  const LICENCES = [['Cartes', 'Plan Névé : OpenFreeMap, © OpenMapTiles, © contributeurs OpenStreetMap (ODbL). Relief : Mapterhorn, IGN RGE ALTI. Cartes nationales : IGN, swisstopo, IGN España. Sentiers balisés et grands itinéraires : Waymarked Trails, d’après OpenStreetMap. Itinéraires : BRouter. Recherche : Photon.'],
    ['Images', 'Satellite : Mapterhorn et Copernicus Sentinel-2. Photos aériennes : IGN BD ORTHO, swisstopo, PNOA (CC BY 4.0 scne.es), AGEA (CC BY 4.0), basemap.at. Nuages et éclairs : EUMETSAT Meteosat (CC BY 4.0). Photo du jour : NASA EOSDIS GIBS, VIIRS.'],
    ['Météo', 'Open-Meteo (CC BY 4.0), d’après Météo-France, DWD, ECMWF, NOAA et Copernicus CAMS. MET Norway. MeteoSwiss (CC BY 4.0). Deutscher Wetterdienst (CC BY 4.0), par Bright Sky. Radar : RainViewer et Météo-France. Stations : Météo-France (Licence Ouverte) et SLF (CC BY 4.0).'],
    ['Alertes', 'Vigilance et bulletins d’avalanche : Météo-France (Licence Ouverte). MeteoAlarm (EUMETNET, CC BY 4.0). Opendatasoft (Licence Ouverte). avalanche.report. Routes : Bison Futé (Licence Ouverte). Massifs : EAWS (CC0) et SLF (CC BY 4.0).'],
    ['Lieux', 'Refuges : © les contributeurs de refuges.info (CC BY-SA) et OpenStreetMap (ODbL). Résumés : Wikipédia (CC BY-SA). Départements : geo.api.gouv.fr.'],
    ['Études', 'Minetti et al., 2002, coût de l’effort selon la pente. ISSN, 2019, nutrition sur les courses longues.']];
  const INTRO = 'Névé croise des sources publiques et montre la plus prudente quand elles diffèrent. Cette page dit lesquelles, avec quelles règles, et ce qu’elles ne disent pas.', SEUILS = 'Les seuils marqués « Choix de Névé » sont les nôtres. Ils sont volontairement prudents, mais aucun organisme officiel ne les a validés.';

  /* ---------- rendu, commun à l'appli et au site ---------- */
  // espaces insécables : un chiffre ne quitte pas son unité, ni un guillemet son mot
  const e = s => s.replace(/(\d) (?=(?:°C|km|mm|cm|m|h|%|J|g|ml|heures?|jours?|hours?|days?)(?![a-zà-ÿ]))/g, '$1\u00a0').replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u00a0').replace(/« /g, '«\u00a0').replace(/ ([»:?;!])/g, '\u00a0$1'), li = l => `<ul>${l.map(x => `<li>${e(x)}</li>`).join('')}</ul>`;
  const regles = r => `<div class="mreg">${Object.keys(TAG).filter(k => r.some(x => x[0] === k)).map(k => `<div><span class="mtag ${k}">${TAG[k]}</span>${li(r.filter(x => x[0] === k).map(x => x[1]))}</div>`).join('')}</div>`;
  // vif : ce que les sources disent en ce moment ; heures : de quand elles datent. Dans l'appli seulement
  const corps = (k, vif = '', heures = '') => { const x = T[k]; return `<p>${e(x.p)}</p>${vif}<h4>Règle appliquée</h4>${regles(x.r)}<h4>Limites</h4>${li(x.l)}<h4>Sources</h4>${li(x.s)}${heures}`; };
  const modelesH = () => MODELES.map(([n, m, g, d]) => `<div class="ligne"><span class="grow"><b>${n}</b><small>${m}</small><small>${g} · ${d}</small></span></div>`).join('');
  return { e, T, TAG, ORDRE, MODELES, IGNORE, LICENCES, INTRO, SEUILS, corps, li, modelesH, bt: k => `<button class="nu dou" data-a="dou" data-k="${k}">D’où ça vient ?</button>` };
})();

if (typeof App !== 'undefined') (() => {
  const M = Methode, H = t => new Date(t).toLocaleString('fr-FR', { ...(Date.now() - t > 72e6 ? { weekday: 'long' } : {}), hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0');
  let ouverte = '';
  // l'heure de chaque source utile à ce sujet
  function heures(k) {
    const g = M.T[k].f; if (!g.length) return ''; const l = Frais.E.filter(x => g.includes(x[2])); if (!l.length) return ''; const pret = l.some(x => x[1]);
    return `<h4>De quand elles datent</h4>${pret ? `<div class="bloc">${l.map(([n, x]) => `<div class="ligne ctl"><span class="ctr ${!x ? 'at' : x.ok ? 'ok' : 'or'}">${!x ? '…' : x.ok ? '✓' : '!'}</span><span class="grow"><b>${n}</b><small>${!x ? 'Pas encore lue' : x.t ? (x.ok ? '' : 'En retard : ') + H(x.t) : 'Ne répond pas'}</small></span></div>`).join('')}</div>` : `<p class="soft">${navigator.onLine ? 'Je n’ai pas encore lu l’heure des sources.' : 'Pas de réseau : l’heure des sources n’est pas connue.'}</p>`}`;
  }
  // le point et l'heure dont parle l'écran : un lieu ouvert, sinon le point haut du tracé au moment du départ
  function sujet() {
    const t = Trace.t; if (App.lieu) return { p: App.lieu.p, z: App.lieu.alt || null, q: new Date(), n: App.lieu.nom };
    if (t && t.prof && App.onglet === 'carte') { const h = t.prof.pts.reduce((a, b) => b.z > a.z ? b : a), d = t.depart && deISO(t.depart.jour); if (d) d.setHours(+t.depart.h.slice(0, 2)); return { p: h.p, z: Math.round(h.z), q: d && d > Date.now() ? d : new Date(), n: 'Point haut du tracé' }; }
    const l = Jour.lieu(); if (l) return { p: l.p, z: null, q: new Date(), n: 'Autour de toi' };
    const c = Carte.map && Carte.map.getCenter(); return c ? { p: [c.lng, c.lat], z: null, q: new Date(), n: 'Centre de la carte' } : null;
  }
  // chaque prévision côte à côte, avec ce que Névé retient
  async function ecarts() {
    const s = sujet(), b = () => document.getElementById('mvif'); if (!b()) return; if (!s || !navigator.onLine) { b().innerHTML = ''; return; } const j = jourISO(s.q); if (Calc.jours(new Date(), deISO(j)) > 6) { b().innerHTML = ''; return; }
    try {
      const x = await Croise.point(s.p, s.z, j, j), w = new Date(+s.q + x.dec * 1000).toISOString().slice(0, 13), i = x.heures.findIndex(h => h.slice(0, 13) === w), c = i < 0 ? null : Croise.heure(x, i); if (!c || !c.n || !b()) throw new Error('vide'); const v = (a, u, d = 0) => a == null ? '–' : nf(a, d).replace('-', '−') + u;
      b().innerHTML = `<h4>Ce que dit chaque source</h4><p class="soft">${esc(s.n)}${s.z ? ', ' + met(s.z) : ''}, ${H(+s.q)}</p><div class="mtab"><table><thead><tr><th>Service</th><th>Temp.</th><th>Pluie</th><th>Rafales</th></tr></thead><tbody>${c.src.map(y => `<tr><td>${esc(y.nom)}${y.code >= 95 ? ' <span class="bad">orage</span>' : ''}</td><td>${v(y.t, '°')}</td><td>${v(y.mm, '', 1)}</td><td>${v(y.raf, '')}</td></tr>`).join('')}<tr class="ret"><td><b>Retenu</b>${c.code >= 95 ? ' <span class="bad">orage</span>' : ''}</td><td>${v(c.t, '°')}</td><td>${v(c.mm, '', 1)}</td><td>${v(c.raf, '')}</td></tr></tbody></table></div><p class="soft">Pluie en mm par heure, rafales en km/h. « – » : non fourni par cette source.</p>`;
    } catch (x) { const d = b(); if (d) d.innerHTML = '<p class="orgt">Détail des prévisions indisponible pour l’instant.</p>'; }
  }
  // bulletins lus pour le tracé ouvert, massif par massif
  function massifs() { const a = Trace.t && Trace.t.ava; return a && a.o && a.o.length ? `<h4>Lu pour ce tracé</h4><div class="bloc">${a.o.map(m => `<div class="ligne"><span class="grow"><b>${esc(m.nom)}</b><small>${m.src.map(y => `${esc(y[0])} : ${y[1]}`).join(', ')}</small></span><b>${m.n} sur 5</b></div>`).join('')}</div>` : ''; }
  function ouvre(k, aide) {
    if (!M.T[k]) return; const D = $('#dialogue'); ouverte = k; const ferme = () => { D.hidden = true; D.innerHTML = ''; ouverte = ''; };
    D.innerHTML = `<div class="card envoi metho"><div class="row entete"><h3 class="grow">${M.T[k].t}</h3><button class="rondb" data-f="x" aria-label="Fermer">✕</button></div>${aide && App.AIDES[aide] ? `<p>${App.AIDES[aide][1]}</p>` : ''}${M.corps(k, (k === 'meteo' ? '<div id="mvif"><p class="soft attend">Je compare les prévisions…</p></div>' : k === 'ava' ? massifs() : ''), heures(k))}<div class="pile">${SITE ? `<a class="bt" href="../${document.documentElement.lang === 'en' ? '../' : ''}sources/${document.documentElement.lang === 'en' ? 'en/' : ''}" target="_blank" rel="noopener">Sources et méthode</a>` : '<button data-f="tout">Sources et méthode</button>'}</div></div>`;
    D.hidden = false; D.querySelector('.card').scrollTop = 0; D.querySelector('[data-f=x]').focus({ preventScroll: true }); if (k === 'meteo') ecarts();
    D.onclick = async ev => { const b = ev.target.closest('button'); if (ev.target === D || b && b.dataset.f === 'x') return ferme(); if (b && b.dataset.f === 'tout') { ferme(); await App.actions.compte(); App.actions.vue({ dataset: { v: 'sources' } }); } };
  }
  App.actions.dou = b => ouvre(b.dataset.k, b.dataset.h);
  const plis = new Set();
  Methode.page = () => `<p>${M.e(M.INTRO)}</p><div class="note"><b>Ce que Névé ne sait pas</b>${M.li(M.IGNORE)}</div>${M.ORDRE.map(([t, l]) => `<h3>${t}</h3>${l.map(k => `<details class="pli" data-d="me_${k}" ${plis.has(k) ? 'open' : ''}><summary><span class="grow">${M.T[k].t}</span></summary>${M.corps(k)}</details>`).join('')}`).join('')}<h3>Les modèles météo</h3><div class="bloc">${M.modelesH()}</div><h3>Licences</h3>${M.LICENCES.map(([t, x]) => `<details class="pli"><summary><span class="grow">${t}</span></summary><p class="soft">${x}</p></details>`).join('')}<p class="soft">${M.e(M.SEUILS)}</p>`;
  for (const k in M.T) App.plis['me_' + k] = o => { o ? plis.add(k) : plis.delete(k); };
})();
