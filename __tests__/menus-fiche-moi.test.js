// Fiche « Moi » unique (foyer des menus et fiche Muscu), besoins sportifs dans les menus, sauvegarde
// de la Muscu et du suivi sur le compte.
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
  GOAL_TO_MUSCU,
  MUSCU_TO_GOAL,
  principalMember,
  memberWithMoi,
  moiFromAccount,
  needsOf,
  memberNeeds,
  householdMealNeeds,
  mealTarget,
  cleanSportNeeds,
} from '../lib/menus/needs';
import { personsFor, normalizeProfile } from '../lib/menus/profile';
import {
  cleanMuscu,
  currentWeight,
  moiFromMuscu,
  muscuWithMoi,
  muscuNeeds,
  reconcileMoi,
  sportFromMuscu,
  trainingWeekdays,
} from '../lib/menus/muscu';
import { SYNC_KEYS, mergeFirstLogin, mergeSync } from '../lib/menus/sync';
import {
  MENUS_KEY,
  saveMuscu,
  loadMuscu,
  saveMuscuProgram,
  saveProfile,
  loadProfile,
  accorderFicheMoi,
  onMenusLocalWrite,
  readSyncSnapshot,
  applySyncEntries,
  journalPourCompte,
  journalRecu,
  suiviPourCompte,
  empreinteSuivi,
  cleanSuiviStocke,
} from '../lib/menus/storage';
import { allegerJournal } from '../services/menusSync';

const env = (data) => JSON.stringify({ v: 1, data });
const lire = (k) => {
  const raw = mockStore.get(k);
  if (!raw) return null;
  const p = JSON.parse(raw);
  return p && Number.isInteger(p.v) && 'data' in p ? p.data : p;
};

const FICHE = {
  sex: 'm',
  age: 30,
  heightCm: 180,
  weightKg: 80,
  goal: 'seche',
  trainWeekdays: [0, 2, 4],
};
const PROGRAMME = {
  place: 'salle',
  level: 'debutant',
  days: [{ id: 'j1', split: 'full', exercises: [{ exId: 'pompes', sets: 3, repsMin: 8 }] }],
};
const seance = (i, extra = {}) => ({
  id: `s${i}`,
  startedAt: 1.7e12 + i * 86400000,
  endedAt: 1.7e12 + i * 86400000 + 3600000,
  dayId: 'j1',
  exercises: [
    {
      exId: 'pompes',
      rest: 75,
      repsMin: 8,
      repsMax: 12,
      sets: [{ kg: null, reps: 10, done: true }],
    },
  ],
  ...extra,
});

beforeEach(() => {
  mockStore.clear();
});

describe('vocabulaires et personne principale', () => {
  test('objectifs des menus et de la Muscu se correspondent dans les deux sens', () => {
    for (const [g, mu] of Object.entries(GOAL_TO_MUSCU)) expect(MUSCU_TO_GOAL[mu]).toBe(g);
    expect(GOAL_TO_MUSCU.perdre).toBe('seche');
    expect(GOAL_TO_MUSCU.prendre).toBe('masse');
  });
  test('personne principale : la première qui n est pas un enfant', () => {
    const p = principalMember([
      { id: 'e', age: 6 },
      { id: 'a', age: 35 },
      { id: 'b', age: 33 },
    ]);
    expect(p.id).toBe('a');
    expect(principalMember([{ id: 'e', child: true }])).toBeNull();
    expect(principalMember(null)).toBeNull();
  });
  test('memberWithMoi : un champ vide ou hors bornes laisse la valeur', () => {
    const m = memberWithMoi(
      { id: 'a', name: 'Moi', age: 40, weightKg: 70 },
      { age: null, weightKg: 72.5, heightCm: 999, sex: 'f', goal: 'perdre' }
    );
    expect(m).toMatchObject({
      id: 'a',
      name: 'Moi',
      age: 40,
      weightKg: 72.5,
      sex: 'f',
      goal: 'perdre',
    });
    expect(m.heightCm).toBeNull();
  });
  test('compte : sexe et âge depuis le genre et la date de naissance', () => {
    const now = new Date(2026, 11, 11);
    expect(moiFromAccount({ gender: 'female', dob: '1990-12-12' }, now)).toEqual({
      sex: 'f',
      age: 35,
    });
    expect(moiFromAccount({ gender: 'male', dob: '11/12/1990' }, now)).toEqual({
      sex: 'm',
      age: 36,
    });
    expect(moiFromAccount({ gender: 'other', dob: '' }, now)).toBeNull();
    expect(moiFromAccount(null)).toBeNull();
  });
});

describe('fiche Muscu et fiche « Moi »', () => {
  test('moiFromMuscu : poids = dernière pesée, objectif seulement pour une fiche remplie', () => {
    const moi = moiFromMuscu({ ...FICHE, weights: [{ date: '2026-12-01', kg: 78.4 }] });
    expect(moi).toEqual({ sex: 'm', age: 30, heightCm: 180, weightKg: 78.4, goal: 'perdre' });
    expect(moiFromMuscu({ sex: 'm' }).goal).toBeNull();
  });
  test('moiFromMuscu : objectif choisi au démarrage transmis sans les mesures, sans calcul', () => {
    // Démarrage Muscu fait sans sexe, âge, taille ni poids : l'objectif choisi passe quand même aux menus.
    const fiche = cleanMuscu({ goal: 'seche', goalChosen: true, trainDays: 3 });
    expect(fiche.goalChosen).toBe(true);
    expect(moiFromMuscu(fiche)).toEqual({
      sex: null,
      age: null,
      heightCm: null,
      weightKg: null,
      goal: 'perdre',
    });
    // Calories et protéines : seulement avec des mesures complètes.
    expect(muscuNeeds(fiche)).toBeNull();
    expect(sportFromMuscu(fiche, PROGRAMME, 'm1')).toBeNull();
    // Objectif par défaut jamais choisi : rien de transmis.
    expect(moiFromMuscu({ goal: 'masse' }).goal).toBeNull();
    expect(moiFromMuscu({ goal: 'masse', goalChosen: 'oui' }).goal).toBeNull();
    // Objectif venu des menus sur une fiche sans mesures : retenu comme choisi, il revient tel quel.
    const venu = muscuWithMoi(cleanMuscu({}), { goal: 'prendre' }, '2026-12-11');
    expect(venu.goal).toBe('masse');
    expect(moiFromMuscu(venu).goal).toBe('prendre');
    // Fiche remplie : rien ne change (pas de champ de plus écrit).
    expect(muscuWithMoi(cleanMuscu(FICHE), { goal: 'perdre' }, '2026-12-11').goalChosen).toBe(false);
  });
  test('muscuWithMoi : un nouveau poids devient la pesée du jour quand il y a des pesées', () => {
    const avant = cleanMuscu({ ...FICHE, weights: [{ date: '2026-12-01', kg: 79 }] });
    const apres = muscuWithMoi(avant, { weightKg: 77, goal: 'prendre', age: 10 }, '2026-12-11');
    expect(currentWeight(apres)).toBe(77);
    expect(apres.weights).toHaveLength(2);
    expect(apres.goal).toBe('masse');
    expect(apres.age).toBe(30); // 10 ans : hors des bornes de la Muscu
    const sans = muscuWithMoi(cleanMuscu(FICHE), { weightKg: 81 }, '2026-12-11');
    expect(sans.weights).toHaveLength(0);
    expect(sans.weightKg).toBe(81);
  });
  test('reconcileMoi : champ vide comblé, le plus récent gagne', () => {
    const r = reconcileMoi({
      member: { id: 'a', age: 31, heightCm: null, weightKg: 85, goal: 'maintenir' },
      muscu: FICHE,
      stampMember: 1000,
      stampMuscu: 2000,
      today: '2026-12-11',
    });
    expect(r.member).toMatchObject({
      age: 30,
      heightCm: 180,
      weightKg: 80,
      goal: 'perdre',
      sex: 'm',
    });
    expect(r.muscuChanged).toBe(false);
    const r2 = reconcileMoi({
      member: { id: 'a', age: 31, weightKg: 85 },
      muscu: FICHE,
      stampMember: 3000,
      stampMuscu: 2000,
      today: '2026-12-11',
    });
    expect(r2.muscu.age).toBe(31);
    expect(currentWeight(r2.muscu)).toBe(85);
    expect(r2.muscuChanged).toBe(true);
  });
  test('reconcileMoi : une pesée récente l emporte sur un poids du foyer plus ancien', () => {
    const r = reconcileMoi({
      member: { id: 'a', weightKg: 85 },
      muscu: { ...FICHE, weights: [{ date: '2026-12-10', kg: 79 }] },
      stampMember: Date.parse('2026-12-01T10:00:00'),
      stampMuscu: 0,
      today: '2026-12-11',
    });
    expect(r.member.weightKg).toBe(79);
  });
});

describe('besoins sportifs dans les menus', () => {
  const sport = sportFromMuscu(FICHE, PROGRAMME, 'a');
  const profil = normalizeProfile({
    members: [
      { id: 'a', age: 30, sex: 'm', heightCm: 180, weightKg: 80 },
      { id: 'b', age: 32, sex: 'f', heightCm: 165, weightKg: 60 },
    ],
    sport,
  });

  test('sportFromMuscu : besoins d entraînement, de repos et moyenne de la fiche Muscu', () => {
    const n = muscuNeeds(FICHE);
    expect(sport.weekdays).toEqual(trainingWeekdays(FICHE));
    expect(sport.train.kcal).toBe(n.train.kcal);
    expect(sport.rest.kcal).toBe(n.rest.kcal);
    expect(sport.avg.kcal).toBe(n.kcal);
    expect(sportFromMuscu(FICHE, null, 'a').weekdays).toBeNull();
    expect(sportFromMuscu({ sex: 'm' }, PROGRAMME, 'a')).toBeNull();
  });
  test('normalizeProfile garde sport seulement pour une personne du foyer', () => {
    expect(profil.sport.memberId).toBe('a');
    expect(normalizeProfile({ members: [{ id: 'z', age: 30 }], sport }).sport).toBeUndefined();
    expect(cleanSportNeeds({ memberId: 'a' })).toBeNull();
  });
  test('jour d entraînement : besoins d entraînement ; autre jour : repos ; les autres gardent memberNeeds', () => {
    const a = profil.members[0];
    const b = profil.members[1];
    expect(needsOf(profil, a, 0)).toEqual(sport.train);
    expect(needsOf(profil, a, 1)).toEqual(sport.rest);
    expect(needsOf(profil, a, null)).toEqual(sport.avg);
    expect(needsOf(profil, b, 0).kcal).toBe(memberNeeds(b).kcal);
    const lundi = householdMealNeeds(profil, 0, 'soir');
    const mardi = householdMealNeeds(profil, 1, 'soir');
    expect(lundi.kcal).toBe(Math.round((sport.train.kcal + memberNeeds(b).kcal) * 0.35));
    expect(mardi.kcal).toBe(Math.round((sport.rest.kcal + memberNeeds(b).kcal) * 0.35));
    expect(mealTarget(profil, 0, 'soir')).not.toBeNull();
    // portions des courses = portions du calcul des besoins
    expect(personsFor(profil, 0, 'soir')).toBe(lundi.portions);
  });
});

describe('sauvegarde : formes et fusions', () => {
  test('Muscu et suivi font partie des clés sauvegardées', () => {
    expect(SYNC_KEYS).toEqual(
      expect.arrayContaining(['muscu', 'muscuProgram', 'muscuLog', 'suivi'])
    );
    expect(SYNC_KEYS).not.toContain('muscuActive');
  });
  test('journal allégé : tout le journal local, sans repos ni répétitions visées', () => {
    const list = Array.from({ length: 130 }, (_, i) => seance(i));
    const j = journalPourCompte(list);
    expect(j).toHaveLength(130);
    expect(j[0].id).toBe('s0');
    expect(j[0].exercises[0]).toEqual({
      exId: 'pompes',
      sets: [{ kg: null, reps: 10, done: true }],
    });
    // plafond explicite toujours respecté
    expect(journalPourCompte(list, 120)).toHaveLength(120);
    expect(journalPourCompte(list, 120)[0].id).toBe('s10');
  });
  test('journal allégé : au plus 400 séances (LOG_MAX), les plus récentes', () => {
    const j = journalPourCompte(Array.from({ length: 410 }, (_, i) => seance(i)));
    expect(j).toHaveLength(400);
    expect(j[0].id).toBe('s10');
    expect(j[399].id).toBe('s409');
    expect(journalPourCompte(null)).toEqual([]);
  });
  test('journal reçu : versions complètes gardées, anciennes séances locales conservées', () => {
    const local = [seance(1), seance(2)];
    const recu = journalPourCompte([seance(2), seance(3)]);
    const r = journalRecu(local, recu);
    expect(r.map((x) => x.id)).toEqual(['s1', 's2', 's3']);
    expect(r[1].exercises[0].rest).toBe(75);
  });
  test('première fusion : séances des deux appareils réunies', () => {
    const r = mergeFirstLogin(
      { muscuLog: { u: 5, v: journalPourCompte([seance(1)]) } },
      { muscuLog: { u: 3, v: journalPourCompte([seance(2)]) } }
    );
    expect(r.data.muscuLog.v.map((x) => x.id)).toEqual(['s1', 's2']);
  });
  test('conflit sur le suivi : journées et mesures réunies', () => {
    const r = mergeSync(
      {
        suivi: {
          u: 9,
          v: {
            v: 1,
            jours: { '2026-12-10': { eau: 3 } },
            mesures: [{ date: '2026-12-10', tourTaille: 80 }],
          },
        },
      },
      {
        suivi: {
          u: 8,
          v: {
            v: 1,
            jours: { '2026-12-09': { eau: 2 } },
            mesures: [{ date: '2026-12-09', tourTaille: 81 }],
          },
        },
      },
      { dirty: { suivi: true }, base: { suivi: 4 } }
    );
    expect(Object.keys(r.data.suivi.v.jours).sort()).toEqual(['2026-12-09', '2026-12-10']);
    expect(r.data.suivi.v.mesures).toHaveLength(2);
  });
  test('suivi envoyé sans photos ; empreinte indépendante des photos', () => {
    const s = {
      v: 1,
      jours: { '2026-12-10': { eau: 2 } },
      mesures: [],
      photos: [{ date: '2026-12-10', uri: 'file:///a.jpg', vue: 'face' }],
    };
    expect(suiviPourCompte(s).photos).toBeUndefined();
    expect(empreinteSuivi(s)).toBe(empreinteSuivi({ ...s, photos: [] }));
    expect(cleanSuiviStocke('x')).toEqual({ v: 1, jours: {}, mesures: [], photos: [] });
  });
  test('envoi trop lourd : le journal Muscu est allégé avant tout', () => {
    const v = journalPourCompte(Array.from({ length: 120 }, (_, i) => seance(i)));
    const data = { muscuLog: { u: 2, v }, notes: { u: 1, v: {} } };
    const corps = (d) => ({ data: d });
    const taille60 = JSON.stringify(corps({ ...data, muscuLog: { u: 2, v: v.slice(-60) } })).length;
    const r = allegerJournal(data, ['muscuLog'], corps, taille60);
    expect(r.muscuLog.v).toHaveLength(60);
    expect(allegerJournal(data, ['notes'], corps, 10)).toBe(data);
  });
});

describe('stockage : une seule fiche « Moi »', () => {
  const foyer = (members) => mockStore.set(MENUS_KEY.household, env({ members }));

  test('une pesée dans la Muscu met à jour le poids du membre principal', async () => {
    foyer([
      { id: 'a', name: 'Moi', age: 30, sex: 'm', heightCm: 180, weightKg: 82 },
      { id: 'e', age: 6 },
    ]);
    const sources = [];
    const off = onMenusLocalWrite((names, info) => sources.push([names.join(','), info.source]));
    expect(await saveMuscu({ ...FICHE, weights: [{ date: '2026-12-11', kg: 79.5 }] })).toBe(true);
    off();
    expect(lire(MENUS_KEY.household).members[0].weightKg).toBe(79.5);
    expect(lire(MENUS_KEY.household).members[0].goal).toBe('perdre');
    expect(lire(MENUS_KEY.household).members[1].age).toBe(6);
    expect(sources).toEqual([
      ['muscu', 'muscu'],
      ['household', 'muscu'],
    ]);
    const p = await loadProfile();
    expect(p.sport && p.sport.memberId).toBe('a');
    expect(p.sport.weekdays).toBeNull(); // pas encore de programme
    await saveMuscuProgram(PROGRAMME);
    expect((await loadProfile()).sport.weekdays).toEqual([0, 2, 4]);
  });

  test('le foyer modifié dans les menus met à jour la fiche Muscu existante', async () => {
    foyer([{ id: 'a', age: 30, sex: 'm', heightCm: 180, weightKg: 80 }]);
    await saveMuscu({ ...FICHE, weights: [{ date: '2026-12-01', kg: 80 }] });
    const p = await saveProfile({
      members: [{ id: 'a', age: 31, sex: 'm', heightCm: 181, weightKg: 78, goal: 'muscler' }],
    });
    const mu = await loadMuscu();
    expect(mu).toMatchObject({ age: 31, heightCm: 181, goal: 'recompo' });
    expect(currentWeight(mu)).toBe(78);
    expect(p.sport.memberId).toBe('a'); // en mémoire, jamais écrit dans le profil enregistré
    expect(lire(MENUS_KEY.profile).sport).toBeUndefined();
  });

  test('sans fiche Muscu, les menus n en créent pas', async () => {
    await saveProfile({ members: [{ id: 'a', age: 31 }] });
    expect(mockStore.has(MENUS_KEY.muscu)).toBe(false);
  });

  test('migration : les deux fiches accordées, sexe et âge vides pris du compte', async () => {
    foyer([{ id: 'a', heightCm: 170 }]);
    mockStore.set(MENUS_KEY.muscu, env({ weightKg: 70, heightCm: null }));
    await accorderFicheMoi({ compte: { gender: 'female', dob: '1996-01-01' } });
    const m = lire(MENUS_KEY.household).members[0];
    expect(m).toMatchObject({ sex: 'f', heightCm: 170, weightKg: 70 });
    expect(m.age).toBeGreaterThanOrEqual(29);
    const mu = await loadMuscu();
    expect(mu).toMatchObject({ sex: 'f', heightCm: 170, age: m.age });
  });
});

describe('stockage : suivi sur le compte', () => {
  const SUIVI = {
    v: 1,
    jours: { '2026-12-10': { eau: 3 } },
    mesures: [{ date: '2026-12-10', tourTaille: 80 }],
    photos: [{ date: '2026-12-10', uri: 'file:///p.jpg', vue: 'face' }],
  };

  test('un suivi écrit par l écran de suivi part sans ses photos, horodaté', async () => {
    mockStore.set('MENUS_SUIVI', JSON.stringify(SUIVI));
    const snap = await readSyncSnapshot();
    expect(snap.entries.suivi.v).toEqual({ v: 1, jours: SUIVI.jours, mesures: SUIVI.mesures });
    expect(snap.state.dirty.suivi).toBe(true);
    const u = snap.entries.suivi.u;
    // relu sans changement : pas de nouvel horodatage
    expect((await readSyncSnapshot()).entries.suivi.u).toBe(u);
  });

  test('suivi reçu du compte : photos locales et format brut gardés', async () => {
    mockStore.set('MENUS_SUIVI', JSON.stringify(SUIVI));
    const r = await applySyncEntries({
      owner: '1',
      entries: { suivi: { u: 50, v: { v: 1, jours: { '2026-12-11': { eau: 1 } }, mesures: [] } } },
      stamps: {},
      dirty: [],
    });
    expect(r.applied).toContain('suivi');
    const brut = JSON.parse(mockStore.get('MENUS_SUIVI'));
    expect(brut.data).toBeUndefined();
    expect(Object.keys(brut.jours)).toEqual(['2026-12-11']);
    expect(brut.photos).toEqual(SUIVI.photos);
    // écrit par la fusion : pas renvoyé comme une modification locale
    const snap = await readSyncSnapshot();
    expect(snap.state.dirty.suivi).toBeUndefined();
  });

  test('journal reçu du compte : les séances locales complètes restent', async () => {
    mockStore.set(MENUS_KEY.muscuLog, env([seance(1), seance(2)]));
    await applySyncEntries({
      owner: '1',
      entries: { muscuLog: { u: 50, v: journalPourCompte([seance(2), seance(3)]) } },
      stamps: {},
      dirty: [],
    });
    const log = lire(MENUS_KEY.muscuLog);
    expect(log.map((x) => x.id)).toEqual(['s1', 's2', 's3']);
    expect(log[1].exercises[0].rest).toBe(75);
  });
});
