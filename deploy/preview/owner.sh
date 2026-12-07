#!/usr/bin/env bash
# Choisit le compte de la préproduction (identifiant et mot de passe, saisie masquée), puis
# remet la préproduction en ligne avec ce compte.
# Usage : sudo bash /opt/spotter/app/deploy/preview/owner.sh
#
# Le mot de passe est haché par le code de la production (relu), jamais par celui d'une branche.
# Seule l'empreinte est gardée, dans /etc/spotter-preview/owner.json (root, lisible par
# spotter-preview) : choisir un mot de passe propre à la préproduction.
set -euo pipefail
export LC_ALL=C
if [[ $EUID -ne 0 ]]; then echo "Lancer avec sudo." >&2; exit 1; fi

json="$(sudo -u spotter /usr/bin/node /opt/spotter/app/dist/server/preview/owner.js)"
if [[ ! "$json" =~ ^\{\"username\":\"[A-Za-z0-9._-]{3,32}\",\"password_hash\":\"scrypt-v1:[0-9a-f]+:[0-9a-f]+\"\}$ ]]; then
  echo "Réponse inattendue : compte non modifié." >&2
  exit 1
fi
umask 027
printf '%s\n' "$json" > /etc/spotter-preview/owner.json.new
chown root:spotter-preview /etc/spotter-preview/owner.json.new
chmod 640 /etc/spotter-preview/owner.json.new
mv -fT /etc/spotter-preview/owner.json.new /etc/spotter-preview/owner.json
echo "Compte enregistré. Remise en ligne de la préproduction :"
/usr/local/lib/spotter/preview-deploy.sh main
