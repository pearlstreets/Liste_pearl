// Stockage Muscu : réglages et notes de séance effacés avec le reste, lecture des archives annuelles.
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
  multiSet: jest.fn(async (kvs) => {
    kvs.forEach(([k, v]) => mockStore.set(k, v));
  }),
  multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.has(k) ? mockStore.get(k) : null])),
  getAllKeys: jest.fn(async () => [...mockStore.keys()]),
}));
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async () => null),
  setSecureItem: jest.fn(async () => {}),
}));
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => null),
  apiJsonWithStatus: jest.fn(async () => ({ ok: false, status: 0 })),
}));

import {
  ajouterPersonneSuivie,
  anneesArchiveMuscu,
  clearAllMenus,
  loadMuscuArchive,
  reinitialiserPersonne,
  resetAllMenus,
  saveProfile,
} from '../lib/menus/storage';
import { reglagesKey } from '../lib/menus/muscuSeanceReglages';

const MOI = { id: 'moi1', name: 'Alice', age: 35, sex: 'f' };
const LUI = { id: 'p2', name: 'Bruno', age: 40, sex: 'm' };
const SEANCE = (id, t) => ({
  id,
  dayId: 'j1',
  split: 'full',
  name: '',
  where: 'maison',
  startedAt: t,
  endedAt: t + 3600000,
  date: new Date(t).toISOString().slice(0, 10),
  exercises: [{ exId: 'pompes', sets: [{ reps: 10, kg: 0, done: true }] }],
});
const REGLAGES = JSON.stringify({
  warmup: false,
  autoReps: true,
  notes: { pompes: 'mains larges' },
});

beforeEach(() => mockStore.clear());

describe('réglages et notes de séance effacés', () => {
  test('les clés suivent reglagesKey', () => {
    expect(reglagesKey(null)).toBe('MENUS_MUSCU_SEANCE');
    expect(reglagesKey('p2')).toBe('MENUS_MUSCU_SEANCE:p2');
  });

  test('déconnexion (clearAllMenus) : toutes les personnes', async () => {
    mockStore.set('MENUS_MUSCU_SEANCE', REGLAGES);
    mockStore.set('MENUS_MUSCU_SEANCE:p2', REGLAGES);
    mockStore.set('AUTRE_CLE', 'x');
    expect(await clearAllMenus()).toBe(true);
    expect(mockStore.has('MENUS_MUSCU_SEANCE')).toBe(false);
    expect(mockStore.has('MENUS_MUSCU_SEANCE:p2')).toBe(false);
    expect(mockStore.has('AUTRE_CLE')).toBe(true);
  });

  test('« effacer mes données » (resetAllMenus) : toutes les personnes', async () => {
    mockStore.set('MENUS_MUSCU_SEANCE', REGLAGES);
    mockStore.set('MENUS_MUSCU_SEANCE:p2', REGLAGES);
    expect(await resetAllMenus()).toBe(true);
    expect([...mockStore.keys()].filter((k) => k.startsWith('MENUS_'))).toEqual([]);
  });

  test('« Tout réinitialiser » (resetAllMenus) : cumul des économies effacé, avec ou sans compte', async () => {
    mockStore.set('menus_elan_economies', JSON.stringify({ '2026-12-07': 12.5 }));
    mockStore.set('AUTRE_CLE', 'x');
    expect(await resetAllMenus()).toBe(true);
    expect(mockStore.has('menus_elan_economies')).toBe(false);
    expect(mockStore.has('AUTRE_CLE')).toBe(true);
    mockStore.set(
      'MENUS_SYNC_STATE',
      JSON.stringify({ v: 1, data: { owner: '7', stamps: {}, base: {}, dirty: {}, lastSyncAt: 0 } })
    );
    mockStore.set('menus_elan_economies', JSON.stringify({ '2026-12-07': 12.5 }));
    expect(await resetAllMenus()).toBe(true);
    expect(mockStore.has('menus_elan_economies')).toBe(false);
  });

  test('réinitialiser une personne : seulement ses réglages', async () => {
    await saveProfile({ members: [MOI, LUI] });
    await ajouterPersonneSuivie('p2', { limite: 2 });
    mockStore.set('MENUS_MUSCU_SEANCE', REGLAGES);
    mockStore.set('MENUS_MUSCU_SEANCE:p2', REGLAGES);
    expect(await reinitialiserPersonne('p2')).toBe(true);
    expect(mockStore.has('MENUS_MUSCU_SEANCE:p2')).toBe(false);
    expect(mockStore.has('MENUS_MUSCU_SEANCE')).toBe(true);
    mockStore.set('MENUS_MUSCU_SEANCE:p2', REGLAGES);
    expect(await reinitialiserPersonne(null)).toBe(true);
    expect(mockStore.has('MENUS_MUSCU_SEANCE')).toBe(false);
    expect(mockStore.has('MENUS_MUSCU_SEANCE:p2')).toBe(true);
  });

  test('personne retirée du foyer (saveProfile) : ses réglages de séance seulement', async () => {
    await saveProfile({ members: [MOI, LUI] });
    mockStore.set('MENUS_MUSCU_SEANCE', REGLAGES);
    mockStore.set('MENUS_MUSCU_SEANCE:p2', REGLAGES);
    await saveProfile({ members: [MOI, LUI] });
    expect(mockStore.has('MENUS_MUSCU_SEANCE:p2')).toBe(true);
    await saveProfile({ members: [MOI] });
    expect(mockStore.has('MENUS_MUSCU_SEANCE:p2')).toBe(false);
    expect(mockStore.has('MENUS_MUSCU_SEANCE')).toBe(true);
  });
});

describe('archives annuelles du journal', () => {
  const t24 = Date.UTC(2024, 5, 1);
  const t25 = Date.UTC(2025, 5, 1);

  test('années et séances de la personne principale (même appelée par son id)', async () => {
    await saveProfile({ members: [MOI, LUI] });
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2024', JSON.stringify([SEANCE('a', t24)]));
    mockStore.set(
      'MENUS_MUSCU_LOG_ARCHIVE_2025',
      JSON.stringify([SEANCE('b', t25), SEANCE('c', t25 + 86400000)])
    );
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2025__p2', JSON.stringify([SEANCE('z', t25)]));
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2025_BAK_1', '{abîmé');
    expect(await anneesArchiveMuscu(null)).toEqual([2025, 2024]);
    expect(await anneesArchiveMuscu('moi1')).toEqual([2025, 2024]);
    expect(await anneesArchiveMuscu('p2')).toEqual([2025]);
    expect((await loadMuscuArchive('moi1', 2025)).map((x) => x.id)).toEqual(['c', 'b']);
    expect((await loadMuscuArchive(null, [2025, 2024], new Set(['b']))).map((x) => x.id)).toEqual([
      'c',
      'a',
    ]);
    expect((await loadMuscuArchive('p2', 2025)).map((x) => x.id)).toEqual(['z']);
  });

  test('archive absente ou illisible, année invalide : liste vide, jamais d’erreur', async () => {
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2023', '{pas du json');
    expect(await loadMuscuArchive(null, 2023)).toEqual([]);
    expect(await loadMuscuArchive(null, 2019)).toEqual([]);
    expect(await loadMuscuArchive(null, 'abcd')).toEqual([]);
    expect(await loadMuscuArchive('__proto__', 2023)).toEqual([]);
  });
});
