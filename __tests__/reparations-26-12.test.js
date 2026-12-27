// Pannes trouvées le 26/12 : exercice de cardio créé à la main, ingrédient remplacé (courses et cuisine),
// arabe (bande des semaines, présentation des Menus), listes reçues, connexion par-dessus « Ma liste ».
const fs = require('fs');
const path = require('path');
const { cleanCustomExercise } = require('../lib/menus/muscuExercises');
const { recipeListLines } = require('../lib/menus/recipeList');
const { indexAvecSubstitutions, recetteAvecSubstitutions } = require('../lib/menus/coursesFoyer');
const { appliquerSubstitutions } = require('../lib/menus/substitutions');
const { lignesDeCles, remplacementsParEtape, citeMot } = require('../lib/menus/cuisineVue');
const ingredients = require('../data/menus/ingredients.json');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');

test('un exercice de cardio créé à la main reste du cardio', () => {
  const x = cleanCustomExercise({ id: 'perso-velo', name: 'Elliptique', muscle: 'cardio', unit: 'sec' });
  expect(x.muscle).toBe('cardio');
  expect(cleanCustomExercise({ id: 'perso-b', name: 'B', muscle: 'zzz' }).muscle).toBe('abdos');
});

describe('ingrédient remplacé', () => {
  const recette = {
    id: 'r1',
    baseServings: 2,
    ingredients: [
      { key: 'creme-fraiche', qty: 200, unit: 'g' },
      { key: 'carotte', qty: 300, unit: 'g' },
    ],
    steps: [],
  };
  const index = new Map([['r1', recette]]);
  const subs = { r1: { 'creme-fraiche': 'yaourt-grec' } };
  test('la liste reçoit le remplaçant, jamais l’ingrédient d’origine', () => {
    const { lines } = recipeListLines({
      recipe: recette,
      persons: 2,
      recipes: indexAvecSubstitutions(index, subs),
      ingredients,
      profile: {},
    });
    const cles = lines.map((l) => l.key);
    expect(cles).toContain('yaourt-grec');
    expect(cles).not.toContain('creme-fraiche');
    expect(lire('components/menus/MenusContext.js').match(/recipes: indexAvecSubstitutions\(/g)).toHaveLength(3);
  });
  test('les étapes de cuisine retrouvent le remplaçant par la clé d’origine', () => {
    const lignes = appliquerSubstitutions(recette.ingredients, subs.r1, { lang: 'fr' });
    expect(lignesDeCles(['creme-fraiche', 'carotte'], lignes).map((l) => l.key)).toEqual([
      'yaourt-grec',
      'carotte',
    ]);
    for (const f of ['KitchenMode', 'CookMode'])
      expect(lire(`components/menus/${f}.js`)).toContain('substitutions && substitutions[id]');
  });
});

test('listes reçues : erreur passagère gardée, plus de 50 ajouts envoyés par lots', () => {
  const src = lire('screens/list/ListScreen.js');
  expect(src).toContain('[401, 408, 429].includes(r.status) || r.status >= 500');
  expect(src).toContain('if (opsEnAttenteRef.current) rejouerEnvoisRef.current(false);');
  expect(src).toContain('ops.slice(i, i + MAX_OPS)');
});

test('connexion par-dessus un onglet : « Ma liste » se recharge', () => {
  expect(lire('app/Racine.js')).toContain("if (etaitInvite.current) DeviceEventEmitter.emit('AUTH_OK')");
  expect(lire('screens/list/ListScreen.js')).toContain("addListener('AUTH_OK'");
});

test('version navigateur : pas de chargement différé des modules', () => {
  const config = require('../metro.config');
  return Promise.all(
    ['web', 'ios', 'android'].map((platform) =>
      config.transformer.getTransformOptions([], { dev: false, platform }, async () => [])
    )
  ).then((r) => expect(r.map((x) => x.transform.inlineRequires)).toEqual([false, true, true]));
});

describe('semaine en cours : rien de « manqué » avant la première séance', () => {
  const { planDepuisDebut } = require('../lib/menus/muscuMoves');
  const dates = [21, 22, 23, 24, 25, 26, 27].map((j) => `2026-12-${j}`);
  const plan = { 0: 'a', 1: 'b', 3: 'c', 4: 'd', 5: 'e' };
  test('journal vide : jours passés retirés, aujourd’hui et la suite gardés', () => {
    expect(planDepuisDebut(plan, dates, [], 5)).toEqual({ 5: 'e' });
  });
  test('à partir de la première séance, un jour non fait reste au plan', () => {
    expect(planDepuisDebut(plan, dates, [{ date: '2026-12-22' }], 5)).toEqual({ 1: 'b', 3: 'c', 4: 'd', 5: 'e' });
  });
  test('habitué (séance d’une semaine passée) : rien ne change', () => {
    expect(planDepuisDebut(plan, dates, [{ date: '2026-12-02' }], 5)).toEqual(plan);
  });
});

describe('étapes : rappel de l’ingrédient remplacé', () => {
  const nom = (k) => ({ creme: 'Crème', yaourt: 'Yaourt', riz: 'Riz', quinoa: 'Quinoa' })[k] || k;
  const lignes = [{ key: 'yaourt', remplace: 'creme' }, { key: 'sel' }];
  test('étape trouvée par le plan ou par le nom dans le texte', () => {
    expect(remplacementsParEtape(lignes, ['Couper.', 'Verser la crème.', 'Napper.'], { 2: ['creme'] }, nom)).toEqual({
      1: [{ de: 'creme', par: 'yaourt' }],
      2: [{ de: 'creme', par: 'yaourt' }],
    });
  });
  test('étape introuvable : rappel à la première', () => {
    expect(remplacementsParEtape([{ key: 'quinoa', remplace: 'riz' }], ['Cuire.', 'Servir.'], {}, nom)).toEqual({
      0: [{ de: 'riz', par: 'quinoa' }],
    });
  });
  test('sans remplacement ou sans étape : rien', () => {
    expect(remplacementsParEtape([{ key: 'sel' }], ['Saler.'], {}, nom)).toEqual({});
    expect(remplacementsParEtape(lignes, [], {}, nom)).toEqual({});
  });
  test('cuisine en lot : courses et préparations avec les remplaçants', () => {
    expect(lire('components/menus/BatchScreen.js')).toContain('recipes: recettes,');
    expect(lire('components/menus/MenusContext.js')).toMatch(
      /sessionLines\(\{\s*session: cur,\s*recipes: indexAvecSubstitutions\(/
    );
  });
});

describe('remplacements : mot entier, alerte et prix', () => {
  test('« œuf » n’est pas dans « bœuf », les pluriels et mots composés sont trouvés', () => {
    expect(citeMot('ajouter le bœuf haché', 'œuf')).toBe(false);
    expect(citeMot('le bœuf, puis les œufs', 'œuf')).toBe(true);
    expect(citeMot('dorer le chorizo', 'riz')).toBe(false);
    expect(citeMot('laver la laitue', 'lait')).toBe(false);
    expect(citeMot('mit einem löffel', 'ei')).toBe(false);
    expect(citeMot('den zitronensaft zugeben', 'zitrone')).toBe(true);
    expect(citeMot('с рисом', 'рис')).toBe(true);
    expect(citeMot('米を炊く', '米')).toBe(true);
  });
  test('« lait de coco » n’est pas pris pour du lait', () => {
    const nom = (k) => ({ lait: 'Lait', 'lait-coco': 'Lait de coco' })[k] || k;
    const lignes = [{ key: 'boisson-soja', remplace: 'lait' }, { key: 'lait-coco' }];
    expect(remplacementsParEtape(lignes, ['Verser le lait de coco.', 'Ajouter le lait.'], {}, nom)).toEqual({
      1: [{ de: 'lait', par: 'boisson-soja' }],
    });
  });
  test('l’allergène du remplaçant est signalé, jamais deux remplacements de suite', () => {
    const { recipeConflicts, prepareElig } = require('../lib/menus/pool');
    const r = { id: 'r', ingredients: [{ key: 'lait', qty: 200, unit: 'ml' }] };
    const profil = prepareElig({ excludedIngredients: ['soja'] });
    const x = recetteAvecSubstitutions(r, { r: { lait: 'boisson-soja' } });
    expect(recipeConflicts(r, ingredients, profil)).toBe(null);
    expect(recipeConflicts(x, ingredients, profil).allergens).toEqual(['soja']);
    expect(recetteAvecSubstitutions(r, { autre: { lait: 'boisson-soja' } })).toBe(r);
    const s = { r: { 'sucre-roux': 'sucre', sucre: 'miel' } };
    const y = recetteAvecSubstitutions({ id: 'r', ingredients: [{ key: 'sucre-roux', qty: 10, unit: 'g' }] }, s);
    expect(recetteAvecSubstitutions(y, s)).toBe(y);
    expect(y.ingredients[0].key).toBe('sucre');
  });
  test('régime : un remplaçant interdit est signalé, un remplaçant permis ne l’est pas', () => {
    const { recipeConflicts } = require('../lib/menus/pool');
    const cas = [
      ['sans-gluten', 'lait', 'boisson-avoine', true],
      ['sans-gluten', 'lait', 'boisson-soja', false],
      ['sans-fruits-a-coque', 'lait', 'lait-amande', true],
      ['sans-lactose', 'lait-coco', 'creme', true],
      ['vegan', 'sucre', 'miel', true],
      ['vegan', 'sucre', 'sirop-erable', false],
      ['vegetarien', 'tofu', 'dinde-escalope', true],
    ];
    for (const [regime, de, par, signale] of cas) {
      const r = { id: 'r', tags: [regime], ingredients: [{ key: par, remplace: de, qty: 100, unit: 'g' }] };
      const c = recipeConflicts(r, ingredients, { diets: [regime] });
      expect([regime, par, c && c.diets]).toEqual([regime, par, signale ? [regime] : null]);
    }
  });
  test('repas choisi à la main : signalé si un allergène arrive ensuite par un remplacement', () => {
    const { unsuitableMeals, okForSig } = require('../lib/menus/pool');
    const profile = { excludedIngredients: ['soja'] };
    const r = { id: 'r', tags: [], ingredients: [{ key: 'lait', qty: 200, unit: 'ml' }] };
    const x = recetteAvecSubstitutions(r, { r: { lait: 'boisson-soja' } });
    const repas = (okFor) => ({ meals: [{ key: '0-soir', recipeId: 'r', manual: true, okFor }] });
    const voir = (plan, rec) => unsuitableMeals(plan, { recipes: new Map([['r', rec]]), ingredients, profile });
    const avant = repas(okForSig(profile, r, ingredients));
    expect(voir(avant, r)).toEqual([]);
    expect(voir(avant, x).map((m) => m.reason)).toEqual(['excluded']);
    expect(voir(repas(okForSig(profile, x, ingredients)), x)).toEqual([]);
  });
  test('l’étiquette rendue fausse par le remplaçant n’est plus affichée', () => {
    const { etiquettesRompues } = require('../lib/menus/pool');
    const r = { id: 'r', ingredients: [{ key: 'lait', qty: 1, unit: 'ml' }] };
    expect(etiquettesRompues(r, ingredients)).toEqual([]);
    const x = recetteAvecSubstitutions(r, { r: { lait: 'boisson-avoine' } });
    expect(etiquettesRompues(x, ingredients)).toEqual(['sans-gluten']);
  });
});
