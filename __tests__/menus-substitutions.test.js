import {
  SUBSTITUTIONS,
  substitutsDe,
  substituerLigne,
  appliquerSubstitutions,
  cleanSubstitutions,
  choisirSubstitution,
} from '../lib/menus/substitutions';
import { scaleIngredients } from '../lib/menus/scaling';

const fiches = require('../data/menus/ingredients.json');

describe("équivalences d'ingrédients", () => {
  test('environ 40 entrées, toutes connues du catalogue, sans doublon', () => {
    expect(SUBSTITUTIONS.length).toBeGreaterThanOrEqual(40);
    const vus = new Set();
    for (const x of SUBSTITUTIONS) {
      expect(fiches[x.de]).toBeTruthy();
      expect(fiches[x.par]).toBeTruthy();
      expect(x.ratio).toBeGreaterThan(0);
      expect(x.de).not.toBe(x.par);
      const k = `${x.de}>${x.par}`;
      expect(vus.has(k)).toBe(false);
      vus.add(k);
    }
  });

  test('substitutsDe', () => {
    expect(substitutsDe('creme-fraiche', fiches).map((x) => x.par)).toEqual([
      'yaourt-grec',
      'fromage-blanc',
    ]);
    expect(substitutsDe('inconnu', fiches)).toEqual([]);
    expect(substitutsDe('beurre', { 'huile-olive': {} })).toEqual([
      { par: 'huile-olive', ratio: 0.8 },
    ]);
  });

  test('quantité recalculée (ratio, même unité)', () => {
    const recette = {
      servings: 4,
      ingredients: [
        { key: 'beurre', qty: 100, unit: 'g' },
        { key: 'oeuf', qty: 4, unit: 'u' },
      ],
    };
    const lignes = scaleIngredients(recette, 4, { lang: 'fr', ingredients: fiches });
    const b = substituerLigne(lignes[0], 'huile-olive', { lang: 'fr' });
    expect(b.key).toBe('huile-olive');
    expect(b.remplace).toBe('beurre');
    expect(b.qty).toBe(80);
    expect(b.amount).toBe('80');
    expect(b.displayUnit).toBe('g');
    const o = substituerLigne(lignes[1], 'banane', { lang: 'fr' });
    expect(o.qty).toBe(2);
    expect(o.plural).toBe(true);
    // équivalence inconnue : ligne inchangée
    expect(substituerLigne(lignes[0], 'sucre')).toBe(lignes[0]);
  });

  test("appliquer les choix d'une recette", () => {
    const lignes = [
      { key: 'lait', qty: 200, unit: 'ml', amount: '200', displayUnit: 'ml' },
      { key: 'sel', qty: 1, unit: 'cc', amount: '1', displayUnit: 'cc' },
    ];
    const out = appliquerSubstitutions(lignes, { lait: 'boisson-avoine' }, { lang: 'fr' });
    expect(out[0].key).toBe('boisson-avoine');
    expect(out[0].amount).toBe('200');
    expect(out[1]).toBe(lignes[1]);
  });

  test('mémorisation par recette', () => {
    let s = choisirSubstitution({}, 'r1', 'lait', 'boisson-soja');
    expect(s).toEqual({ r1: { lait: 'boisson-soja' } });
    s = choisirSubstitution(s, 'r1', 'lait', 'pas-dans-la-table');
    expect(s).toEqual({});
    expect(
      cleanSubstitutions({ r: { lait: 'x' }, q: { beurre: 'huile-olive' }, __proto__: {} })
    ).toEqual({
      q: { beurre: 'huile-olive' },
    });
  });
});
