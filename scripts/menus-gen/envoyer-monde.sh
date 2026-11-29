#!/usr/bin/env bash
# Met en ligne les textes du segment monde (build/monde-cdn/<HASH>/) dans S3, sous uploads/list-menus/monde/<HASH>/,
# servis par le CDN de l'application. A lancer depuis la racine du projet, APRES build-monde.js :
#   bash scripts/menus-gen/envoyer-monde.sh
# Etapes : copie de s3_monde.py et du dossier du HASH sur pearl-prod (tar via ssh), envoi S3 par le script Python
# dans le venv Django (jamais par-dessus un objet existant), puis verification HEAD de chaque fichier.
# Un HASH designe un contenu fige : relancer le script est sans risque (les fichiers deja en ligne sont sautes).
set -euo pipefail
cd "$(dirname "$0")/../.."
APP=/home/ubuntu/Backend-Marketplace-Python/Marketplace---Pearl-Streets/BackendPython/Marketplace
SSH="ssh -o BatchMode=yes -o ConnectTimeout=20 pearl-prod"

HASH=$(node -e "process.stdout.write(String(require('./data/menus/monde/meta.js').HASH))")
N=$(node -e "process.stdout.write(String(require('./data/menus/monde/meta.js').N))")
if [ "$N" = "0" ]; then
  echo "Segment monde vide : rien a envoyer."
  exit 0
fi
if [ ! -d "build/monde-cdn/$HASH" ]; then
  echo "build/monde-cdn/$HASH absent : lancer node scripts/menus-gen/build-monde.js"
  exit 1
fi

echo "HASH $HASH ($N recettes) : copie sur le serveur"
$SSH 'mkdir -p ~/list-menus-monde'
scp -q -o BatchMode=yes scripts/menus-gen/s3_monde.py pearl-prod:list-menus-monde/
tar -cf - -C build/monde-cdn "$HASH" | $SSH 'tar -xf - -C ~/list-menus-monde'

echo "Envoi S3"
$SSH "cd $APP && nice -n 10 venv/bin/python ~/list-menus-monde/s3_monde.py $HASH 2>&1 | grep -E '^(REFUS|FIN|Traceback|[A-Za-z]*Error)'"

echo "Verification sur le CDN"
node scripts/menus-gen/publier-monde.js --verifier
