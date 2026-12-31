// Cartes enregistrées gardées en mémoire (jamais sur le disque, jamais pour un autre compte) et copies
// d'affichage effacées à la déconnexion et au changement de compte.
const mockStore = new Map();
const mockVider = jest.fn(async () => {});

jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: () => {} } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
  multiRemove: jest.fn(async (ks) => { ks.forEach((k) => mockStore.delete(k)); }),
  multiSet: jest.fn(async (ps) => { ps.forEach(([k, v]) => mockStore.set(k, v)); }),
  getAllKeys: jest.fn(async () => Array.from(mockStore.keys())),
}));
jest.mock('../services/secureStorage', () => ({
  SECURE_KEYS: [],
  getSecureItem: jest.fn(async () => null),
  setSecureItem: jest.fn(async () => {}),
  removeSecureItem: jest.fn(async () => {}),
  removeSecureItems: jest.fn(async () => {}),
}));
jest.mock('../lib/shopsCache', () => ({ viderCatalogues: () => mockVider() }));
jest.mock('../services/menusSync', () => ({ flushMenusSync: async () => {}, resetMenusSyncSession: () => {}, requestMenusSync: () => {} }));
jest.mock('../services/config', () => ({ CONFIG: { API_URL: 'https://api.test/api/v1' }, APP_HEADERS: {} }));
jest.mock('../services/provenanceInstall', () => ({ EN_TETE_PROVENANCE: 'X-Prov', provenanceInstallation: () => '' }));

const secure = require('../services/secureStorage');
const api = require('../services/api');
const pay = require('../services/payment');
const { carteChoisieApresRelecture } = require('../screens/cart/parcours/logique');

const CARTE = { id: 1, last4: '4242' };
const rep = (corps, status = 200) => ({ ok: status < 400, status, json: async () => corps });
const CLES = ['acheter:position:v1', 'muscu:lieux:v1:salle', 'muscu:lieux:v1:yoga', 'muscu:salles:v1', 'muscu:coachs:v1'];

beforeEach(async () => {
  global.fetch = jest.fn(async () => rep([CARTE]));
  await api.clearTokens();
  mockStore.clear();
  mockVider.mockClear();
});

describe('cartes enregistrées en mémoire', () => {
  test('gardées après une lecture, jamais écrites sur le téléphone, toujours relues', async () => {
    expect(pay.peekSavedCards()).toBeNull();
    await pay.getSavedCardsApi();
    await pay.getSavedCardsApi();
    expect(pay.peekSavedCards()).toEqual([CARTE]);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(JSON.stringify([...mockStore])).not.toContain('4242');
  });

  test('un échec de lecture garde les cartes connues', async () => {
    await pay.getSavedCardsApi();
    global.fetch.mockResolvedValue(rep({ detail: 'refus' }, 429));
    await expect(pay.getSavedCardsApi()).rejects.toThrow('refus');
    expect(pay.peekSavedCards()).toEqual([CARTE]);
  });

  test.each([
    ['déconnexion ou session expirée', () => api.clearTokens()],
    ['connexion', () => api.saveTokens('a', 'b')],
    ['ajout', () => pay.saveCardApi('pm_1')],
    ['suppression', () => pay.deleteSavedCardApi(1)],
  ])('oubliées : %s', async (_, action) => {
    await pay.getSavedCardsApi();
    await action();
    expect(pay.peekSavedCards()).toBeNull();
  });

  test('une lecture partie avant ou pendant la déconnexion ne réécrit rien', async () => {
    const reponses = [];
    global.fetch.mockImplementation(() => new Promise((r) => { reponses.push(() => r(rep([CARTE]))); }));
    const avant = pay.getSavedCardsApi();
    let effacer;
    secure.removeSecureItem.mockImplementationOnce(() => new Promise((r) => { effacer = r; }));
    const sortie = api.clearTokens();
    const pendant = pay.getSavedCardsApi();
    await new Promise((r) => setImmediate(r));
    effacer();
    await sortie;
    reponses.forEach((f) => f());
    await Promise.all([avant, pendant]);
    expect(reponses).toHaveLength(2);
    expect(pay.peekSavedCards()).toBeNull();
  });
});

test('la relecture garde la carte choisie, sauf si elle a disparu', () => {
  const cartes = [{ id: 1 }, { id: 2 }];
  expect(carteChoisieApresRelecture(null, cartes, 'n')).toBe(1);
  expect(carteChoisieApresRelecture(2, cartes, 'n')).toBe(2);
  expect(carteChoisieApresRelecture('n', cartes, 'n')).toBe('n');
  expect(carteChoisieApresRelecture(3, cartes, 'n')).toBe(1);
  expect(carteChoisieApresRelecture(3, [], 'n')).toBe('n');
});

describe('copies d’affichage du compte', () => {
  const remplir = () => CLES.forEach((k) => mockStore.set(k, '{}'));

  test('effacées à la déconnexion', async () => {
    remplir();
    await require('../services/auth').clearLocalUserData({ menusFlushed: true });
    CLES.forEach((k) => expect(mockStore.has(k)).toBe(false));
    expect(mockVider).toHaveBeenCalled();
  });

  test('effacées quand un autre compte se connecte, gardées pour le même', async () => {
    const { preparerCompte, KEY_PROPRIETAIRE } = require('../lib/changementCompte');
    mockStore.set(KEY_PROPRIETAIRE, '7');
    remplir();
    await preparerCompte(7);
    expect(mockStore.has(CLES[0])).toBe(true);
    expect(mockVider).not.toHaveBeenCalled();
    await preparerCompte(8);
    CLES.forEach((k) => expect(mockStore.has(k)).toBe(false));
    expect(mockVider).toHaveBeenCalledTimes(1);
  });
});
