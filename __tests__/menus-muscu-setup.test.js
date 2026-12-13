import {
  cleanHome,
  ownedAt,
  canDo,
  loads,
  nearestLoad,
  recoveryStatus,
  tiredFor,
  bestTrainingHours,
  maxConsecutive,
  DEFAULT_WEEKDAYS,
  sleepDuration,
  gymBarKg,
  gymSnap,
  GYM_BAR_KG,
  GYM_EZ_KG,
} from '../lib/menus/muscuSetup';
import { exerciseById, exercisesFor } from '../lib/menus/muscuExercises';
import { buildProgram, suggestSets, startSession, cleanLog } from '../lib/menus/muscuTraining';
import { cleanMuscu, trainingWeekdays, daySchedule } from '../lib/menus/muscu';

const home = cleanHome({
  items: ['tapis', 'traction', 'elastiques', 'xx'],
  halteres: 'disques',
  poigneeKg: 2,
  disques: [
    { kg: 5, n: 4 },
    { kg: 2.5, n: 4 },
    { kg: 1.25, n: 4 },
  ],
});

describe('muscu matériel et récupération', () => {
  test('inventaire et matériel disponible', () => {
    expect(home.items).toEqual(['tapis', 'traction', 'elastiques']);
    const o = ownedAt('maison', home);
    expect(o.has('halteres')).toBe(true);
    expect(o.has('barre')).toBe(false);
    expect(canDo(exerciseById('tractions'), o)).toBe(true);
    expect(canDo(exerciseById('developpe-couche-halteres'), o)).toBe(false); // pas de banc
    expect(exercisesFor(o).every((x) => canDo(x, o))).toBe(true);
    expect(ownedAt('salle').has('machine')).toBe(true);
  });
  test('charges réalisables avec les disques (haltères : 4 disques par taille utilisée)', () => {
    const l = loads('halteres', home).map((x) => x.kg);
    // poignée 2 + 2 x (0, 1.25, 2.5, 3.75, 5, 6.25, 7.5, 8.75)
    expect(l).toEqual([2, 4.5, 7, 9.5, 12, 14.5, 17, 19.5]);
    expect(nearestLoad('halteres', 13, home, 'up').kg).toBe(14.5);
    expect(nearestLoad('halteres', 13, home, 'down').kg).toBe(12);
    expect(nearestLoad('halteres', 12, home).perSide).toEqual([5]);
    expect(loads('barre', home)).toEqual([]);
    expect(nearestLoad('barre', 62.5, null).perSide).toEqual([20, 1.25]);
  });
  test('progression calée sur les charges possibles', () => {
    const planned = { exId: 'curl-halteres', sets: 2, repsMin: 10, repsMax: 15, rest: 60 };
    const s = startSession(
      [],
      { id: 'j1', split: 'full', exercises: [planned] },
      Date.parse('2026-11-02T18:00:00')
    );
    s.exercises[0].sets = s.exercises[0].sets.map(() => ({ kg: 12, reps: 15, done: true }));
    const log = cleanLog([{ ...s, endedAt: s.startedAt + 3600000 }]);
    const snap = (id, kg, dir) => (nearestLoad('halteres', kg, home, dir) || {}).kg;
    expect(suggestSets(log, planned, snap)[0]).toEqual({ kg: 14.5, reps: 10 });
    const max = cleanLog([
      {
        ...s,
        endedAt: s.startedAt + 3600000,
        exercises: [
          { ...s.exercises[0], sets: s.exercises[0].sets.map((x) => ({ ...x, kg: 19.5 })) },
        ],
      },
    ]);
    expect(suggestSets(max, planned, snap)[0]).toEqual({ kg: 19.5, reps: 16 });
  });
  test('programme : maison, mixte et muscles prioritaires', () => {
    const owned = { salle: ownedAt('salle'), maison: ownedAt('maison', home) };
    const p = buildProgram({ days: 4, place: 'mixte', gymDays: 2, owned, focus: ['biceps'] });
    expect(p.days.filter((d) => d.where === 'salle').length).toBe(2);
    p.days
      .filter((d) => d.where === 'maison')
      .forEach((d) =>
        d.exercises.forEach((x) => expect(canDo(exerciseById(x.exId), owned.maison)).toBe(true))
      );
    const haut = p.days.find((d) => d.split.startsWith('haut'));
    const bi = haut.exercises.filter((x) => exerciseById(x.exId).muscle === 'biceps');
    expect(bi.length).toBeGreaterThanOrEqual(1);
    expect(bi[0].sets).toBe(4); // une série de plus
    const sans = buildProgram({ days: 4, place: 'mixte', gymDays: 2, owned });
    expect(sans.days.find((d) => d.split.startsWith('haut')).exercises.length).toBe(
      haut.exercises.length - 1
    );
    const nu = buildProgram({
      days: 3,
      place: 'maison',
      owned: { maison: ownedAt('maison', {}) },
      goal: 'seche',
    });
    nu.days.forEach((d) =>
      d.exercises.forEach((x) => expect(exerciseById(x.exId).equip).toBe('poids-corps'))
    );
    const sac = buildProgram({
      days: 2,
      place: 'maison',
      owned: { maison: ownedAt('maison', { items: ['sac'] }) },
      goal: 'seche',
    });
    expect(sac.days[0].exercises.at(-1).exId).toBe('boxe-sac');
  });
  test('récupération des muscles', () => {
    const t0 = Date.parse('2026-11-10T18:00:00');
    const log = [
      {
        startedAt: t0 - 3600000,
        endedAt: t0,
        exercises: [
          { exId: 'squat', sets: [1, 2, 3, 4].map(() => ({ kg: 80, reps: 8, done: true })) },
        ],
      },
    ];
    const st = recoveryStatus(log, exerciseById, t0 + 36 * 3600000);
    expect(st.quadriceps.need).toBe(72);
    expect(st.quadriceps.pct).toBeCloseTo(0.5, 2);
    expect(st.quadriceps.hoursLeft).toBe(36);
    expect(st.fessiers.sets).toBe(2);
    const tired = tiredFor(
      { exercises: [{ exId: 'presse' }, { exId: 'curl-barre' }] },
      st,
      exerciseById
    );
    expect(tired.map((x) => x.muscle)).toEqual(['quadriceps']);
  });
  test('semaine, sommeil et meilleur moment', () => {
    expect(DEFAULT_WEEKDAYS[3]).toEqual([0, 2, 4]);
    expect(maxConsecutive([0, 1, 2, 4])).toBe(3);
    expect(maxConsecutive([6, 0])).toBe(2);
    const m = cleanMuscu({ trainWeekdays: [4, 1, 1, 9], trainDays: 5 });
    expect(m.trainWeekdays).toEqual([1, 4]);
    expect(m.trainDays).toBe(2);
    expect(trainingWeekdays({ trainDays: 3 })).toEqual([0, 2, 4]);
    expect(sleepDuration(23, 7)).toBe(8);
    const best = bestTrainingHours({ wakeHour: 7, sleepHour: 23, workStart: 9, workEnd: 18 });
    expect(best[0].hour).toBe(18);
    best.forEach((b) => expect(b.hour < 9 || b.hour >= 18).toBe(true));
    // dîner calé sur un coucher à 21 h
    const s = daySchedule(
      {
        sex: 'm',
        age: 30,
        heightCm: 180,
        weightKg: 80,
        wakeHour: 6,
        sleepHour: 21,
        meals: 3,
        trainDays: 0,
      },
      false
    );
    expect(s.find((x) => x.kind === 'diner').at).toBeLessThanOrEqual(21 * 60 - 150);
    expect(cleanMuscu({ place: 'poids-corps' }).place).toBe('maison');
  });
});

import { trainingSlots, idealDay } from '../lib/menus/muscu';

describe('muscu moment de la séance', () => {
  const base = {
    sex: 'm',
    age: 30,
    heightCm: 180,
    weightKg: 80,
    wakeHour: 7,
    sleepHour: 23,
    trainMin: 60,
    trainHour: 18,
    meals: 4,
    trainDays: 4,
  };
  test('trois propositions distinctes, calées sur les repas', () => {
    const s = trainingSlots(base);
    expect(s.length).toBe(3);
    for (let i = 0; i < s.length; i++)
      for (let j = i + 1; j < s.length; j++)
        expect(Math.abs(s[i].hour - s[j].hour)).toBeGreaterThanOrEqual(2);
    expect(s.some((x) => x.why === 'avantRepas' || x.why === 'apresRepas')).toBe(true);
    s.filter((x) => x.why === 'apresRepas').forEach((x) =>
      expect(x.gapMin).toBeGreaterThanOrEqual(90)
    );
    const travail = trainingSlots({ ...base, workStart: 9, workEnd: 18 });
    travail.forEach((x) => expect(x.hour < 9 || x.hour >= 18).toBe(true));
  });
  test('journée idéale : douche après la séance, aucun repas pendant', () => {
    const d = idealDay(base);
    const se = d.find((x) => x.kind === 'seance');
    expect(se.at).toBe(18 * 60);
    expect(d.find((x) => x.kind === 'douche').at).toBe(19 * 60 + 5);
    expect(d.filter((x) => x.at > se.at && x.at < se.end).length).toBe(0);
    expect(d[0].kind).toBe('reveil');
    expect(d[d.length - 1].kind).toBe('dodo');
  });
});

describe('barre de salle : départ à vide', () => {
  const light = { sex: 'f', weightKg: 55, level: 'debutant', heightCm: 165, age: 30 };
  test('curl et barre au front : barre EZ de 10 kg, gros mouvements : barre de 20 kg', () => {
    expect(GYM_BAR_KG).toBe(20);
    expect(GYM_EZ_KG).toBe(10);
    expect(gymBarKg('curl-barre')).toBe(10);
    expect(gymBarKg('barre-front')).toBe(10);
    ['developpe-couche', 'squat', 'souleve-de-terre', 'rowing-barre', 'developpe-militaire']
      .filter((id) => exerciseById(id))
      .forEach((id) => {
        expect(gymBarKg(id)).toBe(20);
        expect(gymSnap(exerciseById(id), 8)).toBe(20);
      });
    expect(gymSnap(exerciseById('curl-barre'), 6)).toBe(10);
    expect(gymSnap(exerciseById('curl-barre'), 12.5)).toBe(12.5);
    expect(gymSnap(exerciseById('barre-front'), 4)).toBe(10);
    // Hors barre : charge telle quelle.
    const db = exercisesFor('biceps').find((e) => e.equip === 'halteres');
    if (db) expect(gymSnap(db, 4)).toBe(4);
  });
  test('charges de départ en salle : curl léger sous 20 kg', () => {
    const snap = (exId, kg) => gymSnap(exerciseById(exId), kg);
    const curl = suggestSets(
      [],
      { exId: 'curl-barre', sets: 3, repsMin: 10, repsMax: 12 },
      snap,
      light
    );
    expect(curl[0].kg).toBeGreaterThanOrEqual(10);
    expect(curl[0].kg).toBeLessThan(20);
  });
  test('charges réalisables en salle avec la barre EZ', () => {
    const l = loads('barre', null, 10);
    expect(l[0]).toEqual({ kg: 10, perSide: [], base: 10 });
    expect(nearestLoad('barre', 13, null, 'down', 10).kg).toBe(12.5);
    expect(nearestLoad('barre', 13, null, 'down').kg).toBe(20);
  });
});

describe('horaires proposés dans les réglages', () => {
  const { trainingHourChoices, rhythmKnown } = require('../lib/menus/muscuSetup');
  test('sans rythme renseigné : raisons neutres, horaire actuel ajouté en tête', () => {
    const r = trainingHourChoices({ wakeHour: 7, sleepHour: 23, trainMin: 60, trainHour: 18 });
    expect(r.known).toBe(false);
    expect(r.choices[0]).toEqual({ hour: 18, score: null, why: 'actuel' });
    expect(r.choices.slice(1).every((b) => b.why === 'neutre')).toBe(true);
    expect(r.choices.some((b) => b.why === 'pic')).toBe(false);
  });
  test('horaire actuel déjà parmi les meilleurs : pas de doublon', () => {
    const r = trainingHourChoices({ wakeHour: 7, sleepHour: 23, trainMin: 60, trainHour: 16 });
    expect(r.choices.filter((b) => b.hour === 16)).toHaveLength(1);
    expect(r.choices).toHaveLength(r.best.length);
  });
  test('rythme renseigné : raisons gardées', () => {
    expect(rhythmKnown({ wakeHour: 6, sleepHour: 23 })).toBe(true);
    expect(rhythmKnown({ wakeHour: 7, sleepHour: 23, workStart: 9, workEnd: 17 })).toBe(true);
    expect(rhythmKnown({})).toBe(false);
    // indicateur explicite : un vrai profil à 7 h / 23 h sans travail reste « renseigné »
    expect(rhythmKnown({ wakeHour: 7, sleepHour: 23, rhythmSet: true })).toBe(true);
    expect(rhythmKnown({ wakeHour: 7, sleepHour: 23, rhythmSet: false })).toBe(false);
    const r = trainingHourChoices({ wakeHour: 6, sleepHour: 22, trainMin: 60, trainHour: 15 });
    expect(r.choices.some((b) => b.why === 'neutre')).toBe(false);
  });
  test('heure illisible : rien ajouté', () => {
    const r = trainingHourChoices({ trainHour: 'x' });
    expect(r.choices.some((b) => b.why === 'actuel')).toBe(false);
  });
});
