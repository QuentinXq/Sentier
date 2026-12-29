#!/bin/bash
# Range la neige par satellite : dans la publication « meteo » pour les applis, dans la branche « neige » pour le site. L'index toujours en dernier.
set -e; [ -f neige/neige20.json ] || { echo "rien de neuf"; exit 0; }
gh release upload meteo neige/*.bin --clobber; gh release upload meteo neige/neige20.json --clobber
U="https://x-access-token:${GH_TOKEN}@github.com/${GH_REPO}.git"; rm -rf cn; mkdir cn; cp neige/site/*.png neige/neige20.json cn/
echo "Neige au sol vue par Sentinel-2, dernière vue sans nuage de chaque point. Produit avec le financement de l'Union européenne : Copernicus Land Monitoring Service, Fractional Snow Cover, modifié (classes, mosaïque, projection) par meteo/neige.py pour Névé." > cn/LISEZMOI.md
cd cn; git init -q -b neige; git add -A; git -c user.name=meteo -c user.email=noreply@github.com commit -qm "Neige par satellite"; git push -qf "$U" neige; cd ..
# deux fichiers gardés : une appli ouverte juste avant lit encore l'ancien
gh release view meteo --json assets --jq '.assets[].name' | grep '^neige20-' | sort -r | tail -n +3 | while read -r n; do gh release delete-asset meteo "$n" -y; done
