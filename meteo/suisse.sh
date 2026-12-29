#!/bin/bash
# Range les blocs de MétéoSuisse : dans la publication « meteo » pour les applis, dans la branche « suisse » pour le site. L'index toujours en dernier.
set -e; [ -f suisse/suisse.json ] || { echo "rien de neuf"; exit 0; }
gh release upload meteo suisse/*.bin --clobber; gh release upload meteo suisse/suisse.json --clobber
U="https://x-access-token:${GH_TOKEN}@github.com/${GH_REPO}.git"; rm -rf cs; git clone -q --depth 1 -b suisse "$U" cs 2>/dev/null || mkdir cs; find cs -mindepth 1 -maxdepth 1 ! -name 'ch[12]-*' -exec rm -rf {} +; cp -r suisse/site/. cs/; cp suisse/suisse.json cs/
# deux calculs gardés par modèle : une page ouverte juste avant lit encore l'ancien
for m in ch1 ch2; do ls -d cs/$m-* | sort -r | tail -n +3 | xargs -r rm -rf; done
echo "Prévisions ICON-CH1 et ICON-CH2, découpées pour Névé. Source : MeteoSwiss, CC BY 4.0. Fabriquées par meteo/suisse.py." > cs/LISEZMOI.md
cd cs; git init -q -b suisse; git add -A; git -c user.name=meteo -c user.email=noreply@github.com commit -qm "MétéoSuisse"; git push -qf "$U" suisse; cd ..
for m in ch1 ch2; do gh release view meteo --json assets --jq '.assets[].name' | grep "^suisse-$m-" | sort -r | tail -n +3 | while read -r n; do gh release delete-asset meteo "$n" -y; done; done
