// Favoris communs Pearl List / Pearl Streets : fusion à trois, échanges, comptes et pannes.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
  multiRemove: jest.fn(async (ks) => { ks.forEach((k) => mockStore.delete(k)); }),
}));
const mockSession = { id: 7, jeton: null };
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async () => (mockSession.id ? JSON.stringify({ id: mockSession.id }) : null)),
}));
// Faux Pearl Streets : catalogue (id -> nom, visible) et favoris du compte.
const mockPS = {};
const mockCorps = () => {
  const liste = (g) => [...mockPS.favoris[g]].map((id) => {
    const x = mockPS.catalogue[g][id];
    return { id, nom: x.visible === false ? '' : x.nom, visible: x.visible !== false, ...(g === 'produits' ? { prix: 2, detail: 'd', boutique_id: 1 } : {}) };
  });
  return { status: true, data: { boutiques: liste('boutiques'), produits: liste('produits') } };
};
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => (mockSession.id ? { access: `j${mockSession.jeton || mockSession.id}` } : null)),
  compteDuJeton: (t) => t.slice(1),
  auChangementDeSession: (fn) => { global.surSession = fn; },
  apiJsonWithStatus: jest.fn(async (methode, _c, corps) => {
    mockPS.appels.push(methode);
    if (mockPS.pendant) await mockPS.pendant(methode);
    if (mockPS.panne === methode || mockPS.panne === 'tout') throw new Error('reseau');
    if (mockPS.reponse) return mockPS.reponse;
    if (methode === 'POST') {
      mockPS.envois.push(corps);
      for (const g of ['boutiques', 'produits']) {
        corps.ajouts[g].forEach((id) => { if (mockPS.catalogue[g][id] && mockPS.catalogue[g][id].visible !== false) mockPS.favoris[g].add(id); });
        corps.retraits[g].forEach((id) => mockPS.favoris[g].delete(id));
      }
    }
    if (mockPS.reponsePerdue && methode === 'POST') throw new Error('delai');
    return { ok: true, status: 200, data: mockCorps() };
  }),
}));
const mockNoms = { boutiques: new Map(), produits: new Map() };
jest.mock('../lib/shopsCache', () => ({ idsParNom: () => mockNoms }));
let mockOwner = '7';
jest.mock('../lib/menus/storage', () => {
  let valeur = null;
  return {
    loadFavoris: async () => valeur,
    updateFavoris: async (fn) => { valeur = fn(valeur); return { ok: true, value: valeur }; },
    readSyncState: async () => ({ owner: mockOwner }),
    vider: () => { valeur = null; },
  };
});

import { KEY_FAVORIS_COMMUNS, modifierFavoris, reconcilierFavoris, viderFavoris } from '../lib/favorisCompte';
import { MAX_ENVOI, cleanEtat, fusionnerCommuns, lireFavorisServeur } from '../lib/favorisCommuns';
import { DELAI_MIN_MS, demanderFavorisCommuns, oublierFavorisCommuns } from '../services/favorisCommuns';
const menus = require('../lib/menus/storage');

const B = 'KEY_FAV_SHOPS';
const P = 'KEY_FAV_PRODUCTS';
const lire = (k) => JSON.parse(mockStore.get(k) || '[]');
const produits = () => lire(P).map((p) => p.name || p).sort();
const poser = (k, v) => mockStore.set(k, JSON.stringify(v));
const passer = async () => {
  oublierFavorisCommuns();
  await demanderFavorisCommuns();
  await reconcilierFavoris();
};
const aimer = (name, id) => modifierFavoris(P, (l) => [...l, { name, detail: '', price: 1, unitPrice: '' }], { id, name });
const retirer = (name, id) => modifierFavoris(P, (l) => l.filter((x) => x.name !== name), id ? { id, name } : null);
const connaitre = (g, nom, ...ids) => mockNoms[g].set(nom, new Set(ids.map(String)));
const chez = (g) => [...mockPS.favoris[g]].sort();

beforeEach(() => {
  mockStore.clear();
  menus.vider();
  Object.assign(mockSession, { id: 7, jeton: null });
  mockOwner = '7';
  Object.assign(mockPS, {
    appels: [], envois: [], panne: null, reponse: null, pendant: null, reponsePerdue: false,
    favoris: { boutiques: new Set(), produits: new Set() },
    catalogue: {
      boutiques: { 1: { nom: 'Le Fournil' }, 2: { nom: 'Bio Nord' } },
      produits: { 5: { nom: 'Café' }, 9: { nom: 'Café' }, 6: { nom: 'Thé' }, 8: { nom: 'Lait' } },
    },
  });
  mockNoms.boutiques.clear();
  mockNoms.produits.clear();
  oublierFavorisCommuns();
});
afterAll(() => oublierFavorisCommuns());

test('premier passage : union des deux côtés, aucun retrait ; rien à envoyer ensuite', async () => {
  poser(B, ['Bio Nord']);
  poser(P, [{ name: 'Lait' }, 'Ancien format']);
  connaitre('boutiques', 'Bio Nord', 2);
  connaitre('produits', 'Lait', 8);
  mockPS.favoris.boutiques.add(1);
  mockPS.favoris.produits.add(6);
  await passer();
  expect(lire(B).sort()).toEqual(['Bio Nord', 'Le Fournil']);
  expect(produits()).toEqual(['Ancien format', 'Lait', 'Thé']);
  expect(lire(P).find((p) => p.name === 'Thé')).toEqual({ name: 'Thé', detail: 'd', price: 2, unitPrice: '' });
  expect(chez('boutiques')).toEqual([1, 2]);
  expect(chez('produits')).toEqual([6, 8]);
  mockPS.appels = [];
  await passer();
  expect(mockPS.appels).toEqual(['GET']);
});

test('retrait dans Pearl Streets retiré ici, retrait ici retiré là-bas', async () => {
  mockPS.favoris.produits = new Set([6, 8]);
  await passer();
  mockPS.favoris.produits.delete(6);
  await retirer('Lait');
  await passer();
  expect(produits()).toEqual([]);
  expect(chez('produits')).toEqual([]);
});

test('dernier favori retiré dans Pearl Streets : retiré ici tout de suite', async () => {
  mockPS.favoris.produits.add(6);
  await passer();
  mockPS.favoris.produits.clear();
  await passer();
  expect(produits()).toEqual([]);
});

test('plusieurs favoris disparus d un coup : gardés à la première lecture, retirés à la seconde', async () => {
  mockPS.favoris.produits = new Set([6, 8]);
  await passer();
  mockPS.favoris.produits.clear();
  await passer();
  expect(produits()).toEqual(['Lait', 'Thé']);
  await passer();
  expect(produits()).toEqual([]);
});

test('panne, route absente ou réponse illisible : rien ne change', async () => {
  mockPS.favoris.produits = new Set([6, 8]);
  await passer();
  const avant = mockStore.get(P);
  for (const reponse of [
    { ok: false, status: 404, data: null },
    { ok: false, status: 500, data: mockCorps() },
    { ok: true, status: 200, data: null },
    { ok: true, status: 200, data: {} },
    { ok: true, status: 200, data: { status: true, data: { boutiques: [] } } },
    { ok: true, status: 200, data: { status: true, data: { boutiques: [], produits: [{ nom: 'Thé' }] } } },
  ]) {
    mockPS.reponse = reponse;
    await passer();
    expect(mockStore.get(P)).toBe(avant);
  }
  mockPS.reponse = null;
  mockPS.panne = 'tout';
  await passer();
  expect(mockStore.get(P)).toBe(avant);
  expect(mockPS.envois).toEqual([]);
});

test('envoi échoué : rejoué, et jamais pris pour un retrait', async () => {
  await aimer('Lait', 8);
  mockPS.panne = 'POST';
  await passer();
  await passer();
  expect(produits()).toEqual(['Lait']);
  mockPS.panne = null;
  await passer();
  expect(chez('produits')).toEqual([8]);
});

test('réponse de l envoi perdue puis favori retiré ici : retiré là-bas, pas ramené', async () => {
  await aimer('Lait', 8);
  mockPS.reponsePerdue = true;
  await passer();
  expect(chez('produits')).toEqual([8]);
  mockPS.reponsePerdue = false;
  await retirer('Lait');
  await passer();
  expect(produits()).toEqual([]);
  expect(chez('produits')).toEqual([]);
});

test('cœur touché pendant l envoi : le dernier geste gagne', async () => {
  await aimer('Lait', 8);
  mockPS.pendant = async (m) => { if (m === 'POST') { mockPS.pendant = null; await retirer('Lait', 8); } };
  await passer();
  expect(produits()).toEqual([]);
  await passer();
  expect(chez('produits')).toEqual([]);
  // Et l'inverse : remis pendant l'envoi du retrait.
  await aimer('Lait', 8);
  await passer();
  await retirer('Lait', 8);
  mockPS.pendant = async (m) => { if (m === 'POST') { mockPS.pendant = null; await aimer('Lait', 8); } };
  await passer();
  await passer();
  expect(produits()).toEqual(['Lait']);
  expect(chez('produits')).toEqual([8]);
});

test('non montrable : ni ajouté, ni retiré', async () => {
  mockPS.favoris.produits = new Set([6, 8]);
  mockPS.catalogue.produits[6].visible = false;
  await passer();
  expect(produits()).toEqual(['Lait']);
  mockPS.catalogue.produits[8].visible = false;
  await passer();
  expect(produits()).toEqual(['Lait']);
  expect(chez('produits')).toEqual([6, 8]);
});

test('changement de nom ou de langue : aucun retrait, aucun doublon, retrait toujours possible', async () => {
  mockPS.favoris.produits = new Set([6]);
  await passer();
  mockPS.catalogue.produits[6].nom = 'Tea';
  await passer();
  expect(produits()).toEqual(['Thé']);
  expect(chez('produits')).toEqual([6]);
  await retirer('Thé');
  await passer();
  expect(chez('produits')).toEqual([]);
});

describe('deux produits du même nom', () => {
  test('nom ambigu : gardé ici, jamais envoyé au hasard ; le produit touché, lui, part', async () => {
    connaitre('produits', 'Café', 5, 9);
    poser(P, [{ name: 'Café' }]);
    await passer();
    expect(mockPS.envois).toEqual([]);
    expect(produits()).toEqual(['Café']);
    await retirer('Café');
    await aimer('Café', 9);
    await passer();
    expect(chez('produits')).toEqual([9]);
  });
  test('un seul des deux retiré là-bas : le nom reste ici', async () => {
    mockPS.favoris.produits = new Set([5, 9]);
    await passer();
    expect(produits()).toEqual(['Café']);
    mockPS.favoris.produits.delete(5);
    await passer();
    expect(produits()).toEqual(['Café']);
  });
  test('retiré ici sans savoir lequel : aucun retiré là-bas, et il ne revient pas', async () => {
    mockPS.favoris.produits = new Set([5, 9]);
    await passer();
    await retirer('Café');
    await passer();
    await passer();
    expect(produits()).toEqual([]);
    expect(chez('produits')).toEqual([5, 9]);
  });
  test('un seul favori de ce nom, cœur touché sur son homonyme : retiré là-bas aussi', async () => {
    mockPS.favoris.produits = new Set([5]);
    await passer();
    await retirer('Café', 9);
    await passer();
    await passer();
    expect(produits()).toEqual([]);
    expect(chez('produits')).toEqual([]);
  });
  test('retiré ici en touchant l un : celui-là seulement', async () => {
    mockPS.favoris.produits = new Set([5, 9]);
    await passer();
    await retirer('Café', 9);
    await passer();
    await passer();
    expect(produits()).toEqual([]);
    expect(chez('produits')).toEqual([5]);
  });
});

test('ajout ignoré par le serveur : gardé ici, pas renvoyé à chaque passage', async () => {
  await aimer('Inconnu', 999);
  await passer();
  await passer();
  expect(mockPS.envois.length).toBe(1);
  expect(produits()).toEqual(['Inconnu']);
});

test('changement de compte : remis à zéro, réponse en retard sans effet', async () => {
  mockPS.favoris.produits = new Set([6, 8]);
  await passer();
  mockPS.pendant = async () => {
    mockPS.pendant = null;
    global.surSession();
    await viderFavoris(async () => { menus.vider(); mockOwner = '8'; });
    mockSession.id = 8;
  };
  await passer();
  expect(produits()).toEqual([]);
  expect(mockStore.has(KEY_FAVORIS_COMMUNS)).toBe(false);
  expect(chez('produits')).toEqual([6, 8]);
  mockPS.favoris.produits = new Set([5]);
  await passer();
  expect(produits()).toEqual(['Café']);
  expect(mockPS.envois).toEqual([]);
});

test('appareil ou jetons d un autre compte : aucun échange', async () => {
  poser(P, [{ name: 'Lait' }]);
  connaitre('produits', 'Lait', 8);
  mockOwner = '8';
  await passer();
  mockOwner = '7';
  mockSession.jeton = '8';
  mockPS.appels = [];
  await passer();
  expect(mockPS.appels).toEqual([]);
  expect(mockPS.envois).toEqual([]);
});

test('délai minimal entre deux passages, sauf après un cœur ; passages simultanés réunis', async () => {
  await Promise.all([demanderFavorisCommuns(), demanderFavorisCommuns()]);
  demanderFavorisCommuns();
  expect(mockPS.appels).toEqual(['GET']);
  await aimer('Lait', 8);
  await reconcilierFavoris();
  await demanderFavorisCommuns();
  expect(mockPS.appels).toEqual(['GET', 'GET', 'POST']);
  expect(DELAI_MIN_MS).toBeGreaterThanOrEqual(10000);
});

test('route absente : pause, même après un cœur', async () => {
  mockPS.reponse = { ok: false, status: 404, data: null };
  await demanderFavorisCommuns();
  await aimer('Lait', 8);
  await reconcilierFavoris();
  await demanderFavorisCommuns();
  expect(mockPS.appels).toEqual(['GET']);
});

describe('fusion pure', () => {
  const vide = lireFavorisServeur({ status: true, data: { boutiques: [], produits: [] } });
  test('au plus 200 ids par envoi, la suite au passage suivant', () => {
    const noms = Array.from({ length: 250 }, (_, i) => `B${i}`);
    const o = { chercher: (g, n) => (g === 'boutiques' ? n.slice(1) : null) };
    const un = fusionnerCommuns({ boutiques: noms, produits: [] }, vide, null, o);
    expect(un.envoi.ajouts.boutiques).toHaveLength(MAX_ENVOI);
    expect(un.relire).toBe(true);
    const recu = lireFavorisServeur({ status: true, data: { boutiques: un.envoi.ajouts.boutiques.map((id) => ({ id, nom: `B${id}`, visible: true })), produits: [] } });
    const deux = fusionnerCommuns({ boutiques: noms, produits: [] }, recu, un.etat, o);
    expect(deux.envoi.ajouts.boutiques).toHaveLength(50);
    expect(deux.listes.boutiques).toBe(noms);
  });
  test('favoris absents du stockage ou état abîmé : aucun retrait', () => {
    const etat = cleanEtat({ boutiques: { commun: { 1: 'A' } }, produits: 'x' });
    const S = lireFavorisServeur({ status: true, data: { boutiques: [{ id: 1, nom: 'A', visible: true }], produits: [] } });
    const r = fusionnerCommuns({ boutiques: undefined, produits: undefined }, S, etat);
    expect(r.envoi).toBe(null);
    expect(r.listes.boutiques).toEqual(['A']);
  });
});
