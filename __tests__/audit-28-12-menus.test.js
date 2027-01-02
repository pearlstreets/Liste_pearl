// Réparations de l'audit du 28/12 (menus) : cuisine en lot envoyée à la liste, minuteurs par recette, réponses
// « déjà chez vous » gardées, semaine passée archivée sans redémarrer, semaine préparée reprise.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { MenusProvider, useMenus } from '../components/menus/MenusContext';
import * as pont from '../lib/menus/listBridge';
import { batchLinkedMeals, sessionLines, newSession } from '../lib/menus/batch';
import { buildShoppingList } from '../lib/menus/shopping';
import { clesCuisson, CUISSON_LOT } from '../lib/menus/minuteurs';
import { MENUS_KEYS, savePlan, pushHistory, saveCoursesCochees, loadCoursesCochees } from '../lib/menus/storage';
import { mondayISO, addDaysISO } from '../lib/menus/weeks';

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
    setItem: jest.fn(async (k, v) => void mockStore.set(k, v)),
    removeItem: jest.fn(async (k) => void mockStore.delete(k)),
    getAllKeys: jest.fn(async () => [...mockStore.keys()]),
    multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.get(k) ?? null])),
    multiSet: jest.fn(async (p) => p.forEach(([k, v]) => mockStore.set(k, v))),
    multiRemove: jest.fn(async (ks) => ks.forEach((k) => mockStore.delete(k))),
  },
}));
const mockEtat = [];
jest.mock('react-native', () => ({
  Platform: { OS: 'android', select: (o) => o.android ?? o.default },
  InteractionManager: { runAfterInteractions: () => ({ cancel() {} }) },
  DeviceEventEmitter: { addListener: () => ({ remove() {} }), emit: () => {} },
  AppState: {
    currentState: 'active',
    addEventListener: (_, fn) => {
      mockEtat.push(fn);
      return { remove: () => mockEtat.splice(mockEtat.indexOf(fn), 1) };
    },
  },
}));
jest.mock('react-i18next', () => {
  const i18n = { language: 'fr', t: (k) => k };
  return { useTranslation: () => ({ i18n, t: i18n.t }) };
});
jest.mock('../services/menusUsage', () => ({
  noteMenusVisit: jest.fn(),
  startMenusUsage: jest.fn(),
  trackMenusUsage: jest.fn(),
}));
jest.mock('../services/menusSync', () => ({
  onMenusRemoteChange: () => () => {},
  lireMoiDuCompte: async () => null,
}));
jest.mock('../services/recipePhotos', () => ({
  flushPendingPhotos: async () => null,
  deleteAllPhotos: async () => {},
  deletePhoto: async () => {},
}));
jest.mock('../services/ecransUsage', () => ({ noterEtape: jest.fn(), useEcran: jest.fn(), viderEcrans: jest.fn() }));

/* ------------------------------- cuisine en lot ------------------------------- */

const ing = (key) => ({ key, aisle: 'epicerie', pack: { qty: 1, unit: 'u', label: '' }, pricePerUnit: 1 });
const INGS = { poisson: ing('poisson') };
const rec = (id) => ({ id, servings: 2, ingredients: [{ key: 'poisson', qty: 2, unit: 'u' }] });
const RECETTES = [rec('A'), rec('B'), rec('C')];
const W = mondayISO();
const repas = (day, recipeId) => ({ key: `${day}-soir`, day, slot: 'soir', recipeId, persons: 2 });

test('lot lié à la semaine : les autres plats envoyés ne couvrent pas la recette hors menu', async () => {
  mockStore.clear();
  const plan = { weekStart: W, meals: [repas(0, 'A'), repas(1, 'B')] };
  const lignes = (p) => buildShoppingList({ plan: p, recipes: RECETTES, ingredients: INGS, profile: {} }).lines;
  const nameOf = (l) => l.key;
  await pont.envoyerSemaine('default', lignes(plan), { nameOf, week: W, fingerprint: 's' });
  const session = newSession({
    items: [
      { recipeId: 'B', persons: 2, mealKeys: ['1-soir'] },
      { recipeId: 'C', persons: 2, mealKeys: [] },
    ],
    today: W,
    weekStart: W,
    id: 'lot',
  });
  const lot = sessionLines({ session, recipes: RECETTES, ingredients: INGS, profile: {} });
  const liees = lignes({ meals: batchLinkedMeals(plan, session) });
  const reste = await pont.pendingBatchLines('default', lot, liees, nameOf, W);
  expect(reste.map((l) => [l.key, l.packs])).toEqual([['poisson', 2]]);
  await pont.addToList('default', reste, { nameOf, fingerprint: 'batch:lot' });
  const liste = JSON.parse(mockStore.get('SG_ITEMS__default'));
  expect(liste.reduce((n, x) => n + Number(x.qty), 0)).toBe(6);
});

/* --------------------------------- minuteurs --------------------------------- */

test('chaque recette a ses minuteurs, effacés à la déconnexion ; le lot garde ses clés', () => {
  expect(clesCuisson(true, 'x')).toBe(CUISSON_LOT);
  const pain = clesCuisson(false, 'pain');
  const gateau = clesCuisson(false, 'gateau');
  for (const k of ['cle', 'groupe', 'cleLibres']) {
    expect(new Set([pain[k], gateau[k], CUISSON_LOT[k]]).size).toBe(3);
  }
  // préfixes de services/auth.js (isUserScopedKey)
  expect(pain.cle.startsWith('menus.cuisineEnCours.')).toBe(true);
  expect(pain.cleLibres.startsWith('menus.minuteursLibres.')).toBe(true);
});

/* ------------------------------- MenusProvider ------------------------------- */

// react-dom sans DOM : le fournisseur n'affiche rien, seuls ses effets comptent.
global.window = global.window || { addEventListener() {}, removeEventListener() {} };
global.window.HTMLIFrameElement = global.window.HTMLIFrameElement || class {};
global.IS_REACT_ACT_ENVIRONMENT = false;
const conteneur = () => {
  const c = { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', addEventListener() {}, removeEventListener() {} };
  c.ownerDocument = { nodeType: 9, addEventListener() {}, documentElement: c, defaultView: global.window };
  return c;
};
let ctx;
function Sonde() {
  ctx = useMenus();
  return null;
}
const jusqua = async (ok) => {
  for (let i = 0; i < 300 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(ok()).toBeTruthy();
};
const monter = async () => {
  ctx = null;
  const root = createRoot(conteneur(), {
    onUncaughtError: (e) => process.stdout.write(`ERREUR ${e && e.stack}\n`),
  });
  root.render(
    <MenusProvider>
      <Sonde />
    </MenusProvider>
  );
  await jusqua(() => ctx && ctx.localReady);
  return root;
};
const semaine = (weekStart, recipeId) => ({ weekStart, meals: [repas(0, recipeId)] });

test('réponses « déjà chez vous » gardées après fermeture, pour la même semaine seulement', async () => {
  mockStore.clear();
  expect(MENUS_KEYS).toContain('MENUS_COURSES_COCHEES');
  await savePlan(semaine(W, 'A'));
  let root = await monter();
  ctx.toggleHave('poisson');
  ctx.setPantryOn(true);
  await new Promise((r) => setTimeout(r, 50));
  root.unmount();
  expect(await loadCoursesCochees()).toEqual({ weekStart: W, removed: ['poisson'], pantryOn: true });
  root = await monter();
  expect([...ctx.removedSet]).toEqual(['poisson']);
  expect(ctx.pantryOn).toBe(true);
  root.unmount();
  await saveCoursesCochees({ weekStart: addDaysISO(W, -7), removed: ['riz'], pantryOn: true });
  root = await monter();
  expect([...ctx.removedSet]).toEqual([]);
  root.unmount();
});

test('semaine préparée à l’avance : reprise quand la semaine en cours est finie', async () => {
  mockStore.clear();
  await pushHistory(semaine(W, 'B'));
  await savePlan(semaine(addDaysISO(W, -7), 'A'));
  const root = await monter();
  expect(ctx.plan && ctx.plan.weekStart).toBe(W);
  expect(ctx.plan.meals[0].recipeId).toBe('B');
  root.unmount();
});

test('app restée ouverte d’une semaine à l’autre : l’ancienne est archivée au retour', async () => {
  mockStore.clear();
  jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.setSystemTime(new Date(2026, 11, 27, 20, 0)); // dimanche soir
  await savePlan(semaine('2026-12-21', 'A'));
  const root = await monter();
  expect(ctx.plan.weekStart).toBe('2026-12-21');
  jest.setSystemTime(new Date(2026, 11, 28, 8, 0)); // lundi
  [...mockEtat].forEach((fn) => fn('active'));
  await jusqua(() => ctx.plan === null);
  expect(ctx.history.map((h) => h.weekStart)).toContain('2026-12-21');
  root.unmount();
  jest.useRealTimers();
});

test('nouvelle semaine app ouverte : les réponses « déjà chez vous » de l’ancienne ne suivent pas', async () => {
  mockStore.clear();
  jest.useFakeTimers({ doNotFake: ['setTimeout', 'clearTimeout', 'setImmediate', 'nextTick', 'queueMicrotask'] });
  jest.setSystemTime(new Date(2026, 11, 27, 20, 0));
  await pushHistory(semaine('2026-12-28', 'B'));
  await savePlan(semaine('2026-12-21', 'A'));
  const root = await monter();
  ctx.toggleHave('poisson');
  ctx.setPantryOn(true);
  await jusqua(() => ctx.pantryOn && ctx.removedSet.has('poisson'));
  jest.setSystemTime(new Date(2026, 11, 28, 8, 0));
  [...mockEtat].forEach((fn) => fn('active'));
  await jusqua(() => ctx.plan && ctx.plan.weekStart === '2026-12-28');
  expect([...ctx.removedSet]).toEqual([]);
  expect(ctx.pantryOn).toBe(false);
  root.unmount();
  jest.useRealTimers();
});

test('« Cette semaine » au frigo : ni la semaine d’un proche ni le lot ne le rachètent ; la fiche recette garde son choix', async () => {
  mockStore.clear();
  const root = await monter();
  await jusqua(() => ctx.ready && ctx.recipes);
  const deux = [];
  for (const x of ctx.recipes.values()) {
    if ((ctx.recipeLinesFor(x.id, 2) || []).length > 2) deux.push(x);
    if (deux.length === 2) break;
  }
  const [r] = deux;
  const cles = ctx.recipeLinesFor(r.id, 2).map((l) => l.key);
  const enListe = () =>
    JSON.parse(mockStore.get('SG_ITEMS__default') || '[]').map((x) => x.menusKey);

  await ctx.setFridge([cles[0]]);
  await jusqua(() => ctx.chezVous.includes(cles[0]));
  expect((await ctx.sendRecipeToList(r.id, 2, undefined, { sansFrigo: true })).status).toBe('ok');
  expect(enListe()).not.toContain(cles[0]);
  expect(enListe()).toContain(cles[1]);
  // Autres appelants : leur propre choix, sans filtre.
  expect((await ctx.sendRecipeToList(r.id, 2, [cles[0]])).status).toBe('ok');
  expect(enListe()).toContain(cles[0]);

  mockStore.delete('SG_ITEMS__default');
  mockStore.delete('SG_ITEMS');
  await ctx.startBatch(deux.map((x) => ({ recipeId: x.id, persons: 2, mealKeys: [] })));
  expect((await ctx.sendBatchToList()).status).toBe('ok');
  expect(enListe()).not.toContain(cles[0]);
  expect(enListe()).toContain(cles[1]);

  // Tout est au frigo : rien n'est ajouté, et c'est dit.
  const toutes = [...new Set(deux.flatMap((x) => ctx.recipeLinesFor(x.id, 2).map((l) => l.key)))];
  await ctx.setFridge(toutes);
  await jusqua(() => toutes.every((k) => ctx.chezVous.includes(k)));
  const avant = mockStore.get('SG_ITEMS__default');
  expect(await ctx.sendRecipeToList(r.id, 2, undefined, { sansFrigo: true })).toEqual({ status: 'chezVous', count: 0 });
  expect((await ctx.sendBatchToList()).status).toBe('chezVous');
  expect(mockStore.get('SG_ITEMS__default')).toBe(avant);
  root.unmount();
}, 20000);
