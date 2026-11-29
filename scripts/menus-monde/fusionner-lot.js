#!/usr/bin/env node
// Fusionne un lot de recettes ecrites a la main (un dossier par pays) dans data/menus.
// Usage : node fusionner-lot.js <racine-depot> <dossier-lot> [--ecrire]
//   <dossier-lot>/ingredients.js : { cle: { fiche, noms: {13 langues} } }  (nouveaux ingredients, ajoutes en FIN de ingredients.json)
//   <dossier-lot>/recettes-*.js  : [ { id, course, timeMin, difficulty, kcal, protein, leftoverOk, keepDays, freezable,
//                                     tags: [tags hors regimes], ing: 'cle qte unite, ...', timers: { index: [secondes, genre] },
//                                     oven, t: { fr: [titre, etape1, ...], en: [...], ... 13 langues } } ]
// Les tags de regime sont CALCULES (scripts/menus-gen/regimes.js), jamais ecrits a la main. Sans --ecrire : controle seul.
'use strict';
const fs = require('fs');
const path = require('path');

const [racine, dossier] = process.argv.slice(2).filter((a) => !a.startsWith('--')).map((p) => path.resolve(p));
const ECRIRE = process.argv.includes('--ecrire');
const DIR = path.join(racine, 'data', 'menus');
const LANGS = ['fr', 'en', 'de', 'es', 'it', 'pt', 'nl', 'sv', 'ru', 'zh', 'ja', 'ar', 'th'];
const TAGS = ['vegetarien', 'vegan', 'sans-gluten', 'sans-lactose', 'sans-porc', 'halal-possible', 'sans-fruits-a-coque', 'enfants', 'rapide', 'batch', 'economique', 'leger', 'hiver', 'printemps', 'ete', 'automne', 'four', 'sans-cuisson'];
const { REGIMES, regimesDe, derivesAllergene } = require(path.join(racine, 'scripts', 'menus-gen', 'regimes'));
const DERIVES = derivesAllergene(racine);
const DASH = /[—–‒―→←↔⇒⇔➔➜➡⟶]/;

const erreurs = [];
const err = (m) => erreurs.push(m);
const lire = (f) => fs.readFileSync(f, 'utf8');

const recettesBrut = lire(path.join(DIR, 'recipes.json'));
const ingsBrut = lire(path.join(DIR, 'ingredients.json'));
const recettes = JSON.parse(recettesBrut);
const ings = JSON.parse(ingsBrut);

const lotIngs = fs.existsSync(path.join(dossier, 'ingredients.js')) ? require(path.resolve(dossier, 'ingredients.js')) : {};
const lot = fs.readdirSync(dossier).filter((f) => /^recettes-.*\.js$/.test(f)).sort()
  .flatMap((f) => require(path.resolve(dossier, f)));

// ingredients
const tousIngs = { ...ings };
for (const [k, e] of Object.entries(lotIngs)) {
  if (ings[k]) { err(`ingredient ${k} existe deja`); continue; }
  if (!/^[a-z0-9-]+$/.test(k)) err(`ingredient ${k} : cle invalide`);
  for (const l of LANGS) if (!e.noms || typeof e.noms[l] !== 'string' || !e.noms[l].trim()) err(`ingredient ${k} : nom ${l} manquant`);
  if (DASH.test(JSON.stringify(e))) err(`ingredient ${k} : tiret ou fleche`);
  tousIngs[k] = e.fiche;
}
// ingredients crees par les autres lots (pas encore fusionnes) : connus pour le controle
const LOTS = path.dirname(dossier);
for (const d of fs.readdirSync(LOTS)) {
  const f = path.join(LOTS, d, 'ingredients.js');
  if (path.join(LOTS, d) === dossier || !fs.existsSync(f)) continue;
  for (const [k, e] of Object.entries(require(path.resolve(f)))) if (!tousIngs[k] && e && e.fiche) tousIngs[k] = e.fiche;
}

// recettes
const idsExistants = new Set(recettes.map((r) => r.id));
const vus = new Set();
const nouvelles = [];
const textes = Object.fromEntries(LANGS.map((l) => [l, {}]));
for (const x of lot) {
  const id = x.id;
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id || '')) { err(`id invalide ${id}`); continue; }
  if (idsExistants.has(id) || vus.has(id)) err(`${id} : id deja pris`);
  vus.add(id);
  const ingredients = x.ing.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const [key, qty, unit] = s.split(/\s+/);
    if (!tousIngs[key]) err(`${id} : ingredient inconnu ${key}`);
    return { key, qty: Number(qty), unit };
  });
  for (const l of LANGS) {
    const t = x.t && x.t[l];
    if (!Array.isArray(t) || t.length < 4) { err(`${id} : textes ${l} absents`); continue; }
    if (t.length !== x.t.fr.length) err(`${id} : ${l} a ${t.length - 1} etapes au lieu de ${x.t.fr.length - 1}`);
    if (t.some((s) => typeof s !== 'string' || !s.trim())) err(`${id} : texte ${l} vide`);
    if (t.some((s) => DASH.test(s))) err(`${id} : ${l} tiret ou fleche`);
    textes[l][id] = { title: t[0], steps: t.slice(1) };
  }
  const etapesFr = x.t.fr.slice(1);
  const calc = regimesDe({ cles: ingredients.map((i) => i.key), ings: tousIngs, derives: DERIVES, textes: etapesFr }).tags;
  const tags = new Set([...(x.tags || []).filter((t) => !REGIMES.includes(t)), ...calc]);
  for (const t of x.tags || []) if (!TAGS.includes(t)) err(`${id} : tag inconnu ${t}`);
  const r = {
    id, image: false, course: x.course, timeMin: x.timeMin, difficulty: x.difficulty, servings: 4,
    tags: TAGS.filter((t) => tags.has(t)), kcal: x.kcal, protein: x.protein, leftoverOk: x.leftoverOk,
    keepDays: x.keepDays, freezable: x.freezable, ingredients,
  };
  if (x.timers && Object.keys(x.timers).length) {
    r.stepTimers = Object.fromEntries(Object.entries(x.timers).map(([k, v]) => [k, v[0]]));
    r.stepKinds = Object.fromEntries(Object.entries(x.timers).map(([k, v]) => [k, v[1]]));
  }
  if (x.oven) r.ovenTempC = x.oven;
  nouvelles.push(r);
}

if (erreurs.length) { console.error(erreurs.join('\n')); console.error(`ECHEC : ${erreurs.length} erreur(s)`); process.exit(1); }
console.log(nouvelles.map((r) => `${r.id} [${r.tags.join(' ')}]`).join('\n'));
if (!ECRIRE) { console.log(`Controle OK : ${nouvelles.length} recette(s), ${Object.keys(lotIngs).length} ingredient(s). Ajouter --ecrire.`); process.exit(0); }

// ecriture, format de chaque fichier conserve (indentation, saut de ligne final)
const mise = (brut, o, ind) => JSON.stringify(o, null, ind) + (brut.endsWith('\n') ? '\n' : '');
fs.writeFileSync(path.join(DIR, 'recipes.json'), mise(recettesBrut, [...recettes, ...nouvelles], 1));
fs.writeFileSync(path.join(DIR, 'ingredients.json'), mise(ingsBrut, tousIngs, 1));
for (const l of LANGS) {
  const f = path.join(DIR, 'i18n', `${l}.json`);
  const brut = lire(f);
  const o = JSON.parse(brut);
  if (mise(brut, o, 2) !== brut) { console.error(`${l}.json : format non reproductible`); process.exit(1); }
  for (const [k, e] of Object.entries(lotIngs)) o.ingredients[k] = e.noms[l];
  Object.assign(o.recipes, textes[l]);
  fs.writeFileSync(f, mise(brut, o, 2));
}
console.log(`Ecrit : ${nouvelles.length} recette(s), ${Object.keys(lotIngs).length} ingredient(s), 13 langues.`);
