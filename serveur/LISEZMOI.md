# Serveur météo de Névé

Prépare les cartes toutes les 10 minutes et répond à l'appli. Pour un Ubuntu 24.04 neuf (2 cœurs, 4 Go de mémoire).

1. Dans la zone DNS du domaine, créer une entrée `A` (par exemple `meteo`) vers l'adresse IPv4 du serveur.
2. Sur le serveur :

       git clone https://github.com/QuentinXq/Sentier.git
       cd Sentier && sudo ./serveur/installe.sh meteo.mondomaine.fr

Mise à jour : `cd Sentier && git pull && sudo ./serveur/installe.sh meteo.mondomaine.fr`

| Adresse | Réponse |
|---|---|
| `/v1/etat` | Fraîcheur de chaque modèle |
| `/v1/cartes/index.json` et `/v1/cartes/….bin` | Les cartes lues par l'appli |
| `/v1/point?lat=45.92&lon=6.87` | Valeurs heure par heure, modèle par modèle (options `heures`, `modele`) |

En cas de souci : `journalctl -u neve-meteo -n 50`, `journalctl -u neve-api -n 50`, `journalctl -u caddy -n 50`.
