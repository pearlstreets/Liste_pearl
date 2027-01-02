// Journal des coches et résumé de la série : écritures en file, stockage en panne, relecture après changement.
const mockStore = {};
let mockPanne = false;
let mockSuivi = null;
let mockEcouteSuivi = null;
let mockEcouteMenus = null;
const mockLireSuivi = jest.fn(async () => mockSuivi);
const mockLireLog = jest.fn(async () => []);
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => { if (mockPanne) throw new Error('panne'); return k in mockStore ? mockStore[k] : null; }),
  setItem: jest.fn(async (k, v) => { if (mockPanne) throw new Error('panne'); mockStore[k] = v; }),
}));
jest.mock('../lib/menus/suivi', () => ({
  lireSuivi: () => mockLireSuivi(),
  suiviEnMemoire: () => mockSuivi,
  ecouterSuivi: (fn) => { mockEcouteSuivi = fn; return () => {}; },
}));
jest.mock('../lib/menus/storage', () => ({
  loadMuscuLog: () => mockLireLog(),
  onMenusLocalWrite: (fn) => { mockEcouteMenus = fn; return () => {}; },
}));

import { noterCoches, lireSerie, oublierSerie, CLE_SERIE_COURSES } from '../lib/serieJoursStockage';
import { dateLocale, decaler } from '../lib/serieJours';

const jours = () => JSON.parse(mockStore[CLE_SERIE_COURSES]).jours;
const auj = () => dateLocale();
beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockPanne = false; mockSuivi = null;
  mockLireSuivi.mockClear(); mockLireLog.mockClear();
  oublierSerie();
});

test('clé effacée à la déconnexion et gardée par compte', () => {
  expect(CLE_SERIE_COURSES.startsWith('SG_ITEMS__')).toBe(true);
});
test('gestes rapides : aucun perdu, décoche retirée du jour de la coche', async () => {
  for (let i = 0; i < 20; i++) noterCoches([{ n: 1 }]);
  const hier = new Date(); hier.setDate(hier.getDate() - 1);
  await noterCoches([{ n: 2, quand: hier.getTime() }]);
  await noterCoches([{ n: -1, quand: hier.getTime() }, { n: -1, quand: undefined }]);
  expect(jours()).toEqual({ [auj()]: 19, [decaler(auj(), -1)]: 1 });
});
test('journal illisible : repart de zéro', async () => {
  mockStore[CLE_SERIE_COURSES] = '{abîmé';
  await noterCoches([{ n: 1 }]);
  expect(jours()).toEqual({ [auj()]: 1 });
});
test('stockage en panne : rien ne lève, la suite fonctionne', async () => {
  mockPanne = true;
  await expect(noterCoches([{ n: 1 }])).resolves.toBeUndefined();
  await expect(lireSerie()).resolves.toBe(null);
  mockPanne = false;
  await noterCoches([{ n: 1 }]);
  expect(jours()).toEqual({ [auj()]: 1 });
  await expect(noterCoches(null)).resolves.toBeUndefined();
});
test('résumé : suivi et séances lus une fois, repris après un changement', async () => {
  mockSuivi = { jours: { [decaler(auj(), -1)]: { repas: [{ source: 'menu' }] } } };
  await noterCoches([{ n: 1 }]);
  expect((await lireSerie()).serie).toBe(2);
  await lireSerie();
  expect(mockLireLog).toHaveBeenCalledTimes(1);
  mockEcouteSuivi({ jours: {} });
  expect((await lireSerie()).serie).toBe(1);
  expect(mockLireLog).toHaveBeenCalledTimes(1);
  mockEcouteMenus(['muscuLog']);
  await lireSerie();
  expect(mockLireLog).toHaveBeenCalledTimes(2);
});
test('suivi et séances illisibles : les courses comptent encore', async () => {
  mockLireSuivi.mockRejectedValueOnce(new Error('x'));
  mockLireLog.mockRejectedValueOnce(new Error('x'));
  await noterCoches([{ n: 3 }]);
  expect(await lireSerie()).toMatchObject({ serie: 1, jours: expect.any(Array) });
});
