// Courses par recette : regroupement, basiques, petites quantités, format, tri et choix des produits.
import { planRecipes, groupByRecipe, isBasicLine, isSmallQty } from '../lib/menus/shopping';
import {
  productFormat,
  defaultQty,
  sortOffers,
  chooseProducts,
  basketTotals,
  cartItemsOf,
  offerId,
} from '../lib/menus/pearl';

const shopA = { id: 1, name: 'Primeur A', category: 'product_purchase' };
const shopB = { id: 2, name: 'Épicerie B' };
const offer = (shop, id, name, price, extra = {}) => ({
  shop,
  product: { id, name, price, ...extra },
  price,
});

describe('planRecipes', () => {
  test('ordre du plan, sans doublon, couverts additionnés, accompagnements après', () => {
    const plan = {
      meals: [
        { day: 0, slot: 'diner', recipeId: 'r1', persons: 2 },
        { day: 1, slot: 'diner', recipeId: 'r2', persons: 3, sideId: 's1' },
        { day: 2, slot: 'diner', recipeId: 'r1', persons: 4 },
        { day: 3, slot: 'diner', recipeId: 'r3', persons: 2, leftoverOf: 'x' },
      ],
    };
    expect(planRecipes(plan, {})).toEqual([
      { recipeId: 'r1', persons: 6 },
      { recipeId: 'r2', persons: 3 },
      { recipeId: 's1', persons: 3 },
    ]);
  });
  test('plan vide', () => {
    expect(planRecipes(null, {})).toEqual([]);
  });
});

describe('groupByRecipe', () => {
  const lines = [
    { key: 'oignon', usedIn: ['r2', 'r1'] },
    { key: 'riz', usedIn: ['r2'] },
    { key: 'sel', usedIn: ['r1'] },
    { key: 'perdu', usedIn: ['zz'] },
  ];
  test('une ligne sous la première recette du plan qui l utilise', () => {
    const g = groupByRecipe(lines, [
      { recipeId: 'r1', persons: 2 },
      { recipeId: 'r2', persons: 4 },
      { recipeId: 'r9' },
    ]);
    expect(g.map((x) => [x.recipeId, x.lines.map((l) => l.key)])).toEqual([
      ['r1', ['oignon', 'sel']],
      ['r2', ['riz']],
      [null, ['perdu']],
    ]);
    expect(g[1].persons).toBe(4);
  });
  test('identifiants seuls acceptés, entrées invalides ignorées', () => {
    const g = groupByRecipe([null, { key: 'riz', usedIn: ['r2'] }], ['r2']);
    expect(g).toEqual([{ recipeId: 'r2', persons: 0, lines: [{ key: 'riz', usedIn: ['r2'] }] }]);
  });
});

describe('basiques et petites quantités', () => {
  test('la fiche décide quand elle le dit', () => {
    expect(isBasicLine({ key: 'huile-olive' }, { pantry: true })).toBe(true);
    expect(isBasicLine({ key: 'sel' }, { pantry: false })).toBe(false);
    expect(isBasicLine({ key: 'carotte' }, { pantry: false })).toBe(false);
  });
  test('repli sur la clé sans fiche', () => {
    expect(isBasicLine({ key: 'vinaigre-xeres' }, null)).toBe(true);
    expect(isBasicLine({ key: 'bouquet-garni' }, null)).toBe(true);
    expect(isBasicLine({ key: 'moutarde|u' }, null)).toBe(true);
    expect(isBasicLine({ key: 'selle-agneau' }, null)).toBe(false);
    expect(isBasicLine({ key: 'tomate' }, null)).toBe(false);
  });
  test('petites quantités', () => {
    expect(isSmallQty({ key: 'beurre', qty: 20, unit: 'g' }, { pantry: false })).toBe(true);
    expect(isSmallQty({ key: 'beurre', qty: 250, unit: 'g' }, { pantry: false })).toBe(false);
    expect(isSmallQty({ key: 'oeuf', qty: 2, unit: 'u' }, { pantry: false })).toBe(false);
    expect(isSmallQty({ key: 'cumin', qty: 500, unit: 'g' }, { pantry: true })).toBe(true);
    expect(isSmallQty({ key: 'x', noQty: true, qty: 0, unit: 'g' }, null)).toBe(false);
  });
});

describe('productFormat', () => {
  test('poids, volumes, pièces, lots', () => {
    expect(productFormat('Carottes 1 kg')).toEqual({ amt: 1000, fam: 'g', label: '1 kg' });
    expect(productFormat('Farine T55 500g')).toEqual({ amt: 500, fam: 'g', label: '500g' });
    expect(productFormat('Lait demi-écrémé 1,5 L')).toEqual({
      amt: 1500,
      fam: 'ml',
      label: '1,5 L',
    });
    expect(productFormat('Crème 20 cl')).toEqual({ amt: 200, fam: 'ml', label: '20 cl' });
    expect(productFormat('Lot de 6 oeufs')).toEqual({ amt: 6, fam: 'u', label: 'Lot de 6' });
    expect(productFormat('Yaourt 4 x 125 g')).toEqual({ amt: 500, fam: 'g', label: '125 g' });
  });
  test('rien de lisible', () => {
    expect(productFormat('Tomates anciennes')).toBeNull();
    expect(productFormat('')).toBeNull();
  });
});

describe('defaultQty', () => {
  test('besoin divisé par le format, borné', () => {
    expect(defaultQty({ qty: 1200, unit: 'g', packs: 1 }, { name: 'Farine 500 g' })).toBe(3);
    expect(defaultQty({ qty: 50000, unit: 'g', packs: 1 }, { name: 'Farine 500 g' })).toBe(12);
  });
  test('format absent ou autre unité : paquets de la ligne', () => {
    expect(defaultQty({ qty: 3, unit: 'u', packs: 2 }, { name: 'Citrons' })).toBe(2);
    expect(defaultQty({ qty: 300, unit: 'g', packs: 0 }, { name: 'Lait 1 L' })).toBe(1);
  });
});

describe('sortOffers et chooseProducts', () => {
  const line = { key: 'farine', qty: 1000, unit: 'g', packs: 1 };
  const small = offer(shopA, 10, 'Farine 250 g', 1.0);
  const big = offer(shopB, 20, 'Farine 1 kg', 2.5, { image: 'x.jpg', promo: true, basePrice: 3 });
  test('le moins cher : prix du produit', () => {
    expect(sortOffers([big, small], line, 'cheap').map(offerId)).toEqual(['1|10', '2|20']);
  });
  test('meilleur rapport : coût pour couvrir le besoin', () => {
    // 4 x 1,00 = 4,00 contre 1 x 2,50
    expect(sortOffers([small, big], line, 'value').map(offerId)).toEqual(['2|20', '1|10']);
  });
  test('offres sans prix écartées, entrée intacte', () => {
    const input = [small, offer(shopB, 3, 'Farine', 0)];
    expect(sortOffers(input, line, 'cheap')).toHaveLength(1);
    expect(input).toHaveLength(2);
  });
  test('choix par défaut, puis choix de l utilisateur', () => {
    const byKey = { farine: { offers: [small, big] } };
    const c = chooseProducts([line, { key: 'autre' }], byKey, 'cheap');
    expect(Object.keys(c)).toEqual(['farine']);
    expect(offerId(c.farine.offer)).toBe('1|10');
    expect(c.farine.qty).toBe(4);
    expect(c.farine.others).toBe(1);
    const c2 = chooseProducts([line], byKey, 'cheap', { farine: { id: '2|20', qty: 2 } });
    expect(offerId(c2.farine.offer)).toBe('2|20');
    expect(c2.farine.qty).toBe(2);
    const c3 = chooseProducts([line], byKey, 'cheap', { farine: { id: 'disparu' } });
    expect(offerId(c3.farine.offer)).toBe('1|10');
  });
  test('totaux, économie sur prix barré, articles du panier', () => {
    const byKey = { farine: { offers: [small, big] } };
    const c = chooseProducts([line], byKey, 'value', { farine: { qty: 2 } });
    expect(basketTotals(c)).toEqual({ total: 5, savings: 1, count: 2 });
    expect(basketTotals({ farine: { ...c.farine, qty: 0 } })).toEqual({
      total: 0,
      savings: 0,
      count: 0,
    });
    const items = cartItemsOf(c);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      name: 'Farine 1 kg',
      qty: 2,
      price: 2.5,
      shop: 'Épicerie B',
      productId: 20,
      companyId: 2,
      category: 'product_purchase',
    });
    expect(cartItemsOf(c, ['autre'])).toEqual([]);
  });
});
