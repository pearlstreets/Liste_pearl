// Menu automatique, échanges et idées : ils choisissent d'après la recette telle que le foyer la cuisine.
import { getCatalog, getIngredients, getRecipes, resetMenusCache } from '../lib/menus/recipes';
import { getCore } from '../lib/menus/catalog';
import { eligibleCatalog, rejectWith, prepareElig, sampleMains } from '../lib/menus/pool';
import { generatePlan, swapMeal } from '../lib/menus/planner';
import { indexAvecSubstitutions, substituerRecette } from '../lib/menus/coursesFoyer';
import { dishProfile } from '../lib/menus/variety';
import { sideCandidates } from '../lib/menus/sides';
import { matchHealth, healthOf } from '../lib/menus/healthy';
import { estimateRecipeCost } from '../lib/menus/pricing';
import { proposeBatch } from '../lib/menus/batch';

const ing = getIngredients();
const cat = getCatalog();
afterAll(() => resetMenusCache());

/** Première recette générée qui contient `cle` et vérifie `ok`. */
const generee = (cle, ok = () => true) => {
  const c = getCore();
  for (let row = 0; row < c.N; row++) {
    const r = cat.getRow(row);
    if (r && r.ingredients.some((i) => i.key === cle && !i.optional) && ok(r)) return r;
  }
  return null;
};
const plat = (r) => r.course === 'plat' && r.sub !== 'accompagnements';
const poulet = generee('poulet-filet', (r) => plat(r) && r.dp.main === 'poulet-filet');

describe('catalogue des recettes cuisinées', () => {
  test('sans remplacement : le catalogue d’origine lui-même', () => {
    expect(indexAvecSubstitutions(cat, {})).toBe(cat);
    expect(indexAvecSubstitutions(cat, null)).toBe(cat);
  });

  test('recette générée : lue par identifiant et par case avec ses nouveaux ingrédients, objet stable', () => {
    const x = indexAvecSubstitutions(cat, { [poulet.id]: { 'poulet-filet': 'tofu' } });
    const r = x.get(poulet.id);
    expect(r.ingredients.some((i) => i.key === 'tofu' && i.remplace === 'poulet-filet')).toBe(true);
    expect(x.getRow(x.rowOf(poulet.id))).toBe(r);
    expect(x.get(poulet.id)).toBe(r);
    expect(cat.get(poulet.id).ingredients.some((i) => i.key === 'poulet-filet')).toBe(true);
    // relue après avoir quitté le cache des cases : toujours le même objet
    for (let row = 0; row < 700; row++) x.getRow(row);
    expect(x.get(poulet.id)).toBe(r);
    expect(x.size).toBe(cat.size);
  });

  test('plat principal relu sur les nouveaux ingrédients, famille gardée', () => {
    const r = substituerRecette(poulet, { 'poulet-filet': 'tofu' });
    const dp = dishProfile(r, ing);
    expect(dp.mains).toContain('tofu');
    expect(dp.mains).not.toContain('poulet-filet');
    expect(dp.family).toBe(poulet.family);
    expect(dishProfile(poulet, ing).main).toBe('poulet-filet');
  });

  test('une seule fois dans les plats possibles, au prix et avec le plat principal cuisinés', () => {
    const x = indexAvecSubstitutions(cat, { [poulet.id]: { 'poulet-filet': 'tofu' } });
    const avant = eligibleCatalog(cat, ing, {});
    const el = eligibleCatalog(x, ing, {});
    expect(el.M).toBe(avant.M);
    const ids = Array.from({ length: el.M }, (_, i) => el.idOfEntry(i)).filter(
      (id) => id === poulet.id
    );
    expect(ids).toHaveLength(1);
    const en = el.entryOf(poulet.id);
    const r = x.get(poulet.id);
    expect(el.objOfEntry(en)).toBe(r);
    expect(el.cost[en]).toBe(Math.round(estimateRecipeCost(r, ing, r.servings).perPerson * 10));
    expect(getCore().ING[el.main1[en] - 1]).toBe(dishProfile(r, ing).main);
    // le calcul partagé avec le catalogue d'origine reste intact
    expect(eligibleCatalog(cat, ing, {}).gen.all[cat.rowOf(poulet.id)]).toBe(1);
    expect(avant.gen.nMains).toBe(el.gen.nMains + 1);
  });
});

describe('choix automatiques', () => {
  test('allergie au gluten : la recette réparée revient, celle que le remplaçant gâche sort', () => {
    const profil = { adults: 2, excludedIngredients: ['gluten'] };
    const e = prepareElig(profil);
    const ble = generee(
      'farine',
      (r) =>
        plat(r) &&
        rejectWith(r, ing, e) &&
        !rejectWith(substituerRecette(r, { farine: 'farine-riz' }), ing, e)
    );
    if (ble) {
      expect(eligibleCatalog(cat, ing, profil).allows(ble.id)).toBe(false);
      const x = indexAvecSubstitutions(cat, { [ble.id]: { farine: 'farine-riz' } });
      expect(eligibleCatalog(x, ing, profil).allows(ble.id)).toBe(true);
    }
    const sansSoja = { adults: 2, excludedIngredients: ['soja'] };
    const y = indexAvecSubstitutions(cat, { [poulet.id]: { 'poulet-filet': 'tofu' } });
    expect(eligibleCatalog(cat, ing, sansSoja).allows(poulet.id)).toBe(true);
    const el = eligibleCatalog(y, ing, sansSoja);
    expect(el.allows(poulet.id)).toBe(false);
    expect(el.entryOf(poulet.id)).toBe(-1);
  });

  test('semaine, échange et idées : aucun plat refusé une fois cuisiné', () => {
    // toutes les recettes au poulet du menu d'origine passent au tofu, dans un foyer allergique au soja
    const profil = { adults: 2, excludedIngredients: ['soja'] };
    const base = { ingredients: ing, profile: profil, weekStart: '2026-11-02' };
    const subs = {};
    for (let row = 0; row < getCore().N; row++) {
      const r = cat.getRow(row);
      if (r && r.ingredients.some((i) => i.key === 'poulet-filet'))
        subs[r.id] = { 'poulet-filet': 'tofu' };
    }
    for (const r of getRecipes())
      if (r.ingredients.some((i) => i.key === 'poulet-filet'))
        subs[r.id] = { 'poulet-filet': 'tofu' };
    const x = indexAvecSubstitutions(cat, subs);
    const e = prepareElig(profil);
    for (let seed = 1; seed <= 6; seed++) {
      let plan = generatePlan({ ...base, recipes: x, seed });
      const m = plan.meals.find((k) => k.recipeId && !k.leftover);
      plan = swapMeal({ ...base, recipes: x, plan, mealKey: m.key, seed });
      const ids = plan.meals.flatMap((k) => [k.recipeId, k.sideId]).filter(Boolean);
      expect(ids.length).toBeGreaterThan(5);
      for (const id of ids) expect([id, rejectWith(x.get(id), ing, e)]).toEqual([id, null]);
    }
    for (const r of sampleMains(eligibleCatalog(x, ing, profil), { n: 40 }))
      expect(rejectWith(r, ing, e)).toBeNull();
  });

  test('accompagnement généré remplacé : proposé une seule fois', () => {
    const { id } = sideCandidates(cat, ing, {}, { forId: poulet.id, n: 50 }).find(
      (r) => r.generated
    );
    const cote = cat.get(id);
    expect(cote).toBeTruthy();
    // aucun remplacement permis ne touche ces accompagnements aujourd'hui : recette cuisinée posée directement
    const x = cat.withCooked([id], (r) => ({
      ...r,
      ingredients: r.ingredients.map((l, k) => (k === 0 ? { ...l, key: 'aubergine' } : l)),
    }));
    expect(x.get(id)).not.toBe(cote);
    const out = sideCandidates(x, ing, {}, { forId: poulet.id, n: 5000 }).map((r) => r.id);
    expect(out.length).toBe(new Set(out).size);
    expect(out).toContain(cote.id);
  });

  test('repères santé et préparations d’avance lus sur la recette cuisinée', () => {
    const r = substituerRecette(poulet, { 'poulet-filet': 'tofu' });
    const h = healthOf(r, ing);
    expect(matchHealth(r, { minVeg: h.veg + 1 }, ing)).toBe(false);
    expect(matchHealth(r, { minVeg: Math.max(1, h.veg) }, ing)).toBe(h.veg > 0);
    const x = indexAvecSubstitutions(cat, { [poulet.id]: { 'poulet-filet': 'tofu' } });
    expect(proposeBatch({ recipes: x, ingredients: ing, profile: {}, seed: 1 }).length).toBe(3);
  });
});
