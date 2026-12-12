// Boutiques hors ligne jamais montrées : liste du téléphone bornée à 24 h,
// remplacée par la liste fraîche, favoris et recherche filtrés.
const memoire = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn((k) => Promise.resolve(Object.prototype.hasOwnProperty.call(memoire, k) ? memoire[k] : null)),
  setItem: jest.fn((k, v) => { memoire[k] = v; return Promise.resolve(); }),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('../services/api', () => ({ apiGet: jest.fn() }));

const { apiGet } = require('../services/api');
const {
  AGE_MAX_LISTE_LOCALE_MS, listeLocaleValable, majHorsLigne, retirerHorsLigne, favorisVisibles,
  compteFavorisVisibles,
} = require('../lib/boutiquesEnLigne');
const { hydrateShops, loadShops, filtrerEnLigne, enrichirBoutiques, resetShopsCache } = require('../lib/shopsCache');

const A = { id: 1, name: 'Alpha', products: [] };
const B = { id: 2, name: 'Bravo', products: [] };
const C = { id: 3, name: 'Charlie', products: [] };

describe('fonctions pures', () => {
  test('liste du téléphone valable moins de 24 h, jamais sans heure', () => {
    const now = 10 * AGE_MAX_LISTE_LOCALE_MS;
    expect(listeLocaleValable(now - 1000, now)).toBe(true);
    expect(listeLocaleValable(now - AGE_MAX_LISTE_LOCALE_MS, now)).toBe(false);
    expect(listeLocaleValable(null, now)).toBe(false);
    expect(listeLocaleValable('abc', now)).toBe(false);
    expect(listeLocaleValable(now + 60000, now)).toBe(false);
  });
  test('majHorsLigne : absente de la liste fraîche = hors ligne, revenue = en ligne', () => {
    const hl = majHorsLigne([A, B, C], [A, C]);
    expect([...hl]).toEqual(['2']);
    const retour = majHorsLigne([A, C], [A, B, C], hl);
    expect(retour.size).toBe(0);
  });
  test('retirerHorsLigne : retire les hors ligne et celles absentes de la liste complète', () => {
    expect(retirerHorsLigne([A, B, C], { horsLigne: new Set(['2']) })).toEqual([A, C]);
    expect(retirerHorsLigne([A, B, C], { enLigne: new Set(['1']) })).toEqual([A]);
    const l = [A, B];
    expect(retirerHorsLigne(l, {})).toBe(l);
    expect(retirerHorsLigne(l, { horsLigne: new Set(['9']) })).toBe(l);
  });
  test('compteFavorisVisibles : rien affirmé avant de savoir, hors ligne non comptés', () => {
    expect(compteFavorisVisibles(null, [A])).toBeNull();
    expect(compteFavorisVisibles([], [])).toBe(0);
    expect(compteFavorisVisibles(['Alpha'], [])).toBeNull();
    expect(compteFavorisVisibles(['Alpha', 'Zulu'], [A, B])).toBe(1);
    expect(compteFavorisVisibles(['Zulu'], [A])).toBe(0);
  });

  test('favorisVisibles : favoris gardés seulement si la boutique est listée', () => {
    expect(favorisVisibles(['Alpha', 'Bravo', 'Zulu'], [A, B])).toEqual(['Alpha', 'Bravo']);
    expect(favorisVisibles(['Alpha'], [])).toEqual([]);
    expect(favorisVisibles(null, [A])).toEqual([]);
  });
});

describe('cache des boutiques', () => {
  beforeEach(() => {
    resetShopsCache();
    Object.keys(memoire).forEach((k) => delete memoire[k]);
    apiGet.mockReset();
  });

  const rangee = (s) => ({ company_id: s.id, company_name: s.name, id: s.id * 10, name: 'P' + s.id, price: 1 });
  const reponse = (shops) => Promise.resolve({ count: shops.length, results: shops.map(rangee) });

  test('liste du téléphone de plus de 24 h ou sans heure : ignorée', async () => {
    memoire.SHOPS_CACHE_product_purchase = JSON.stringify([A, B]);
    expect(await hydrateShops('product_purchase')).toBeNull();
    resetShopsCache();
    memoire.SHOPS_CACHE_AT_product_purchase = String(Date.now() - AGE_MAX_LISTE_LOCALE_MS - 1);
    expect(await hydrateShops('product_purchase')).toBeNull();
    resetShopsCache();
    memoire.SHOPS_CACHE_AT_product_purchase = String(Date.now() - 1000);
    expect((await hydrateShops('product_purchase')).map((s) => s.id)).toEqual([1, 2]);
  });

  test('la liste fraîche remplace l\'aperçu et enregistre son heure', async () => {
    memoire.SHOPS_CACHE_product_purchase = JSON.stringify([A, B, C]);
    memoire.SHOPS_CACHE_AT_product_purchase = String(Date.now() - 1000);
    await hydrateShops('product_purchase');
    apiGet.mockImplementation(() => reponse([A, C]));
    const frais = await loadShops('product_purchase');
    expect(frais.map((s) => s.id)).toEqual([1, 3]);
    expect(JSON.parse(memoire.SHOPS_CACHE_product_purchase).map((s) => s.id)).toEqual([1, 3]);
    expect(Number(memoire.SHOPS_CACHE_AT_product_purchase)).toBeGreaterThan(Date.now() - 5000);
    // Bravo, passée hors ligne, n'est plus montrée nulle part.
    expect(filtrerEnLigne([A, B, C]).map((s) => s.id)).toEqual([1, 3]);
  });

  test('recherche : une boutique absente de la liste en ligne n\'est jamais ajoutée', async () => {
    apiGet.mockImplementation((url) => {
      if (url.includes('products-by-category')) return reponse([A]);
      return Promise.resolve({
        data: { items: [{ id: 99, item_name: 'Pomme', price: 2, company: { id: 2, company_name: 'Bravo' } }] },
        pagination: { total: 1 },
      });
    });
    const base = await loadShops('product_purchase');
    const out = await enrichirBoutiques(base, ['pomme'], { timeoutMs: 2000 });
    expect(out.map((s) => s.id)).toEqual([1]);
  });
});
