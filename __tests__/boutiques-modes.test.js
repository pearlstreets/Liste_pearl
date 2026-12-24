// Boutiques : pastilles et horaires là tout de suite (téléphone), squelette sinon (demande du user du 24/12).
import fs from 'fs';
import path from 'path';

const mockStock = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => mockStock[k] || null),
  setItem: jest.fn(async (k, v) => { mockStock[k] = v; }),
}));
jest.mock('../services/shops', () => ({ getShopDetails: jest.fn() }));
jest.mock('../screens/cart/parcours/logique', () => ({ lireInfosBoutique: (r) => r }));

const { getShopDetails } = require('../services/shops');
const { hydraterModes, infosConnues, lireInfosBoutiqueMemo, prechargerModes, resetModes, DUREE_MS } = require('../lib/modesBoutiques');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z') });
  Object.keys(mockStock).forEach((k) => delete mockStock[k]);
  getShopDetails.mockReset();
  getShopDetails.mockImplementation(async (id) => ({ id, retraitPossible: true, minimum: null }));
  resetModes();
});
afterEach(() => jest.useRealTimers());

test('lus d’avance, gardés sur le téléphone, connus dès la réouverture sans réseau', async () => {
  await prechargerModes([1, 2, 2, null]);
  expect(getShopDetails).toHaveBeenCalledTimes(2);
  jest.advanceTimersByTime(1000);
  resetModes();
  expect(infosConnues([1])).toEqual({});
  await hydraterModes();
  expect(infosConnues([1, 2, 3])).toMatchObject({ 1: { retraitPossible: true }, 2: { retraitPossible: true } });
  await lireInfosBoutiqueMemo(1);
  expect(getShopDetails).toHaveBeenCalledTimes(2);
  jest.setSystemTime(Date.now() + DUREE_MS + 1);
  await lireInfosBoutiqueMemo(1);
  expect(getShopDetails).toHaveBeenCalledTimes(3);
});

test('deux demandes en même temps : une seule lecture ; une lecture ratée se redemande', async () => {
  await Promise.all([lireInfosBoutiqueMemo(5), lireInfosBoutiqueMemo('5')]);
  expect(getShopDetails).toHaveBeenCalledTimes(1);
  getShopDetails.mockRejectedValueOnce(new Error('réseau'));
  await expect(lireInfosBoutiqueMemo(6)).rejects.toThrow('réseau');
  expect(infosConnues([6])).toEqual({});
  await expect(lireInfosBoutiqueMemo(6)).resolves.toMatchObject({ id: '6' });
});

test('infos trop anciennes ou illisibles : ignorées', async () => {
  mockStock['shops:modes:v1'] = JSON.stringify({ 1: { at: Date.now() - 8 * 86400000, info: { minimum: 5 } }, 2: { at: 'x', info: {} }, 3: { at: Date.now(), info: { minimum: 9 } } });
  await hydraterModes();
  expect(infosConnues([1, 2, 3])).toEqual({ 3: { minimum: 9 } });
  resetModes();
  mockStock['shops:modes:v1'] = '{cassé';
  await hydraterModes();
  expect(infosConnues([3])).toEqual({});
});

test('écran : cartes complètes d’un coup, attente bornée, squelette dans la carte ensuite', () => {
  const ecran = lire('screens/shop/ShopsScreen.js');
  expect(ecran).toMatch(/const ATTENTE_CARTES_MS = 2000/);
  expect(ecran).toMatch(/setTimeout\(\(\) => setPret\(true\), ATTENTE_CARTES_MS\)/);
  expect(ecran).toMatch(/\{enAttente \? \(\s*<View>\s*<SqueletteRechercheBoutiques \/>\s*<SqueletteBoutiques \/>/);
  expect(ecran).toMatch(/modesEnAttente=\{item\.id != null && infosShops\[String\(item\.id\)\] === undefined\}/);
  expect(lire('screens/shop/CarteBoutique.js')).toMatch(/enAttente=\{modesEnAttente && !infos\}/);
  expect(lire('app/Racine.js')).toMatch(/prechargerBoutiques\(\)/);
});
