#!/usr/bin/env bash
# Installation sur le serveur du portfolio (Node.js, Caddy et pare-feu y sont déjà en place).
# Usage : sudo bash setup.sh gym.mon-domaine.com
# Relançable : chaque étape vérifie ce qui existe déjà.
set -euo pipefail

domain="${1:-}"
repository="${REPOSITORY:-https://github.com/CldCharles/spotter.git}"
if [[ ! "$domain" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]]; then echo "Usage : sudo bash setup.sh gym.mon-domaine.com" >&2; exit 1; fi
if [[ $EUID -ne 0 ]]; then echo "Lancer avec sudo." >&2; exit 1; fi
if ! grep -q 'import /etc/caddy/sites/' /etc/caddy/Caddyfile; then
  echo "Le Caddyfile n'importe pas /etc/caddy/sites/ : mettre d'abord le portfolio à jour." >&2
  exit 1
fi

app=/opt/spotter/app

echo "== Utilisateur et dossiers (séparés du portfolio)"
id spotter >/dev/null 2>&1 || useradd --system --home-dir /opt/spotter --create-home --shell /usr/sbin/nologin spotter
install -d -o spotter -g spotter -m 750 /var/lib/spotter /var/backups/spotter
install -d -o root -g spotter -m 750 /etc/spotter

echo "== Code"
[[ -d "$app/.git" ]] || sudo -u spotter git clone "$repository" "$app"

echo "== Configuration"
if [[ ! -f /etc/spotter/spotter.env ]]; then
  sed "s/__DOMAIN__/$domain/g" "$app/deploy/spotter.env.example" > /etc/spotter/spotter.env
  chown root:spotter /etc/spotter/spotter.env
  chmod 640 /etc/spotter/spotter.env
fi

echo "== Compilation, services et HTTPS"
bash "$app/deploy/install.sh"

echo
echo "Créer le compte (saisie masquée) :"
echo "  sudo -u spotter bash -c 'set -a; . /etc/spotter/spotter.env; cd $app && npm run user:setup'"
