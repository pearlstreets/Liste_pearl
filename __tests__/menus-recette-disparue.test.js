// Recette référencée (semaine, accompagnement, favoris, cuisinées, historique, fait maison) qui n'existe plus
// dans le catalogue : la logique l'ignore sans planter et garde toutes les autres données.
import { INGREDIENTS, RECIPES } from './menus-fixtures';
import { generatePlan, lockedFromPlan } from '../lib/menus/planner';
import { buildShoppingList, planRecipes } from '../lib/menus/shopping';
import { dayNutrition, weekTargets } from '../lib/menus/nutrition';
import { estimateMealsCost } from '../lib/menus/pricing';
import { mealSide, dayTotals } from '../lib/menus/sides';
import { planBatchMeals, proposeBatch, buildSession } from '../lib/menus/batch';
import { propositionsCeSoir } from '../lib/menus/ceSoir';
import { recettesMaisonDe, recetteChoisie, cleanFaitMaison } from '../lib/menus/faitMaison';
import { listesRemplacement } from '../components/menus/gouts/logique';
import { indexRecipes } from '../lib/menus/util';

const DISPARUE = 'recette-disparue-du-catalogue';
const profile = { adults: 2, children: 0 };
const base = () => ({ recipes: RECIPES, ingredients: INGREDIENTS, profile, seed: 7 });
const idx = new Map(RECIPES.map((r) => [r.id, r]));

// Semaine sauvegardée dont un plat et un accompagnement ont disparu du catalogue.
function semaineAvecDisparue() {
  const plan = generatePlan(base());
  const meals = plan.meals.map((m) => ({ ...m }));
  const cuisines = meals.filter((m) => m.recipeId && !m.free && !m.leftoverOf);
  const cible = cuisines[0];
  const autre = cuisines[1];
  cible.recipeId = DISPARUE;
  autre.sideId = DISPARUE;
  return { plan: { ...plan, meals }, cible, autre };
}

describe('recette disparue du catalogue', () => {
  test('courses, nutrition, prix, accompagnements : la recette absente est ignorée, le reste compte', () => {
    const { plan, cible, autre } = semaineAvecDisparue();
    const sh = buildShoppingList({ plan, recipes: RECIPES, ingredients: INGREDIENTS, profile });
    const ref = buildShoppingList({
      plan: { ...plan, meals: plan.meals.filter((m) => m !== cible) },
      recipes: RECIPES,
      ingredients: INGREDIENTS,
      profile,
    });
    expect(JSON.stringify(sh.lines)).toBe(JSON.stringify(ref.lines));
    expect(sh.lines.length).toBeGreaterThan(0);
    expect(sh.totalEur).toBe(ref.totalEur);
    expect(Array.isArray(planRecipes(plan, profile))).toBe(true);
    expect(() => dayNutrition(plan, RECIPES)).not.toThrow();
    expect(() => weekTargets(plan, RECIPES, profile)).not.toThrow();
    expect(() => estimateMealsCost(plan.meals, RECIPES, INGREDIENTS)).not.toThrow();
    expect(mealSide(autre, RECIPES)).toBeNull();
    expect(() => dayTotals(plan, RECIPES, profile)).not.toThrow();
    expect(cible.recipeId).toBe(DISPARUE); // la donnée sauvegardée n'est pas réécrite
  });

  test('semaine reprise (historique, refaire) : le plat absent est remplacé, les autres plats fixés restent', () => {
    const { plan, cible } = semaineAvecDisparue();
    const gardes = plan.meals.filter((m) => m !== cible && m.recipeId && !m.free && !m.leftoverOf);
    const locked = lockedFromPlan({ meals: plan.meals.map((m) => ({ ...m, locked: true })) });
    const next = generatePlan({ ...base(), locked });
    expect(next.meals.length).toBe(plan.meals.length);
    expect(next.meals.some((m) => m.recipeId === DISPARUE)).toBe(false);
    for (const g of gardes) {
      expect(next.meals.find((m) => m.key === g.key).recipeId).toBe(g.recipeId);
    }
  });

  test('batch cooking et ce soir : la recette absente est sautée', () => {
    const { plan } = semaineAvecDisparue();
    const byId = indexRecipes(RECIPES);
    const pb = planBatchMeals(plan, byId);
    expect(pb.some((x) => x.recipeId === DISPARUE)).toBe(false);
    expect(pb.length).toBeGreaterThan(0);
    expect(() =>
      proposeBatch({ recipes: byId, ingredients: INGREDIENTS, profile, chosen: [DISPARUE, RECIPES[0].id] })
    ).not.toThrow();
    expect(() =>
      buildSession({
        session: { recipes: [{ recipeId: DISPARUE, persons: 2 }, { recipeId: RECIPES[0].id, persons: 2 }] },
        recipes: byId,
        ingredients: INGREDIENTS,
        profile,
      })
    ).not.toThrow();
    expect(() => propositionsCeSoir(plan, plan.meals[0].day, 60, byId)).not.toThrow();
  });

  test('favoris et recettes cuisinées : les ids absents sont écartés des propositions', () => {
    const l = listesRemplacement({
      favoris: [DISPARUE, RECIPES[0].id],
      cuits: { [DISPARUE]: 3, [RECIPES[1].id]: 2 },
      noteDe: () => 5,
      exclus: [],
      existe: (id) => idx.has(id),
    });
    expect(l.favoris).toEqual([RECIPES[0].id]);
    expect(l.apprecies).not.toContain(DISPARUE);
  });

  test('fait maison : un choix vers une recette absente ne casse rien', () => {
    expect(recettesMaisonDe('pain', new Map())).toEqual([]);
    expect(() => recetteChoisie(cleanFaitMaison({ pain: DISPARUE }), 'pain', new Map())).not.toThrow();
    expect(recetteChoisie(cleanFaitMaison({ pain: DISPARUE }), 'pain', new Map())).toBeNull();
  });
});
