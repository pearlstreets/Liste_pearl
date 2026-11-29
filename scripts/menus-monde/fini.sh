#!/usr/bin/env bash
# Enregistre des lots finis : bash scripts/menus-monde/fini.sh <code> [<code>...]
# Contrôle chaque lot, note l'état dans AVANCEMENT.md, commit local.
cd "$(dirname "$0")/../.." || exit 1
for c in "$@"; do
  n=$(node -e "const fs=require('fs');const d='scripts/menus-monde/lots/$c';console.log(fs.readdirSync(d).filter(f=>/^recettes-/.test(f)).flatMap(f=>require('./'+d+'/'+f)).length)")
  if node scripts/menus-monde/fusionner-lot.js . "scripts/menus-monde/lots/$c" >/tmp/ctl-$c.txt 2>&1; then etat="écrit, contrôle OK"; else etat="écrit, contrôle KO ($(tail -1 /tmp/ctl-$c.txt))"; fi
  if grep -q "^| $c |" scripts/menus-monde/AVANCEMENT.md; then
    sed -i "s/^| $c | \([^|]*\) | [^|]* | [^|]* |/| $c | \1 | $n | $etat |/" scripts/menus-monde/AVANCEMENT.md
  else
    sed -i "/^## Pays suivants/i | $c | $c | $n | $etat |" scripts/menus-monde/AVANCEMENT.md
  fi
  echo "$c : $n recettes, $etat"
done
git add scripts/menus-monde && git commit -q -m "feat(recettes): lots $*" && git log -1 --format=%h
