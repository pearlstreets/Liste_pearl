// Parcours « Mon menu » : équipement (four absent = recettes au four écartées), animaux, objectifs,
// pesco-végétarien, résumé des réglages, niveau de prix, Nutri-Score, ingrédients principaux et des étapes.
import {
  EQUIPMENT,
  cleanEquipment,
  forbiddenTagsFor,
  cleanPets,
  cleanObjectives,
  settingsCounts,
  priceLevel,
  nutriScore,
  mainIngredientKeys,
  stepIngredient,
  inSeason,
} from '../lib/menus/parcours';
import { normalizeProfile } from '../lib/menus/profile';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import { getCatalog, getIngredients, resetMenusCache } from '../lib/menus/recipes';
import { rejectReason, generatePlan } from '../lib/menus/planner';
import { eligibleCatalog, prepareElig, eligSig } from '../lib/menus/pool';

const reel = () => ({
  meta: require('../data/menus/gen/meta.js'),
  hdr: require('../data/menus/gen/hdr.js'),
  loaders: require('../data/menus/gen/loaders.js'),
});

afterAll(() => {
  setGenSource(null);
  resetMenusCache();
});

describe('réglages du parcours dans le profil', () => {
  test('équipement : liste assainie, null = non réglé', () => {
    expect(cleanEquipment(['four', 'four', 'inconnu', 'mixeur'])).toEqual(['four', 'mixeur']);
    expect(cleanEquipment(null)).toBeNull();
    expect(cleanEquipment('four')).toBeNull();
    expect(EQUIPMENT).toContain('air-fryer');
  });

  test('tags refusés : seul le four est connu des données', () => {
    expect(forbiddenTagsFor(null)).toEqual([]);
    expect(forbiddenTagsFor(['four'])).toEqual([]);
    expect(forbiddenTagsFor([])).toEqual(['four']);
    expect(forbiddenTagsFor(['plaques', 'micro-ondes'])).toEqual(['four']);
  });

  test('animaux et objectifs', () => {
    expect(cleanPets({ dogs: 2.4, cats: -3 })).toEqual({ dogs: 2, cats: 0 });
    expect(cleanPets({ dogs: 99 })).toEqual({ dogs: 10, cats: 0 });
    expect(cleanPets(null)).toBeNull();
    expect(cleanObjectives(['moins-cher', 'x', 'moins-cher'])).toEqual(['moins-cher']);
    expect(cleanObjectives(undefined)).toBeNull();
  });

  test('normalizeProfile garde les nouveaux champs seulement quand ils sont donnés (idempotent)', () => {
    const vide = normalizeProfile({ adults: 2 });
    expect(vide.equipment).toBeUndefined();
    expect(vide.pets).toBeUndefined();
    expect(vide.objectives).toBeUndefined();
    expect(vide.pesco).toBeUndefined();
    const p = normalizeProfile({
      adults: 2,
      equipment: ['plaques', 'four', 'bidon'],
      pets: { dogs: 1, cats: 2 },
      objectives: ['decouvrir'],
      pesco: true,
    });
    expect(p.equipment).toEqual(['plaques', 'four']);
    expect(p.pets).toEqual({ dogs: 1, cats: 2 });
    expect(p.objectives).toEqual(['decouvrir']);
    expect(p.pesco).toBe(true);
    expect(normalizeProfile(p)).toEqual(p);
  });

  test('résumé des réglages de la barre', () => {
    expect(
      settingsCounts({
        adults: 2,
        children: 1,
        diets: ['vegan'],
        excludedIngredients: ['gluten', 'coriandre'],
        prefs: { cuisines: ['italienne'], likes: ['tomate', 'riz'] },
        equipment: ['four', 'mixeur'],
        pesco: true,
      })
    ).toEqual({ foyer: 3, regime: 3, gouts: 4, equipement: 2 });
    expect(settingsCounts(null)).toEqual({ foyer: 0, regime: 0, gouts: 0, equipement: 0 });
  });
});

describe('éligibilité selon l’équipement et pesco-végétarien', () => {
  const four = { id: 'r-four', ingredients: [{ key: 'x', qty: 1, unit: 'u' }], tags: ['four'] };
  const feu = { id: 'r-feu', ingredients: [{ key: 'x', qty: 1, unit: 'u' }], tags: [] };

  test('four absent : recette au four refusée (equipment), le reste passe', () => {
    expect(rejectReason(four, {}, { equipment: ['plaques'] })).toBe('equipment');
    expect(rejectReason(feu, {}, { equipment: ['plaques'] })).toBeNull();
    expect(rejectReason(four, {}, { equipment: ['four'] })).toBeNull();
    expect(rejectReason(four, {}, {})).toBeNull();
  });

  test('pesco-végétarien : recettes végétariennes exigées ; la signature change avec l’équipement', () => {
    expect(rejectReason(feu, {}, { pesco: true })).toBe('diet');
    expect(rejectReason({ ...feu, tags: ['vegetarien'] }, {}, { pesco: true })).toBeNull();
    expect(eligSig(prepareElig({ equipment: [] }))).not.toBe(eligSig(prepareElig({})));
    expect(eligSig(prepareElig({ equipment: ['four'] }))).toBe(eligSig(prepareElig({})));
  });

  test('catalogue réel : aucun plat au four quand le four manque', () => {
    resetMenusCache();
    resetGenSource();
    setGenSource(reel());
    const cat = getCatalog();
    const ings = getIngredients();
    const profile = { adults: 2, equipment: ['plaques', 'micro-ondes'] };
    const el = eligibleCatalog(cat, ings, profile);
    expect(el.rejected.equipment).toBeGreaterThan(0);
    const plan = generatePlan({ recipes: cat, ingredients: ings, profile, seed: 5 });
    const ids = plan.meals.filter((m) => m.recipeId).map((m) => m.recipeId);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(cat.get(id).tags).not.toContain('four');
  });
});

describe('fiche et carte', () => {
  test('niveau de prix', () => {
    expect(priceLevel(1.9)).toBe(1);
    expect(priceLevel(2.5)).toBe(1);
    expect(priceLevel(3)).toBe(2);
    expect(priceLevel(6)).toBe(3);
    expect(priceLevel(0)).toBeNull();
    expect(priceLevel(undefined)).toBeNull();
  });

  test('Nutri-Score : valeurs pour 100 g, null si une valeur manque', () => {
    // salade de légumes : peu d'énergie, beaucoup de légumes
    const a = nutriScore(
      { kj: 250, satures: 0.5, sucres: 3, sel: 0.3, fibres: 3, proteines: 3 },
      85
    );
    expect(a.grade).toBe('A');
    // plat riche
    const e = nutriScore(
      { kj: 1700, satures: 9, sucres: 20, sel: 2, fibres: 0.5, proteines: 10 },
      0
    );
    expect(['D', 'E']).toContain(e.grade);
    expect(nutriScore({ kj: 250, satures: null, sucres: 3, sel: 0.3, fibres: 3, proteines: 3 })).toBeNull();
    expect(nutriScore(null)).toBeNull();
  });

  test('ingrédients principaux : hors placard et facultatifs', () => {
    const ings = { sel: { pantry: true }, poulet: {}, riz: {}, citron: {} };
    const r = {
      ingredients: [
        { key: 'sel' },
        { key: 'poulet' },
        { key: 'citron', optional: true },
        { key: 'riz' },
      ],
    };
    expect(mainIngredientKeys(r, ings, 3)).toEqual(['poulet', 'riz']);
    expect(mainIngredientKeys({ ...r, dp: { main: 'riz' } }, ings, 1)).toEqual(['riz']);
    expect(mainIngredientKeys(null, ings)).toEqual([]);
  });

  test('ingrédient d’une étape : premier nom cité', () => {
    const lines = [{ key: 'oignon' }, { key: 'cuisse-poulet' }, { key: 'sel' }];
    const names = { oignon: 'Oignon', 'cuisse-poulet': 'Cuisses de poulet', sel: 'Sel' };
    const ings = { sel: { pantry: true } };
    const nameOf = (k) => names[k];
    expect(stepIngredient('Faire dorer le poulet puis ajouter l’oignon.', lines, nameOf, ings)).toBe(
      'cuisse-poulet'
    );
    expect(stepIngredient('Émincer les oignons.', lines, nameOf, ings)).toBe('oignon');
    expect(stepIngredient('Saler.', lines, nameOf, ings)).toBeNull();
    expect(stepIngredient('', lines, nameOf, ings)).toBeNull();
  });

  test('de saison', () => {
    expect(inSeason({ tags: ['hiver'] }, 0)).toBe(true);
    expect(inSeason({ tags: ['ete'] }, 0)).toBe(false);
    expect(inSeason({ tags: ['ete'] }, null)).toBe(false);
  });
});
