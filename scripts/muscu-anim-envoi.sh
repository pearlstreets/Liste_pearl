#!/usr/bin/env bash
# Met en ligne les images des animations Muscu préparées par scripts/gen-muscu-anim.js, pour chaque série
# (femme, homme) :
#   1. copie <ENVOI>/v<VERSION>/ vers pearl-prod:~/list-muscu-anim/v<VERSION>/ avec le script d'envoi ;
#   2. lance sur le serveur ~/list-muscu-anim/s3_envoi_anim.py <VERSION> (venv Django) : envoi S3 sans jamais
#      écraser, décompte des fichiers en ligne, contrôle de 3 adresses CloudFront.
# Usage : bash scripts/muscu-anim-envoi.sh <dossierEnvoi> [VERSION...]
#   VERSION par défaut : les deux de lib/menus/muscuAnim.js (celles que l'application demandera).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENVOI="${1:?usage : muscu-anim-envoi.sh <dossierEnvoi> [VERSION...]}"
shift
HOTE="pearl-prod"
DISTANT="list-muscu-anim"
VENV_PY="/home/ubuntu/Backend-Marketplace-Python/Marketplace---Pearl-Streets/BackendPython/Marketplace/venv/bin/python"

if [ "$#" -eq 0 ]; then
  set -- $(sed -n "s/^export const VERSIONS = { f: '\([0-9a-f]*\)', m: '\([0-9a-f]*\)' };$/\1 \2/p" "$ROOT/lib/menus/muscuAnim.js")
fi
[ "$#" -gt 0 ] || { echo "VERSIONS introuvables dans lib/menus/muscuAnim.js" >&2; exit 2; }

for VERSION in "$@"; do
  if ! [[ "$VERSION" =~ ^[0-9a-f]{6,16}$ ]]; then
    echo "VERSION invalide : '$VERSION'" >&2
    exit 2
  fi
  LOCAL="$ENVOI/v$VERSION"
  if [ ! -d "$LOCAL" ]; then
    echo "dossier d'envoi absent : $LOCAL (relancer node scripts/gen-muscu-anim.js)" >&2
    exit 2
  fi
done

ssh "$HOTE" "mkdir -p ~/$DISTANT"
ssh "$HOTE" "cat > ~/$DISTANT/s3_envoi_anim.py" < "$ROOT/scripts/muscu-anim/s3_envoi_anim.py"
for VERSION in "$@"; do
  LOCAL="$ENVOI/v$VERSION"
  echo "Envoi de v$VERSION : $(find "$LOCAL" -name '*.webp' | wc -l | tr -d ' ') images ($(du -sh "$LOCAL" | cut -f1))"
  # tar plutôt que rsync : présent aussi sous Windows.
  tar -C "$ENVOI" -cf - "v$VERSION" | ssh "$HOTE" "tar -C ~/$DISTANT -xf -"
  ssh "$HOTE" "$VENV_PY ~/$DISTANT/s3_envoi_anim.py $VERSION"
done
