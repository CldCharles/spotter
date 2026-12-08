# Spotter

Carnet d’entraînement pour la salle **Gymbox Sinchon 1** (Séoul), pensé pour le téléphone :
on prépare ses séances types, on note chaque série pendant l’entraînement, et l’app propose
la charge et les répétitions de la prochaine fois.

- **Programmes** : séances types construites avec les machines réellement présentes dans la salle.
- **Séance** : un seul écran vertical. L’exercice en cours est ouvert, une touche valide la série
  et lance le repos. La charge et les répétitions de la dernière fois sont affichées.
- **Progression** : suggestion par « double progression » (voir plus bas).
- **Exercice alternatif** : machine prise ou absente ? Sur chaque exercice (en séance tant qu’aucune
  série n’est validée, et dans l’éditeur de programme), l’app recommande deux exercices au plus : même
  schéma de mouvement d’abord, sinon même groupe musculaire, parmi le catalogue de ta salle et tes
  exercices, sans ceux déjà prévus ; la liste complète reste à une touche. En séance, on remplace pour aujourd’hui ou aussi dans le programme.
  Règles simples, sans IA (`src/web/exercises/alternatives.ts`).
- **Calendrier** en page d’accueil : jours d’entraînement du mois, détail des séances d’un jour.
- **Stats** : séances par semaine, courbe de progression par exercice (1RM estimé), records.
- **Corps** : taille et date de naissance, mesures datées (poids, masse grasse, tour de taille),
  IMC et courbe du poids.
- **Minuteur de repos** : bip et vibration (Android) à la fin. L’écran reste allumé pendant la
  séance ; si le téléphone se verrouille quand même, le temps restant est juste au retour.
- **Hors ligne** : la séance en cours est gardée sur le téléphone. Une séance terminée sans réseau
  est envoyée dès le retour de la connexion.
- **Import depuis Strong** (« Mon compte → Importer depuis Strong ») : historique, calendrier, stats
  et programmes recréés à partir d’un export CSV de l’app Strong. Le fichier est lu dans le
  navigateur ; les exercices sont reconnus grâce à leurs noms Strong dans le catalogue, les autres
  deviennent des exercices personnels. Réimporter le même fichier ne crée pas de doublons.
- **Signalements et idées** (« Mon compte → Signaler », ou « Un bug ? Une idée ? » en bas de l’accueil) :
  le texte et un contexte technique affiché avant l’envoi. Chacun suit ses signalements (Reçu, En étude,
  Accepté, Livré, Pas retenu). Une tâche planifiée Claude Code les trie une fois par jour ; le propriétaire
  décide dans la file de revue (`/revue`). Voir [docs/feedback-system.md](docs/feedback-system.md).
- **Installable** sur l’écran d’accueil (PWA).
- **Mode démo** sans compte (« Essayer la démo » sur l’écran de connexion), avec des données fictives.

## Architecture

```
src/
  shared/      Code commun au serveur et à l’app
    catalog.ts       Catalogue : exercices génériques (avec leurs noms Strong) et machines
                     de Gymbox Sinchon 1 ; schéma de mouvement de chaque exercice
    schemas.ts       Schémas Zod : la forme des données, validée par le serveur
    tickets.ts       Signalements : schémas, fiche de tri, priorité calculée par le code
    progression.ts   Règle de progression (fonction pure)
    stats.ts         Statistiques : 1RM estimé, records, séances par semaine, IMC, âge
  server/      API Express + SQLite
    auth/            Compte unique, sessions, protection CSRF
    training/        Programmes et séances (repository + routes)
    body/            Profil et mesures corporelles
    tickets/         Signalements, file de revue (propriétaire), commandes export / apply du tri
    app.ts           Assemblage : sécurité, routes, fichiers de l’app
  web/         App React
    auth/            AuthContext : qui est connecté
    workout/         WorkoutContext (séance en cours) et RestTimerContext (repos)
    programs/        Liste et éditeur de programmes
    calendar/        Calendrier des séances et détail d’un jour
    stats/           Statistiques
    body/            Profil et mesures corporelles
    home/            Accueil : calendrier et lancement d’une séance
    feedback/        Signaler un bug ou une idée, suivre ses signalements
    review/          File de revue du propriétaire
    i18n/            Langues (français, anglais, coréen, thaï) : un dictionnaire typé par langue,
                     le français sert de référence et de repli ; dates et nombres par Intl
    components/      Composants d’interface partagés
```

Les noms génériques des exercices sont traduits par leur id ; les machines gardent le nom de leur fabricant, et les noms écrits par l’utilisateur restent tels quels. Le serveur ne renvoie que des codes d’erreur, traduits par l’app.

L’état partagé passe par trois contextes React, chacun avec une seule responsabilité :

| Contexte | Rôle |
| --- | --- |
| `AuthContext` | Demande au serveur qui est connecté ; connexion et déconnexion. |
| `WorkoutContext` | La séance en cours (reducer pur dans `activeWorkout.ts`), sauvegardée sur le téléphone après chaque série, et la file d’envoi des séances terminées. |
| `RestTimerContext` | Le repos entre deux séries. Il garde l’heure de fin, pas un compte à rebours, donc reste juste après un verrouillage ou un rechargement. Deux contextes : les actions (stables) et l’heure de fin, pour que seule la barre du minuteur se redessine chaque seconde. |

### Mode démo

Un invité essaie l’app sans compte, et **sans jamais atteindre le serveur** :

- `api` (`src/web/lib/api.ts`) est une façade : chaque appel part vers le serveur, ou vers
  `demoApi` (`src/web/demo/demoApi.ts`) en mode démo. Les écrans ne savent pas lequel répond.
- `demoApi` a les mêmes fonctions et la même validation (schémas Zod partagés) que le serveur,
  mais garde les données dans l’onglet (`sessionStorage`), à partir de données fictives
  générées autour de la date du jour (`demoData.ts`).
- Les données gardées sur le téléphone passent aussi dans `sessionStorage` : celles d’un invité
  ne se mélangent jamais aux tiennes. Quitter la démo ou fermer l’onglet efface tout.

Le reste (programmes, séances, mesures) est chargé par chaque écran avec `useResource`. Les programmes
sont aussi gardés sur le téléphone, pour lancer une séance sans réseau.

### Progression

Pour chaque exercice, une fourchette de répétitions (par exemple 8 à 12) :

1. tant que toutes les séries n’atteignent pas le haut de la fourchette, même charge et une
   répétition de plus ;
2. quand toutes les séries prévues l’atteignent, la charge augmente d’un cran (5 kg sur machine
   ou barre, 2 kg en haltères) et on repart du bas de la fourchette ;
3. après une séance difficile (sous le bas de la fourchette), même charge.

Les séries d’échauffement, plus légères, sont ignorées.

### Comptes et invitations

- Le compte **propriétaire** est créé en ligne de commande (`npm run user:setup`).
- Les autres rejoignent l’app **sur invitation** : le propriétaire crée un code à usage unique
  dans « Mon compte » et l’envoie (lien `/inscription?code=…`). Le nombre de comptes est plafonné
  (`MAX_USERS`, 20 par défaut) et la page d’inscription affiche les places restantes.
- Chaque programme, séance et mesure appartient à un utilisateur. Toutes les requêtes sont
  limitées à l’utilisateur connecté. Un identifiant appartenant à un autre utilisateur donne
  une erreur 404 : la ligne n’est ni lue, ni écrasée, ni supprimée (`test/accounts.test.ts`).
- Sur le téléphone, les données locales sont rangées par utilisateur (`spotter.u3.outbox`…) :
  sur un téléphone partagé, une séance n’est jamais envoyée avec la session d’un autre.
- « Mon compte » : changer de mot de passe (les autres appareils sont déconnectés), supprimer
  son compte (toutes les données partent avec, par les clés étrangères de la base). Le compte
  propriétaire ne peut pas être supprimé.
- Notice de confidentialité (`/confidentialite`), acceptée à l’inscription.

### Connexion avec Google

- Facultative : active seulement si `GOOGLE_CLIENT_ID` et `GOOGLE_CLIENT_SECRET` sont définis
  (`/etc/spotter/spotter.env`). Le mot de passe reste possible.
- « Continuer avec Google » ne connecte qu’un compte **déjà relié** à Google (« Mon compte → Relier
  mon compte Google »). Créer un compte demande toujours un code d’invitation ; on choisit alors
  Google ou un mot de passe. Un compte créé avec Google n’a pas de mot de passe : il ne peut pas
  délier Google, et sa suppression se confirme en repassant par Google (valable 10 minutes).
  Relier Google demande le mot de passe actuel, et un compte déjà relié doit d’abord délier ;
  délier déconnecte les autres appareils. Retirer la configuration Google bloque les comptes
  sans mot de passe : la laisser en place tant qu’il en existe.
- Parcours « code d’autorisation » fait par le serveur (`src/server/auth/google.ts`) : `state`
  à usage unique lié au navigateur par un cookie `HttpOnly` de 10 minutes, PKCE, `nonce`. Le jeton
  d’identité est obtenu directement auprès de Google en HTTPS ; audience, émetteur, expiration et
  `nonce` sont vérifiés. Seuls les scopes `openid email` : le compte est relié par l’identifiant
  Google (`sub`), l’adresse sert seulement à l’affichage. Les échecs comptent dans les limites de
  tentatives (`test/google.test.ts`).

### Sécurité

- Mots de passe hachés avec scrypt, codes d’invitation stockés sous forme d’empreinte.
- Session dans un cookie `HttpOnly`, `Secure`, `SameSite=Strict`. La base ne garde que
  l’empreinte SHA-256 du jeton.
- Écritures refusées si l’en-tête `Origin` n’est pas celui du site (CSRF).
- Connexions et inscriptions vérifiées une par une (scrypt utilise 32 Mo) ; 10 échecs en 15 minutes
  par adresse, 50 au total : blocage temporaire. Un mauvais code d’invitation compte comme un échec.
- Toute écriture est validée par les schémas Zod (champs inconnus refusés, exercices du catalogue
  uniquement).
- En-têtes de sécurité (CSP stricte, HSTS) avec Helmet.

## Développement

```sh
npm install
npm run user:setup   # crée le compte dans data/spotter.sqlite
npm run dev          # app sur http://localhost:5180, API sur le port 3010
```

```sh
npm test             # tests (Vitest)
npm run typecheck
npm run build        # dist/web (app) et dist/server (API)
```

## Production

Spotter tourne sur le même serveur que le portfolio, avec son propre utilisateur système, sa
propre base et une limite de mémoire. Caddy sert `https://gym.joglapv.com` vers le port 3010.

- Première installation : `sudo bash deploy/setup.sh gym.joglapv.com`
- Mise à jour : `sudo bash /opt/spotter/app/deploy/update.sh`
- Sauvegarde quotidienne de la base dans `/var/backups/spotter` (14 jours).
- Tri des signalements : l’utilisateur système `spotter-tickets` n’a qu’une clé SSH à commande forcée
  (`deploy/tickets-gate.sh`), qui ne lance que `export` ou `apply` en tant que `spotter` (règle
  sudoers limitée à ces deux commandes exactes).
- Prérequis installés par le portfolio : Node.js 22, Caddy, `sqlite3` (sauvegardes) et le
  Caddyfile qui importe `/etc/caddy/sites/*.caddy`.
- Pendant une mise à jour (quelques secondes de compilation), une page ouverte dans un
  navigateur peut échouer ; l’app installée sur le téléphone n’est pas touchée, elle est en cache.

## Source des machines

Liste des machines tirée du moteur de recherche public de Gymbox (`gymboxx.com/machine`),
en novembre 2026. Les photos sont affichées directement depuis les serveurs de Gymbox
(`src/shared/machine-images.ts`) : aucune copie n’est stockée dans ce dépôt ni sur notre serveur.
La politique de sécurité (CSP) n’autorise les images que depuis ce site et ces deux adresses.
Si une image ne charge plus, l’exercice s’affiche simplement sans photo.
