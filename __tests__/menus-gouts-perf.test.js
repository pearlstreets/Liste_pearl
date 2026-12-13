// Personnalisation (goûts, objectifs, équipement, frigo avec dates) sur le catalogue complet : la génération
// reste rapide (même budget que menus-perf.test.js) et le surcoût face au même profil sans goûts reste petit.
import { generatePlan } from '../lib/menus/planner';
import { getCatalog, getIngredients, getRecipes, resetMenusCache } from '../lib/menus/recipes';
import { initCatalog } from '../lib/menus/catalog';

// Marge de charge machine PLAFONNÉE (4 au plus) : le test reste un vrai garde même sur un poste chargé.
// PERF_FACTEUR=1 sur machine au calme ou sur le pool AWS.
const MARGE =
  Number(process.env.PERF_FACTEUR) ||
  Math.min(
    4,
    Math.max(process.env.CI ? 2 : 1.5, require('os').loadavg()[0] / require('os').cpus().length)
  );

const mediane = (t) => {
  const s = [...t].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

// Mesures ALTERNÉES (sans, avec, sans, avec…) : une variation de charge pèse pareil sur les deux séries,
// donc le rapport avec/sans ne dépend pas de la charge et se vérifie sans marge.
const mesurer = (fa, fb, n) => {
  const a = [];
  const b = [];
  for (let i = 0; i < n; i++) {
    let t = performance.now();
    fa(i);
    a.push(performance.now() - t);
    t = performance.now();
    fb(i);
    b.push(performance.now() - t);
  }
  const p95 = (x) => [...x].sort((u, v) => u - v)[Math.floor(x.length * 0.95)];
  return { sans: { med: mediane(a), p95: p95(a) }, avec: { med: mediane(b), p95: p95(b) } };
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
  // Le frigo fait entrer exprès plus de plats dans la liste courte (« frigo d'abord ») : son coût est
  // voulu. Le surcoût relatif se mesure donc sur les goûts, objectifs et équipement SANS frigo ;
  // le profil complet (frigo compris) garde les bornes de temps absolues.
  const { fridge: _frigo, ...persoSansFrigo } = perso;
  generatePlan({ recipes: catalog, ingredients, profile: base, seed: 99 });
  generatePlan({ recipes: catalog, ingredients, profile: perso, seed: 99 });
  const { sans, avec: gouts } = mesurer(
    (i) => generatePlan({ recipes: catalog, ingredients, profile: base, seed: i + 1 }),
    (i) => generatePlan({ recipes: catalog, ingredients, profile: persoSansFrigo, seed: i + 1 }),
    21
  );
  const { avec } = mesurer(
    () => {},
    (i) => generatePlan({ recipes: catalog, ingredients, profile: perso, seed: i + 1 }),
    21
  );
  console.log(
    `plan sans goûts : médiane ${sans.med.toFixed(1)} ms, p95 ${sans.p95.toFixed(1)} ms ; ` +
      `goûts sans frigo : médiane ${gouts.med.toFixed(1)} ms ; ` +
      `profil complet : médiane ${avec.med.toFixed(1)} ms, p95 ${avec.p95.toFixed(1)} ms ; marge ${MARGE}`
  );
  expect(avec.med).toBeLessThan(150 * MARGE);
  expect(avec.p95).toBeLessThan(300 * MARGE);
  // surcoût des goûts : 30 % au plus (+ 15 ms de bruit), sans marge de charge
  expect(gouts.med).toBeLessThan(sans.med * 1.3 + 15);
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
