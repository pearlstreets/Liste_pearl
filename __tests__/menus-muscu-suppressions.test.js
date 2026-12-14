// Séances Muscu supprimées : marques de suppression (muscuLogDeleted) appliquées à chaque fusion avec le
// compte, pour qu'une séance supprimée ne revienne ni du compte ni d'un autre téléphone.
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
  elaguerSuppressionsJournal,
  unirSuppressionsJournal,
  SUPPRESSIONS_JOURNAL_MAX,
} from '../lib/menus/sync';
import {
  MENUS_KEY,
  addMuscuSession,
  removeMuscuSession,
  readSyncSnapshot,
  applySyncEntries,
  journalPourCompte,
  clearAllMenus,
  resetAllMenus,
} from '../lib/menus/storage';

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
const ids = (e) => e.v.map((x) => x.id);

beforeEach(() => {
  mockStore.clear();
});

describe('fusion : séances supprimées', () => {
  test('la clé des marques est sauvegardée sur le compte', () => {
    expect(SYNC_KEYS).toContain('muscuLogDeleted');
  });

  test('suppression des séances les plus anciennes puis fusion : elles ne reviennent pas', () => {
    const compte = { muscuLog: { u: 10, v: journalPourCompte(seances(1, 200)) } };
    const local = {
      muscuLog: { u: 20, v: journalPourCompte(seances(3, 200)) },
      muscuLogDeleted: { u: 20, v: { s1: Date.now(), s2: Date.now() } },
    };
    const r = mergeSync(local, compte, {
      dirty: { muscuLog: true, muscuLogDeleted: true },
      base: { muscuLog: 10 },
    });
    expect(ids(r.data.muscuLog)).not.toContain('s1');
    expect(ids(r.data.muscuLog)).not.toContain('s2');
    expect(ids(r.data.muscuLog)).toContain('s3');
    expect(r.data.muscuLog.v).toHaveLength(198);
    expect(r.toPush).toEqual(expect.arrayContaining(['muscuLog', 'muscuLogDeleted']));
    expect(Object.keys(r.data.muscuLogDeleted.v).sort()).toEqual(['s1', 's2']);
  });

  test('sans marques (ancien format) : fusion inchangée, les séances anciennes du compte restent', () => {
    const compte = { muscuLog: { u: 10, v: journalPourCompte(seances(1, 200)) } };
    const local = { muscuLog: { u: 20, v: journalPourCompte(seances(3, 200)) } };
    const r = mergeSync(local, compte, { dirty: { muscuLog: true }, base: { muscuLog: 10 } });
    expect(r.data.muscuLog.v).toHaveLength(200);
    expect(r.data.muscuLog.u).toBe(20);
    expect(r.data.muscuLogDeleted).toBeUndefined();
    expect(r.toApply).not.toContain('muscuLog');
  });

  test('séance ré-ajoutée au compte par une ancienne version : retirée et renvoyée', () => {
    const compte = {
      muscuLog: { u: 30, v: journalPourCompte(seances(1, 10)) },
      muscuLogDeleted: { u: 25, v: { s1: Date.now() } },
    };
    const local = {
      muscuLog: { u: 20, v: journalPourCompte(seances(2, 10)) },
      muscuLogDeleted: { u: 25, v: { s1: Date.now() } },
    };
    const r = mergeSync(local, compte, { dirty: {}, base: { muscuLog: 20, muscuLogDeleted: 25 } });
    expect(ids(r.data.muscuLog)).not.toContain('s1');
    expect(r.data.muscuLog.u).toBe(31);
    expect(r.toPush).toContain('muscuLog');
    expect(r.toApply).toContain('muscuLog');
  });

  test('marque inconnue d une ancienne version : gardée sur le compte même sans journal touché', () => {
    // Une ancienne version garde les clés qu'elle ne connaît pas (mergeData) : simulé ici par un compte
    // dont seules les autres clés changent.
    const compte = {
      notes: { u: 40, v: { a: 'b' } },
      muscuLogDeleted: { u: 25, v: { s1: Date.now() } },
    };
    const r = mergeSync({ notes: { u: 39, v: {} } }, compte, { dirty: {}, base: {} });
    expect(r.data.muscuLogDeleted).toEqual(compte.muscuLogDeleted);
  });

  test('première connexion : marques des deux côtés réunies et appliquées', () => {
    const r = mergeFirstLogin(
      {
        muscuLog: { u: 5, v: journalPourCompte(seances(2, 6)) },
        muscuLogDeleted: { u: 5, v: { s1: Date.now() } },
      },
      {
        muscuLog: { u: 3, v: journalPourCompte(seances(1, 5)) },
        muscuLogDeleted: { u: 3, v: { s4: Date.now() } },
      }
    );
    expect(ids(r.data.muscuLog)).toEqual(['s2', 's3', 's5', 's6']);
    expect(Object.keys(r.data.muscuLogDeleted.v).sort()).toEqual(['s1', 's4']);
  });
});

describe('deux téléphones du même compte', () => {
  test('séance supprimée sur A : disparaît aussi de B, même plus ancienne que le journal reçu', async () => {
    // Téléphone A : journal complet, supprime s1 (la plus ancienne), fusion et envoi.
    const compte0 = { muscuLog: { u: 10, v: journalPourCompte(seances(1, 130)) } };
    mockStore.set(MENUS_KEY.muscuLog, env(seances(1, 130)));
    mockStore.set(
      MENUS_KEY.sync,
      env({ owner: '1', stamps: { muscuLog: 10 }, base: { muscuLog: 10 }, dirty: {}, lastSyncAt: 1 })
    );
    expect((await removeMuscuSession('s1')).ok).toBe(true);
    const snapA = await readSyncSnapshot();
    const fA = mergeSync(snapA.entries, compte0, snapA.state);
    expect(ids(fA.data.muscuLog)).not.toContain('s1');
    const compte1 = {
      muscuLog: fA.data.muscuLog,
      muscuLogDeleted: fA.data.muscuLogDeleted,
    };

    // Téléphone B : avait s1 et les autres, jamais touché depuis.
    mockStore.clear();
    mockStore.set(MENUS_KEY.muscuLog, env(seances(1, 130)));
    mockStore.set(
      MENUS_KEY.sync,
      env({ owner: '1', stamps: { muscuLog: 10 }, base: { muscuLog: 10 }, dirty: {}, lastSyncAt: 1 })
    );
    const snapB = await readSyncSnapshot();
    const fB = mergeSync(snapB.entries, compte1, snapB.state);
    expect(fB.toApply).toEqual(expect.arrayContaining(['muscuLog', 'muscuLogDeleted']));
    const toApply = {};
    for (const k of fB.toApply) toApply[k] = fB.data[k];
    const a = await applySyncEntries({
      owner: '1',
      entries: toApply,
      stamps: snapB.state.stamps,
      dirty: fB.toPush,
    });
    expect(a.ok).toBe(true);
    const logB = lire(MENUS_KEY.muscuLog);
    expect(logB.map((x) => x.id)).not.toContain('s1');
    expect(logB).toHaveLength(129);
    // versions complètes gardées
    expect(logB[0].exercises[0].rest).toBe(75);
    expect(Object.keys(lire(MENUS_KEY.muscuLogDeleted))).toEqual(['s1']);

    // Passage suivant sur B : plus rien à écrire ni à envoyer pour le journal.
    const snapB2 = await readSyncSnapshot();
    const fB2 = mergeSync(snapB2.entries, compte1, snapB2.state);
    expect(fB2.toApply).not.toContain('muscuLog');
    expect(fB2.toPush).not.toContain('muscuLog');
  });

  test('journal du compte identique mais séance supprimée encore ici : réécrite sans elle', () => {
    const compte = {
      muscuLog: { u: 10, v: journalPourCompte(seances(5, 10)) },
      muscuLogDeleted: { u: 9, v: { s1: Date.now() } },
    };
    const local = {
      muscuLog: { u: 10, v: journalPourCompte(seances(1, 10)) },
      muscuLogDeleted: { u: 9, v: { s1: Date.now() } },
    };
    const r = mergeSync(local, compte, { dirty: {}, base: { muscuLog: 10, muscuLogDeleted: 9 } });
    expect(r.toApply).toContain('muscuLog');
    expect(r.toPush).not.toContain('muscuLog');
  });

  test('suppressions sur les deux téléphones en même temps : les deux marques gagnent', () => {
    const compte = {
      muscuLog: { u: 12, v: journalPourCompte(seances(2, 10)) },
      muscuLogDeleted: { u: 12, v: { s1: Date.now() } },
    };
    const local = {
      muscuLog: { u: 13, v: journalPourCompte([...seances(1, 4), ...seances(6, 10)]) },
      muscuLogDeleted: { u: 13, v: { s5: Date.now() } },
    };
    const r = mergeSync(local, compte, {
      dirty: { muscuLog: true, muscuLogDeleted: true },
      base: { muscuLog: 10, muscuLogDeleted: 10 },
    });
    expect(ids(r.data.muscuLog)).toEqual(['s2', 's3', 's4', 's6', 's7', 's8', 's9', 's10']);
    expect(Object.keys(r.data.muscuLogDeleted.v).sort()).toEqual(['s1', 's5']);
  });
});

describe('stockage', () => {
  test('supprimer puis enregistrer une nouvelle séance : rien de perdu', async () => {
    mockStore.set(MENUS_KEY.muscuLog, env(seances(1, 3)));
    expect((await removeMuscuSession('s2')).ok).toBe(true);
    const nouvelle = seance(4);
    expect((await addMuscuSession(nouvelle)).ok).toBe(true);
    expect(lire(MENUS_KEY.muscuLog).map((x) => x.id)).toEqual(['s1', 's3', 's4']);
    expect(Object.keys(lire(MENUS_KEY.muscuLogDeleted))).toEqual(['s2']);
    const snap = await readSyncSnapshot();
    const r = mergeSync(
      snap.entries,
      { muscuLog: { u: 1, v: journalPourCompte(seances(1, 3)) } },
      { dirty: snap.state.dirty, base: {} }
    );
    expect(ids(r.data.muscuLog)).toEqual(['s1', 's3', 's4']);
  });

  test('marques effacées à la déconnexion (clearAllMenus) et par Tout réinitialiser', async () => {
    mockStore.set(MENUS_KEY.muscuLogDeleted, env({ s1: Date.now() }));
    await clearAllMenus();
    expect(mockStore.has(MENUS_KEY.muscuLogDeleted)).toBe(false);
    mockStore.set(MENUS_KEY.muscuLogDeleted, env({ s1: Date.now() }));
    await resetAllMenus();
    expect(mockStore.has(MENUS_KEY.muscuLogDeleted)).toBe(false);
  });

  test('marques corrompues sur l appareil : aucune exception, journal reçu écrit', async () => {
    mockStore.set(MENUS_KEY.muscuLogDeleted, '{pas du json');
    mockStore.set(MENUS_KEY.muscuLog, env(seances(1, 2)));
    const snap = await readSyncSnapshot();
    expect(snap.entries.muscuLogDeleted).toBeUndefined();
    const a = await applySyncEntries({
      owner: '1',
      entries: {
        muscuLog: { u: 5, v: journalPourCompte(seances(2, 3)) },
        muscuLogDeleted: { u: 5, v: 'n importe quoi' },
      },
      stamps: {},
      dirty: [],
    });
    expect(a.ok).toBe(true);
    expect(lire(MENUS_KEY.muscuLog).map((x) => x.id)).toEqual(['s1', 's2', 's3']);
  });
});

describe('séance supprimée puis enregistrée de nouveau (même id)', () => {
  test('import refait : la séance reste, la marque est rétablie et gagne sur le compte', async () => {
    mockStore.set(MENUS_KEY.muscuLog, env(seances(1, 3)));
    expect((await removeMuscuSession('s2')).ok).toBe(true);
    expect((await addMuscuSession(seance(2))).ok).toBe(true);
    expect(lire(MENUS_KEY.muscuLog).map((x) => x.id).sort()).toEqual(['s1', 's2', 's3']);
    expect(lire(MENUS_KEY.muscuLogDeleted).s2).toBeLessThan(0);
    const snap = await readSyncSnapshot();
    const r = mergeSync(
      snap.entries,
      {
        muscuLog: { u: 1, v: journalPourCompte(seances(1, 3)) },
        muscuLogDeleted: { u: 1, v: { s2: Date.now() - 1000 } },
      },
      { dirty: snap.state.dirty, base: {} }
    );
    expect(ids(r.data.muscuLog).sort()).toEqual(['s1', 's2', 's3']);
  });
  test('marque rétablie : la plus récente l emporte, à égalité la suppression', () => {
    const t = Date.now();
    expect(unirSuppressionsJournal({ a: t - 10 }, { a: -t }).a).toBe(-t);
    expect(unirSuppressionsJournal({ a: -t }, { a: t - 10 }).a).toBe(-t);
    expect(unirSuppressionsJournal({ a: -t }, { a: t }).a).toBe(t);
    expect(elaguerSuppressionsJournal({ a: -(t - 500 * JOUR), b: -t })).toEqual({ b: -t });
  });
  test('suppression : la marque est écrite même si le journal ne contient pas la séance', async () => {
    mockStore.set(MENUS_KEY.muscuLog, env(seances(1, 2)));
    expect((await removeMuscuSession('s9')).ok).toBe(true);
    expect(lire(MENUS_KEY.muscuLogDeleted).s9).toBeGreaterThan(0);
  });
});

describe('élagage et données corrompues', () => {
  test('marques de plus de 400 jours élaguées, 1000 au plus, les plus récentes', () => {
    const now = Date.now();
    expect(elaguerSuppressionsJournal({ a: now - 401 * JOUR, b: now - 10 * JOUR }, now)).toEqual({
      b: now - 10 * JOUR,
    });
    const beaucoup = {};
    for (let i = 0; i < 1200; i++) beaucoup[`s${i}`] = now - i * 1000;
    const e = elaguerSuppressionsJournal(beaucoup, now);
    expect(Object.keys(e)).toHaveLength(SUPPRESSIONS_JOURNAL_MAX);
    expect(e.s0).toBe(now);
    expect(e.s1199).toBeUndefined();
  });

  test('marque élaguée dans la fusion : n est plus renvoyée', () => {
    const vieille = Date.now() - 500 * JOUR;
    const r = mergeFirstLogin(
      { muscuLogDeleted: { u: 5, v: { s1: vieille, s2: Date.now() } } },
      { muscuLogDeleted: { u: 3, v: { s3: vieille } } }
    );
    expect(Object.keys(r.data.muscuLogDeleted.v)).toEqual(['s2']);
  });

  test('valeurs illisibles : ignorées, jamais d exception', () => {
    const sale = JSON.parse(
      '{"__proto__":{"x":1},"constructor":5,"":5,"s1":"12","s2":-4,"s3":1e400,"s4":12.5,"s5":1700000000000}'
    );
    expect(() => elaguerSuppressionsJournal(sale, 1700000000001)).not.toThrow();
    expect(elaguerSuppressionsJournal(sale, 1700000000001)).toEqual({ s5: 1700000000000 });
    expect(elaguerSuppressionsJournal(null)).toEqual({});
    expect(elaguerSuppressionsJournal([1, 2])).toEqual({});
    expect(unirSuppressionsJournal('x', undefined)).toEqual({});
    for (const v of ['x', 3, [1], null]) {
      expect(() =>
        mergeSync(
          { muscuLog: { u: 2, v: [null, 3, { id: 5 }, seance(1)] }, muscuLogDeleted: { u: 2, v } },
          { muscuLog: { u: 1, v: 'abc' }, muscuLogDeleted: { u: 9 } },
          { dirty: { muscuLog: true }, base: {} }
        )
      ).not.toThrow();
    }
  });
});
