// Idées de repas sans cocktails ni autres boissons, et photos de boissons à refaire (demande du user du 24/12).
import fs from 'fs';
import path from 'path';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import {
  getRecipes,
  getCatalog,
  getIngredients,
  getTexts,
  resetMenusCache,
} from '../lib/menus/recipes';
import { filterRecipes } from '../lib/menus/search';
import { searchCatalog, resultRecipes } from '../lib/menus/searchIndex';
import { listerRecettes, listerFrigo, candidatsRecettes } from '../lib/menus/demanderRecettes';
import { defaultProfile } from '../lib/menus/profile';
import { groupOfRecipe } from '../lib/menus/groups';
import { parseManifest, remoteRecipePhotoUri, PHOTOS_ROOT } from '../lib/menus/photoManifest';
import { PHOTOS_REFAITES } from '../lib/menus/photosRefaites';

const boisson = (r) => r.course === 'boisson';
let catalog;
let texts;
beforeAll(() => {
  setGenSource({
    meta: require('../data/menus/gen/meta.js'),
    hdr: require('../data/menus/gen/hdr.js'),
    loaders: require('../data/menus/gen/loaders.js'),
    monde: { meta: require('../data/menus/monde/meta.js'), loaders: require('../data/menus/monde/loaders.js') },
  });
  resetMenusCache();
  catalog = getCatalog();
  texts = getTexts('fr');
});
afterAll(() => {
  resetGenSource();
  resetMenusCache();
});

const chercher = (filters, query = '') => {
  const r = searchCatalog({
    query,
    filters,
    catalog,
    lang: 'fr',
    legacyList: getRecipes(),
    titleOf: (x) => texts.recipeTitle(x.id),
    ingredientNameOf: (k) => texts.ingredientName(k),
  });
  return resultRecipes(r, catalog);
};

test('sansBoissons retire toutes les boissons des idées, et rien d’autre', () => {
  const tout = chercher({});
  const idees = chercher({ sansBoissons: true });
  const nb = tout.filter(boisson).length;
  expect(nb).toBeGreaterThanOrEqual(80);
  expect(idees.some(boisson)).toBe(false);
  expect(idees.length).toBe(tout.length - nb);
});

test('les boissons restent dans leur groupe et dans la recherche', () => {
  expect(chercher({ group: 'boissons' }).some(boisson)).toBe(true);
  expect(chercher({}, 'cuba libre').map((r) => r.id)).toContain('cuba-libre-rhum-cola');
});

test('une boisson personnelle reste dans les idées', () => {
  const l = [
    { id: 'my-1', course: 'boisson', custom: true },
    { id: 'x', course: 'boisson' },
    { id: 'y', course: 'plat' },
  ];
  expect(filterRecipes(l, { sansBoissons: true }).map((r) => r.id)).toEqual(['my-1', 'y']);
});

test('barre de demande : pas de boisson dans une demande de repas, mais trouvée si on la demande', () => {
  const ctx = {
    catalog,
    recipes: getRecipes(),
    ingredients: getIngredients(),
    texts,
    profile: defaultProfile(),
    lang: 'fr',
  };
  expect(listerRecettes(ctx, { limite: 20000 }).some(boisson)).toBe(false);
  expect(listerRecettes(ctx, { filtres: { group: 'boissons' } }).some((r) => groupOfRecipe(r) === 'boissons')).toBe(true);
  expect(listerRecettes(ctx, { query: 'cocktail', limite: 200 }).some(boisson)).toBe(true);
  const have = ['citron-vert', 'menthe', 'eau-gazeuse', 'sucre', 'citron'];
  expect(listerFrigo(ctx, { have, limite: 500 }).some((x) => boisson(x.recipe))).toBe(false);
  expect(candidatsRecettes({ mode: 'chercher', filtres: {} }, ctx, 80).length).toBe(80);
});

test('écran Recettes : idées, de saison, frigo et rangées de suggestions sans boissons', () => {
  const src = fs.readFileSync(path.join(__dirname, '../components/menus/DiscoverScreen.js'), 'utf8');
  expect(src.match(/sansBoissons/g)).toHaveLength(3);
  expect(src).toMatch(/sansBoissons: \(mode === 'ideas' \|\| mode === 'season'\) && !group && !dq\.trim\(\)/);
});

test('une photo fausse n’est plus demandée, la nouvelle apparaît dès qu’elle est en ligne', () => {
  const connus = new Set(getRecipes().map((r) => r.id));
  expect([...PHOTOS_REFAITES].filter((id) => !connus.has(id) && !catalog.has(id))).toEqual([]);
  const id = 'cuba-libre-rhum-cola';
  const avant = parseManifest({ v: 3, recettes: [id, 'autre'] });
  expect(remoteRecipePhotoUri({ id }, avant)).toBeNull();
  expect(remoteRecipePhotoUri({ id }, null)).toBeNull();
  expect(remoteRecipePhotoUri({ id: 'autre' }, avant)).toBe(`${PHOTOS_ROOT}/v3/autre.webp`);
  const apres = parseManifest({ v: 3, recettes: [id, `${id}-b`] });
  expect(remoteRecipePhotoUri({ id }, apres)).toBe(`${PHOTOS_ROOT}/v3/${id}-b.webp`);
});
