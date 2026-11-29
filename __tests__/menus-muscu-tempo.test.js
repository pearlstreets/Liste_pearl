// Rythme des répétitions Muscu : bornes, pas, valeur par défaut selon l'exercice, horloge sans dérive,
// mémorisation par exercice sur l'appareil.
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
}));

import {
  TEMPO_MIN,
  TEMPO_MAX,
  clampTempo,
  defaultTempo,
  stepTempo,
  tempoFor,
  cleanTempos,
  loadTempos,
  saveTempo,
  repClock,
} from '../lib/menus/muscuTempo';
import { loadMeta, setMeta } from '../lib/menus/storage';
import { exerciseById } from '../lib/menus/muscuExercises';

beforeEach(() => mockStore.clear());

describe('bornes et pas', () => {
  test('entre 1,5 s et 6 s', () => {
    expect([TEMPO_MIN, TEMPO_MAX]).toEqual([1500, 6000]);
    expect(clampTempo(500)).toBe(1500);
    expect(clampTempo(9000)).toBe(6000);
    expect(clampTempo('x')).toBeNull();
  });

  test('arrondi au pas de 0,5 s', () => {
    expect(clampTempo(2740)).toBe(2500);
    expect(clampTempo(2760)).toBe(3000);
  });

  test('plus rapide raccourcit, plus lent allonge, sans sortir des bornes', () => {
    expect(stepTempo(3000, 1)).toBe(2500);
    expect(stepTempo(3000, -1)).toBe(3500);
    expect(stepTempo(1500, 1)).toBe(1500);
    expect(stepTempo(6000, -1)).toBe(6000);
  });
});

describe('valeur par défaut', () => {
  test('isolation et polyarticulaire : 3 s', () => {
    expect(defaultTempo(exerciseById('developpe-couche'))).toBe(3000);
    expect(defaultTempo(exerciseById('crunch'))).toBe(3000);
    expect(defaultTempo(null)).toBe(3000);
  });

  test('poids du corps rapide : 2 s', () => {
    expect(defaultTempo(exerciseById('burpees'))).toBe(2000);
  });

  test('valeur gardée prioritaire, sinon défaut', () => {
    const ex = exerciseById('burpees');
    expect(tempoFor({}, ex)).toBe(2000);
    expect(tempoFor({ burpees: 3500 }, ex)).toBe(3500);
    expect(tempoFor({ burpees: 99999 }, ex)).toBe(6000);
  });
});

describe('horloge', () => {
  test('une répétition par durée de boucle, sans dérive', () => {
    expect(repClock(0, 2999, 3000)).toEqual({ done: 0, start: 0, phase: 2999 / 3000 });
    const r = repClock(1000, 1000 + 3000 * 2 + 750, 3000);
    expect(r.done).toBe(2);
    expect(r.start).toBe(7000);
    expect(r.phase).toBeCloseTo(0.25);
  });
});

describe('mémorisation', () => {
  test('gardé par exercice sur l’appareil', async () => {
    expect(await loadTempos()).toEqual({});
    await saveTempo('burpees', 2500);
    await saveTempo('crunch', 4000);
    expect(await loadTempos()).toEqual({ burpees: 2500, crunch: 4000 });
    const meta = await loadMeta();
    expect(meta.muscuTempo).toEqual({ burpees: 2500, crunch: 4000 });
  });

  test('ne touche pas aux autres réglages', async () => {
    await setMeta({ muscuVoice: false });
    await saveTempo('crunch', 2000);
    const meta = await loadMeta();
    expect(meta.muscuVoice).toBe(false);
    expect(meta.muscuTempo).toEqual({ crunch: 2000 });
  });

  test('valeurs invalides écartées', async () => {
    expect(cleanTempos({ a: 3000, b: 'x', c: 100000, '': 2000 })).toEqual({ a: 3000, c: 6000 });
    await setMeta({ muscuTempo: { a: 3000, b: 'x', c: 100 } });
    expect(await loadTempos()).toEqual({ a: 3000 });
  });
});
