#!/bin/bash
# Copie la base des comptes, vérifie que la copie se relit, garde les sept dernières.
set -euo pipefail
D=${NEVE_COPIES:-/var/backups/neve}; F="$D/neve-$(date +%F).dump"; umask 077
pg_dump -Fc -Z0 -d "${NEVE_BASE:-neve}" > "$F.part"
pg_restore -l "$F.part" | grep -q 'TABLE DATA public objets' || { rm -f "$F.part"; echo 'copie illisible'; exit 1; }; mv "$F.part" "$F"
ls -1t "$D"/neve-*.dump | tail -n +8 | xargs -r rm --
