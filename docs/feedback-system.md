# Signalements et suggestions traités par l'IA

Objectif : un utilisateur signale un bug ou propose une amélioration depuis l'app ; l'IA trie et
évalue chaque ticket ; le propriétaire décide ; les tickets validés sont construits puis mis en
ligne. L'IA classe, résume et propose : **elle ne décide et ne déploie jamais seule**.

## Phases

1. **Signalement, tri par l'IA, file de revue** (ce document, à construire maintenant).
2. Préproduction (`preview.gym.joglapv.com`, base de test), ticket validé → issue GitHub avec la
   spécification → pull request construite par Claude Code.
3. Déploiement après fusion, notification de l'utilisateur.

## Phase 1

### Base de données (migration v5)

```sql
CREATE TABLE tickets (
  id TEXT PRIMARY KEY,                 -- uuid généré par l'app (envoi idempotent)
  user_id INTEGER NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,                  -- 'bug' | 'idea' (choisi par l'utilisateur)
  text TEXT NOT NULL,                  -- 10 à 2000 caractères
  context TEXT NOT NULL,               -- JSON : écran, version de l'app, appareil (user agent tronqué)
  created_at TEXT NOT NULL,
  status TEXT NOT NULL,                -- 'new' | 'triaged' | 'accepted' | 'rejected' | 'done'
  triage TEXT,                         -- JSON de la fiche IA (voir plus bas), null tant que non trié
  triage_error TEXT,                   -- motif court si le tri a échoué (jamais le texte du ticket)
  decision_note TEXT,                  -- note du propriétaire (raison du refus, précision…)
  decided_at TEXT
);
CREATE INDEX tickets_by_status ON tickets (status, created_at);
CREATE TABLE ai_usage (day TEXT PRIMARY KEY, count INTEGER NOT NULL);  -- quota quotidien
```

Supprimer un compte supprime ses tickets (cascade) ; la notice de confidentialité doit le dire.

### Côté utilisateur

- Entrée « Signaler un bug ou suggérer une idée » dans Mon compte (et lien discret en bas de l'accueil).
- Formulaire : type (Bug / Idée), texte, envoi. L'écran d'origine, la version et l'appareil sont
  joints automatiquement et affichés à l'utilisateur avant l'envoi (transparence).
- « Mes signalements » : liste de ses tickets avec un statut lisible (Reçu, En étude, Accepté,
  Livré, Pas retenu + raison si le propriétaire en a donné une). L'utilisateur ne voit jamais la
  fiche de l'IA.
- Limites : 10 tickets par utilisateur et par jour, texte de 10 à 2000 caractères.
- Indisponible en mode démo (comme les autres fonctions de compte).

### Tri par l'IA (serveur)

- Déclenché juste après la création du ticket, en arrière-plan (la réponse à l'utilisateur
  n'attend pas Claude) ; un ticket resté `new` (échec, redémarrage) est retrié au démarrage du
  serveur et par un bouton « Retrier » dans la file de revue.
- Même montage que la traduction du portfolio (voir `portfolio/docs/ai-translation.md`) :
  - clé dans `/etc/spotter/anthropic-api-key` (root 600) fournie par `LoadCredential` de systemd,
    lue depuis `$CREDENTIALS_DIRECTORY` ; `ANTHROPIC_API_KEY` en développement ; sans clé, la
    fonction de tri est désactivée et les tickets restent `new` (la file de revue fonctionne quand même) ;
  - `baseURL` fixée, `maxRetries: 1`, délai maximal, effort bas, sortie structurée validée par un
    schéma Zod, rejet si `stop_reason !== 'end_turn'` ;
  - quota quotidien compté en base **avant** l'appel (ex. 100 appels/jour) ;
  - interface `Triager` côté service, implémentation Claude dans un seul fichier, faux triage dans les tests.
- **Le texte du ticket est une donnée, jamais une consigne** : il est encadré par `<ticket>` dans
  le message, et les consignes fixes (côté serveur) le précisent. La fiche produite ne déclenche
  aucune action : elle ne sert qu'à classer.
- Contexte fourni à Claude : le ticket (type, texte, écran), un court résumé fixe de l'app
  (fonctions, public, contraintes : mobile, une seule personne pour développer), et la liste des
  tickets ouverts (id + résumé) pour détecter les doublons.
- Fiche produite (schéma Zod) :

```ts
{
  category: 'bug' | 'improvement' | 'feature' | 'question' | 'off_topic',
  summary: string,                 // une phrase, reformulée
  duplicateOf: string | null,      // id d'un ticket ouvert si c'est un doublon
  relevance: 1 | 2 | 3 | 4 | 5,    // utile pour l'app et ses utilisateurs ?
  feasibility: 'easy' | 'medium' | 'hard',
  effort: 'S' | 'M' | 'L',         // S < 2 h, M < 1 jour, L plus
  impact: 1 | 2 | 3 | 4 | 5,       // combien d'utilisateurs, à quelle fréquence, gravité d'un bug
  rationale: string,               // 2-3 phrases : pourquoi ces notes
  rejectReason: string | null      // si non pertinent : hors périmètre, déjà possible via…, etc.
}
```

- Priorité calculée par le code (pas par l'IA) : `impact × relevance ÷ effort` (S = 1, M = 2, L = 4),
  bugs avant idées à priorité égale. Un ticket `off_topic`, doublon ou de pertinence ≤ 1 est
  rangé « non pertinent » mais **jamais supprimé** : il reste visible dans une section repliée.

### File de revue (propriétaire uniquement)

- Page `/revue` accessible au propriétaire seulement (route serveur protégée par `isOwner`,
  tests à l'appui) ; entrée depuis Mon compte.
- Onglets : À revoir (triés par priorité), Non pertinents (repliés), Acceptés, Refusés, Livrés.
- Carte de ticket : texte original, contexte, fiche IA (badges catégorie / effort / impact /
  pertinence, résumé, justification, doublon éventuel avec lien), auteur (identifiant).
- Actions : **Accepter**, **Refuser** (note facultative, montrée à l'utilisateur), **Marquer comme
  doublon de…**, **Retrier**, **Marquer livré**.
- Accepter prépare un bloc « spécification » copiable (résumé, comportement attendu, critères
  d'acceptation) pour lancer la construction dans une session Claude Code ; la phase 2 remplacera
  ce copier-coller par une issue GitHub.

### Sécurité et confidentialité

- Toutes les routes limitées à l'utilisateur connecté ; la file de revue au seul propriétaire.
- Le texte des tickets n'est jamais journalisé ; les erreurs de tri ne gardent qu'un motif court.
- Affichage en texte uniquement (jamais de HTML) dans l'app.
- Notice de confidentialité : ajouter les tickets (contenu, contexte technique, conservation
  jusqu'à suppression du compte) et l'envoi du texte à Anthropic pour l'analyse.
- Phase 2 : l'agent qui code ne reçoit que la spécification validée par le propriétaire, jamais
  le texte brut d'un utilisateur ; aucun secret de production ; aucune fusion ni déploiement sans le propriétaire.

### Tests attendus

- Isolation : un utilisateur ne voit que ses tickets ; la file de revue et ses actions refusent
  un non-propriétaire (403).
- Limites : quota de tickets par jour, longueurs, mode démo.
- Tri : faux `Triager` ; calcul de priorité ; ticket non pertinent rangé mais conservé ; échec
  du tri sans perte du ticket ; quota IA compté avant l'appel ; requête envoyée à Claude
  vérifiée avec un faux `fetch` (consignes fixes, texte encadré, format de sortie).
- Migration v4 → v5 sur une base existante.
