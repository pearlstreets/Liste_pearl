// Correctifs « fix3 » des menus : nombre de personnes d'un repas (source unique de la carte), section unique
// des ingrédients aimés ou évités (anciens « à éviter » du profil gardés), raison principale seule.
import { personnesAuRepas, setMealGuests, generatePlan } from '../lib/menus/planner';
import { headsFor } from '../lib/menus/profile';
import { INGREDIENTS, RECIPES } from './menus-fixtures';
const L = require('../components/menus/gouts/logique');

const base = { slots: { '0-midi': true, '0-soir': true, '1-midi': true, '1-soir': true } };

describe('personnesAuRepas : même chiffre sur la carte et dans « Pour qui ? »', () => {
  test('sans convives : le foyer présent (cantine comprise)', () => {
    const p = { ...base, adults: 2, children: 2, kidsCantine: true };
    expect(personnesAuRepas(p, { day: 0, slot: 'midi' })).toBe(2);
    expect(personnesAuRepas(p, { day: 0, slot: 'soir' })).toBe(4);
    expect(personnesAuRepas(p, { day: 5, slot: 'midi' })).toBe(4);
  });

  test('nombre choisi (heads) : la carte suit « Pour qui ? 3 personnes »', () => {
    const p = { ...base, adults: 2 };
    const plan = generatePlan({ recipes: RECIPES, ingredients: INGREDIENTS, profile: p, seed: 7 });
    const meal = plan.meals.find((m) => m.recipeId);
    const apres = setMealGuests({ plan, profile: p, mealKey: meal.key, heads: 3 });
    const m2 = apres.meals.find((m) => m.key === meal.key);
    expect(personnesAuRepas(p, m2)).toBe(3);
    // l'ancien calcul de la carte (headsFor) ignorait ce nombre : 2 au lieu de 3
    expect(headsFor(p, m2.day, m2.slot, m2).heads).toBe(2);
  });

  test('personnes cochées : leur nombre', () => {
    const p = {
      ...base,
      members: [
        { id: 'a', name: 'Anne', age: 30 },
        { id: 'b', name: 'Bob', age: 35 },
        { id: 'c', name: 'Cléo', age: 6 },
      ],
    };
    expect(personnesAuRepas(p, { day: 0, slot: 'soir', eaters: ['a'] })).toBe(1);
    expect(personnesAuRepas(p, { day: 0, slot: 'soir' })).toBe(3);
  });

  test('jamais d exception, au moins 1', () => {
    expect(personnesAuRepas(null, null)).toBeGreaterThanOrEqual(1);
    expect(personnesAuRepas(undefined, { heads: 'x' })).toBeGreaterThanOrEqual(1);
  });
});

describe('ingrédients aimés ou évités : une seule section', () => {
  test('anciens « à éviter » du profil, sans les allergies ni doublon', () => {
    const p = { excludedIngredients: ['gluten', 'poivron', 'coriandre', 'poivron', 3] };
    expect(L.exclusHorsAllergies(p, ['gluten', 'lait'])).toEqual(['poivron', 'coriandre']);
    expect(L.exclusHorsAllergies(null, ['gluten'])).toEqual([]);
    expect(L.exclusHorsAllergies({ excludedIngredients: 'x' })).toEqual([]);
  });

  test('tout le foyer : écartés du profil en « Jamais », ils l emportent ; rien n est perdu', () => {
    const prefs = [
      { key: 'tomate', niveau: 'adore' },
      { key: 'poivron', niveau: 'evite' },
    ];
    const l = L.lignesFusionnees(prefs, ['poivron', 'coriandre'], 'ail', true);
    expect(l).toEqual([
      { key: 'tomate', niveau: 'adore' },
      { key: 'poivron', niveau: 'jamais', exclu: true, moteur: 'evite' },
      { key: 'coriandre', niveau: 'jamais', exclu: true },
      { key: 'ail', niveau: null },
    ]);
    // préférences d'origine intactes
    expect(prefs[1]).toEqual({ key: 'poivron', niveau: 'evite' });
  });

  test('une personne : seulement ses préférences ; ingrédient en cours jamais en double', () => {
    const prefs = [{ key: 'tomate', niveau: 'jamais' }];
    expect(L.lignesFusionnees(prefs, ['poivron'], 'tomate', false)).toEqual([{ key: 'tomate', niveau: 'jamais' }]);
    expect(L.lignesFusionnees(undefined, undefined, null, true)).toEqual([]);
  });
});

describe('ligne « Pourquoi » de la carte : la raison principale seule', () => {
  test('max 1', () => {
    const rs = [
      { type: 'prix', label: 'Petit prix' },
      { type: 'restes', label: 'Fait aussi le repas suivant' },
    ];
    expect(L.ligneRaisons(rs, { max: 1, prefixe: 'Pourquoi :' })).toBe('Pourquoi : Petit prix');
  });
});
