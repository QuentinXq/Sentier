# Sentier

> **La version web n'évolue plus depuis le 27 décembre 2026.** L'appli continue sur iPhone, dans un dépôt privé. Ce dépôt reste en service : il prépare les cartes météo de l'appli (dossier `meteo/`) et ouvre les liens de partage de tracés.

Assistant de trail, course à pied, randonnée et montagne. Page web installable, sans compte ni serveur : les tracés, les sorties et les réglages restent sur le téléphone.

Barre du bas : Cartes, Tracés, bouton de départ, Coach (entraînement et course), Activité.

- **Carte** : carte unique pour l'Europe en quatre vues : plan, satellite, relief, nuit (`fond.js`, `satellite.js`), cartes nationales en option, relief 3D, refuges, pentes, sentiers balisés
- **Tracés** : grands itinéraires à copier et découper (`modeles.js`, OpenStreetMap par Waymarked Trails), favoris, points réordonnables par glisser-déposer, dessin le long des sentiers, GPX, profil, étapes en refuge avec une couleur par journée, météo, cartes hors ligne
- **Coach** : programme trail ajusté à la forme et aux arrêts, boucles autour de soi
- **Forme** : temps appris sur les sorties, charge, chaussures, séances guidées à la voix
- **Étapes** : une page par journée (`etape.js`), neige au sol estimée, hors ligne étape par étape
- **Contrôle avant départ** : `depart.js`. **Partage par lien et rappel de sauvegarde** : `partage.js`
- **Sécurité** : message de départ pour un proche, risque d'avalanche officiel
- **Préparation** : suis-je prêt, meilleur créneau météo, échappatoires, étapes sur plusieurs jours
- **Cartes météo** : vent, rafales, température, neige, pluie, nuages, UV, radar et danger d'avalanche par massif (`cieux.js`), vent animé (`vent.js`)
- **Course** : temps visé, arrivée recalculée en direct, barrières horaires, plan de ravitaillement
- **Activité** : sorties, fiche d'activité, montées chronométrées, carte des passages, enregistreur, sauvegarde

À chaque modification, changer `version` dans `version.json` : l'appli ouverte le voit en moins d'une minute et propose un bouton de mise à jour.

MapLibre GL JS et maplibre-contour (BSD-3-Clause). Les sources de données sont citées dans l'appli, Activité > Réglages > Sources.

## Licence

Sentier est distribué sous licence GNU GPL version 2 (fichier `LICENSE`), parce qu'il intègre `@openmeteo/weather-map-layer` 0.4.0 (GPL-2.0, https://github.com/open-meteo/weather-map-layer). Fichiers repris de cette bibliothèque : `om-carte.mjs` (`index.mjs` d'origine), `om-protocol.mjs`, `browser.mjs`, `worker.js`, `om_file_format.wasm`. MapLibre GL JS et maplibre-contour gardent leur licence BSD-3-Clause.
