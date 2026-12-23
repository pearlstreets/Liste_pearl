// Favoris (boutiques et produits), Pearl One et listes nommées à la connexion et à la déconnexion :
// parcours complets avec un faux serveur qui, comme le vrai, enregistre sans fusionner.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
  multiRemove: jest.fn(async (ks) => { ks.forEach((k) => mockStore.delete(k)); }),
  multiSet: jest.fn(async (p) => { p.forEach(([k, v]) => mockStore.set(k, v)); }),
  getAllKeys: jest.fn(async () => [...mockStore.keys()]),
}));

const mockSecret = new Map();
const mockServeur = { comptes: {}, horsLigne: false, membre: {}, lectures: 0, attente: null };
const mockCompte = () => {
  const id = mockSecret.has('KEY_AUTH') ? JSON.parse(mockSecret.get('KEY_AUTH')).id : null;
  if (!mockServeur.comptes[id]) mockServeur.comptes[id] = { version: 0, data: {} };
  return mockServeur.comptes[id];
};
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async (k) => mockSecret.get(k) || null),
  setSecureItem: jest.fn(async (k, v) => { mockSecret.set(k, v); }),
  removeSecureItem: jest.fn(async (k) => { mockSecret.delete(k); }),
  removeSecureItems: jest.fn(async () => { mockSecret.clear(); }),
  SECURE_KEYS: [],
}));
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => (mockSecret.has('JETON') ? { access: mockSecret.get('JETON') } : null)),
  saveTokens: jest.fn(async (a) => { mockSecret.set('JETON', a); }),
  clearTokens: jest.fn(async () => { mockSecret.delete('JETON'); }),
  apiPost: jest.fn(async () => ({})),
  apiPut: jest.fn(async () => ({})),
  apiUpload: jest.fn(async () => ({})),
  apiDeleteWithStatus: jest.fn(async () => ({ ok: false })),
  apiGet: jest.fn(async () => {
    mockServeur.lectures++;
    const jeton = mockSecret.get('JETON');
    if (mockServeur.attente) await mockServeur.attente;
    return { data: { is_member: !!mockServeur.membre[jeton] } };
  }),
  apiJsonWithStatus: jest.fn(async (methode, _chemin, corps) => {
    if (mockServeur.horsLigne) throw new Error('hors ligne');
    const c = mockCompte();
    const etat = () => ({ version: c.version, updated_at: null, data: JSON.parse(JSON.stringify(c.data)) });
    if (methode === 'GET') return { ok: true, status: 200, data: etat() };
    if (corps.base_version !== c.version) return { ok: false, status: 409, data: etat() };
    c.version += 1;
    c.data = JSON.parse(JSON.stringify(corps.data));
    return { ok: true, status: 200, data: etat() };
  }),
}));
jest.mock('react-native', () => ({
  DeviceEventEmitter: { emit: jest.fn(), addListener: jest.fn(() => ({ remove: () => {} })) },
  Platform: { OS: 'ios', select: (o) => o.ios },
}));

import * as auth from '../services/auth';
import { requestMenusSync, _resetMenusSyncForTests } from '../services/menusSync';
import * as pearlOne from '../services/pearlOne';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { modifierFavoris, reconcilierFavoris } from '../lib/favorisCompte';
import { MENUS_KEY, applySyncEntries, loadFavoris, readSyncState } from '../lib/menus/storage';

const connecter = async (id) => {
  await auth.finaliserConnexion({ status: true, access_token: `jeton-${id}`, user: { id } });
  await requestMenusSync();
  await requestMenusSync();
};
const deconnecter = async () => {
  const r = await auth.listerDonneesNonSauvegardees();
  await auth.logoutUser({ menusFlushed: true });
  await auth.clearLocalUserData({ menusFlushed: true });
  return r.perdues;
};
const lire = (k) => JSON.parse(mockStore.get(k) || '[]');
const boutiques = () => [...lire('KEY_FAV_SHOPS')].sort();
const produits = () => lire('KEY_FAV_PRODUCTS').map((p) => p.name || p).sort();
const produit = (name) => ({ name, detail: '1 L', price: 2, unitPrice: '' });
const poser = (b, p = []) => {
  mockStore.set('KEY_FAV_SHOPS', JSON.stringify(b));
  mockStore.set('KEY_FAV_PRODUCTS', JSON.stringify(p));
};
// Deux téléphones : le contenu de l'un est rangé, celui de l'autre remis.
const telephones = {};
let courant = 'A';
const passerAu = (nom) => {
  telephones[courant] = [[...mockStore], [...mockSecret]];
  const [s, k] = telephones[nom] || [[], []];
  mockStore.clear();
  mockSecret.clear();
  s.forEach(([a, b]) => mockStore.set(a, b));
  k.forEach(([a, b]) => mockSecret.set(a, b));
  courant = nom;
  _resetMenusSyncForTests();
};

beforeEach(async () => {
  mockStore.clear();
  mockSecret.clear();
  Object.assign(mockServeur, { comptes: {}, horsLigne: false, membre: {}, lectures: 0, attente: null });
  for (const k of Object.keys(telephones)) delete telephones[k];
  courant = 'A';
  _resetMenusSyncForTests();
  await pearlOne.oublierPearlOne();
});

describe('favoris gardés avec le compte', () => {
  test('retrouvés après déconnexion puis reconnexion, rien annoncé comme perdu', async () => {
    poser(['Bio Nord', 'Le Fournil'], [produit('Lait'), 'Ancien format']);
    await connecter(7);
    const perdues = await deconnecter();
    expect(perdues).toEqual([]);
    expect(boutiques()).toEqual([]);
    await connecter(7);
    expect(boutiques()).toEqual(['Bio Nord', 'Le Fournil']);
    expect(produits()).toEqual(['Ancien format', 'Lait']);
    expect(lire('KEY_FAV_PRODUCTS').find((p) => p.name === 'Lait')).toEqual(produit('Lait'));
  });

  test('un autre compte ne reçoit jamais les favoris du précédent', async () => {
    poser(['Bio Nord'], [produit('Lait')]);
    await connecter(7);
    await deconnecter();
    await connecter(8);
    expect(boutiques()).toEqual([]);
    // Changement de compte sans déconnexion (session expirée).
    poser(['Boutique de 8']);
    await requestMenusSync();
    await connecter(9);
    expect(boutiques()).toEqual([]);
    expect(produits()).toEqual([]);
    expect(JSON.stringify(mockServeur.comptes[9].data)).not.toContain('Boutique de 8');
  });

  test('deux téléphones : ajouts réunis, retrait respecté partout', async () => {
    poser(['Commune', 'De A'], [produit('Lait')]);
    await connecter(7);
    passerAu('B');
    poser(['Commune', 'De B']);
    await connecter(7);
    expect(boutiques()).toEqual(['Commune', 'De A', 'De B']);
    // B retire « Commune » ; A ajoute autre chose sans avoir relu le compte.
    poser(boutiques().filter((n) => n !== 'Commune'), lire('KEY_FAV_PRODUCTS'));
    await requestMenusSync();
    passerAu('A');
    poser([...boutiques(), 'Nouvelle A'], lire('KEY_FAV_PRODUCTS'));
    await requestMenusSync();
    expect(boutiques()).toEqual(['De A', 'De B', 'Nouvelle A']);
    passerAu('B');
    await requestMenusSync();
    expect(boutiques()).toEqual(['De A', 'De B', 'Nouvelle A']);
    expect(produits()).toEqual(['Lait']);
  });

  test('favoris de l autre téléphone reçus pendant la fusion : ajout et retrait gardés', async () => {
    poser(['Commune', 'De A']);
    await connecter(7);
    const { owner, stamps } = await readSyncState();
    const avant = await loadFavoris();
    const { Commune, ...reste } = avant.boutiques;
    const recu = {
      ...avant,
      boutiques: { ...reste, 'De B': { u: Date.now() } },
      retraits: { ...avant.retraits, boutiques: { Commune: Commune.u + 1 } },
    };
    // La réponse du compte arrive juste après la lecture du compte par la fusion, avant son écriture.
    const lireVrai = AsyncStorage.getItem.getMockImplementation();
    let compteLu = false;
    let reception = null;
    AsyncStorage.getItem.mockImplementation(async (k) => {
      if (k === MENUS_KEY.favoris) compteLu = true;
      else if (k === MENUS_KEY.sync && compteLu && !reception)
        reception = applySyncEntries({ owner, entries: { favoris: { v: recu, u: Date.now() } }, stamps, dirty: [] });
      return lireVrai(k);
    });
    try {
      await modifierFavoris('KEY_FAV_SHOPS', (l) => [...l, 'Nouvelle A']);
      await reconcilierFavoris();
    } finally {
      AsyncStorage.getItem.mockImplementation(lireVrai);
    }
    expect((await reception).applied).toEqual(['favoris']);
    const compte = await loadFavoris();
    expect(Object.keys(compte.boutiques).sort()).toEqual(['De A', 'De B', 'Nouvelle A']);
    expect(compte.retraits.boutiques.Commune).toBeGreaterThan(0);
    expect(boutiques()).toEqual(['De A', 'De B', 'Nouvelle A']);
  });
});

describe('déconnexion : seulement ce qui serait vraiment perdu', () => {
  const listeNommee = () => {
    mockStore.set('SG_LISTS', JSON.stringify([{ id: 'default', name: '' }, { id: 'l2', name: 'Fête' }]));
    mockStore.set('SG_ITEMS__l2', JSON.stringify([{ name: 'Lait', qty: 1 }]));
  };
  test('liste nommée jamais encore envoyée : elle part, et n est pas annoncée', async () => {
    await connecter(7);
    listeNommee();
    expect(await deconnecter()).toEqual([]);
    expect(mockServeur.comptes[7].data.listes.v.listes.l2.name).toBe('Fête');
  });
  test('hors ligne : listes et favoris annoncés', async () => {
    await connecter(7);
    listeNommee();
    poser(['Bio Nord']);
    mockServeur.horsLigne = true;
    const { perdues } = await auth.listerDonneesNonSauvegardees();
    expect(perdues).toEqual(expect.arrayContaining([
      { type: 'listes', noms: ['Fête'] },
      { type: 'favoris' },
    ]));
  });
  test('envois de listes partagées et de Ma liste en attente : annoncés', async () => {
    await connecter(7);
    mockStore.set('SG_ITEMS', JSON.stringify([{ name: 'Pain' }]));
    mockStore.set('SG_ITEMS__FILE_ENVOIS', JSON.stringify({ maListe: true, lots: [{ ownerId: 3, ops: [{ op: 'add' }] }] }));
    const { perdues } = await auth.listerDonneesNonSauvegardees();
    expect(perdues).toEqual([{ type: 'maListe' }, { type: 'envoisPartages' }]);
  });
});

describe('Pearl One suit le compte', () => {
  const calme = () => new Promise((r) => setTimeout(r, 10));
  test('relu dès la connexion, oublié à la déconnexion', async () => {
    mockServeur.membre['jeton-7'] = true;
    expect(await pearlOne.estPearlOne()).toBe(false); // invité, gardé en cache
    await connecter(7);
    await calme();
    expect(await pearlOne.estPearlOne()).toBe(true);
    await deconnecter();
    expect(mockStore.has('PL_PEARL_ONE_STATUT')).toBe(false);
    expect(await pearlOne.estPearlOne()).toBe(false);
  });
  test('une lecture lancée avant la déconnexion ne réécrit pas le statut', async () => {
    mockServeur.membre['jeton-7'] = true;
    await connecter(7);
    await calme();
    let liberer;
    mockServeur.attente = new Promise((r) => { liberer = r; });
    const enVol = pearlOne.lireDroitsPearlOne({ forcer: true });
    await calme();
    await deconnecter();
    liberer();
    await enVol;
    mockServeur.attente = null;
    expect(mockStore.has('PL_PEARL_ONE_STATUT')).toBe(false);
    expect(await pearlOne.estPearlOne()).toBe(false);
  });
});
