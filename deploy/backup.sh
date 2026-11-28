#!/usr/bin/env bash
# Sauvegarde cohérente de la base (commande .backup de SQLite, sûre pendant que
# l'app tourne), compressée, conservée 14 jours.
set -euo pipefail
umask 077
database=/var/lib/spotter/spotter.sqlite
destination=/var/backups/spotter
file="$destination/spotter-$(date +%F).sqlite"
[[ -f "$database" ]] || exit 0
sqlite3 "$database" ".backup '$file'"
gzip -f "$file"
find "$destination" -name 'spotter-*.sqlite.gz' -mtime +13 -delete
