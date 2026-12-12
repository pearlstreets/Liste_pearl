import {
  cleBoutique,
  selectionCochee,
  resumeSelection,
  modesConnus,
  filtrerBoutiques,
  resumePanier,
  libelleNet,
} from '../screens/shop/logiqueAcheter';

describe('cleBoutique', () => {
  it('id réel d abord, sinon nom, jamais la position', () => {
    expect(cleBoutique({ shopId: 7, name: 'A' })).toBe('id:7');
    expect(cleBoutique({ id: 3, name: 'A' })).toBe('id:3');
    expect(cleBoutique({ name: 'Épicerie' })).toBe('nom:Épicerie');
    expect(cleBoutique(null)).toBe('');
    expect(cleBoutique({})).toBe('');
  });
});

describe('selectionCochee', () => {
  const items = [
    { id: 1, shopKey: 'id:1', price: 2, qty: 2, shop: 'A' },
    { id: 2, shopKey: 'id:1', price: 1, qty: 1, shop: 'A', checked: false },
    { id: 3, shopKey: 'id:2', price: 5, shop: 'B' },
    null,
  ];
  it('boutique cochée ET produit non décoché', () => {
    expect(selectionCochee(items, { 'id:1': true }).map((x) => x.id)).toEqual([1]);
    expect(selectionCochee(items, { 'id:1': true, 'id:2': true }).map((x) => x.id)).toEqual([1, 3]);
    expect(selectionCochee(items, {})).toEqual([]);
    expect(selectionCochee(null, null)).toEqual([]);
  });
});

describe('resumeSelection', () => {
  it('boutiques, articles, total ; valeurs illisibles ignorées', () => {
    expect(resumeSelection([
      { shop: 'A', price: 2, qty: 2 },
      { shop: 'B', price: '1.5' },
      { shop: 'A', price: 'x', qty: 1 },
    ])).toEqual({ boutiques: 2, articles: 4, total: 5.5 });
    expect(resumeSelection(undefined)).toEqual({ boutiques: 0, articles: 0, total: 0 });
  });
});

describe('modesConnus', () => {
  it('une puce seulement si la donnée existe', () => {
    expect(modesConnus({})).toEqual({ collect: false, delivery: false });
    expect(modesConnus({ 1: { retraitPossible: null, livraisonPossible: null } })).toEqual({ collect: false, delivery: false });
    expect(modesConnus({ 1: { retraitPossible: true, livraisonPossible: null }, 2: null })).toEqual({ collect: true, delivery: false });
    expect(modesConnus({ 1: { retraitPossible: false, livraisonPossible: false } })).toEqual({ collect: true, delivery: true });
  });
});

describe('filtrerBoutiques', () => {
  const shops = [
    { id: 1, name: 'Alpha', address: 'Rue du Lac', products: [{ name: 'Lessive' }] },
    { id: 2, name: 'Bravo', address: '', products: [] },
    { id: 3, name: 'Charlie', address: '', products: [{ name: 'Pain' }] },
  ];
  it('favoris en tête, ordre d origine gardé', () => {
    expect(filtrerBoutiques(shops, { favShops: ['Charlie'] }).map((s) => s.id)).toEqual([3, 1, 2]);
  });
  it('recherche nom, adresse, produits', () => {
    expect(filtrerBoutiques(shops, { recherche: 'lac' }).map((s) => s.id)).toEqual([1]);
    expect(filtrerBoutiques(shops, { recherche: 'PAIN' }).map((s) => s.id)).toEqual([3]);
  });
  it('favoris seuls', () => {
    expect(filtrerBoutiques(shops, { favorisSeuls: true, favShops: ['Bravo'] }).map((s) => s.id)).toEqual([2]);
  });
  it('mode : seule une boutique qui refuse est retirée, l inconnue reste', () => {
    const infos = { 1: { retraitPossible: false, livraisonPossible: true }, 2: { retraitPossible: true, livraisonPossible: false } };
    expect(filtrerBoutiques(shops, { mode: 'collect', infos }).map((s) => s.id)).toEqual([2, 3]);
    expect(filtrerBoutiques(shops, { mode: 'delivery', infos }).map((s) => s.id)).toEqual([1, 3]);
  });
  it('données absentes ou abîmées', () => {
    expect(filtrerBoutiques(null)).toEqual([]);
    expect(filtrerBoutiques([null, { id: 9, name: 'X' }]).map((s) => s.id)).toEqual([9]);
  });
});

describe('resumePanier', () => {
  it('lit KEY_CART brut ou déjà lu, jamais d erreur', () => {
    expect(resumePanier(JSON.stringify([{ qty: 2, price: 3 }, { price: 1 }]))).toEqual({ nb: 3, total: 7 });
    expect(resumePanier([{ qty: 'x', price: 'y' }, null, 4])).toEqual({ nb: 1, total: 0 });
    expect(resumePanier('{abîmé')).toEqual({ nb: 0, total: 0 });
    expect(resumePanier(null)).toEqual({ nb: 0, total: 0 });
  });
});

describe('libelleNet', () => {
  it('retire « : » et « • », jamais d erreur sur une clé absente', () => {
    expect(libelleNet('Proposition : ')).toBe('Proposition');
    expect(libelleNet(' • Boutiques : ', 'Boutiques')).toBe('Boutiques');
    expect(libelleNet(undefined, 'Total')).toBe('Total');
    expect(libelleNet(null)).toBe('');
  });
});
