// Retrait d'une partie du panier du compte : jour et créneau posés sans changer les lignes que la personne
// n'achète pas (lib/panierCommun.js poseDuRetrait, lib/panierServeur.js poserRetrait). Faux serveur.
import fs from 'fs';
import path from 'path';

const mockS = {};
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}) }));
jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: jest.fn() } }));
jest.mock('../services/api', () => ({ getTokens: jest.fn(async () => ({ access: 'x' })) }));
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => JSON.stringify({ id: '7' })) }));
jest.mock('../services/payment', () => ({
  getMyCartsApi: jest.fn(async () => {
    if (mockS.panne === 'lecture') return { status: false, statusCode: 500 };
    const groupes = {};
    mockS.lignes.forEach((l) => {
      const k = `${l.company}|${l.cat}|${l.mode}`;
      (groupes[k] = groupes[k] || { company: { company_id: l.company, store_id: l.company * 10, company_name: `Boutique ${l.company}` }, category_id: l.cat, category_slug: l.cat === 1 ? 'product_purchase' : 'food_drink', order_type_key: l.mode, total_price: 0, items: [] }).items.push({
        id: l.id, quantity: l.qte || 1, supplements_total: 0, selected_customizations: [], date: null, time_slot: null, product: { id: l.id + 500, product_name: `P${l.id}`, price: 2 },
      });
    });
    return { status: true, data: Object.values(groupes) };
  }),
  getCompanyCartApi: jest.fn(async (c) => (mockS.panne === 'vehicule' ? { status: false, statusCode: 500 } : { status: true, store_id: c * 10, drive: mockS.vehicule || null })),
  addToCartApi: jest.fn(async (c) => {
    mockS.envois.push(c);
    if (mockS.panne === 'ajout') throw new Error('network');
    return mockS.refus ? { status: false, statusCode: 200, reason: mockS.refus } : { status: true, statusCode: 200 };
  }),
}));

import { poserRetrait } from '../lib/panierServeur';
import { lignesDuCompte, poseDuRetrait } from '../lib/panierCommun';
import { addToCartApi, getMyCartsApi } from '../services/payment';

const L = (id, o = {}) => ({ id, company: 9, cat: 1, mode: 2, ...o });
const META = { date: '2026-12-26', time_slots: '10h00 - 10h30', time: '10:00:00' };
const entier = jest.fn(async () => {});
// Panier posé sur le faux serveur ; rend les lignes cochées.
const cocher = async (lignes, ids) => {
  mockS.lignes = lignes;
  const toutes = lignesDuCompte(await getMyCartsApi());
  return toutes.filter((l) => ids.includes(l.cartId));
};

beforeEach(() => {
  Object.assign(mockS, { lignes: [], envois: [], panne: null, refus: null, vehicule: null });
  entier.mockReset();
});

test('tout est acheté : réglage de la boutique comme avant', async () => {
  const achats = await cocher([L(1), L(2)], [1, 2]);
  expect(await poserRetrait(achats, META, { entier })).toEqual({ ok: true });
  expect(entier).toHaveBeenCalledTimes(1);
  expect(mockS.envois).toEqual([]);
});

test('une ligne reste au panier : seule la ligne achetée est écrite, jamais la boutique entière', async () => {
  const achats = await cocher([L(1), L(2)], [1]);
  expect(await poserRetrait(achats, META, { entier })).toEqual({ ok: true });
  expect(entier).not.toHaveBeenCalled();
  expect(mockS.envois).toHaveLength(1);
  expect(mockS.envois[0]).toMatchObject({ cart_id: 1, quantity: 1, action: 'set', order_type_key: 2, ...META });
});

test('quantité changée ou ligne partie d’un autre appareil : arrêté avant toute écriture', async () => {
  const achats = await cocher([L(1), L(2)], [1]);
  for (const lignes of [[L(1, { qte: 3 }), L(2)], [L(2)], [L(1, { qte: 3 })]]) {
    mockS.lignes = lignes;
    expect(await poserRetrait(achats, META, { entier })).toEqual({ ok: false, cause: 'change' });
  }
  expect(entier).not.toHaveBeenCalled();
  expect(mockS.envois).toEqual([]);
});

test('un plat sur place non acheté n’est jamais touché', async () => {
  const achats = await cocher([L(1, { cat: 2 }), L(2, { cat: 2, mode: 1 })], [1]);
  expect(await poserRetrait(achats, META, { entier })).toEqual({ ok: true });
  expect(entier).not.toHaveBeenCalled();
  expect(mockS.envois.map((e) => e.cart_id)).toEqual([1]);
});

test('voisine en livraison de la même catégorie : bloqué avant toute écriture, autre boutique comprise', async () => {
  const achats = await cocher([L(3, { company: 8 }), L(1), L(2, { mode: 3 })], [3, 1]);
  expect(await poserRetrait(achats, META, { entier })).toMatchObject({ ok: false, cause: 'autres' });
  expect(entier).not.toHaveBeenCalled();
  expect(mockS.envois).toEqual([]);
});

test('drive avec d’autres lignes : bloqué ; véhicule déjà enregistré : bloqué aussi', async () => {
  const achats = await cocher([L(1), L(2)], [1]);
  expect(await poserRetrait(achats, META, { drive: true, entier })).toMatchObject({ ok: false, cause: 'drive' });
  mockS.vehicule = { plaque: 'x' };
  expect(await poserRetrait(achats, META, { entier })).toMatchObject({ ok: false, cause: 'autres' });
  expect(mockS.envois).toEqual([]);
});

test('panne ou refus : jamais « ok », donc aucune commande créée', async () => {
  const achats = await cocher([L(1), L(2)], [1]);
  for (const panne of ['lecture', 'vehicule', 'ajout']) {
    mockS.panne = panne;
    expect(await poserRetrait(achats, META, { entier })).toMatchObject({ ok: false, cause: 'reseau' });
  }
  mockS.panne = null;
  mockS.refus = 'order_type_conflict';
  // Aucune voisine dans un autre mode : c'est le retrait de l'article qui a fermé.
  expect(await poserRetrait(achats, META, { entier })).toMatchObject({ ok: false, cause: 'retrait' });
  // Une voisine passée en livraison entre-temps : ce sont bien les autres articles.
  addToCartApi.mockImplementationOnce(async () => {
    mockS.lignes = [L(1), L(2, { mode: 3 })];
    return { status: false, statusCode: 200, reason: 'order_type_conflict' };
  });
  expect(await poserRetrait(achats, META, { entier })).toMatchObject({ ok: false, cause: 'autres' });
  mockS.lignes = [L(1), L(2)];
  mockS.refus = 'ligne_panier_introuvable';
  expect(await poserRetrait(achats, META, { entier })).toMatchObject({ ok: false, cause: 'retrait' });
  mockS.refus = 'epuise';
  expect(await poserRetrait(achats, META, { entier })).toMatchObject({ ok: false, refus: { reason: 'epuise' } });
});

test('ligne achetée pas encore en retrait, avec une voisine : bloqué', () => {
  const l = (cartId, orderTypeKey, categoryId = 1) => ({ cartId, companyId: 9, storeId: 90, categoryId, orderTypeKey, category: 'product_purchase' });
  const v = { companyId: 9, storeId: 90 };
  expect(poseDuRetrait([l(1, 3), l(2, 2, 5)], [l(1, 3)], v)).toBe('autres');
  expect(poseDuRetrait([l(1, 3)], [l(1, 3)], v)).toBe('entier');
});

test('CartScreen : rien n’est créé si la pose échoue, prix relu ensuite comme avant', () => {
  const src = fs.readFileSync(path.join(__dirname, '../screens/cart/CartScreen.js'), 'utf8');
  const bloc = src.slice(src.indexOf('const commanderDuCompte'), src.indexOf('creerCommandes({ groupes: groupesDuCompte(relu'));
  expect(bloc).toMatch(/await poserRetrait\([\s\S]+if \(!pose\.ok\) return \{ orders: \[\], erreur: pose \};\s+const relu = await reverifierPrix/);
  expect(bloc).not.toContain('await preparer(');
});
