#!/bin/bash
# Ajoute les comptes au serveur de Névé : base PostgreSQL, service, copie chaque nuit. À lancer après installe.sh ; peut être relancé sans risque.
# Usage : sudo ./installe-comptes.sh
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "À lancer avec sudo."; exit 1; }
SRC=$(cd "$(dirname "$0")" && pwd); export DEBIAN_FRONTEND=noninteractive; U=neve-comptes; F=/etc/neve/comptes.env
dit() { echo; echo "== $*"; }

dit "Base de données"
apt-get update -qq; apt-get install -y -qq postgresql python3-venv >/dev/null
id $U >/dev/null 2>&1 || useradd --system --home /nonexistent --no-create-home --shell /usr/sbin/nologin $U
sql() { runuser -u postgres -- psql -qtAX -v ON_ERROR_STOP=1 "$@"; }
# la base n'écoute que sur la machine ; le service s'y connecte sous son propre nom, sans mot de passe à garder
[ "$(sql -c "select 1 from pg_roles where rolname = '$U'")" ] || runuser -u postgres -- createuser "$U"
[ "$(sql -c "select 1 from pg_database where datname = 'neve'")" ] || runuser -u postgres -- createdb -O "$U" -E UTF8 -T template0 neve
sql -d neve -c 'revoke all on schema public from public' -c "alter schema public owner to \"$U\"" -c 'revoke connect on database neve from public'

dit "Programme"
install -d -m 755 /opt/neve /opt/neve/code /opt/neve/code/serveur; install -m 644 "$SRC/comptes.py" "$SRC/comptes.sql" /opt/neve/code/serveur/; install -m 755 "$SRC/copie.sh" /opt/neve/code/serveur/
[ -x /opt/neve/python-comptes/bin/python ] || python3 -m venv /opt/neve/python-comptes
/opt/neve/python-comptes/bin/pip install -q "psycopg[binary,pool]==3.3.*" "argon2-cffi==25.*"
install -d -m 750 -o root -g $U /etc/neve
if [ ! -f $F ]; then
  ( umask 077; cat > $F <<C
# Lu par systemd. Ne jamais copier ce fichier ailleurs : NEVE_SECRET protège les codes envoyés par courriel.
NEVE_SECRET=$(openssl rand -hex 32)
NEVE_BASE=dbname=neve
# Boîte d'envoi des codes (serveur SMTP en SSL, port 465)
NEVE_SMTP=
NEVE_SMTP_PORT=465
NEVE_SMTP_NOM=
NEVE_SMTP_MDP=
NEVE_SMTP_DE=Névé <ne-pas-repondre@neve-app.fr>
C
  )
fi
chown root:root $F; chmod 600 $F

cat > /etc/systemd/system/neve-comptes.service <<S
[Unit]
Description=Névé : comptes et données
After=network-online.target postgresql.service
Wants=network-online.target
Requires=postgresql.service
[Service]
User=$U
Group=$U
EnvironmentFile=$F
ExecStart=/opt/neve/python-comptes/bin/python /opt/neve/code/serveur/comptes.py
Restart=always
RestartSec=3
MemoryMax=800M
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
[Install]
WantedBy=multi-user.target
S
install -d -m 700 -o postgres -g postgres /var/backups/neve
cat > /etc/systemd/system/neve-copie.service <<S
[Unit]
Description=Névé : copie de la base des comptes
[Service]
Type=oneshot
User=postgres
ExecStart=/opt/neve/code/serveur/copie.sh
Nice=10
S
cat > /etc/systemd/system/neve-copie.timer <<S
[Unit]
Description=Névé : copie de la base chaque nuit
[Timer]
OnCalendar=*-*-* 02:20
RandomizedDelaySec=15min
Persistent=true
[Install]
WantedBy=timers.target
S
systemctl daemon-reload; systemctl enable -q neve-comptes neve-copie.timer; systemctl restart neve-comptes; systemctl start neve-copie.timer
for k in $(seq 20); do curl -fsS http://127.0.0.1:8789/v1/compte/sante >/dev/null 2>&1 && break; sleep 1; [ "$k" = 20 ] && { journalctl -u neve-comptes -n 30 --no-pager; exit 1; }; done
systemctl start neve-copie.service
dit "Comptes en marche"
grep -q '^NEVE_SMTP=.' $F || echo "Il reste à remplir la boîte d'envoi dans $F (sudo nano $F), puis : sudo systemctl restart neve-comptes"
echo "Les copies de nuit restent sur ce serveur, dans /var/backups/neve : garde-en aussi une ailleurs (voir LISEZMOI)."
