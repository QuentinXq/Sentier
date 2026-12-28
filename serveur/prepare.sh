#!/bin/bash
# Convertit les nouveaux calculs, puis les met en ligne : les cartes d'abord, l'index en dernier.
set -euo pipefail
C=${NEVE_CARTES:-/srv/neve/cartes}; T=$C/.neuf; rm -rf "$T"; mkdir -p "$T"; cd "$(dirname "$0")/../meteo"
/opt/neve/python/bin/python -u convertit.py "$T" "$C/index.json"
m=/sys/fs/cgroup$(cut -d: -f3 /proc/self/cgroup)/memory; [ -r $m.peak ] && echo "mémoire au plus haut : $(($(cat $m.peak) / 1048576)) Mo, dont programme : $(awk '$1=="anon"{print int($2/1048576)}' $m.stat) Mo à la fin" || true
[ -f "$T/index.json" ] || { rm -rf "$T"; exit 0; }
chmod 644 "$T"/*; mv "$T"/*.bin "$C"/; mv "$T/index.json" "$C/index.json"; rm -rf "$T"
# on garde les fichiers de l'index et ceux de moins de 14 h, pour une appli restée ouverte
python3 - "$C" <<'P'
import json, os, sys, time
d = sys.argv[1]; g = {c['f'] for m in json.load(open(d + '/index.json'))['modeles'].values() for c in m['couches'].values()}
for f in os.listdir(d):
    if f.endswith('.bin') and f not in g and os.path.getmtime(f'{d}/{f}') < time.time() - 14 * 3600: os.remove(f'{d}/{f}')
P
