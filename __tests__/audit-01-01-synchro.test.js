// Audit du 01/01 : rien d'important ne reste sur un seul téléphone, rien n'est demandé au serveur sans compte.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
  multiRemove: jest.fn(async (ks) => {
    ks.forEach((k) => mockStore.delete(k));
  }),
  multiSet: jest.fn(async (ps) => {
    ps.forEach(([k, v]) => mockStore.set(k, v));
  }),
  getAllKeys: jest.fn(async () => [...mockStore.keys()]),
}));
let mockJetons = null;
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => mockJetons),
  apiGet: jest.fn(async () => ({ data: [] })),
  apiPost: jest.fn(),
  apiPut: jest.fn(),
  apiDelete: jest.fn(),
  apiUpload: jest.fn(),
  apiJsonWithStatus: jest.fn(),
}));
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async () => null),
  setSecureItem: jest.fn(async () => {}),
}));

import React from 'react';
import { createRoot } from 'react-dom/client';
import { apiGet } from '../services/api';
import { getMarketplaceOrdersBrut, getMarketplaceOrdersCompte } from '../services/orders';
import { fetchAddresses } from '../services/addresses';
import { getProfile } from '../services/profile';
import { SYNC_KEYS, mergeSync, mergeData } from '../lib/menus/sync';
import { notesDe, poserNoteExo, reprendreLocales, unirNotesExos } from '../lib/menus/notesExos';
import {
  hasMuscuHorsCompte,
  loadNotesExos,
  readSyncState,
  reinitialiserPersonne,
  updateNotesExos,
} from '../lib/menus/storage';
import { useSeanceReglages } from '../components/menus/muscu/seanceReglages';
import { parseMulti } from '../lib/parseMulti';

// Racine React sans navigateur : le crochet tourne pour de vrai, rien n'est dessiné.
global.window = global.window || global;
global.window.HTMLIFrameElement = global.window.HTMLIFrameElement || class {};
global.IS_REACT_ACT_ENVIRONMENT = false;
const attendre = () => new Promise((r) => setTimeout(r, 40));
const monter = async (element) => {
  const c = { nodeType: 1, nodeName: 'DIV', tagName: 'DIV', addEventListener() {} };
  c.namespaceURI = 'http://www.w3.org/1999/xhtml';
  c.ownerDocument = {
    nodeType: 9,
    addEventListener() {},
    documentElement: c,
    defaultView: global.window,
  };
  const racine = createRoot(c);
  racine.render(element);
  await attendre();
  return racine;
};

beforeEach(() => {
  mockStore.clear();
  mockJetons = null;
  apiGet.mockClear();
});

test('visiteur sans compte : ni commandes, ni adresses, ni profil demandés au serveur', async () => {
  // null, jamais une liste vide : session expirée, les statuts déjà lus restent affichés.
  expect(await getMarketplaceOrdersCompte()).toBeNull();
  expect(await getMarketplaceOrdersBrut()).toBeNull();
  expect(await fetchAddresses()).toEqual([]);
  expect(await getProfile()).toBeNull();
  expect(apiGet).not.toHaveBeenCalled();
  mockJetons = { access: 'a' };
  await fetchAddresses();
  await getMarketplaceOrdersCompte();
  expect(apiGet).toHaveBeenCalledTimes(2);
});

test('remplaçants, qualités, « Je le fais » et notes suivent le compte', () => {
  expect(SYNC_KEYS).toEqual(
    expect.arrayContaining(['substitutions', 'qualites', 'faitMaison', 'notesExos'])
  );
  const v = { raclette: { jambon: 'jambon-dinde' } };
  const r = mergeData({}, { substitutions: { u: 5, v } });
  expect(r.toApply).toContain('substitutions');
  // Un remplacement annulé plus tard ne revient pas.
  const annule = mergeSync({ substitutions: { u: 9, v: {} } }, { substitutions: { u: 5, v } });
  expect(annule.data.substitutions.v).toEqual({});
});

test('choix faits avant leur sauvegarde sur deux téléphones : réunis, pas écrasés', () => {
  const local = {
    qualites: { u: 1, v: { a: { lait: 'bio' } } },
    faitMaison: { u: 1, v: { pain: 'x' } },
  };
  const compte = { qualites: { u: 1, v: { a: { riz: 'bio' } } }, faitMaison: { u: 8, v: {} } };
  const r = mergeSync(local, compte, { dirty: {}, base: {} });
  expect(r.data.qualites.v).toEqual({ a: { lait: 'bio', riz: 'bio' } });
  expect(r.data.faitMaison.v).toEqual({ pain: 'x' });
  expect(r.toPush).toEqual(expect.arrayContaining(['qualites', 'faitMaison']));
});

test('notes : la plus récente gagne par exercice, une note retirée ne revient pas', () => {
  let a = poserNoteExo({}, null, 'squat', 'cran 4', 10);
  const b = poserNoteExo(a, null, 'squat', '', 20);
  a = poserNoteExo(a, 'lea', 'dips', 'banc bas', 15);
  const u = unirNotesExos(b, a);
  expect(notesDe(u, null, { squat: 'cran 4' })).toEqual({});
  expect(notesDe(u, 'lea', {})).toEqual({ dips: 'banc bas' });
  expect(reprendreLocales(u, null, { squat: 'vieux' })).toBe(u);
  expect(poserNoteExo('abîmé', null, 'x', 'ok', 1)).toEqual({ moi: { x: { t: 'ok', u: 1 } } });
});

test('ancienne note du téléphone : annoncée, puis reprise sur le compte par l’écran de séance', async () => {
  mockStore.set(
    'MENUS_MUSCU_SEANCE',
    JSON.stringify({ warmup: false, notes: { squat: 'cran 4' } })
  );
  expect(await hasMuscuHorsCompte()).toBe(true);
  let reg;
  const Ecran = () => {
    reg = useSeanceReglages(null);
    return null;
  };
  const racine = await monter(<Ecran />);
  expect(reg.notes).toEqual({ squat: 'cran 4' });
  expect(reg.warmup).toBe(false);
  expect(await hasMuscuHorsCompte()).toBe(false);
  reg.setNote('dips', 'banc bas');
  // Écran quitté en pleine saisie : la note est écrite quand même.
  racine.unmount();
  await attendre();
  expect(notesDe(await loadNotesExos(), null, {})).toEqual({ squat: 'cran 4', dips: 'banc bas' });
  expect((await readSyncState()).dirty.notesExos).toBe(true);
  // Réinitialisé sur un autre téléphone : la copie locale ne ramène rien.
  expect(JSON.parse(mockStore.get('MENUS_MUSCU_SEANCE'))).toEqual({
    warmup: false,
    autoReps: false,
    notes: {},
  });
  await updateNotesExos(() => ({}));
  const encore = await monter(<Ecran />);
  expect(reg.notes).toEqual({});
  encore.unmount();
  await attendre();
  expect(await loadNotesExos()).toEqual({});
});

test('suivi réinitialisé : ses notes partent, celles des autres restent', async () => {
  await updateNotesExos((n) =>
    poserNoteExo(poserNoteExo(n, null, 'squat', 'a'), 'lea', 'dips', 'b')
  );
  await reinitialiserPersonne(null);
  const n = await loadNotesExos();
  expect(notesDe(n, null, {})).toEqual({});
  expect(notesDe(n, 'lea', {})).toEqual({ dips: 'b' });
});

test('nom collé trop long : coupé, la liste entière passe toujours', () => {
  expect(parseMulti('a'.repeat(400))[0].name).toHaveLength(200);
});
