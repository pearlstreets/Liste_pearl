// Accueil Muscu : bande de progrès (séances de la semaine, semaines d'affilée, dernier record) et muscles de
// la carte du jour, calculés sur les données existantes seulement.
import { dernierRecord, resumeAccueil, musclesSeance } from '../lib/menus/muscuAccueil';
import { exerciseById } from '../lib/menus/muscuExercises';

const at = (date) => new Date(`${date}T10:00:00`).getTime();
const seance = (id, date, exId, sets) => ({
  id,
  date,
  startedAt: at(date),
  endedAt: at(date) + 3600000,
  exercises: [{ exId, sets: sets.map(([kg, reps]) => ({ kg, reps, done: true })) }],
});

describe('dernierRecord', () => {
  test('journal vide ou abîmé : aucun record', () => {
    expect(dernierRecord(null)).toBeNull();
    expect(dernierRecord([null, { date: 'x' }])).toBeNull();
  });

  test('une première fois n’est pas un record', () => {
    expect(dernierRecord([seance('a', '2026-12-01', 'pompes', [[0, 10]])])).toBeNull();
  });

  test('séance plus récente qui bat la précédente : son record', () => {
    const log = [
      seance('a', '2026-12-01', 'pompes', [[0, 10]]),
      seance('b', '2026-12-03', 'pompes', [[0, 14]]),
      seance('c', '2026-12-05', 'pompes', [[0, 12]]),
    ];
    expect(dernierRecord(log)).toEqual({
      exId: 'pompes',
      kg: 0,
      reps: 14,
      oneRm: expect.any(Number),
      date: '2026-12-03',
    });
  });
});

describe('resumeAccueil', () => {
  test('séances de la semaine, objectif et semaines d’affilée', () => {
    const log = [
      seance('a', '2026-12-02', 'pompes', [[0, 10]]),
      seance('b', '2026-12-08', 'pompes', [[0, 11]]),
      seance('c', '2026-12-10', 'pompes', [[0, 9]]),
    ];
    const r = resumeAccueil(log, 4, '2026-12-11');
    expect(r.seances).toBe(2);
    expect(r.objectif).toBe(4);
    expect(r.semaines).toBe(2);
    expect(r.record).toMatchObject({ exId: 'pompes', reps: 11, date: '2026-12-08' });
  });

  test('objectif absent : 3 par défaut, jamais 0', () => {
    expect(resumeAccueil([], undefined, '2026-12-11')).toEqual({
      seances: 0,
      objectif: 3,
      semaines: 0,
      record: null,
    });
  });
});

describe('musclesSeance', () => {
  test('muscle principal de chaque exercice, sans doublon, au plus max', () => {
    const day = { exercises: [{ exId: 'pompes' }, { exId: 'pompes' }, { exId: 'pompes-pike' }] };
    expect(musclesSeance(day, exerciseById)).toEqual(['pectoraux', 'epaules']);
    expect(musclesSeance(day, exerciseById, 1)).toEqual(['pectoraux']);
  });

  test('séance absente ou exercice inconnu : liste vide', () => {
    expect(musclesSeance(null, exerciseById)).toEqual([]);
    expect(musclesSeance({ exercises: [{ exId: 'inconnu' }] }, exerciseById)).toEqual([]);
  });
});
