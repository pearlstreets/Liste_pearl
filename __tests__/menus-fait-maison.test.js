// « Je le fais / je l'achète » : recettes maison à la place d'ingrédients achetés dans la liste de courses.
import { buildShoppingList } from '../lib/menus/shopping';
import { recipeListLines } from '../lib/menus/recipeList';
import { sessionLines } from '../lib/menus/batch';
import {
  recettesMaisonDe,
  cleanFaitMaison,
  choisirFaitMaison,
  recetteChoisie,
  fourneesPour,
  FACTEUR_MIN,
} from '../lib/menus/faitMaison';

const INGREDIENTS = require('../data/menus/ingredients.json');
const VRAIES = require('../data/menus/recipes.json');
const TABLE = require('../data/menus/fait-maison.json');
const RENDEMENTS = require('../data/menus/fait-maison-rendements.json');

const plat = {
  id: 'test-plat',
  title: 'Plat test',
  servings: 4,
  ingredients: [
    { key: 'mozzarella', qty: 150, unit: 'g' },
    { key: 'lait', qty: 200, unit: 'ml' },
    { key: 'yaourt', qty: 4, unit: 'u' },
    { key: 'pate-brisee', qty: 1, unit: 'u' },
  ],
};
const RECIPES = [plat, ...VRAIES];
const plan = {
  meals: [{ key: '0-soir', day: 0, slot: 'soir', recipeId: 'test-plat', persons: 4 }],
};
const liste = (faitMaison, extra = {}) =>
  buildShoppingList({
    plan,
    recipes: RECIPES,
    ingredients: INGREDIENTS,
    profile: {},
    faitMaison,
    ...extra,
  });
const ligne = (l, key) => l.lines.find((x) => x.key === key);

describe('table des recettes maison', () => {
  const ids = new Set(VRAIES.map((r) => r.id));
  test('toutes les recettes de la table existent et ont un rendement', () => {
    for (const [key, liste] of Object.entries(TABLE)) {
      expect(INGREDIENTS[key]).toBeTruthy();
      for (const id of liste) {
        expect(ids.has(id)).toBe(true);
        expect(RENDEMENTS[id]).toBeTruthy();
        expect(RENDEMENTS[id].qty).toBeGreaterThan(0);
      }
    }
  });
  test('recettesMaisonDe, sans sa propre fiche', () => {
    expect(recettesMaisonDe('bouillon')).toHaveLength(3);
    expect(recettesMaisonDe('mozzarella')).toEqual(['mozzarella-maison-30-minutes']);
    expect(recettesMaisonDe('yaourt', null, 'yaourt-nature-maison')).toEqual([]);
    expect(recettesMaisonDe('poulet')).toEqual([]);
    expect(recettesMaisonDe('__proto__')).toEqual([]);
  });
});

describe('choix mémorisé', () => {
  test('nettoyage, choix et retour en arrière', () => {
    expect(cleanFaitMaison(null)).toEqual({});
    expect(cleanFaitMaison({ mozzarella: 'x', __proto__: 'y', a: 3, 'B C': 'z' })).toEqual({
      mozzarella: 'x',
    });
    const c = choisirFaitMaison({}, 'mozzarella', 'mozzarella-maison-30-minutes');
    expect(c).toEqual({ mozzarella: 'mozzarella-maison-30-minutes' });
    expect(choisirFaitMaison(c, 'mozzarella', null)).toEqual({});
  });
  test('recette choisie disparue : première recette maison encore possible', () => {
    const idx = new Map(VRAIES.map((r) => [r.id, r]));
    expect(recetteChoisie({ bouillon: 'disparue' }, 'bouillon', idx)).toBe(
      'bouillon-volaille-maison'
    );
    expect(recetteChoisie({ bouillon: 'fond-brun-veau-maison' }, 'bouillon', idx)).toBe(
      'fond-brun-veau-maison'
    );
    expect(recetteChoisie({}, 'bouillon', idx)).toBe(null);
  });
});

describe('liste de courses', () => {
  test('sans choix : rien ne change', () => {
    const a = liste(undefined);
    const b = buildShoppingList({ plan, recipes: RECIPES, ingredients: INGREDIENTS, profile: {} });
    expect(a.lines).toEqual(b.lines);
    expect(a.made).toEqual([]);
    expect(ligne(a, 'mozzarella').qty).toBe(150);
  });

  test("fait maison : plus de ligne pour l'ingrédient, ses ingrédients à la place, à l'échelle", () => {
    const l = liste({ mozzarella: 'mozzarella-maison-30-minutes' });
    expect(ligne(l, 'mozzarella')).toBeUndefined();
    // 150 g sur une fournée de 300 g : une demi-fournée, 1 L de lait, plus les 200 ml du plat.
    expect(ligne(l, 'lait').qty).toBe(1200);
    expect(ligne(l, 'lait').usedIn).toEqual(['test-plat', 'mozzarella-maison-30-minutes']);
    expect(l.made).toEqual([
      {
        key: 'mozzarella',
        recipeId: 'mozzarella-maison-30-minutes',
        amt: 150,
        fam: 'm',
        batches: 0.5,
        usedIn: ['test-plat'],
      },
    ]);
  });

  test('double portion : quantités doublées, sans double comptage', () => {
    const l = buildShoppingList({
      plan: { meals: [{ ...plan.meals[0], persons: 8 }] },
      recipes: RECIPES,
      ingredients: INGREDIENTS,
      profile: {},
      faitMaison: { mozzarella: 'mozzarella-maison-30-minutes' },
    });
    expect(ligne(l, 'lait').qty).toBe(2400);
    expect(l.made).toHaveLength(1);
    expect(l.made[0].batches).toBe(1);
  });

  test('deux repas : une seule recette maison, besoins additionnés', () => {
    const l = buildShoppingList({
      plan: { meals: [plan.meals[0], { ...plan.meals[0], key: '1-soir', day: 1 }] },
      recipes: RECIPES,
      ingredients: INGREDIENTS,
      profile: {},
      faitMaison: { mozzarella: 'mozzarella-maison-30-minutes' },
    });
    expect(l.made).toHaveLength(1);
    expect(l.made[0].amt).toBe(300);
    expect(ligne(l, 'lait').qty).toBe(2400);
  });

  test('plus petite fournée', () => {
    expect(fourneesPour({ id: 'pesto-basilic-maison' }, 10, 'm', INGREDIENTS.pesto)).toBe(
      FACTEUR_MIN
    );
    expect(fourneesPour({ id: 'levain-naturel-maison' }, 250, 'm', INGREDIENTS.levain)).toBe(2);
    expect(fourneesPour({ id: 'inconnue' }, 250, 'm', null)).toBe(1);
  });

  test('yaourt maison : le ferment reste acheté, pas de boucle', () => {
    const l = liste({ yaourt: 'yaourt-nature-maison' });
    // 4 pots sur 8 : une demi-fournée (500 ml de lait) ; le pot de départ reste à acheter (un pot entier).
    expect(ligne(l, 'lait').qty).toBe(700);
    expect(ligne(l, 'yaourt').qty).toBe(1);
    expect(ligne(l, 'yaourt').usedIn).toEqual(['yaourt-nature-maison']);
    expect(l.made.map((m) => m.key)).toEqual(['yaourt']);
  });

  test('recette maison dans une recette maison (pâte brisée au beurre maison)', () => {
    const l = liste({ 'pate-brisee': 'pate-brisee-maison', beurre: 'beurre-maison' });
    expect(ligne(l, 'pate-brisee')).toBeUndefined();
    expect(ligne(l, 'beurre')).toBeUndefined();
    expect(ligne(l, 'farine').qty).toBe(250);
    expect(l.made.map((m) => m.key)).toEqual(['pate-brisee', 'beurre']);
    // 125 g de beurre sur 400 g par fournée.
    expect(l.made[1].batches).toBe(0.31);
    expect(l.made[1].usedIn).toEqual(['pate-brisee-maison']);
  });

  test('déjà là : déduit avant de cuisiner, une seule fois', () => {
    const l = liste({ mozzarella: 'mozzarella-maison-30-minutes' }, { have: { mozzarella: 150 } });
    expect(l.made).toEqual([]);
    expect(ligne(l, 'lait').qty).toBe(200);
    const m = liste({ mozzarella: 'mozzarella-maison-30-minutes' }, { have: { mozzarella: 75 } });
    expect(m.made[0].amt).toBe(75);
    expect(ligne(m, 'lait').qty).toBe(700);
  });

  test('retour à « je l’achète » : liste identique à celle de départ', () => {
    const avant = liste({});
    const apres = liste(
      choisirFaitMaison({ mozzarella: 'mozzarella-maison-30-minutes' }, 'mozzarella', null)
    );
    expect(apres.lines).toEqual(avant.lines);
  });
});

describe('recettes maison partagées entre niveaux', () => {
  const planDe = (ingredients, meals) =>
    buildShoppingList({
      plan: { meals },
      recipes: [{ id: 't', title: 'T', servings: 4, ingredients }, ...VRAIES],
      ingredients: INGREDIENTS,
      profile: {},
      faitMaison: CHOIX,
    });
  let CHOIX = {};
  const repas = [{ key: '0-soir', day: 0, slot: 'soir', recipeId: 't', persons: 4 }];
  test('levain du plan et levain du pain maison : additionnés avant la fournée', () => {
    CHOIX = { 'pain-campagne': 'pain-au-levain-maison', levain: 'levain-naturel-maison' };
    const l = planDe(
      [
        { key: 'pain-campagne', qty: 1, unit: 'u' },
        { key: 'levain', qty: 50, unit: 'g' },
      ],
      repas
    );
    const lev = l.made.find((m) => m.key === 'levain');
    expect(lev.amt).toBe(150);
    expect(lev.batches).toBe(1);
    expect(ligne(l, 'farine-complete').qty).toBe(300);
  });
  test('yaourt du plan et yaourt du yaourt grec : une seule plus petite fournée', () => {
    CHOIX = { yaourt: 'yaourt-nature-maison', 'yaourt-grec': 'yaourt-grec-maison' };
    const l = planDe(
      [
        { key: 'yaourt', qty: 1, unit: 'u' },
        { key: 'yaourt-grec', qty: 1, unit: 'u' },
      ],
      repas
    );
    expect(l.made.find((m) => m.key === 'yaourt').batches).toBe(FACTEUR_MIN);
    expect(ligne(l, 'lait').qty).toBe(625);
  });
  test('recette maison planifiée elle-même : son amorce reste achetée, rien de refait', () => {
    CHOIX = { yaourt: 'yaourt-nature-maison' };
    const l = buildShoppingList({
      plan: {
        meals: [
          { key: '0-soir', day: 0, slot: 'soir', recipeId: 'yaourt-nature-maison', persons: 4 },
        ],
      },
      recipes: VRAIES,
      ingredients: INGREDIENTS,
      profile: {},
      faitMaison: CHOIX,
    });
    expect(l.made).toEqual([]);
    expect(ligne(l, 'lait').qty).toBe(1000);
    expect(ligne(l, 'yaourt').qty).toBe(1);
  });
});

describe('« je le fais » hors de l’écran Courses', () => {
  const choix = { 'pate-brisee': 'pate-brisee-maison', beurre: 'beurre-maison' };
  test('liste d’une recette : mêmes lignes que les Courses, sélection suivie', () => {
    const courses = liste(choix);
    const r = recipeListLines({
      recipe: plat,
      persons: 4,
      recipes: RECIPES,
      ingredients: INGREDIENTS,
      profile: {},
      faitMaison: choix,
    });
    expect(r.lines).toEqual(courses.lines);
    const pick = recipeListLines({
      recipe: plat,
      persons: 4,
      recipes: RECIPES,
      ingredients: INGREDIENTS,
      profile: {},
      faitMaison: choix,
      keys: ['pate-brisee'],
    });
    expect(pick.lines.find((l) => l.key === 'pate-brisee')).toBeUndefined();
    expect(pick.lines.find((l) => l.key === 'farine').qty).toBe(250);
    expect(pick.lines.find((l) => l.key === 'mozzarella')).toBeUndefined();
  });
  test('session de cuisine en lot : choix appliqué', () => {
    const lines = sessionLines({
      session: {
        id: 's',
        items: [
          { recipeId: 'test-plat', persons: 4 },
          { recipeId: VRAIES[0].id, persons: 2 },
        ],
      },
      recipes: RECIPES,
      ingredients: INGREDIENTS,
      profile: {},
      faitMaison: choix,
    });
    expect(lines.find((l) => l.key === 'pate-brisee')).toBeUndefined();
    expect(lines.find((l) => l.key === 'farine')).toBeTruthy();
  });
});
