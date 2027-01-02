// « Que voulez-vous faire ? » : une seule fois, jamais à quelqu'un qui utilise déjà l'app, jamais bloquant.
const mockStore = {};
let mockPanne = null;
let mockUrl = null;
jest.mock('@react-native-async-storage/async-storage', () => {
  const garde = (nom) => { if (mockPanne === nom) throw new Error('panne'); if (mockPanne === 'bloque') return new Promise(() => {}); return null; };
  return {
    getItem: jest.fn(async (k) => { await garde('lecture'); return k in mockStore ? mockStore[k] : null; }),
    setItem: jest.fn(async (k, v) => { await garde('ecriture'); mockStore[k] = v; }),
    getAllKeys: jest.fn(async () => Object.keys(mockStore)),
    multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore[k]])),
  };
});
jest.mock('react-native', () => ({ Linking: { getInitialURL: async () => mockUrl } }));

import fs from 'fs';
import path from 'path';
import { CHOIX, CLE_PREMIER_CHOIX, dejaUtilisee, noterPremierChoix, premierChoixAMontrer } from '../lib/premierChoix';
import { ROUTE_MUSCU } from '../app/onglets';

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r\n/g, '\n');
beforeEach(() => { Object.keys(mockStore).forEach((k) => delete mockStore[k]); mockPanne = null; mockUrl = null; });

test('premier lancement : montré, puis encore après le rechargement (arabe), puis plus jamais', async () => {
  expect(await premierChoixAMontrer(true)).toBe(true);
  mockStore.APP_LANGUAGE = 'ar';
  expect(await premierChoixAMontrer(false)).toBe(true);
  await noterPremierChoix();
  expect(mockStore[CLE_PREMIER_CHOIX]).toBe('vu');
  expect(await premierChoixAMontrer(false)).toBe(false);
  expect(await premierChoixAMontrer(true)).toBe(false);
});
test('tout premier démarrage : le compteur de lancements déjà écrit ne cache pas l\'écran', async () => {
  mockStore.MENUS_AVIS_STORE = '{"lancements":1}';
  expect(await premierChoixAMontrer(true)).toBe(true);
  mockStore.APP_LANGUAGE = 'ar';
  mockStore.MENUS_AVIS_STORE = '{"lancements":2}';
  expect(await premierChoixAMontrer(false)).toBe(true);
});
test('mise à jour de l\'app : jamais montré', async () => {
  expect(await premierChoixAMontrer(false)).toBe(false);
  expect(mockStore[CLE_PREMIER_CHOIX]).toBeUndefined();
});
test.each([['SG_ITEMS', '[{"id":1}]'], ['SG_ITEMS__default', '[{"id":1}]'], ['MENUS_PLAN', '{"v":1}'], ['MENUS_MUSCU_LOG', '[1]'], ['KEY_CART', '[{}]']])(
  'données déjà présentes (%s) : jamais montré', async (k, v) => {
    mockStore[k] = v;
    expect(await premierChoixAMontrer(true)).toBe(false);
  });
test('clés vides ou étrangères : ce n\'est pas une app utilisée', () => {
  expect(dejaUtilisee([['SG_ITEMS', '[]'], ['MENUS_COOKED', '{}'], ['KEY_CART', null], ['AUTRE', 'x'], null])).toBe(false);
  expect(dejaUtilisee(undefined)).toBe(false);
});
test('app ouverte par un lien : jamais montré', async () => {
  mockUrl = 'https://pearlstreets.com/list/recette/x';
  expect(await premierChoixAMontrer(true)).toBe(false);
  mockUrl = null;
  expect(await premierChoixAMontrer(false)).toBe(false);
});
test('stockage en panne ou bloqué : pas d\'écran, jamais d\'attente sans fin', async () => {
  mockPanne = 'lecture';
  expect(await premierChoixAMontrer(true)).toBe(false);
  mockPanne = 'ecriture';
  expect(await premierChoixAMontrer(true)).toBe(false);
  await expect(noterPremierChoix()).resolves.toBeUndefined();
  mockPanne = 'bloque';
  expect(await premierChoixAMontrer(true)).toBe(false);
});
test('trois choix : bons onglets et étapes attendues', () => {
  expect(CHOIX.map((c) => c.onglet)).toEqual(['myList', 'menus', ROUTE_MUSCU]);
  expect(CHOIX.map((c) => c.etape)).toEqual(['accueil_choix_courses', 'accueil_choix_repas', 'accueil_choix_sport']);
});
test('Racine : écran après la langue et avant l\'app ; un lien ou un partage le ferme', () => {
  const r = lire('app/Racine.js');
  const langue = r.indexOf('if (needLangChoice) {');
  const choix = r.indexOf('if (premierChoix) {');
  expect(langue).toBeGreaterThan(0);
  expect(choix).toBeGreaterThan(langue);
  expect(choix).toBeLessThan(r.indexOf('<NavigationContainer'));
  const e = lire('screens/auth/PremierChoix.js');
  expect(e).toMatch(/onLienOuvert\(\(\) => finirRef\.current\(null\)\)/);
  expect(e).toMatch(/onPartage\(\(\) => finirRef\.current\(null\)\)/);
});
