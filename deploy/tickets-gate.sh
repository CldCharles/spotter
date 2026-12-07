#!/usr/bin/env bash
# Commande forcée de la clé SSH de tri des signalements (docs/feedback-system.md).
#
# install.sh en installe une copie appartenant à root : /usr/local/lib/spotter/tickets-gate.sh.
# authorized_keys de l'utilisateur spotter-tickets :
#   restrict,command="/usr/local/lib/spotter/tickets-gate.sh" ssh-ed25519 …
#
# Quelle que soit la commande demandée, sshd lance ce script ; il n'accepte que « export » et
# « apply », mot pour mot, et les exécute en tant que spotter (règle sudoers limitée à ces deux
# commandes). Tout le reste est refusé : même détournée, la session de tri ne peut rien faire
# d'autre sur le serveur.
set -euo pipefail
export PATH=/usr/bin:/bin LC_ALL=C

readonly CLI=/opt/spotter/app/dist/server/tickets/cli.js
readonly DATABASE=/var/lib/spotter/spotter.sqlite

case "${SSH_ORIGINAL_COMMAND:-}" in
  export) exec /usr/bin/sudo -n -u spotter /usr/bin/node "$CLI" export "$DATABASE" ;;
  apply) exec /usr/bin/sudo -n -u spotter /usr/bin/node "$CLI" apply "$DATABASE" ;;
  *)
    echo "Commande refusée : seules « export » et « apply » sont permises." >&2
    exit 2
    ;;
esac
