// Réglages des menus, garde-manger réuni et courses du foyer : budget proposé selon le foyer, garde-manger lu
// dans les deux anciens stockages (frigo et basiques), courses moins ce qui est déjà là (pluriels, unités),
// remplacements achetés, rangement par rayon et total, filtres Recettes (prix, kcal, protéines, tri), effet
// d'un réglage avant de l'appliquer.
import {
  budgetParDefaut,
  budgetInitial,
  budgetsRapides,
  BUDGET_MIN,
  BUDGET_MAX,
} from '../lib/menus/pricing';
import {
  gardeManger,
  etatAliment,
  poserEtat,
  resumeCourses,
  clesChezVous,
  testeurFrigo,
  ETAT_SEMAINE,
  ETAT_TOUJOURS,
} from '../lib/menus/dejaChezVous';
import {
  substituerRecette,
  indexAvecSubstitutions,
  planASubstitutions,
  grouperParRayon,
  totalCoche,
} from '../lib/menus/coursesFoyer';
import {
  FILTRES_VIDES,
  basculer,
  pucesActives,
  compterFiltres,
  retirerPuce,
  affinerResultats,
} from '../lib/menus/filtresRecettes';
import { repasAChanger, clesModifiees, planAnnule } from '../lib/menus/reglagesEffet';
import { buildShoppingList } from '../lib/menus/shopping';

describe('budget proposé selon le foyer', () => {
  test('35 € par adulte, 20 € par enfant, arrondi à 5 €', () => {
    expect(budgetParDefaut({ adults: 1, children: 0 })).toBe(35);
    expect(budgetParDefaut({ adults: 2, children: 0 })).toBe(70);
    expect(budgetParDefaut({ adults: 2, children: 2 })).toBe(110);
    expect(budgetParDefaut({ adults: 3, children: 1 })).toBe(125);
  });
  test('profil absent ou invalide : 1 adulte ; bornes respectées', () => {
    expect(budgetParDefaut(null)).toBe(35);
    expect(budgetParDefaut({ adults: 'x', children: -3 })).toBe(35);
    expect(budgetParDefaut({ adults: 30, children: 30 })).toBe(BUDGET_MAX);
    expect(budgetParDefaut({ adults: 0 })).toBeGreaterThanOrEqual(BUDGET_MIN);
  });
  test('budget déjà choisi gardé, sinon proposé', () => {
    expect(budgetInitial({ adults: 2, budget: 92 })).toBe(92);
    expect(budgetInitial({ adults: 2, budget: null })).toBe(70);
    expect(budgetInitial({ adults: 2, budget: 0 })).toBe(70);
  });
  test('montants rapides croissants, sans doublon', () => {
    const r = budgetsRapides({ adults: 2, children: 1 });
    expect(r).toEqual([...r].sort((a, b) => a - b));
    expect(new Set(r).size).toBe(r.length);
    expect(r).toContain(budgetParDefaut({ adults: 2, children: 1 }));
    for (const v of r) expect(v % 5).toBe(0);
  });
});

describe('garde-manger réuni (frigo + basiques)', () => {
  test('lit les deux anciens stockages, sans doublon ni entrée invalide', () => {
    const g = gardeManger(['oeuf', 'lait', 'oeuf', 3, null, ''], ['sel', 'lait', {}]);
    expect(g).toEqual([
      { cle: 'oeuf', etat: ETAT_SEMAINE },
      { cle: 'lait', etat: ETAT_TOUJOURS },
      { cle: 'sel', etat: ETAT_TOUJOURS },
    ]);
    expect(gardeManger(undefined, 'pas une liste')).toEqual([]);
  });
  test('état d’un aliment', () => {
    expect(etatAliment(['oeuf'], ['sel'], 'oeuf')).toBe(ETAT_SEMAINE);
    expect(etatAliment(['oeuf'], ['sel'], 'sel')).toBe(ETAT_TOUJOURS);
    expect(etatAliment(['oeuf'], ['sel'], 'riz')).toBe(null);
    expect(etatAliment(null, null, null)).toBe(null);
  });
  test('poser un état : déplacé d’un stockage à l’autre, les autres intacts, idempotent', () => {
    const a = poserEtat(['oeuf', 'riz'], ['sel'], 'riz', ETAT_TOUJOURS);
    expect(a).toEqual({ frigo: ['oeuf'], basiques: ['sel', 'riz'] });
    expect(poserEtat(a.frigo, a.basiques, 'riz', ETAT_TOUJOURS)).toEqual(a);
    const b = poserEtat(a.frigo, a.basiques, 'riz', ETAT_SEMAINE);
    expect(b).toEqual({ frigo: ['oeuf', 'riz'], basiques: ['sel'] });
    expect(poserEtat(b.frigo, b.basiques, 'riz', null)).toEqual({
      frigo: ['oeuf'],
      basiques: ['sel'],
    });
    expect(poserEtat(['oeuf'], ['sel'], '', ETAT_SEMAINE)).toEqual({
      frigo: ['oeuf'],
      basiques: ['sel'],
    });
  });
});

describe('courses moins ce qui est déjà là', () => {
  const lignes = [
    { key: 'oeuf', qty: 6, unit: 'u', estimatedEur: 2, priceKnown: true },
    { key: 'libre:Pommes de terre|g', qty: 500, unit: 'g', estimatedEur: 1.5, priceKnown: false },
    { key: 'riz', qty: 500, unit: 'g', estimatedEur: 1.2, priceKnown: true },
    { key: 'lait', qty: 1, unit: 'l', estimatedEur: 1.1, priceKnown: true },
  ];
  test('pluriels, noms libres et lignes scindées par unité reconnus', () => {
    const r = resumeCourses(lignes, ['oeufs', 'pomme-de-terre']);
    expect(r.dejaLa.map((l) => l.key)).toEqual(['oeuf', 'libre:Pommes de terre|g']);
    expect(r.aAcheter.map((l) => l.key)).toEqual(['riz', 'lait']);
    expect(r.total).toBe(2.3);
    expect(r.totalDejaLa).toBe(3.5);
    expect(r.estime).toBe(false);
  });
  test('frigo vide : tout à acheter, aucune ligne perdue', () => {
    const r = resumeCourses(lignes, []);
    expect(r.aAcheter).toHaveLength(4);
    expect(r.dejaLa).toHaveLength(0);
    expect(r.estime).toBe(true);
    expect(resumeCourses(null, null).aAcheter).toEqual([]);
  });
});

describe('remplacements achetés', () => {
  const recette = {
    id: 'r1',
    servings: 2,
    ingredients: [
      { key: 'beurre', qty: 50, unit: 'g' },
      { key: 'lait', qty: 200, unit: 'ml' },
    ],
  };
  test('substituerRecette : clé et quantité (ratio), recette d’origine intacte', () => {
    const r = substituerRecette(recette, { beurre: 'huile-olive' });
    expect(r.ingredients[0]).toMatchObject({ key: 'huile-olive', qty: 40, remplace: 'beurre' });
    expect(r.ingredients[1]).toBe(recette.ingredients[1]);
    expect(recette.ingredients[0].key).toBe('beurre');
    expect(substituerRecette(recette, { beurre: 'inconnu' })).toBe(recette);
    expect(substituerRecette(null, {})).toBe(null);
  });
  test('index avec remplacements : les courses achètent le remplaçant', () => {
    const idx = new Map([['r1', recette]]);
    const subs = { r1: { lait: 'boisson-avoine' } };
    const plan = { weekStart: '2026-12-14', meals: [{ key: '0-soir', recipeId: 'r1' }] };
    expect(planASubstitutions(plan, subs)).toBe(true);
    expect(planASubstitutions(plan, {})).toBe(false);
    const wrapped = indexAvecSubstitutions(idx, subs);
    expect(wrapped.get('r1').ingredients[1].key).toBe('boisson-avoine');
    expect(wrapped.get('r1')).toBe(wrapped.get('r1')); // mis en cache
    expect(indexAvecSubstitutions(idx, {})).toBe(idx);
    const ings = {
      beurre: { aisle: 'cremerie' },
      lait: { aisle: 'cremerie' },
      'boisson-avoine': { aisle: 'cremerie' },
    };
    const sh = buildShoppingList({
      plan,
      recipes: wrapped,
      ingredients: ings,
      profile: { adults: 2, children: 0 },
    });
    const keys = sh.lines.map((l) => l.key);
    expect(keys).toContain('boisson-avoine');
    expect(keys).not.toContain('lait');
  });
});

describe('rangement par rayon et total', () => {
  const lignes = [
    { key: 'riz', aisle: 'epicerie', estimatedEur: 1.2, priceKnown: true },
    { key: 'tomate', aisle: 'fruits-legumes', estimatedEur: 2, priceKnown: true },
    { key: 'carotte', aisle: 'fruits-legumes', estimatedEur: 1, priceKnown: false },
    { key: 'x', estimatedEur: 0.5, priceKnown: true },
  ];
  test('ordre du magasin, par nom dans le rayon, total par rayon', () => {
    const g = grouperParRayon(lignes, (k) => k);
    expect(g.map((x) => x.aisle)).toEqual(['fruits-legumes', 'epicerie']);
    expect(g[0].lignes.map((l) => l.key)).toEqual(['carotte', 'tomate']);
    expect(g[0].total).toBe(3);
    expect(g[1].lignes.map((l) => l.key)).toEqual(['riz', 'x']); // sans rayon : épicerie
    expect(grouperParRayon(null)).toEqual([]);
  });
  test('total des lignes cochées', () => {
    expect(totalCoche(lignes)).toEqual({ total: 4.7, n: 4, estime: true });
    expect(totalCoche(lignes, new Set(['riz', 'tomate']))).toEqual({
      total: 3.2,
      n: 2,
      estime: false,
    });
    expect(totalCoche(lignes, [])).toEqual({ total: 0, n: 0, estime: false });
  });
});

describe('filtres Recettes : prix, kcal, protéines, tri', () => {
  test('bascule, puces et remise à zéro', () => {
    let f = basculer(FILTRES_VIDES, 'maxCost', 3);
    f = basculer(f, 'maxKcal', 600);
    f = basculer(f, 'minProtein', 20);
    f = basculer(f, 'tri', 'prix');
    expect(compterFiltres(f)).toBe(4);
    expect(pucesActives(f).map((p) => p.kind)).toEqual(['maxCost', 'maxKcal', 'minProtein', 'tri']);
    expect(basculer(f, 'maxCost', 3).maxCost).toBe(null);
    expect(basculer(f, 'tri', 'nimporte').tri).toBe('pertinence');
    const sansTri = retirerPuce(f, { kind: 'tri' });
    expect(sansTri.tri).toBe('pertinence');
    expect(compterFiltres(sansTri)).toBe(3);
    expect(compterFiltres(FILTRES_VIDES)).toBe(0);
  });
  test('affiner : prix maximal et tris, inconnus jamais écartés et triés en dernier', () => {
    const cols = {
      cost: [25, 60, 0, 15], // dixièmes d'euro
      time: [6, 2, 4, 0], // pas de 5 min
      prot: [10, 35, 22, 0],
    };
    const legacy = [{ id: 'a' }];
    const info = () => ({ cout: 1, temps: 15, prot: 40 });
    const refs = Int32Array.from([0, 1, 2, 3, -1]);
    expect(affinerResultats(refs, legacy, FILTRES_VIDES, cols, info)).toBe(refs);
    expect(affinerResultats(refs, legacy, { maxCost: 3 }, cols, info)).toEqual([0, 2, 3, -1]);
    expect(affinerResultats(refs, legacy, { tri: 'prix' }, cols, info)).toEqual([-1, 3, 0, 1, 2]);
    expect(affinerResultats(refs, legacy, { tri: 'temps' }, cols, info)).toEqual([1, -1, 2, 0, 3]);
    expect(affinerResultats(refs, legacy, { tri: 'proteines' }, cols, info)).toEqual([
      -1, 1, 2, 0, 3,
    ]);
    expect(affinerResultats(null, null, { tri: 'prix' }, null, null)).toEqual([]);
  });
  test('affiner : kcal et protéines appliqués aux recettes écrites à la main, inconnus gardés', () => {
    const legacy = [
      { id: 'leger', kcal: 450, protein: 30 },
      { id: 'lourd', kcal: 900, protein: 35 },
      { id: 'maigre', kcal: 400, protein: 8 },
      { id: 'inconnu' },
    ];
    const info = (r) => ({ cout: 0, temps: 0, prot: r.protein || 0, kcal: r.kcal || 0 });
    const refs = [7, -1, -2, -3, -4];
    // la case 7 du catalogue est déjà filtrée par searchCatalog : gardée
    expect(affinerResultats(refs, legacy, { maxKcal: 600 }, {}, info)).toEqual([7, -1, -3, -4]);
    expect(affinerResultats(refs, legacy, { minProtein: 20 }, {}, info)).toEqual([7, -1, -2, -4]);
    expect(affinerResultats(refs, legacy, { maxKcal: 600, minProtein: 20 }, {}, info)).toEqual([
      7, -1, -4,
    ]);
  });
});

describe('effet d’un réglage avant de l’appliquer', () => {
  const recettes = new Map([
    [
      'long',
      {
        id: 'long',
        timeMin: 60,
        tags: ['vegetarien'],
        ingredients: [{ key: 'riz', qty: 100, unit: 'g' }],
      },
    ],
    [
      'court',
      {
        id: 'court',
        timeMin: 15,
        tags: ['vegetarien'],
        ingredients: [{ key: 'oeuf', qty: 2, unit: 'u' }],
      },
    ],
    [
      'viande',
      {
        id: 'viande',
        timeMin: 20,
        tags: [],
        ingredients: [{ key: 'boeuf-hache', qty: 200, unit: 'g' }],
      },
    ],
  ]);
  const plan = {
    weekStart: '2026-12-14',
    meals: [
      { key: '0-soir', recipeId: 'long' },
      { key: '1-soir', recipeId: 'court' },
      { key: '2-soir', recipeId: 'viande' },
      { key: '3-soir', recipeId: 'long', locked: true },
      { key: '4-soir', free: true },
    ],
  };
  test('temps maximal : seuls les repas devenus trop longs, jamais un repas verrouillé', () => {
    const r = repasAChanger(plan, {
      recipes: recettes,
      ingredients: {},
      profile: { maxTimeMin: 30 },
      avant: {},
    });
    expect(r.autres).toEqual(['0-soir']);
    expect(r.total).toBe(1);
  });
  test('régime : repas qui ne conviennent plus', () => {
    const r = repasAChanger(plan, {
      recipes: recettes,
      ingredients: {},
      profile: { diets: ['vegetarien'] },
      avant: {},
    });
    expect(r.regime).toEqual(['2-soir']);
    expect(r.total).toBe(1);
  });
  test('rien de changé ou données absentes : aucun repas', () => {
    expect(repasAChanger(plan, { recipes: recettes, profile: {}, avant: {} }).total).toBe(0);
    expect(repasAChanger(null, {}).total).toBe(0);
    expect(repasAChanger(plan, { recipes: null, profile: { maxTimeMin: 10 } }).total).toBe(0);
  });
  test('clés modifiées', () => {
    expect(clesModifiees({ a: 1, b: [1] }, { a: 1, b: [1, 2], c: null })).toEqual(['b', 'c']);
    expect(clesModifiees(null, null)).toEqual([]);
  });
});

describe('« Toujours » jamais acheté', () => {
  test('clés de tout le garde-manger, et lignes « Toujours » rangées dans « Déjà chez vous »', () => {
    expect(clesChezVous(['oeuf', 'sel'], ['sel', 'huile-olive', 3])).toEqual(['oeuf', 'sel', 'huile-olive']);
    expect(clesChezVous(null, undefined)).toEqual([]);
    const lignes = [
      { key: 'huile-olive', estimatedEur: 4, priceKnown: true },
      { key: 'tomate', estimatedEur: 2, priceKnown: true },
    ];
    const r = resumeCourses(lignes, testeurFrigo(clesChezVous([], ['huile-olive'])));
    expect(r.aAcheter.map((l) => l.key)).toEqual(['tomate']);
    expect(r.dejaLa.map((l) => l.key)).toEqual(['huile-olive']);
    expect(r.total).toBe(2);
  });
});

describe('« Annuler » après « Appliquer »', () => {
  const avant = {
    weekStart: '2026-12-14',
    meals: [
      { key: 'a', recipeId: 'r1' },
      { key: 'b', recipeId: 'r2' },
      { key: 'c', recipeId: 'r3' },
    ],
  };
  const apres = {
    weekStart: '2026-12-14',
    meals: [
      { key: 'a', recipeId: 'x1' },
      { key: 'b', recipeId: 'x2' },
      { key: 'c', recipeId: 'r3' },
    ],
  };
  test('seuls les repas changés et restés tels quels reprennent leur version d’avant', () => {
    const courant = {
      weekStart: '2026-12-14',
      meals: [
        { key: 'a', recipeId: 'x1' },
        { key: 'b', recipeId: 'y2', manual: true },
        { key: 'c', recipeId: 'r3', locked: true },
      ],
    };
    const r = planAnnule(courant, avant, apres, ['a', 'b']);
    expect(r.n).toBe(1);
    expect(r.plan.meals.map((m) => m.recipeId)).toEqual(['r1', 'y2', 'r3']);
    expect(r.plan.meals[2].locked).toBe(true);
  });
  test('verrou posé entre-temps gardé ; sans « après », repris s’il diffère', () => {
    const courant = {
      weekStart: '2026-12-14',
      meals: [
        { key: 'a', recipeId: 'x1', locked: true },
        { key: 'b', recipeId: 'x2' },
      ],
    };
    const r = planAnnule(courant, avant, null, ['a', 'b']);
    expect(r.plan.meals.map((m) => m.recipeId)).toEqual(['x1', 'r2']);
  });
  test('autre semaine, rien à reprendre ou données invalides : null', () => {
    expect(planAnnule({ ...apres, weekStart: '2026-12-21' }, avant, apres, ['a'])).toBeNull();
    expect(planAnnule(avant, avant, apres, ['a'])).toBeNull();
    expect(planAnnule(apres, avant, apres, [])).toBeNull();
    expect(planAnnule(null, avant, apres, ['a'])).toBeNull();
    expect(planAnnule(apres, null, apres, ['a'])).toBeNull();
  });
});
