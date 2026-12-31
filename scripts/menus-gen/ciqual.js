#!/usr/bin/env node
// Valeurs nutritionnelles des ingrédients (pour 100 g) tirées de la table Ciqual de l'Anses.
// Déterministe : même table et même correspondance = même fichier, octet pour octet.
//
// Source : table de composition nutritionnelle des aliments Ciqual 2020, Anses, version du 07/07/2020,
// format XML (XML_2020_07_07.zip), licence Ouverte Etalab 2.0. Pages :
//   https://www.data.gouv.fr/fr/datasets/table-de-composition-nutritionnelle-des-aliments-ciqual/
//   https://ciqual.anses.fr/ (onglet Téléchargement)
// Le fichier est téléchargé à la main dans un dossier hors dépôt, puis dézippé (aucun compte).
// Ingrédients ajoutés ensuite (recettes du monde, 29/11/2026) : table Ciqual 2025, Anses (version du 03/11/2025),
// format XML (alim_2025_11_03.xml, compo_2025_11_03.xml), licence Ouverte Etalab 2.0, dépôt de l'Anses sur
// l'entrepôt Recherche Data Gouv : https://doi.org/10.57745/RDMHWY . Les valeurs Ciqual 2020 déjà en place
// ne changent pas : sans dossier 2020, leurs lignes sont reprises telles quelles de data/menus/nutrients.json.
//
// Usage :
//   node scripts/menus-gen/ciqual.js [<dossier-xml-2020>] --ciqual2025 <dossier-xml-2025>
//                                                                  écrit data/menus/nutrients.json et affiche
//                                                                  le rapport (écarts avec les kcal existantes)
//   ... --check                                                    recalcule et compare au fichier du dépôt
//   ... --usda <dossier-csv-fdc>                                   ingrédients absents de Ciqual : USDA FoodData
//                                                                  Central et compositions (voir plus bas)
//   ... --chercher <mots...>                                       liste les aliments Ciqual (table 2025 si
//                                                                  donnée, sinon 2020) dont le nom contient
//                                                                  tous les mots (aide à la correspondance)
//
// Correspondance relue ingrédient par ingrédient : scripts/menus-gen/sources/ciqual-correspondance.json
//   { "<clé ingrédient>": <code aliment Ciqual 2020> | { "ciqual2025": <code aliment Ciqual 2025> } | null, ... }
//   null = aucune correspondance sûre, pas de valeur.
//   Ingrédients absents de Ciqual (01/12/2026) : { "usda": <fdc_id USDA FoodData Central> } ou, pour une épice
//   composée ou une pâte de curry sans fiche, { "composition": [["ciqual2025" | "usda", <code>, <g pour 100 g>], ...] }
//   (moyenne pondérée, total 100 g) ; sans --usda, leurs lignes sont reprises telles quelles de nutrients.json.
//   Ingrédients sans aliment Ciqual ni fiche USDA relue (14/12/2026) : { "estimation": [kj, kcal, lipides, saturés,
//   glucides, sucres, fibres, protéines, sel] }, valeurs moyennes estimées écrites telles quelles, colonne ciqual
//   « estimation ».
//   Ce fichier est écrit par node scripts/menus-gen/ciqual-correspondance-source.js (codes retenus, notes et
//   choix relus dans scripts/menus-gen/sources/ciqual-notes.json).
// Énergie absente de Ciqual (aliments génériques) : calculée par les coefficients du règlement UE 1169/2011.
// Les valeurs « traces » valent 0 ; « < x » vaut x / 2 ; « - » (non renseigné) reste inconnu (null).
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const CORRESP = path.join(__dirname, 'sources', 'ciqual-correspondance.json');
const CORRESP_GEN = path.join(__dirname, 'sources', 'correspondance-ingredients.json');
const INGREDIENTS = path.join(ROOT, 'data', 'menus', 'ingredients.json');
const OUT = path.join(ROOT, 'data', 'menus', 'nutrients.json');

// Ordre des colonnes du fichier écrit, et constituant Ciqual de chacune.
const CHAMPS = [
  ['kj', 327], // énergie, règlement UE 1169/2011 (kJ)
  ['kcal', 328], // énergie, règlement UE 1169/2011 (kcal)
  ['lipides', 40000],
  ['satures', 40302], // AG saturés
  ['glucides', 31000],
  ['sucres', 32000],
  ['fibres', 34100],
  ['proteines', 25000], // protéines, N x facteur de Jones
  ['sel', 10004], // sel chlorure de sodium
];
// Énergie de secours quand celle du règlement UE manque : N x facteur de Jones, avec fibres.
const KJ_SECOURS = 332;
const KCAL_SECOURS = 333;
const ALCOOL = 60000;
const ACIDES = 65000; // acides organiques
const POLYOLS = 34000;
const CODES = new Set([
  ...CHAMPS.map((c) => c[1]),
  KJ_SECOURS,
  KCAL_SECOURS,
  ALCOOL,
  ACIDES,
  POLYOLS,
]);
// Écart toléré avec les kcal et protéines déjà utilisées par le générateur : au-delà, à revoir.
const SEUIL_ECART = 0.25;
// Poids d'une pièce (unité « u », partie mangée) des ingrédients ajoutés que le générateur ne pèse pas.
const POIDS_PIECE_AJOUTS = {
  nori: 3, // feuille de nori
  'pain-seigle': 40, // tranche, comme pain-campagne
  'tortilla-mais': 30,
  'epi-mais': 100, // grains d'un épi
  chouchou: 300,
  huitre: 10, // chair d'une huître moyenne
  'papaye-verte': 700, // chair d'une papaye verte moyenne
  'feuilles-wonton': 8, // feuille de 9 cm de côté, USDA FDC 172802 (portion « wrapper, wonton »)
  laurier: 0.2, // feuille séchée
  'pain-pita': 60,
  'feuille-brick': 10,
  'galette-riz': 10, // feuille de 22 cm, sèche
  'pain-hot-dog': 50, // valeurs nutritionnelles de pain-burger (même pain au lait)
  // ingrédients à valeurs estimées (14/12/2026)
  biscotte: 10,
  bagel: 90,
  'pain-azyme': 30, // feuille
  escargots: 8, // escargot avec sa coquille
  homard: 500, // homard entier, valeurs rapportées au poids avec carapace
  andouillette: 150,
  'mere-kombucha': 200, // mère avec son liquide
  'fleur-sureau': 10, // ombelle
  'boyau-porc': 15, // longueur pour une fournée
  'boyau-mouton': 10,
  // 24/12/2026, fêtes du monde
  caille: 180, // caille prête à cuire, avec os
  langouste: 500, // valeurs rapportées au poids avec carapace
  'boudin-blanc': 125,
  croissant: 60,
  kaki: 170,
  // 31/12/2026, remplaçants
  'yaourt-soja': 125,
  'pain-sans-gluten': 30, // tranche
  'bouillon-legumes': 10,
};

function echec(msg) {
  process.stderr.write(`ciqual : ${msg}\n`);
  process.exit(1);
}

// Table 2020 publiée en windows-1252 ; table 2025 en UTF-8 avec BOM et entités XML (« &lt; 0,5 »).
let ENTITES = false;
const lire = (f) => {
  if (!fs.existsSync(f)) echec(`fichier introuvable : ${f}`);
  const b = fs.readFileSync(f);
  ENTITES = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf;
  return ENTITES ? b.toString('utf8', 3) : b.toString('latin1');
};
const XML = { lt: '<', gt: '>', amp: '&', apos: "'", quot: '"' };
const texte = (t) => (ENTITES ? t.replace(/&(lt|gt|amp|apos|quot);/g, (_, e) => XML[e]) : t);
const champ = (bloc, nom) => {
  const m = new RegExp(`<${nom}>([^<]*)</${nom}>`).exec(bloc);
  return m ? texte(m[1]).trim() : null;
};
const fichier = (dir, prefixe) => {
  const f = fs.readdirSync(dir).find((n) => n.startsWith(prefixe) && n.endsWith('.xml'));
  if (!f) echec(`${prefixe}*.xml absent de ${dir}`);
  return path.join(dir, f);
};

/** Valeur Ciqual en nombre : « 2,5 » 2.5 ; « traces » 0 ; « < 0,5 » 0.25 ; « - » ou vide null. */
function valeur(txt) {
  if (txt === null) return null;
  const t = txt.trim().toLowerCase();
  if (!t || t === '-') return null;
  if (t === 'traces') return 0;
  const m = /^(<)?\s*([0-9]+(?:,[0-9]+)?)$/.exec(t);
  if (!m) return null;
  const v = Number(m[2].replace(',', '.'));
  return m[1] ? v / 2 : v;
}

function lireTable(dir) {
  const aliments = new Map(); // code -> { code, nom, grp }
  const alimXml = lire(fichier(dir, 'alim_2'));
  for (const b of alimXml.split('<ALIM>').slice(1)) {
    const code = Number(champ(b, 'alim_code'));
    aliments.set(code, {
      code,
      nom: champ(b, 'alim_nom_fr'),
      grp: champ(b, 'alim_ssssgrp_code') || champ(b, 'alim_ssgrp_code'),
      v: {},
    });
  }
  const compo = lire(fichier(dir, 'compo_'));
  const re =
    /<COMPO>\s*<alim_code>([^<]*)<\/alim_code>\s*<const_code>([^<]*)<\/const_code>\s*<teneur>([^<]*)<\/teneur>/g;
  let m;
  let n = 0;
  while ((m = re.exec(compo))) {
    n++;
    const cc = Number(m[2]);
    if (!CODES.has(cc)) continue;
    const a = aliments.get(Number(m[1]));
    if (a) a.v[cc] = valeur(texte(m[3]));
  }
  if (aliments.size < 3000 || n < 100000)
    echec(`table incomplète (${aliments.size} aliments, ${n} teneurs)`);
  return aliments;
}

const sansAccents = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function chercher(aliments, mots) {
  const ms = mots.map(sansAccents);
  for (const a of aliments.values()) {
    const n = sansAccents(a.nom);
    if (ms.every((w) => n.includes(w)))
      console.log(
        [
          a.code,
          a.nom,
          ...CHAMPS.map(([c, cc]) => `${c} ${a.v[cc]}`),
          `kcal-fibres ${a.v[KCAL_SECOURS]}`,
        ].join('\t')
      );
  }
}

const arrondi = (v) => (v === null || v === undefined ? null : Math.round(v * 100) / 100);

// Kcal et protéines pour 100 g déjà utilisées par le générateur (par clé, valeur la plus fréquente).
function existantes() {
  const out = {};
  for (const e of JSON.parse(fs.readFileSync(CORRESP_GEN, 'utf8'))) {
    if (!e.nutrition || !(e.nutrition.kcal_100 >= 0)) continue;
    (out[e.cle] = out[e.cle] || []).push(e.nutrition);
  }
  return out;
}

// Poids d'une pièce (unité « u ») utilisé par le générateur pour ses kcal (g_par_u), quand il est unique.
function poidsPieces() {
  const par = {};
  for (const e of JSON.parse(fs.readFileSync(CORRESP_GEN, 'utf8'))) {
    const g = e.nutrition && e.nutrition.g_par_u;
    if (g > 0) (par[e.cle] = par[e.cle] || new Set()).add(g);
  }
  const out = {};
  for (const [k, s] of Object.entries(par)) if (s.size === 1) out[k] = [...s][0];
  return out;
}

// Coefficients du règlement UE 1169/2011 (annexe XIV), kcal et kJ par gramme : énergie calculée quand
// Ciqual ne la donne pas (aliments génériques dont un constituant mineur manque).
const COEF = [
  [25000, 4, 17], // protéines
  [31000, 4, 17], // glucides
  [40000, 9, 37], // lipides
  [34100, 2, 8], // fibres
  [ALCOOL, 7, 29],
  [ACIDES, 3, 13],
  [POLYOLS, 2.4, 10],
];
function energieCalculee(v) {
  // au moins deux des trois (protéines, glucides, lipides) connus ; un constituant non renseigné vaut 0
  if (COEF.slice(0, 3).filter(([cc]) => v[cc] === null || v[cc] === undefined).length > 1)
    return null;
  let kcal = 0;
  let kj = 0;
  for (const [cc, c, j] of COEF) {
    kcal += (v[cc] || 0) * c;
    kj += (v[cc] || 0) * j;
  }
  return [Math.round(kj * 10) / 10, Math.round(kcal * 10) / 10];
}

/** Valeurs d'un ingrédient : le premier aliment qui a la valeur la donne (liste de codes possible). */
function valeursDe(k, codes, aliments) {
  const as = codes.map((c) => {
    const a = aliments.get(c);
    if (!a) echec(`${k} : aliment Ciqual ${c} introuvable`);
    return a;
  });
  const v = {};
  for (const cc of CODES) {
    const a = as.find((x) => x.v[cc] !== null && x.v[cc] !== undefined);
    v[cc] = a ? a.v[cc] : null;
  }
  const ligne = CHAMPS.map(([, cc]) => arrondi(v[cc]));
  // Énergie du règlement UE absente : énergie avec fibres de Ciqual, sinon calculée par les coefficients UE.
  if (ligne[1] === null) {
    const kc = v[KCAL_SECOURS];
    const kj = v[KJ_SECOURS];
    const calc = kc === null || kc === undefined ? energieCalculee(v) : null;
    ligne[0] = calc ? calc[0] : arrondi(kj);
    ligne[1] = calc ? calc[1] : arrondi(kc);
  }
  if (ligne[0] === null && ligne[1] !== null) ligne[0] = Math.round(ligne[1] * 4.184);
  if (ligne[1] === null) echec(`${k} : aliment Ciqual ${codes.join(', ')} sans énergie`);
  return { ligne, nom: as[0].nom };
}

/* ------------------------ USDA FoodData Central (repli quand Ciqual n'a rien) ------------------------ */
// CSV publics de FoodData Central (U.S. Department of Agriculture, Agricultural Research Service, domaine
// public CC0 1.0), https://fdc.nal.usda.gov/download-datasets : jeux Foundation, SR Legacy et Survey (FNDDS),
// chacun dézippé dans un sous-dossier du dossier donné à --usda (food.csv, food_nutrient.csv et nutrient.csv lus).
// En dernier recours, jeu Branded (étiquettes de marques, FoodData_Central_branded_food_csv_2025-04-24) : trop
// gros pour être lu entier, on n'en garde dans un sous-dossier que les lignes des fdc_id retenus (mêmes fichiers).
const USDA_TYPES = new Set([
  'foundation_food',
  'sr_legacy_food',
  'survey_fndds_food',
  'branded_food',
]);
// Colonne du fichier écrit -> nutriments FDC, le premier présent l'emporte (énergie : Energy, sinon
// Atwater spécifique, sinon Atwater général ; sucres : Sugars Total, sinon Total NLEA). Sel = sodium x 2,5.
const USDA_N = {
  kj: [1062],
  kcal: [1008, 2048, 2047],
  lipides: [1004],
  satures: [1258],
  glucides: [1005],
  sucres: [2000, 1063],
  fibres: [1079],
  proteines: [1003],
  sel: [1093],
};
const USDA_CODES = new Set(Object.values(USDA_N).flat());

function csvLigne(l) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < l.length; i++) {
    const ch = l[i];
    if (q) {
      if (ch === '"' && l[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function fichiersCsv(dir, nom, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) fichiersCsv(p, nom, acc);
    else if (e.name === nom) acc.push(p);
  }
  return acc;
}

function lireUsda(dir) {
  const aliments = new Map(); // fdc_id -> { code, nom, type, n: { nutrient_id: valeur } }
  for (const f of fichiersCsv(dir, 'food.csv')) {
    const ls = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    for (const l of ls.slice(1)) {
      if (!l) continue;
      const [id, type, nom] = csvLigne(l);
      if (USDA_TYPES.has(type)) aliments.set(Number(id), { code: Number(id), nom, type, n: {} });
    }
    const fn = path.join(path.dirname(f), 'food_nutrient.csv');
    if (!fs.existsSync(fn)) echec(`food_nutrient.csv absent de ${path.dirname(f)}`);
    // le jeu Survey (FNDDS) note le numéro du nutriment (nutrient_nbr, 208 pour l'énergie...) au lieu de son id
    const parNbr = {};
    const fnu = path.join(path.dirname(f), 'nutrient.csv');
    for (const l of fs.readFileSync(fnu, 'utf8').split(/\r?\n/).slice(1)) {
      const [id, , , nbr] = csvLigne(l);
      if (/^[0-9]+$/.test(nbr || '')) parNbr[Number(nbr)] = Number(id);
    }
    for (const l of fs.readFileSync(fn, 'utf8').split(/\r?\n/).slice(1)) {
      const m = /^"[^"]*","([0-9]+)","([0-9]+)","([^"]*)"/.exec(l);
      if (!m) continue;
      const id = Number(m[2]) < 1000 ? parNbr[Number(m[2])] : Number(m[2]);
      if (!USDA_CODES.has(id)) continue;
      const a = aliments.get(Number(m[1]));
      if (a && m[3] !== '') a.n[id] = Number(m[3]);
    }
  }
  if (aliments.size < 8000) echec(`tables USDA incomplètes (${aliments.size} aliments)`);
  return aliments;
}

const ligneUsdaBrute = (a) => {
  const ligne = CHAMPS.map(([c]) => {
    const id = USDA_N[c].find((n) => a.n[n] !== undefined);
    if (id === undefined) return null;
    return c === 'sel' ? arrondi((a.n[id] * 2.5) / 1000) : arrondi(a.n[id]);
  });
  if (ligne[0] === null && ligne[1] !== null) ligne[0] = Math.round(ligne[1] * 4.184);
  return ligne;
};

/** Ligne (ordre de CHAMPS) d'un aliment USDA, pour 100 g. */
function ligneUsda(k, code, usda) {
  const a = usda.get(code);
  if (!a) echec(`${k} : aliment USDA FDC ${code} introuvable`);
  const ligne = ligneUsdaBrute(a);
  if (ligne[1] === null) echec(`${k} : aliment USDA FDC ${code} sans énergie`);
  return { ligne, nom: `${a.nom} (${a.type})` };
}

function chercherUsda(usda, mots) {
  const ms = mots.map(sansAccents);
  for (const a of usda.values()) {
    const n = sansAccents(a.nom);
    if (ms.every((w) => n.includes(w)))
      console.log(
        [`fdc:${a.code}`, a.type, a.nom, ...ligneUsda('?', a.code, usda).ligne].join('\t')
      );
  }
}

/**
 * Ligne d'un ingrédient pris dans USDA FDC ({ usda: fdc_id }) ou composé ({ composition: [[source, code, g], ...] },
 * source « ciqual2025 » ou « usda », g pour 100 g, total 100) : moyenne pondérée, null pour un nutriment
 * qu'un composant n'a pas. null si une table nécessaire n'est pas donnée.
 */
function ligneRepli(k, c, t2025, usda) {
  if (c.usda !== undefined) {
    if (!Number.isInteger(c.usda)) echec(`${k} : code USDA FDC invalide`);
    return usda ? ligneUsda(k, c.usda, usda) : null;
  }
  const parts = c.composition;
  if (!Array.isArray(parts) || !parts.length) echec(`${k} : composition invalide`);
  for (const p of parts)
    if (!['ciqual2025', 'usda'].includes(p[0]) || !Number.isInteger(p[1]) || !(p[2] > 0))
      echec(`${k} : composant invalide ${JSON.stringify(p)}`);
  const total = parts.reduce((s, p) => s + p[2], 0);
  if (Math.abs(total - 100) > 1e-9) echec(`${k} : composition à ${total} g au lieu de 100`);
  if (parts.some((p) => p[0] === 'usda') && !usda) return null;
  if (parts.some((p) => p[0] === 'ciqual2025') && !t2025) return null;
  const ls = parts.map(([src, code]) =>
    src === 'usda' ? ligneUsda(k, code, usda).ligne : valeursDe(k, [code], t2025).ligne
  );
  const ligne = CHAMPS.map((_, i) =>
    ls.some((l) => l[i] === null)
      ? null
      : arrondi(ls.reduce((s, l, j) => s + (l[i] * parts[j][2]) / 100, 0))
  );
  return { ligne, nom: `composition de ${parts.length} aliments` };
}

function construire(t2020, t2025, usda) {
  const ings = JSON.parse(fs.readFileSync(INGREDIENTS, 'utf8'));
  const corr = JSON.parse(fs.readFileSync(CORRESP, 'utf8'));
  const cles = Object.keys(ings);
  for (const k of cles) if (!(k in corr)) echec(`ingrédient sans ligne de correspondance : ${k}`);
  for (const k of Object.keys(corr))
    if (!k.startsWith('_') && !(k in ings)) echec(`correspondance pour une clé inconnue : ${k}`);
  const pieces = poidsPieces();
  for (const [k, g] of Object.entries(POIDS_PIECE_AJOUTS)) if (!(k in pieces)) pieces[k] = g;
  // sans table 2020 : lignes Ciqual 2020 reprises du fichier en place
  const enPlaceTout = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')).valeurs : {};
  const enPlace = t2020 ? null : enPlaceTout;
  let n2025 = 0;
  let nRepli = 0;
  let nEstim = 0;
  const valeurs = {};
  const ecarts = [];
  const sans = [];
  const ex = existantes();
  for (const k of cles) {
    const c = corr[k];
    if (c === null) {
      sans.push(k);
      continue;
    }
    // valeurs estimées, écrites telles quelles dans la correspondance
    if (typeof c === 'object' && !Array.isArray(c) && c.estimation) {
      const e = c.estimation;
      if (
        !Array.isArray(e) ||
        e.length !== CHAMPS.length ||
        e.some((x) => x !== null && typeof x !== 'number')
      )
        echec(`${k} : estimation invalide`);
      nEstim++;
      valeurs[k] = [...e, 'estimation'];
      continue;
    }
    // USDA FDC ou composition pondérée ; sans les tables, ligne reprise du fichier en place
    if (typeof c === 'object' && !Array.isArray(c) && (c.usda !== undefined || c.composition)) {
      nRepli++;
      const r = ligneRepli(k, c, t2025, usda);
      if (!r) {
        if (!enPlaceTout[k])
          echec(
            `${k} : ligne absente de nutrients.json, donner --usda <dossier> et --ciqual2025 <dossier>`
          );
        valeurs[k] = enPlaceTout[k];
        continue;
      }
      valeurs[k] = [...r.ligne, c.usda !== undefined ? `fdc:${c.usda}` : 'composition'];
      continue;
    }
    const de2025 = typeof c === 'object' && !Array.isArray(c);
    const brut = de2025 ? c.ciqual2025 : c;
    const codes = Array.isArray(brut) ? brut : [brut];
    if (!codes.length || codes.some((x) => !Number.isInteger(x)))
      echec(`${k} : code Ciqual invalide`);
    if (!de2025 && !t2020) {
      if (!enPlace[k])
        echec(`${k} : ligne Ciqual 2020 absente de nutrients.json, donner le dossier 2020`);
      valeurs[k] = enPlace[k];
      continue;
    }
    if (de2025 && !t2025) echec(`${k} : code Ciqual 2025, donner --ciqual2025 <dossier>`);
    if (de2025) n2025++;
    const { ligne, nom } = valeursDe(k, codes, de2025 ? t2025 : t2020);
    valeurs[k] = [...ligne, codes[0]];
    const vus = new Set();
    for (const nu of ex[k] || []) {
      const cle = `${nu.kcal_100}/${nu.prot_100}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      const kc = ligne[1];
      const p = ligne[7];
      const dk = nu.kcal_100 > 0 ? Math.abs(kc - nu.kcal_100) / nu.kcal_100 : kc > 5 ? 1 : 0;
      const dp = p !== null && nu.prot_100 >= 2 ? Math.abs(p - nu.prot_100) / nu.prot_100 : 0;
      if (dk > SEUIL_ECART || dp > SEUIL_ECART)
        ecarts.push(
          `${k} (${codes[0]} ${nom}) : Ciqual ${kc} kcal ${p} g prot, générateur ${nu.kcal_100} kcal ${nu.prot_100} g prot`
        );
    }
  }
  let source =
    'Table de composition nutritionnelle des aliments Ciqual 2020, Anses (version du 07/07/2020), https://ciqual.anses.fr/';
  if (n2025)
    source +=
      ' ; ingrédients ajoutés le 29/11/2026 (code Ciqual 2025 dans la colonne ciqual) : Table de composition nutritionnelle des aliments Ciqual 2025, Anses (version du 03/11/2025), doi:10.57745/RDMHWY';
  if (nRepli)
    source +=
      " ; ingrédients ajoutés le 01/12/2026, absents de Ciqual (colonne ciqual « fdc:<id> » ou « composition ») : USDA FoodData Central, U.S. Department of Agriculture, Agricultural Research Service (jeux Foundation 2025-04-24, SR Legacy 2018-04, Survey FNDDS 2024-10-31), https://fdc.nal.usda.gov/ , ou composition pondérée d'aliments Ciqual 2025 et USDA détaillée dans scripts/menus-gen/sources/ciqual-correspondance.json";
  if (nEstim)
    source +=
      " ; ingrédients ajoutés le 14/12/2026 sans aliment Ciqual ni fiche USDA relue (colonne ciqual « estimation ») : valeurs moyennes estimées d'après des aliments proches des tables Ciqual et USDA, détaillées dans scripts/menus-gen/ciqual-correspondance-source.js";
  const out = {
    _source: source,
    _licence: nRepli
      ? 'Ciqual : Licence Ouverte Etalab 2.0, https://www.etalab.gouv.fr/licence-ouverte-open-licence/ ; USDA FoodData Central : domaine public (CC0 1.0), https://creativecommons.org/publicdomain/zero/1.0/'
      : 'Licence Ouverte Etalab 2.0, https://www.etalab.gouv.fr/licence-ouverte-open-licence/',
    _script:
      'scripts/menus-gen/ciqual.js, correspondance scripts/menus-gen/sources/ciqual-correspondance.json',
    _unite:
      'pour 100 g (ou 100 ml) de produit tel que vendu, cru en général ; null = non renseigné',
    _champs: [...CHAMPS.map((c) => c[0]), 'ciqual'],
    _poidsPiece: pieces,
    valeurs,
  };
  return { out, ecarts, sans, n: cles.length };
}

function format(out) {
  // Une ligne par ingrédient : compact et lisible dans un diff.
  const l = ['{'];
  for (const k of ['_source', '_licence', '_script', '_unite'])
    l.push(` ${JSON.stringify(k)}: ${JSON.stringify(out[k])},`);
  l.push(` "_champs": ${JSON.stringify(out._champs)},`);
  l.push(` "_poidsPiece": ${JSON.stringify(out._poidsPiece)},`);
  l.push(' "valeurs": {');
  const ks = Object.keys(out.valeurs);
  ks.forEach((k, i) =>
    l.push(
      `  ${JSON.stringify(k)}: ${JSON.stringify(out.valeurs[k])}${i < ks.length - 1 ? ',' : ''}`
    )
  );
  l.push(' }', '}', '');
  return l.join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  const dir = argv[0] && !argv[0].startsWith('--') ? argv[0] : null;
  const i25 = argv.indexOf('--ciqual2025');
  const dir25 = i25 >= 0 ? argv[i25 + 1] : null;
  const iU = argv.indexOf('--usda');
  const dirU = iU >= 0 ? argv[iU + 1] : null;
  if (!dir && !dir25)
    echec(
      'usage : node scripts/menus-gen/ciqual.js [<dossier-xml-2020>] --ciqual2025 <dossier-xml-2025> [--check | --chercher <mots>]'
    );
  const t2020 = dir ? lireTable(path.resolve(dir)) : null;
  const t2025 = dir25 ? lireTable(path.resolve(dir25)) : null;
  const usda = dirU ? lireUsda(path.resolve(dirU)) : null;
  const iC = argv.indexOf('--chercher');
  if (iC >= 0) {
    chercher(t2025 || t2020, argv.slice(iC + 1));
    if (usda) chercherUsda(usda, argv.slice(iC + 1));
    return;
  }
  const { out, ecarts, sans, n } = construire(t2020, t2025, usda);
  const txt = format(out);
  if (argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== txt) echec('data/menus/nutrients.json diffère du calcul : relancer sans --check');
    console.log('nutrients.json à jour');
    return;
  }
  fs.writeFileSync(OUT, txt);
  console.log(
    `${n - sans.length} / ${n} ingrédients avec valeurs, ${sans.length} sans correspondance sûre`
  );
  if (sans.length) console.log(`sans valeur : ${sans.join(', ')}`);
  console.log(
    `${ecarts.length} écarts > ${SEUIL_ECART * 100} % avec les kcal ou protéines du générateur :`
  );
  for (const e of ecarts) console.log(`  ${e}`);
}

main();
