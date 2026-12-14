// « Je le fais / je l'achète » : ingrédients qui ont une recette maison (data/menus/fait-maison.json,
// clé d'ingrédient -> identifiants de recettes maison) et choix du foyer, mémorisé sur l'appareil
// { <clé d'ingrédient>: <recette maison> } (MENUS_FAIT_MAISON, storage.js). Sans choix : l'ingrédient
// s'achète (comportement d'origine). Rendement d'une recette maison (data/menus/fait-maison-rendements.json) :
// { qty, unit, entier? } dans l'unité du paquet de l'ingrédient ; `entier` = se fait par fournée entière
// (levain, kéfir, miso...). Recette sans rendement connu : faite une fois, à ses portions.
// Fonctions pures, jamais de levée.
import { estObjet, estNombre, arr, toBase, convertFam } from './util';

let TABLE = null;
let RENDEMENTS = null;

function table() {
  if (!TABLE) {
    try {
      TABLE = require('../../data/menus/fait-maison.json');
    } catch {
      TABLE = {};
    }
  }
  return TABLE;
}

function rendements() {
  if (!RENDEMENTS) {
    try {
      RENDEMENTS = require('../../data/menus/fait-maison-rendements.json');
    } catch {
      RENDEMENTS = {};
    }
  }
  return RENDEMENTS;
}

const INTERDITES = ['__proto__', 'constructor', 'prototype'];
const CLE_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;
const CHOIX_MAX = 300;
// Plus petite part d'une fournée (pour une cuillère de pesto, on en fait tout de même un petit bol).
export const FACTEUR_MIN = 0.25;
// Recettes maison dans une recette maison (pâte brisée -> beurre maison -> ...) : trois niveaux au plus.
export const PROFONDEUR_MAX = 3;

/**
 * Recettes maison possibles pour un ingrédient, dans l'ordre de la table. Avec `index` (Map ou { has }),
 * seulement celles qui existent. Jamais la recette `sauf` (sa propre fiche : le yaourt du yaourt maison).
 */
export function recettesMaisonDe(key, index, sauf) {
  if (typeof key !== 'string' || !key || INTERDITES.includes(key)) return [];
  const t = table();
  const ids = Object.prototype.hasOwnProperty.call(t, key) ? arr(t[key]) : [];
  const has = index && typeof index.has === 'function' ? (id) => index.has(id) : () => true;
  return ids.filter((id) => typeof id === 'string' && id && id !== sauf && has(id));
}

/** Choix nettoyés : { clé: recette } (chaînes au bon format seulement). */
export function cleanFaitMaison(v) {
  if (!estObjet(v)) return {};
  const out = {};
  let n = 0;
  for (const [k, id] of Object.entries(v)) {
    if (INTERDITES.includes(k) || !CLE_RE.test(k)) continue;
    if (typeof id !== 'string' || INTERDITES.includes(id) || !CLE_RE.test(id)) continue;
    out[k] = id;
    if (++n >= CHOIX_MAX) break;
  }
  return out;
}

/** Je le fais (`recetteId`) ou je l'achète (`recetteId` vide) : rend les choix suivants. */
export function choisirFaitMaison(state, key, recetteId) {
  const out = { ...cleanFaitMaison(state) };
  if (typeof key !== 'string' || INTERDITES.includes(key) || !CLE_RE.test(key)) return out;
  if (typeof recetteId === 'string' && recetteId) out[key] = recetteId;
  else delete out[key];
  return cleanFaitMaison(out);
}

/**
 * Recette maison retenue pour un ingrédient, ou null (l'acheter). Recette choisie disparue ou retirée de la
 * table : la première recette maison encore possible (le choix « je le fais » reste vrai).
 */
export function recetteChoisie(choix, key, index) {
  const c = cleanFaitMaison(choix);
  if (!Object.prototype.hasOwnProperty.call(c, key)) return null;
  const possibles = recettesMaisonDe(key, index);
  if (!possibles.length) return null;
  return possibles.includes(c[key]) ? c[key] : possibles[0];
}

/**
 * Nombre de fournées de la recette maison `recipe` pour obtenir `amt` (famille `fam`) de l'ingrédient `ing` :
 * besoin / rendement, au moins FACTEUR_MIN, arrondi à la fournée au-dessus si `entier`. Sans rendement
 * utilisable, ou besoin sans quantité : 1.
 */
export function fourneesPour(recipe, amt, fam, ing) {
  const r = estObjet(recipe) ? rendements()[recipe.id] : null;
  if (!estObjet(r) || !(estNombre(amt) && amt > 0)) return 1;
  const b = toBase(Number(r.qty), r.unit);
  if (!(b.amt > 0)) return 1;
  const rend = convertFam(b.amt, b.fam, fam, ing);
  if (!(estNombre(rend) && rend > 0)) return 1;
  let f = amt / rend;
  if (r.entier) f = Math.ceil(f - 1e-9);
  return Math.max(FACTEUR_MIN, f);
}

/** Rendement déclaré d'une recette maison (ou null). */
export function rendementDe(recipeId) {
  const r = typeof recipeId === 'string' ? rendements()[recipeId] : null;
  return estObjet(r) ? r : null;
}
