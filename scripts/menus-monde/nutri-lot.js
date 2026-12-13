'use strict';
// Contrôle nutritionnel d'un lot de recettes du monde, avant le build : kcal et protéines par part recalculées
// avec la table Ciqual (data/menus/nutrients.json), même calcul que nutritionOf (lib/menus/ficheInfos.js) :
// poids des lignes (g, ml, cs = 15 g, cc = 5 g, u = poids de pièce), recette pour 4 parts.
// Usage : node scripts/menus-monde/nutri-lot.js <fichier-ou-dossier>... [--categorie] [--aligner]
//   --categorie : dans un dossier, seulement les fichiers recettes-sante-*.js ; vérifie aussi la catégorie santé déclarée dans `sante` (proteine, seche, leger, ptidej-proteine,
//                 vege-proteine) avec les kcal et protéines de la recette.
//   --aligner   : réécrit kcal et protein de chaque recette avec les valeurs Ciqual arrondies (kcal à 5 près).
// Code 1 si un écart kcal dépasse 25 %, si la couverture du poids est sous 90 %, ou si une catégorie n'est pas tenue.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const NUT = require(path.join(ROOT, 'data/menus/nutrients.json'));
const ING = require(path.join(ROOT, 'data/menus/ingredients.json'));
const INGS = ING.ingredients || ING;

// poids de pièce : nutrients._poidsPiece, puis PIECE_G (lib/menus/healthy.js), lu dans la source
function lireObjet(fichier, nom) {
  const src = fs.readFileSync(path.join(ROOT, fichier), 'utf8');
  const m = src.match(new RegExp(`(?:export )?const ${nom} = \\{([\\s\\S]*?)\\n\\};`));
  if (!m) throw new Error(`${nom} introuvable dans ${fichier}`);
  const o = {};
  for (const l of m[1].matchAll(/['"]?([a-z0-9-]+)['"]?\s*:\s*([0-9.]+)/g)) o[l[1]] = Number(l[2]);
  return o;
}
const PIECE_G = lireObjet('lib/menus/healthy.js', 'PIECE_G');
const PIECES = NUT._poidsPiece || {};
const HORS_SEUIL = new Set(['sel', 'poivre', 'eau', 'glacons']);
const iK = NUT._champs.indexOf('kcal');
const iP = NUT._champs.indexOf('proteines');

function lignes(ing) {
  return String(ing)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const opt = /\?$/.test(s) || /\(facultatif\)/.test(s);
      const [key, qty, unit] = s.replace(/\?$/, '').split(/\s+/);
      return { key, qty: Number(qty), unit, opt };
    });
}
function grammes(l) {
  if (!(l.qty > 0)) return null;
  switch (l.unit) {
    case 'g':
    case 'ml':
      return l.qty;
    case 'kg':
    case 'l':
      return l.qty * 1000;
    case 'cs':
      return l.qty * 15;
    case 'cc':
      return l.qty * 5;
    case 'u': {
      const p = PIECES[l.key] > 0 ? PIECES[l.key] : PIECE_G[l.key];
      return p > 0 ? l.qty * p : null;
    }
    default:
      return null;
  }
}

function calcul(r) {
  let kcal = 0;
  let prot = 0;
  let total = 0;
  let couvert = 0;
  const inconnus = [];
  for (const l of lignes(r.ing)) {
    if (l.opt) continue;
    if (!INGS[l.key]) inconnus.push(l.key);
    const w = grammes(l);
    const seuil = !HORS_SEUIL.has(l.key);
    if (w === null) {
      if (seuil) total += 100 * (l.qty > 0 ? l.qty : 1);
      inconnus.push(`${l.key}(poids)`);
      continue;
    }
    if (seuil) total += w;
    const v = (NUT.valeurs || {})[l.key];
    if (!v || typeof v[iK] !== 'number') {
      if (seuil) inconnus.push(`${l.key}(ciqual)`);
      continue;
    }
    kcal += (w * v[iK]) / 100;
    if (typeof v[iP] === 'number') prot += (w * v[iP]) / 100;
    if (seuil) couvert += w;
  }
  return { kcal: kcal / 4, prot: prot / 4, couverture: total > 0 ? couvert / total : 0, inconnus };
}

// Catégories du lot santé et muscu (par part)
const CATEGORIES = {
  proteine: (k, p) => p >= 30 && k <= 750,
  seche: (k, p) => p >= 30 && k <= 500,
  leger: (k) => k <= 450,
  'ptidej-proteine': (k, p) => p >= 20,
  'vege-proteine': (k, p) => p >= 20,
};

function fichiers(args, motif) {
  const out = [];
  for (const a of args) {
    const p = path.resolve(a);
    if (fs.statSync(p).isDirectory()) {
      for (const f of fs.readdirSync(p)) if (motif.test(f)) out.push(path.join(p, f));
    } else out.push(p);
  }
  return out;
}

function main() {
  const argv = process.argv.slice(2);
  const aligner = argv.includes('--aligner');
  const cat = argv.includes('--categorie');
  const cibles = fichiers(
    argv.filter((a) => !a.startsWith('--')),
    cat || aligner ? /^recettes-sante-.*\.js$/ : /^recettes-.*\.js$/,
  );
  let erreurs = 0;
  let n = 0;
  for (const f of cibles) {
    delete require.cache[require.resolve(f)];
    const rs = require(f);
    let modifie = false;
    for (const r of rs) {
      n++;
      const c = calcul(r);
      const ecart = r.kcal > 0 ? Math.abs(c.kcal - r.kcal) / r.kcal : 1;
      const pb = [];
      if (c.inconnus.length) pb.push(`inconnus ${c.inconnus.join(' ')}`);
      if (c.couverture < 0.9) pb.push(`couverture ${(c.couverture * 100).toFixed(0)} %`);
      if (aligner && c.couverture >= 0.9) {
        const k = Math.round(c.kcal / 5) * 5;
        const p = Math.round(c.prot);
        if (k !== r.kcal || p !== r.protein) {
          r.kcal = k;
          r.protein = p;
          modifie = true;
        }
      } else if (ecart > 0.25) pb.push(`kcal ${r.kcal} vs Ciqual ${Math.round(c.kcal)} (${(ecart * 100).toFixed(0)} %)`);
      if (!aligner && r.protein > 0 && Math.abs(c.prot - r.protein) / r.protein > 0.25)
        pb.push(`protéines ${r.protein} vs Ciqual ${Math.round(c.prot)}`);
      if (cat) {
        const s = r.sante;
        if (!CATEGORIES[s]) pb.push(`catégorie santé absente ou inconnue (${s})`);
        else if (!CATEGORIES[s](r.kcal, r.protein)) pb.push(`catégorie ${s} non tenue (${r.kcal} kcal, ${r.protein} g)`);
      }
      if (pb.length) {
        erreurs++;
        console.log(`${path.basename(path.dirname(f))}/${path.basename(f)} ${r.id} : ${pb.join(' ; ')}`);
      }
    }
    if (modifie) {
      const src = fs.readFileSync(f, 'utf8');
      const tete = src.slice(0, src.indexOf('module.exports'));
      fs.writeFileSync(f, `${tete}module.exports = ${JSON.stringify(rs, null, 2)};\n`);
    }
  }
  console.log(erreurs ? `ECHEC : ${erreurs} recette(s) sur ${n}` : `OK : ${n} recette(s)`);
  process.exit(erreurs ? 1 : 0);
}
main();
