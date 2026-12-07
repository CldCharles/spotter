#!/usr/bin/env bash
# Commande forcée de la clé SSH de la tâche de construction (docs/feedback-system.md, phase 2).
#
# install.sh en installe une copie appartenant à root : /usr/local/lib/spotter/build-gate.sh.
# authorized_keys de l'utilisateur spotter-build :
#   restrict,command="/usr/local/lib/spotter/build-gate.sh" ssh-ed25519 …
#
# Seules trois commandes passent, mot pour mot :
# - « specs » : les spécifications validées par le propriétaire (lecture seule) ;
# - « built » : la branche et la demande de fusion d'un ticket construit (JSON sur l'entrée standard) ;
# - « preview build/<nom> » : met cette branche en préproduction (données fictives, isolée de la production).
# Tout le reste est refusé. La tâche ne peut ni lire les textes des utilisateurs, ni toucher à la production.
set -euo pipefail
export PATH=/usr/bin:/bin LC_ALL=C

readonly CLI=/opt/spotter/app/dist/server/tickets/cli.js
readonly DATABASE=/var/lib/spotter/spotter.sqlite
readonly PREVIEW=/usr/local/lib/spotter/preview-deploy.sh

command="${SSH_ORIGINAL_COMMAND:-}"
case "$command" in
  specs) exec /usr/bin/sudo -n -u spotter /usr/bin/node "$CLI" specs "$DATABASE" ;;
  built) exec /usr/bin/sudo -n -u spotter /usr/bin/node "$CLI" built "$DATABASE" ;;
esac
if [[ "$command" =~ ^preview\ (build/[a-z0-9][a-z0-9-]{0,59})$ ]]; then
  exec /usr/bin/sudo -n "$PREVIEW" "${BASH_REMATCH[1]}"
fi
echo "Commande refusée : seules « specs », « built » et « preview build/<nom> » sont permises." >&2
exit 2
