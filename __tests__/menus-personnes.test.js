// Suivi et Muscu par personne du foyer : stockage (MENUS_PERSONNES), limites, sauvegarde sur le compte,
// besoins des menus, réinitialisation.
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
  cleanPersonnes,
  etatPersonnes,
  personnesPourCompte,
  personnesRecues,
  entreePersonne,
  idStockage,
} from '../lib/menus/personnes';
import { mergeFirstLogin, SYNC_KEYS } from '../lib/menus/sync';
import { needsOf, sportDe, memberNeeds } from '../lib/menus/needs';
import { cleanMuscu } from '../lib/menus/muscu';
import { allegerJournal } from '../services/menusSync';
import {
  MENUS_KEY,
  addMuscuSession,
  ajouterPersonneSuivie,
  clearAllMenus,
  compterPhotosSuiviPersonnes,
  hasMuscuData,
  loadMuscu,
  loadMuscuActive,
  loadMuscuLog,
  loadMuscuProgram,
  loadPersonnes,
  loadProfile,
  readSyncSnapshot,
  applySyncEntries,
  reinitialiserPersonne,
  resetAllMenus,
  saveMuscu,
  saveMuscuActive,
  saveMuscuProgram,
  saveProfile,
} from '../lib/menus/storage';
import {
  _reinitialiserSuivi,
  lireSuivi,
  modifierSuivi,
  setPoids,
  ajouterPhoto,
} from '../lib/menus/suivi';

const FICHE = (extra) =>
  cleanMuscu({ sex: 'f', age: 30, heightCm: 165, weightKg: 60, trainDays: 3, ...extra });
const MOI = { id: 'moi1', name: 'Alice', age: 35, sex: 'f' };
const LUI = { id: 'p2', name: 'Bruno', age: 40, sex: 'm' };
const SESSION = (id, t) => ({
  id,
  dayId: 'j1',
  split: 'full',
  name: '',
  where: 'maison',
  startedAt: t,
  endedAt: t + 3600000,
  exercises: [{ exId: 'pompes', sets: [{ reps: 10, kg: 0, done: true }] }],
});

beforeEach(() => {
  mockStore.clear();
  _reinitialiserSuivi();
});

describe('personnes : format et limites (pur)', () => {
  test('cleanPersonnes est tolérant et borné', () => {
    expect(cleanPersonnes(null)).toEqual({ v: 1, suivies: [], parId: {} });
    expect(cleanPersonnes('x').parId).toEqual({});
    const c = cleanPersonnes({
      suivies: ['a', 'a', '__proto__', 12, 'b'],
      parId: { a: { suivi: { jours: { '2026-01-01': { poids: 70 }, nimporte: {} } } }, vide: {} },
    });
    expect(c.suivies).toEqual(['a', 'b']);
    expect(Object.keys(c.parId)).toEqual(['a']);
    expect(Object.keys(c.parId.a.suivi.jours)).toEqual(['2026-01-01']);
  });

  test('limite gratuite : la 2e personne est visible mais en lecture seule', () => {
    const b = { suivies: ['p2'] };
    const gratuit = etatPersonnes([MOI, LUI], b, 1);
    expect(gratuit.suivis.map((x) => [x.id, x.lecture])).toEqual([
      [null, false],
      ['p2', true],
    ]);
    expect(gratuit.peutAjouter).toBe(false);
    const one = etatPersonnes([MOI, LUI], b, 2);
    expect(one.suivis.map((x) => x.lecture)).toEqual([false, false]);
    expect(one.peutAjouter).toBe(false);
  });

  test('peut ajouter : adultes du foyer non suivis, jamais les enfants', () => {
    const enfant = { id: 'e1', name: 'Zoe', age: 6 };
    const e = etatPersonnes([MOI, LUI, enfant], null, 2);
    expect(e.peutAjouter).toBe(true);
    expect(e.candidats.map((m) => m.id)).toEqual(['p2']);
    expect(etatPersonnes([MOI], null, 1).peutAjouter).toBe(false);
  });

  test('sans membre principal, « Moi » existe quand même ; id inconnu = principale', () => {
    const e = etatPersonnes([], null, 2);
    expect(e.suivis).toHaveLength(1);
    expect(e.suivis[0]).toMatchObject({ id: null, principale: true, membre: null });
    const e2 = etatPersonnes([MOI, LUI], { suivies: ['p2'] }, 2);
    expect(idStockage(e2, 'p2')).toBe('p2');
    expect(idStockage(e2, 'inconnu')).toBe(null);
    expect(entreePersonne(e2, undefined).principale).toBe(true);
  });

  test("le membre principal n'est jamais dans les autres personnes", () => {
    const e = etatPersonnes([MOI, LUI], { suivies: ['moi1', 'p2'] }, 2);
    expect(e.suivis.map((x) => x.id)).toEqual([null, 'p2']);
  });
});

describe('personnes : compte', () => {
  const b = {
    v: 1,
    suivies: ['p2'],
    parId: {
      p2: {
        suivi: {
          v: 1,
          jours: { '2026-02-01': { poids: 80 } },
          mesures: [],
          photos: [{ date: '2026-02-01', uri: 'a.jpg', vue: 'face' }],
        },
        muscu: FICHE(),
        log: [SESSION('s1', 1700000000000)],
      },
    },
  };
  test('part sans photos, sans séance en cours, journal allégé', () => {
    const c = personnesPourCompte(b);
    expect(c.parId.p2.suivi.photos).toBeUndefined();
    expect(c.parId.p2.suivi.jours['2026-02-01'].poids).toBe(80);
    expect(c.parId.p2.log[0].id).toBe('s1');
    expect(personnesPourCompte(b, 0).parId.p2.log).toBeUndefined();
  });
  test('reçu : les photos et les séances locales plus anciennes restent', () => {
    const recu = personnesPourCompte({
      ...b,
      parId: { p2: { ...b.parId.p2, log: [SESSION('s2', 1800000000000)] } },
    });
    const r = personnesRecues(b, recu);
    expect(r.parId.p2.suivi.photos).toHaveLength(1);
    expect(r.parId.p2.log.map((x) => x.id)).toEqual(['s1', 's2']);
  });
  test('première connexion : deux appareils réunis sans rien perdre', () => {
    const a = {
      u: 5,
      v: {
        ...b,
        parId: { p2: { suivi: { v: 1, jours: { '2026-02-01': { poids: 80 } }, mesures: [] } } },
      },
    };
    const c = {
      u: 9,
      v: {
        v: 1,
        suivies: ['p2'],
        parId: { p2: { suivi: { v: 1, jours: { '2026-02-02': { poids: 79 } }, mesures: [] } } },
      },
    };
    expect(SYNC_KEYS).toContain('personnes');
    const r = mergeFirstLogin({ personnes: a }, { personnes: c });
    const jours = Object.keys(r.data.personnes.v.parId.p2.suivi.jours);
    expect(jours).toEqual(['2026-02-01', '2026-02-02']);
  });
  test('envoi trop gros : les journaux des autres personnes sont allégés', () => {
    const log = Array.from({ length: 100 }, (_, i) => SESSION(`s${i}`, 1700000000000 + i * 1e6));
    const data = { personnes: { u: 2, v: { v: 1, suivies: ['p2'], parId: { p2: { log } } } } };
    const taille = (d) => JSON.stringify(d).length;
    const out = allegerJournal(data, ['personnes'], (d) => d, 8000);
    expect(taille(out)).toBeLessThanOrEqual(8000);
    expect(out.personnes.v.parId.p2.log.length).toBeLessThan(100);
  });
});

describe('personnes : stockage', () => {
  test('chaque personne a sa fiche, son programme, son journal ; la principale garde ses clés', async () => {
    await saveMuscu(FICHE({ trainDays: 5 }));
    await saveProfile({ members: [MOI, LUI] });
    expect(await ajouterPersonneSuivie('p2', { limite: 2 })).toEqual({ ok: true });
    await saveMuscu(FICHE({ trainDays: 2, sex: 'm', weightKg: 80 }), 'p2');
    expect((await loadMuscu()).trainDays).toBe(5);
    expect((await loadMuscu('p2')).trainDays).toBe(2);
    expect(mockStore.has('MENUS_MUSCU')).toBe(true);
    expect(mockStore.has(MENUS_KEY.personnes)).toBe(true);
    await saveMuscuProgram({ days: [{ id: 'j1', split: 'full', exercises: [] }] }, 'p2');
    expect(await loadMuscuProgram()).toBe(null);
    expect((await loadMuscuProgram('p2')).days).toHaveLength(1);
    const r = await addMuscuSession(SESSION('s1', 1700000000000), 'p2');
    expect(r.ok).toBe(true);
    expect(await loadMuscuLog()).toEqual([]);
    expect((await loadMuscuLog('p2')).map((x) => x.id)).toEqual(['s1']);
    await saveMuscuActive(SESSION('act', 1700000100000), 'p2');
    expect(await loadMuscuActive()).toBe(null);
    expect((await loadMuscuActive('p2')).id).toBe('act');
    // la séance en cours reste sur l'appareil : jamais dans la clé sauvegardée
    expect(mockStore.get(MENUS_KEY.personnes)).not.toMatch(/"id":"act"/);
  });

  test("l'identifiant de la personne principale reste sur les clés d'avant ; un id illisible ne l'écrase jamais", async () => {
    await saveProfile({ members: [MOI, LUI] });
    await saveMuscu(FICHE({ trainDays: 4 }), 'moi1');
    expect(mockStore.has('MENUS_MUSCU')).toBe(true);
    expect(mockStore.has(MENUS_KEY.personnes)).toBe(false);
    const avant = mockStore.get('MENUS_MUSCU');
    expect(await saveMuscu(FICHE({ trainDays: 1 }), 'x'.repeat(80))).toBe(false);
    expect(mockStore.get('MENUS_MUSCU')).toBe(avant);
  });

  test('prénom obligatoire, limite, personne inconnue', async () => {
    await saveProfile({ members: [MOI, LUI, { id: 'p3', name: '', age: 30 }] });
    expect((await ajouterPersonneSuivie('p3', { limite: 2 })).raison).toBe('prenom');
    expect((await ajouterPersonneSuivie('zzz', { limite: 2 })).raison).toBe('membre');
    expect((await ajouterPersonneSuivie('moi1', { limite: 2 })).raison).toBe('membre');
    expect((await ajouterPersonneSuivie('p2', { limite: 1 })).raison).toBe('limite');
    expect((await ajouterPersonneSuivie('p2', { limite: 2 })).ok).toBe(true);
    await saveProfile({ members: [MOI, LUI, { id: 'p3', name: 'Cléa', age: 30 }] });
    expect((await ajouterPersonneSuivie('p3', { limite: 2 })).raison).toBe('limite');
    expect((await loadPersonnes()).suivies).toEqual(['p2']);
  });

  test('suivi par personne : indépendant, données de la principale intactes', async () => {
    await saveProfile({ members: [MOI, LUI] });
    await ajouterPersonneSuivie('p2', { limite: 2 });
    await modifierSuivi((s) => setPoids(s, '2026-03-01', 70));
    await modifierSuivi((s) => setPoids(s, '2026-03-01', 82), 'p2');
    expect((await lireSuivi()).jours['2026-03-01'].poids).toBe(70);
    expect((await lireSuivi('p2')).jours['2026-03-01'].poids).toBe(82);
    expect(JSON.parse(mockStore.get('MENUS_SUIVI')).jours['2026-03-01'].poids).toBe(70);
    await modifierSuivi(
      (s) => ajouterPhoto(s, { date: '2026-03-01', uri: 'suivi-photos/a.jpg', vue: 'face' }),
      'p2'
    );
    expect(await compterPhotosSuiviPersonnes()).toBe(1);
  });

  test('une fonction qui plante ne perd rien', async () => {
    await saveProfile({ members: [MOI, LUI] });
    await ajouterPersonneSuivie('p2', { limite: 2 });
    await modifierSuivi((s) => setPoids(s, '2026-03-01', 82), 'p2');
    const v = await modifierSuivi(() => {
      throw new Error('boum');
    }, 'p2');
    expect(v.jours['2026-03-01'].poids).toBe(82);
  });

  test("données illisibles de MENUS_PERSONNES : copie de secours, jamais d'exception", async () => {
    await saveProfile({ members: [MOI, LUI] });
    mockStore.set(MENUS_KEY.personnes, '{pas du json');
    expect((await loadPersonnes()).suivies).toEqual([]);
    expect((await ajouterPersonneSuivie('p2', { limite: 2 })).ok).toBe(true);
    expect([...mockStore.keys()].some((k) => k.startsWith('MENUS_PERSONNES_BAK'))).toBe(true);
  });

  test('archives du journal par personne, et réinitialisation ciblée', async () => {
    await saveProfile({ members: [MOI, LUI] });
    await ajouterPersonneSuivie('p2', { limite: 2 });
    await saveMuscu(FICHE());
    await saveMuscu(FICHE(), 'p2');
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2025', '[]');
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2025__p2', '[]');
    await modifierSuivi((s) => setPoids(s, '2026-03-01', 70));
    expect(await reinitialiserPersonne('p2')).toBe(true);
    expect((await loadPersonnes()).suivies).toEqual([]);
    expect(mockStore.has('MENUS_MUSCU_LOG_ARCHIVE_2025__p2')).toBe(false);
    expect(mockStore.has('MENUS_MUSCU_LOG_ARCHIVE_2025')).toBe(true);
    expect(mockStore.has('MENUS_MUSCU')).toBe(true);
    // la principale : ses clés partent, pas celles des autres
    await ajouterPersonneSuivie('p2', { limite: 2 });
    await saveMuscu(FICHE(), 'p2');
    expect(await reinitialiserPersonne(null)).toBe(true);
    expect(mockStore.has('MENUS_MUSCU')).toBe(false);
    expect(mockStore.has('MENUS_SUIVI')).toBe(false);
    expect(mockStore.has('MENUS_MUSCU_LOG_ARCHIVE_2025')).toBe(false);
    expect((await loadMuscu('p2')).sex).toBe('f');
  });

  test('tout réinitialiser et déconnexion effacent aussi les autres personnes', async () => {
    await saveProfile({ members: [MOI, LUI] });
    await ajouterPersonneSuivie('p2', { limite: 2 });
    await saveMuscu(FICHE(), 'p2');
    await saveMuscuActive(SESSION('a', 1700000000000), 'p2');
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2025__p2', '[]');
    expect(await hasMuscuData()).toBe(true);
    await resetAllMenus();
    expect([...mockStore.keys()].filter((k) => k.startsWith('MENUS_'))).toEqual([]);
    await saveProfile({ members: [MOI, LUI] });
    await ajouterPersonneSuivie('p2', { limite: 2 });
    mockStore.set('MENUS_MUSCU_LOG_ARCHIVE_2025__p2', '[]');
    await clearAllMenus();
    expect([...mockStore.keys()].filter((k) => k.startsWith('MENUS_'))).toEqual([]);
  });

  test('la sauvegarde envoie la 2e personne sans photos et garde ses photos à la réception', async () => {
    await saveProfile({ members: [MOI, LUI] });
    await ajouterPersonneSuivie('p2', { limite: 2 });
    await modifierSuivi(
      (s) =>
        ajouterPhoto(setPoids(s, '2026-03-01', 82), {
          date: '2026-03-01',
          uri: 'suivi-photos/a.jpg',
          vue: 'face',
        }),
      'p2'
    );
    const snap = await readSyncSnapshot();
    const e = snap.entries.personnes;
    expect(e).toBeTruthy();
    expect(e.v.parId.p2.suivi.photos).toBeUndefined();
    expect(e.v.parId.p2.suivi.jours['2026-03-01'].poids).toBe(82);
    const recu = {
      v: 1,
      suivies: ['p2'],
      parId: { p2: { suivi: { v: 1, jours: { '2026-03-02': { poids: 81 } }, mesures: [] } } },
    };
    const r = await applySyncEntries({
      owner: 'u1',
      entries: { personnes: { u: snap.state.stamps.personnes, v: recu } },
      stamps: snap.state.stamps,
      dirty: [],
    });
    expect(r.applied).toContain('personnes');
    const s2 = await lireSuivi('p2');
    expect(s2.photos).toHaveLength(1);
    expect(Object.keys(s2.jours)).toEqual(['2026-03-02']);
  });
});

describe('menus : besoins de chaque personne suivie', () => {
  test("la 2e personne utilise SA fiche et SES jours d'entraînement", async () => {
    await saveProfile({ members: [MOI, LUI] });
    await ajouterPersonneSuivie('p2', { limite: 2 });
    await saveMuscu(FICHE({ sex: 'm', age: 40, heightCm: 180, weightKg: 85, trainDays: 3 }), 'p2');
    await saveMuscuProgram(
      {
        days: [
          { id: 'j1', split: 'full', exercises: [] },
          { id: 'j2', split: 'full', exercises: [] },
          { id: 'j3', split: 'full', exercises: [] },
        ],
      },
      'p2'
    );
    const p = await loadProfile();
    expect(p.sport).toBeUndefined();
    expect(p.sportAutres).toHaveLength(1);
    const lui = p.members.find((m) => m.id === 'p2');
    const sp = sportDe(p, lui);
    expect(sp.memberId).toBe('p2');
    expect(sp.weekdays).not.toBeNull();
    const jourTrain = sp.weekdays[0];
    const jourRepos = [0, 1, 2, 3, 4, 5, 6].find((d) => !sp.weekdays.includes(d));
    expect(needsOf(p, lui, jourTrain)).toEqual(sp.train);
    expect(needsOf(p, lui, jourRepos)).toEqual(sp.rest);
    expect(needsOf(p, lui, null)).toEqual(sp.avg);
    // la principale sans fiche : besoins calculés comme avant
    const alice = p.members.find((m) => m.id === 'moi1');
    expect(needsOf(p, alice, 1)).toEqual(memberNeeds(alice));
  });
});
