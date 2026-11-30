import {
  beatsRecord,
  topSet,
  prevDelta,
  tapSet,
  buzzRecord,
  keepScreenAwake,
  _resetFeedback,
} from '../lib/menus/muscuFeedback';
import { inheritedKg, compareWithLast, records, oneRm } from '../lib/menus/muscuTraining';
import { stepTempo, TEMPO_MIN, TEMPO_MAX } from '../lib/menus/muscuTempo';

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: { currentState: 'active' },
  Vibration: { vibrate: jest.fn() },
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(() => Promise.resolve()),
  deactivateKeepAwake: jest.fn(() => Promise.resolve()),
}));

const T0 = Date.parse('2026-11-02T18:00:00');
const sess = (id, startedAt, dayId, exercises) => ({
  id,
  date: '2026-11-02',
  dayId,
  startedAt,
  endedAt: startedAt + 3600000,
  exercises,
});
const ex = (exId, sets) => ({
  exId,
  rest: 90,
  sets: sets.map(([kg, reps, done = true]) => ({ kg, reps, done })),
});

describe('muscu séance : record en direct', () => {
  test('pas de record la première fois ni sans répétitions', () => {
    expect(beatsRecord(undefined, [], 100, 10)).toBe(false);
    expect(beatsRecord({ oneRm: 50, reps: 10, kg: 40 }, [], 100, 0)).toBe(false);
  });
  test('1RM estimé plus haut que le record', () => {
    const prev = { oneRm: oneRm(60, 8), kg: 60, reps: 8 };
    expect(beatsRecord(prev, [], 60, 9)).toBe(true);
    expect(beatsRecord(prev, [], 60, 8)).toBe(false);
    expect(beatsRecord(prev, [], 55, 8)).toBe(false);
  });
  test('une série record plus tôt dans la séance relève la barre', () => {
    const prev = { oneRm: oneRm(60, 8), kg: 60, reps: 8 };
    expect(beatsRecord(prev, [{ kg: 62.5, reps: 8 }], 62.5, 8)).toBe(false);
    expect(beatsRecord(prev, [{ kg: 62.5, reps: 8 }], 62.5, 9)).toBe(true);
  });
  test('poids du corps et chronométré : plus de répétitions ou de secondes', () => {
    const bw = { oneRm: 0, kg: 0, reps: 12 };
    expect(beatsRecord(bw, [], 0, 13)).toBe(true);
    expect(beatsRecord(bw, [], 0, 12)).toBe(false);
    expect(beatsRecord(bw, [{ kg: 0, reps: 14 }], 0, 13)).toBe(false);
    const gainage = { oneRm: 0, kg: 0, reps: 60 };
    expect(beatsRecord(gainage, [], 0, 75, true)).toBe(true);
    expect(beatsRecord(gainage, [], 10, 30, true)).toBe(false);
  });
  test('cohérent avec records()', () => {
    const log = [
      sess('a', T0, 'A', [
        ex('squat', [
          [80, 5],
          [85, 3],
        ]),
      ]),
    ];
    const prev = records(log).get('squat');
    expect(beatsRecord(prev, [], 80, 6)).toBe(oneRm(80, 6) > prev.oneRm);
  });
});

describe('muscu séance : dernière fois et charge héritée', () => {
  test('topSet et prevDelta', () => {
    const top = topSet([
      { kg: 22, reps: 12 },
      { kg: 24, reps: 8 },
      { kg: 24, reps: 10 },
    ]);
    expect(top).toEqual({ kg: 24, reps: 10 });
    expect(prevDelta(top, 26, 10)).toEqual({ kg: 2, reps: 0 });
    expect(prevDelta(null, 26, 10)).toBe(null);
    expect(topSet([])).toBe(null);
  });
  test('inheritedKg', () => {
    const x = ex('squat', [
      [60, 8],
      [0, 8, false],
      [0, 8, false],
    ]);
    expect(inheritedKg(x, 0)).toBe(60);
    expect(inheritedKg(x, 1)).toBe(60);
    expect(inheritedKg(ex('squat', [[0, 8, false]]), 0)).toBe(0);
    expect(inheritedKg(null, 0)).toBe(0);
    expect(inheritedKg({ exId: 'squat' }, 0)).toBe(0);
  });
});

describe('muscu séance : bilan comparé', () => {
  const a = sess('a', T0, 'A', [
    ex('squat', [
      [80, 8],
      [80, 8],
    ]),
    ex('pompes', [[0, 12]]),
  ]);
  const b = sess('b', T0 + 86400000 * 3, 'A', [
    ex('squat', [
      [85, 8],
      [85, 8],
    ]),
    ex('pompes', [[0, 15]]),
  ]);
  test('écart de volume, de séries et progression', () => {
    const r = compareWithLast([a, b], b);
    expect(r.prev.id).toBe('a');
    expect(r.volumePct).toBe(Math.round(((85 * 16 - 80 * 16) / (80 * 16)) * 100));
    expect(r.setsDiff).toBe(0);
    expect(r.progress).toEqual([
      { exId: 'squat', from: 80, to: 85, unit: 'kg' },
      { exId: 'pompes', from: 12, to: 15, unit: 'reps' },
    ]);
  });
  test('rien sans dayId, sans séance précédente ou autre jour', () => {
    expect(compareWithLast([a, b], { ...b, dayId: null })).toBe(null);
    expect(compareWithLast([b], b)).toBe(null);
    expect(compareWithLast([{ ...a, dayId: 'B' }, b], b)).toBe(null);
    expect(compareWithLast(undefined, b)).toBe(null);
  });
  test('journal ancien sans champs récents reste lisible', () => {
    const old = {
      id: 'o',
      startedAt: T0,
      endedAt: T0 + 1,
      dayId: 'A',
      exercises: [{ exId: 'squat', sets: [{ kg: 80, reps: 8, done: true }] }],
    };
    const r = compareWithLast([old, b], b);
    expect(r.prev.id).toBe('o');
  });
});

describe('muscu séance : retours sans module', () => {
  const mockRN = require('react-native');
  beforeEach(() => {
    _resetFeedback();
    mockRN.Vibration.vibrate.mockClear();
  });
  test('vibration courte puis plafond de fréquence', () => {
    expect(tapSet()).toBe(true);
    expect(buzzRecord()).toBe(false);
    expect(mockRN.Vibration.vibrate).toHaveBeenCalledTimes(1);
  });
  test('pas de vibration en arrière-plan', () => {
    mockRN.AppState.currentState = 'background';
    expect(buzzRecord()).toBe(false);
    mockRN.AppState.currentState = 'active';
  });
  test('Vibration indisponible : aucune erreur', () => {
    mockRN.Vibration.vibrate.mockImplementationOnce(() => {
      throw new Error('absent');
    });
    expect(() => tapSet()).not.toThrow();
  });
  test('écran allumé : appels protégés', () => {
    const m = require('expo-keep-awake');
    keepScreenAwake(true, 'muscu');
    keepScreenAwake(false, 'muscu');
    expect(m.activateKeepAwakeAsync).toHaveBeenCalledWith('muscu');
    expect(m.deactivateKeepAwake).toHaveBeenCalledWith('muscu');
  });
});

describe('muscu séance : rythme', () => {
  test('plus rapide raccourcit, plus lent allonge, bornes tenues', () => {
    expect(stepTempo(3000, 1)).toBe(2500);
    expect(stepTempo(3000, -1)).toBe(3500);
    expect(stepTempo(TEMPO_MIN, 1)).toBe(TEMPO_MIN);
    expect(stepTempo(TEMPO_MAX, -1)).toBe(TEMPO_MAX);
  });
});
