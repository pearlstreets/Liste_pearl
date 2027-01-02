// Première connexion (sport du compte gardé) et changement de compte sans déconnexion (menus mis de côté).
const mockStore = new Map();
const mockPanne = { ecriture: false };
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
    if (mockPanne.ecriture && ps.some(([k]) => k.startsWith('SG_ARCHIVE_COMPTE__')))
      throw new Error('téléphone plein');
    ps.forEach(([k, v]) => mockStore.set(k, v));
  }),
  getAllKeys: jest.fn(async () => [...mockStore.keys()]),
}));
let mockAuth = null;
// Un état de sauvegarde par compte.
const mockServeur = { horsLigne: false, comptes: {}, envois: [] };
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async () => (mockAuth ? JSON.stringify(mockAuth) : null)),
}));
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => (mockAuth ? { access: 'a' } : null)),
  apiJsonWithStatus: jest.fn(async (methode, _chemin, corps) => {
    if (mockServeur.horsLigne) throw new Error('hors ligne');
    const c = (mockServeur.comptes[mockAuth.id] = mockServeur.comptes[mockAuth.id] || {
      version: 0,
      data: {},
    });
    if (methode === 'PUT') {
      mockServeur.envois.push({ compte: mockAuth.id, data: corps.data });
      c.version += 1;
      c.data = JSON.parse(JSON.stringify(corps.data));
    }
    return { ok: true, status: 200, data: JSON.parse(JSON.stringify(c)) };
  }),
}));

import { mergeFirstLogin } from '../lib/menus/sync';
import { defaultMuscu } from '../lib/menus/muscu';
import {
  MENUS_KEY,
  PREFIXE_ARCHIVE_MENUS,
  clearAllMenus,
  loadFavorites,
  loadMuscuProgram,
  saveMuscuProgram,
  loadNotes,
  readSyncState,
  setNote,
  toggleFavorite,
} from '../lib/menus/storage';
import {
  onMenusRemoteChange,
  requestMenusSync,
  _resetMenusSyncForTests,
} from '../services/menusSync';

const archives = () => [...mockStore.keys()].filter((k) => k.startsWith(PREFIXE_ARCHIVE_MENUS));
const passer = async (id) => {
  mockAuth = { id };
  await requestMenusSync();
};

beforeEach(() => {
  mockStore.clear();
  mockAuth = null;
  mockPanne.ecriture = false;
  Object.assign(mockServeur, { horsLigne: false, comptes: {}, envois: [] });
  _resetMenusSyncForTests();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('première connexion : sport du compte', () => {
  const exo = (id) => ({ id, name: id });
  const fiche = (over) => ({ ...defaultMuscu(), ...over });
  test('le programme du compte reste, même plus ancien', () => {
    const r = mergeFirstLogin(
      { muscuProgram: { u: 90, v: { days: ['invité'] } } },
      { muscuProgram: { u: 10, v: { days: ['compte'] } } }
    );
    expect(r.data.muscuProgram).toEqual({ u: 10, v: { days: ['compte'] } });
    expect(r.toApply).toContain('muscuProgram');
    expect(r.toPush).not.toContain('muscuProgram');
  });
  test('la fiche du compte est complétée, exercices personnels réunis', () => {
    const compte = fiche({ goal: 'force', weightKg: 80, customEx: [exo('a')] });
    const invite = fiche({
      weightKg: 60,
      heightCm: 170,
      trainWeekdays: [1, 3],
      customEx: [exo('a'), exo('b')],
    });
    const r = mergeFirstLogin({ muscu: { u: 90, v: invite } }, { muscu: { u: 10, v: compte } });
    expect(r.data.muscu).toEqual({
      u: 91,
      v: { ...compte, heightCm: 170, customEx: [exo('a'), exo('b')] },
    });
    expect(r.toApply).toContain('muscu');
    expect(r.toPush).toContain('muscu');
  });
  test('rien à ajouter : fiche du compte appliquée sans envoi', () => {
    const compte = fiche({ goal: 'force' });
    const r = mergeFirstLogin({ muscu: { u: 90, v: fiche() } }, { muscu: { u: 10, v: compte } });
    expect(r.data.muscu).toEqual({ u: 10, v: compte });
    expect(r.toApply).toEqual(['muscu']);
    expect(r.toPush).toEqual([]);
  });
  test('compte sans sport : celui de l invité part sur le compte', () => {
    const r = mergeFirstLogin(
      { muscuProgram: { u: 90, v: { days: [] } } },
      { muscuProgram: { u: 10, v: null } }
    );
    expect(r.data.muscuProgram.u).toBe(90);
    expect(r.toPush).toEqual(['muscuProgram']);
  });
});

describe('changement de compte sans déconnexion', () => {
  const preparerA = async () => {
    await passer(1);
    mockServeur.horsLigne = true;
    await toggleFavorite('plat-de-a');
    mockStore.set(MENUS_KEY.muscuActive, '{"v":1,"data":{"id":"seance-a"}}');
    mockStore.set('MENUS_MUSCU_SPORT', '{"lieu":"parc"}');
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2025', '[1]');
    mockStore.set('MENUS_MUSCU_SEANCE:lea', '{"warmup":false}');
  };
  test('mis de côté, jamais montrés à l autre compte, rendus puis envoyés au retour', async () => {
    await preparerA();
    mockServeur.horsLigne = false;
    await passer(2);
    expect(await loadFavorites()).toEqual([]);
    expect(mockStore.has(MENUS_KEY.muscuActive)).toBe(false);
    expect(mockStore.has('MENUS_MUSCU_LOG_ARCHIVE_2025')).toBe(false);
    expect(archives().every((k) => k.startsWith(`${PREFIXE_ARCHIVE_MENUS}1__`))).toBe(true);
    await setNote('r1', 'note de b');
    await requestMenusSync();
    expect(JSON.stringify(mockServeur.comptes[2])).not.toContain('plat-de-a');

    const recu = [];
    onMenusRemoteChange((e) => recu.push(e));
    await passer(1);
    expect(recu[0].filled).toContain('favorites');
    expect(await loadFavorites()).toEqual(['plat-de-a']);
    expect(await loadNotes()).toEqual({});
    expect(mockStore.get(MENUS_KEY.muscuActive)).toContain('seance-a');
    expect(mockStore.get('MENUS_MUSCU_SPORT')).toBe('{"lieu":"parc"}');
    expect(mockStore.get('MENUS_MUSCU_LOG_ARCHIVE_2025')).toBe('[1]');
    expect(mockStore.get('MENUS_MUSCU_SEANCE:lea')).toBe('{"warmup":false}');
    expect(mockServeur.comptes[1].data.favorites.v).toEqual(['plat-de-a']);
    expect(JSON.stringify(mockServeur.comptes[1])).not.toContain('note de b');
    expect(archives().some((k) => k.startsWith(`${PREFIXE_ARCHIVE_MENUS}1__`))).toBe(false);
  });
  test('tout hors connexion : chacun retrouve sa saisie', async () => {
    await preparerA();
    await passer(2);
    await setNote('r1', 'note de b');
    await passer(1);
    expect(await loadFavorites()).toEqual(['plat-de-a']);
    expect(await loadNotes()).toEqual({});
    await passer(2);
    expect(await loadNotes()).toEqual({ r1: 'note de b' });
    expect(await loadFavorites()).toEqual([]);
  });
  test('compte arrivé hors connexion : son programme de sport reste à la première fusion', async () => {
    const jour = (name) => ({ days: [{ id: 'j1', name }] });
    mockServeur.comptes[2] = { version: 1, data: { muscuProgram: { u: 5, v: jour('du compte') } } };
    await preparerA();
    await passer(2);
    await saveMuscuProgram(jour('hors connexion'));
    mockServeur.horsLigne = false;
    await requestMenusSync();
    expect((await loadMuscuProgram()).days[0].name).toBe('du compte');
    expect(mockServeur.comptes[2].data.muscuProgram.v.days[0].name).toBe('du compte');
  });
  test('copie impossible : rien d effacé, rien d envoyé, repris au passage suivant', async () => {
    await preparerA();
    mockServeur.horsLigne = false;
    mockPanne.ecriture = true;
    await passer(2);
    expect(await loadFavorites()).toEqual(['plat-de-a']);
    expect((await readSyncState()).owner).toBe('1');
    expect(mockServeur.comptes[2]).toBeUndefined();
    mockPanne.ecriture = false;
    await passer(2);
    expect(await loadFavorites()).toEqual([]);
  });
  test('app fermée après l effacement : rendus au passage suivant', async () => {
    await preparerA();
    await passer(2);
    for (const k of Object.values(MENUS_KEY)) mockStore.delete(k);
    await passer(1);
    expect(await loadFavorites()).toEqual(['plat-de-a']);
    expect((await readSyncState()).owner).toBe('1');
  });
  test('listes nommées : leur absence ne vide pas celles du compte au retour', async () => {
    const listes = { v: 1, listes: [{ id: 'l1', nom: 'Fête', u: 5 }], supprimees: {} };
    mockServeur.comptes[1] = { version: 1, data: { listes: { u: 5, v: listes } } };
    await preparerA();
    const etat = JSON.parse(mockStore.get(MENUS_KEY.sync));
    etat.data.dirty.listes = true;
    etat.data.stamps.listes = Date.now();
    mockStore.set(MENUS_KEY.sync, JSON.stringify(etat));
    mockStore.delete(MENUS_KEY.listes); // comme changementCompte
    mockServeur.horsLigne = false;
    await passer(2);
    await passer(1);
    expect(mockServeur.comptes[1].data.listes).toEqual({ u: 5, v: listes });
  });
  test('déconnexion volontaire : rien ne reste de côté', async () => {
    await preparerA();
    await passer(2);
    expect(archives().length).toBeGreaterThan(0);
    await clearAllMenus();
    expect(archives()).toEqual([]);
  });
});
