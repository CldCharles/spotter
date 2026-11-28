#!/usr/bin/env bash
# Met en ligne la dernière version de main. À lancer avec sudo sur le serveur.
set -euo pipefail
app=/opt/spotter/app
if [[ -z "${UPDATE_PULLED:-}" ]]; then
  sudo -u spotter git -C "$app" pull --ff-only
  # bash continue de lire l'ancien fichier : relancer la version qui vient d'être récupérée.
  exec env UPDATE_PULLED=1 bash "$app/deploy/update.sh"
fi
bash "$app/deploy/install.sh"
