// Retrait : seules les lignes affichées partent dans la commande, à la quantité
// affichée ; le montant montré avant le paiement est celui que la carte débitera.
import {
  regrouperArticles, corpsAjout, controlerAjout, corpsCommande, controlerCommande, articlesDeLaBoutique, separerCategories,
} from '../lib/commandeRetrait';

const pain = { name: 'Pain', productId: 5, companyId: 9, qty: 2, price: 1.5 };
const ligne = (o) => ({ id: 1, product_id: 5, company_id: 9, order_type: 'Click and Collect', quantity: 2, selected_customizations: [], ...o });

describe('controlerAjout', () => {
  test('rend la ligne du serveur du produit affiché, pas les restes du panier', () => {
    const rep = { status: true, cart_items: [
      ligne({ id: 40, product_id: 77 }), ligne({ id: 41, order_type: 'Delivery' }), ligne({ id: 42, company_id: 3 }), ligne({ id: 43 }),
    ] };
    expect(controlerAjout(rep, pain)).toEqual({ id: 43 });
  });
  test('la déclinaison et la composition désignent la bonne ligne', () => {
    const v = (id, title) => ({ __variant: true, id, title });
    const rep = { cart_items: [
      ligne({ id: 1, selected_customizations: [v('a', 'S')] }),
      ligne({ id: 2, selected_customizations: JSON.stringify([v('b', 'M')]) }),
      ligne({ id: 3, selected_customizations: [v('b', 'M'), { groupId: 4, optionIds: [1] }] }),
    ] };
    expect(controlerAjout(rep, { ...pain, variant: { id: 'b', title: 'M' } })).toEqual({ id: 2 });
    expect(controlerAjout(rep, { ...pain, variant: { id: 'z', title: 'XL' } })).toEqual({ introuvable: true });
  });
  test('fiche à option unique : la déclinaison posée d office est acceptée', () => {
    const rep = { cart_items: [ligne({ id: 8, selected_customizations: [{ __variant: true, id: 'u', title: 'Unique' }] })] };
    expect(controlerAjout(rep, pain)).toEqual({ id: 8 });
  });
  test('quantité réduite au stock : signalée, jamais commandée en silence', () => {
    expect(controlerAjout({ cart_items: [ligne({ quantity: 1 })] }, pain)).toEqual({ disponible: 1 });
    expect(controlerAjout({ ajustee: true, quantite_retenue: 1, cart_items: [] }, pain)).toEqual({ disponible: 1 });
  });
  test('retrait fermé : la ligne passée en livraison par le serveur est reconnue', () => {
    const fermee = ligne({ id: 50, order_type: 'Delivery' });
    expect(controlerAjout({ status: true, cart_items: [fermee] }, pain)).toEqual({ retraitFerme: true });
    expect(controlerAjout({ status: true, ajustee: true, quantite_retenue: 1, cart_items: [{ ...fermee, quantity: 1 }] }, pain)).toEqual({ retraitFerme: true });
    expect(controlerAjout({ status: true, cart_items: [{ ...fermee, product_id: 77 }] }, pain)).toEqual({ introuvable: true });
    expect(controlerAjout({ status: true, cart_items: [fermee] }, pain, 3)).toEqual({ id: 50 });
  });
  test('quantité plus grande que l affichée ou réponse illisible : introuvable', () => {
    expect(controlerAjout({ cart_items: [ligne({ quantity: 5 })] }, pain)).toEqual({ introuvable: true });
    [null, {}, { cart_items: 'x' }, { cart_items: [null] }].forEach((r) => expect(controlerAjout(r, pain)).toEqual({ introuvable: true }));
  });
});

test('corps envoyés : quantité affichée, sans supplément, et les seules lignes choisies', () => {
  expect(corpsAjout({ ...pain, variant: { id: 3, title: 'M' } })).toEqual({
    product_id: 5, company_id: 9, quantity: 2, order_type_key: 2, selected_customizations: [], selected_variant: { id: '3', title: 'M' },
  });
  expect(corpsCommande([4, 4, 7], { coupon_code: 'A' })).toEqual({ coupon_code: 'A', cart_ids: [4, 7], order_type_key: 2 });
});

test('deux lignes locales du même article : une seule ligne serveur à la somme affichée', () => {
  expect(regrouperArticles([pain, { ...pain, qty: 1 }, { ...pain, variant: { id: 'a', title: 'S' } }]).map((i) => i.qty)).toEqual([3, 2]);
});

describe('controlerCommande', () => {
  const detail = (o) => ({ status: true, data: { is_paid: false, items: [{ product_id: 5, quantity: 2, unit_price: 1.5 }], pricing: { amount_due: 3.2 }, ...o } });
  test('conforme : montant exact du serveur', () => {
    expect(controlerCommande(detail(), [pain])).toEqual({ lue: true, payee: false, conforme: true, montant: 3.2 });
  });
  test('article en trop, manquant ou autre quantité : non conforme', () => {
    const f = (items) => controlerCommande(detail({ items }), [pain]).conforme;
    expect(f([{ product_id: 5, quantity: 3 }])).toBe(false);
    expect(f([{ product_id: 6, quantity: 2, unit_price: 1 }])).toBe(false);
    expect(f([{ product_id: 5, quantity: 2 }, { product_id: 6, quantity: 1, unit_price: 4 }])).toBe(false);
    expect(f([{ product_id: 5, quantity: 2 }, { product_id: 6, quantity: 1, unit_price: 0 }])).toBe(true);
  });
  test('détail illisible : non lu, jamais un faux écart', () => {
    [null, {}, { status: false }, detail({ items: [] })].forEach((d) => expect(controlerCommande(d, [pain]).lue).toBe(false));
  });
});

test('articlesDeLaBoutique : les articles cochés de la commande en attente', () => {
  expect(articlesDeLaBoutique([pain, { ...pain, companyId: 2 }], { companyId: '9' })).toEqual([pain]);
  expect(articlesDeLaBoutique([{ ...pain, shop: 'A' }, { ...pain, shop: 'B' }], { shopName: 'B' })).toEqual([{ ...pain, shop: 'B' }]);
  expect(articlesDeLaBoutique([pain], {})).toEqual([]);
});

describe('separerCategories', () => {
  const ids = { product_purchase: 1, food_drink: 2 };
  test('un article sans catégorie suit celle de sa boutique', () => {
    expect(separerCategories([{ name: 'a' }, { name: 'b', category: 'food_drink' }], ids)).toEqual({ categoryId: 2 });
    expect(separerCategories([{ name: 'a' }], ids)).toEqual({ categoryId: 1 });
  });
  test('deux catégories : refus nommant les articles, le serveur en oublierait', () => {
    expect(separerCategories([{ name: 'a', category: 'product_purchase' }, { name: 'b', category: 'food_drink' }], ids)).toEqual({ aSeparer: ['b'] });
  });
  test('catégorie inconnue', () => {
    expect(separerCategories([{ name: 'a', category: 'zzz' }], ids)).toEqual({ categoryId: null });
  });
});
