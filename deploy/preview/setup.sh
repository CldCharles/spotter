#!/usr/bin/env bash
# Installe la préproduction de Spotter, à côté de la production, sur le même serveur.
# Usage : sudo bash /opt/spotter/app/deploy/preview/setup.sh preview.gym.mon-domaine.com
# Relançable. Prérequis : la production installée (deploy/setup.sh) et le nom de domaine qui
# pointe vers le serveur.
set -euo pipefail
export LC_ALL=C

domain="${1:-}"
if [[ ! "$domain" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]]; then echo "Usage : sudo bash setup.sh preview.gym.mon-domaine.com" >&2; exit 1; fi
if [[ $EUID -ne 0 ]]; then echo "Lancer avec sudo." >&2; exit 1; fi
source_dir="$(cd "$(dirname "$0")" && pwd)"

echo "== Utilisateur et dossiers (séparés de la production)"
id spotter-preview >/dev/null 2>&1 || useradd --system --home-dir /opt/spotter-preview --create-home --shell /usr/sbin/nologin spotter-preview
install -d -o spotter-preview -g spotter-preview -m 750 /opt/spotter-preview /var/lib/spotter-preview
install -d -o root -g spotter-preview -m 750 /etc/spotter-preview

echo "== Configuration"
if [[ ! -f /etc/spotter-preview/preview.env ]]; then
  sed "s/__DOMAIN__/$domain/g" "$source_dir/preview.env.example" > /etc/spotter-preview/preview.env
  chown root:spotter-preview /etc/spotter-preview/preview.env
  chmod 640 /etc/spotter-preview/preview.env
fi
install -m 644 "$source_dir/spotter-preview.service" /etc/systemd/system/
install -d -o root -g root -m 755 /usr/local/lib/spotter
install -o root -g root -m 755 "$source_dir/deploy.sh" /usr/local/lib/spotter/preview-deploy.sh
systemctl daemon-reload
systemctl enable --quiet spotter-preview

echo "== Site Caddy"
site=/etc/caddy/sites/spotter-preview.caddy
sed "s/__DOMAIN__/$domain/g" "$source_dir/site.caddy" > "$site.new"
if ! cmp -s "$site.new" "$site" 2>/dev/null; then
  [[ -f "$site" ]] && mv "$site" "$site.old"
  mv "$site.new" "$site"
  if ! /usr/local/bin/caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null; then
    if [[ -f "$site.old" ]]; then mv "$site.old" "$site"; else rm -f "$site"; fi
    echo "Configuration Caddy refusée : site de préproduction non modifié." >&2
    exit 1
  fi
  rm -f "$site.old"
  systemctl restart caddy
else
  rm -f "$site.new"
fi

echo "== Compte de préproduction, puis première mise en ligne (main)"
if [[ -f /etc/spotter-preview/owner.json ]]; then
  /usr/local/lib/spotter/preview-deploy.sh main
else
  bash "$source_dir/owner.sh"
fi
