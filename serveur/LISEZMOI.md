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

## Position en direct

`direct.py` (service `neve-direct`) relaie la position partagée avec un proche. Le téléphone chiffre chaque point ; la clé est dans le lien, après le `#`, et n'arrive jamais au serveur. Points gardés en mémoire seulement, effacés 12 h après le dernier et 1 h après la fin de la sortie ; un redémarrage du serveur coupe les suivis en cours.

Pour l'ouvrir : lancer `installe.sh`, puis écrire l'adresse `https://…` dans `SERVEUR` à deux endroits du dépôt de l'appli, `web/direct.js` et `site/d.html`. Tant qu'elle est vide, le bouton n'apparaît pas.

## Comptes

`comptes.py` (service `neve-comptes`) : inscription et connexion par adresse et mot de passe, données de chacun dans PostgreSQL. L'en-tête du fichier décrit l'API, `comptes.sql` les tables.

1. Après `installe.sh`, lancer `sudo ./serveur/installe-comptes.sh`.
2. Remplir la boîte d'envoi des codes dans `/etc/neve/comptes.env`, puis `sudo systemctl restart neve-comptes`. Mettre aussi SPF et DKIM dans la zone DNS, sinon les codes finissent dans les indésirables.
3. Écrire l'adresse `https://…` dans `SERVEUR`, au début de `web/compte.js` du dépôt de l'appli. Tant qu'elle est vide, rien n'apparaît.

| À savoir | |
|---|---|
| Mot de passe | Empreinte argon2id. Personne ne peut le relire, pas même sur le serveur |
| Jetons et codes | Empreinte seulement. Code valable 15 minutes, cinq essais. Appareil déconnecté après 180 jours sans servir |
| Données | Un objet par tracé, sortie ou photo, compressé par l'appli. Le programme ne les ouvre pas, mais **elles ne sont pas chiffrées dans la base** : qui administre le serveur pourrait les lire |
| Place | 500 Mo par compte, colonne `quota` |
| Copies | Chaque nuit dans `/var/backups/neve`, sept gardées. **Elles sont sur la même machine** : en envoyer une ailleurs, chiffrée |
| Restaurer | `sudo -u postgres createdb -O neve-comptes retour && sudo -u postgres pg_restore -d retour /var/backups/neve/neve-AAAA-MM-JJ.dump` |
| Essais | `python3 essais/comptes.py` (PostgreSQL local jetable) |

Un compte supprimé disparaît tout de suite de la base, et des copies au bout de sept jours.
