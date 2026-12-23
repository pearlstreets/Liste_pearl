// Panier commun avec Pearl Streets : règles (lib/panierCommun.js) et échanges (lib/panierServeur.js)
// devant un faux serveur qui suit le contrat de cart/add et my-carts. Aucun appel réel.
import fs from 'fs';
import path from 'path';

const mockStore = {};
const mockS = { compte: '7', lignes: [], suivant: 100, envois: [], panne: null, refus: null, majeurs: [], pendant: null, commandes: {} };
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (k in mockStore ? mockStore[k] : null)),
  setItem: jest.fn(async (k, v) => { mockStore[k] = v; }),
}));
jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: jest.fn() } }));
jest.mock('../services/api', () => ({ getTokens: jest.fn(async () => (mockS.compte ? { access: 'x' } : null)) }));
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => (mockS.compte ? JSON.stringify({ id: mockS.compte }) : null)) }));
jest.mock('../services/orders', () => ({ getDetailCommandeServeur: jest.fn(async (id) => mockS.commandes[id]) }));
jest.mock('../services/payment', () => ({
  getMyCartsApi: jest.fn(async () => {
    if (mockS.panne === 'lecture') return { status: false, statusCode: 500 };
    const groupes = {};
    mockS.lignes.forEach((l) => {
      const k = `${l.company}|${l.cat}`;
      (groupes[k] = groupes[k] || { company: { company_id: l.company, store_id: l.company * 10, company_name: `Boutique ${l.company}` }, category_id: l.cat, category_slug: l.cat === 1 ? 'product_purchase' : 'food_drink', order_type_key: l.mode || 2, total_price: 0, items: [] }).items.push({
        id: l.id, quantity: l.qty, supplements_total: l.sup || 0, selected_customizations: l.choix || [], date: null, time_slot: null, epuise: !!l.epuise,
        stock_max: l.stock, product: { id: l.product, product_name: `Produit ${l.product}`, price: l.prix || 2 },
      });
    });
    return { status: true, data: Object.values(groupes) };
  }),
  addToCartApi: jest.fn(async (c) => {
    mockS.envois.push(c);
    if (mockS.pendant) { const geste = mockS.pendant; mockS.pendant = null; await geste(); }
    if (mockS.majeurs.includes(c.product_id)) return { status: false, statusCode: 403, message: 'adults', code: 'adult_only' };
    if (mockS.panne === '401') return { status: false, statusCode: 401, message: 'token' };
    if (mockS.panne === '500') return { status: false, statusCode: 500, reason: 'x' };
    if (mockS.panne === 'reseau') throw new Error('network');
    if (mockS.refus) return { status: false, statusCode: 200, reason: mockS.refus };
    let l = c.cart_id != null ? mockS.lignes.find((x) => x.id === c.cart_id) : mockS.lignes.find((x) => x.product === c.product_id && !x.choix);
    if (c.cart_id != null && !l) return { status: false, reason: 'ligne_panier_introuvable' };
    if (!l) { l = { id: (mockS.suivant += 1), company: c.company_id, cat: 1, product: c.product_id, qty: 0 }; mockS.lignes.push(l); }
    l.qty = c.quantity;
    if (l.qty === 0) mockS.lignes = mockS.lignes.filter((x) => x !== l);
    if (mockS.panne === 'coupure') { mockS.panne = null; throw new Error('réponse perdue'); }
    return { status: true, statusCode: 200 };
  }),
}));

import {
  modifierPanier, synchroniser, verifierAvantPaiement, verifierCourse, reverifierPrix, reserverPourCommande, libererCommandes, retirerPayees, annoncerCommande,
} from '../lib/panierServeur';
import { grouperPourCommande, blocage, lignesDuCompte, lectureReponse, comparerAvantPaiement, lignesVues } from '../lib/panierCommun';
import { creerCommandes } from '../lib/tunnelRetrait';
import { ajouterAuPanier, separerDoublons, memeArticle, champsCommande } from '../lib/panier';
import { selectionConservee, changerQuantite, retirerArticle } from '../screens/cart/parcours/logique';

const art = (productId, qty = 1, o = {}) => ({ name: `Produit ${productId}`, shop: 'Boutique 9', productId, companyId: 9, category: 'product_purchase', qty, price: 2, ...o });
const panier = () => JSON.parse(mockStore.KEY_CART || '[]');
const file = () => JSON.parse(mockStore.SG_ITEMS__PANIER_FILE || '[]');
const ajouter = (...a) => modifierPanier((p) => ajouterAuPanier(p, a));
const srv = (id, product, qty, o = {}) => ({ id, company: 9, cat: 1, product, qty, ...o });

beforeEach(() => {
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  Object.assign(mockS, { compte: '7', lignes: [], suivant: 100, envois: [], panne: null, refus: null, majeurs: [], pendant: null, commandes: {} });
});

describe('sans compte', () => {
  test('le panier local marche comme avant, rien n’est envoyé', async () => {
    mockS.compte = null;
    await ajouter(art(1, 2));
    await ajouter(art(1, 1), art(2));
    expect(panier()).toEqual([art(1, 3), art(2)]);
    expect((await synchroniser()).ok).toBe(false);
    expect(mockS.envois).toEqual([]);
    expect(mockStore.KEY_CART_OWNER).toBeUndefined();
  });
  test('panier illisible : jamais écrasé, sauf avec un secours', async () => {
    mockS.compte = null;
    mockStore.KEY_CART = '{cassé';
    await expect(ajouter(art(1))).rejects.toThrow();
    expect(mockStore.KEY_CART).toBe('{cassé');
    await modifierPanier((p) => ajouterAuPanier(p, [art(1)]), { secours: [] });
    expect(panier()).toHaveLength(1);
  });
});

describe('première réconciliation', () => {
  test('présent : quantité du compte ; absent : versé ; deux fois de suite, rien ne change', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1, 5), art(2, 3)]);
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    expect(panier().map((x) => [x.productId, x.qty, x.cartId])).toEqual([[1, 2, 11], [2, 3, 101]]);
    expect(mockS.envois).toHaveLength(1);
    expect(mockS.envois[0]).toMatchObject({ product_id: 2, quantity: 3, action: 'set', order_type_key: 2 });
    const avant = mockStore.KEY_CART;
    await synchroniser({ reessayer: true });
    expect(mockStore.KEY_CART).toBe(avant);
    expect(mockS.envois).toHaveLength(1);
  });
  test('coupure au milieu puis reprise : chaque article une seule fois', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1, 2), art(2, 3)]);
    mockS.panne = 'coupure';
    expect((await synchroniser()).ok).toBe(false);
    expect(panier()).toHaveLength(2);
    await synchroniser();
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 2], [2, 3]]);
    expect(panier().every((x) => x.cartId != null)).toBe(true);
  });
  test('refusé : reste au panier, décoché, avec sa raison ; proposé de nouveau plus tard', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1)]);
    mockS.refus = 'shop_on_vacation';
    await synchroniser();
    expect(panier()[0]).toMatchObject({ productId: 1, bloque: 'boutique' });
    expect(selectionConservee([art(1)], { 0: true }, panier())).toEqual({ 0: false });
    mockS.refus = null;
    await synchroniser();
    expect(mockS.lignes).toHaveLength(0);
    await synchroniser({ reessayer: true });
    expect(panier()[0].cartId).toBe(101);
    expect(panier()[0].bloque).toBeUndefined();
  });
  test('lignes venues d’ailleurs : décochées', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1)]);
    mockS.lignes = [srv(12, 8, 1)];
    await synchroniser();
    const p = panier();
    expect(p.map((x) => x.productId)).toEqual([1, 8]);
    expect(selectionConservee([art(1)], { 0: true }, p)).toEqual({ 0: true, 1: false });
  });
});

describe('file hors ligne', () => {
  test('gestes gardés, puis rejoués une seule fois', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    mockS.panne = 'reseau';
    await modifierPanier((p) => changerQuantite(p, p[0], 1));
    await modifierPanier((p) => changerQuantite(p, p[0], 1));
    await ajouter(art(2));
    await synchroniser();
    expect(panier().map((x) => x.qty)).toEqual([4, 1]);
    expect(file().length).toBe(2);
    mockS.panne = null;
    await synchroniser();
    await synchroniser();
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 4], [2, 1]]);
    expect(file()).toEqual([]);
    expect(panier().map((x) => x.qty)).toEqual([4, 1]);
  });
  test('réponse perdue : la relecture évite de refaire le geste', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    mockS.panne = 'coupure';
    await modifierPanier((p) => changerQuantite(p, p[0], 1));
    await synchroniser();
    await synchroniser();
    expect(mockS.lignes[0].qty).toBe(3);
    expect(mockS.envois).toHaveLength(1);
    expect(panier()[0].qty).toBe(3);
  });
  test.each(['401', '500'])('réponse %s : ni la copie ni la file ne bougent', async (panne) => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    mockS.panne = panne;
    await modifierPanier((p) => changerQuantite(p, p[0], 1));
    await synchroniser();
    expect(panier()[0]).toMatchObject({ cartId: 11, qty: 3 });
    expect(file()).toHaveLength(1);
  });
  test('lecture en échec : le panier reste intact', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    const avant = mockStore.KEY_CART;
    mockS.panne = 'lecture';
    expect((await synchroniser()).ok).toBe(false);
    expect(mockStore.KEY_CART).toBe(avant);
    expect(lignesDuCompte({ status: false, statusCode: 500, data: [] })).toBeNull();
    expect(lectureReponse({ status: false, statusCode: 401 })).toBe('panne');
  });
  test('ligne disparue ailleurs : jamais recréée', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    mockS.panne = 'reseau';
    await modifierPanier((p) => changerQuantite(p, p[0], 1));
    await synchroniser();
    mockS.panne = null;
    mockS.lignes = [];
    const avant = mockS.envois.length;
    await synchroniser();
    expect(mockS.lignes).toEqual([]);
    expect(mockS.envois).toHaveLength(avant);
    expect(panier()).toEqual([]);
    expect(file()).toEqual([]);
  });
  test('retrait ici : la ligne part du compte', async () => {
    mockS.lignes = [srv(11, 1, 2), srv(12, 2, 1)];
    await synchroniser();
    await modifierPanier((p) => retirerArticle(p, p[0]));
    await synchroniser();
    expect(mockS.lignes.map((l) => l.id)).toEqual([12]);
    expect(panier().map((x) => x.cartId)).toEqual([12]);
  });
});

describe('refus définitif, gestes pendant un envoi', () => {
  const produits = () => mockS.lignes.map((l) => [l.product, l.qty]);
  const affiches = () => panier().map((x) => [x.productId, x.qty]);

  test('403 qui donne sa raison : refus de l’article ; 403 nu ou de session : panne', () => {
    expect(lectureReponse({ status: false, statusCode: 403, code: 'adult_only' })).toBe('refus');
    expect(lectureReponse({ status: false, statusCode: 403, reason: 'invite_table_hors_table' })).toBe('refus');
    expect(lectureReponse({ status: false, statusCode: 403 })).toBe('panne');
    expect(lectureReponse({ status: false, statusCode: 403, reason: 'no_shopper_account' })).toBe('panne');
    expect(lectureReponse({ status: false, statusCode: 401, code: 'token_not_valid' })).toBe('panne');
    expect(lectureReponse({ status: false, statusCode: 429, code: 'throttled' })).toBe('panne');
  });
  test('article réservé aux majeurs : montré indisponible, les suivants partent et se paient', async () => {
    mockS.majeurs = [1];
    await ajouter(art(1));
    await ajouter(art(2));
    await synchroniser();
    expect(produits()).toEqual([[2, 1]]);
    expect(file()).toEqual([]);
    expect(panier().find((x) => x.productId === 1)).toMatchObject({ bloque: 'indisponible' });
    expect(await verifierAvantPaiement(panier().filter((x) => !x.bloque))).toMatchObject({ ok: true });
    await modifierPanier((p) => retirerArticle(p, p.find((x) => x.productId === 1)));
    await synchroniser();
    expect(affiches()).toEqual([[2, 1]]);
  });
  test('même refus au premier versement : les autres articles sont versés', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1), art(2), art(3)]);
    mockS.majeurs = [1];
    expect(await synchroniser({ reessayer: true })).toMatchObject({ ok: true, complet: true });
    expect(produits()).toEqual([[2, 1], [3, 1]]);
    expect(mockS.envois).toHaveLength(3);
    expect(panier()[0]).toMatchObject({ productId: 1, bloque: 'indisponible', refuse: true });
  });
  test('article retiré pendant le versement d’un autre : jamais envoyé', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1), art(2)]);
    mockS.pendant = () => modifierPanier((p) => p.filter((x) => x.productId !== 2));
    await synchroniser();
    expect(mockS.envois.map((c) => c.product_id)).toEqual([1]);
    expect(affiches()).toEqual([[1, 1]]);
  });
  test('quantité changée pendant le versement d’un autre : la nouvelle part', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1), art(2)]);
    mockS.pendant = () => modifierPanier((p) => changerQuantite(p, p[1], 3));
    await synchroniser();
    expect(produits()).toEqual([[1, 1], [2, 4]]);
    expect(affiches()).toEqual([[1, 1], [2, 4]]);
  });
  test('article changé ou retiré pendant son propre versement : le geste suit', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1)]);
    mockS.pendant = () => modifierPanier((p) => changerQuantite(p, p[0], 2));
    await synchroniser();
    await synchroniser();
    expect(produits()).toEqual([[1, 3]]);
    mockStore.KEY_CART = JSON.stringify([...panier(), art(2)]);
    mockS.pendant = () => modifierPanier((p) => p.filter((x) => x.productId !== 2));
    await synchroniser();
    await synchroniser();
    expect(produits()).toEqual([[1, 3]]);
    expect(affiches()).toEqual([[1, 3]]);
  });
  test('versement à la réponse perdue, puis panier vidé : l’article ne revient pas', async () => {
    mockStore.KEY_CART = JSON.stringify([art(1)]);
    mockS.panne = 'coupure';
    expect((await synchroniser()).ok).toBe(false);
    expect(produits()).toEqual([[1, 1]]);
    await modifierPanier(() => []);
    await synchroniser();
    expect(produits()).toEqual([]);
    expect(affiches()).toEqual([]);
    expect(file()).toEqual([]);
  });
  test('retrait fait à n’importe quel moment de l’envoi d’un « + 1 » : jamais perdu', async () => {
    const { getTokens } = require('../services/api');
    for (let rang = 1; rang <= 8; rang += 1) {
      Object.keys(mockStore).forEach((k) => delete mockStore[k]);
      Object.assign(mockS, { lignes: [srv(11, 1, 1)], envois: [], panne: null });
      await synchroniser();
      mockS.panne = 'reseau';
      await modifierPanier((p) => changerQuantite(p, p[0], 1));
      await synchroniser();
      mockS.panne = null;
      let appels = 0;
      let geste = null;
      getTokens.mockImplementation(async () => {
        appels += 1;
        if (appels === rang) geste = modifierPanier((p) => p.filter((x) => x.productId !== 1));
        return { access: 'x' };
      });
      await synchroniser();
      getTokens.mockImplementation(async () => (mockS.compte ? { access: 'x' } : null));
      await geste;
      if (geste) await synchroniser();
      expect([rang, produits(), affiches()]).toEqual(geste ? [rang, [], []] : [rang, [[1, 2]], [[1, 2]]]);
    }
  });
});

describe('changement de compte', () => {
  test('rien du compte précédent n’est envoyé au suivant', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    mockS.panne = 'reseau';
    await ajouter(art(2));
    await synchroniser();
    Object.assign(mockS, { compte: '8', lignes: [], panne: null, envois: [] });
    await synchroniser({ reessayer: true });
    expect(mockS.envois).toEqual([]);
    expect(mockS.lignes).toEqual([]);
    expect(panier()).toEqual([]);
    expect(file()).toEqual([]);
    expect(mockStore.KEY_CART_OWNER).toBe('8');
  });
});

describe('avant de payer', () => {
  test('identique : les lignes du compte ; écart, panne ou file pleine : aucun paiement', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    const affiches = panier();
    expect(await verifierAvantPaiement(affiches)).toMatchObject({ ok: true, articles: [{ cartId: 11, qty: 2 }] });
    mockS.lignes[0].prix = 3;
    expect(await verifierAvantPaiement(affiches)).toEqual({ ok: false, cause: 'change' });
    mockS.lignes[0].prix = 2;
    mockS.lignes[0].qty = 1;
    expect(await verifierAvantPaiement(affiches)).toEqual({ ok: false, cause: 'change' });
    mockS.panne = 'lecture';
    expect(await verifierAvantPaiement(affiches)).toEqual({ ok: false, cause: 'reseau' });
  });
  test('épuisé, composition, créneau ou total du groupe changés : écart', () => {
    const l = { cartId: 1, productId: 1, companyId: 9, qty: 1, price: 2, composition: '', date: null, creneau: '', orderTypeKey: 2, sigGroupe: '1:1', totalGroupe: 2 };
    expect(comparerAvantPaiement([l], [l]).ecart).toBe(false);
    [{ bloque: 'epuise' }, { composition: '[1]' }, { date: '2026-12-24' }, { creneau: '10:00' }, { orderTypeKey: 3 }, { totalGroupe: 5 }, { productId: 2 }]
      .forEach((o) => expect(comparerAvantPaiement([l], [{ ...l, ...o }]).ecart).toBe(true));
  });
  test('mode refusé par la boutique après la pose du retrait : aucune commande', async () => {
    mockS.lignes = [srv(11, 1, 2, { mode: 3 })];
    await synchroniser();
    expect(await reverifierPrix(panier())).toMatchObject({ ok: false, cause: 'retrait' });
  });
  test('prix = produit + suppléments par unité', () => {
    const [l] = lignesDuCompte({ status: true, data: [{ company: { company_id: 9 }, order_type_key: 2, category_slug: 'food_drink', items: [{ id: 1, quantity: 2, supplements_total: 3, selected_customizations: [{ name: 'Sauce', options: [{ name: 'Curry' }] }], product: { id: 4, price: '10.00' } }] }] });
    expect(l.price).toBe(11.5);
    expect(blocage(l, 'collect')).toBeNull();
    expect(blocage(l, 'delivery')).toBe('livraison');
  });
  test.each([1, 4, 5, 6, null])('mode %s : montré, à commander dans Pearl Streets', (mode) => {
    const [l] = lignesDuCompte({ status: true, data: [{ company: { company_id: 9 }, order_type_key: mode, category_slug: 'product_purchase', items: [{ id: 1, quantity: 1, product: { id: 4, price: 1 } }] }] });
    expect(blocage(l, 'collect')).toBe('ailleurs');
  });
});

describe('commande', () => {
  test('deux catégories d’une même société : deux commandes, chacune avec ses lignes et ses quantités', async () => {
    mockS.lignes = [srv(11, 1, 2), srv(12, 2, 1, { cat: 2 })];
    await synchroniser();
    const groupes = grouperPourCommande(panier()).map((g) => ({ ...g, corps: {} }));
    const creer = jest.fn(async (_c, cat) => ({ status: true, order_id: `C${cat}` }));
    const ajouterServeur = jest.fn();
    const r = await creerCommandes({ groupes, cle: 2 }, { ajouter: ajouterServeur, creer, lireDetail: async () => null, annoncer: annoncerCommande, reserver: reserverPourCommande });
    expect(r.erreur).toBeNull();
    expect(ajouterServeur).not.toHaveBeenCalled();
    expect(creer.mock.calls.map((c) => [c[0], c[1], c[2].cart_ids, c[2].expected_quantities, c[2].order_type_key]))
      .toEqual([[9, 1, [11], { 11: 2 }, 2], [9, 2, [12], { 12: 1 }, 2]]);
    expect(panier().map((x) => [x.commande, x.ligneAvant, x.cartId])).toEqual([['C1', 11, undefined], ['C2', 12, undefined]]);
  });
  test('panier changé côté serveur : arrêt net, un seul essai', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    const creer = jest.fn(async () => ({ status: false, statusCode: 409, reason: 'cart_changed' }));
    const r = await creerCommandes({ groupes: grouperPourCommande(panier()).map((g) => ({ ...g, corps: {} })), cle: 2 }, { creer, lireDetail: jest.fn(), annoncer: annoncerCommande, reserver: reserverPourCommande });
    expect(creer).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ orders: [], erreur: { refus: { reason: 'cart_changed' } } });
  });
  test('commande en attente : ses articles restent, sans repartir au compte ; abandonnée, ils y reviennent', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    const affiche = panier()[0];
    await reserverPourCommande([11], 'A1');
    mockS.lignes = []; // order/create retire la ligne
    await synchroniser({ reessayer: true });
    expect(panier()[0]).toMatchObject({ commande: 'A1', qty: 2 });
    expect(memeArticle(affiche, panier()[0])).toBe(true);
    expect(mockS.envois).toEqual([]);
    await libererCommandes(['A1']);
    expect(panier()[0].commande).toBe('A1');
    await libererCommandes([]);
    await synchroniser();
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 2]]);
    expect(panier()).toHaveLength(1);
  });
  test('abandonnée puis validée de nouveau : une seule ligne, vérifiée, prête à payer', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    await reserverPourCommande([11], 'A1');
    mockS.lignes = [];
    await libererCommandes([]);
    const verif = await verifierAvantPaiement(panier());
    expect(verif).toMatchObject({ ok: true, articles: [{ productId: 1, qty: 2 }] });
    expect(verif.articles[0].cartId).toBe(mockS.lignes[0].id);
    expect(mockS.lignes).toHaveLength(1);
  });
  test('annulée par le serveur : ses articles reviennent dès la relecture, sans toucher « Confirmer »', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    await reserverPourCommande([11], 'A1');
    mockS.lignes = [];
    mockS.commandes.A1 = { status: true, data: { raw_status: 'awaiting_payment', is_paid: false } };
    await synchroniser({ commandes: true });
    expect(panier()[0].commande).toBe('A1');
    mockS.commandes.A1 = null; // illisible : rien ne bouge
    await synchroniser({ commandes: true });
    expect(panier()[0].commande).toBe('A1');
    mockS.commandes.A1 = { status: true, data: { raw_status: 'cancelled', is_paid: false } };
    await synchroniser({ commandes: true });
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 2]]);
    expect(panier().map((x) => [x.qty, x.commande, x.cartId])).toEqual([[2, undefined, mockS.lignes[0].id]]);
  });
  test('disparue du serveur : rendue, sauf si un débit a été tenté', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    await reserverPourCommande([11], 'A1');
    mockS.lignes = [];
    mockS.commandes.A1 = { status: false, statusCode: 404 };
    mockStore.SG_PENDING_PAYMENT = JSON.stringify({ orders: [{ orderId: 'A1', tentative: { le: 1 } }] });
    await synchroniser({ reessayer: true });
    expect(panier()[0].commande).toBe('A1');
    delete mockStore.SG_PENDING_PAYMENT;
    await synchroniser({ reessayer: true });
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 2]]);
  });
  test('même article ajouté pendant l’attente : ligne à part, envoyée ; abandonnée, les quantités se rejoignent', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    await reserverPourCommande([11], 'A1');
    mockS.lignes = [];
    expect(separerDoublons(panier(), [art(1)])).toMatchObject({ duplicates: [], newOnly: [{ productId: 1 }] });
    await ajouter(art(1, 1));
    expect(panier().map((x) => [x.commande, x.qty])).toEqual([['A1', 2], [undefined, 1]]);
    // Le « + » de la nouvelle ligne ne touche pas celle de la commande.
    await modifierPanier((p) => changerQuantite(p, p[1], 1));
    await synchroniser();
    expect(panier().map((x) => [x.commande, x.qty])).toEqual([['A1', 2], [undefined, 2]]);
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 2]]);
    await libererCommandes([]);
    await synchroniser();
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 4]]);
    expect(panier().map((x) => [x.commande, x.qty])).toEqual([[undefined, 4]]);
  });
  test('même article ajouté pendant l’attente : part au moment du geste et s’additionne à celui du compte', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    await reserverPourCommande([11], 500);
    mockS.lignes = [srv(20, 1, 1)];
    await ajouter(art(1, 3));
    expect(panier().find((x) => x.commande == null)).toMatchObject({ productId: 1, compte: '7' });
    await synchroniser();
    expect(mockS.lignes).toMatchObject([{ id: 20, product: 1, qty: 4 }]);
    expect(panier().filter((x) => x.commande == null).map((x) => [x.cartId, x.qty])).toEqual([[20, 4]]);
  });
  test('course à reprendre : prix, quantité ou ligne changés, aucun paiement ; stock pris par la course, payable', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    const vues = JSON.parse(JSON.stringify(lignesVues(panier())));
    expect(await verifierCourse(vues)).toEqual({ ok: true });
    const avec = async (o) => { mockS.lignes = [srv(11, 1, 2, o)]; return verifierCourse(vues); };
    expect(await avec({ prix: 3 })).toEqual({ ok: false, cause: 'change' });
    expect(await avec({ qty: 1 })).toEqual({ ok: false, cause: 'change' });
    expect(await avec({ qty: 3 })).toEqual({ ok: false, cause: 'change' });
    expect(await avec({ epuise: true })).toEqual({ ok: true });
    expect(await avec({ qty: 1, stock: 1 })).toEqual({ ok: true });
    mockS.lignes = [];
    expect(await verifierCourse(vues)).toEqual({ ok: false, cause: 'change' });
    mockS.panne = 'lecture';
    expect(await verifierCourse(vues)).toEqual({ ok: false, cause: 'reseau' });
  });
  test('payée : les articles réservés quittent l’écran, rien n’est envoyé', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    await reserverPourCommande([11], 'A1');
    mockS.lignes = [];
    await modifierPanier((p) => p.filter((it) => it.commande !== 'A1'));
    await synchroniser();
    expect(panier()).toEqual([]);
    expect(mockS.envois).toEqual([]);
    expect(file()).toEqual([]);
  });
  test('plat composé d’une commande abandonnée : à recomposer, dit clairement', async () => {
    mockS.lignes = [srv(11, 1, 1, { cat: 2, choix: [{ name: 'Sauce', options: [{ name: 'Curry' }] }] })];
    await synchroniser();
    await reserverPourCommande([11], 'A1');
    mockS.lignes = [];
    await libererCommandes([]);
    await synchroniser({ reessayer: true });
    expect(blocage(panier()[0], 'collect')).toBe('recomposer');
    expect(mockS.envois).toEqual([]);
  });
  test('course payée : seules les quantités payées partent, même hors ligne, une seule fois', async () => {
    mockS.lignes = [srv(11, 1, 2)];
    await synchroniser();
    mockS.lignes[0].qty = 5; // agrandie sur le site pendant le paiement
    mockS.panne = 'reseau';
    const payees = [{ cartId: 11, productId: 1, companyId: 9, qty: 2 }];
    await retirerPayees((p) => p, payees, 77);
    await retirerPayees((p) => p, payees, 77);
    await synchroniser();
    mockS.panne = null;
    await synchroniser();
    expect(mockS.lignes[0].qty).toBe(3);
    expect(panier()[0].qty).toBe(3);
  });
});

describe('branchement', () => {
  const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const fichiers = (d) => fs.readdirSync(path.join(__dirname, '..', d), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() ? fichiers(`${d}/${e.name}`) : e.name.endsWith('.js') ? [`${d}/${e.name}`] : []));
  test('lib/panierServeur.js est le seul à écrire le panier', () => {
    const ecrivains = ['app', 'components', 'lib', 'screens', 'services'].flatMap(fichiers)
      .filter((f) => /setItem\(\s*(KEY_CART|['"]KEY_CART['"])\s*,/.test(lire(f)));
    expect(ecrivains).toEqual(['lib/panierServeur.js']);
  });
  test('champsCommande ne recopie pas la ligne du compte', () => {
    expect(champsCommande({ ...art(1), cartId: 11 }).cartId).toBeUndefined();
  });
  test('paiement : panier relu avant toute commande, course comprise', () => {
    const src = lire('screens/cart/CartScreen.js');
    const verif = src.indexOf('await verifierAvantPaiement(');
    expect(verif).toBeGreaterThan(src.indexOf('const gardees = await reprendreEnAttente()'));
    expect(verif).toBeLessThan(src.indexOf('dres = await createDeliveryOrder('));
    expect(verif).toBeLessThan(src.indexOf('cardRes = await maybeStartCardCheckout('));
    expect(src.indexOf('await retirerPayees(')).toBeLessThan(src.indexOf('dejaRetirees: lignesServeur.length > 0'));
  });
  test('course reprise : panier relu avant de rouvrir le paiement', () => {
    const src = lire('screens/cart/CartScreen.js');
    const verif = src.indexOf('await verifierCourse(enAttente.lignesVues');
    expect(verif).toBeGreaterThan(src.indexOf("if (etat === 'payee') { await onCardPaySuccess(); return; }"));
    expect(verif).toBeLessThan(src.indexOf('Re-tap après annulation'));
    expect(src).toContain('lignesVues: lignesVues(duCompte)');
    expect(src).toContain("verif.cause === 'change' && !enAttente.entamee && !enAttente.orders.some((o) => o && o.tentative)");
  });
  test('déconnexion : propriétaire effacé, alerte pour les seuls articles de l’appareil', () => {
    const src = lire('services/auth.js');
    expect(src).toContain("'KEY_CART_OWNER'");
    expect(src).toContain('it.cartId == null && it.commande == null');
    expect(lire('app/Racine.js').match(/synchroniser\(\{ reessayer: true \}\)/g)).toHaveLength(2);
  });
});
