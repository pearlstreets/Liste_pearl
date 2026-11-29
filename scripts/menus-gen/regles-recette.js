// Regles de validation d'une recette ecrite a la main et de ses traductions, extraites de scripts/validate-menus.js
// (memes messages, meme ordre) pour servir aussi au build des recettes du monde (scripts/menus-gen/build-monde.js).
'use strict';
const path = require('path');
const { ALG_KEYS, ALLERGENES_MINIMUM, REGIMES, regimesDe, derivesAllergene } = require('./regimes');
const { ingredientsCites } = require('./cites');

const COURSES = ['plat', 'entree', 'dessert', 'petit-dejeuner', 'boisson'];
const AISLES = ['fruits-legumes', 'viandes-poissons', 'cremerie', 'epicerie', 'surgeles', 'boulangerie', 'boissons'];
const UNITS = ['g', 'ml', 'u', 'cs', 'cc'];
const TAGS = ['vegetarien', 'vegan', 'sans-gluten', 'sans-lactose', 'sans-porc', 'halal-possible', 'sans-fruits-a-coque', 'enfants', 'rapide', 'batch', 'economique', 'leger', 'hiver', 'printemps', 'ete', 'automne', 'four', 'sans-cuisson'];
// tirets cadratin et demi-cadratin, fleches
const DASH = /[—–‒―→←↔⇒⇔➔➜➡⟶]/;
const dash = (s) => typeof s === 'string' && DASH.test(s);
const badStr = (s) => typeof s !== 'string' || !s.trim();
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

let derivesCache = null;
const derivesDefaut = () => derivesCache || (derivesCache = derivesAllergene(path.join(__dirname, '..', '..')));

/** Controle d'une fiche d'ingredient (forme de ingredients.json). */
function verifierFiche(k, i, err) {
  if (!/^[a-z0-9-]+$/.test(k)) err(`ingredient ${k} : cle invalide`);
  if (badStr(i.emoji)) err(`ingredient ${k} : emoji vide`);
  if (!AISLES.includes(i.aisle)) err(`ingredient ${k} : rayon inconnu ${i.aisle}`);
  if (!i.pack || !(i.pack.qty > 0) || !UNITS.includes(i.pack.unit)) err(`ingredient ${k} : pack invalide`);
  if (typeof i.pantry !== 'boolean') err(`ingredient ${k} : pantry doit etre booleen`);
  const unitPrice = i.pack && i.pack.unit === 'u';
  if (unitPrice && !(i.pricePerUnit > 0)) err(`ingredient ${k} : pricePerUnit manquant`);
  if (!unitPrice && !(i.pricePerKgOrL > 0)) err(`ingredient ${k} : pricePerKgOrL manquant`);
  if (dash(JSON.stringify(i))) err(`ingredient ${k} : tiret cadratin ou fleche`);
  const al = Array.isArray(i.allergens) ? i.allergens : [];
  if (i.allergens !== undefined && !Array.isArray(i.allergens)) err(`ingredient ${k} : allergens doit etre une liste`);
  for (const a of al) if (!ALG_KEYS.includes(a)) err(`ingredient ${k} : allergene inconnu ${a}`);
  for (const a of ALLERGENES_MINIMUM[k] || []) if (!al.includes(a)) err(`ingredient ${k} : doit declarer l'allergene ${a} (scripts/menus-gen/regimes.js)`);
}

/**
 * Controle d'une recette (forme de recipes.json). err(message) recoit chaque erreur ; used (Set, facultatif) recoit les
 * cles d'ingredients rencontrees. etapesFr : etapes francaises (tags de regime, ingredients cites).
 * Renvoie le cout total hors placard (euros, pour la recette entiere) ou null si les ingredients sont illisibles.
 * L'identifiant n'est pas controle ici (format et doublons : a la charge de l'appelant).
 */
function verifierRecette(r, { ings, etapesFr = [], err, used = null, derives = null }) {
  const id = r && r.id;
  const DERIVES = derives || derivesDefaut();
  if (!COURSES.includes(r.course)) err(`${id} : course inconnue`);
  if (typeof r.image !== 'boolean') err(`${id} : image doit etre booleen`);
  if (!(r.timeMin > 0)) err(`${id} : timeMin`);
  if (![1, 2, 3].includes(r.difficulty)) err(`${id} : difficulty`);
  if (r.servings !== 4) err(`${id} : servings doit valoir 4`);
  if (!(r.kcal > 0) || !(r.protein >= 0)) err(`${id} : kcal ou protein`);
  if (typeof r.leftoverOk !== 'boolean') err(`${id} : leftoverOk`);
  // Conservation : prudente et exigée. Poisson et fruits de mer : 2 jours au réfrigérateur, jamais congelés ici.
  if (!Number.isInteger(r.keepDays) || r.keepDays < 1 || r.keepDays > 14) err(`${id} : keepDays`);
  if (typeof r.freezable !== 'boolean') err(`${id} : freezable`);
  const seafood = (Array.isArray(r.ingredients) ? r.ingredients : []).some((x) =>
    ((ings[x.key] && ings[x.key].allergens) || []).some((a) => a === 'poisson' || a === 'crustaces')
  );
  if (seafood && r.keepDays > 2) err(`${id} : keepDays trop long pour du poisson`);
  if (seafood && r.freezable) err(`${id} : poisson deja cuisine, pas de congelation`);
  const timers = r.stepTimers && typeof r.stepTimers === 'object' ? r.stepTimers : {};
  if (r.stepKinds !== undefined) {
    if (!r.stepKinds || typeof r.stepKinds !== 'object') err(`${id} : stepKinds`);
    else
      Object.entries(r.stepKinds).forEach(([k, v]) => {
        if (!['four', 'feu', 'repos'].includes(v)) err(`${id} : stepKinds ${k}`);
        if (!(k in timers)) err(`${id} : stepKinds ${k} sans minuteur`);
      });
  }
  if (Object.keys(timers).some((k) => !r.stepKinds || !r.stepKinds[k])) err(`${id} : stepKinds incomplet`);
  if (r.ovenTempC !== undefined && !(Number.isInteger(r.ovenTempC) && r.ovenTempC >= 100 && r.ovenTempC <= 280))
    err(`${id} : ovenTempC`);
  if (!Array.isArray(r.tags)) err(`${id} : tags`);
  else {
    r.tags.forEach((t) => { if (!TAGS.includes(t)) err(`${id} : tag inconnu ${t}`); });
    if (new Set(r.tags).size !== r.tags.length) err(`${id} : tags en double`);
  }
  if (!Array.isArray(r.ingredients) || r.ingredients.length < 2) { err(`${id} : ingredients`); return null; }
  let c = 0;
  const seen = new Set();
  const al = new Set();
  let meat = false;
  for (const x of r.ingredients) {
    const i = ings[x.key];
    if (!i) { err(`${id} : ingredient inconnu ${x.key}`); continue; }
    if (seen.has(x.key)) err(`${id} : ingredient en double ${x.key}`);
    seen.add(x.key);
    if (used) used.add(x.key);
    if (!(x.qty > 0)) err(`${id} : qty ${x.key}`);
    if (!UNITS.includes(x.unit)) err(`${id} : unite ${x.key}`);
    else if (x.unit === 'cs' || x.unit === 'cc') { if (!i.pantry) err(`${id} : ${x.key} en ${x.unit} doit etre pantry`); }
    else if (x.unit !== i.pack.unit) err(`${id} : ${x.key} unite ${x.unit} differente du pack ${i.pack.unit}`);
    (i.allergens || []).forEach((a) => al.add(a));
    if (i.aisle === 'viandes-poissons' || (i.allergens || []).includes('crustaces')) meat = true;
    if (!i.pantry && !x.optional) c += i.pricePerUnit !== undefined ? i.pricePerUnit * x.qty : (i.pricePerKgOrL * x.qty) / 1000;
  }
  // Coherence des tags alimentaires
  const has = (t) => (r.tags || []).includes(t);
  if (has('vegetarien') && meat) err(`${id} : tag vegetarien mais viande ou poisson`);
  if (has('vegan') && (meat || al.has('lait') || al.has('oeuf') || al.has('miel'))) err(`${id} : tag vegan incoherent`);
  if (has('sans-gluten') && al.has('gluten')) err(`${id} : tag sans-gluten incoherent`);
  if (has('sans-lactose') && al.has('lait')) err(`${id} : tag sans-lactose incoherent`);
  if ((has('sans-porc') || has('halal-possible')) && al.has('porc')) err(`${id} : tag sans-porc incoherent`);
  if (has('sans-fruits-a-coque') && al.has('fruits-a-coque')) err(`${id} : tag sans-fruits-a-coque incoherent`);
  // Tags de regime : exactement ceux des regles communes (scripts/menus-gen/regimes.js : allergenes, doutes, etapes)
  const attendus = regimesDe({ cles: r.ingredients.map((x) => x.key), ings, derives: DERIVES, textes: etapesFr }).tags;
  for (const t of REGIMES) {
    if (has(t) && !attendus.has(t)) err(`${id} : tag ${t} trop permissif (allergenes, doutes ou etapes)`);
    if (!has(t) && attendus.has(t)) err(`${id} : tag ${t} manquant (regles de regimes.js)`);
  }
  // Ingredients cites dans les etapes (beurre, huile, ail, sel, poivre, moutarde, porc...) : presents dans la liste
  const cites = ingredientsCites(etapesFr, r.ingredients.map((x) => x.key), ings);
  for (const a of cites.ajouts) err(`${id} : « ${a[0]} » cite dans les etapes mais absent des ingredients`);
  for (const m of cites.manquants) err(`${id} : « ${m} » cite dans les etapes sans ingredient correspondant`);
  return c;
}

/**
 * Controle de la traduction t = { title, steps } d'une recette r dans la langue lang. refSteps : etapes francaises
 * (meme nombre d'etapes exige). Meme comportement que la boucle des traductions de validate-menus.js.
 */
function verifierTraduction(lang, r, t, refSteps, err) {
  if (!t) { err(`${lang} : traduction manquante pour ${r.id}`); return; }
  if (badStr(t.title)) err(`${lang}:${r.id} : titre vide`);
  if (!Array.isArray(t.steps) || !t.steps.length) { err(`${lang}:${r.id} : etapes absentes`); return; }
  t.steps.forEach((s, k) => { if (badStr(s)) err(`${lang}:${r.id} : etape ${k + 1} vide`); });
  if (refSteps && t.steps.length !== refSteps.length) err(`${lang}:${r.id} : ${t.steps.length} etapes au lieu de ${refSteps.length}`);
  if (lang === 'fr' && (t.steps.length < 3 || t.steps.length > 6)) err(`fr:${r.id} : il faut 3 a 6 etapes`);
  if (r.stepTimers) for (const k of Object.keys(r.stepTimers)) if (!(+k >= 0 && +k < t.steps.length)) err(`${r.id} : stepTimers index ${k} hors etapes`);
  if (dash(t.title) || t.steps.some(dash)) err(`${lang}:${r.id} : tiret cadratin ou fleche`);
}

module.exports = { COURSES, AISLES, UNITS, TAGS, DASH, ID_RE, dash, badStr, verifierFiche, verifierRecette, verifierTraduction };
