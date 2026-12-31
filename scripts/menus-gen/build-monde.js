#!/usr/bin/env node
// Construit le « segment monde » du catalogue (recettes du monde ecrites a la main, format « lot » par pays) :
//   data/menus/monde/   index embarque (colonnes, lignes d'ingredients, minuteurs, titres fr et en, loaders)
//   build/monde-cdn/<HASH>/<langue>/  textes servis par le CDN (titres des 11 autres langues, etapes des 13 langues)
// Source : <lots>/<pays>/recettes-*.js et ingredients.js (format de scripts/menus-monde/CONSIGNES.md), lus tels quels.
// Format et chargement : scripts/menus-gen/MONDE.md. Deterministe (aucune date, aucun aleatoire).
//
// Usage : node scripts/menus-gen/build-monde.js [--check] [--integrer-ingredients] [--lots <dossier>] [--racine <dossier>]
//         [--sortie <dossier>] [--cdn <dossier>] [--registre <fichier>] [--fixture]
//   (sans option)           valide, attribue les ids (registre append-only), ecrit data/menus/monde et build/monde-cdn
//   --check                 valide et compare avec data/menus/monde, n'ecrit rien (code 1 sur erreur de validation)
//   --integrer-ingredients  ajoute d'abord, en fin de data/menus/ingredients.json et des 13 data/menus/i18n/<langue>.json,
//                           les ingredients des lots absents (fiche + noms) ; deux fiches differentes pour une cle = echec
//   --lots                  dossier des lots (defaut : <racine>/scripts/menus-monde/lots)
//   --fixture               jeu de test : les recettes deja dans recipes.json ne sont pas ignorees (pas de controle de doublon
//                           avec les recettes ecrites a la main)
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const argv = process.argv.slice(2);
const argVal = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};
const CHECK = argv.includes('--check');
const INTEGRER = argv.includes('--integrer-ingredients');
const FIXTURE = argv.includes('--fixture');
const ROOT = path.resolve(argVal('--racine', path.join(__dirname, '..', '..')));
const DATA = path.join(ROOT, 'data', 'menus');
const LOTS = path.resolve(argVal('--lots', path.join(ROOT, 'scripts', 'menus-monde', 'lots')));
const SORTIE = path.resolve(argVal('--sortie', path.join(DATA, 'monde')));
const CDN = path.resolve(argVal('--cdn', path.join(ROOT, 'build', 'monde-cdn')));
const REGISTRE = path.resolve(argVal('--registre', path.join(ROOT, 'scripts', 'menus-gen', 'monde', 'registry.json')));
const PAYS_F = path.join(__dirname, 'monde', 'pays.json');

const { REGIMES, regimesDe, derivesAllergene, ALG_KEYS } = require('./regimes');
const { TAGS, COURSES, DASH, ID_RE, verifierFiche, verifierRecette, verifierTraduction } = require('./regles-recette');

const LANGS = ['fr', 'en', 'de', 'es', 'it', 'pt', 'nl', 'ru', 'zh', 'ja', 'ar', 'sv', 'th']; // MENU_LANGS de lib/menus/recipes.js
const EMBARQUEES = ['fr', 'en']; // titres embarques ; les autres langues et toutes les etapes sont sur le CDN
const SHARD = 2048;
const TRANCHE = 256; // recettes par fichier d'etapes du CDN
const MAX_FICHIER = 350 * 1024;
const GENRES = ['four', 'feu', 'repos']; // codes 1 a 3 des minuteurs (meme ordre que GENRE_NOM de lib/menus/catalog.js)
const TIMER_W = 3; // genre sur 2 bits, secondes sur 16 bits
const CHAMPS_MONDE = [['pays', 2], ['oven', 1]];

const erreurs = [];
const err = (m) => erreurs.push(m);
const lire = (f) => fs.readFileSync(f, 'utf8');
const lireJson = (f) => JSON.parse(lire(f));
const norm = (s) =>
  String(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const slug = (s) => norm(s).replace(/ /g, '-');
const mise = (brut, o, ind) => JSON.stringify(o, null, ind) + (brut.endsWith('\n') ? '\n' : '');
const exiger = (f) => {
  const p = path.resolve(f);
  delete require.cache[p];
  return require(p);
};
function finirSiErreurs() {
  if (!erreurs.length) return;
  console.error(erreurs.slice(0, 300).join('\n'));
  if (erreurs.length > 300) console.error(`... ${erreurs.length - 300} autre(s)`);
  console.error(`ECHEC : ${erreurs.length} erreur(s)`);
  process.exit(1);
}

const ALPHA64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function enc(v, n, ctx) {
  if (!Number.isInteger(v) || v < 0 || v >= Math.pow(64, n)) {
    err(`${ctx} : valeur ${v} hors de ${n} caractere(s)`);
    return 'A'.repeat(n);
  }
  let out = '';
  let x = v;
  for (let i = 0; i < n; i++) {
    out = ALPHA64[x % 64] + out;
    x = Math.floor(x / 64);
  }
  return out;
}
const bitsPour = (n) => Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));

/* ------------------------------------------- lots ------------------------------------------- */

if (!fs.existsSync(LOTS)) {
  console.error(`Dossier des lots introuvable : ${LOTS}`);
  process.exit(1);
}
const numero = (f) => Number((/(\d+)/.exec(f) || [0, 0])[1]);
const paysCodes = fs
  .readdirSync(LOTS)
  // classiques : lot sans pays, fusionne dans recipes.json par scripts/menus-monde/fusionner-lot.js
  .filter((d) => !d.startsWith('classiques') && fs.statSync(path.join(LOTS, d)).isDirectory())
  .sort();
const lots = []; // { pays, fichier, x }
const lotIngs = []; // { pays, cle, e }
for (const pays of paysCodes) {
  if (!/^[a-z]{2}$/.test(pays)) {
    err(`lot ${pays} : code pays invalide (2 lettres minuscules)`);
    continue;
  }
  const dir = path.join(LOTS, pays);
  const fi = path.join(dir, 'ingredients.js');
  if (fs.existsSync(fi)) {
    try {
      for (const [cle, e] of Object.entries(exiger(fi))) lotIngs.push({ pays, cle, e });
    } catch (e) {
      err(`${pays}/ingredients.js illisible : ${e.message}`);
    }
  }
  const fichiers = fs
    .readdirSync(dir)
    .filter((f) => /^recettes-.*\.js$/.test(f))
    .sort((a, b) => numero(a) - numero(b) || (a < b ? -1 : 1));
  for (const f of fichiers) {
    let liste = null;
    try {
      liste = exiger(path.join(dir, f));
    } catch (e) {
      err(`${pays}/${f} illisible : ${e.message}`);
      continue;
    }
    if (!Array.isArray(liste)) {
      err(`${pays}/${f} : module.exports doit etre un tableau`);
      continue;
    }
    for (const x of liste) lots.push({ pays, fichier: f, x });
  }
}
finirSiErreurs();

/* ------------------------------------ ingredients des lots ------------------------------------ */

const ingsBrut = lire(path.join(DATA, 'ingredients.json'));
let ings = JSON.parse(ingsBrut);
const aIntegrer = new Map(); // cle -> { fiche, noms, pays }
for (const { pays, cle, e } of lotIngs) {
  const ctx = `ingredient ${cle} (${pays})`;
  if (!e || typeof e !== 'object' || !e.fiche || !e.noms) {
    err(`${ctx} : { fiche, noms } attendu`);
    continue;
  }
  if (ings[cle]) {
    // poids d'une piece (unitWeight) : ajoute apres coup, absent des lots
    const { unitWeight: _poids, ...actuelle } = ings[cle];
    if (JSON.stringify(ings[cle]) !== JSON.stringify(e.fiche) && JSON.stringify(actuelle) !== JSON.stringify(e.fiche)) err(`${ctx} : fiche differente de celle de ingredients.json`);
    continue;
  }
  const deja = aIntegrer.get(cle);
  if (deja) {
    if (JSON.stringify(deja.fiche) !== JSON.stringify(e.fiche)) err(`${ctx} : deux fiches differentes (deja dans le lot ${deja.pays})`);
    else if (JSON.stringify(deja.noms) !== JSON.stringify(e.noms)) err(`${ctx} : noms differents de ceux du lot ${deja.pays}`);
    continue;
  }
  verifierFiche(cle, e.fiche, err);
  for (const l of LANGS) {
    if (typeof e.noms[l] !== 'string' || !e.noms[l].trim()) err(`${ctx} : nom ${l} manquant`);
    else if (DASH.test(e.noms[l])) err(`${ctx} : nom ${l} avec tiret ou fleche`);
  }
  aIntegrer.set(cle, { fiche: e.fiche, noms: e.noms, pays });
}
finirSiErreurs();

if (INTEGRER && aIntegrer.size && !CHECK) {
  // en serie : ingredients.json puis les 13 i18n, format de chaque fichier conserve
  for (const l of LANGS) {
    const f = path.join(DATA, 'i18n', `${l}.json`);
    const brut = lire(f);
    if (mise(brut, JSON.parse(brut), 2) !== brut) {
      console.error(`${l}.json : format non reproductible, rien n'est ecrit`);
      process.exit(1);
    }
  }
  for (const [cle, x] of aIntegrer) ings[cle] = x.fiche;
  fs.writeFileSync(path.join(DATA, 'ingredients.json'), mise(ingsBrut, ings, 1));
  for (const l of LANGS) {
    const f = path.join(DATA, 'i18n', `${l}.json`);
    const brut = lire(f);
    const o = JSON.parse(brut);
    for (const [cle, x] of aIntegrer) o.ingredients[cle] = x.noms[l];
    fs.writeFileSync(f, mise(brut, o, 2));
  }
  console.log(`Ingredients integres : ${aIntegrer.size} (${[...aIntegrer.keys()].join(', ')})`);
  aIntegrer.clear();
  ings = lireJson(path.join(DATA, 'ingredients.json'));
}
// Controle seul : les ingredients des lots non encore integres comptent comme ajoutes en fin de fichier.
const virtuels = [...aIntegrer.keys()];
if (virtuels.length) {
  if (!CHECK) {
    console.error(`${virtuels.length} ingredient(s) des lots absents de ingredients.json (${virtuels.join(', ')}) : relancer avec --integrer-ingredients`);
    process.exit(1);
  }
  for (const [cle, x] of aIntegrer) ings = { ...ings, [cle]: x.fiche };
}

/* ------------------------------------ references du depot ------------------------------------ */

const genMeta = exiger(path.join(DATA, 'gen', 'meta.js'));
const ING_KEYS = Object.keys(ings);
const genIng = String(genMeta.ING_KEYS || '').split('\n');
if (!genIng.every((k, i) => ING_KEYS[i] === k)) err('ING_KEYS du catalogue genere : pas un prefixe des cles de ingredients.json');
if (genMeta.SHARD !== SHARD) err(`SHARD du catalogue genere ${genMeta.SHARD} (2048 attendu)`);
const ING_INDEX = new Map(ING_KEYS.map((k, i) => [k, i]));
const recettesLegacy = lireJson(path.join(DATA, 'recipes.json'));
const frLegacy = lireJson(path.join(DATA, 'i18n', 'fr.json'));
const idsLegacy = new Set(recettesLegacy.map((r) => r.id));
const titresLegacy = new Set(Object.values(frLegacy.recipes || {}).map((r) => norm((r && r.title) || '')));
const titresGen = new Set(Object.keys(lireJson(path.join(ROOT, 'scripts', 'menus-gen', 'registry.json'))));
const DERIVES = derivesAllergene(path.join(__dirname, '..', '..'));

/* ------------------------------------- noms des pays ------------------------------------- */

const paysNoms = fs.existsSync(PAYS_F) ? lireJson(PAYS_F) : {};
let paysAjoutes = 0;
for (const code of new Set(lots.map((l) => l.pays))) {
  if (paysNoms[code]) continue;
  const noms = {};
  for (const l of LANGS) {
    let n = null;
    try {
      n = new Intl.DisplayNames([l], { type: 'region' }).of(code.toUpperCase());
    } catch (_e) {
      n = null;
    }
    if (!n || n === code.toUpperCase()) {
      err(`pays ${code} : nom ${l} introuvable (ajouter le pays dans scripts/menus-gen/monde/pays.json)`);
      break;
    }
    noms[l] = n.replace(DASH, '-');
  }
  paysNoms[code] = noms;
  paysAjoutes++;
}

/* ------------------------------------------ recettes ------------------------------------------ */

const vusIds = new Map();
const vusTitres = new Map();
const valides = new Map(); // cle de registre -> recette preparee
let ignorees = 0;
for (const { pays, fichier, x } of lots) {
  const id = x && x.id;
  const ctx = `${pays}/${fichier} ${id}`;
  if (!ID_RE.test(id || '')) {
    err(`${ctx} : id invalide`);
    continue;
  }
  if (!FIXTURE && idsLegacy.has(id)) {
    ignorees++; // deja fusionnee dans recipes.json (ex. Senegal) : reste une recette ecrite a la main
    continue;
  }
  if (vusIds.has(id)) {
    err(`${ctx} : id deja pris par ${vusIds.get(id)}`);
    continue;
  }
  vusIds.set(id, `${pays}/${fichier}`);
  const e0 = erreurs.length;
  const sub = (m) => err(`${pays}/${m}`);
  if (!x.t || typeof x.t !== 'object' || !Array.isArray(x.t.fr)) {
    err(`${ctx} : textes absents`);
    continue;
  }
  for (const l of LANGS) {
    const t = x.t[l];
    if (!Array.isArray(t) || t.length < 4 || t.length > 7) {
      err(`${ctx} : ${l} doit etre [titre, 3 a 6 etapes]`);
      continue;
    }
    if (t.length !== x.t.fr.length) err(`${ctx} : ${l} a ${t.length - 1} etapes au lieu de ${x.t.fr.length - 1}`);
    if (t.some((s) => typeof s !== 'string' || /[\n\r\t]/.test(s) || s !== s.trim()))
      err(`${ctx} : ${l} texte avec saut de ligne, tabulation ou espaces de bord`);
  }
  if (erreurs.length > e0) continue;
  const lignes = String(x.ing || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const p = s.split(/\s+/);
      if (p.length !== 3 || !(Number(p[1]) > 0) || !Number.isFinite(Number(p[1]))) err(`${ctx} : ligne d'ingredient illisible « ${s} »`);
      return { key: p[0], qty: Number(p[1]), unit: p[2] };
    });
  if (erreurs.length > e0) continue;
  const etapesFr = x.t.fr.slice(1);
  const calc = regimesDe({ cles: lignes.map((i) => i.key).filter((k) => ings[k]), ings, derives: DERIVES, textes: etapesFr }).tags;
  for (const t of x.tags || []) {
    if (!TAGS.includes(t)) err(`${ctx} : tag inconnu ${t}`);
    else if (REGIMES.includes(t)) err(`${ctx} : tag de regime ${t} ecrit a la main (il est calcule)`);
  }
  const tags = new Set([...(x.tags || []).filter((t) => TAGS.includes(t) && !REGIMES.includes(t)), ...calc]);
  const r = {
    id,
    image: false,
    course: x.course,
    timeMin: x.timeMin,
    difficulty: x.difficulty,
    servings: 4,
    tags: TAGS.filter((t) => tags.has(t)),
    kcal: x.kcal,
    protein: x.protein,
    leftoverOk: x.leftoverOk,
    keepDays: x.keepDays,
    freezable: x.freezable,
    ingredients: lignes,
  };
  if (x.timers && typeof x.timers === 'object' && Object.keys(x.timers).length) {
    r.stepTimers = {};
    r.stepKinds = {};
    for (const [k, v] of Object.entries(x.timers)) {
      if (!Array.isArray(v) || !Number.isInteger(v[0]) || v[0] < 1 || v[0] > 65535) err(`${ctx} : minuteur ${k} invalide (secondes de 1 a 65535)`);
      if (!/^\d+$/.test(k)) err(`${ctx} : minuteur ${k} : index d'etape invalide`);
      r.stepTimers[k] = Array.isArray(v) ? v[0] : 0;
      r.stepKinds[k] = Array.isArray(v) ? v[1] : '';
    }
  }
  if (x.oven !== undefined) r.ovenTempC = x.oven;
  if (!(x.timeMin > 0 && x.timeMin <= 480)) err(`${ctx} : timeMin hors de 1 a 480`);
  if (!(x.kcal <= 1400)) err(`${ctx} : kcal par portion au-dessus de 1400`);
  if (!(x.protein <= 300)) err(`${ctx} : proteines au-dessus de 300 g`);
  const cout = verifierRecette(r, { ings, etapesFr, err: sub, derives: DERIVES });
  for (const l of LANGS) verifierTraduction(l, r, { title: x.t[l][0], steps: x.t[l].slice(1) }, etapesFr, sub);
  const nt = norm(x.t.fr[0]);
  if (!FIXTURE && titresLegacy.has(nt)) err(`${ctx} : meme titre francais qu'une recette de recipes.json`);
  if (titresGen.has(nt)) err(`${ctx} : meme titre francais qu'une recette generee (scripts/menus-gen/registry.json)`);
  if (vusTitres.has(nt)) err(`${ctx} : meme titre francais que ${vusTitres.get(nt)}`);
  vusTitres.set(nt, `${pays}/${id}`);
  if (erreurs.length > e0 || cout === null) continue;
  valides.set(`${pays}/${id}`, { pays, x, r, cout });
}
finirSiErreurs();

/* ------------------------------------ registre des ids w- ------------------------------------ */

const registre = fs.existsSync(REGISTRE) ? lireJson(REGISTRE) : {};
{
  const nums = Object.values(registre);
  const ok = nums.every((n) => Number.isInteger(n) && n >= 0) && new Set(nums).size === nums.length && nums.every((n) => n < nums.length);
  if (!ok) err(`${path.relative(ROOT, REGISTRE)} : numeros non denses ou en double (registre append-only, ne jamais l'editer)`);
}
finirSiErreurs();
const registreAvant = JSON.stringify(registre);
let nouveaux = 0;
for (const cle of valides.keys())
  if (registre[cle] === undefined) {
    registre[cle] = Object.keys(registre).length;
    nouveaux++;
  }
const N = Object.keys(registre).length;
const cases = new Array(N).fill(null);
for (const [cle, n] of Object.entries(registre)) cases[n] = valides.get(cle) || null;
const retirees = cases.filter((c) => !c).length;

/* --------------------------------------- calcul des cases --------------------------------------- */

// Famille de plat et ingredients principaux : reprises de build-menus.js (familleDe, principaux).
const FAMILLES_REGLES = [
  ['curry', /(^|-)(curry|dahl|tikka|tajine|yassa)(-|$)/],
  ['chili', /(^|-)chili(-|$)/],
  ['risotto', /(^|-)risotto(-|$)/],
  ['gratin', /(^|-)(gratin|tartiflette|hachis|moussaka|lasagnes?)(-|$)/],
  ['soupe', /(^|-)(soupe|veloute|gaspacho)(-|$)/],
  ['salade', /(^|-)salade(-|$)/],
  ['pizza', /(^|-)(pizza|pizzas)(-|$)/],
  ['tarte', /(^|-)(quiche|tarte|feuilletes?)(-|$)/],
  ['sandwich', /(^|-)(wraps?|tacos|quesadillas|fajitas|gyros|burgers?|croque|bruschettas?|galettes?)(-|$)/],
  ['pates', /(^|-)(pates|spaghettis|tagliatelles|macaronis|gnocchi|nouilles|boulettes)(-|$)/],
  ['omelette', /(^|-)(omelette|tortilla|shakshuka|oeufs)(-|$)/],
  ['riz', /(^|-)(riz|paella)(-|$)/],
  ['four', /(^|-)(roti|papillote|nuggets|brochettes|fish)(-|$)/],
];
const FAMILLES = String(genMeta.FAMILIES || '').split('\n');
function familleDe(titre) {
  const s = slug(titre);
  for (const [nom, re] of FAMILLES_REGLES) if (re.test(s)) return FAMILLES.indexOf(nom) + 1;
  return 0;
}
function principaux(lignes) {
  const NEUTRE = new Set([
    'riz', 'pates', 'semoule', 'boulgour', 'nouilles', 'nouilles-riz', 'pates-lasagne', 'baguette', 'tortilla', 'pain-burger', 'pain-mie', 'pain-pita',
    'oignon', 'ail', 'echalote', 'citron', 'tomate-concassee', 'concentre-tomate', 'lait-coco', 'lait', 'creme', 'creme-fraiche', 'beurre',
    'fromage-rape', 'farine', 'sucre', 'chapelure', 'pate-feuilletee', 'pate-brisee', 'persil', 'coriandre', 'basilic', 'menthe', 'ciboulette',
    'gingembre', 'herbes', 'tahini', 'olives',
  ]);
  const PULSES = new Set(['pois-chiches', 'lentilles', 'haricots-rouges', 'tofu']);
  const sc = [];
  for (const l of lignes) {
    if (l.optional) continue;
    const f = ings[l.key];
    if (f.pantry || NEUTRE.has(l.key)) continue;
    const amt = l.unit === 'cs' ? l.qty * 15 : l.unit === 'cc' ? l.qty * 5 : l.qty;
    let w = l.unit === 'u' ? amt * 80 : amt;
    if (f.aisle === 'viandes-poissons') w += 10000;
    else if (PULSES.has(l.key)) w += 5000;
    sc.push([l.key, w]);
  }
  sc.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  const top = sc.slice(0, 2).map((x) => ING_INDEX.get(x[0]) + 1);
  return [top[0] || 0, top[1] || 0];
}
// Sous-categorie (colonne sub) : le format des lots ne la porte pas ; deduite du type de repas, du titre et des ingredients.
const SUBS = genMeta.SUBS;
if (!Array.isArray(genMeta.COURSES) || genMeta.COURSES.some((x, i) => COURSES[i] !== x))
  err(`COURSES du catalogue genere ${JSON.stringify(genMeta.COURSES)} : doivent prefixer ${JSON.stringify(COURSES)}`);
function sousCategorie(r, titreFr) {
  const t = ` ${norm(titreFr)} `;
  const a = (re) => re.test(t);
  if (r.course === 'dessert') return a(/ (gateau|gateaux|cake|cakes|biscuits?|cookies?|brownies?|muffins?|tarte|tartes|madeleines?|financiers?) /) ? 'gateaux' : 'desserts';
  if (r.course === 'petit-dejeuner') return 'petit_dejeuner';
  if (r.course === 'boisson') return 'boissons';
  let mer = false;
  let viande = false;
  for (const l of r.ingredients) {
    const f = ings[l.key];
    const al = f.allergens || [];
    if (al.includes('poisson') || al.includes('crustaces')) mer = true;
    else if (f.aisle === 'viandes-poissons') viande = true;
  }
  if (r.course === 'entree') {
    if (a(/ (soupe|veloute|potage|bouillon|gaspacho|gazpacho) /)) return 'soupes';
    if (a(/ salades? /)) return 'salades';
    return 'aperitif';
  }
  if (a(/ salades? /)) return 'salades';
  return mer ? 'poissons' : viande ? 'viandes' : 'vegetarien';
}

const FIELDS = [...genMeta.FIELDS, ...CHAMPS_MONDE];
const PAYS = [...new Set(cases.filter(Boolean).map((c) => c.pays))].sort();
const paires = new Map();
for (const c of cases)
  if (c)
    for (const l of c.r.ingredients) {
      const k = `${l.qty}:${l.unit}`;
      if (!paires.has(k)) paires.set(k, paires.size);
    }
const ING_BITS = Math.max(9, bitsPour(ING_KEYS.length));
const PAIR_BITS = bitsPour(paires.size);
const LINE_W = ING_BITS + PAIR_BITS + 1 <= 18 ? 3 : 4;
if (ING_BITS + PAIR_BITS + 1 > 24) err(`${ING_KEYS.length} ingredients et ${paires.size} couples : trop pour 4 caracteres par ligne`);
const nbBlocs = Math.ceil(N / SHARD);
const blocs = Array.from({ length: nbBlocs }, () => ({ hdr: {}, lignes: [], minuteurs: [], titres: { fr: [], en: [] } }));
for (const b of blocs) for (const [nom] of FIELDS) b.hdr[nom] = [];
const textes = Object.fromEntries(LANGS.map((l) => [l, { titres: new Array(N).fill(''), etapes: new Array(N).fill('') }]));

for (let n = 0; n < N; n++) {
  const c = cases[n];
  const b = blocs[(n / SHARD) | 0];
  const ctx = `w-${n.toString(36)}`;
  if (!c) {
    for (const [nom, w] of FIELDS) b.hdr[nom].push(enc(nom === 'flags' ? 4 : 0, w, ctx));
    for (const l of EMBARQUEES) b.titres[l].push('');
    continue;
  }
  const { r, x, pays, cout } = c;
  const nStep = x.t.fr.length - 1;
  let alg = 0;
  for (const l of r.ingredients) for (const a of ings[l.key].allergens || []) alg |= 1 << ALG_KEYS.indexOf(a);
  const [m1, m2] = principaux(r.ingredients);
  const vals = {
    course: COURSES.indexOf(r.course),
    sub: SUBS.indexOf(sousCategorie(r, x.t.fr[0])),
    family: familleDe(x.t.fr[0]),
    tags: TAGS.reduce((m, t, i) => (r.tags.includes(t) ? m + Math.pow(2, i) : m), 0),
    time: Math.ceil(r.timeMin / 5),
    diff: r.difficulty - 1,
    kcal: Math.round(r.kcal / 10),
    prot: Math.round(r.protein),
    keep: r.keepDays,
    flags: (r.leftoverOk ? 1 : 0) | (r.freezable ? 2 : 0) | (r.tags.includes('four') ? 8 : 0),
    cost: Math.min(4095, Math.round((cout / 4) * 10)),
    alg,
    nIng: r.ingredients.length,
    nStep,
    nPhr: nStep, // une entree de minuteur par etape (pas de dictionnaire de phrases)
    main1: m1,
    main2: m2,
    serv: 4,
    pays: PAYS.indexOf(pays) + 1,
    oven: r.ovenTempC ? Math.round(r.ovenTempC / 5) : 0,
  };
  for (const [nom, w] of FIELDS) {
    if (vals[nom] === undefined) err(`${ctx} : champ ${nom} sans valeur`);
    b.hdr[nom].push(enc(vals[nom], w, `${ctx} ${nom}`));
  }
  for (const l of r.ingredients) b.lignes.push(enc(ING_INDEX.get(l.key) + paires.get(`${l.qty}:${l.unit}`) * Math.pow(2, ING_BITS), LINE_W, ctx));
  for (let k = 0; k < nStep; k++) {
    const sec = r.stepTimers && r.stepTimers[k] ? r.stepTimers[k] : 0;
    const g = sec ? GENRES.indexOf(r.stepKinds[k]) + 1 : 0;
    b.minuteurs.push(enc(g * 65536 + sec, TIMER_W, ctx));
  }
  for (const l of EMBARQUEES) b.titres[l].push(x.t[l][0]);
  for (const l of LANGS) {
    textes[l].titres[n] = x.t[l][0];
    textes[l].etapes[n] = x.t[l].slice(1).join('\t');
  }
}
finirSiErreurs();

/* ---------------------------------------- fichiers ---------------------------------------- */

const corpsCdn = new Map(); // chemin relatif sans HASH -> corps (sans en-tete)
for (const l of LANGS) {
  if (!EMBARQUEES.includes(l)) corpsCdn.set(`${l}/titres.txt`, textes[l].titres.join('\n'));
  for (let j = 0; j * TRANCHE < N; j++) corpsCdn.set(`${l}/etapes-${j}.txt`, textes[l].etapes.slice(j * TRANCHE, (j + 1) * TRANCHE).join('\n'));
}
const h = crypto.createHash('sha1');
h.update(`monde;${N};${TRANCHE}\n`);
for (const [k, v] of corpsCdn) h.update(`${k}\n${v}\n`);
const HASH = N ? h.digest('hex').slice(0, 12) : '0';
const fichiersCdn = new Map();
for (const [k, v] of corpsCdn) {
  const j = /etapes-(\d+)\.txt$/.exec(k);
  fichiersCdn.set(`${HASH}/${k}`, `${HASH};${N}${j ? `;${j[1]}` : ''}\n${v}`);
}

const entete = '// Fichier genere par scripts/menus-gen/build-monde.js : ne pas modifier a la main.\n';
const js = (v) => `${entete}module.exports = ${JSON.stringify(v)};\n`;
const meta = {
  VERSION: 1,
  N,
  HASH,
  SHARD,
  TRANCHE,
  LINE_W,
  ING_BITS,
  PAIR_BITS,
  TIMER_W,
  FIELDS,
  COURSES, // ceux de gen en préfixe, puis boisson (lots de boissons du monde)
  SUBS,
  TAGS: genMeta.TAGS,
  ALG_KEYS: genMeta.ALG_KEYS,
  FAMILIES: genMeta.FAMILIES,
  ING_KEYS: ING_KEYS.join('\n'),
  PAIRS: [...paires.keys()].join('|'),
  STEP_META: GENRES.join('|'),
  LANGS,
  LANGS_EMB: EMBARQUEES,
  PAYS: PAYS.join('|'),
  PAYS_NOMS: Object.fromEntries(LANGS.map((l) => [l, PAYS.map((p) => paysNoms[p][l]).join('\n')])),
};
const sorties = new Map();
sorties.set('meta.js', `${entete}module.exports = ${JSON.stringify({ ...meta, FIELDS: '@FIELDS@' }, null, 1).replace('"@FIELDS@"', JSON.stringify(FIELDS))};\n`);
blocs.forEach((b, k) => {
  sorties.set(`hdr-${k}.js`, js(Object.fromEntries(FIELDS.map(([nom]) => [nom, b.hdr[nom].join('')]))));
  sorties.set(`lines-${k}.js`, js(b.lignes.join('')));
  sorties.set(`minuteurs-${k}.js`, js(b.minuteurs.join('')));
  for (const l of EMBARQUEES) sorties.set(`titres-${l}-${k}.js`, js(b.titres[l].join('\n')));
});
{
  const L = [entete.trim(), '/* eslint-disable global-require */', `const NB_BLOCS = ${nbBlocs};`];
  const sw = (nom, prefixe) =>
    L.push(
      `function ${nom}(k) {`,
      '  switch (k) {',
      ...blocs.map((_, k) => `    case ${k}:\n      return require('./${prefixe}${k}');`),
      '    default:',
      '      return null;',
      '  }',
      '}'
    );
  sw('hdr', 'hdr-');
  sw('lines', 'lines-');
  sw('timers', 'minuteurs-');
  L.push('function titles(lang, k) {', '  switch (lang) {');
  for (const l of EMBARQUEES)
    L.push(`    case '${l}':`, '      switch (k) {', ...blocs.map((_, k) => `        case ${k}:\n          return require('./titres-${l}-${k}');`), '        default:', '          return null;', '      }');
  L.push('    default:', '      return null;', '  }', '}');
  L.push(`module.exports = { LANGS: ${JSON.stringify(EMBARQUEES).replace(/"/g, "'").replace(/,/g, ', ')}, NB_BLOCS, hdr, lines, timers, titles };`);
  sorties.set('loaders.js', L.join('\n') + '\n');
}
for (const [f, v] of sorties) if (Buffer.byteLength(v) > MAX_FICHIER) err(`${f} : ${Buffer.byteLength(v)} octets, plus de 350 Ko`);
finirSiErreurs();

/* ---------------------------------------- ecriture ---------------------------------------- */

const MOTIF = /^(meta|loaders|hdr-\d+|lines-\d+|minuteurs-\d+|titres-[a-z]{2}-\d+)\.js$/;
const existants = fs.existsSync(SORTIE) ? fs.readdirSync(SORTIE).filter((f) => MOTIF.test(f)) : [];
const ecarts = [];
for (const [f, v] of sorties) {
  const p = path.join(SORTIE, f);
  if (!fs.existsSync(p) || lire(p) !== v) ecarts.push(f);
}
for (const f of existants) if (!sorties.has(f)) ecarts.push(`${f} (en trop)`);
const poids = [...sorties.values()].reduce((s, v) => s + Buffer.byteLength(v), 0);
const resume =
  `${N - retirees} recette(s) du monde sur ${N} case(s) (${retirees} retiree(s)), ${PAYS.length} pays, ${ING_KEYS.length} ingredients ` +
  `(${virtuels.length} a integrer), ${paires.size} couples, ${ignorees} recette(s) deja dans recipes.json ignoree(s), HASH ${HASH}, ` +
  `embarque ${(poids / 1024).toFixed(0)} Ko`;

if (CHECK) {
  console.log(`Controle OK : ${resume}`);
  if (nouveaux) console.log(`${nouveaux} nouvel(le)s recette(s) sans id dans le registre`);
  if (ecarts.length) console.log(`A regenerer (build-monde.js sans --check) : ${ecarts.length} fichier(s) differents (${ecarts.slice(0, 8).join(', ')}${ecarts.length > 8 ? '...' : ''})`);
  else console.log(`${path.relative(ROOT, SORTIE)} a jour`);
  process.exit(0);
}

fs.mkdirSync(SORTIE, { recursive: true });
for (const f of existants) if (!sorties.has(f)) fs.unlinkSync(path.join(SORTIE, f));
for (const [f, v] of sorties) fs.writeFileSync(path.join(SORTIE, f), v);
if (JSON.stringify(registre) !== registreAvant) {
  fs.mkdirSync(path.dirname(REGISTRE), { recursive: true });
  fs.writeFileSync(REGISTRE, JSON.stringify(registre, null, 1) + '\n');
}
if (paysAjoutes) {
  const tri = Object.fromEntries(Object.keys(paysNoms).sort().map((k) => [k, paysNoms[k]]));
  fs.mkdirSync(path.dirname(PAYS_F), { recursive: true });
  fs.writeFileSync(PAYS_F, JSON.stringify(tri, null, 1) + '\n');
}
if (N) {
  const dossier = path.join(CDN, HASH);
  fs.rmSync(dossier, { recursive: true, force: true });
  for (const [f, v] of fichiersCdn) {
    fs.mkdirSync(path.dirname(path.join(CDN, f)), { recursive: true });
    fs.writeFileSync(path.join(CDN, f), v);
  }
}
console.log(`Ecrit : ${resume}`);
console.log(`${path.relative(ROOT, SORTIE)} : ${sorties.size} fichier(s) ; CDN : ${N ? `${fichiersCdn.size} fichier(s) dans ${path.relative(ROOT, path.join(CDN, HASH))}` : 'rien (aucune recette)'}`);
if (nouveaux) console.log(`${nouveaux} id(s) ajoute(s) au registre ${path.relative(ROOT, REGISTRE)}`);
// groupes de l'écran Découvrir (data/menus/groupes.js), recalculés sur le segment qui vient d'être écrit
if (SORTIE === path.join(DATA, 'monde') || SORTIE === path.join(DATA, 'monde-fixture'))
  require('./build-groupes').main(SORTIE === path.join(DATA, 'monde') ? [] : ['--fixture']);
