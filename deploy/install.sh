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

# Garde de la clé SSH de tri des signalements : une copie appartenant à root, hors du dossier
# de l'app (modifiable par spotter) et lisible par spotter-tickets.
install -d -o root -g root -m 755 /usr/local/lib/spotter
install -o root -g root -m 755 "$app/deploy/tickets-gate.sh" /usr/local/lib/spotter/tickets-gate.sh

# Site Caddy : redémarrer Caddy coupe aussi le portfolio une seconde, donc seulement si le
# bloc de site a changé. Le nouveau fichier est validé avant de remplacer l'ancien.
domain="$(sed -n 's#^PUBLIC_ORIGIN=https://##p' /etc/spotter/spotter.env)"
site=/etc/caddy/sites/spotter.caddy
install -d /etc/caddy/sites
sed "s/__DOMAIN__/$domain/g" "$app/deploy/site.caddy" > "$site.new"
if cmp -s "$site.new" "$site"; then
  rm -f "$site.new"
else
  [[ -f "$site" ]] && mv "$site" "$site.old"
  mv "$site.new" "$site"
  if ! /usr/local/bin/caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null; then
    if [[ -f "$site.old" ]]; then mv "$site.old" "$site"; else rm -f "$site"; fi
    echo "Configuration Caddy refusée : site Spotter non modifié." >&2
    exit 1
  fi
  rm -f "$site.old"
  # admin off dans le Caddyfile du portfolio : un changement demande un redémarrage.
  systemctl restart caddy
fi

systemctl restart spotter
for attempt in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3010/api/health >/dev/null; then echo "Spotter en ligne : https://$domain"; exit 0; fi
  sleep 1
done
echo "Spotter ne répond pas : journalctl -u spotter -n 50" >&2
exit 1
