// Personnalisation (goûts, objectifs, équipement, frigo avec dates) sur le catalogue complet : la génération
// reste rapide (même budget que menus-perf.test.js) et le surcoût face au même profil sans goûts reste petit.
import { generatePlan } from '../lib/menus/planner';
import { getCatalog, getIngredients, getRecipes, resetMenusCache } from '../lib/menus/recipes';
import { initCatalog } from '../lib/menus/catalog';

const MARGE =
  Number(process.env.PERF_FACTEUR) ||
  Math.max(
    process.env.CI ? 5 : 3,
    Math.ceil(require('os').loadavg()[0] / require('os').cpus().length)
  );

const mesure = (fn, n) => {
  const t = [];
  for (let i = 0; i < n; i++) {
    const a = performance.now();
    fn(i);
    t.push(performance.now() - a);
  }
  t.sort((x, y) => x - y);
  return { moy: t.reduce((s, v) => s + v, 0) / n, p95: t[Math.floor(n * 0.95)] };
};

afterAll(() => resetMenusCache());

test('plan personnalisé sur tout le catalogue : rapide, surcoût limité', () => {
  initCatalog();
  const catalog = getCatalog();
  const ingredients = getIngredients();
  const legacy = getRecipes();
  const ids = legacy.slice(0, 120).map((r) => r.id);
  const demain = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const notes = {};
  ids.slice(0, 40).forEach((id, i) => {
    notes[id] = { n: i % 3 === 0 ? 'pasAime' : 'aime', u: 1, p: { kid: { n: 'pasAime', u: 1 } } };
  });
  const refus = {};
  ids.slice(40, 70).forEach((id, i) => {
    refus[id] = { u: Date.now() - i * 86400000, c: 1 + (i % 3), def: i % 5 === 0 };
  });
  const recents = {};
  ids.slice(70, 110).forEach((id, i) => {
    recents[id] = 1 + (i % 3);
  });
  const members = [
    { id: 'moi', name: 'Moi', age: 38 },
    { id: 'kid', name: 'Kid', age: 7 },
  ];
  const base = { members, budget: 80 };
  const perso = {
    ...base,
    objectives: ['moins-cher', 'moins-viande', 'charge-mentale'],
    equipment: ['four', 'plaques', 'micro-ondes'],
    fridge: ['riz', { key: 'poulet-filet', expires: demain }, 'tomate', { key: 'oeuf', qty: 6 }],
    perso: {
      favorites: ids.slice(0, 20),
      recents,
      cooked: { [ids[3]]: { count: 4, last: 1 } },
      gouts: {
        notes,
        refus,
        ingredients: { _: { porc: 'evite' }, kid: { champignon: 'jamais', poivron: 'evite' } },
        duels: { [ids[5]]: { g: 3, p: 0 } },
        traits: { 'p:volaille': 3, 'c:italienne': 2 },
      },
    },
  };
  generatePlan({ recipes: catalog, ingredients, profile: base, seed: 99 });
  generatePlan({ recipes: catalog, ingredients, profile: perso, seed: 99 });
  const sans = mesure(
    (i) => generatePlan({ recipes: catalog, ingredients, profile: base, seed: i + 1 }),
    15
  );
  const avec = mesure(
    (i) => generatePlan({ recipes: catalog, ingredients, profile: perso, seed: i + 1 }),
    15
  );
  console.log(
    `plan sans goûts : moy ${sans.moy.toFixed(1)} ms, p95 ${sans.p95.toFixed(1)} ms ; ` +
      `avec goûts : moy ${avec.moy.toFixed(1)} ms, p95 ${avec.p95.toFixed(1)} ms`
  );
  expect(avec.moy).toBeLessThan(150 * MARGE);
  expect(avec.p95).toBeLessThan(300 * MARGE);
  expect(avec.moy).toBeLessThan(Math.max(sans.moy * 1.6, sans.moy + 60) * (MARGE / 3));
  // le plan respecte les exclusions (refus définitifs, « jamais » de l'enfant, four présent)
  const plan = generatePlan({ recipes: catalog, ingredients, profile: perso, seed: 5 });
  const def = new Set(Object.keys(refus).filter((id) => refus[id].def));
  for (const m of plan.meals) {
    expect(def.has(m.recipeId)).toBe(false);
    const r = m.recipeId ? catalog.get(m.recipeId) : null;
    if (r)
      for (const it of r.ingredients) if (!it.optional) expect(it.key).not.toMatch(/^champignon/);
  }
});
