// Bascule sur une liste nommée pendant l'envoi de « Ma liste » : l'ajout et la coche d'un proche restent.
import fs from 'fs';
import path from 'path';

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
}));

import { fusionnerSynchro } from '../lib/fusionListe';
import { DEFAULT_LIST_ID, KEY_ITEMS, fusionnerMaListeHorsEcran, listItemsKey, loadListItems, loadSyncBase, persistActiveItems, saveSyncBase } from '../lib/listStore';

const art = (name, x = {}) => ({ id: name, name, qty: 1, unit: 'u', crossed: false, selected: true, ...x });
const noms = (l) => l.map((x) => x.name).sort();
const depart = [art('Lait'), art('Pain')];
// Vue du serveur : un proche a ajouté Œufs et coché Lait.
const serveur = [art('Lait', { crossed: true, crossedAt: 5 }), art('Pain'), art('Œufs')];

beforeEach(async () => {
  mockStore.clear();
  await persistActiveItems(DEFAULT_LIST_ID, depart);
  await saveSyncBase(depart);
});

test('bascule pendant l’envoi puis retour : ajout et coche du proche conservés, rien n’est effacé du serveur', async () => {
  const fusion = fusionnerSynchro(depart, serveur, await loadSyncBase());
  await persistActiveItems('bricolage', [art('Vis')]); // l'autre liste est à l'écran
  expect(await fusionnerMaListeHorsEcran(depart, fusion)).toBe(true);
  await saveSyncBase(fusion);
  expect(JSON.parse(mockStore.get(KEY_ITEMS))).toEqual([art('Vis')]); // miroir intact

  const { items } = await loadListItems(DEFAULT_LIST_ID, 'bricolage');
  expect(noms(items)).toEqual(['Lait', 'Pain', 'Œufs']);
  expect(items.find((x) => x.name === 'Lait').crossed).toBe(true);
  // Synchro suivante : rien à supprimer.
  expect(noms(fusionnerSynchro(items, serveur, await loadSyncBase()))).toEqual(['Lait', 'Pain', 'Œufs']);
});

test('ce qui a été fait ici juste avant la bascule est gardé aussi', async () => {
  await persistActiveItems(DEFAULT_LIST_ID, [art('Lait'), art('Riz')]); // Pain supprimé, Riz ajouté
  await fusionnerMaListeHorsEcran(depart, fusionnerSynchro(depart, serveur, depart));
  const { items } = await loadListItems(DEFAULT_LIST_ID, 'x');
  expect(noms(items)).toEqual(['Lait', 'Riz', 'Œufs']);
});

test('retour pendant l’écriture : la liste relue trop tôt reçoit aussi le résultat', async () => {
  const fusion = fusionnerSynchro(depart, serveur, depart);
  const tropTot = (await loadListItems(DEFAULT_LIST_ID, 'x')).items;
  await fusionnerMaListeHorsEcran(depart, fusion);
  const copie = (await loadListItems(DEFAULT_LIST_ID, 'x')).items;
  // appliquerFusion rejoue la fusion sur ce qui est à l'écran : même résultat dans les deux cas.
  for (const ecran of [tropTot, copie]) expect(noms(fusionnerSynchro(ecran, fusion, depart))).toEqual(['Lait', 'Pain', 'Œufs']);
});

test.each([['illisible', '{abc'], ['d’un autre format', '{"a":1}'], ['absente', undefined]])('copie %s : rien n’est écrit', async (_, brut) => {
  if (brut === undefined) mockStore.delete(listItemsKey(DEFAULT_LIST_ID)); else mockStore.set(listItemsKey(DEFAULT_LIST_ID), brut);
  expect(await fusionnerMaListeHorsEcran(depart, serveur)).toBe(false);
  expect(mockStore.get(listItemsKey(DEFAULT_LIST_ID))).toBe(brut);
});

test('écran : copie locale écrite avant la base, et base jamais avancée si elle échoue', () => {
  const src = fs.readFileSync(path.join(__dirname, '../screens/list/ListScreen.js'), 'utf8');
  const f = src.slice(src.indexOf('const synchroniserMaListe ='), src.indexOf('const synchroRef ='));
  const garde = f.indexOf('if (horsEcran && !(await ecrireHorsEcran())) return;');
  expect(garde).toBeGreaterThan(0);
  expect(f.indexOf('await saveSyncBase(fusion, base)')).toBeGreaterThan(garde);
  expect(f).toMatch(/enAttente\(\) === DEFAULT_LIST_ID\) await persistanceRef\.current\.vider\(\)/);
  expect(f.indexOf('appliquerFusion(instantane, fusion)')).toBeGreaterThan(f.indexOf('if (!horsEcran && activeListIdRef'));
});
