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
node -e "const fs=require('fs'),p=require('path');const L='scripts/menus-monde/lots';const vu={};for(const d of fs.readdirSync(L)){const f=p.resolve(L,d,'ingredients.js');if(!fs.existsSync(f))continue;for(const k of Object.keys(require(f)))(vu[k]=vu[k]||[]).push(d)}const dd=Object.entries(vu).filter(([k,v])=>v.length>1);if(dd.length)console.log('DOUBLONS ingredients :',dd.map(([k,v])=>k+'('+v+')').join(' '))"
git add scripts/menus-monde && git commit -q -m "feat(recettes): lots $*" && git log -1 --format=%h
