// Achat payé sur le site ou l'app Pearl Streets : l'article de mes listes se coche seul dans Pearl List.
import fs from 'fs';
import path from 'path';

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
}));
const mockEcouteurs = {};
const mockEmis = [];
jest.mock('react-native', () => ({
  DeviceEventEmitter: {
    addListener: (n, f) => { (mockEcouteurs[n] = mockEcouteurs[n] || []).push(f); return { remove() {} }; },
    emit: (n) => { mockEmis.push(n); (mockEcouteurs[n] || []).forEach((f) => f()); },
  },
}));
jest.mock('../lib/changementCompte', () => ({ EVENEMENT_CHANGEMENT_COMPTE: 'COMPTE_CHANGE', KEY_BASCULE: 'SG_ITEMS__BASCULE', KEY_PROPRIETAIRE: 'SG_ITEMS__PROPRIETAIRE' }));
jest.mock('../lib/listesCompte', () => ({ KEY_LISTS: 'SG_LISTS', reconcilierListes: jest.fn(async () => null) }));
jest.mock('../lib/fileEnvois', () => ({ mettreOpsEnAttente: jest.fn(), marquerSynchroMaListe: jest.fn(async () => {}), rejouerFile: jest.fn() }));
jest.mock('../services/sharedLists', () => ({ editSharedList: jest.fn() }));
jest.mock('../lib/serieJoursStockage', () => ({ noterCoches: jest.fn(async () => {}) }));
let mockConnecte = true;
jest.mock('../lib/natif/reseau', () => ({ lireConnexion: jest.fn(async () => mockConnecte) }));
let mockJeton = 'x';
jest.mock('../services/api', () => ({ getTokens: jest.fn(async () => ({ access: mockJeton })) }));
let mockLire;
jest.mock('../services/orders', () => ({ getMarketplaceOrdersCompte: jest.fn(() => mockLire()) }));

const orders = require('../services/orders');
const { marquerSynchroMaListe } = require('../lib/fileEnvois');
const { reconcilierListes } = require('../lib/listesCompte');
const { noterCoches } = require('../lib/serieJoursStockage');
const A = require('../lib/achatsPearlStreets');

const T0 = 1798800000000; // premier passage
const MIN = 60000;
let horloge;
const art = (name, x = {}) => ({ id: `${T0 - 1000000}a${name}`, name, qty: 1, unit: 'u', crossed: false, selected: true, ...x });
const commande = (id, noms, x = {}) => ({
  order_id: id, status: 'new order', raw_status: 'new order', is_refunded: false, is_partially_refunded: false,
  created_at: new Date(T0 + 10 * MIN).toISOString(), category_slug: 'product_purchase', course_liste: null,
  products: noms.map((n, i) => ({ product_id: i, product_name: n, quantity: 1, indisponible: null })), ...x,
});
const serveur = (...c) => { mockLire = async () => ({ commandes: c, statuts: {} }); };
const ecrire = (id, items) => mockStore.set(`SG_ITEMS__${id}`, JSON.stringify(items));
const lire = (id = 'default') => JSON.parse(mockStore.get(`SG_ITEMS__${id}`));
const coches = (id) => lire(id).filter((x) => x.crossed).map((x) => x.name);
const passer = (x = {}) => A.cocherAchatsPearl({ force: true, ...x });

beforeEach(async () => {
  mockStore.clear();
  mockEmis.length = 0;
  mockConnecte = true;
  mockJeton = 'x';
  jest.clearAllMocks();
  A.oublierPassages();
  horloge = T0;
  jest.spyOn(Date, 'now').mockImplementation(() => horloge);
  mockStore.set('SG_ITEMS__PROPRIETAIRE', '7');
  ecrire('default', [art('Lait'), art('Pain')]);
  serveur();
  await passer(); // repère
  horloge = T0 + 20 * MIN;
});
afterEach(() => jest.restoreAllMocks());

describe('rapprochement prudent', () => {
  test.each([
    ['Lait', 'Lait demi-écrémé 1L'], ['Tomates', 'Tomate grappe'], ['Café', 'Café moulu 250 g'], ['Gel douche', 'Gel douche lavande'],
    ['Fromage blanc', 'Fromage blanc'], ['牛奶', '牛奶 1L'],
  ])('%s est coché par %s', (a, p) => expect(A.scoreAchat({ name: a }, p)).toBeGreaterThanOrEqual(70));
  test.each([
    ['Eau', 'Eau de Javel'], ['Lait', 'Chocolat au lait'], ['Lait', 'Savon au lait'], ['Lait', 'Lait corporel'], ['Lait', 'Lait de coco'], ['Lait', 'Lait concentré'],
    ['Pommes', 'Pommes de terre'], ['Pain', 'Pain au chocolat'], ['Eau', 'Eau micellaire'], ['Fromage', 'Fromage blanc'], ['Chou', 'Chou-fleur'],
    ['Citron', 'Citron vert'], ['Crème', 'Crème hydratante'], ['Beurre', 'Beurre de karité'], ['', 'Lait'], ['Lait', ''],
  ])('%s n’est pas coché par %s', (a, p) => expect(A.scoreAchat({ name: a }, p)).toBe(0));
  test('hors du français : même nom seulement', () => {
    expect(A.scoreAchat({ name: 'Milk' }, 'Milk chocolate', 'en')).toBe(0);
    expect(A.scoreAchat({ name: 'Milk' }, 'Milk 1L', 'en')).toBe(101);
    expect(A.scoreAchat({ name: 'Milk', matchFor: 'Milk', matchNames: ['Lait'] }, 'Lait', 'en')).toBe(101);
  });
  test('une ligne coche un article au plus, le plus proche', () => {
    const r = A.cocherLignes([art('Lait'), art('Lait demi-écrémé')], ['Lait demi-écrémé'], T0, 'fr');
    expect(r.filter((x) => x.crossed).map((x) => x.name)).toEqual(['Lait demi-écrémé']);
  });
});

describe('passage', () => {
  test('commande payée : article coché, compte et série prévenus', async () => {
    serveur(commande('A1', ['Lait demi-écrémé 1L']));
    expect(await passer()).toEqual({ nouvelles: 1, bientot: false });
    expect(lire()[0]).toMatchObject({ crossed: true, selected: false, crossedAt: horloge });
    expect(coches()).toEqual(['Lait']);
    expect(mockStore.get('SG_ITEMS')).toBe(mockStore.get('SG_ITEMS__default'));
    expect(marquerSynchroMaListe).toHaveBeenCalledWith(true);
    expect(mockEmis).toContain('LISTS_UPDATED');
  });
  test('premier passage : commandes antérieures jamais cochées', async () => {
    mockStore.delete(A.CLE_ACHATS);
    horloge = T0 + 15 * MIN;
    serveur(commande('A1', ['Lait']));
    expect(await passer()).toBeNull();
    await passer();
    expect(coches()).toEqual([]);
  });
  test('jamais traitée deux fois : décoché à la main, il reste décoché', async () => {
    serveur(commande('A1', ['Lait']));
    await passer();
    ecrire('default', [art('Lait')]);
    await passer();
    expect(coches()).toEqual([]);
  });
  test.each([
    ['annulée', { status: 'cancelled', raw_status: 'cancelled' }], ['annulée par la boutique', { raw_status: 'cancelled_by_pro' }],
    ['remboursée', { is_refunded: true }], ['remboursée en partie', { is_partially_refunded: true }],
    ['en attente de paiement', { raw_status: 'awaiting_payment', status: 'awaiting_payment' }],
    ['restaurant', { category_slug: 'food_drink' }], ['sans rayon', { category_slug: '' }],
    ['course Pearl List', { course_liste: { id: 1 } }], ['sans date', { created_at: null }],
  ])('%s : rien', async (_, x) => {
    serveur(commande('A1', ['Lait'], x));
    await passer();
    expect(coches()).toEqual([]);
  });
  test('payée plus tard : reprise au passage suivant', async () => {
    serveur(commande('A1', ['Lait'], { raw_status: 'awaiting_payment' }));
    await passer();
    serveur(commande('A1', ['Lait']));
    await passer();
    expect(coches()).toEqual(['Lait']);
  });
  test('toute neuve : relue une minute après', async () => {
    horloge = T0 + 10 * MIN + 10000;
    serveur(commande('A1', ['Lait']));
    expect(await passer()).toEqual({ nouvelles: 0, bientot: true });
    horloge += MIN;
    await passer();
    expect(coches()).toEqual(['Lait']);
  });
  test('passée dans Pearl List sur cet appareil : écartée ; copie du serveur : gardée', async () => {
    mockStore.set('KEY_ORDER_HISTORY', JSON.stringify([{ marketplaceOrderIds: ['A1'] }, { marketplaceOrderIds: ['A2'], depuisServeur: true }]));
    serveur(commande('A1', ['Lait']), commande('A2', ['Pain']));
    await passer();
    expect(coches()).toEqual(['Pain']);
  });
  test('article ajouté ou remis après l’achat, ou sans date connue : pas coché', async () => {
    ecrire('default', [art('Lait', { id: `${T0 + 15 * MIN}x` }), art('Pain', { crossedAt: T0 + 12 * MIN }), art('Riz', { id: 'p_abc' })]);
    serveur(commande('A1', ['Lait', 'Pain', 'Riz']));
    await passer();
    expect(coches()).toEqual([]);
  });
  test('remis à acheter par la recherche ou les Menus après l’achat : pas recoché', async () => {
    const { ajouterArticle } = require('../lib/rechercheGlobale');
    ecrire('default', ajouterArticle([art('Lait', { crossed: true, crossedAt: T0 - MIN })], 'Lait').items);
    expect(lire()[0].crossedAt).toBe(horloge);
    serveur(commande('c1', ['Lait demi-écrémé 1L']));
    await passer();
    expect(coches()).toEqual([]);
    expect(fs.readFileSync(path.join(__dirname, '../lib/menus/shopping.js'), 'utf8')).toContain('base[idx].crossed ? { crossedAt: Date.now() }');
  });
  test('ligne indisponible : rien', async () => {
    const c = commande('A1', ['Lait']);
    c.products[0].indisponible = { raison: 'x' };
    serveur(c);
    await passer();
    expect(coches()).toEqual([]);
  });
  test('listes nommées à moi, jamais une liste reçue', async () => {
    mockStore.set('SG_LISTS', JSON.stringify([{ id: 'default' }, { id: 'l_a' }, { id: 'l_b', shared: true }]));
    ecrire('l_a', [art('Lait')]);
    ecrire('l_b', [art('Lait')]);
    serveur(commande('A1', ['Lait']));
    expect((await passer()).nouvelles).toBe(2);
    expect([coches('default'), coches('l_a'), coches('l_b')]).toEqual([['Lait'], ['Lait'], []]);
    expect(reconcilierListes).toHaveBeenCalled();
  });
  test('liste illisible : intacte, les autres sont faites', async () => {
    mockStore.set('SG_LISTS', JSON.stringify([{ id: 'default' }, { id: 'l_a' }]));
    mockStore.set('SG_ITEMS__default', '{abc');
    ecrire('l_a', [art('Lait')]);
    serveur(commande('A1', ['Lait']));
    await passer();
    expect(mockStore.get('SG_ITEMS__default')).toBe('{abc');
    expect(coches('l_a')).toEqual(['Lait']);
  });
});

describe('réseau et compte', () => {
  test('un seul appel, au plus toutes les 3 minutes', async () => {
    orders.getMarketplaceOrdersCompte.mockClear();
    await Promise.all([A.cocherAchatsPearl(), A.cocherAchatsPearl()]);
    await A.cocherAchatsPearl();
    expect(orders.getMarketplaceOrdersCompte).toHaveBeenCalledTimes(1);
    horloge += A.DELAI_PASSAGES_MS;
    await A.cocherAchatsPearl();
    expect(orders.getMarketplaceOrdersCompte).toHaveBeenCalledTimes(2);
  });
  test('sans compte ou hors connexion : aucun appel ; serveur muet ou en erreur : rien', async () => {
    orders.getMarketplaceOrdersCompte.mockClear();
    mockConnecte = false;
    expect(await passer()).toBeNull();
    mockConnecte = true;
    mockJeton = null;
    expect(await passer()).toBeNull();
    expect(orders.getMarketplaceOrdersCompte).not.toHaveBeenCalled();
    mockJeton = 'x';
    mockLire = async () => null;
    expect(await passer()).toBeNull();
    mockLire = async () => { throw new Error('x'); };
    expect(await passer()).toBeNull();
  });
  test.each([['COMPTE_CHANGE', '8'], ['USER_DATA_CLEARED', null]])('%s pendant la lecture : rien n’est écrit', async (evenement, suivant) => {
    const avant = mockStore.get(A.CLE_ACHATS);
    mockLire = async () => {
      if (suivant) mockStore.set('SG_ITEMS__PROPRIETAIRE', suivant); else mockStore.delete('SG_ITEMS__PROPRIETAIRE');
      require('react-native').DeviceEventEmitter.emit(evenement);
      return { commandes: [commande('A1', ['Lait'])] };
    };
    expect(await passer()).toBeNull();
    expect(coches()).toEqual([]);
    expect(mockStore.get(A.CLE_ACHATS)).toBe(avant);
  });
});

describe('carte', () => {
  test('« Annuler » remet exactement ces articles, sauf ceux changés depuis', async () => {
    ecrire('default', [art('Lait', { selected: false }), art('Pain'), art('Riz', { crossed: true, crossedAt: 5 })]);
    serveur(commande('A1', ['Lait', 'Pain']));
    await passer();
    expect((await A.lireCochesAchats()).map((c) => c.article.name)).toEqual(['Lait', 'Pain']);
    // Pain décoché puis recoché à la main.
    ecrire('default', lire().map((x) => (x.name === 'Pain' ? { ...x, crossedAt: horloge + 1 } : x)));
    const coche = horloge;
    horloge += MIN;
    noterCoches.mockClear();
    await A.annulerCochesAchats();
    expect(coches()).toEqual(['Pain', 'Riz']);
    expect(lire()[0]).toMatchObject({ selected: false, crossed: false, crossedAt: horloge });
    expect(noterCoches.mock.calls[0][0]).toContainEqual({ n: -1, quand: coche });
    expect(await A.lireCochesAchats()).toEqual([]);
    await passer();
    expect(coches()).toEqual(['Pain', 'Riz']);
  });
  test('« Annuler » marche aussi quand la synchro a gardé la date d’un autre appareil', async () => {
    serveur(commande('c1', ['Lait demi-écrémé 1L']));
    await passer();
    ecrire('default', lire().map((x) => (x.crossed ? { ...x, crossedAt: x.crossedAt - MIN } : x)));
    await A.annulerCochesAchats();
    expect(coches()).toEqual([]);
  });
  test('« Fermer » : les articles restent cochés', async () => {
    serveur(commande('A1', ['Lait']));
    await passer();
    await A.oublierCochesAchats();
    expect(await A.lireCochesAchats()).toEqual([]);
    expect(coches()).toEqual(['Lait']);
  });
  test('saisie en attente écrite avant la coche', async () => {
    serveur(commande('A1', ['Lait', 'Riz']));
    await passer({ avantEcriture: async () => ecrire('default', [art('Lait'), art('Riz')]) });
    expect(coches()).toEqual(['Lait', 'Riz']);
  });
  test('branchée dans Ma Liste, texte dans les 13 langues', () => {
    const src = fs.readFileSync(path.join(__dirname, '../screens/list/ListScreen.js'), 'utf8');
    expect(src).toContain('actif={ecranVisible && isLoggedIn && !readOnly} vider={viderSaisie}');
    const textes = fs.readdirSync(path.join(__dirname, '../locales')).filter((f) => f.endsWith('.json'))
      .map((f) => require(`../locales/${f}`).listScreen.achatPearlCoche);
    expect(new Set(textes).size).toBe(13);
    textes.forEach((x) => { expect(x).toContain('{{noms}}'); expect(x).not.toMatch(/[—–]/); });
  });
});
