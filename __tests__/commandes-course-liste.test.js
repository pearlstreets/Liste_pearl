// Livraison payée : une seule commande dans l'historique (course_liste de /users/orders-new/), étapes du livreur
// gardées, pourboire compris dans le total, historique propre à chaque compte.
import fs from 'fs';
import path from 'path';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fusionnerHistorique } from '../lib/historiqueServeur';
import { preparerCompte } from '../lib/changementCompte';
import { useCommandes, modifierHistorique } from '../screens/cart/orders/useCommandes';
import { getMarketplaceOrdersCompte } from '../services/orders';

// React réduit à un seul composant : états gardés d'un rendu à l'autre, effets joués sur demande.
const mockR = { cases: [], i: 0, effets: [] };
const mockEcoutes = {};
jest.mock('react', () => {
  const vrai = jest.requireActual('react');
  const une = (init) => {
    const k = mockR.i++;
    if (!(k in mockR.cases)) mockR.cases[k] = init();
    return k;
  };
  const faux = {
    ...vrai,
    useRef: (v) => mockR.cases[une(() => ({ current: v }))],
    useMemo: (f) => f(),
    useCallback: (f) => f,
    useState: (v) => {
      const k = une(() => (typeof v === 'function' ? v() : v));
      return [mockR.cases[k], (x) => { mockR.cases[k] = typeof x === 'function' ? x(mockR.cases[k]) : x; }];
    },
    useEffect: (f) => { mockR.effets.push(f); },
  };
  return { ...faux, __esModule: true, default: faux };
});
jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() }, Platform: { OS: 'ios' },
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => {} }) },
  DeviceEventEmitter: {
    addListener: (ev, f) => { (mockEcoutes[ev] = mockEcoutes[ev] || []).push(f); return { remove: () => {} }; },
    emit: (ev) => (mockEcoutes[ev] || []).forEach((f) => f()),
  },
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => false }));
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../services/delivery', () => ({
  getDeliveryStatus: jest.fn(), DELIVERY_STATUS: {}, getDeliveryStatusInfo: (s) => ({ step: 9, label: s }),
}));
jest.mock('../lib/natif/reseau', () => ({ lireConnexion: jest.fn(async () => true) }));
jest.mock('../services/orders', () => ({ getMarketplaceOrdersCompte: jest.fn(async () => null) }));
jest.mock('../lib/panierServeur', () => ({ compteConnecte: jest.fn(async () => false) }));
jest.mock('../lib/natif/haptique', () => ({ succes: jest.fn() }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/ui/apparence', () => ({ selonMode: (c) => c }));
jest.mock('../lib/menus/storage', () => ({ MENUS_KEY: { listes: 'MENUS_LISTES' }, readSyncState: async () => ({}) }));

const CID = 1767000000123;
const course = (extra = {}) => ({ client_order_id: String(CID), delivery_fee: 4.9, tip: 2, status: 'en_route', ...extra });
const ligne = (order_id, boutique, total, produits, extra = {}) => ({
  order_id, status: 'new order', total_price: total, created_at: `2026-12-29T10:00:0${boutique}+01:00`,
  delivery_method: 'delivery_pearl', delivery_address: '1 rue A', category_slug: `cat${boutique}`,
  company: { company_id: boutique, company_name: `Boutique ${boutique}` },
  products: produits.map(([product_id, price, quantity]) => ({ product_id, product_name: `P${product_id}`, price, quantity })),
  course_liste: course(), ...extra,
});
// 10 € d'articles + 4,90 de course + 2 de pourboire sur la première boutique, 6 € sur la seconde.
const deux = (c) => [
  ligne('AAA', 1, 16.9, [[11, 5, 2]], c ? { course_liste: c } : {}),
  ligne('BBB', 2, 6, [[22, 6, 1]], c ? { course_liste: c } : {}),
];
const locale = (extra = {}) => ({
  id: CID, date: '2026-12-29T09:00:00.000Z', mode: 'delivery', total: 22.9, subtotal: 16, deliveryFee: 4.9, tip: 2,
  deliveryStatus: 'pending', marketplaceOrderIds: [], shops: ['Boutique 1', 'Boutique 2'],
  items: [{ name: 'P11', productId: 11, qty: 2, price: 5 }, { name: 'P22', productId: 22, qty: 1, price: 6 }], ...extra,
});
const sansCourse = (l) => l.map(({ course_liste, ...o }) => o);
const stable = (liste, srv) => expect(fusionnerHistorique(liste, srv).change).toBe(false);

describe('fusion des lignes d\'une course', () => {
  test('rattachées à la commande du téléphone, dont le contenu ne change pas', () => {
    const { liste, change } = fusionnerHistorique([locale()], deux());
    expect(change).toBe(true);
    expect(liste).toEqual([locale({ marketplaceOrderIds: ['AAA', 'BBB'] })]);
    stable(liste, deux());
  });

  test('copies déjà enregistrées retirées, autres commandes gardées', () => {
    const avant = fusionnerHistorique([locale()], sansCourse(deux())).liste;
    expect(avant).toHaveLength(3);
    const retrait = { id: 5, date: '2026-12-01T09:00:00.000Z', mode: 'collect', marketplaceOrderIds: ['ZZZ'], items: [] };
    const { liste } = fusionnerHistorique([...avant, retrait], deux());
    expect(liste.map((o) => o.id)).toEqual([CID, 5]);
    stable(liste, deux());
  });

  test('absente du téléphone : une commande, même identifiant que sur l\'autre téléphone', () => {
    const { liste } = fusionnerHistorique([], deux());
    expect(liste).toHaveLength(1);
    expect(liste[0]).toMatchObject({
      id: CID, mode: 'delivery', deliveryStatus: 'en_route', deliveryFee: 4.9, tip: 2, total: 22.9,
      shops: ['Boutique 1', 'Boutique 2'], marketplaceOrderIds: ['AAA', 'BBB'], depuisServeur: true,
    });
    expect(liste[0].items.map((i) => [i.productId, i.companyId, i.category])).toEqual([[11, 1, 'cat1'], [22, 2, 'cat2']]);
    stable(liste, deux());
  });

  test('copies par boutique d\'une ancienne version réunies, puis statut suivi sans revenir en arrière', () => {
    const avant = fusionnerHistorique([], sansCourse(deux())).liste;
    const { liste } = fusionnerHistorique(avant, deux());
    expect(liste.map((o) => o.id)).toEqual([CID]);
    const finie = fusionnerHistorique(liste, deux(course({ status: 'delivered' }))).liste;
    expect(finie[0].deliveryStatus).toBe('delivered');
    stable(finie, deux());
  });

  test('boutique payée plus tard : ajoutée à la course, jamais avant son paiement', () => {
    const [a, b] = deux();
    const un = fusionnerHistorique([], [a, { ...b, status: 'awaiting_payment' }]).liste;
    expect(un[0].marketplaceOrderIds).toEqual(['AAA']);
    const { liste } = fusionnerHistorique([{ ...un[0], cancelRefused: true }], [a, b]);
    expect(liste).toHaveLength(1);
    expect(liste[0]).toMatchObject({ marketplaceOrderIds: ['AAA', 'BBB'], total: 22.9, cancelRefused: true });
  });

  test('pourboire ajouté après la livraison : ni dans le total, ni dans le pourboire de la commande', () => {
    const { liste } = fusionnerHistorique([], deux(course({ tip: 7, status: 'delivered' })));
    expect(liste[0]).toMatchObject({ total: 22.9, tip: 2 });
    const dit = fusionnerHistorique([], deux(course({ tip: 7, tip_order: 1.5, status: 'delivered' }))).liste;
    expect(dit[0].tip).toBe(1.5);
    const sans = fusionnerHistorique([], [ligne('AAA', 1, 14.9, [[11, 5, 2]], { course_liste: course({ tip: 5, status: 'delivered' }) })]).liste;
    expect(sans[0].tip).toBeUndefined();
    // Commande du téléphone : rien ne change après coup.
    const loc = fusionnerHistorique([locale()], deux(course({ tip: 7, status: 'delivered' }))).liste[0];
    expect([loc.total, loc.tip]).toEqual([22.9, 2]);
  });

  test('une boutique annulée : seuls ses articles le sont', () => {
    const [a, b] = deux();
    const srv = [a, { ...b, status: 'cancelled' }];
    [[], [locale()]].forEach((base) => {
      const { liste } = fusionnerHistorique(base, srv);
      expect(liste[0].articlesAnnules.map((x) => x.productId)).toEqual([22]);
      stable(liste, srv);
    });
  });

  test('frais inconnus : jamais 0 ; serveur plus ancien ou course_liste null : une commande par ligne', () => {
    expect(fusionnerHistorique([], deux(course({ delivery_fee: null }))).liste[0].deliveryFee).toBeNull();
    const anciennes = fusionnerHistorique([], deux().map((o) => ({ ...o, course_liste: null }))).liste;
    expect(anciennes).toHaveLength(2);
    anciennes.forEach((o) => expect(o.deliveryFee == null).toBe(true));
  });

  test('identifiant non numérique gardé tel quel', () => {
    expect(fusionnerHistorique([], deux(course({ client_order_id: 'web-1' }))).liste[0].id).toBe('web-1');
  });
});

const t = (cle) => cle;
const Rendre = () => { mockR.i = 0; mockR.effets = []; return useCommandes(t); };

beforeEach(async () => {
  mockR.cases = [];
  Object.keys(mockEcoutes).forEach((k) => delete mockEcoutes[k]);
  getMarketplaceOrdersCompte.mockReset();
  getMarketplaceOrdersCompte.mockResolvedValue(null);
  await AsyncStorage.clear();
});

describe('statut d\'une livraison rattachée', () => {
  const statut = (statuts, extra = {}) => {
    Rendre().setMarketplaceStatuses(statuts);
    return Rendre().getOrderStatus(locale({ marketplaceOrderIds: ['AAA', 'BBB'], deliveryStatus: 'en_route', ...extra })).label;
  };
  const s = (status, extra = {}) => ({ status, ...extra });

  test('étapes du livreur gardées, quel que soit le statut des boutiques', () => {
    ['new order', 'accepted', 'processing', 'completed'].forEach((x) => expect(statut({ AAA: s(x), BBB: s(x) })).toBe('en_route'));
    expect(statut({ AAA: s('accepted'), BBB: s('cancelled') })).toBe('en_route');
  });

  test('remboursée, en partie ou annulée : le serveur prime', () => {
    expect(statut({ AAA: s('refunded', { is_refunded: true }), BBB: s('cancelled') })).toBe('orderStatus.refunded');
    expect(statut({ AAA: s('accepted'), BBB: s('refunded', { is_refunded: true }) })).toBe('orderStatus.partiallyRefunded');
    expect(statut({ AAA: s('partially_refunded'), BBB: s('accepted') })).toBe('orderStatus.partiallyRefunded');
    expect(statut({ AAA: s('cancelled'), BBB: s('cancelled') })).toBe('orderStatus.cancelled');
  });

  test('retrait, et livraison sans course connue : comme avant', () => {
    expect(statut({ AAA: s('completed') }, { mode: 'collect' })).toBe('orderStatus.completed');
    expect(statut({ AAA: s('accepted') }, { deliveryStatus: null })).toBe('orderStatus.preparing');
  });
});

describe('historique par compte', () => {
  const CLE = 'KEY_ORDER_HISTORY';
  const lus = async () => JSON.parse((await AsyncStorage.getItem(CLE)) || '[]').map((o) => o.id);
  const pause = () => new Promise((r) => setTimeout(r, 20));

  test('mis de côté au changement de compte, écran vidé, rendu au retour', async () => {
    await preparerCompte(1);
    await AsyncStorage.setItem(CLE, JSON.stringify([locale()]));
    const h = Rendre();
    mockR.effets.forEach((f) => f());
    await h.loadOrders();
    expect(Rendre().orders).toHaveLength(1);
    await preparerCompte(2);
    await pause();
    expect(await lus()).toEqual([]);
    expect(Rendre().orders).toEqual([]);
    await AsyncStorage.setItem(CLE, JSON.stringify([locale({ id: 2 })]));
    await preparerCompte(1);
    await pause();
    expect(await lus()).toEqual([CID]);
    expect(Rendre().orders.map((o) => o.id)).toEqual([CID]);
  });

  test('réponse du premier compte arrivée après le changement : jamais enregistrée', async () => {
    await preparerCompte(1);
    let repondre;
    getMarketplaceOrdersCompte.mockReturnValue(new Promise((r) => { repondre = r; }));
    const lecture = Rendre().loadOrders(); // aucun écouteur branché : seul le propriétaire protège
    await pause();
    await preparerCompte(2);
    repondre({ commandes: deux(), statuts: {} });
    await lecture;
    expect(await lus()).toEqual([]);
  });

  test('modifierHistorique : rien d\'écrit sans permission', async () => {
    expect(await modifierHistorique(() => [locale()], async () => false)).toBeNull();
    expect(await lus()).toEqual([]);
  });
});

describe('écrans', () => {
  const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8').replace(/\r\n/g, '\n');

  test('pourboire enregistré avec la commande et la course en attente, compris dans le total', () => {
    const src = lire('screens/cart/CartScreen.js');
    expect(src).toContain('total: Math.max(0, subtotal - remiseLivraison) + deliveryFee + tip,');
    expect(src).toContain('total: order.total, mode,');
    expect(src).toContain('tip: deliveryTip || 0, creneau');
    expect(src).toContain('pourboire: p.course ? p.course.tip : null');
  });

  test('détail : ligne pourboire, et jamais « Gratuit » sans frais connus', () => {
    const src = lire('screens/cart/orders/DetailCommande.js');
    expect(src).toContain('detailOrder.depuisServeur && detailOrder.deliveryFee == null ? null');
    expect(src).toMatch(/detailOrder\.tip > 0 \? \([\s\S]{0,160}t\('cart\.tip'/);
    fs.readdirSync(path.join(__dirname, '..', 'locales')).filter((f) => f.endsWith('.json'))
      .forEach((f) => expect(JSON.parse(lire(`locales/${f}`)).cart.tip).toBeTruthy());
  });
});
