// Équivalences courantes d'ingrédients (fiche recette, bouton « Remplacer »). Table statique : chaque entrée
// remplace `de` par `par`, la quantité multipliée par `ratio` (même unité). Les noms viennent du catalogue
// d'ingrédients traduit (texts.ingredientName), dans les 13 langues. Fonctions pures, jamais de levée.
import { estObjet, arr } from './util';
import { formatQty } from './scaling';

export const SUBSTITUTIONS = [
  // crèmerie
  { de: 'creme-fraiche', par: 'yaourt-grec', ratio: 1 },
  { de: 'creme-fraiche', par: 'fromage-blanc', ratio: 1 },
  { de: 'creme', par: 'yaourt-grec', ratio: 1 },
  { de: 'creme', par: 'lait-coco', ratio: 1 },
  { de: 'lait-coco', par: 'creme', ratio: 1 },
  { de: 'yaourt', par: 'skyr', ratio: 1 },
  { de: 'yaourt-grec', par: 'skyr', ratio: 1 },
  { de: 'fromage-blanc', par: 'yaourt-grec', ratio: 1 },
  { de: 'mascarpone', par: 'ricotta', ratio: 1 },
  { de: 'ricotta', par: 'fromage-blanc', ratio: 1 },
  { de: 'cream-cheese', par: 'fromage-blanc', ratio: 1 },
  // matières grasses
  { de: 'beurre', par: 'huile-olive', ratio: 0.8 },
  { de: 'beurre', par: 'huile-tournesol', ratio: 0.8 },
  { de: 'beurre-demi-sel', par: 'beurre', ratio: 1 },
  { de: 'huile-tournesol', par: 'huile-olive', ratio: 1 },
  // lait et boissons végétales
  { de: 'lait', par: 'boisson-avoine', ratio: 1 },
  { de: 'lait', par: 'boisson-soja', ratio: 1 },
  { de: 'lait', par: 'lait-amande', ratio: 1 },
  // œufs, sucres, farines
  { de: 'oeuf', par: 'banane', ratio: 0.5 },
  { de: 'sucre', par: 'miel', ratio: 0.75 },
  { de: 'sucre', par: 'sirop-erable', ratio: 0.75 },
  { de: 'sucre-roux', par: 'sucre', ratio: 1 },
  { de: 'farine', par: 'farine-epeautre', ratio: 1 },
  { de: 'farine', par: 'farine-riz', ratio: 1 },
  { de: 'maizena', par: 'farine', ratio: 2 },
  // fromages
  { de: 'parmesan', par: 'pecorino', ratio: 1 },
  { de: 'pecorino', par: 'parmesan', ratio: 1 },
  { de: 'gruyere', par: 'emmental', ratio: 1 },
  { de: 'emmental', par: 'comte', ratio: 1 },
  { de: 'comte', par: 'gruyere', ratio: 1 },
  { de: 'mozzarella', par: 'burrata', ratio: 1 },
  // viandes, poissons, protéines
  { de: 'lardons', par: 'bacon', ratio: 1 },
  { de: 'guanciale', par: 'lardons', ratio: 1 },
  { de: 'poulet-filet', par: 'dinde-escalope', ratio: 1 },
  { de: 'poulet-filet', par: 'tofu', ratio: 1 },
  { de: 'boeuf-hache', par: 'tofu', ratio: 1 },
  { de: 'tofu', par: 'tempeh', ratio: 1 },
  { de: 'saumon', par: 'truite', ratio: 1 },
  { de: 'cabillaud', par: 'colin', ratio: 1 },
  // féculents
  { de: 'riz', par: 'quinoa', ratio: 1 },
  { de: 'boulgour', par: 'semoule', ratio: 1 },
  { de: 'semoule', par: 'quinoa', ratio: 1 },
  // condiments, aromates, légumes
  { de: 'citron', par: 'citron-vert', ratio: 1 },
  { de: 'vinaigre', par: 'vinaigre-cidre', ratio: 1 },
  { de: 'sauce-soja', par: 'tamari', ratio: 1 },
  { de: 'echalote', par: 'oignon', ratio: 0.5 },
  { de: 'coriandre', par: 'persil', ratio: 1 },
  { de: 'basilic', par: 'persil', ratio: 1 },
  { de: 'chapelure', par: 'flocons-avoine', ratio: 1 },
  { de: 'pignons-de-pin', par: 'noix-de-cajou', ratio: 1 },
  { de: 'epinard', par: 'chou-kale', ratio: 1 },
  { de: 'roquette', par: 'salade', ratio: 1 },
];

/**
 * Remplaçants possibles d'un ingrédient : [{ par, ratio }]. Avec `ingredients` (fiches du catalogue),
 * seulement ceux qui existent (nom traduit et photo disponibles).
 */
export function substitutsDe(key, ingredients) {
  const fiches = estObjet(ingredients) ? ingredients : null;
  return SUBSTITUTIONS.filter((x) => x.de === key && (!fiches || fiches[x.par])).map((x) => ({
    par: x.par,
    ratio: x.ratio,
  }));
}

const entreeDe = (de, par) => SUBSTITUTIONS.find((x) => x.de === de && x.par === par) || null;

/**
 * Ligne d'ingrédient (scaleIngredients) avec le remplaçant : clé du remplaçant, quantité recalculée (ratio),
 * `remplace` = clé d'origine. Entrée inconnue : ligne inchangée.
 */
export function substituerLigne(line, par, opts = {}) {
  if (!estObjet(line)) return line;
  const e = entreeDe(line.key, par);
  if (!e) return line;
  const base = { ...line, key: e.par, remplace: line.key };
  const q = Number(line.qty);
  if (!(q > 0) || line.toTaste) return { ...base, qty: line.qty };
  const qty = Math.round(q * e.ratio * 1000) / 1000;
  const f = formatQty(qty, line.unit, opts);
  return {
    ...base,
    qty,
    amount: f.amount,
    displayUnit: f.unit,
    plural: (line.unit || 'u') === 'u' && f.value > 1,
  };
}

/** Lignes avec les remplacements choisis pour cette recette ({ <clé d'origine>: <remplaçant> }). */
export function appliquerSubstitutions(lines, choix, opts = {}) {
  const c = estObjet(choix) ? choix : {};
  return arr(lines).map((l) =>
    estObjet(l) && typeof c[l.key] === 'string' ? substituerLigne(l, c[l.key], opts) : l
  );
}

const INTERDITES = ['__proto__', 'constructor', 'prototype'];
const RECETTES_MAX = 300;

/**
 * Remplacements mémorisés, par recette : { <recette>: { <clé d'origine>: <remplaçant> } }. Seules les
 * équivalences de la table sont gardées ; 300 recettes au plus.
 */
export function cleanSubstitutions(v) {
  if (!estObjet(v)) return {};
  const out = {};
  for (const [rid, m] of Object.entries(v)) {
    if (typeof rid !== 'string' || !rid || INTERDITES.includes(rid) || !estObjet(m)) continue;
    const garde = {};
    for (const [de, par] of Object.entries(m))
      if (typeof par === 'string' && entreeDe(de, par)) garde[de] = par;
    if (Object.keys(garde).length) out[rid] = garde;
    if (Object.keys(out).length >= RECETTES_MAX) break;
  }
  return out;
}

/** Choisit (`par`) ou annule (`par` vide) le remplacement de `de` dans une recette. */
export function choisirSubstitution(state, recipeId, de, par) {
  const s = cleanSubstitutions(state);
  if (typeof recipeId !== 'string' || !recipeId || INTERDITES.includes(recipeId)) return s;
  const cur = { ...(s[recipeId] || {}) };
  if (par && entreeDe(de, par)) cur[de] = par;
  else delete cur[de];
  const out = { ...s };
  if (Object.keys(cur).length) out[recipeId] = cur;
  else delete out[recipeId];
  return cleanSubstitutions(out);
}
