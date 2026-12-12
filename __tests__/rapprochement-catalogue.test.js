// Catalogue complet par article : recherche serveur, fusion dans les boutiques, concurrence limitée,
// et règle « moyen = Ma Liste, jamais au panier ».
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('../services/api', () => ({ apiGet: jest.fn() }));

const { apiGet } = require('../services/api');
const { boutiquesDeRecherche, searchShopProducts, TOTAL_BRUIT } = require('../services/products');
const { enrichirBoutiques, fusionnerBoutiques, chercherMot, resetShopsCache } = require('../lib/shopsCache');
const { termesDeRecherche, SEUIL_SUR } = require('../lib/matchProduct');
const { matchLines, chooseProducts, termesPourLignes, offreSure } = require('../lib/menus/pearl');
const { choisirPourAchat, repartirAchat } = require('../lib/menus/acheterIngredients');

const item = (id, nom, sous = 'grocery', boutique = { id: 10, company_name: 'Coreewa' }, extra = {}) => ({
  id,
  item_name: nom,
  price: 2,
  promotionalPrice: null,
  image_url: 'https://cdn.exemple/x.jpg',
  subcategory_name: 'Épicerie',
  subcategory_slug: sous,
  company: { ...boutique, coverPhoto: 'https://cdn.exemple/c.jpg', automatic_address: { address: '53 Boulevard Saint-Michel, 75005 Paris' }, ref_code: 'AB12' },
  customizationOptions: { brandName: 'AROY-D' },
  ...extra,
});
const reponse = (items, total = items.length) => ({ data: { items }, pagination: { total, page: 1, page_size: 40, has_next: false } });

beforeEach(() => {
  apiGet.mockReset();
  resetShopsCache();
});

describe('boutiquesDeRecherche', () => {
  test('regroupe par boutique, même forme que la liste des boutiques', () => {
    const r = boutiquesDeRecherche([
      item(1, 'Lait demi-écrémé 1 L'),
      item(2, 'Riz basmati 1 kg', 'grocery', { id: 11, company_name: 'Saveurs de Grèce' }),
      item(3, 'Lait entier 1 L'),
    ]);
    expect(r.map((s) => s.id)).toEqual([10, 11]);
    expect(r[0]).toMatchObject({ name: 'Coreewa', category: 'product_purchase', refCode: 'AB12', address: expect.stringContaining('Paris') });
    expect(r[0].products.map((p) => p.id)).toEqual([1, 3]);
    expect(r[0].products[0]).toMatchObject({ name: 'Lait demi-écrémé 1 L', price: 2, basePrice: 2, promo: false, subcategorySlug: 'grocery', brand: 'AROY-D', surPlaceSeul: false });
  });
  test('prix promotionnel pris quand il existe', () => {
    const r = boutiquesDeRecherche([item(1, 'Riz', 'grocery', undefined, { price: 3, promotionalPrice: 2.4 })]);
    expect(r[0].products[0]).toMatchObject({ price: 2.4, basePrice: 3, promo: true });
  });
  test('épuisé, vente fermée, sur devis, sans boutique ou sans nom : écartés, jamais d erreur', () => {
    const r = boutiquesDeRecherche([
      item(1, 'A', 'grocery', undefined, { epuise: true }),
      item(2, 'B', 'grocery', undefined, { vente_fermee: true }),
      item(3, 'C', 'grocery', undefined, { on_quote: true }),
      item(4, 'D', 'grocery', undefined, { abonnement_seul: true }),
      { id: 5, item_name: 'E' },
      { id: 6, company: { id: 1 } },
      null,
      'x',
      item(7, 'Bon'),
    ]);
    expect(r).toHaveLength(1);
    expect(r[0].products.map((p) => p.name)).toEqual(['Bon']);
    expect(boutiquesDeRecherche(null)).toEqual([]);
  });
});

describe('searchShopProducts', () => {
  test('1 page quand tout tient, requête publique par mot et par catégorie', async () => {
    apiGet.mockResolvedValue(reponse([item(1, 'Harissa douce 90 g')], 16));
    const r = await searchShopProducts('harissa');
    expect(r[0].products[0].name).toBe('Harissa douce 90 g');
    expect(apiGet).toHaveBeenCalledTimes(1);
    const url = apiGet.mock.calls[0][0];
    expect(url).toMatch(/^\/users\/search-tab\/\?q=/);
    const q = JSON.parse(decodeURIComponent(url.split('?q=')[1].split('&lang=')[0]));
    expect(q).toMatchObject({ content_type: 'product', search_name: 'harissa', category: 'product_purchase', page: 1, page_size: 40 });
  });
  test('pages suivantes lues quand le total est raisonnable, plafonnées', async () => {
    apiGet.mockImplementation(async (u) => {
      const page = JSON.parse(decodeURIComponent(u.split('?q=')[1].split('&lang=')[0])).page;
      return reponse([item(page * 10, `Riz ${page}`)], 100);
    });
    const r = await searchShopProducts('riz');
    expect(apiGet).toHaveBeenCalledTimes(3);
    expect(r[0].products.map((p) => p.name)).toEqual(['Riz 1', 'Riz 2', 'Riz 3']);
  });
  test('bruit du serveur (total énorme) : une seule page', async () => {
    apiGet.mockResolvedValue(reponse([item(1, 'Bougie')], TOTAL_BRUIT + 300));
    await searchShopProducts('oeufs');
    expect(apiGet).toHaveBeenCalledTimes(1);
  });
  test('serveur muet ou réponse inattendue : liste vide, aucune erreur', async () => {
    apiGet.mockRejectedValue(new Error('réseau'));
    expect(await searchShopProducts('lait')).toEqual([]);
    apiGet.mockResolvedValue({ n: 'importe quoi' });
    expect(await searchShopProducts('lait')).toEqual([]);
    expect(await searchShopProducts('  ')).toEqual([]);
  });
});

describe('fusion et enrichissement des boutiques', () => {
  const base = [{ id: 10, name: 'Coreewa', category: 'product_purchase', products: [{ id: 1, name: 'Lait entier 1 L', price: 1 }] }];
  const trouve = (id, nom, boutique = 10) => [{ id: boutique, name: `B${boutique}`, products: [{ id, name: nom, price: 2 }] }];

  test('fusion : ajoute sans doublon, ne modifie jamais le tableau de départ', () => {
    const avant = JSON.stringify(base);
    const f = fusionnerBoutiques(base, [trouve(1, 'Lait entier 1 L'), trouve(2, 'Riz basmati'), trouve(3, 'Thé', 11)]);
    expect(JSON.stringify(base)).toBe(avant);
    expect(f).toHaveLength(2);
    expect(f[0].products.map((p) => p.id)).toEqual([1, 2]);
    expect(f[0].name).toBe('Coreewa');
    expect(f[1].id).toBe(11);
    expect(fusionnerBoutiques(base, [trouve(1, 'Lait entier 1 L')])).toBe(base);
    expect(fusionnerBoutiques(null, [])).toEqual([]);
  });

  test('enrichir : au plus 4 requêtes en même temps, un mot cherché une seule fois', async () => {
    let actives = 0;
    let max = 0;
    apiGet.mockImplementation(async () => {
      actives += 1;
      max = Math.max(max, actives);
      await new Promise((r) => setTimeout(r, 15));
      actives -= 1;
      return reponse([item(Math.floor(Math.random() * 1e6), 'Riz')], 1);
    });
    const mots = Array.from({ length: 12 }, (_, i) => `mot${i}`);
    const r = await enrichirBoutiques(base, [...mots, 'MOT0', 'mot1']);
    expect(apiGet).toHaveBeenCalledTimes(12);
    expect(max).toBeLessThanOrEqual(4);
    expect(r[0].products.length).toBeGreaterThan(1);
    // 2e appel, mêmes mots : mémoire, aucune requête de plus, même tableau
    const r2 = await enrichirBoutiques(base, mots);
    expect(apiGet).toHaveBeenCalledTimes(12);
    expect(r2).toBe(r);
  });

  test('enrichir : sans réponse, les boutiques de départ sont rendues telles quelles', async () => {
    apiGet.mockRejectedValue(new Error('hors ligne'));
    expect(await enrichirBoutiques(base, ['lait'])).toBe(base);
    expect(await enrichirBoutiques(base, [])).toBe(base);
    expect(await enrichirBoutiques(null, ['lait'])).toEqual([]);
    // une réponse vide n'est pas mémorisée : la demande suivante réessaie
    apiGet.mockResolvedValue(reponse([item(5, 'Lait 1 L')], 1));
    const r = await chercherMot('lait');
    expect(r[0].products[0].id).toBe(5);
  });

  test('enrichir : délai dépassé -> ce qui est arrivé, puis onComplete avec le tout', async () => {
    apiGet.mockImplementation(async (u) => {
      const mot = JSON.parse(decodeURIComponent(u.split('?q=')[1].split('&lang=')[0])).search_name;
      if (mot === 'lent') await new Promise((r) => setTimeout(r, 120));
      return reponse([item(mot === 'lent' ? 22 : 21, mot)], 1);
    });
    const fini = jest.fn();
    const r = await enrichirBoutiques(base, ['rapide', 'lent'], { timeoutMs: 40, onComplete: fini });
    expect(r[0].products.some((p) => p.name === 'rapide')).toBe(true);
    expect(r[0].products.some((p) => p.name === 'lent')).toBe(false);
    await new Promise((res) => setTimeout(res, 250));
    expect(fini).toHaveBeenCalledTimes(1);
    expect(fini.mock.calls[0][0][0].products.some((p) => p.name === 'lent')).toBe(true);
  });
});

describe('mots à chercher', () => {
  test('termesDeRecherche : formes distinctes, singulier / pluriel comptés une fois', () => {
    expect(termesDeRecherche(['citron', 'citrons'])).toEqual(['citron']);
    expect(termesDeRecherche(['patate douce', 'patates douces', 'patate'])).toEqual(['patate douce', 'patate']);
    expect(termesDeRecherche(['pates', 'spaghetti', 'penne'], 3)).toEqual(['pates', 'spaghetti', 'penne']);
    expect(termesDeRecherche([])).toEqual([]);
  });
  test('termesPourLignes : sans doublon entre lignes', () => {
    const fr = { oeuf: 'Œuf', citron: 'Citron', tomate: 'Tomate' };
    const t = termesPourLignes([{ key: 'oeuf' }, { key: 'citron' }, { key: 'tomate' }, { key: 'citron' }], (k) => fr[k]);
    expect(t).toEqual(expect.arrayContaining(['oeuf', 'citron', 'tomate']));
    expect(new Set(t).size).toBe(t.length);
  });
});

describe('moyen = Ma Liste, jamais au panier', () => {
  const shop = { id: 1, name: 'Épicerie', category: 'product_purchase' };
  const offre = (nom, score, extra = {}) => ({ shop, product: { id: nom, name: nom, price: 2 }, price: 2, score, ...extra });

  test('offreSure', () => {
    expect(offreSure(offre('a', SEUIL_SUR))).toBe(true);
    expect(offreSure(offre('a', SEUIL_SUR - 1))).toBe(false);
    expect(offreSure({ shop, product: {}, price: 1 })).toBe(true);
    expect(offreSure(null)).toBe(false);
  });
  test('chooseProducts : aucun produit moyen choisi d office, la ligne reste sans produit', () => {
    const lines = [{ key: 'lait', packs: 3, qty: 3, unit: 'u' }];
    const byKey = { lait: { count: 1, min: 2, offers: [offre('Lait de coco', 60)] } };
    expect(chooseProducts(lines, byKey, 'value', {}, { uneBoutique: true })).toEqual({});
    const { items, sansProduit } = repartirAchat(lines, chooseProducts(lines, byKey), null);
    expect(items).toEqual([]);
    expect(sansProduit.map((l) => l.key)).toEqual(['lait']);
  });
  test('chooseProducts : le produit sûr passe, le moyen est ignoré', () => {
    const lines = [{ key: 'lait', packs: 2 }];
    const byKey = { lait: { count: 2, min: 2, offers: [offre('Lait de coco', 60), offre('Lait entier', 80)] } };
    const r = chooseProducts(lines, byKey);
    expect(r.lait.offer.product.name).toBe('Lait entier');
    expect(r.lait.qty).toBe(2);
  });
  test('choix explicite d un produit moyen : une seule unité, jamais x3', () => {
    const lines = [{ key: 'lait', packs: 3 }];
    const o = offre('Lait de coco', 60);
    const byKey = { lait: { count: 1, min: 2, offers: [o] } };
    const r = chooseProducts(lines, byKey, 'value', { lait: { id: `${shop.id}|Lait de coco`, qty: 3 } });
    expect(r.lait.qty).toBe(1);
    const r2 = chooseProducts(lines, byKey, 'value', { lait: { id: `${shop.id}|Lait de coco` } });
    expect(r2.lait.qty).toBe(1);
  });
  test('cas de l essai Android : patate douce x3 refusée, le snack n est jamais au panier', () => {
    const shops = [
      {
        id: 7,
        name: 'Coreewa',
        category: 'product_purchase',
        products: [
          { id: 1, name: 'COSMOS Snack en forme de patate douce 60 g', price: 1.6, subcategorySlug: 'grocery' },
          { id: 2, name: 'Boong e ppang à la patate douce 350 g', price: 10.9, subcategorySlug: 'grocery' },
        ],
      },
    ];
    const lines = [{ key: 'patate-douce', packs: 3, qty: 3, unit: 'u' }];
    const choix = choisirPourAchat(lines, shops, { frNameOf: () => 'Patate douce' });
    expect(choix).toEqual({});
    expect(matchLines(lines, shops, () => 'Patate douce').covered).toEqual([]);
    expect(repartirAchat(lines, choix, null).sansProduit).toHaveLength(1);
  });
  test('la vraie patate douce passe, avec sa quantité', () => {
    const shops = [
      { id: 7, name: 'Primeur', category: 'product_purchase', products: [{ id: 3, name: 'Patates douces 1 kg', price: 3.2, subcategorySlug: 'grocery' }] },
    ];
    const lines = [{ key: 'patate-douce', packs: 2 }];
    const choix = choisirPourAchat(lines, shops, { frNameOf: () => 'Patate douce' });
    expect(choix['patate-douce'].offer.product.id).toBe(3);
    expect(choix['patate-douce'].qty).toBeGreaterThanOrEqual(1);
  });
});
