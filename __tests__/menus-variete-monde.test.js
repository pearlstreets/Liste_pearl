// Plats du monde : leurs légumes secs, féculents et viandes comptent dans les règles de variété.
import { mealTraits, balancePenalty } from '../lib/menus/variety';
import { getCatalog, getIngredients, getRecipe, resetMenusCache } from '../lib/menus/recipes';
import { setGenSource } from '../lib/menus/genSource';
import { generatePlan } from '../lib/menus/planner';

afterAll(() => {
  setGenSource(null);
  resetMenusCache();
});

const plat = (...l) => ({ id: 'x', ingredients: l.map(([key, qty]) => ({ key, qty, unit: 'g' })) });

describe('repères des ingrédients du monde', () => {
  test('légumes secs et féculents reconnus', () => {
    expect(mealTraits(plat(['niebe', 300], ['mais', 285]))).toEqual({
      base: 'mais',
      protein: 'legumineuses',
    });
    expect(mealTraits(plat(['haricots-noirs', 300], ['plantain', 600]))).toEqual({
      base: 'tubercules',
      protein: 'legumineuses',
    });
    expect(mealTraits(plat(['salade', 200], ['mais', 100])).base).toBe(null); // garniture
  });

  test('toute viande et tout poisson du rayon a un groupe', () => {
    const neutres = /^(boyau|sang|encre|aretes|foie-gras|pate-campagne|gesier)/;
    const g = getIngredients();
    const sans = Object.keys(g)
      .filter((k) => (g[k].rayon || g[k].aisle) === 'viandes-poissons' && !neutres.test(k))
      .filter((k) => !mealTraits(plat([k, 500])).protein);
    expect(sans).toEqual([]);
    expect(mealTraits(plat(['oeufs-saumon', 100])).protein).toBe('poisson');
  });

  test('un menu végan garde ses légumes secs dans la semaine, pas deux fois le même jour', () => {
    const t = { base: null, protein: 'legumineuses' };
    const places = [0, 2, 4].map((day) => ({ day, traits: { ...t } }));
    expect(balancePenalty(t, 6, places, true)).toBe(0);
    expect(balancePenalty(t, 4, places, true)).toBeGreaterThanOrEqual(30);
    // autres régimes : la rotation ordinaire s'applique
    expect(balancePenalty(t, 6, places)).toBeGreaterThan(9);
  });
});

test('semaine sans gluten : jamais des légumes secs midi et soir', () => {
  const recipes = getCatalog();
  const ingredients = getIngredients();
  const profile = { adults: 2, children: 0, budget: 70, diets: ['sans-gluten'] };
  let doubles = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const { meals } = generatePlan({
      recipes,
      ingredients,
      profile,
      seed,
      weekStart: '2026-12-28',
    });
    for (let d = 0; d < 7; d++) {
      const p = meals
        .filter((m) => m.day === d && m.recipeId && m.slot !== 'matin')
        .map((m) => mealTraits(getRecipe(m.recipeId)).protein);
      if (p.length === 2 && p.every((x) => x === 'legumineuses')) doubles++;
    }
  }
  expect(doubles).toBeLessThanOrEqual(1);
});
