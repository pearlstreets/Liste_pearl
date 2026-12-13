// Séance Muscu en cours (lib/menus/muscuSeance.js) : curseur et supersets alternés, séries (corriger, ajouter,
// retirer, valider), exercices (déplacer, retirer avec annulation, remplacer), pas des boutons − / +,
// échauffement, effort ressenti et « Pourquoi cette charge ? ».
import {
  findCursor,
  skipTarget,
  groupOf,
  restAfter,
  SUPERSET_REST,
  progressOf,
  setKgAt,
  setRepsAt,
  validateSet,
  reopenSet,
  addSet,
  removeSet,
  undoRemoveSet,
  moveExercise,
  removeExercise,
  undoRemoveExercise,
  replaceExercise,
  addExercise,
  stepKg,
  stepReps,
  kgStepOf,
  warmupSets,
  warmupIndex,
  warmupEligible,
  setEffort,
  effortOfSet,
  effortAdvice,
  explainLoad,
  targetOf,
  MAX_SETS,
} from '../lib/menus/muscuSeance';
import { exerciseById } from '../lib/menus/muscuExercises';
import { cleanSession } from '../lib/menus/muscuTraining';
import { classify } from '../lib/menus/muscuProgression';

const set = (kg, reps, done = false) => ({ kg, reps, done });
const ex = (exId, sets, extra = {}) => ({
  exId,
  rest: 90,
  repsMin: 8,
  repsMax: 12,
  sets,
  ...extra,
});
const sess = (exercises) => ({ id: 's1', startedAt: 1.7e12, endedAt: null, exercises });

describe('curseur', () => {
  test('séance vide ou abîmée : aucun curseur, jamais d’exception', () => {
    expect(findCursor(null)).toBeNull();
    expect(findCursor({})).toBeNull();
    expect(findCursor(sess([]))).toBeNull();
  });

  test('sans superset : première série non faite dans l’ordre', () => {
    const s = sess([
      ex('developpe-couche', [set(60, 10, true), set(60, 10)]),
      ex('pompes', [set(0, 10)]),
    ]);
    expect(findCursor(s)).toEqual({ i: 0, j: 1 });
  });

  test('superset : A1 B1 A2 B2 puis le reste du plus long', () => {
    let s = sess([
      ex('developpe-couche', [set(60, 10), set(60, 10), set(60, 10)], { superset: 'A' }),
      ex('rowing-barre', [set(50, 10), set(50, 10)], { superset: 'A' }),
      ex('pompes', [set(0, 10)]),
    ]);
    const order = [];
    for (let k = 0; k < 6; k++) {
      const c = findCursor(s);
      order.push(c && `${c.i}-${c.j}`);
      if (c) s = validateSet(s, c.i, c.j);
    }
    expect(order).toEqual(['0-0', '1-0', '0-1', '1-1', '0-2', '2-0']);
    expect(findCursor(s)).toBeNull();
  });

  test('exercice choisi (focus) : gardé tant qu’il lui reste des séries', () => {
    const s = sess([ex('developpe-couche', [set(60, 10)]), ex('pompes', [set(0, 10), set(0, 10)])]);
    expect(findCursor(s, 1)).toEqual({ i: 1, j: 0 });
    const s2 = validateSet(validateSet(s, 1, 0), 1, 1);
    expect(findCursor(s2, 1)).toEqual({ i: 0, j: 0 });
    expect(findCursor(s, 9)).toEqual({ i: 0, j: 0 });
  });

  test('focus dans un superset : alternance gardée, le choisi passe en premier à égalité', () => {
    const s = sess([
      ex('developpe-couche', [set(60, 10), set(60, 10)], { superset: 'A' }),
      ex('rowing-barre', [set(50, 10), set(50, 10)], { superset: 'A' }),
    ]);
    expect(findCursor(s, 1)).toEqual({ i: 1, j: 0 });
    expect(findCursor(validateSet(s, 1, 0), 1)).toEqual({ i: 0, j: 0 });
  });

  test('groupe et Passer', () => {
    const s = sess([
      ex('developpe-couche', [set(60, 10)], { superset: 'A' }),
      ex('rowing-barre', [set(50, 10)], { superset: 'A' }),
      ex('pompes', [set(0, 10)]),
      ex('curl-barre', [set(20, 10, true)]),
    ]);
    expect(groupOf(s, 0)).toEqual([0, 1]);
    expect(groupOf(s, 2)).toEqual([2]);
    expect(skipTarget(s, 0)).toBe(2);
    expect(skipTarget(s, 2)).toBe(0);
    expect(skipTarget(sess([ex('pompes', [set(0, 10)])]), 0)).toBeNull();
  });

  test('progression d’un exercice et cible', () => {
    expect(progressOf(ex('pompes', [set(0, 10, true), set(0, 10)]))).toEqual({ done: 1, total: 2 });
    expect(targetOf({ repsMin: 6 }, { reps: null })).toBe(6);
    expect(targetOf({ repsMin: 6 }, { reps: 9 })).toBe(9);
  });
});

describe('séries', () => {
  test('charge réglée sur une série à faire : les suivantes à la même charge suivent', () => {
    const s = sess([
      ex('developpe-couche', [set(60, 10, true), set(60, 10), set(60, 10), set(70, 5)]),
    ]);
    const n = setKgAt(s, 0, 1, 57.5);
    expect(n.exercises[0].sets.map((x) => x.kg)).toEqual([60, 57.5, 57.5, 70]);
  });

  test('série faite corrigée : elle seule change, reste faite', () => {
    const s = sess([ex('developpe-couche', [set(60, 10, true), set(60, 10)])]);
    const n = setRepsAt(setKgAt(s, 0, 0, 62.5), 0, 0, 8);
    expect(n.exercises[0].sets[0]).toEqual({ kg: 62.5, reps: 8, done: true });
    expect(n.exercises[0].sets[1].kg).toBe(60);
  });

  test('valeurs impossibles ignorées', () => {
    const s = sess([ex('developpe-couche', [set(60, 10)])]);
    expect(setKgAt(s, 0, 0, -1)).toBe(s);
    expect(setKgAt(s, 0, 0, 'abc')).toBe(s);
    expect(setRepsAt(s, 0, 0, 0)).toBe(s);
    expect(setRepsAt(s, 0, 5, 3)).toBe(s);
    expect(setRepsAt(s, 3, 0, 3)).toBe(s);
  });

  test('valider : faite, cible, charge héritée ; rouvrir', () => {
    const s = sess([ex('developpe-couche', [set(60, 10, true), set(null, null)])]);
    const n = validateSet(s, 0, 1);
    expect(n.exercises[0].sets[1]).toEqual({ kg: 60, reps: 8, done: true });
    expect(reopenSet(n, 0, 1).exercises[0].sets[1].done).toBe(false);
  });

  test('ajouter une série copie la dernière, au plus MAX_SETS', () => {
    const s = sess([ex('developpe-couche', [set(60, 10, true)])]);
    const n = addSet(s, 0);
    expect(n.exercises[0].sets[1]).toEqual({ kg: 60, reps: 10, done: false });
    let full = s;
    for (let k = 0; k < 20; k++) full = addSet(full, 0);
    expect(full.exercises[0].sets).toHaveLength(MAX_SETS);
  });

  test('retirer une série puis annuler : remise à sa place ; la dernière ne se retire pas', () => {
    const s = sess([ex('developpe-couche', [set(60, 10, true), set(62.5, 8), set(65, 6)])]);
    const r = removeSet(s, 0, 1);
    expect(r.session.exercises[0].sets.map((x) => x.kg)).toEqual([60, 65]);
    const back = undoRemoveSet(r.session, r.undo);
    expect(back.exercises[0].sets.map((x) => x.kg)).toEqual([60, 62.5, 65]);
    const one = sess([ex('pompes', [set(0, 10)])]);
    expect(removeSet(one, 0, 0).undo).toBeNull();
  });
});

describe('exercices', () => {
  test('déplacer d’un cran, bornes respectées', () => {
    const s = sess([ex('developpe-couche', [set(60, 10)]), ex('pompes', [set(0, 10)])]);
    expect(moveExercise(s, 0, 1).exercises.map((x) => x.exId)).toEqual([
      'pompes',
      'developpe-couche',
    ]);
    expect(moveExercise(s, 0, -1)).toBe(s);
  });

  test('retirer sans série faite : part entièrement, annuler le remet', () => {
    const s = sess([ex('developpe-couche', [set(60, 10)]), ex('pompes', [set(0, 10)])]);
    const r = removeExercise(s, 0);
    expect(r.session.exercises.map((x) => x.exId)).toEqual(['pompes']);
    // Une série faite pendant les 10 s : gardée à l'annulation.
    const between = validateSet(r.session, 0, 0);
    const back = undoRemoveExercise(between, r.undo);
    expect(back.exercises.map((x) => x.exId)).toEqual(['developpe-couche', 'pompes']);
    expect(back.exercises[1].sets[0].done).toBe(true);
  });

  test('retirer avec des séries faites : elles restent, annuler remet les séries à faire', () => {
    const s = sess([ex('developpe-couche', [set(60, 10, true), set(60, 10), set(60, 10)])]);
    const r = removeExercise(s, 0);
    expect(r.session.exercises[0].sets).toHaveLength(1);
    const back = undoRemoveExercise(r.session, r.undo);
    expect(back.exercises[0].sets).toHaveLength(3);
    expect(back.exercises[0].sets.filter((x) => x.done)).toHaveLength(1);
    // Tout fait : rien à retirer.
    expect(removeExercise(sess([ex('pompes', [set(0, 10, true)])]), 0).undo).toBeNull();
  });

  test('remplacer sans rien de fait : même nombre de séries, superset gardé', () => {
    const s = sess([
      ex('developpe-couche', [set(60, 10), set(60, 10), set(60, 10), set(60, 10)], {
        superset: 'A',
      }),
    ]);
    const nx = ex('developpe-couche-halteres', [set(20, 8), set(20, 8), set(20, 8)]);
    const n = replaceExercise(s, 0, nx);
    expect(n.exercises).toHaveLength(1);
    expect(n.exercises[0].exId).toBe('developpe-couche-halteres');
    expect(n.exercises[0].sets).toHaveLength(4);
    expect(n.exercises[0].superset).toBe('A');
  });

  test('remplacer avec des séries faites : elles restent visibles sous l’ancien, total gardé', () => {
    const s = sess([
      ex('developpe-couche', [set(60, 10, true), set(60, 10, true), set(60, 10), set(60, 10)]),
    ]);
    const nx = ex('developpe-couche-halteres', [set(20, 8), set(20, 8), set(20, 8)]);
    const n = replaceExercise(s, 0, nx);
    expect(n.exercises.map((x) => x.exId)).toEqual([
      'developpe-couche',
      'developpe-couche-halteres',
    ]);
    expect(n.exercises[0].sets).toHaveLength(2);
    expect(n.exercises[0].sets.every((x) => x.done)).toBe(true);
    expect(n.exercises[1].sets).toHaveLength(2);
    expect(findCursor(n)).toEqual({ i: 1, j: 0 });
  });

  test('ajouter un exercice, au plus 20', () => {
    const s = sess([]);
    expect(addExercise(s, ex('pompes', [set(0, 10)])).exercises).toHaveLength(1);
    const full = sess(Array.from({ length: 20 }, () => ex('pompes', [set(0, 10)])));
    expect(addExercise(full, ex('pompes', [set(0, 10)]))).toBe(full);
  });

  test('le format reste celui des séances enregistrées (cleanSession garde tout)', () => {
    let s = sess([ex('developpe-couche', [set(60, 10), set(60, 10)])]);
    s = setEffort(validateSet(s, 0, 0), 0, 0, 'easy');
    const c = cleanSession(s);
    expect(c.exercises[0].sets[0]).toEqual({ kg: 60, reps: 10, done: true, rpe: 7 });
    expect(c.exercises[0].effort).toBe('easy');
  });
});

describe('boutons − / +', () => {
  const barre = exerciseById('developpe-couche');
  const halteres = exerciseById('developpe-couche-halteres');
  test('palier de l’exercice, jamais sous 0', () => {
    expect(kgStepOf(barre)).toBe(2.5);
    expect(stepKg(60, 1, barre)).toBe(62.5);
    expect(stepKg(60, -1, barre)).toBe(57.5);
    expect(stepKg(1, -1, barre)).toBe(0);
    expect(stepKg(0, -1, barre)).toBe(0);
  });
  test('calé sur le matériel quand il le permet, sinon palier brut', () => {
    const snap = (id, kg, dir) => (dir === 'up' ? Math.ceil(kg / 4) * 4 : Math.floor(kg / 4) * 4);
    expect(stepKg(20, 1, halteres, snap)).toBe(24);
    expect(stepKg(20, -1, halteres, snap)).toBe(16);
    const stuck = () => 20;
    expect(stepKg(20, 1, halteres, stuck)).toBe(22);
    const boom = () => {
      throw new Error('x');
    };
    expect(stepKg(20, 1, halteres, boom)).toBe(22);
  });
  test('répétitions et secondes', () => {
    expect(stepReps(10, 1)).toBe(11);
    expect(stepReps(1, -1)).toBe(1);
    expect(stepReps(100, 1)).toBe(100);
    expect(stepReps(30, 1, true)).toBe(35);
    expect(stepReps(undefined, 1)).toBe(2);
  });
});

describe('échauffement', () => {
  const barre = exerciseById('developpe-couche');
  test('40 % x 8, 60 % x 5, 80 % x 3, arrondis au palier', () => {
    expect(warmupSets(100, barre)).toEqual([
      { kg: 40, reps: 8, pct: 0.4 },
      { kg: 60, reps: 5, pct: 0.6 },
      { kg: 80, reps: 3, pct: 0.8 },
    ]);
    expect(warmupSets(62.5, barre).map((w) => w.kg)).toEqual([25, 37.5, 50]);
  });
  test('barre de salle : pas sous la barre, sans doublon ; rien sous 10 kg', () => {
    const snap = (id, kg) => (kg < 20 ? 20 : kg);
    expect(warmupSets(30, barre, snap).map((w) => w.kg)).toEqual([20, 24]);
    expect(warmupSets(8, barre)).toEqual([]);
    expect(warmupSets(null, barre)).toEqual([]);
  });
  test('premier polyarticulaire barre ou machine, pas encore commencé', () => {
    expect(warmupEligible(barre)).toBe(true);
    expect(warmupEligible(exerciseById('pompes'))).toBe(false);
    expect(warmupEligible(exerciseById('curl-barre'))).toBe(false);
    const s = sess([ex('curl-barre', [set(20, 10)]), ex('developpe-couche', [set(60, 10)])]);
    expect(warmupIndex(s)).toBe(1);
    expect(warmupIndex(validateSet(s, 1, 0))).toBe(-1);
    expect(warmupIndex(sess([ex('developpe-couche', [set(null, 10)])]))).toBe(-1);
    expect(warmupIndex(null)).toBe(-1);
  });
});

describe('effort ressenti', () => {
  test('noté sur la série (RPE) et l’exercice, effaçable', () => {
    let s = sess([ex('developpe-couche', [set(60, 12, true), set(60, 12, true)])]);
    s = setEffort(s, 0, 0, 'hard');
    expect(s.exercises[0].sets[0].rpe).toBe(9.5);
    expect(s.exercises[0].effort).toBe('hard');
    s = setEffort(s, 0, 1, 'easy');
    expect(s.exercises[0].effort).toBe('easy');
    s = setEffort(setEffort(s, 0, 0, null), 0, 1, null);
    expect(s.exercises[0].sets[0].rpe).toBeUndefined();
    expect(s.exercises[0].effort).toBeUndefined();
    expect(effortOfSet({ rpe: 8 })).toBe('ok');
    expect(effortOfSet({})).toBeNull();
  });

  test('lu par la progression : facile au haut de la fourchette = grand palier', () => {
    let s = sess([
      ex('developpe-couche', [set(60, 12, true), set(60, 12, true), set(60, 12, true)]),
    ]);
    const planned = { repsMin: 8, repsMax: 12, sets: 3 };
    const perf = (x) => ({ sets: x.sets, repsMin: 8, repsMax: 12, effort: x.effort });
    expect(classify(perf(s.exercises[0]), planned)).toBe('top');
    s = setEffort(s, 0, 2, 'easy');
    s = setEffort(setEffort(s, 0, 0, 'easy'), 0, 1, 'easy');
    expect(classify(perf(s.exercises[0]), planned)).toBe('topEasy');
  });

  test('conseil pour la suite', () => {
    const barre = exerciseById('developpe-couche');
    expect(effortAdvice({ effort: 'easy', reps: 10, target: 10, kg: 60, ex: barre })).toEqual({
      kind: 'up',
      kg: 62.5,
    });
    expect(effortAdvice({ effort: 'hard', reps: 7, target: 10, kg: 60, ex: barre })).toEqual({
      kind: 'down',
      kg: 57.5,
    });
    expect(effortAdvice({ effort: 'ok', reps: 10, target: 10, kg: 60, ex: barre })).toBeNull();
    expect(effortAdvice({ effort: 'easy', reps: 10, target: 10, kg: 0, ex: barre })).toBeNull();
    expect(
      effortAdvice({ effort: 'easy', reps: 10, target: 10, kg: 10, ex: exerciseById('pompes') })
    ).toBeNull();
  });
});

describe('Pourquoi cette charge ?', () => {
  const barre = exerciseById('developpe-couche');
  const planned = { repsMin: 8, repsMax: 12, sets: 3 };
  const perf = (kg, reps, extra = {}) => ({
    date: '2026-11-01',
    sets: reps.map((r) => ({ kg, reps: r, done: true })),
    repsMin: 8,
    repsMax: 12,
    ...extra,
  });
  test('première fois : charge de départ estimée', () => {
    expect(explainLoad({ perfs: [], planned, ex: barre, kg: 40 })).toEqual({
      kind: 'first',
      last: null,
      proposed: 40,
    });
    expect(explainLoad({ perfs: [], planned, ex: barre, kg: 0 })).toBeNull();
  });
  test('haut de fourchette : palier de plus', () => {
    const r = explainLoad({ perfs: [perf(60, [12, 12, 12])], planned, ex: barre, kg: 62.5 });
    expect(r.kind).toBe('up');
    expect(r.last).toEqual({ kg: 60, reps: 12 });
  });
  test('dans la fourchette : même charge, une répétition de plus', () => {
    expect(explainLoad({ perfs: [perf(60, [10, 9, 9])], planned, ex: barre, kg: 60 }).kind).toBe(
      'reps'
    );
  });
  test('échec, puis deux échecs de suite', () => {
    expect(explainLoad({ perfs: [perf(60, [8, 7, 6])], planned, ex: barre, kg: 60 }).kind).toBe(
      'fail'
    );
    const two = explainLoad({
      perfs: [perf(60, [8, 7, 6]), perf(60, [8, 6, 6])],
      planned,
      ex: barre,
      kg: 54,
    });
    expect(two.kind).toBe('fail2');
  });
  test('charge gardée (semaine allégée) ou changée à la main', () => {
    expect(explainLoad({ perfs: [perf(60, [12, 12, 12])], planned, ex: barre, kg: 60 }).kind).toBe(
      'hold'
    );
    const c = explainLoad({ perfs: [perf(60, [10, 9, 9])], planned, ex: barre, kg: 70 });
    expect(c.kind).toBe('custom');
    expect(c.proposed).toBe(60);
  });
  test('sans charge : rien', () => {
    expect(explainLoad({ perfs: [], planned, ex: exerciseById('pompes'), kg: 0 })).toBeNull();
    expect(explainLoad({ perfs: [], planned, ex: null, kg: 10 })).toBeNull();
  });
});

describe('réglages de la séance', () => {
  const {
    cleanReglages,
    withNote,
    reglagesKey,
    NOTE_MAX,
  } = require('../lib/menus/muscuSeanceReglages');
  test('valeur abîmée ou absente : défauts (échauffement oui, compteur non)', () => {
    expect(cleanReglages(null)).toEqual({ warmup: true, autoReps: false, notes: {} });
    expect(cleanReglages('x')).toEqual({ warmup: true, autoReps: false, notes: {} });
    expect(
      cleanReglages({ warmup: false, autoReps: true, notes: { a: 'b', c: 3, d: '  ' } })
    ).toEqual({
      warmup: false,
      autoReps: true,
      notes: { a: 'b' },
    });
  });
  test('note posée, raccourcie, retirée si vide', () => {
    let r = withNote(null, 'developpe-couche', 'Siège cran 4');
    expect(r.notes['developpe-couche']).toBe('Siège cran 4');
    r = withNote(r, 'developpe-couche', 'x'.repeat(NOTE_MAX + 50));
    expect(r.notes['developpe-couche']).toHaveLength(NOTE_MAX);
    r = withNote(r, 'developpe-couche', '');
    expect(r.notes['developpe-couche']).toBeUndefined();
  });
  test('une clé par personne', () => {
    expect(reglagesKey(null)).toBe('MENUS_MUSCU_SEANCE');
    expect(reglagesKey('p2')).toBe('MENUS_MUSCU_SEANCE:p2');
  });
});

describe('repos après une série', () => {
  test('superset : repos court de A à B, repos complet en fin de tour', () => {
    let s = sess([
      ex('developpe-couche', [set(60, 10), set(60, 10)], { superset: 'A', rest: 120 }),
      ex('rowing-barre', [set(50, 10), set(50, 10)], { superset: 'A', rest: 90 }),
      ex('pompes', [set(0, 10)]),
    ]);
    s = validateSet(s, 0, 0);
    expect(restAfter(s, 0, 0, findCursor(s))).toBe(SUPERSET_REST); // A1 -> B1
    s = validateSet(s, 1, 0);
    expect(restAfter(s, 1, 0, findCursor(s))).toBe(90); // B1 -> A2 : fin du tour
    s = validateSet(s, 0, 1);
    s = validateSet(s, 1, 1);
    expect(restAfter(s, 1, 1, findCursor(s))).toBe(90); // vers pompes : autre exercice
  });

  test('hors superset, même exercice ou données abîmées : repos prévu, jamais d’exception', () => {
    const s = sess([ex('pompes', [set(0, 10, true), set(0, 10)], { rest: 60 }), ex('squat', [set(80, 5)], { rest: 0 })]);
    expect(restAfter(s, 0, 0, { i: 0, j: 1 })).toBe(60);
    expect(restAfter(s, 0, 0, { i: 1, j: 0 })).toBe(60);
    expect(restAfter(s, 1, 0, null)).toBe(90);
    expect(restAfter(null, 3, 0, null)).toBe(90);
    expect(restAfter(s, 0, 0, { i: 9, j: 0 })).toBe(60);
  });

  test('repos prévu plus court que le repos de superset : le plus court', () => {
    const s = sess([
      ex('developpe-couche', [set(60, 10, true), set(60, 10)], { superset: 'B', rest: 8 }),
      ex('rowing-barre', [set(50, 10)], { superset: 'B' }),
    ]);
    expect(restAfter(s, 0, 1, { i: 1, j: 0 })).toBe(8);
  });

  test('superset inégal : fin du plus court puis reste du plus long = repos complet', () => {
    // A 3 séries, B 2 : après B2, A3 vient au tour suivant.
    const s = sess([
      ex('developpe-couche', [set(60, 10, true), set(60, 10, true), set(60, 10)], { superset: 'A' }),
      ex('rowing-barre', [set(50, 10, true), set(50, 10, true)], { superset: 'A' }),
    ]);
    expect(restAfter(s, 1, 1, findCursor(s))).toBe(90);
  });

  test('exercice choisi en premier dans le superset (B1 A1 B2 A2) : court dans le tour', () => {
    let s = sess([
      ex('developpe-couche', [set(60, 10), set(60, 10)], { superset: 'A' }),
      ex('rowing-barre', [set(50, 10), set(50, 10)], { superset: 'A' }),
    ]);
    s = validateSet(s, 1, 0);
    const c = findCursor(s, 1);
    expect(c).toEqual({ i: 0, j: 0 });
    expect(restAfter(s, 1, 0, c)).toBe(SUPERSET_REST);
    s = validateSet(s, 0, 0);
    expect(restAfter(s, 0, 0, findCursor(s, 1))).toBe(90);
  });
});
