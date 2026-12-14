// Recherches récentes effacées à la déconnexion ou à la suppression du compte (USER_DATA_CLEARED).
const mockEcoutes = {};
jest.mock('react-native', () => ({
  DeviceEventEmitter: {
    addListener: (nom, f) => {
      (mockEcoutes[nom] = mockEcoutes[nom] || []).push(f);
      return { remove() {} };
    },
    emit: (nom, x) => (mockEcoutes[nom] || []).forEach((f) => f(x)),
  },
}));
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
}));

const { DeviceEventEmitter } = require('react-native');
const { CLE_RECENTS, chargerRecents, enregistrerRecents } = require('../lib/rechercheGlobale');

const attendre = () => new Promise((r) => setTimeout(r, 0));

test('USER_DATA_CLEARED efface les recherches récentes', async () => {
  await enregistrerRecents(['poulet', 'riz']);
  expect(await chargerRecents()).toEqual(['poulet', 'riz']);
  DeviceEventEmitter.emit('USER_DATA_CLEARED');
  await attendre();
  expect(mockStore.has(CLE_RECENTS)).toBe(false);
  expect(await chargerRecents()).toEqual([]);
});

test('un seul abonnement au chargement du module', () => {
  expect((mockEcoutes.USER_DATA_CLEARED || []).length).toBe(1);
});
