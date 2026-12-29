# Névé, site et préparation météo

- `tracer/` : site pour dessiner ses tracés sur ordinateur, fabriqué à partir des pages de l'appli. Ne pas le modifier ici.
- `o/` : page ouverte par un lien ou un QR code, avec le bouton vers l'appli.
- `meteo/` : prépare les cartes et les alertes de l'appli. `meteo/site.sh` en range une copie pour le site dans la branche `donnees`.
- `serveur/` : même préparation, prévue pour un serveur.
- `essais/site.py` : ouvre le site publié avec la vraie carte ; captures dans la branche `captures`.

Le site n'a ni compte ni mesure d'audience : les tracés restent dans le navigateur.

## Licence

GNU GPL version 2 (fichier `LICENSE`), parce que le site intègre `@openmeteo/weather-map-layer` 0.4.0 (GPL-2.0, https://github.com/open-meteo/weather-map-layer) : dans `tracer/`, `om-carte.mjs` (`index.mjs` d'origine), `om-protocol.mjs`, `browser.mjs`, `worker.js`, `om_file_format.wasm`. MapLibre GL JS et maplibre-contour gardent leur licence BSD-3-Clause.
