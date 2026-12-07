#!/usr/bin/env bash
# Met une branche en ligne sur la préproduction, avec une base de données fictives neuve.
# Usage (root) : preview-deploy.sh main | build/<nom>
#
# install.sh en installe une copie appartenant à root : /usr/local/lib/spotter/preview-deploy.sh.
# La tâche de construction l'appelle par sa clé SSH verrouillée (build-gate.sh) : le nom de
# branche est vérifié ici, avant tout.
#
# Le code de la branche n'est pas encore relu. Règles :
# - root ne manipule jamais de fichier dans les dossiers de spotter-preview (liens symboliques
#   piégés) : clonage, compilation, base et échange des dossiers se font en spotter-preview ;
# - tout ce code tourne dans des bacs à sable systemd : production, Caddy et métadonnées du
#   serveur inaccessibles, mémoire, processeur et durée limités ; seuls le clonage et
#   l'installation des paquets ont le réseau, la compilation et la base n'en ont pas ;
# - chaque mise en ligne repart d'un clone neuf et d'un HOME jetable : une branche ne laisse
#   rien (configuration git ou npm, crochets) à la suivante.
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin LC_ALL=C

if [[ $# -ne 1 || ! "$1" =~ ^(main|build/[a-z0-9][a-z0-9-]{0,59})$ ]]; then
  echo "Branche refusée : main ou build/<nom> (minuscules, chiffres, tirets)." >&2
  exit 2
fi
readonly ref="$1"
# Une connexion SSH coupée n'interrompt pas la mise en ligne au milieu de la bascule.
trap '' HUP
if [[ $EUID -ne 0 ]]; then echo "Lancer en root." >&2; exit 1; fi

readonly home=/opt/spotter-preview
readonly data=/var/lib/spotter-preview
readonly repository=https://github.com/CldCharles/spotter.git
# Compte de préproduction : identifiant et empreinte, choisis par le propriétaire (setup.sh).
readonly owner=/etc/spotter-preview/owner.json

# Une seule mise en ligne à la fois.
exec 9>/run/spotter-preview-deploy.lock
flock -n 9 || { echo "Une mise en ligne de la préproduction est déjà en cours." >&2; exit 1; }

# Le disque est partagé avec la production : refuser plutôt que de le remplir.
used_kb="$(du -sx "$home" "$data" 2>/dev/null | awk '{ total += $1 } END { print total + 0 }')"
free_kb="$(df --output=avail -k / | tail -1)"
if (( used_kb > 3 * 1024 * 1024 || free_kb < 3 * 1024 * 1024 )); then
  echo "Place disque insuffisante ou préproduction trop grosse : rien n'est fait." >&2
  exit 1
fi

# Propriétés communes : utilisateur spotter-preview, rien d'autre de visible ni d'atteignable.
readonly -a jail=(
  --quiet --wait --pipe --collect --uid=spotter-preview --gid=spotter-preview
  -p ProtectSystem=strict -p ProtectHome=yes -p PrivateTmp=yes -p PrivateDevices=yes -p ProtectProc=invisible
  -p NoNewPrivileges=yes -p ProtectKernelTunables=yes -p ProtectKernelModules=yes -p ProtectKernelLogs=yes
  -p ProtectControlGroups=yes -p RestrictSUIDSGID=yes -p LockPersonality=yes
  -p "InaccessiblePaths=-/opt/spotter -/var/lib/spotter -/var/backups/spotter -/etc/spotter -/etc/caddy -/var/lib/caddy -/opt/portfolio"
  -p IPAddressDeny=169.254.169.254
  -p CPUQuota=50% -p TasksMax=256 -p OOMScoreAdjust=800 -p MemorySwapMax=0
  -E HOME=/tmp -E PATH="$PATH" -E LC_ALL=C -E NPM_CONFIG_UPDATE_NOTIFIER=false -E NPM_CONFIG_FUND=false
)

echo "== Code ($ref), dans un clone neuf, et paquets"
# Le compte de préproduction n'est pas lisible ici : son dossier reste caché. Cette étape a le
# réseau (git, npm) : seuls tournent git, npm et les scripts des deux paquets natifs connus.
systemd-run "${jail[@]}" -p WorkingDirectory="$home" -p ReadWritePaths="$home" \
  -p InaccessiblePaths=-/etc/spotter-preview -p MemoryMax=450M -p MemoryHigh=400M -p RuntimeMaxSec=600 \
  /bin/bash -c '
    set -euo pipefail
    rm -rf -- next
    git clone --quiet --depth 1 --branch "$1" --single-branch -- "$2" next
    cd next
    git log -1 --format="Commit %h : %s"
    npm ci --ignore-scripts --no-audit --loglevel=error
    npm rebuild --loglevel=error better-sqlite3 esbuild
  ' fetch "$ref" "$repository"

echo "== Compilation, sans réseau"
# Le code de la branche (vite.config, tsc…) tourne ici : aucun réseau, donc aucun port.
systemd-run "${jail[@]}" -p WorkingDirectory="$home/next" -p ReadWritePaths="$home" -p PrivateNetwork=yes \
  -p InaccessiblePaths=-/etc/spotter-preview -p MemoryMax=450M -p MemoryHigh=400M -p RuntimeMaxSec=600 \
  /usr/bin/npm run --silent build

echo "== Base de données fictives et bascule"
restart() { systemctl start spotter-preview || true; }
trap restart EXIT
systemctl stop spotter-preview
# seed.js est le code de la branche : il ne lit que le compte de préproduction et n'écrit que
# dans les dossiers de spotter-preview.
systemd-run "${jail[@]}" -p WorkingDirectory="$home" -p ReadWritePaths="$home $data" -p PrivateNetwork=yes \
  -p MemoryMax=200M -p RuntimeMaxSec=120 \
  /bin/bash -c '
    set -euo pipefail
    rm -f -- "$1"/next.sqlite "$1"/next.sqlite-wal "$1"/next.sqlite-shm
    /usr/bin/node next/dist/server/preview/seed.js "$1/next.sqlite" "$2"
    rm -f -- "$1"/preview.sqlite-wal "$1"/preview.sqlite-shm
    mv -fT -- "$1/next.sqlite" "$1/preview.sqlite"
    rm -rf -- previous
    if [[ -d app ]]; then mv -T -- app previous; fi
    mv -T -- next app
  ' seed "$data" "$owner"
systemctl start spotter-preview
trap - EXIT

domain="$(sed -n 's#^PUBLIC_ORIGIN=https://##p' /etc/spotter-preview/preview.env)"
for attempt in $(seq 1 20); do
  if curl -fsS --unix-socket /run/spotter-preview/http.sock http://preview/api/health >/dev/null; then
    echo "Préproduction en ligne : https://$domain ($ref)"
    exit 0
  fi
  sleep 1
done
echo "La préproduction ne répond pas : journalctl -u spotter-preview -n 50" >&2
exit 1
