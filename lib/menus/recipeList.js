// Une seule recette -> lignes de courses, pour la portion choisie. Même format que la liste de la semaine.
import { buildShoppingList } from './shopping';

/**
 * -> { lines, fingerprint }. L'empreinte dépend de la recette, des portions et des paquets :
 * le même appui deux fois n'ajoute rien de plus (addToList répond "already").
 * `keys` (facultatif) : ne garde que ces produits ; l'empreinte suit la sélection.
 * `faitMaison` : choix « je le fais » du foyer, comme l'écran Courses (un produit choisi fait maison garde
 * les ingrédients de sa recette maison).
 */
export function recipeListLines({
  recipe,
  persons,
  recipes,
  ingredients,
  profile,
  keys,
  faitMaison,
} = {}) {
  if (!recipe || !recipe.id) return { lines: [], fingerprint: '' };
  const n = Math.max(1, Math.round(Number(persons) || 1));
  const plan = {
    meals: [{ key: '0-lunch', day: 0, slot: 'lunch', recipeId: recipe.id, persons: n }],
  };
  const sh = buildShoppingList({ plan, recipes, ingredients, profile, faitMaison });
  const all = sh.lines || [];
  const pick = Array.isArray(keys) ? new Set(keys) : null;
  // Produit choisi fait maison : les ingrédients de sa recette maison suivent la sélection.
  const maison = new Set();
  if (pick)
    for (const x of Array.isArray(sh.made) ? sh.made : [])
      if (pick.has(x.key) || (x.usedIn || []).some((u) => maison.has(u))) maison.add(x.recipeId);
  const lines = pick
    ? all.filter((l) => pick.has(l.key) || (l.usedIn || []).some((u) => maison.has(u)))
    : all;
  const fp = lines
    .map((l) => `${l.key}:${l.packs}`)
    .sort()
    .join('|');
  return { lines, fingerprint: `recette:${recipe.id}:${n}:${fp}` };
}
