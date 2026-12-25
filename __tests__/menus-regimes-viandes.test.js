import { recipeWarnings } from '../lib/menus/allergens';

const ingredients = require('../data/menus/ingredients.json');
const fr = require('../data/menus/i18n/fr.json');

const signale = (diet, key) =>
  recipeWarnings({
    recipe: { id: 'x', custom: true, title: '', ingredients: [{ key, qty: 1, unit: 'g' }] },
    profile: { diets: [diet] },
    ingredients,
    texts: { ingredientName: (k) => (fr.ingredients || {})[k] },
  }).found;

describe('régimes : toute viande et tout poisson du catalogue sont signalés', () => {
  test('végétarien', () => {
    const cles = Object.keys(ingredients).filter(
      (k) => ingredients[k].aisle === 'viandes-poissons'
    );
    expect(cles.length).toBeGreaterThan(80);
    expect(cles.filter((k) => !signale('vegetarien', k))).toEqual([]);
    expect(signale('vegetarien', 'saindoux')).toBe(true);
    expect(signale('vegetarien', 'carotte')).toBe(false);
  });

  test('halal : porc et alcool', () => {
    const cles = [
      'saindoux',
      'sanglier',
      'cotechino',
      'guimauve',
      'jarret-porc',
      'joue-porc',
      'porto',
      'marsala',
    ];
    expect(cles.filter((k) => !signale('halal-possible', k))).toEqual([]);
  });
});
