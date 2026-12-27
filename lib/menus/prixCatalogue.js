// Prix par personne exact de chaque case du catalogue, le même que celui affiché sur les cartes (MenusContext.costOf :
// estimateRecipeCost pour les convives du foyer, placard exclu). La colonne cost du catalogue n'est qu'un
// arrondi au dixième d'euro calculé sans le placard du foyer : 0,08 €, 0,10 € et 0,14 € y valent tous 0,1 €,
// d'où un tri par prix qui semblait désordonné. Calcul par tranches courtes (au plus 300 cases ou 8 ms, rend la
// main entre deux pour garder la frappe et le défilement fluides même sur un téléphone lent), sans créer
// d'objet recette (lignes d'ingrédients lues dans les blocs), mémorisé tant que foyer, placard et prix restent
// les mêmes. Ne lève jamais.
import { getCore, ingredientLines, rowFromId } from './catalog';
import { recetteAvecSubstitutions } from './coursesFoyer';
import { estimateRecipeCost } from './pricing';

// Une tranche s'arrête à TRANCHE_MAX cases ou dès BUDGET_MS millisecondes passées (moins d'une image à 60 i/s).
export const TRANCHE_MAX = 300;
export const BUDGET_MS = 8;

const maintenant = () =>
  typeof performance !== 'undefined' && performance && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

let memo = { cle: null, ingredients: null, prix: null };

/** Clé du contexte de prix : convives et placard (ordre ignoré). */
export function clePrix(persons, pantry) {
  const p = Number(persons) > 0 ? Number(persons) : 0;
  const pl = Array.isArray(pantry) ? pantry.filter((k) => typeof k === 'string').sort().join(',') : '';
  return `${p}|${pl}`;
}

/** Prix par personne affiché d'une case (euros, 0 = inconnu). substitutions (facultatif) : remplacements choisis. */
export function prixParPersonneCase(c, row, ingredients, persons, pantry, substitutions = null, id = null) {
  try {
    if (!c || c.status !== 'ready' || !(row >= 0 && row < c.N)) return 0;
    const lignes = ingredientLines(c, row);
    if (!lignes) return 0;
    const servings = c.cols.serv && c.cols.serv[row] > 0 ? c.cols.serv[row] : 4;
    const recette = { id, servings, ingredients: lignes };
    const cuisinee = substitutions ? recetteAvecSubstitutions(recette, substitutions) : recette;
    const r = estimateRecipeCost(cuisinee, ingredients, persons, { pantry });
    return r && r.perPerson > 0 ? r.perPerson : 0;
  } catch {
    return 0;
  }
}

/** Prix déjà calculés pour ce contexte (Float32Array indexé par case), sinon null. */
export function prixCatalogueEnMemoire(ingredients, persons, pantry) {
  return memo.prix && memo.ingredients === ingredients && memo.cle === clePrix(persons, pantry)
    ? memo.prix
    : null;
}

/**
 * Prix par personne de toutes les cases, calculés par tranches (TRANCHE_MAX cases ou BUDGET_MS ms) :
 * Promise<Float32Array | null> (null si le catalogue n'est pas prêt ou si cancelled() devient vrai).
 * Résultat mémorisé pour ce contexte. now : horloge en ms (tests).
 */
export async function calculerPrixCatalogue({ ingredients, persons, pantry, yieldFn, cancelled, now } = {}) {
  const deja = prixCatalogueEnMemoire(ingredients, persons, pantry);
  if (deja) return deja;
  const c = getCore();
  if (!c || c.status !== 'ready' || !(c.N > 0)) return null;
  const cle = clePrix(persons, pantry);
  const pl = Array.isArray(pantry) ? pantry : [];
  const horloge = typeof now === 'function' ? now : maintenant;
  const out = new Float32Array(c.N);
  let debut = horloge();
  let dansTranche = 0;
  for (let row = 0; row < c.N; row++) {
    out[row] = prixParPersonneCase(c, row, ingredients, persons, pl);
    dansTranche++;
    if (
      typeof yieldFn === 'function' &&
      row + 1 < c.N &&
      (dansTranche >= TRANCHE_MAX || horloge() - debut >= BUDGET_MS)
    ) {
      await yieldFn();
      if (typeof cancelled === 'function' && cancelled()) return null;
      if (getCore() !== c) return null;
      debut = horloge();
      dansTranche = 0;
    }
  }
  memo = { cle, ingredients, prix: out };
  return out;
}

/**
 * Prix des cases avec les remplacements choisis (« Remplacer ») : copie de `prix` où seules ces recettes changent,
 * comme sur leur carte. Le tableau reçu, mémorisé, n'est jamais modifié ; sans remplacement, il est rendu tel quel.
 */
export function prixAvecRemplacements(prix, { substitutions, ingredients, persons, pantry } = {}) {
  if (!prix || !substitutions || typeof substitutions !== 'object') return prix;
  const c = getCore();
  let out = prix;
  for (const id of Object.keys(substitutions)) {
    const row = rowFromId(id);
    if (!(row >= 0 && row < prix.length)) continue;
    if (out === prix) out = prix.slice();
    out[row] = prixParPersonneCase(c, row, ingredients, persons, pantry, substitutions, id);
  }
  return out;
}

/** Oublie les prix mémorisés (tests, changement de catalogue). */
export function resetPrixCatalogue() {
  memo = { cle: null, ingredients: null, prix: null };
}
