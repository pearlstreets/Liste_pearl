// Muscu, yoga ou les deux : programme, fiche, retour au programme précédent, écriture depuis le Profil.
jest.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k) => (m.has(k) ? m.get(k) : null)),
      setItem: jest.fn(async (k, v) => void m.set(k, v)),
      removeItem: jest.fn(async (k) => void m.delete(k)),
      multiGet: jest.fn(async (ks) => ks.map((k) => [k, m.has(k) ? m.get(k) : null])),
      multiSet: jest.fn(async (ps) => ps.forEach(([k, v]) => m.set(k, v))),
      multiRemove: jest.fn(async (ks) => ks.forEach((k) => m.delete(k))),
      getAllKeys: jest.fn(async () => [...m.keys()]),
      clear: jest.fn(async () => m.clear()),
    },
  };
});
const fs = require('fs');
const path = require('path');
const { champsActivite, cleanMuscu, muscuNeeds } = require('../lib/menus/muscu');
const T = require('../lib/menus/muscuTraining');
const { exerciseById } = require('../lib/menus/muscuExercises');
const {
  activiteAffichee,
  programmePour,
  programmeActivite,
} = require('../lib/menus/muscuActivite');
const S = require('../lib/menus/storage');

const estYoga = (x) => String(x.exId).startsWith('yoga-');
const base = { sex: 'f', age: 32, heightCm: 168, weightKg: 62, trainDays: 3 };

describe('programme selon l’activité', () => {
  test('yoga : toutes les séances, tous les niveaux, détente à la fin, sans matériel', () => {
    for (const level of ['debutant', 'intermediaire', 'avance'])
      for (let days = 1; days <= 7; days++) {
        const p = T.cleanProgram(T.buildProgram({ days, level, activite: 'yoga', place: 'salle' }));
        expect(p.days).toHaveLength(days);
        expect(T.activiteDe(p)).toBe('yoga');
        p.days.forEach((d) => {
          expect(d.where).toBe('maison');
          expect(d.exercises.length).toBeGreaterThanOrEqual(5);
          expect(new Set(d.exercises.map((x) => x.exId)).size).toBe(d.exercises.length);
          d.exercises.forEach((x) => {
            expect(estYoga(x)).toBe(true);
            expect(exerciseById(x.exId)).toBeTruthy();
          });
          expect(d.exercises[d.exercises.length - 1].exId).toBe('yoga-savasana');
        });
      }
  });
  test('les deux : muscu et yoga en alternance ; une seule séance reste de la muscu', () => {
    const p = T.cleanProgram(T.buildProgram({ days: 4, activite: 'deux', place: 'salle' }));
    expect(p.days.map((d) => d.exercises.every(estYoga))).toEqual([false, true, false, true]);
    expect(T.activiteDe(p)).toBe('deux');
    expect(T.activiteDe(T.buildProgram({ days: 1, activite: 'deux' }))).toBe('muscu');
  });
  test('muscu : programme inchangé quand l’activité n’est pas précisée', () => {
    for (let days = 1; days <= 7; days++)
      expect(T.buildProgram({ days, activite: 'muscu' })).toEqual(T.buildProgram({ days }));
  });
  test('durée choisie respectée', () => {
    const p = T.buildProgram({ days: 2, level: 'avance', activite: 'yoga', trainMin: 20 });
    p.days.forEach((d) => expect(T.estimateMinutes(d)).toBeLessThanOrEqual(20));
  });
});

describe('fiche', () => {
  test('ancienne fiche ou valeur inconnue : muscu', () => {
    expect(cleanMuscu({}).activite).toBe('muscu');
    expect(cleanMuscu({ activite: 'boxe' }).activite).toBe('muscu');
    expect(cleanMuscu({ activite: 'yoga' }).activite).toBe('yoga');
  });
  test('objectif jamais choisi : maintien en yoga ; objectif choisi : gardé', () => {
    expect(champsActivite({}, 'yoga')).toEqual({ activite: 'yoga', goal: 'maintien' });
    expect(champsActivite({ activite: 'muscu', goal: 'maintien' }, 'muscu')).toEqual({
      activite: 'muscu',
    });
    // fiche remplie, objectif venu des Menus : jamais remplacé
    expect(champsActivite({ ...base, goal: 'seche' }, 'yoga')).toEqual({ activite: 'yoga' });
    expect(champsActivite({ ...base, goal: 'seche' }, 'muscu')).toEqual({ activite: 'muscu' });
    expect(champsActivite({ goal: 'seche', goalChosen: true }, 'yoga')).toEqual({
      activite: 'yoga',
    });
  });
  test('le yoga dépense moins que la muscu ; femme et homme comptés différemment', () => {
    const k = (x) => muscuNeeds({ ...base, ...x }).kcal;
    expect(k({ activite: 'yoga' })).toBeLessThan(k({ activite: 'muscu' }));
    expect(k({ sex: 'm' })).toBeGreaterThan(k({ sex: 'f' }));
  });
});

describe('changer d’activité', () => {
  test('revenir à la muscu rend le programme de muscu tel quel', () => {
    const muscu = T.cleanProgram(programmePour(base));
    muscu.days[0].name = 'Ma séance';
    const yoga = programmeActivite({ ...base, activite: 'yoga' }, muscu);
    expect(activiteAffichee(null, yoga)).toBe('yoga');
    const retour = programmeActivite({ ...base, activite: 'muscu' }, yoga);
    expect(retour.days).toEqual(T.cleanProgram(muscu).days);
  });
  test('les deux avec une seule séance : choix gardé, programme inchangé', () => {
    const une = { ...base, trainDays: 1 };
    const p = T.cleanProgram(programmePour(une));
    const deux = programmeActivite({ ...une, activite: 'deux' }, p);
    expect(deux).toEqual(p);
    expect(activiteAffichee({ activite: 'deux' }, deux)).toBe('deux');
  });
  test('une séance de yoga puis « les deux » : la séance de musculation revient', () => {
    const une = { ...base, trainDays: 1 };
    const yoga = programmeActivite({ ...une, activite: 'yoga' }, programmePour(une));
    expect(T.activiteDe(programmeActivite({ ...une, activite: 'deux' }, yoga))).toBe('muscu');
  });
  test('programme retouché (séance retirée) : rendu tel quel', () => {
    const p = T.cleanProgram(programmePour(base));
    const court = T.cleanProgram({ ...p, days: p.days.slice(0, 2) });
    const yoga = programmeActivite({ ...base, activite: 'yoga' }, court);
    expect(programmeActivite({ ...base, activite: 'muscu' }, yoga).days).toEqual(court.days);
  });
  test('yoga : ni montée ni semaine allégée, même après des semaines', () => {
    const { progressiveProgram } = require('../lib/menus/muscuMontee');
    const p = T.cleanProgram(programmePour({ ...base, activite: 'yoga' }));
    const log = [];
    for (let i = 60; i > 0; i -= 2) {
      const at = Date.UTC(2026, 11, 30, 12) - i * 864e5;
      const d = p.days[(i / 2) % p.days.length];
      log.push(
        T.cleanSession({
          id: `s${i}`,
          date: new Date(at).toISOString().slice(0, 10),
          dayId: d.id,
          split: d.split,
          startedAt: at,
          endedAt: at + 12e5,
          exercises: d.exercises.map((x) => ({
            exId: x.exId,
            rest: 15,
            sets: [{ kg: 0, reps: 45, done: true }],
          })),
        })
      );
    }
    const plan = progressiveProgram(p, {
      log,
      profile: cleanMuscu({ ...base, activite: 'yoga' }),
      today: '2026-12-30',
    });
    expect(plan.state.deload).toBe(false);
  });
  test('durée comptée pour le yoga proche des séances composées', () => {
    const { YOGA_MIN } = require('../lib/menus/muscu');
    for (const level of Object.keys(YOGA_MIN)) {
      const p = programmePour({ ...base, level, activite: 'yoga' });
      const moy = p.days.reduce((s, d) => s + T.estimateMinutes(d), 0) / p.days.length;
      expect(Math.abs(moy - YOGA_MIN[level])).toBeLessThanOrEqual(6);
    }
  });
  test('même activité : programme inchangé', () => {
    const p = T.cleanProgram(programmePour(base));
    expect(programmeActivite(base, p)).toEqual(p);
  });
});

describe('Profil : une seule fiche pour toute l’app', () => {
  test('mesure jamais réglée : jamais inventée ni enregistrée', async () => {
    const { ecrireProfilSport, besoinsAffiches } = require('../screens/profile/profilSport');
    const vous = { sex: null, age: null, heightCm: null, weightKg: null, activite: 'yoga' };
    expect(besoinsAffiches({}, vous)).toBeNull();
    expect(await ecrireProfilSport({ ecrit: { activite: 'muscu' } }, vous)).toBe(true);
    expect(await S.loadMuscu()).toMatchObject({
      age: null,
      heightCm: null,
      weightKg: null,
      activite: 'yoga',
      goal: 'maintien',
    });
  });
  test('mesures et activité écrites, programme de yoga créé, onglet Sport prévenu, menus accordés', async () => {
    await require('@react-native-async-storage/async-storage').default.clear();
    const vus = [];
    const off = S.onMenusLocalWrite((noms, info) => vus.push([noms, info && info.source]));
    const f = await S.modifierProfilSport({ ...base, trainDays: undefined, activite: 'yoga' });
    off();
    expect(f).toMatchObject({ sex: 'f', age: 32, heightCm: 168, weightKg: 62, activite: 'yoga' });
    expect(await S.loadMuscu()).toMatchObject({ heightCm: 168, weightKg: 62, activite: 'yoga' });
    expect(T.activiteDe(await S.loadMuscuProgram())).toBe('yoga');
    expect(vus.some(([n, s]) => n.includes('muscuProgram') && s === 'profilSport')).toBe(true);
    const { principalMember } = require('../lib/menus/needs');
    const pr = await S.loadProfile();
    const moi = principalMember(pr.members || pr.dormant);
    if (moi) expect(moi).toMatchObject({ sex: 'f', heightCm: 168, weightKg: 62 });
  });
  test('retour à la muscu puis au yoga : rien de perdu', async () => {
    const yoga = await S.loadMuscuProgram();
    await S.modifierProfilSport({ activite: 'muscu' });
    expect(T.activiteDe(await S.loadMuscuProgram())).toBe('muscu');
    await S.modifierProfilSport({ activite: 'yoga' });
    expect((await S.loadMuscuProgram()).days).toEqual(yoga.days);
  });
});

test('textes présents dans les 13 langues', () => {
  const dir = path.join(__dirname, '..', 'locales');
  const langues = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  expect(langues.length).toBeGreaterThanOrEqual(13);
  langues.forEach((f) => {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    ['titre', 'muscu', 'yoga', 'deux', 'partYoga', 'partDeux'].forEach((k) =>
      expect(d.menus.muscu[`ac_${k}`]).toBeTruthy()
    );
    ['sportProfil', 'sportProfilAide', 'sportBesoins', 'sportAide', 'sportErreur'].forEach((k) =>
      expect(d.profile[k]).toBeTruthy()
    );
  });
});
