// Correctifs du groupe menus : garde-fou d'IMC bas, mention alcool, minuteurs sans permission,
// libellés du stepper, file des favoris boutiques.
const fs = require('fs');
const path = require('path');

jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async () => {}),
  getItem: jest.fn(async () => null),
  removeItem: jest.fn(async () => {}),
}));

const { memberNeeds, lowBmi } = require('../lib/menus/needs');
const { recipeHasAlcohol } = require('../lib/menus/allergens');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const _L = ['fr', 'en', 'de', 'es', 'it', 'nl', 'pt', 'ru', 'sv', 'ar', 'ja', 'zh', 'th'];
const _loc = Object.fromEntries(_L.map((l) => [l, JSON.parse(lire(`locales/${l}.json`))]));
const _get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
const clesLocales = (keys) => Object.fromEntries(keys.map((k) => [k, Object.fromEntries(_L.map((l) => [l, _get(_loc[l], k)]).filter(([, v]) => v))]));

describe('IMC bas et objectif perdre', () => {
  const maigre = { age: 30, sex: 'f', heightCm: 170, weightKg: 45, activity: 'moderee' };
  test('IMC 15 : perdre est calculé comme maintenir', () => {
    expect(lowBmi(maigre)).toBe(true);
    const perdre = memberNeeds({ ...maigre, goal: 'perdre' });
    const maintenir = memberNeeds({ ...maigre, goal: 'maintenir' });
    expect(perdre.kcal).toBe(maintenir.kcal);
    expect(perdre.protein).toBe(maintenir.protein);
  });
  test('IMC normal : perdre garde son déficit', () => {
    const normal = { age: 30, sex: 'f', heightCm: 170, weightKg: 70, activity: 'moderee' };
    expect(lowBmi(normal)).toBe(false);
    expect(memberNeeds({ ...normal, goal: 'perdre' }).kcal).toBeLessThan(
      memberNeeds({ ...normal, goal: 'maintenir' }).kcal
    );
  });
  test('taille ou poids manquant, ou mineur : pas de verdict', () => {
    expect(lowBmi({ age: 30, weightKg: 45 })).toBe(false);
    expect(lowBmi({ age: 30, heightCm: 170 })).toBe(false);
    expect(lowBmi({ age: 15, heightCm: 170, weightKg: 45 })).toBe(false);
    expect(lowBmi(null)).toBe(false);
  });
  test('la fiche affiche le message IMC bas', () => {
    const src = lire('components/menus/ProfileForms.js');
    expect(src).toMatch(/lowBmi\(m\)/);
    expect(src).toMatch(/nutri\.goalLowBmi/);
  });
});

describe('recettes avec alcool', () => {
  const r = (...keys) => ({ ingredients: keys.map((key) => ({ key, qty: 1 })) });
  test('alcools repérés par clé', () => {
    expect(recipeHasAlcohol(r('rhum', 'menthe'))).toBe(true);
    expect(recipeHasAlcohol(r('vin-blanc'))).toBe(true);
    expect(recipeHasAlcohol(r('liqueur-orange'))).toBe(true);
    expect(recipeHasAlcohol(r('biere'))).toBe(true);
  });
  test('faux amis écartés', () => {
    expect(recipeHasAlcohol(r('vinaigre-cidre'))).toBe(false);
    expect(recipeHasAlcohol(r('ginger-beer', 'citron-vert'))).toBe(false);
    expect(recipeHasAlcohol(r('tomate', 'oignon'))).toBe(false);
    expect(recipeHasAlcohol(null)).toBe(false);
    expect(recipeHasAlcohol({})).toBe(false);
  });
  test('recette perso : nom saisi', () => {
    expect(recipeHasAlcohol({ custom: true, ingredients: [{ name: 'Vin rouge' }] })).toBe(true);
    expect(recipeHasAlcohol({ custom: true, ingredients: [{ name: 'Vinaigre de vin' }] })).toBe(false);
  });
  test('le mojito du catalogue est repéré', () => {
    const data = require('../data/menus/recipes.json');
    const liste = Array.isArray(data) ? data : data.recipes || Object.values(data);
    const mojito = liste.find((x) => x && x.id === 'mojito-rhum-menthe-citron-vert');
    expect(recipeHasAlcohol(mojito)).toBe(true);
  });
  test('la fiche recette affiche la mention', () => {
    expect(lire('components/menus/RecipeScreen.js')).toMatch(
      /recipeHasAlcohol\(recipe\)[\s\S]{0,300}recipe\.alcoholNotice/
    );
  });
});

describe('écrans', () => {
  test('mode cuisine : refus de permission signalé, lien vers les réglages', () => {
    const src = lire('components/menus/CookMode.js');
    expect(src).toMatch(/if \(ok === false\) setSansAlarme\(true\)/);
    expect(src).toMatch(/Linking\.openSettings\(\)/);
    expect(src).toMatch(/cook\.alarmOff/);
  });
  test('stepper : boutons traduits avec le libellé', () => {
    const src = lire('components/menus/ui.js');
    expect(src).not.toMatch(/accessibilityLabel="[-+]"/);
    expect(src).toMatch(/stepper\.lessOf/);
    expect(src).toMatch(/stepper\.moreOf/);
  });
  test('favoris boutiques : écritures à la file', () => {
    const src = lire('screens/shop/ShopsScreen.js');
    expect(src).toMatch(/let fileFavorisBoutiques = Promise\.resolve\(\)/);
    expect(src).toMatch(/fileFavorisBoutiques\.then\(/);
  });
  test('nouvelles clés : 13 langues', () => {
    const cles = clesLocales(['menus.nutri.goalLowBmi', 'menus.settings.exportLabel', 'menus.settings.exportHint', 'menus.settings.exportTitle', 'menus.settings.exportError', 'menus.recipe.alcoholNotice', 'menus.cook.alarmOff', 'menus.cook.alarmSettings']);
    const L = 'fr en de es it nl pt ru sv ar ja zh th'.split(' ').sort();
    for (const k of Object.keys(cles)) expect(Object.keys(cles[k]).sort()).toEqual(L);
  });
});
