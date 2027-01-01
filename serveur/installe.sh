#!/bin/bash
# Installe le serveur météo de Névé sur un Ubuntu 24.04 neuf. Peut être relancé sans risque : il met alors à jour.
# Usage : sudo ./installe.sh meteo.mondomaine.fr
set -euo pipefail
NOM=${1:-}; [[ $NOM =~ ^[a-z0-9.-]+$ ]] || { echo "Usage : sudo $0 meteo.mondomaine.fr"; exit 1; }
[ "$(id -u)" = 0 ] || { echo "À lancer avec sudo."; exit 1; }
SRC=$(cd "$(dirname "$0")/.." && pwd); export DEBIAN_FRONTEND=noninteractive
dit() { echo; echo "== $*"; }

dit "Logiciels"
apt-get update -qq
apt-get install -y -qq python3-venv curl gnupg ufw fail2ban unattended-upgrades debian-keyring debian-archive-keyring apt-transport-https >/dev/null
if [ ! -f /etc/apt/sources.list.d/caddy-stable.list ]; then
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -fsSL https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
  chmod 644 /usr/share/keyrings/caddy-stable-archive-keyring.gpg /etc/apt/sources.list.d/caddy-stable.list; apt-get update -qq
fi
apt-get install -y -qq caddy >/dev/null

dit "Programme météo"
id neve >/dev/null 2>&1 || useradd --system --home /srv/neve --shell /usr/sbin/nologin neve
install -d -m 755 /opt/neve /opt/neve/code; install -d -m 755 -o neve -g neve /srv/neve /srv/neve/cartes
rm -rf /opt/neve/code/meteo /opt/neve/code/serveur; cp -r "$SRC/meteo" "$SRC/serveur" /opt/neve/code/; chown -R root:root /opt/neve/code; chmod -R u=rwX,go=rX /opt/neve/code; chmod 755 /opt/neve/code/serveur/*.sh
[ -x /opt/neve/python/bin/python ] || python3 -m venv /opt/neve/python
/opt/neve/python/bin/pip install -q "omfiles==1.2.0" fsspec requests numpy scipy opencv-python-headless

PROTEGE="User=neve
Group=neve
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes"
cat > /etc/systemd/system/neve-meteo.service <<U
[Unit]
Description=Névé : prépare les cartes météo
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
$PROTEGE
ReadWritePaths=/srv/neve/cartes
ExecStart=/opt/neve/code/serveur/prepare.sh
TimeoutStartSec=20min
MemoryMax=3G
Nice=10
U
cat > /etc/systemd/system/neve-meteo.timer <<U
[Unit]
Description=Névé : cherche de nouveaux calculs toutes les 10 minutes
[Timer]
OnCalendar=*:0/10
RandomizedDelaySec=45
Persistent=true
[Install]
WantedBy=timers.target
U
cat > /etc/systemd/system/neve-api.service <<U
[Unit]
Description=Névé : API météo
After=network.target
[Service]
$PROTEGE
ExecStart=/opt/neve/python/bin/python /opt/neve/code/serveur/api.py
Restart=always
RestartSec=3
MemoryMax=600M
[Install]
WantedBy=multi-user.target
U
cat > /etc/systemd/system/neve-direct.service <<U
[Unit]
Description=Névé : position en direct (points chiffrés, en mémoire seulement)
After=network.target
[Service]
$PROTEGE
ExecStart=/opt/neve/python/bin/python /opt/neve/code/serveur/direct.py
Restart=always
RestartSec=3
MemoryMax=900M
[Install]
WantedBy=multi-user.target
U

dit "Adresse web $NOM"
cat > /etc/caddy/Caddyfile <<U
$NOM {
	encode zstd gzip
	# les comptes répondent seulement à l'appli et au site : ils posent leur propre en-tête
	@public not path /v1/compte /v1/compte/* /v1/donnees /v1/donnee
	header @public Access-Control-Allow-Origin *
	header {
		X-Content-Type-Options nosniff
		Strict-Transport-Security max-age=31536000
		-Server
	}
	handle_path /v1/cartes/* {
		@cache path *.bin
		header @cache Cache-Control "public, max-age=86400, immutable"
		@index path /index.json
		header @index Cache-Control no-cache
		@cache_dossier path */.* /.*
		respond @cache_dossier 404
		root * /srv/neve/cartes
		file_server
	}
	handle /v1/direct/* {
		header Cache-Control no-store
		reverse_proxy 127.0.0.1:8788
	}
	@comptes path /v1/compte /v1/compte/* /v1/donnees /v1/donnee
	handle @comptes {
		request_body {
			max_size 4MB
		}
		reverse_proxy 127.0.0.1:8789
	}
	handle /v1/* {
		reverse_proxy 127.0.0.1:8787
	}
	handle {
		respond "Serveur meteo de Neve" 200
	}
}
U
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || { caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile; exit 1; }

# Caddy se relance seul après n'importe quelle panne, par exemple un port occupé au démarrage
install -d /etc/systemd/system/caddy.service.d
printf '[Unit]\nStartLimitIntervalSec=0\n[Service]\nRestart=always\nRestartSec=3\n' > /etc/systemd/system/caddy.service.d/neve.conf

dit "Protection"
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > /etc/apt/apt.conf.d/20auto-upgrades
printf 'Unattended-Upgrade::Automatic-Reboot "true";\nUnattended-Upgrade::Automatic-Reboot-Time "03:40";\n' > /etc/apt/apt.conf.d/52neve
# on garde ouvert le port SSH réellement utilisé, pour ne pas s'enfermer dehors
for p in $(sshd -T 2>/dev/null | awk '$1=="port"{print $2}' | sort -u) ${SSH_CONNECTION:+$(echo "$SSH_CONNECTION" | awk '{print $4}')} 22; do ufw allow "$p/tcp" >/dev/null; done
ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null; ufw --force enable >/dev/null
systemctl enable -q --now fail2ban

dit "Première préparation des cartes (quelques minutes)"
systemctl daemon-reload; systemctl enable -q neve-api neve-direct neve-meteo.timer; systemctl restart neve-api neve-direct
systemctl restart caddy || true
systemctl start neve-meteo.service || { journalctl -u neve-meteo -n 30 --no-pager; exit 1; }
systemctl start neve-meteo.timer
curl -fsS http://127.0.0.1:8787/v1/etat; echo
dit "Vérification de https://$NOM"
sans=""; [ "$NOM" = localhost ] && sans=-k
for k in $(seq 24); do
  if curl -fsS $sans --max-time 10 "https://$NOM/v1/etat" -o /dev/null 2>/tmp/neve-essai; then dit "Terminé. À ouvrir dans un navigateur : https://$NOM/v1/etat"; exit 0; fi
  sleep 5
done
echo "Le serveur tourne, mais https://$NOM ne répond pas encore : $(cat /tmp/neve-essai)"
echo "Adresse IPv4 de $NOM selon le DNS : $(getent ahostsv4 "$NOM" | awk 'NR==1{print $1}'). Adresses du serveur : $(hostname -I)"
echo "Si elles diffèrent, corrige l'entrée A du domaine, puis relance ce script. Dernières lignes du journal :"
journalctl -u caddy -n 15 --no-pager -o cat; exit 1
