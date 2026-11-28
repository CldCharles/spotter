#!/usr/bin/env bash
# Étapes communes à setup.sh et update.sh : compilation, services, site Caddy.
# À lancer avec sudo, une fois le code à jour dans /opt/spotter/app.
set -euo pipefail
app=/opt/spotter/app

sudo -u spotter bash -c "cd '$app' && npm ci && npm run build"

install -m 644 "$app/deploy/spotter.service" "$app/deploy/spotter-backup.service" "$app/deploy/spotter-backup.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --quiet spotter spotter-backup.timer
systemctl start spotter-backup.timer

# Site Caddy : écrit à côté de l'actuel, validé, puis seulement mis en place.
domain="$(sed -n 's#^PUBLIC_ORIGIN=https://##p' /etc/spotter/spotter.env)"
install -d /etc/caddy/sites
sed "s/__DOMAIN__/$domain/g" "$app/deploy/site.caddy" > /etc/caddy/sites/spotter.caddy.new
mv /etc/caddy/sites/spotter.caddy /etc/caddy/sites/spotter.caddy.old 2>/dev/null || true
mv /etc/caddy/sites/spotter.caddy.new /etc/caddy/sites/spotter.caddy
if ! /usr/local/bin/caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null; then
  mv /etc/caddy/sites/spotter.caddy.old /etc/caddy/sites/spotter.caddy 2>/dev/null || rm -f /etc/caddy/sites/spotter.caddy
  echo "Configuration Caddy refusée : site Spotter non modifié." >&2
  exit 1
fi
rm -f /etc/caddy/sites/spotter.caddy.old
# admin off dans le Caddyfile du portfolio : un changement demande un redémarrage.
systemctl restart caddy

systemctl restart spotter
for attempt in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3010/api/health >/dev/null; then echo "Spotter en ligne : https://$domain"; exit 0; fi
  sleep 1
done
echo "Spotter ne répond pas : journalctl -u spotter -n 50" >&2
exit 1
