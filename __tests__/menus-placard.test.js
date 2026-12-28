// Produits de spécialité : marqués « placard » dans le catalogue, mais achetés comme les autres.
import { PLACARD_A_ACHETER, supposeChezSoi } from '../lib/menus/placard';
import { buildShoppingList, isPantryKey, isBasicLine } from '../lib/menus/shopping';
import { pantryOf } from '../lib/menus/ficheInfos';

const ingredients = require('../data/menus/ingredients.json');
const recette = {
  id: 'x',
  servings: 4,
  ingredients: [
    { key: 'crozets', qty: 400, unit: 'g' },
    { key: 'sel', qty: 1, unit: 'cc' },
    { key: 'gochujang', qty: 2, unit: 'cs' },
  ],
};
const plan = { meals: [{ key: '0-diner', day: 0, slot: 'diner', recipeId: 'x', persons: 4 }] };

test('chaque produit de la liste existe et porte bien la marque placard', () => {
  for (const k of PLACARD_A_ACHETER) {
    expect(ingredients[k]).toBeTruthy();
    expect(ingredients[k].pantry).toBe(true);
    expect(supposeChezSoi(k, ingredients[k])).toBe(false);
    expect(isBasicLine({ key: k }, ingredients[k])).toBe(false);
  }
});

test('le sel, l’huile et les épices courantes restent supposés là', () => {
  for (const k of ['sel', 'poivre', 'huile-olive', 'cumin', 'curry', 'sauce-soja', 'levure'])
    expect(isPantryKey(k, ingredients[k], {}, false)).toBe(true);
});

test('la liste de courses contient les crozets et le gochujang, pas le sel', () => {
  const l = buildShoppingList({ plan, recipes: [recette], ingredients, profile: {} });
  expect(l.lines.map((x) => x.key).sort()).toEqual(['crozets', 'gochujang']);
  expect(l.totalEur).toBeGreaterThan(0);
  expect(l.skipped).toEqual([{ key: 'sel', reason: 'pantry' }]);
  expect(pantryOf(recette, ingredients)).toEqual(['sel']);
});

test('« Toujours chez moi » les retire encore', () => {
  const l = buildShoppingList({
    plan,
    recipes: [recette],
    ingredients,
    profile: { pantry: ['gochujang'] },
  });
  expect(l.lines.map((x) => x.key)).toEqual(['crozets']);
});
