#!/usr/bin/env node
// Verifie la mise en ligne des textes du segment monde (titres et etapes servis par le CDN).
// Usage : node scripts/menus-gen/publier-monde.js --verifier [--base <url>] [--racine <dossier>]
//   --verifier  HEAD sur chaque fichier attendu du HASH de data/menus/monde/meta.js (code 1 s'il en manque)
//   --base      adresse du dossier monde (defaut : le CDN de l'application, comme lib/menus/mondePacks.js)
// L'envoi lui-meme : scripts/menus-gen/envoyer-monde.sh (voir scripts/menus-gen/MONDE.md).
'use strict';
const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const argVal = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};
const ROOT = path.resolve(argVal('--racine', path.join(__dirname, '..', '..')));
const BASE = argVal('--base', 'https://d24hrna6wu3lb7.cloudfront.net/uploads/list-menus/monde').replace(/\/$/, '');

if (!argv.includes('--verifier')) {
  console.log('Usage : node scripts/menus-gen/publier-monde.js --verifier [--base <url>]');
  process.exit(2);
}

const metaF = path.join(ROOT, 'data', 'menus', 'monde', 'meta.js');
if (!fs.existsSync(metaF)) {
  console.error(`${path.relative(ROOT, metaF)} absent : lancer d'abord build-monde.js`);
  process.exit(1);
}
const meta = require(metaF);
if (!meta.N) {
  console.log('Segment monde vide : rien a verifier.');
  process.exit(0);
}

/** Chemins relatifs au HASH, dans l'ordre de build-monde.js. */
function attendus(m) {
  const out = [];
  const emb = m.LANGS_EMB || [];
  for (const l of m.LANGS) {
    if (!emb.includes(l)) out.push(`${l}/titres.txt`);
    for (let j = 0; j * m.TRANCHE < m.N; j++) out.push(`${l}/etapes-${j}.txt`);
  }
  return out;
}

async function head(url) {
  for (let essai = 0; essai < 3; essai++) {
    try {
      const r = await fetch(url, { method: 'HEAD' });
      return r.status;
    } catch (_e) {
      await new Promise((res) => setTimeout(res, 1000 * (essai + 1)));
    }
  }
  return 0;
}

(async () => {
  const liste = attendus(meta);
  const local = path.join(ROOT, 'build', 'monde-cdn', meta.HASH);
  if (fs.existsSync(local)) {
    const absents = liste.filter((f) => !fs.existsSync(path.join(local, f)));
    if (absents.length) console.log(`Attention : ${absents.length} fichier(s) absents de ${path.relative(ROOT, local)}`);
  }
  const manquants = [];
  let i = 0;
  const travail = async () => {
    while (i < liste.length) {
      const f = liste[i++];
      const code = await head(`${BASE}/${meta.HASH}/${f}`);
      if (code !== 200) manquants.push(`${f} (${code || 'reseau'})`);
    }
  };
  await Promise.all(Array.from({ length: 8 }, travail));
  if (manquants.length) {
    console.error(`HASH ${meta.HASH} : ${manquants.length} fichier(s) sur ${liste.length} absents du CDN`);
    console.error(manquants.slice(0, 30).join('\n'));
    process.exit(1);
  }
  console.log(`HASH ${meta.HASH} : les ${liste.length} fichier(s) sont en ligne (${BASE}/${meta.HASH}/)`);
})();
