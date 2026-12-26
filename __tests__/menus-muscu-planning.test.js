import {
  cleanMuscu,
  defaultMuscu,
  muscuNeeds,
  weightTrend,
  addWater,
  waterOf,
  waterGoalL,
  kcalApplicable,
  applyKcalAdvice,
  undoKcalAdvice,
  kcalUndoable,
  dayPlan,
} from '../lib/menus/muscu';
import { weekPlan } from '../lib/menus/muscuTraining';
import {
  movedWeekPlan,
  missedDays,
  nextFreeDay,
  skipDay,
  unskipDay,
  moveDay,
  pruneMoves,
  weekDates,
  movePairAt,
  unmoveDay,
} from '../lib/menus/muscuMoves';

const homme = {
  sex: 'm',
  age: 28,
  heightCm: 178,
  weightKg: 72,
  trainDays: 3,
  trainHour: 18,
  goal: 'masse',
  meals: 4,
};

// Lundi 23/11/2026 à midi (heure locale).
const MONDAY = new Date(2026, 10, 23, 12).getTime();
const program = {
  days: [
    { id: 'j1', split: 'full', exercises: [] },
    { id: 'j2', split: 'full', exercises: [] },
    { id: 'j3', split: 'full', exercises: [] },
  ],
};
const WEEKDAYS = [0, 2, 4];

describe('fiche : champs additifs', () => {
  test('anciennes fiches : valeurs par défaut', () => {
    const m = cleanMuscu(homme);
    expect(m.moves).toEqual({});
    expect(m.water).toEqual({});
    expect(m.kcalOffset).toBe(0);
    expect(m.kcalOffsetDate).toBeNull();
    expect(m.kcalUndo).toBeNull();
    expect(defaultMuscu().kcalOffset).toBe(0);
  });
  test('valeurs illisibles ou hors bornes', () => {
    const m = cleanMuscu({
      ...homme,
      moves: { '2026-11-23': 'j1', bad: 'j2', '2026-11-24': 5, '2026-11-25': '' },
      water: { '2026-11-23': 4.4, '2026-11-24': -2, x: 3, '2026-11-25': 'abc' },
      kcalOffset: 999,
      kcalOffsetDate: 'hier',
      kcalUndo: { offset: 'x' },
    });
    expect(m.moves).toEqual({ '2026-11-23': 'j1' });
    expect(m.water).toEqual({ '2026-11-23': 4 });
    expect(m.kcalOffset).toBe(400);
    expect(m.kcalOffsetDate).toBeNull();
    expect(m.kcalUndo).toBeNull();
    expect(cleanMuscu({ kcalOffset: -1000 }).kcalOffset).toBe(-400);
  });
  test('eau gardée 30 jours au plus', () => {
    const water = {};
    for (let d = 1; d <= 40; d++) water[`2026-10-${String(d).padStart(2, '0')}`] = 2;
    const m = cleanMuscu({ water });
    expect(Object.keys(m.water).length).toBe(30);
  });
});

describe('eau du jour', () => {
  test('ajout, retrait, jamais sous 0', () => {
    let m = addWater(homme, '2026-11-30', 1);
    m = addWater(m, '2026-11-30', 1);
    expect(waterOf(m, '2026-11-30')).toBe(2);
    m = addWater(m, '2026-11-30', -5);
    expect(waterOf(m, '2026-11-30')).toBe(0);
    expect(m.water).toEqual({});
  });
  test('objectif selon séance ou repos', () => {
    expect(waterGoalL(homme, false)).toBe(2.5);
    expect(waterGoalL(homme, true)).toBe(3);
    expect(waterGoalL({}, true)).toBeNull();
  });
});

describe('séances manquées', () => {
  const dates = weekDates(MONDAY);
  test('dates de la semaine', () => {
    expect(dates[0]).toBe('2026-11-23');
    expect(dates[6]).toBe('2026-11-29');
  });
  test('sans déplacement : identique à weekPlan', () => {
    const base = weekPlan(program, [], WEEKDAYS, 2, {});
    expect(movedWeekPlan(program, [], WEEKDAYS, 2, {}, {}, MONDAY)).toEqual(base);
    expect(movedWeekPlan(program, [], WEEKDAYS, 2, {}, undefined, MONDAY)).toEqual(base);
  });
  test('manquée, faite aujourd hui, passée', () => {
    const plan = movedWeekPlan(program, [], WEEKDAYS, 2, {}, {}, MONDAY);
    expect(missedDays(plan, {}, 2)).toEqual([0]);
    expect(missedDays(plan, { 0: true }, 2)).toEqual([]);
    // Mercredi (aujourd'hui) : la séance de lundi y est déplacée, lundi devient repos.
    const moves = moveDay({}, dates[0], dates[2], plan[0].id, dates[2]);
    const p2 = movedWeekPlan(program, [], WEEKDAYS, 2, {}, moves, MONDAY);
    expect(p2[0]).toBeUndefined();
    expect(p2[2].id).toBe(plan[0].id);
    expect(missedDays(p2, {}, 2)).toEqual([]);
    const p3 = movedWeekPlan(program, [], WEEKDAYS, 2, {}, skipDay({}, dates[0], dates[2]), MONDAY);
    expect(p3[0]).toBeUndefined();
    expect(p3[2]).toEqual(plan[2]);
    // « Passer » annulable : la séance revient ; un déplacement n'est pas touché par l'annulation.
    const back = unskipDay(skipDay({}, dates[0], dates[2]), dates[0], dates[2]);
    expect(movedWeekPlan(program, [], WEEKDAYS, 2, {}, back, MONDAY)).toEqual(plan);
    expect(unskipDay(moves, dates[0], dates[2])).toEqual(moves);
  });
  test('déplacement annulable depuis les deux jours', () => {
    const base = movedWeekPlan(program, [], WEEKDAYS, 3, {}, null, MONDAY);
    // Mercredi (2) manqué, jeudi (3) aujourd'hui : sa séance passe au samedi (5).
    const moves = moveDay({}, dates[2], dates[5], base[2].id, dates[3]);
    expect(movePairAt(moves, base, dates, 2)).toEqual({ from: 2, to: 5 });
    expect(movePairAt(moves, base, dates, 5)).toEqual({ from: 2, to: 5 });
    expect(movePairAt(moves, base, dates, 0)).toBeNull();
    expect(movePairAt(skipDay({}, dates[0], dates[3]), base, dates, 0)).toBeNull();
    const back = unmoveDay(moves, dates[2], dates[5], dates[3]);
    expect(back).toEqual({});
    expect(movedWeekPlan(program, [], WEEKDAYS, 3, {}, back, MONDAY)).toEqual(base);
    // Un « Passer » d'un autre jour n'est pas touché.
    const both = skipDay(moves, dates[0], dates[3]);
    expect(unmoveDay(both, dates[2], dates[5], dates[3])).toEqual({ [dates[0]]: 'skip' });
  });
  test('journée inconnue (programme refait) : plan de base', () => {
    const base = weekPlan(program, [], WEEKDAYS, 2, {});
    const p = movedWeekPlan(program, [], WEEKDAYS, 2, {}, { [dates[2]]: 'zz' }, MONDAY);
    expect(p).toEqual(base);
  });
  test('prochain jour libre', () => {
    const plan = movedWeekPlan(program, [], WEEKDAYS, 2, {}, {}, MONDAY);
    expect(nextFreeDay(plan, {}, 2)).toBe(3);
    expect(nextFreeDay(plan, {}, 6)).toBe(-1);
    const full = { 3: {}, 4: {}, 5: {}, 6: {} };
    expect(nextFreeDay(full, {}, 2)).toBe(-1);
  });
  test('déplacements de plus de 13 semaines retirés, rien d autre', () => {
    const m = pruneMoves({ '2026-08-01': 'j1', '2026-09-07': 'skip', '2026-11-20': 'rest' }, '2026-11-25');
    expect(m).toEqual({ '2026-09-07': 'skip', '2026-11-20': 'rest' });
  });
});

// Pesées : un jour sur deux, `kg(i)` pour le jour i à partir du 1er novembre.
const weighIns = (n, kg, step = 2) =>
  Array.from({ length: n }, (_, i) => ({
    date: `2026-11-${String(1 + i * step).padStart(2, '0')}`,
    kg: kg(i),
  }));

describe('tendance et ajustement calorique', () => {
  test('confiance : au moins 4 pesées sur 14 jours', () => {
    const peu = { ...homme, weights: weighIns(3, () => 72, 7) };
    const t = weightTrend(peu);
    expect(t).not.toBeNull();
    expect(t.confidence).toBe(false);
    expect(kcalApplicable(peu, '2026-11-15')).toBeNull();
    const assez = { ...homme, weights: weighIns(8, () => 72) };
    expect(weightTrend(assez, '2026-11-15').confidence).toBe(true);
    // Dernière pesée trop ancienne : plus de confiance.
    expect(weightTrend(assez, '2026-12-20').confidence).toBe(false);
  });
  test('moyenne mobile : une pesée isolée ne fait pas le conseil', () => {
    // Stable à 72 kg, puis une pesée à 73 le dernier jour : lissée sur 7 jours.
    const w = weighIns(8, (i) => (i === 7 ? 73 : 72));
    const t = weightTrend({ ...homme, weights: w }, '2026-11-15');
    expect(t.pace).toBeLessThan(0.5);
    expect(t.last).toBe(73);
  });
  test('appliquer, une seule fois par 14 jours, annuler restaure', () => {
    const v = cleanMuscu({ ...homme, weights: weighIns(8, () => 72) });
    const a = kcalApplicable(v, '2026-11-15');
    expect(a).toEqual({ kcal: 150, next: 150 });
    const before = muscuNeeds(v);
    const m = applyKcalAdvice(v, '2026-11-15');
    expect(m.kcalOffset).toBe(150);
    expect(m.kcalOffsetDate).toBe('2026-11-15');
    const after = muscuNeeds(m);
    expect(after.kcal).toBe(before.kcal + 150);
    expect(after.fat).toBe(before.fat);
    expect(after.carbs).toBeGreaterThan(before.carbs);
    expect(after.weeklyKg).toBe(before.weeklyKg);
    // Les repas suivent.
    const kcalOf = (x) => dayPlan(x, { training: true }).reduce((n, y) => n + y.total.kcal, 0);
    expect(kcalOf(m)).toBeGreaterThan(kcalOf(v));
    expect(kcalApplicable(m, '2026-11-20')).toBeNull();
    expect(kcalUndoable(m, '2026-11-20')).toBe(true);
    expect(kcalUndoable(m, '2026-12-01')).toBe(false);
    const u = undoKcalAdvice(m);
    expect(u.kcalOffset).toBe(0);
    expect(u.kcalOffsetDate).toBeNull();
    expect(muscuNeeds(u)).toEqual(before);
  });
  test('défaut 0 : besoins inchangés pour les anciens profils', () => {
    const n = muscuNeeds(homme);
    expect(n.kcalOffset).toBe(0);
    expect(applyKcalAdvice(homme, 'pas une date')).toEqual(cleanMuscu(homme));
  });
});
