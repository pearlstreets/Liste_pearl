import {
  buildProgram,
  cleanProgram,
  swapInProgram,
  addToProgram,
  editInProgram,
  moveInProgram,
  estimateMinutes,
  startSession,
  suggestSets,
  cleanLog,
  nextDay,
  oneRm,
  sessionStats,
  records,
  newRecords,
  exerciseHistory,
  trainingStats,
  sessionExercise,
  alternativesOf,
  EXERCISES,
  exerciseById,
} from '../lib/menus/muscuTraining';
import { exercisesFor } from '../lib/menus/muscuExercises';

const T0 = Date.parse('2026-11-02T18:00:00');
const fin = (s, sets, minutes = 60) => ({
  ...s,
  endedAt: s.startedAt + minutes * 60000,
  exercises: s.exercises.map((x) => ({
    ...x,
    sets: x.sets.map((st) => ({ ...st, ...sets(x, st), done: true })),
  })),
});

describe('muscu entraînement', () => {
  test('bibliothèque cohérente', () => {
    const ids = new Set(EXERCISES.map((x) => x.id));
    expect(ids.size).toBe(EXERCISES.length);
    expect(exercisesFor('poids-corps').every((x) => x.equip === 'poids-corps')).toBe(true);
    expect(
      alternativesOf('developpe-couche', 'maison').every(
        (x) => x.muscle === 'pectoraux' && x.equip !== 'barre'
      )
    ).toBe(true);
  });
  test('programme par nombre de séances et lieu', () => {
    for (const days of [1, 2, 3, 4, 5, 6])
      for (const place of ['salle', 'maison', 'poids-corps'])
        for (const level of ['debutant', 'avance']) {
          const p = buildProgram({ days, place, level, goal: 'masse' });
          expect(p.days.length).toBe(days);
          p.days.forEach((d) => {
            expect(d.exercises.length).toBeGreaterThanOrEqual(4);
            expect(new Set(d.exercises.map((x) => x.exId)).size).toBe(d.exercises.length);
            d.exercises.forEach((x) =>
              expect(exercisesFor(place).map((e) => e.id)).toContain(x.exId)
            );
          });
          expect(cleanProgram(p)).toEqual(p);
        }
    // A et B diffèrent
    const p = buildProgram({ days: 2 });
    expect(p.days[0].exercises.map((x) => x.exId)).not.toEqual(
      p.days[1].exercises.map((x) => x.exId)
    );
    expect(estimateMinutes(p.days[0])).toBeGreaterThan(30);
  });
  test('édition du programme', () => {
    let p = buildProgram({ days: 3 });
    const d = p.days[0];
    p = swapInProgram(p, d.id, 0, 'presse');
    expect(p.days[0].exercises[0].exId).toBe('presse');
    p = addToProgram(p, d.id, 'curl-marteau');
    expect(p.days[0].exercises.at(-1).exId).toBe('curl-marteau');
    p = editInProgram(p, d.id, 0, { sets: 5, repsMin: 5, repsMax: 5 });
    expect(p.days[0].exercises[0].sets).toBe(5);
    const second = p.days[0].exercises[1].exId;
    p = moveInProgram(p, d.id, 1, -1);
    expect(p.days[0].exercises[0].exId).toBe(second);
    const n = p.days[0].exercises.length;
    p = editInProgram(p, d.id, 0, null);
    expect(p.days[0].exercises.length).toBe(n - 1);
    expect(cleanProgram(null)).toBeNull();
  });
  test('surcharge progressive', () => {
    const planned = { exId: 'developpe-couche', sets: 3, repsMin: 6, repsMax: 10, rest: 120 };
    expect(suggestSets([], planned)).toEqual([
      { kg: null, reps: 6 },
      { kg: null, reps: 6 },
      { kg: null, reps: 6 },
    ]);
    const day = { id: 'j1', split: 'push', exercises: [planned] };
    let s1 = fin(startSession([], day, T0), () => ({ kg: 60, reps: 8 }));
    let log = cleanLog([s1]);
    expect(suggestSets(log, planned).map((x) => [x.kg, x.reps])).toEqual([
      [60, 9],
      [60, 9],
      [60, 9],
    ]);
    const s2 = fin(startSession(log, day, T0 + 3 * 864e5), () => ({ kg: 60, reps: 10 }));
    log = cleanLog([s1, s2]);
    expect(suggestSets(log, planned).map((x) => [x.kg, x.reps])).toEqual([
      [62.5, 6],
      [62.5, 6],
      [62.5, 6],
    ]);
    // poids du corps
    const bw = { exId: 'pompes', sets: 2, repsMin: 8, repsMax: 12, rest: 60 };
    expect(suggestSets([], bw)[0].kg).toBe(0);
  });
  test('rotation, stats et records', () => {
    const p = buildProgram({ days: 3 });
    expect(nextDay(p, []).id).toBe('j1');
    const s1 = fin(startSession([], p.days[0], T0), (x, st) => ({ kg: 50, reps: 8 }));
    expect(nextDay(p, [s1]).id).toBe('j2');
    const s3 = fin(startSession([], p.days[2], T0 + 2 * 864e5), () => ({ kg: 50, reps: 8 }));
    expect(nextDay(p, cleanLog([s1, s3])).id).toBe('j1');
    expect(oneRm(100, 1)).toBe(100);
    expect(oneRm(100, 10)).toBeCloseTo(133.3, 1);
    const st = sessionStats(s1);
    expect(st.minutes).toBe(60);
    expect(st.sets).toBeGreaterThan(5);
    const first = p.days[0].exercises[0].exId;
    const s4 = fin(startSession([], p.days[0], T0 + 7 * 864e5), (x) => ({
      kg: x.exId === first ? 55 : 50,
      reps: 8,
    }));
    const log = cleanLog([s1, s3]);
    const pr = newRecords(log, s4);
    expect(pr.map((x) => x.exId)).toContain(first);
    expect(records(cleanLog([s1, s3, s4])).get(first).kg).toBe(55);
    expect(exerciseHistory(cleanLog([s1, s4]), first).map((x) => x.kg)).toEqual([50, 55]);
    const ts = trainingStats(cleanLog([s1, s3, s4]), 3, '2026-11-10');
    expect(ts.thisWeek).toBe(1);
    expect(ts.streakWeeks).toBe(2);
    expect(ts.weekDays[0]).toBe(true);
    expect(Object.keys(ts.muscleSets).length).toBeGreaterThan(2);
  });
  test('séance libre et exercice ajouté', () => {
    const s = startSession([], null, T0);
    expect(s.exercises).toEqual([]);
    const x = sessionExercise([], 'gainage');
    expect(x.sets.length).toBe(3);
    expect(exerciseById('gainage').unit).toBe('sec');
    expect(cleanLog([{ startedAt: 'x' }, null, { ...s }])).toEqual([]); // non terminée : pas dans le journal
  });
});

describe('charge de départ', () => {
  const { startingLoad, suggestSets } = require('../lib/menus/muscuTraining');
  const homme = { sex: 'm', weightKg: 80, level: 'debutant' };
  it("propose une charge prudente au palier de l'exercice", () => {
    const dc = startingLoad('developpe-couche', homme, 10);
    expect(dc).toBeGreaterThanOrEqual(30);
    expect(dc).toBeLessThanOrEqual(50);
    expect(dc % 2.5).toBe(0);
    const curl = startingLoad('curl-halteres', homme, 12);
    expect(curl).toBeGreaterThanOrEqual(4);
    expect(curl).toBeLessThanOrEqual(10);
  });
  it("rien au poids du corps ni à l'élastique, moins lourd pour une débutante", () => {
    expect(startingLoad('pompes', homme)).toBeNull();
    expect(startingLoad('curl-elastique', homme)).toBeNull();
    expect(startingLoad('squat', { ...homme, sex: 'f' })).toBeLessThan(
      startingLoad('squat', homme)
    );
  });
  it('première séance : séries avec une charge, calée sur le matériel', () => {
    const sets = suggestSets(
      [],
      { exId: 'curl-halteres', sets: 3, repsMin: 8, repsMax: 12 },
      (id, kg) => Math.floor(kg / 2) * 2,
      homme
    );
    expect(sets).toHaveLength(3);
    expect(sets[0].kg).toBeGreaterThan(0);
    expect(sets[0].kg % 2).toBe(0);
  });
});

describe('charge toujours proposée', () => {
  const { fillLoads } = require('../lib/menus/muscuTraining');
  const homme = { sex: 'm', weightKg: 80, level: 'debutant' };
  const seance = (sets) => ({
    id: 's1',
    startedAt: 1.7e12,
    exercises: [{ exId: 'squat', repsMin: 6, repsMax: 10, sets }],
  });
  it('remplit les séries sans charge (séance reprise d avant les charges de départ)', () => {
    const s = fillLoads(
      seance([
        { kg: null, reps: 6, done: false },
        { kg: 0, reps: 6, done: false },
      ]),
      homme
    );
    const kgs = s.exercises[0].sets.map((x) => x.kg);
    expect(kgs[0]).toBeGreaterThan(0);
    expect(kgs[1]).toBe(kgs[0]);
  });
  it('fiche sans poids : charge quand même, calée sur le matériel', () => {
    const s = fillLoads(
      seance([{ kg: null, reps: 6, done: false }]),
      { sex: 'f' },
      (id, kg) => Math.floor(kg / 5) * 5 || 5
    );
    expect(s.exercises[0].sets[0].kg % 5).toBe(0);
    expect(s.exercises[0].sets[0].kg).toBeGreaterThan(0);
  });
  it('ne touche ni une séance complète, ni le poids du corps, ni la série reprise d une faite', () => {
    const plein = seance([{ kg: 40, reps: 6, done: false }]);
    expect(fillLoads(plein, homme)).toBe(plein);
    const bw = {
      id: 's',
      startedAt: 1.7e12,
      exercises: [{ exId: 'pompes', sets: [{ kg: 0, reps: 8 }] }],
    };
    expect(fillLoads(bw, homme)).toBe(bw);
    const suite = fillLoads(
      seance([
        { kg: 30, reps: 6, done: true },
        { kg: null, reps: 6, done: false },
      ]),
      homme
    );
    expect(suite.exercises[0].sets[1].kg).toBe(30);
  });
});
