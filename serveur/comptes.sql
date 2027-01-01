-- Comptes de Névé. Rejoué à chaque démarrage : chaque ligne doit pouvoir l'être sans risque.
create table if not exists comptes (
  id       uuid primary key default gen_random_uuid(),
  mail     text not null unique check (mail = lower(mail) and length(mail) <= 254),
  mdp      text not null,                                 -- empreinte argon2id, jamais le mot de passe
  confirme timestamptz,                                   -- vide tant que le code reçu par courriel n'a pas été saisi
  langue   text not null default 'fr',
  cree     timestamptz not null default now(),
  rev      bigint not null default 0,                     -- augmente de 1 à chaque écriture du compte
  octets   bigint not null default 0,
  quota    bigint not null default 500000000              -- 500 Mo
);
-- une ligne par appareil connecté ; seule l'empreinte du jeton est gardée
create table if not exists sessions (
  jeton    bytea primary key,
  compte   uuid not null references comptes on delete cascade,
  appareil text not null default '',
  cree     timestamptz not null default now(),
  vu       timestamptz not null default now()
);
create index if not exists sessions_compte on sessions (compte);
-- codes à six chiffres envoyés par courriel, sous forme d'empreinte
create table if not exists codes (
  compte   uuid not null references comptes on delete cascade,
  usage    text not null check (usage in ('confirme', 'mdp')),
  code     bytea not null,
  expire   timestamptz not null,
  essais   int not null default 0,
  primary key (compte, usage)
);
-- un objet par tracé, sortie ou photo, tel que l'appli l'envoie : du JSON compressé, que le serveur n'ouvre jamais
create table if not exists objets (
  compte   uuid not null references comptes on delete cascade,
  nom      text not null check (length(nom) <= 200),
  rev      bigint not null,
  maj      bigint not null,                               -- heure du changement sur l'appareil, en millisecondes
  ote      boolean not null default false,                -- supprimé : la ligne reste, pour prévenir les autres appareils
  taille   int not null default 0,
  contenu  bytea,
  primary key (compte, nom)
);
alter table objets alter column contenu set storage external;  -- déjà compressé
create unique index if not exists objets_rev on objets (compte, rev);
