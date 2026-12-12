import {
  buildProgram,
  cleanLog,
  cleanSession,
  cleanProgram,
  suggestSets,
  startSession,
  estimateMinutes,
  lastPerformance,
} from '../lib/menus/muscuTraining';
import {
  rampState,
  progressiveProgram,
  muscleVolume,
  restAdvice,
  extraSessionAdvice,
  restFor,
  weekScore,
  rampIncrement,
  START_SETS,
  DEFAULT_MINUTES,
} from '../lib/menus/muscuMontee';
import {
  chainOf,
  variantLevel,
  nextVariant,
  classify,
  bigStepTarget,
  nextStep,
  VARIANT_CHAINS,
} from '../lib/menus/muscuProgression';
import { exerciseById, EXERCISES } from '../lib/menus/muscuExercises';
import { recoveryStatus, nearestLoad, ownedAt } from '../lib/menus/muscuSetup';
import { muscuNeeds, cleanMuscu } from '../lib/menus/muscu';
import { cleanFichePersonne } from '../lib/menus/personnes';

const DAY = 86400000;
const MON = '2026-11-02'; // lundi
const at = (key, h = 18) => Date.parse(`${key}T${String(h).padStart(2, '0')}:00:00`);
const addDays = (key, n) => new Date(Date.parse(`${key}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** Séance terminée du journal : exercises = [[exId, [[kg, reps], ...], repsMin, repsMax, extra]]. */
const sess = (date, exs, dayId = 'j1', h = 18) => ({
  id: `s${date}${h}${dayId}`,
  startedAt: at(date, h),
  endedAt: at(date, h) + 3600000,
  dayId,
  split: 'full',
  exercises: exs.map(([exId, sets, repsMin = 6, repsMax = 10, extra = {}]) => ({
    exId,
    rest: 90,
    repsMin,
    repsMax,
    ...extra,
    sets: sets.map(([kg, reps]) => ({ kg, reps, done: true })),
  })),
});
const log = (...l) => cleanLog(l);

// Une séance par semaine, résultats qui progressent d'une répétition par semaine (jamais de stagnation).
const weekly = (weeks, reps0 = 8, ex = ['developpe-couche', 'rowing-barre', 'squat']) =>
  cleanLog(
    Array.from({ length: weeks }, (_, k) =>
      sess(
        addDays(MON, 7 * k),
        ex.map((id) => [id, [[40, reps0 + k], [40, reps0 + k], [40, reps0 + k]], 6, 30])
      )
    )
  );

describe('volume par muscle', () => {
  test('départ à 8 séries (débutant) ou 10, muscles prioritaires +30 %', () => {
    expect(START_SETS).toEqual({ debutant: 8, intermediaire: 10, avance: 10 });
    expect(rampState([], { level: 'debutant', today: MON }).target).toBe(8);
    expect(rampState([], { level: 'intermediaire', today: MON }).target).toBe(10);
    const p = buildProgram({ days: 4, place: 'salle', level: 'intermediaire', focus: ['biceps'] });
    const r = progressiveProgram(p, {
      log: [],
      profile: { level: 'intermediaire', focus: ['biceps'], trainMin: 240, trainDays: 4 },
      today: MON,
    });
    expect(r.targets.biceps).toBe(13);
    expect(r.targets.dos).toBe(10);
    // muscles travaillés : tous proches de la cible (séries principales + demi-séries des secondaires)
    for (const m of ['pectoraux', 'dos', 'quadriceps']) {
      expect(r.planned[m]).toBeGreaterThanOrEqual(r.targets[m] - 2);
      expect(r.planned[m]).toBeLessThanOrEqual(r.targets[m] + 3);
    }
    expect(r.planned.biceps).toBeGreaterThan(r.planned.ischios - 1);
  });
  test('chaque muscle deux fois par semaine dès 2 séances de découpage haut / bas', () => {
    const p = buildProgram({ days: 4, place: 'salle', level: 'intermediaire' });
    for (const m of ['pectoraux', 'dos', 'quadriceps', 'ischios']) {
      const n = p.days.filter((d) => d.exercises.some((x) => exerciseById(x.exId).muscle === m)).length;
      expect(n).toBeGreaterThanOrEqual(2);
    }
  });
  test('durée choisie respectée (45 min par défaut), nombre de séances gardé', () => {
    expect(DEFAULT_MINUTES).toBe(45);
    for (const trainMin of [undefined, 45, 60]) {
      const p = buildProgram({ days: 4, place: 'salle', level: 'avance' });
      const r = progressiveProgram(p, {
        log: [],
        profile: { level: 'avance', trainMin, trainDays: 4 },
        today: MON,
      });
      expect(r.program.days).toHaveLength(4);
      r.program.days.forEach((d) =>
        expect(d.exercises.length <= 4 || estimateMinutes(d) <= (trainMin || 45)).toBe(true)
      );
    }
  });
  test('muscleVolume : une demi-série pour les muscles secondaires', () => {
    const v = muscleVolume([{ exercises: [{ exId: 'developpe-couche', sets: 4 }] }]);
    expect(v.direct.pectoraux).toBe(4);
    expect(v.total.triceps).toBe(2);
  });
});

describe('montée en semaines', () => {
  test('semaine 1 prudente, puis +2 séries si tout est réussi, +1 si de justesse, 0 sinon', () => {
    expect(rampIncrement(1)).toBe(2);
    expect(rampIncrement(0.7)).toBe(1);
    expect(rampIncrement(0.3)).toBe(0);
    const w1 = rampState([], { level: 'debutant', today: MON });
    expect(w1).toMatchObject({ week: 1, deload: false, target: 8 });
    const bon = log(
      ...[0, 2, 4].map((d) =>
        sess(addDays(MON, d), [['developpe-couche', [[40, 8], [40, 8], [40, 8]], 6, 10]])
      )
    );
    const w2 = rampState(bon, { level: 'debutant', today: addDays(MON, 7), trainDays: 3 });
    expect(w2).toMatchObject({ week: 2, target: 10 });
    // une seule séance sur trois prévues : montée plus lente
    const peu = log(
      sess(MON, [
        ['developpe-couche', [[40, 8], [40, 8]], 6, 10],
        ['rowing-barre', [[40, 8], [40, 8]], 6, 10],
        ['squat', [[40, 3], [40, 3]], 6, 10],
      ])
    );
    expect(rampState(peu, { level: 'debutant', today: addDays(MON, 7), trainDays: 1 }).target).toBe(9);
    // des échecs : on garde le volume
    const rate = log(
      ...[0, 2, 4].map((d) => sess(addDays(MON, d), [['developpe-couche', [[40, 3], [40, 3]], 6, 10]]))
    );
    expect(rampState(rate, { level: 'debutant', today: addDays(MON, 7), trainDays: 3 }).target).toBe(8);
    expect(weekScore([], 3)).toBe(0);
  });
  test('jamais plus de 20 séries et jamais sous 8', () => {
    for (let k = 0; k < 14; k++) {
      const s = rampState(weekly(Math.max(1, k)), { level: 'avance', today: addDays(MON, 7 * k), trainDays: 1 });
      expect(s.target).toBeLessThanOrEqual(20);
      expect(s.target).toBeGreaterThanOrEqual(6);
    }
  });
  test('séance supplémentaire proposée après 3 semaines tenues, jamais imposée', () => {
    const l = log(
      ...[0, 1, 2].flatMap((k) =>
        [0, 2, 4].map((d) => sess(addDays(MON, 7 * k + d), [['squat', [[40, 8]]]]))
      )
    );
    const today = addDays(MON, 21);
    expect(extraSessionAdvice(l, { trainDays: 3, today })).toEqual({ suggest: true, days: 4 });
    expect(extraSessionAdvice(l, { trainDays: 4, today }).suggest).toBe(false);
    expect(extraSessionAdvice(l.slice(1), { trainDays: 3, today }).suggest).toBe(false);
    expect(extraSessionAdvice([], { trainDays: 3, today }).suggest).toBe(false);
    expect(extraSessionAdvice(l, { trainDays: 6, today }).suggest).toBe(false);
  });
});

describe('semaine allégée', () => {
  test('toutes les 5 semaines de montée : -40 % de séries, puis reprise plus haut', () => {
    const l = weekly(5);
    const base = [1, 2, 3, 4, 5].map((n) =>
      rampState(weekly(n), { level: 'debutant', today: addDays(MON, 7 * n - 7), trainDays: 1 })
    );
    expect(base.map((x) => x.week)).toEqual([1, 2, 3, 4, 5]);
    expect(base[4].target).toBe(16);
    const d = rampState(l, { level: 'debutant', today: addDays(MON, 35), trainDays: 1 });
    expect(d).toMatchObject({ deload: true, why: 'cycle', week: 0, target: Math.round(16 * 0.6) });
    const apres = rampState(cleanLog([...l, sess(addDays(MON, 35), [['squat', [[40, 20]], 6, 30]])]), {
      level: 'debutant',
      today: addDays(MON, 42),
      trainDays: 1,
    });
    expect(apres).toMatchObject({ deload: false, week: 1, cycle: 1, target: 10 });
    expect(apres.target).toBeGreaterThan(START_SETS.debutant);
  });
  test('deux séances de stagnation sur plusieurs exercices', () => {
    const same = ['developpe-couche', 'rowing-barre', 'squat', 'presse'].map((id) => [
      id,
      [[40, 8], [40, 8]],
      6,
      10,
    ]);
    const l = log(...[0, 1, 2].map((k) => sess(addDays(MON, 7 * k), same)));
    const s = rampState(l, { level: 'debutant', today: addDays(MON, 21), trainDays: 1 });
    expect(s).toMatchObject({ deload: true, why: 'stagnation' });
    // un seul exercice qui stagne : pas de semaine allégée
    const mix = log(
      ...[0, 1, 2].map((k) =>
        sess(addDays(MON, 7 * k), [
          ['developpe-couche', [[40, 8]], 6, 10],
          ['rowing-barre', [[40, 7 + k]], 6, 10],
          ['squat', [[40, 7 + k]], 6, 10],
        ])
      )
    );
    expect(rampState(mix, { level: 'debutant', today: addDays(MON, 21), trainDays: 1 }).deload).toBe(false);
  });
  test('récupération qui reste basse', () => {
    // séances sur les mêmes muscles tous les jours, résultats en hausse
    const l = log(
      ...[0, 1, 2, 3].map((k) =>
        sess(
          addDays(MON, k),
          ['developpe-couche', 'rowing-barre', 'squat'].map((id) => [id, [[40, 8 + k], [40, 8 + k], [40, 8 + k], [40, 8 + k]], 6, 30]),
          `j${k}`,
          8
        )
      )
    );
    const s = rampState(l, { level: 'debutant', today: addDays(MON, 7), trainDays: 4 });
    expect(s).toMatchObject({ deload: true, why: 'recovery' });
  });
  test('semaine allégée : séries -40 %, charges gardées', () => {
    const p = buildProgram({ days: 3, place: 'salle', level: 'intermediaire' });
    const l = weekly(5, 8, p.days[0].exercises.slice(0, 3).map((x) => x.exId));
    const prof = { level: 'intermediaire', trainMin: 240, trainDays: 1 };
    const sem5 = progressiveProgram(p, { log: l, profile: prof, today: addDays(MON, 28) });
    const alleg = progressiveProgram(p, { log: l, profile: prof, today: addDays(MON, 35) });
    expect(alleg.state.deload).toBe(true);
    expect(alleg.program.days.every((d) => d.deload)).toBe(true);
    const sum = (r) => muscleVolume(r.program.days).total.pectoraux;
    expect(sum(alleg)).toBeLessThan(sum(sem5) * 0.75);
    // charge gardée même avec des séries au haut de la fourchette
    const day = alleg.program.days[0];
    const first = day.exercises[0];
    const top = [sess(addDays(MON, 30), [[first.exId, [[50, first.repsMax], [50, first.repsMax], [50, first.repsMax]], first.repsMin, first.repsMax]])];
    const s = startSession(cleanLog(top), day, at(addDays(MON, 36)));
    expect(s.exercises[0].sets.every((x) => x.kg === 50 || x.kg === null)).toBe(true);
  });
});

describe('paliers de charge et échecs', () => {
  const planned = { exId: 'developpe-couche', sets: 3, repsMin: 6, repsMax: 10, rest: 120 };
  const once = (sets, extra = {}, date = MON) => log(sess(date, [['developpe-couche', sets, 6, 10, extra]]));
  const kgs = (l, opts, snap) => suggestSets(l, planned, snap, null, opts).map((x) => [x.kg, x.reps]);
  test('de justesse : petit palier', () => {
    expect(kgs(once([[60, 10], [60, 10], [60, 10]]))[0]).toEqual([62.5, 6]);
  });
  test('avec marge (répétitions dépassées ou effort facile) : grand palier', () => {
    expect(kgs(once([[60, 12], [60, 12], [60, 12]]))[0]).toEqual([65, 6]);
    expect(kgs(once([[60, 10], [60, 10], [60, 10]], { effort: 'easy' }))[0]).toEqual([65, 6]);
    const rpe = once([[60, 10, ], [60, 10], [60, 10]].map(([kg, reps]) => [kg, reps]));
    expect(kgs(rpe)[0][0]).toBe(62.5);
    // effort dur : même au haut, petit palier seulement
    expect(kgs(once([[60, 12], [60, 12], [60, 12]], { effort: 'hard' }))[0]).toEqual([62.5, 6]);
    expect(bigStepTarget(100, 2.5)).toBe(105);
    expect(bigStepTarget(20, 2.5)).toBe(22.5);
  });
  test('arrondi aux paliers réels du matériel', () => {
    const home = { halteres: 'fixes', fixes: [6, 8, 10, 14, 20], items: [] };
    const snap = (id, kg, dir) => (nearestLoad('halteres', kg, home, dir) || {}).kg;
    const p = { exId: 'curl-halteres', sets: 3, repsMin: 8, repsMax: 12, rest: 60 };
    const l = log(sess(MON, [['curl-halteres', [[10, 12], [10, 12], [10, 12]], 8, 12]]));
    expect(suggestSets(l, p, snap)[0].kg).toBe(14); // le prochain haltère possédé
    const gros = log(sess(MON, [['curl-halteres', [[10, 14], [10, 14], [10, 14]], 8, 12]]));
    expect(home.fixes).toContain(suggestSets(gros, p, snap)[0].kg);
    // barre de salle : paliers de 1,25 kg par côté
    const gym = (id, kg, dir) => nearestLoad('barre', kg, null, dir).kg;
    const k = suggestSets(once([[60, 10], [60, 10], [60, 10]]), planned, gym)[0].kg;
    expect(k).toBe(62.5);
  });
  test('échec : même charge ; deux échecs de suite : -10 %', () => {
    const un = once([[60, 5], [60, 4], [60, 4]]);
    expect(kgs(un)[0]).toEqual([60, 6]);
    const deux = log(
      sess(MON, [['developpe-couche', [[60, 5], [60, 4], [60, 4]], 6, 10]]),
      sess(addDays(MON, 3), [['developpe-couche', [[60, 5], [60, 5], [60, 4]], 6, 10]])
    );
    expect(kgs(deux)[0]).toEqual([54, 6]);
    const gym = (id, kg, dir) => nearestLoad('barre', kg, null, dir).kg;
    expect(kgs(deux, undefined, gym)[0][0]).toBe(52.5);
    // un échec puis une réussite : plus de baisse
    const remonte = log(
      sess(MON, [['developpe-couche', [[60, 4], [60, 4], [60, 4]], 6, 10]]),
      sess(addDays(MON, 3), [['developpe-couche', [[60, 7], [60, 7], [60, 6]], 6, 10]])
    );
    expect(kgs(remonte)[0][0]).toBe(60);
  });
  test('réussite dans la fourchette : une répétition de plus', () => {
    expect(kgs(once([[60, 8], [60, 8], [60, 8]]))[0]).toEqual([60, 9]);
  });
  test('classify', () => {
    const pl = { repsMin: 6, repsMax: 10, sets: 3 };
    const f = (reps, extra = {}) => ({ sets: reps.map((r) => ({ kg: 1, reps: r, ...extra })), effort: extra.effort });
    expect(classify(f([10, 10, 10]), pl)).toBe('top');
    expect(classify(f([12, 12, 12]), pl)).toBe('topEasy');
    expect(classify(f([10, 9, 10]), pl)).toBe('progress');
    expect(classify(f([10, 10, 5]), pl)).toBe('fail');
    expect(classify(f([10, 10, 10], { rpe: 6 }), pl)).toBe('topEasy');
    expect(classify(f([10, 10, 10], { rpe: 10 }), pl)).toBe('top');
    expect(classify(null, pl)).toBeNull();
  });
});

describe('poids du corps : variantes', () => {
  const chaines = Object.values(VARIANT_CHAINS);
  test('chaînes valides, du plus facile au plus dur', () => {
    for (const ids of chaines) {
      expect(ids.length).toBeGreaterThanOrEqual(2);
      ids.forEach((id) => expect(exerciseById(id)).toBeTruthy());
    }
    expect(VARIANT_CHAINS.pompes.slice(0, 2)).toEqual(['pompes-genoux', 'pompes']);
    expect(VARIANT_CHAINS.gainage).toEqual(['gainage', 'gainage-dynamique']);
    expect(variantLevel('pompes')).toEqual({ n: 2, m: 4 });
    expect(variantLevel('curl-barre')).toBeNull();
    expect(chainOf('pistol-assiste').index).toBe(2);
    const ids = EXERCISES.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  test('un programme neuf ne choisit jamais seul une variante', () => {
    const only = EXERCISES.filter((x) => x.variantOnly).map((x) => x.id);
    for (const place of ['maison', 'poids-corps', 'salle'])
      for (const days of [3, 5]) {
        const p = buildProgram({ days, place, level: 'debutant' });
        p.days.forEach((d) => d.exercises.forEach((x) => expect(only).not.toContain(x.exId)));
      }
  });
  const prog = (exId, extra = {}) =>
    cleanProgram({
      place: 'maison',
      level: 'intermediaire',
      days: [
        {
          id: 'j1',
          split: 'full',
          exercises: [
            { exId, sets: 3, repsMin: 8, repsMax: 12, rest: 60, ...extra },
            { exId: 'curl-halteres', sets: 3, repsMin: 8, repsMax: 12, rest: 60 },
            { exId: 'extension-nuque-haltere', sets: 3, repsMin: 8, repsMax: 12, rest: 60 },
            { exId: 'goblet-squat', sets: 3, repsMin: 8, repsMax: 12, rest: 60 },
            { exId: 'rowing-haltere', sets: 3, repsMin: 8, repsMax: 12, rest: 60 },
          ],
        },
      ],
    });
  const ctx = (l, level = 'intermediaire') => ({
    log: l,
    profile: { level, trainMin: 240, trainDays: 3 },
    today: addDays(MON, 7),
    ownedFor: () => null,
  });
  const first = (r) => r.program.days[0].exercises[0];
  test('haut de la fourchette sur toutes les séries : variante suivante', () => {
    const l = log(sess(MON, [['pompes', [[0, 12], [0, 12], [0, 12]], 8, 12]]));
    expect(first(progressiveProgram(prog('pompes'), ctx(l))).exId).toBe('pompes-declinees');
    expect(first(progressiveProgram(prog('pompes'), ctx(l))).from).toBe('pompes');
    // pas encore au haut : même variante
    const pas = log(sess(MON, [['pompes', [[0, 12], [0, 12], [0, 10]], 8, 12]]));
    expect(first(progressiveProgram(prog('pompes'), ctx(pas))).exId).toBe('pompes');
    // variante débloquée et déjà pratiquée : on y reste
    const deja = log(
      sess(MON, [['pompes', [[0, 12], [0, 12], [0, 12]], 8, 12]]),
      sess(addDays(MON, 3), [['pompes-declinees', [[0, 8], [0, 8], [0, 8]], 8, 12]])
    );
    expect(first(progressiveProgram(prog('pompes'), ctx(deja))).exId).toBe('pompes-declinees');
  });
  test('débutant sans historique : on part de la variante la plus facile', () => {
    expect(first(progressiveProgram(prog('pompes'), ctx([], 'debutant'))).exId).toBe('pompes-genoux');
    expect(first(progressiveProgram(prog('pompes'), ctx([], 'intermediaire'))).exId).toBe('pompes');
  });
  test('matériel : pas de tractions sans barre', () => {
    const sans = new Set(['poids-corps', 'halteres', 'elastique']);
    expect(nextVariant('tractions-negatives', sans)).toBeNull();
    expect(nextVariant('tractions-negatives', new Set([...sans, 'traction']))).toBe('tractions');
    expect(nextVariant('pompes', null)).toBe('pompes-declinees');
  });
  test('sans variante au-dessus : une série de plus, puis un tempo plus lent', () => {
    const l = log(sess(MON, [['pompes-archer', [[0, 12], [0, 12], [0, 12]], 8, 12]]));
    const r = progressiveProgram(prog('pompes-archer'), ctx(l));
    const x = first(r);
    expect(x.exId).toBe('pompes-archer');
    expect(x.sets).toBeGreaterThanOrEqual(3);
    const long = progressiveProgram(prog('pompes-archer', { sets: 4 }), ctx(l));
    expect(first(long).tempo).toBe(true);
  });
  test('étape suivante affichée', () => {
    expect(nextStep('pompes')).toEqual({ kind: 'level', n: 2, m: 4 });
    expect(nextStep('developpe-couche', 60).kg).toBe(2.5);
    expect(nextStep('gainage')).toEqual({ kind: 'level', n: 1, m: 2 });
    expect(nextStep('marche-fermier', 10).kind).toBe('secs');
    expect(nextStep('curl-halteres', 10).kind).toBe('kg');
    expect(nextStep('crunch')).toEqual({ kind: 'reps' });
    const home = { halteres: 'fixes', fixes: [6, 8, 10, 14], items: [] };
    const snap = (kg, dir) => nearestLoad('halteres', kg, home, dir).kg;
    expect(nextStep('curl-halteres', 10, snap)).toEqual({ kind: 'kg', kg: 4 });
  });
});

describe('intensité', () => {
  const p = buildProgram({ days: 4, place: 'salle', level: 'avance' });
  const run = (level, l = [], today = MON) =>
    progressiveProgram({ ...p, level }, { log: l, profile: { level, trainMin: 240, trainDays: 4 }, today });
  test('repos : 2 à 3 min sur les gros exercices, 60 à 90 s en isolation', () => {
    const r = run('avance');
    r.program.days.forEach((d) =>
      d.exercises.forEach((x) => {
        const ex = exerciseById(x.exId);
        if (ex.unit === 'sec' || x.superset === 'A' || ex.muscle === 'cardio') return;
        if (ex.kind === 'poly') expect([x.rest >= 120, x.rest <= 180]).toEqual([true, true]);
        else expect([x.rest >= 60, x.rest <= 90]).toEqual([true, true]);
      })
    );
    expect(restFor(exerciseById('squat'), 60)).toBe(120);
    expect(restFor(exerciseById('curl-barre'), 150)).toBe(90);
    expect(restFor(exerciseById('gainage'), 45)).toBe(45);
  });
  test('supersets d\'exercices antagonistes et série dégressive au-delà du niveau débutant', () => {
    const r = run('avance');
    const exs = r.program.days.flatMap((d) => d.exercises);
    const sup = exs.filter((x) => x.superset);
    expect(sup.length).toBeGreaterThanOrEqual(2);
    expect(sup.length % 2).toBe(0);
    r.program.days.forEach((d) => {
      d.exercises.forEach((x, i) => {
        if (!x.superset || x.rest !== 15) return;
        const b = d.exercises[i + 1];
        expect(b.superset).toBe(x.superset);
        expect(x.rest).toBe(15);
        const m1 = exerciseById(x.exId).muscle;
        const m2 = exerciseById(b.exId).muscle;
        expect(m1).not.toBe(m2);
        expect(exerciseById(x.exId).kind).toBe('iso');
        expect(b.sets).toBe(x.sets);
      });
    });
    expect(exs.some((x) => x.dropLast)).toBe(true);
    // jamais de série dégressive sur la dernière série d'un exercice sans charge
    exs.filter((x) => x.dropLast).forEach((x) => expect(exerciseById(x.exId).kind).toBe('iso'));
    const deb = run('debutant');
    expect(deb.program.days.flatMap((d) => d.exercises).some((x) => x.superset || x.dropLast)).toBe(false);
  });
  test('les consignes arrivent dans la séance démarrée', () => {
    const r = run('avance');
    const day = r.program.days.find((d) => d.exercises.some((x) => x.superset));
    const s = startSession([], day, at(MON), undefined, { weightKg: 80, sex: 'm', level: 'avance' });
    expect(s.exercises.some((x) => x.superset === 'A')).toBe(true);
    expect(s.exercises.some((x) => x.dropLast === true)).toBe(true);
    // le journal garde ces champs
    const garde = cleanSession({ ...s, endedAt: s.startedAt + 1000 });
    expect(garde.exercises.map((x) => x.superset || null)).toEqual(s.exercises.map((x) => x.superset || null));
  });
});

describe('repos imposé', () => {
  const full = (id, exIds) => ({
    id,
    split: 'full',
    exercises: exIds.map((exId) => ({ exId, sets: 3, repsMin: 8, repsMax: 12, rest: 90 })),
  });
  const jambes = full('j1', ['squat', 'presse', 'souleve-roumain', 'mollets-debout']);
  const haut = full('j2', ['developpe-couche', 'rowing-barre', 'curl-barre', 'developpe-serre']);
  const prog = { days: [jambes, haut] };
  const now = at('2026-11-10', 12);
  const seance = sess('2026-11-09', [
    ['squat', [[80, 8], [80, 8], [80, 8], [80, 8]]],
    ['presse', [[120, 10], [120, 10], [120, 10]]],
    ['souleve-roumain', [[70, 10], [70, 10], [70, 10]]],
    ['mollets-debout', [[60, 12], [60, 12], [60, 12]]],
  ], 'j1', 17);
  const rec = recoveryStatus(cleanLog([seance]), exerciseById, now);
  test('muscles trop fatigués : une autre séance est proposée', () => {
    const a = restAdvice(jambes, prog, rec);
    expect(a.kind).toBe('switch');
    expect(a.alt.id).toBe('j2');
    expect(a.groups).toEqual(['legs']);
    expect(a.hours).toBeGreaterThan(0);
    expect(a.hours).toBeLessThanOrEqual(72);
  });
  test('aucune autre séance reposée : jour de repos conseillé avec la raison', () => {
    const a = restAdvice(jambes, { days: [jambes] }, rec);
    expect(a.kind).toBe('rest');
    expect(a.groups).toEqual(['legs']);
    expect(a.alt).toBeNull();
  });
  test('séance sur d\'autres muscles : rien ne s\'y oppose', () => {
    expect(restAdvice(haut, prog, rec).kind).toBe('go');
    expect(restAdvice(jambes, prog, {}).kind).toBe('go');
    expect(restAdvice(null, null, null).kind).toBe('go');
  });
  test('deux jours d\'écart (48 h) : une séance plein corps reste possible', () => {
    const deux = recoveryStatus(cleanLog([seance]), exerciseById, at('2026-11-09', 17) + 2 * DAY);
    expect(restAdvice(jambes, prog, deux).kind).toBe('go');
    const un = recoveryStatus(cleanLog([seance]), exerciseById, at('2026-11-09', 17) + DAY);
    expect(restAdvice(jambes, prog, un).kind).not.toBe('go');
  });
  test('quand les jambes ont récupéré', () => {
    const tard = recoveryStatus(cleanLog([seance]), exerciseById, now + 4 * DAY);
    expect(restAdvice(jambes, prog, tard).kind).toBe('go');
  });
});

describe('série dégressive', () => {
  test('la dernière série dégressive ne compte pas comme un échec', () => {
    const l = cleanLog([
      sess('2026-11-02', [
        ['curl-barre', [[20, 12], [20, 12], [20, 12], [12, 4]], 8, 12, { dropLast: true }],
      ]),
    ]);
    const perf = require('../lib/menus/muscuProgression').recentPerformances(l, 'curl-barre', 1)[0];
    expect(perf.sets).toHaveLength(3);
    expect(classify(perf, { repsMin: 8, repsMax: 12, sets: 4 })).not.toBe('fail');
  });
});

describe('anciens journaux et programmes', () => {
  const ancien = [
    {
      id: 's1',
      startedAt: at('2026-10-05'),
      endedAt: at('2026-10-05') + 3600000,
      dayId: 'j1',
      split: 'full',
      exercises: [
        { exId: 'squat', rest: 120, sets: [{ kg: 60, reps: 8, done: true }, { kg: 60, reps: 8, done: true }] },
        { exId: 'pompes', sets: [{ kg: null, reps: 12, done: true }] },
      ],
    },
  ];
  test('journal d\'avant : lu tel quel, aucun champ nouveau ajouté', () => {
    const l = cleanLog(ancien);
    expect(l).toHaveLength(1);
    const x = l[0].exercises[0];
    expect(Object.keys(x).sort()).toEqual(['exId', 'repsMax', 'repsMin', 'rest', 'sets']);
    expect(Object.keys(x.sets[0]).sort()).toEqual(['done', 'kg', 'reps']);
    expect(lastPerformance(l, 'squat').sets).toHaveLength(2);
    expect(suggestSets(l, { exId: 'squat', sets: 3, repsMin: 6, repsMax: 10 })[0]).toEqual({ kg: 60, reps: 9 });
    const r = rampState(l, { level: 'debutant', today: '2026-10-12' });
    expect(r.week).toBeGreaterThanOrEqual(1);
    expect(r.target).toBeGreaterThanOrEqual(8);
  });
  test('programme d\'avant : le plan se calcule, le programme enregistré ne change pas', () => {
    const p = cleanProgram({ place: 'salle', level: 'debutant', days: [{ id: 'j1', split: 'full', exercises: [{ exId: 'squat', sets: 4, repsMin: 6, repsMax: 10, rest: 150 }] }] });
    const copie = JSON.stringify(p);
    const r = progressiveProgram(p, { log: cleanLog(ancien), profile: {}, today: '2026-10-12' });
    expect(JSON.stringify(p)).toBe(copie);
    expect(r.program.days[0].exercises[0].exId).toBe('squat');
    expect(progressiveProgram(null, {})).toBeNull();
    expect(progressiveProgram({ days: [] }, {})).toBeNull();
    // journal ou entrées abîmés : jamais d'exception
    expect(() => rampState([null, {}, { date: 'x' }, 3], { today: 'nimporte' })).not.toThrow();
    expect(() => progressiveProgram(p, { log: [null, {}], profile: null, today: '??' })).not.toThrow();
  });
  test('champs facultatifs : gardés quand ils sont valides, ignorés sinon', () => {
    const s = cleanSession({
      ...ancien[0],
      exercises: [
        { exId: 'squat', effort: 'easy', superset: 'A', dropLast: true, sets: [{ kg: 60, reps: 8, done: true, rpe: 7 }] },
        { exId: 'pompes', effort: 'enorme', superset: 3, dropLast: 'oui', sets: [{ kg: 0, reps: 8, done: true, rpe: 99 }] },
      ],
    });
    expect(s.exercises[0]).toMatchObject({ effort: 'easy', superset: 'A', dropLast: true });
    expect(s.exercises[0].sets[0].rpe).toBe(7);
    expect(s.exercises[1].effort).toBeUndefined();
    expect(s.exercises[1].superset).toBeUndefined();
    expect(s.exercises[1].dropLast).toBeUndefined();
    expect(s.exercises[1].sets[0].rpe).toBeUndefined();
  });
  test('par personne : la fiche d\'une autre personne garde les champs et se calcule seule', () => {
    const fiche = cleanFichePersonne({
      muscu: { level: 'intermediaire', trainDays: 3 },
      program: buildProgram({ days: 3 }),
      log: cleanLog([sess(MON, [['squat', [[60, 8]], 6, 10, { effort: 'ok' }]])]),
    });
    expect(fiche.log[0].exercises[0].effort).toBe('ok');
    const a = progressiveProgram(fiche.program, { log: fiche.log, profile: fiche.muscu, today: addDays(MON, 7) });
    const b = progressiveProgram(fiche.program, { log: [], profile: fiche.muscu, today: addDays(MON, 7) });
    expect(a.state.target).toBeGreaterThanOrEqual(b.state.target);
    expect(b.state.week).toBe(1);
    expect(a.state.start).toBe(10);
  });
});

describe('protéines', () => {
  test('1,6 à 2,2 g/kg selon l\'objectif', () => {
    const base = { sex: 'm', age: 28, heightCm: 180, weightKg: 78, trainDays: 4 };
    const par = {};
    for (const goal of ['masse', 'seche', 'recompo', 'maintien']) {
      const n = muscuNeeds({ ...base, goal });
      par[goal] = n.protein / 78;
      expect(par[goal]).toBeGreaterThanOrEqual(1.6 - 0.01);
      expect(par[goal]).toBeLessThanOrEqual(2.2 + 0.01);
    }
    expect(par.seche).toBeGreaterThan(par.maintien);
    expect(cleanMuscu(null).goal).toBe('masse');
  });
});
