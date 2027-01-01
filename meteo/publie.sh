#!/bin/bash
# Range les cartes neuves dans la publication « meteo » du dépôt, l'index en dernier, puis retire les anciennes.
set -e; [ -f sortie/index.json ] || { echo "rien de neuf"; exit 0; }
gh release view meteo >/dev/null 2>&1 || gh release create meteo --latest=false --title "Cartes météo de Sentier" --notes "Prévisions AROME (Météo-France), IFS (ECMWF), ICON-EU (DWD) et GFS (NOAA), converties à partir des données ouvertes d'Open-Meteo.com (CC BY 4.0). Fichiers remplacés à chaque nouveau calcul, lus par l'appli iPhone."
gh release upload meteo sortie/*.bin --clobber; gh release upload meteo sortie/index.json --clobber
# on garde les fichiers de l'index et ceux de moins de 14 h, pour une appli restée ouverte
gh release view meteo --json assets --jq '.assets[]|[.name,.createdAt]|@tsv' | python3 -c "
import json,sys,datetime as d
g={c['f'] for m in json.load(open('sortie/index.json'))['modeles'].values() for c in m['couches'].values()}|{'index.json','vigilance.json','avalanche.json','observations.json','radar.json','suisse.json','feux.json','bulletins.json','acces.json','fiabilite.json'}
l=d.datetime.now(d.timezone.utc)-d.timedelta(hours=14)
for x in sys.stdin:
    n,t=x.split()
    if n not in g and not n.startswith(('suisse-', 'neige20')) and d.datetime.fromisoformat(t.replace('Z','+00:00'))<l: print(n)" | while read -r n; do gh release delete-asset meteo "$n" -y; done
