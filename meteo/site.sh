#!/bin/bash
# Copie datée des alertes et mesures pour le site : un navigateur ne peut pas lire les fichiers d'une publication GitHub.
# La branche « donnees » n'a qu'un seul état, remplacé à chaque passage. Un fichier non renouvelé garde sa date : le site le voit et le dit.
set -e; U="https://x-access-token:${GH_TOKEN}@github.com/${GH_REPO}.git"; rm -rf copie; git clone -q --depth 1 -b donnees "$U" copie 2>/dev/null || mkdir copie; rm -rf copie/.git
for f in alertes/*.json; do if [ -f "$f" ]; then cp "$f" copie/; fi; done
for p in france italy spain austria switzerland andorra; do
  curl -sSf --retry 2 --max-time 40 -o neuf.xml "https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-$p" && grep -q '</feed>' neuf.xml && mv neuf.xml "copie/alertes-$p.xml" || echo "::warning::MeteoAlarm $p"
done
echo "Copie des alertes et mesures lues par le site Névé. Sources : Météo-France, MeteoAlarm (EUMETNET). Fabriquée par meteo/site.sh." > copie/LISEZMOI.md
cd copie; git init -q -b donnees; git add -A; git -c user.name=meteo -c user.email=noreply@github.com commit -qm "Alertes et mesures"; git push -qf "$U" donnees; ls -la
