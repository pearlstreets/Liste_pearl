// Lot 23, chantier « parcours » : acheter les ingrédients, une seule boutique par défaut,
// mémoire du mode et de l'adresse au panier, prochain vrai créneau, essentiels de Ma Liste.
const mockStore = {};
jest.mock('../services/ecransUsage', () => ({ noterEtape: jest.fn(), useEcran: jest.fn(), viderEcrans: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn((k) => Promise.resolve(k in mockStore ? mockStore[k] : null)),
  setItem: jest.fn((k, v) => {
    mockStore[k] = v;
    return Promise.resolve();
  }),
}));
jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: jest.fn() }, Platform: { OS: 'ios' } }));
jest.mock('../services/products', () => ({ getShopsByCategory: jest.fn(() => Promise.resolve([])) }));

import { repartirBoutiques, chooseProducts, offerId } from '../lib/menus/pearl';
import {
  repartirAchat,
  acheterIngredients,
  messageAchat,
  optionsDeChoix,
  articlesEssentiels,
  ESSENTIELS,
} from '../lib/menus/acheterIngredients';
import {
  lireDerniereReception,
  valeurDerniereReception,
  adresseEncoreValide,
  creneauAVenir,
  creneauPreselectionne,
  KEY_DERNIERE_RECEPTION,
} from '../screens/cart/parcours/memoireCommande';
import { KEY_CART } from '../lib/constants';

const shop = (id, name, extra = {}) => ({ id, name, ...extra });
const offre = (s, pid, price) => ({ shop: s, product: { id: pid, name: `Produit ${pid}` }, price });
const ligne = (key) => ({ key, packs: 1, qty: 1, unit: 'u' });

describe('repartirBoutiques : une seule boutique par défaut', () => {
  const A = shop(1, 'Alpha');
  const B = shop(2, 'Beta');
  const C = shop(3, 'Gamma');
  test('la boutique qui couvre le plus de lignes est retenue, même un peu plus chère par ligne', () => {
    const lines = [ligne('a'), ligne('b'), ligne('c')];
    const byKey = {
      a: { offers: [offre(A, 'a1', 2), offre(B, 'b1', 1)] },
      b: { offers: [offre(A, 'a2', 2), offre(B, 'b2', 1)] },
      c: { offers: [offre(A, 'a3', 2)] },
    };
    expect(repartirBoutiques(lines, byKey)).toEqual({ a: '1', b: '1', c: '1' });
  });
  test('à couverture égale, le coût total le plus bas (frais et minimum compris) l’emporte', () => {
    const lines = [ligne('a'), ligne('b')];
    const byKey = {
      a: { offers: [offre(A, 'a1', 2), offre(B, 'b1', 1.5)] },
      b: { offers: [offre(A, 'a2', 2), offre(B, 'b2', 1.5)] },
    };
    expect(repartirBoutiques(lines, byKey)).toEqual({ a: '2', b: '2' });
    const Bfrais = shop(2, 'Beta', { deliveryFee: 3 });
    const byKey2 = {
      a: { offers: [offre(A, 'a1', 2), offre(Bfrais, 'b1', 1.5)] },
      b: { offers: [offre(A, 'a2', 2), offre(Bfrais, 'b2', 1.5)] },
    };
    expect(repartirBoutiques(lines, byKey2)).toEqual({ a: '1', b: '1' });
    const Bmin = shop(2, 'Beta', { minimumOrder: 20 });
    const byKey3 = {
      a: { offers: [offre(A, 'a1', 2), offre(Bmin, 'b1', 1.5)] },
      b: { offers: [offre(A, 'a2', 2), offre(Bmin, 'b2', 1.5)] },
    };
    expect(repartirBoutiques(lines, byKey3)).toEqual({ a: '1', b: '1' });
  });
  test('une 2e boutique seulement pour les lignes manquantes', () => {
    const lines = [ligne('a'), ligne('b'), ligne('c')];
    const byKey = {
      a: { offers: [offre(A, 'a1', 2), offre(C, 'c1', 1)] },
      b: { offers: [offre(A, 'a2', 2), offre(C, 'c2', 1)] },
      c: { offers: [offre(B, 'b3', 4), offre(C, 'c3', 9)] },
    };
    // Gamma couvre tout : une seule boutique.
    expect(repartirBoutiques(lines, byKey)).toEqual({ a: '3', b: '3', c: '3' });
    const byKey2 = {
      a: { offers: [offre(A, 'a1', 2)] },
      b: { offers: [offre(A, 'a2', 2)] },
      c: { offers: [offre(B, 'b3', 4)] },
    };
    expect(repartirBoutiques(lines, byKey2)).toEqual({ a: '1', b: '1', c: '2' });
  });
  test('lignes sans offre ignorées, entrées vides sans erreur', () => {
    expect(repartirBoutiques([ligne('a')], {})).toEqual({});
    expect(repartirBoutiques(null, null)).toEqual({});
  });
  test('chooseProducts : uneBoutique suit la répartition, le choix de l’utilisateur reste prioritaire', () => {
    const lines = [ligne('a'), ligne('b')];
    const byKey = {
      a: { offers: [offre(A, 'a1', 2), offre(B, 'b1', 1)] },
      b: { offers: [offre(A, 'a2', 2)] },
    };
    const ancien = chooseProducts(lines, byKey, 'value', {});
    expect(ancien.a.offer.shop.id).toBe(2);
    const une = chooseProducts(lines, byKey, 'value', {}, { uneBoutique: true });
    expect(une.a.offer.shop.id).toBe(1);
    expect(une.b.offer.shop.id).toBe(1);
    expect(une.a.others).toBe(1);
    const choisi = chooseProducts(lines, byKey, 'value', { a: { id: offerId(byKey.a.offers[1]) } }, { uneBoutique: true });
    expect(choisi.a.offer.shop.id).toBe(2);
  });
  test('optionsDeChoix : « Le moins cher » garde le produit le moins cher de chaque ligne', () => {
    expect(optionsDeChoix('value')).toEqual({ uneBoutique: true });
    expect(optionsDeChoix('cheap')).toEqual({ uneBoutique: false });
  });
});

describe('acheterIngredients : même logique que « Commander »', () => {
  const A = shop(7, 'Alpha');
  const chosen = {
    a: { offer: offre(A, 'p1', 2), qty: 2 },
    z: { offer: offre(A, 'p2', 3), qty: 0 },
  };
  const lines = [ligne('a'), ligne('b'), ligne('c'), ligne('z')];
  test('repartirAchat : produit retenu au panier, sans produit vers la liste, quantité 0 et retirés nulle part', () => {
    const r = repartirAchat(lines, chosen, new Set(['c']));
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ productId: 'p1', shopId: 7, qty: 2, price: 2 });
    expect(r.sansProduit.map((l) => l.key)).toEqual(['b']);
    expect(repartirAchat(lines, chosen, ['b', 'c']).sansProduit).toEqual([]);
  });
  test('écrit le panier, envoie le reste à la liste et compte', async () => {
    mockStore[KEY_CART] = JSON.stringify([]);
    const envoyer = jest.fn(() => Promise.resolve({ status: 'ok' }));
    const r = await acheterIngredients({ lines, chosen, envoyerALaListe: envoyer });
    expect(r).toEqual({ n: 1, m: 2, ok: true });
    expect(envoyer).toHaveBeenCalledWith([ligne('b'), ligne('c')]);
    expect(JSON.parse(mockStore[KEY_CART])).toHaveLength(1);
  });
  test('liste en échec : rien compté côté liste, le panier reste fait', async () => {
    mockStore[KEY_CART] = 'pas du json';
    const r = await acheterIngredients({
      lines,
      chosen,
      envoyerALaListe: () => Promise.reject(new Error('x')),
    });
    expect(r).toEqual({ n: 1, m: 0, ok: true });
    expect(JSON.parse(mockStore[KEY_CART])).toHaveLength(1);
  });
  test('messageAchat', () => {
    expect(messageAchat({ n: 2, m: 3 })).toEqual({ key: 'courses.orderSplit', opts: { n: 2, m: 3, count: 3 } });
    expect(messageAchat({ n: 2, m: 0 }).key).toBe('courses.auPanier');
    expect(messageAchat({ n: 0, m: 0 }).key).toBe('courses.rienAAcheter');
  });
});

describe('Essentiels de Ma Liste', () => {
  test('8 essentiels traduits, sans doublon ni nom vide', () => {
    expect(ESSENTIELS).toEqual(['lait', 'oeufs', 'pain', 'beurre', 'pates', 'riz', 'fruits', 'legumes']);
    const t = (k) => ({ 'listScreen.essentiels.lait': 'Lait', 'listScreen.essentiels.riz': '' }[k] ?? k.split('.').pop());
    const a = articlesEssentiels(t);
    expect(a).toHaveLength(7);
    // `essentiel` et le nom français : affichage dans une autre langue et recherche des produits (lib/nomArticle.js).
    expect(a[0]).toEqual({ name: 'Lait', qty: 1, unit: 'u', essentiel: 'lait', matchNames: ['Lait'], matchFor: 'Lait' });
  });
});

describe('Panier : dernier mode et dernière adresse', () => {
  test('nouvelle clé dédiée', () => {
    expect(KEY_DERNIERE_RECEPTION).toBe('PL_DERNIERE_RECEPTION');
  });
  test('lecture tolérante', () => {
    expect(lireDerniereReception(null)).toBeNull();
    expect(lireDerniereReception('{oups')).toBeNull();
    expect(lireDerniereReception('{"mode":"vol"}')).toBeNull();
    expect(lireDerniereReception('{"mode":"collect","addressId":12}')).toEqual({ mode: 'collect', addressId: 12 });
    expect(lireDerniereReception({ mode: 'delivery', addressId: '' })).toEqual({ mode: 'delivery', addressId: null });
  });
  test('valeur enregistrée : adresse précédente gardée sans nouveau choix', () => {
    expect(valeurDerniereReception('collect', null, { mode: 'delivery', addressId: 5 }, 1)).toEqual({
      mode: 'collect',
      addressId: 5,
      at: 1,
    });
    expect(valeurDerniereReception('delivery', 9, null, 2)).toEqual({ mode: 'delivery', addressId: 9, at: 2 });
  });
  test('adresse encore dans le carnet', () => {
    const carnet = [{ id: 4 }, { id: '9' }];
    expect(adresseEncoreValide(carnet, '4')).toBe(4);
    expect(adresseEncoreValide(carnet, 9)).toBe('9');
    expect(adresseEncoreValide(carnet, 3)).toBeNull();
    expect(adresseEncoreValide(null, 3)).toBeNull();
  });
});

describe('Panier : prochain vrai créneau', () => {
  const maintenant = new Date(2026, 11, 11, 10, 15);
  const aujourdhui = new Date(2026, 11, 11);
  const demain = new Date(2026, 11, 12);
  const liste = ['09:00 - 10:00', '10:00 - 11:00', '11:00 - 12:00'];
  test('aujourd’hui : jamais un créneau déjà commencé', () => {
    expect(creneauAVenir('10:00 - 11:00', aujourdhui, maintenant)).toBe(false);
    expect(creneauAVenir('11h00 - 11h30', aujourdhui, maintenant)).toBe(true);
    expect(creneauAVenir('09:00 - 10:00', demain, maintenant)).toBe(true);
    expect(creneauPreselectionne(liste, 'api', aujourdhui, null, maintenant)).toBe('11:00 - 12:00');
    expect(creneauPreselectionne(liste, 'api', demain, null, maintenant)).toBe('09:00 - 10:00');
  });
  test('jamais un créneau de repli, choix précédent gardé s’il est encore valable', () => {
    expect(creneauPreselectionne(liste, 'repli', demain, null, maintenant)).toBeNull();
    expect(creneauPreselectionne(liste, 'vide', demain, null, maintenant)).toBeNull();
    expect(creneauPreselectionne(liste, 'repli', demain, '10:00 - 11:00', maintenant)).toBe('10:00 - 11:00');
    expect(creneauPreselectionne(liste, 'api', aujourdhui, '09:00 - 10:00', maintenant)).toBe('11:00 - 12:00');
    expect(creneauPreselectionne(['09:00 - 10:00'], 'api', aujourdhui, null, maintenant)).toBeNull();
  });
});
