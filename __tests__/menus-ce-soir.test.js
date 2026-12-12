import {
  TEMPS_CE_SOIR,
  repasCeSoir,
  peutEchanger,
  propositionsCeSoir,
  echangerRepas,
} from '../lib/menus/ceSoir';
import { buildShoppingList } from '../lib/menus/shopping';

const recettes = new Map(
  [
    ['lasagnes', 60],
    ['omelette', 15],
    ['salade', 10],
    ['curry', 30],
    ['soupe', 25],
    ['risotto', 40],
  ].map(([id, timeMin]) => [
    id,
    { id, timeMin, servings: 2, ingredients: [{ key: `ing-${id}`, qty: 100, unit: 'g' }] },
  ])
);

const repas = (day, slot, recipeId, extra = {}) => ({
  key: `${day}-${slot}`,
  day,
  slot,
  recipeId,
  free: false,
  locked: false,
  leftoverOf: null,
  persons: 2,
  ...extra,
});

const semaine = () => ({
  version: 1,
  seed: 1,
  weekStart: '2026-12-07',
  budget: { estimated: 42 },
  fingerprint: 'mpabc',
  meals: [
    repas(0, 'soir', 'risotto'),
    repas(2, 'midi', 'salade'),
    repas(2, 'soir', 'lasagnes', { sideId: 'salade' }),
    repas(3, 'midi', 'omelette'),
    repas(3, 'soir', 'curry', { locked: true }),
    repas(4, 'midi', 'curry', { leftoverOf: '3-soir' }),
    repas(4, 'soir', 'soupe'),
    repas(5, 'soir', null, { free: true }),
    repas(5, 'matin', 'omelette'),
    repas(1, 'soir', 'omelette'),
  ],
});

describe('repasCeSoir', () => {
  test('rend le soir du jour avec une recette', () => {
    expect(repasCeSoir(semaine(), 2).recipeId).toBe('lasagnes');
  });
  test('null : soir libre, absent, jour hors semaine, plan vide', () => {
    expect(repasCeSoir(semaine(), 5)).toBeNull();
    expect(repasCeSoir(semaine(), 6)).toBeNull();
    expect(repasCeSoir(semaine(), -1)).toBeNull();
    expect(repasCeSoir(null, 2)).toBeNull();
    expect(repasCeSoir({ meals: 'x' }, 2)).toBeNull();
  });
});

describe('peutEchanger', () => {
  const p = semaine();
  const get = (k) => p.meals.find((m) => m.key === k);
  test('reste, plat avec un reste, repas libre, petit-déjeuner, batch : non', () => {
    expect(peutEchanger(p, get('4-midi'))).toBe(false);
    expect(peutEchanger(p, get('3-soir'))).toBe(false);
    expect(peutEchanger(p, get('5-soir'))).toBe(false);
    expect(peutEchanger(p, get('5-matin'))).toBe(false);
    expect(peutEchanger(p, { ...get('4-soir'), batchOf: 'b1' })).toBe(false);
    expect(peutEchanger(p, null)).toBe(false);
  });
  test('plat ordinaire : oui', () => {
    expect(peutEchanger(p, get('4-soir'))).toBe(true);
  });
});

describe('propositionsCeSoir', () => {
  test('Pas pressé : plats des jours suivants, triés par temps, 3 au plus', () => {
    const out = propositionsCeSoir(semaine(), 2, null, recettes);
    expect(out.map((x) => x.meal.key)).toEqual(['3-midi', '4-soir']);
    expect(out.map((x) => x.timeMin)).toEqual([15, 25]);
  });
  test('jamais un jour passé ni le jour même, ni le même plat, ni un reste ou sa source', () => {
    const keys = propositionsCeSoir(semaine(), 2, null, recettes).map((x) => x.meal.key);
    expect(keys).not.toContain('2-midi');
    expect(keys).not.toContain('1-soir');
    expect(keys).not.toContain('3-soir');
    expect(keys).not.toContain('4-midi');
    expect(keys).not.toContain('5-matin');
  });
  test('filtre de temps', () => {
    expect(propositionsCeSoir(semaine(), 2, 20, recettes).map((x) => x.meal.key)).toEqual(['3-midi']);
    expect(propositionsCeSoir(semaine(), 0, 20, recettes).map((x) => x.meal.key)).toEqual([
      '2-midi',
      '1-soir',
    ]);
  });
  test('au plus 3, sans doublon de recette', () => {
    const out = propositionsCeSoir(semaine(), 0, null, recettes);
    expect(out.length).toBe(3);
    expect(new Set(out.map((x) => x.recipe.id)).size).toBe(3);
    expect(out.map((x) => x.timeMin)).toEqual([10, 15, 25]);
  });
  test('convives différents : non proposé', () => {
    const p = semaine();
    p.meals.find((m) => m.key === '4-soir').persons = 4;
    expect(propositionsCeSoir(p, 2, null, recettes).map((x) => x.meal.key)).toEqual(['3-midi']);
  });
  test('ce soir non échangeable (reste ou plat avec reste) : aucune proposition', () => {
    expect(propositionsCeSoir(semaine(), 3, null, recettes)).toEqual([]);
  });
  test('exclure, recette inconnue, entrées invalides : sans erreur', () => {
    expect(
      propositionsCeSoir(semaine(), 2, null, recettes, { exclure: ['3-midi'] }).map((x) => x.meal.key)
    ).toEqual(['4-soir']);
    expect(propositionsCeSoir(semaine(), 2, null, new Map())).toEqual([]);
    expect(propositionsCeSoir(null, 2, null, recettes)).toEqual([]);
    expect(propositionsCeSoir(semaine(), 2, null, (id) => recettes.get(id)).length).toBe(2);
  });
  test('TEMPS_CE_SOIR : 20, 30, Pas pressé', () => {
    expect(TEMPS_CE_SOIR).toEqual([20, 30, null]);
  });
});

describe('echangerRepas', () => {
  test('échange le plat, garde le créneau ; « Gardé » et accompagnement suivent le plat', () => {
    const p = semaine();
    p.meals.find((m) => m.key === '4-soir').eaters = ['a'];
    const next = echangerRepas(p, '2-soir', '4-soir');
    const a = next.meals.find((m) => m.key === '2-soir');
    const b = next.meals.find((m) => m.key === '4-soir');
    expect(a).toMatchObject({ day: 2, slot: 'soir', recipeId: 'soupe', persons: 2 });
    expect(a.sideId).toBeUndefined();
    expect(b).toMatchObject({ day: 4, slot: 'soir', recipeId: 'lasagnes', sideId: 'salade', eaters: ['a'] });
    expect(next.budget).toEqual(p.budget);
    expect(next.fingerprint).toBe(p.fingerprint);
    // le plan d'origine n'est pas modifié
    expect(p.meals.find((m) => m.key === '2-soir').recipeId).toBe('lasagnes');
  });
  test('verrou suit le plat', () => {
    const p = semaine();
    p.meals.find((m) => m.key === '3-midi').locked = true;
    const next = echangerRepas(p, '2-soir', '3-midi');
    expect(next.meals.find((m) => m.key === '2-soir')).toMatchObject({ recipeId: 'omelette', locked: true });
    expect(next.meals.find((m) => m.key === '3-midi')).toMatchObject({ recipeId: 'lasagnes', locked: false });
  });
  test('la liste de courses reste identique', () => {
    const p = semaine();
    const avant = buildShoppingList({ plan: p, recipes: recettes, ingredients: {}, profile: {} });
    const apres = buildShoppingList({
      plan: echangerRepas(p, '2-soir', '4-soir'),
      recipes: recettes,
      ingredients: {},
      profile: {},
    });
    expect(apres.fingerprint).toBe(avant.fingerprint);
    expect(apres.totalEur).toBe(avant.totalEur);
  });
  test('refusé : reste, source de reste, convives différents, même clé, clé absente', () => {
    const p = semaine();
    expect(echangerRepas(p, '2-soir', '4-midi')).toBe(p);
    expect(echangerRepas(p, '2-soir', '3-soir')).toBe(p);
    expect(echangerRepas(p, '2-soir', '2-soir')).toBe(p);
    expect(echangerRepas(p, '2-soir', '6-soir')).toBe(p);
    const q = semaine();
    q.meals.find((m) => m.key === '4-soir').persons = 3;
    expect(echangerRepas(q, '2-soir', '4-soir')).toBe(q);
    expect(echangerRepas(null, 'a', 'b')).toBeNull();
  });
  test('échanger deux fois revient au plan de départ', () => {
    const p = semaine();
    const back = echangerRepas(echangerRepas(p, '2-soir', '4-soir'), '4-soir', '2-soir');
    const sans = (pl) => pl.meals.map(({ cookPersons, ...m }) => m);
    expect(sans(back)).toEqual(sans(p));
  });
});
