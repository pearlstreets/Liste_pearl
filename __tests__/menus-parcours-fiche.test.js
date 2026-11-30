// Parcours « Mon menu » : Nutri-Score d'une fiche, repas de la semaine qui sert une recette, puces
// d'ingrédients fréquents, objectifs cochés et étapes du questionnaire.
import {
  recipeNutriGrade,
  weekMealOf,
  frequentExclusions,
  FREQUENT_EXCLUSIONS,
  toggleInList,
  toggleObjective,
  questionnaireSteps,
  DIET_CARDS,
} from '../lib/menus/parcours';

const per100 = { kj: 400, satures: 1, sucres: 3, sel: 0.4, fibres: 3, proteines: 8 };

describe('recipeNutriGrade', () => {
  it('donne une lettre quand le tableau pour 100 g est complet', () => {
    const g = recipeNutriGrade({
      nutrition: { per100 },
      vegPerPortion: 200,
      per100: { portionG: 300 },
    });
    expect(['A', 'B', 'C', 'D', 'E']).toContain(g);
  });
  it('la part de légumes améliore ou garde la note', () => {
    const ordre = 'ABCDE';
    const sans = recipeNutriGrade({ nutrition: { per100 } });
    const avec = recipeNutriGrade({
      nutrition: { per100 },
      vegPerPortion: 290,
      per100: { portionG: 300 },
    });
    expect(ordre.indexOf(avec)).toBeLessThanOrEqual(ordre.indexOf(sans));
  });
  it('null sans tableau ou avec une valeur manquante', () => {
    expect(recipeNutriGrade(null)).toBeNull();
    expect(recipeNutriGrade({ nutrition: null })).toBeNull();
    expect(recipeNutriGrade({ nutrition: { per100: { ...per100, sel: null } } })).toBeNull();
  });
});

describe('weekMealOf', () => {
  const plan = {
    meals: [
      { key: 'a', recipeId: 'r1', free: true },
      { key: 'b', recipeId: 'r1', leftoverOf: 'x' },
      { key: 'c', recipeId: 'r1' },
      { key: 'd', recipeId: 'r2' },
    ],
  };
  it('repas ouvert prioritaire, sinon le premier qui sert la recette', () => {
    expect(weekMealOf(plan, 'r2', 'd').key).toBe('d');
    expect(weekMealOf(plan, 'r1', 'd').key).toBe('c');
    expect(weekMealOf(plan, 'r1').key).toBe('c');
  });
  it('ignore les repas libres et les restes, null si absente', () => {
    expect(weekMealOf({ meals: [{ key: 'a', recipeId: 'r1', free: true }] }, 'r1')).toBeNull();
    expect(weekMealOf(plan, 'r9')).toBeNull();
    expect(weekMealOf(null, 'r1')).toBeNull();
  });
});

describe('questionnaire', () => {
  it('puces fréquentes : seulement les ingrédients connus', () => {
    expect(frequentExclusions({ ail: {}, poivron: {}, inconnu: {} })).toEqual(['poivron', 'ail']);
    expect(frequentExclusions(null)).toEqual([]);
  });
  it('les puces fréquentes existent dans les données', () => {
    const ings = require('../data/menus/ingredients.json');
    expect(frequentExclusions(ings)).toEqual(FREQUENT_EXCLUSIONS);
  });
  it('toggleInList ajoute puis retire', () => {
    expect(toggleInList(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleInList(['a', 'b'], 'a')).toEqual(['b']);
    expect(toggleInList(undefined, 'a')).toEqual(['a']);
  });
  it('toggleObjective garde l ordre d affichage et ignore l inconnu', () => {
    expect(toggleObjective(undefined, 'decouvrir')).toEqual(['decouvrir']);
    expect(toggleObjective(['decouvrir'], 'moins-cher')).toEqual(['moins-cher', 'decouvrir']);
    expect(toggleObjective(['moins-cher', 'decouvrir'], 'moins-cher')).toEqual(['decouvrir']);
    expect(toggleObjective(['moins-cher'], 'xx')).toEqual(['moins-cher']);
  });
  it('étapes : écran notifications seulement à la première ouverture, si pas encore accordées', () => {
    expect(questionnaireSteps({})).not.toContain('notifs');
    expect(questionnaireSteps({ onboarding: true })).toContain('notifs');
    expect(questionnaireSteps({ onboarding: true, notifGranted: true })).not.toContain('notifs');
    expect(questionnaireSteps({ onboarding: true })[0]).toBe('foyer');
    const etapes = questionnaireSteps({});
    expect(etapes.indexOf('commercants')).toBe(etapes.indexOf('objectifs') + 1);
  });
  it('cases de régime : six choix', () => {
    expect(DIET_CARDS).toHaveLength(6);
  });
});

describe('introRecipeIds', () => {
  const { introRecipeIds } = require('../lib/menus/parcours');
  const course = {
    a: 'plat',
    b: 'dessert',
    c: 'plat',
    d: 'plat',
    e: 'plat',
    f: 'entree',
    g: 'plat',
  };
  it('4 plats répartis, sans doublon', () => {
    const ids = introRecipeIds(Object.keys(course), (id) => course[id]);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    ids.forEach((id) => expect(course[id]).toBe('plat'));
  });
  it('pas assez de plats : toutes les recettes ; liste vide : rien', () => {
    expect(introRecipeIds(['b', 'f'], (id) => course[id])).toEqual(['b', 'f']);
    expect(introRecipeIds(null)).toEqual([]);
  });
});
