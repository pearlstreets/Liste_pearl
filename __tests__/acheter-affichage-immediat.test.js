// Acheter affiché tout de suite : modes reçus avec les horaires, catalogue et position gardés, file des cartes.
import fs from 'fs';
import path from 'path';

const mockStock = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => mockStock[k] || null),
  setItem: jest.fn(async (k, v) => { mockStock[k] = v; }),
  removeItem: jest.fn(async (k) => { delete mockStock[k]; }),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('../services/api', () => ({ apiGet: jest.fn() }));
jest.mock('../services/products', () => ({ getShopsByCategory: jest.fn(), getShopCatalogue: jest.fn(), searchShopProducts: jest.fn() }));

const { apiGet } = require('../services/api');
const { getShopCatalogue } = require('../services/products');
const { getShopsInfos } = require('../services/shops');
const { loadInfosBoutiques, hydrateInfosBoutiques, loadCatalogue, peekCatalogue, viderCatalogues, resetShopsCache, TTL_MS } = require('../lib/shopsCache');
const { infosConnues, connueParListe, prechargerModes, lireInfosBoutiqueMemo, rangerFile, surInfosListe, resetModes } = require('../lib/modesBoutiques');
const { lireGps, lirePositionGardee, garderPosition, oublierPosition } = require('../screens/shop/positionAcheter');
const { motsDesArticles } = require('../screens/shop/logiqueAcheter');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

beforeEach(() => {
  Object.keys(mockStock).forEach((k) => delete mockStock[k]);
  apiGet.mockReset();
  getShopCatalogue.mockReset();
  resetShopsCache();
  resetModes();
});

describe('modes et minimum reçus avec les horaires', () => {
  const recent = { data: [
    { id: 1, is_open_now: true, minimum_order_amount: '15.00', serviceTypes: { clickAndCollect: true, delivery: false } },
    { id: 2, minimum_order_amount: null, serviceTypes: {} },
  ] };

  test('cartes connues sans lire une seule fiche, même sans horaires', async () => {
    apiGet.mockResolvedValueOnce(recent);
    const prevenu = jest.fn();
    surInfosListe(prevenu);
    await loadInfosBoutiques();
    expect(prevenu).toHaveBeenCalledTimes(1);
    expect(infosConnues([1, 2])).toMatchObject({
      1: { minimum: 15, retraitPossible: true, livraisonPossible: false },
      2: { minimum: null, retraitPossible: true, livraisonPossible: true },
    });
    await prechargerModes([1, 2]);
    expect(apiGet).toHaveBeenCalledTimes(1);
    expect(mockStock['shops:modes:v1']).toBeUndefined();
  });

  test('jamais servis à la place de la fiche complète', async () => {
    apiGet.mockResolvedValueOnce(recent);
    await loadInfosBoutiques();
    apiGet.mockResolvedValueOnce({ data: { id: 1, companyName: 'A', serviceTypes: {} } });
    expect(await lireInfosBoutiqueMemo(1)).toMatchObject({ nom: 'A' });
    expect(apiGet).toHaveBeenCalledTimes(2);
  });

  test('relus du téléphone à la réouverture', async () => {
    apiGet.mockResolvedValueOnce(recent);
    await loadInfosBoutiques();
    resetShopsCache();
    expect(connueParListe(1)).toBe(false);
    await hydrateInfosBoutiques();
    expect(infosConnues([1])[1]).toMatchObject({ minimum: 15 });
  });

  test('ancien serveur : lignes inchangées, fiches lues comme avant', async () => {
    apiGet.mockResolvedValueOnce({ data: [{ id: 1, is_open_now: true }, { id: 2 }] });
    const lignes = await getShopsInfos();
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).not.toHaveProperty('serviceTypes');
    apiGet.mockResolvedValueOnce({ data: [{ id: 1, is_open_now: true }] });
    await loadInfosBoutiques();
    expect(connueParListe(1)).toBe(false);
    apiGet.mockResolvedValue({ data: { id: 1, serviceTypes: {} } });
    await prechargerModes([1]);
    expect(apiGet).toHaveBeenLastCalledWith(expect.stringContaining('/users/company/1/'));
  });
});

test('file des cartes : les premières de la liste triée passent devant, rien en double', () => {
  expect(rangerFile(['3', '4', '5'], ['6'], ['5', '1', '6', '3'])).toEqual(['5', '6', '3', '4']);
});

describe('catalogue complet gardé', () => {
  const boutique = { id: 7, total: 30, products: [{ id: 1 }] };
  const complet = [{ id: 1 }, { id: 2 }];

  test('une seule lecture pendant 5 minutes, puis relu', async () => {
    getShopCatalogue.mockResolvedValue(complet);
    await loadCatalogue(boutique);
    expect(peekCatalogue('7')).toBe(complet);
    await loadCatalogue(boutique);
    expect(getShopCatalogue).toHaveBeenCalledTimes(1);
    const horloge = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + TTL_MS + 1);
    await loadCatalogue(boutique);
    horloge.mockRestore();
    expect(getShopCatalogue).toHaveBeenCalledTimes(2);
  });

  test('réponse vide ou pas plus longue que les annonces : pas gardée', async () => {
    getShopCatalogue.mockResolvedValueOnce(null).mockResolvedValueOnce([{ id: 1 }]);
    expect(await loadCatalogue(boutique)).toBeNull();
    expect(await loadCatalogue(boutique)).toBeNull();
    expect(peekCatalogue(7)).toBeNull();
  });

  test('vidé pendant une lecture : la réponse ne revient pas en mémoire', async () => {
    let repondre;
    getShopCatalogue.mockReturnValueOnce(new Promise((r) => { repondre = r; }));
    const p = loadCatalogue(boutique);
    viderCatalogues();
    repondre(complet);
    expect(await p).toBe(complet);
    expect(peekCatalogue(7)).toBeNull();
  });
});

describe('position', () => {
  const pos = (latitude, timestamp) => ({ coords: { latitude, longitude: 2 }, timestamp });
  const module = (connue, actuelle) => ({
    Accuracy: { Balanced: 3 },
    getLastKnownPositionAsync: jest.fn(async () => connue),
    getCurrentPositionAsync: jest.fn(async () => actuelle),
  });

  test('gardée, relue, effacée ; illisible = null', async () => {
    garderPosition({ latitude: 48, longitude: 2, source: 'adresse' });
    expect(await lirePositionGardee()).toEqual({ latitude: 48, longitude: 2, source: 'adresse', gardee: true });
    oublierPosition();
    expect(await lirePositionGardee()).toBeNull();
    mockStock['acheter:position:v1'] = '{cassé';
    expect(await lirePositionGardee()).toBeNull();
  });

  test('à l’ouverture : ancienne position tout de suite, nouvelle lue en fond', async () => {
    const poser = jest.fn();
    const m = module(pos(48, Date.now() - 3600000), pos(49, Date.now()));
    expect(await lireGps(m, false, poser)).toBe(true);
    expect(poser.mock.calls[0][0]).toMatchObject({ latitude: 48, source: 'gps' });
    await new Promise((r) => setImmediate(r));
    expect(poser.mock.calls[1][0].latitude).toBe(49);
  });

  test('position récente : pas de seconde lecture ; « Près de moi » : 10 minutes comme avant', async () => {
    const m = module(pos(48, Date.now()), pos(49, Date.now()));
    await lireGps(m, false, jest.fn());
    expect(m.getCurrentPositionAsync).not.toHaveBeenCalled();
    const n = module(null, pos(49, Date.now()));
    const poser = jest.fn();
    await lireGps(n, true, poser);
    expect(n.getLastKnownPositionAsync).toHaveBeenCalledWith({ maxAge: 600000 });
    expect(poser).toHaveBeenCalledTimes(1);
    expect(poser.mock.calls[0][0].latitude).toBe(49);
  });
});

test('À acheter : comparaison gardée pendant le nouveau calcul, ajout bloqué, attente de 2 s une seule fois', () => {
  const s = lire('screens/shop/ProductsScreen.js');
  expect(s).toMatch(/if \(groupsRef\.current\.length\) setRecalcul\(true\); else setLoading\(true\);/);
  expect(s.match(/disabled=\{resume\.articles === 0 \|\| recalcul\}/g)).toHaveLength(2);
  expect(s.match(/if \(enAjout\.current \|\| recalcul\) return;/g)).toHaveLength(2);
  expect(s).toMatch(/timeoutMs: motsAttendusRef\.current===jeu && !groupsRef\.current\.length \? 1 : 2000/);
  expect(s).toMatch(/if\(!relance\)\{ setLoading\(false\); setRecalcul\(false\); \}/);
});

test('mots cherchés d’avance : les mêmes que ceux de la comparaison, sans doublon', () => {
  const mots = motsDesArticles([{ name: 'Lait' }, { name: 'lait' }, null, { name: 'x', matchFor: 'x', matchNames: ['blanc de poulet'] }]);
  expect(new Set(mots).size).toBe(mots.length);
  expect(mots.length).toBeGreaterThanOrEqual(2);
  expect(motsDesArticles({})).toEqual([]);
  expect(lire('screens/shop/ProductsScreen.js')).toMatch(/const mots=motsDesArticles\(items\);/);
  expect(lire('screens/shop/AcheterScreen.js')).toMatch(/motsDesArticles\(raw \? JSON\.parse\(raw\) : \[\]\)/);
});

test('Rayons : premières boutiques tout de suite, « aucun résultat » seulement sur la liste entière', () => {
  const s = lire('screens/shop/rayons/RayonsScreen.js');
  expect(s).toMatch(/useProduitsBoutiques\(true, \{ partiel: true \}\)/);
  expect(s).toMatch(/if \(!res\.length && !incomplet\) out\.push\(/);
  expect(lire('screens/shop/FavoritesScreen.js')).toMatch(/useProduitsBoutiques\(true\);/);
});
