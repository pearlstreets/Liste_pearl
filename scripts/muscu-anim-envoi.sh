#!/usr/bin/env bash
# Met en ligne les images des animations Muscu produites par scripts/gen-muscu-anim.js :
#   1. copie <ENVOI>/v<VERSION>/ vers pearl-prod:~/list-muscu-anim/v<VERSION>/ (rsync) avec le script d'envoi ;
#   2. lance sur le serveur ~/list-muscu-anim/s3_envoi_anim.py <VERSION> (venv Django) : envoi S3 sans jamais
#      écraser, décompte des fichiers en ligne, contrôle de 3 adresses CloudFront.
# Usage : bash scripts/muscu-anim-envoi.sh [VERSION] [dossierEnvoi]
#   VERSION par défaut : celle de lib/menus/muscuAnim.js (celle que l'application demandera).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="${1:-$(sed -n "s/^export const VERSION = '\([0-9a-f]*\)';$/\1/p" "$ROOT/lib/menus/muscuAnim.js")}"
ENVOI="${2:-/Users/remsko/Builds/muscu3d/envoi}"
HOTE="pearl-prod"
DISTANT="list-muscu-anim"
VENV_PY="/home/ubuntu/Backend-Marketplace-Python/Marketplace---Pearl-Streets/BackendPython/Marketplace/venv/bin/python"

if ! [[ "$VERSION" =~ ^[0-9a-f]{6,16}$ ]]; then
  echo "VERSION introuvable ou invalide : '$VERSION'" >&2
  exit 2
fi
LOCAL="$ENVOI/v$VERSION"
if [ ! -d "$LOCAL" ]; then
  echo "dossier d'envoi absent : $LOCAL (relancer node scripts/gen-muscu-anim.js)" >&2
  exit 2
fi
N=$(find "$LOCAL" -name 'f*.webp' | wc -l | tr -d ' ')
echo "Envoi de v$VERSION : $N images ($(du -sh "$LOCAL" | cut -f1))"

ssh "$HOTE" "mkdir -p ~/$DISTANT/v$VERSION"
rsync -a --partial "$LOCAL/" "$HOTE:$DISTANT/v$VERSION/"
rsync -a "$ROOT/scripts/muscu-anim/s3_envoi_anim.py" "$HOTE:$DISTANT/s3_envoi_anim.py"
ssh "$HOTE" "$VENV_PY ~/$DISTANT/s3_envoi_anim.py $VERSION"
