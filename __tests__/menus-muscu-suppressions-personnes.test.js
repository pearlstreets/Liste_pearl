// Séances Muscu supprimées des autres personnes suivies : marques par personne (personnesLogDeleted)
// appliquées à chaque fusion avec le compte, comme celles du journal principal (muscuLogDeleted).
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
  multiSet: jest.fn(async (pairs) => {
    pairs.forEach(([k, v]) => mockStore.set(k, v));
  }),
  multiGet: jest.fn(async (ks) => ks.map((k) => [k, mockStore.has(k) ? mockStore.get(k) : null])),
  multiRemove: jest.fn(async (ks) => {
    ks.forEach((k) => mockStore.delete(k));
  }),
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
  SYNC_KEYS,
  mergeSync,
  mergeFirstLogin,
  elaguerSuppressionsPersonnes,
  unirSuppressionsPersonnes,
} from '../lib/menus/sync';
import {
  MENUS_KEY,
  addMuscuSession,
  removeMuscuSession,
  readSyncSnapshot,
  applySyncEntries,
  clearAllMenus,
  resetAllMenus,
  reinitialiserPersonne,
} from '../lib/menus/storage';
import { personnesPourCompte } from '../lib/menus/personnes';

const JOUR = 86400000;
const T0 = Date.now() - 300 * JOUR;
const env = (data) => JSON.stringify({ v: 1, data });
const lire = (k) => {
  const raw = mockStore.get(k);
  if (!raw) return null;
  const p = JSON.parse(raw);
  return p && Number.isInteger(p.v) && 'data' in p ? p.data : p;
};
const seance = (i) => ({
  id: `s${i}`,
  startedAt: T0 + i * 3600000,
  endedAt: T0 + i * 3600000 + 1800000,
  dayId: 'j1',
  exercises: [{ exId: 'pompes', rest: 75, sets: [{ kg: null, reps: 10, done: true }] }],
});
const seances = (de, a) => Array.from({ length: a - de + 1 }, (_, i) => seance(de + i));
// Personnes { suivies, parId } avec le journal de chacune.
const bundle = (logs) => ({
  v: 1,
  suivies: Object.keys(logs),
  parId: Object.fromEntries(Object.entries(logs).map(([id, log]) => [id, { log }])),
});
const compteDe = (logs) => personnesPourCompte(bundle(logs));
const idsDe = (e, p = 'p1') => ((e.v.parId[p] && e.v.parId[p].log) || []).map((x) => x.id);
const idsLocaux = (p = 'p1') => (lire(MENUS_KEY.personnes).parId[p].log || []).map((x) => x.id);
const syncSt = (u) =>
  env({ owner: '1', stamps: { personnes: u }, base: { personnes: u }, dirty: {}, lastSyncAt: 1 });
async function appliquer(f, snap) {
  const entries = {};
  for (const k of f.toApply) entries[k] = f.data[k];
  return applySyncEntries({ owner: '1', entries, stamps: snap.state.stamps, dirty: f.toPush });
}

beforeEach(() => {
  mockStore.clear();
});

describe('fusion : séances supprimées des autres personnes', () => {
  test('la clé des marques est sauvegardée sur le compte', () => {
    expect(SYNC_KEYS).toContain('personnesLogDeleted');
  });

  test('ancienne séance d une personne supprimée puis fusion en conflit : elle ne revient pas', async () => {
    mockStore.set(MENUS_KEY.personnes, env(bundle({ p1: seances(1, 10), p2: seances(1, 3) })));
    mockStore.set(MENUS_KEY.sync, syncSt(10));
    expect((await removeMuscuSession('s1', 'p1')).ok).toBe(true);
    expect(idsLocaux()).not.toContain('s1');
    expect(lire(MENUS_KEY.personnesLogDeleted).p1.s1).toBeGreaterThan(0);
    // aucune marque sur le journal principal
    expect(mockStore.has(MENUS_KEY.muscuLogDeleted)).toBe(false);
    const snap = await readSyncSnapshot();
    // Le compte a changé entre-temps (autre téléphone, séance s11 ajoutée) : vrai conflit, union.
    const compte = { personnes: { u: 12, v: compteDe({ p1: seances(1, 11), p2: seances(1, 3) }) } };
    const r = mergeSync(snap.entries, compte, snap.state);
    expect(idsDe(r.data.personnes)).not.toContain('s1');
    expect(idsDe(r.data.personnes)).toContain('s11');
    expect(idsDe(r.data.personnes, 'p2')).toEqual(['s1', 's2', 's3']);
    expect(r.toPush).toEqual(expect.arrayContaining(['personnes', 'personnesLogDeleted']));
  });

  test('première connexion : marques des deux côtés réunies et appliquées, par personne', () => {
    const r = mergeFirstLogin(
      {
        personnes: { u: 5, v: compteDe({ p1: seances(2, 6), p2: seances(1, 3) }) },
        personnesLogDeleted: { u: 5, v: { p1: { s1: Date.now() } } },
      },
      {
        personnes: { u: 3, v: compteDe({ p1: seances(1, 5), p2: seances(1, 3) }) },
        personnesLogDeleted: { u: 3, v: { p1: { s4: Date.now() }, p2: { s2: Date.now() } } },
      }
    );
    expect(idsDe(r.data.personnes)).toEqual(['s2', 's3', 's5', 's6']);
    expect(idsDe(r.data.personnes, 'p2')).toEqual(['s1', 's3']);
    expect(Object.keys(r.data.personnesLogDeleted.v.p1).sort()).toEqual(['s1', 's4']);
  });

  test('séance ré-ajoutée au compte par une ancienne version : retirée et renvoyée', () => {
    const marques = { u: 25, v: { p1: { s1: Date.now() } } };
    const r = mergeSync(
      { personnes: { u: 20, v: compteDe({ p1: seances(2, 10) }) }, personnesLogDeleted: marques },
      { personnes: { u: 30, v: compteDe({ p1: seances(1, 10) }) }, personnesLogDeleted: marques },
      { dirty: {}, base: { personnes: 20, personnesLogDeleted: 25 } }
    );
    expect(idsDe(r.data.personnes)).not.toContain('s1');
    expect(r.data.personnes.u).toBe(31);
    expect(r.toPush).toContain('personnes');
    expect(r.toApply).toContain('personnes');
  });

  test('ancien format (aucune marque) : fusion inchangée', () => {
    const local = { personnes: { u: 20, v: compteDe({ p1: seances(2, 10) }) } };
    const compte = { personnes: { u: 10, v: compteDe({ p1: seances(1, 10) }) } };
    const r = mergeSync(local, compte, { dirty: { personnes: true }, base: { personnes: 10 } });
    expect(r.data.personnes).toEqual(local.personnes);
    expect(r.data.personnesLogDeleted).toBeUndefined();
    expect(r.toApply).not.toContain('personnes');
  });

  test('marques inconnues d une ancienne version : gardées sur le compte', () => {
    const compte = {
      notes: { u: 40, v: { a: 'b' } },
      personnesLogDeleted: { u: 25, v: { p1: { s1: Date.now() } } },
    };
    const r = mergeSync({ notes: { u: 39, v: {} } }, compte, { dirty: {}, base: {} });
    expect(r.data.personnesLogDeleted).toEqual(compte.personnesLogDeleted);
  });
});

describe('deux téléphones du même compte', () => {
  test('séance d une personne supprimée sur A : disparaît de B, même hors du journal envoyé', async () => {
    mockStore.set(MENUS_KEY.personnes, env(bundle({ p1: seances(1, 130) })));
    mockStore.set(MENUS_KEY.sync, syncSt(10));
    const compte0 = { personnes: { u: 10, v: compteDe({ p1: seances(1, 130) }) } };
    expect((await removeMuscuSession('s1', 'p1')).ok).toBe(true);
    const snapA = await readSyncSnapshot();
    const fA = mergeSync(snapA.entries, compte0, snapA.state);
    const compte1 = {
      personnes: fA.data.personnes,
      personnesLogDeleted: fA.data.personnesLogDeleted,
    };
    expect(compte1.personnesLogDeleted.v.p1.s1).toBeGreaterThan(0);

    // Téléphone B : s1 est plus ancienne que les 120 séances envoyées, elle n'existe qu'ici.
    mockStore.clear();
    mockStore.set(MENUS_KEY.personnes, env(bundle({ p1: seances(1, 130) })));
    mockStore.set(MENUS_KEY.sync, syncSt(10));
    const snapB = await readSyncSnapshot();
    const fB = mergeSync(snapB.entries, compte1, snapB.state);
    expect(fB.toApply).toContain('personnesLogDeleted');
    expect((await appliquer(fB, snapB)).ok).toBe(true);
    const log = lire(MENUS_KEY.personnes).parId.p1.log;
    expect(log.map((x) => x.id)).not.toContain('s1');
    expect(log).toHaveLength(129);
    expect(log[0].exercises[0].rest).toBe(75);
    expect(Object.keys(lire(MENUS_KEY.personnesLogDeleted).p1)).toEqual(['s1']);

    const snapB2 = await readSyncSnapshot();
    const fB2 = mergeSync(snapB2.entries, compte1, snapB2.state);
    expect(fB2.toApply).not.toContain('personnes');
    expect(fB2.toPush).not.toContain('personnes');
  });

  test('suppressions sur les deux téléphones en même temps : les deux marques gagnent', () => {
    const r = mergeSync(
      {
        personnes: { u: 13, v: compteDe({ p1: [...seances(1, 4), ...seances(6, 8)] }) },
        personnesLogDeleted: { u: 13, v: { p1: { s5: Date.now() } } },
      },
      {
        personnes: { u: 12, v: compteDe({ p1: seances(2, 8) }) },
        personnesLogDeleted: { u: 12, v: { p1: { s1: Date.now() } } },
      },
      {
        dirty: { personnes: true, personnesLogDeleted: true },
        base: { personnes: 10, personnesLogDeleted: 10 },
      }
    );
    expect(idsDe(r.data.personnes)).toEqual(['s2', 's3', 's4', 's6', 's7', 's8']);
    expect(Object.keys(r.data.personnesLogDeleted.v.p1).sort()).toEqual(['s1', 's5']);
  });
});

describe('réimport et stockage', () => {
  test('séance supprimée puis réimportée (même id) : elle reste, la marque est rétablie', async () => {
    mockStore.set(MENUS_KEY.personnes, env(bundle({ p1: seances(1, 3) })));
    expect((await removeMuscuSession('s2', 'p1')).ok).toBe(true);
    expect((await addMuscuSession(seance(2), 'p1')).ok).toBe(true);
    expect(idsLocaux().sort()).toEqual(['s1', 's2', 's3']);
    expect(lire(MENUS_KEY.personnesLogDeleted).p1.s2).toBeLessThan(0);
    const snap = await readSyncSnapshot();
    const r = mergeSync(
      snap.entries,
      {
        personnes: { u: 1, v: compteDe({ p1: seances(1, 3) }) },
        personnesLogDeleted: { u: 1, v: { p1: { s2: Date.now() - 1000 } } },
      },
      { dirty: snap.state.dirty, base: {} }
    );
    expect(idsDe(r.data.personnes).sort()).toEqual(['s1', 's2', 's3']);
  });

  test('marques effacées à la déconnexion, par Tout réinitialiser et quand on retire la personne', async () => {
    mockStore.set(MENUS_KEY.personnesLogDeleted, env({ p1: { s1: Date.now() } }));
    await clearAllMenus();
    expect(mockStore.has(MENUS_KEY.personnesLogDeleted)).toBe(false);
    mockStore.set(MENUS_KEY.personnesLogDeleted, env({ p1: { s1: Date.now() } }));
    await resetAllMenus();
    expect(mockStore.has(MENUS_KEY.personnesLogDeleted)).toBe(false);
    mockStore.set(MENUS_KEY.personnes, env(bundle({ p1: seances(1, 2), p2: seances(1, 2) })));
    mockStore.set(
      MENUS_KEY.personnesLogDeleted,
      env({ p1: { s9: Date.now() }, p2: { s8: Date.now() } })
    );
    expect(await reinitialiserPersonne('p1')).toBe(true);
    expect(Object.keys(lire(MENUS_KEY.personnesLogDeleted))).toEqual(['p2']);
  });
});

describe('données corrompues', () => {
  test('marques illisibles : ignorées, jamais d exception', () => {
    const now = 1700000000001;
    const sale = JSON.parse(
      '{"__proto__":{"s1":1},"":{"s1":1700000000000},"p0":"x","p1":{"s1":"12","s2":1700000000000,"constructor":1700000000000},"p2":[1],"p3":{"s1":1e400}}'
    );
    expect(elaguerSuppressionsPersonnes(sale, now)).toEqual({ p1: { s2: 1700000000000 } });
    expect(elaguerSuppressionsPersonnes(null)).toEqual({});
    expect(unirSuppressionsPersonnes('x', [3])).toEqual({});
    for (const v of ['x', 3, [1], null, { p1: 'x' }, { p1: { s1: 'x' } }]) {
      expect(() =>
        mergeSync(
          {
            personnes: {
              u: 2,
              v: { parId: { p1: { log: [null, 3, { id: 5 }, seance(1)] }, p2: 'x' } },
            },
            personnesLogDeleted: { u: 2, v },
          },
          { personnes: { u: 1, v: { parId: 'abc' } }, personnesLogDeleted: { u: 9 } },
          { dirty: { personnes: true }, base: {} }
        )
      ).not.toThrow();
    }
  });

  test('marques corrompues sur l appareil : aucune exception, personnes reçues écrites', async () => {
    mockStore.set(MENUS_KEY.personnesLogDeleted, '{pas du json');
    mockStore.set(MENUS_KEY.personnes, env(bundle({ p1: seances(1, 2) })));
    const snap = await readSyncSnapshot();
    expect(snap.entries.personnesLogDeleted).toBeUndefined();
    const a = await applySyncEntries({
      owner: '1',
      entries: {
        personnes: { u: 5, v: compteDe({ p1: seances(2, 3) }) },
        personnesLogDeleted: { u: 5, v: 'n importe quoi' },
      },
      stamps: {},
      dirty: [],
    });
    expect(a.ok).toBe(true);
    expect(idsLocaux()).toEqual(['s1', 's2', 's3']);
  });
});
