import { buildProgram, cleanProgram, weekPlan } from '../lib/menus/muscuTraining';
import { exerciseById } from '../lib/menus/muscuExercises';
import { cleanMuscu, trainingWeekdays, muscuNeeds } from '../lib/menus/muscu';
import { tempsParSemaine } from '../lib/menus/sport';

const homme = { sex: 'm', age: 30, heightCm: 178, weightKg: 72, goal: 'masse' };
const muscles = (d) => new Set(d.exercises.map((x) => (exerciseById(x.exId) || {}).muscle));
// Grands muscles jamais travaillés deux jours de suite (rotation qui reprend le lundi après dimanche).
const GROS = ['pectoraux', 'dos', 'quadriceps', 'ischios', 'fessiers'];

describe('muscu : 1 et 7 séances par semaine', () => {
  test('1 séance : un seul corps entier, valide partout', () => {
    for (const place of ['salle', 'maison', 'mixte', 'poids-corps'])
      for (const level of ['debutant', 'avance']) {
        const p = buildProgram({ days: 1, place, level, goal: 'masse', gymDays: 3 });
        expect(p.days).toHaveLength(1);
        expect(p.days[0].split).toBe('full');
        expect(p.days[0].exercises.length).toBeGreaterThanOrEqual(4);
        const m = muscles(p.days[0]);
        expect(m.has('quadriceps') && m.has('pectoraux') && m.has('dos')).toBe(true);
        expect(cleanProgram(p)).toEqual(p);
      }
    // mixte : 3 séances en salle demandées pour 1 séance, une seule en salle
    expect(buildProgram({ days: 1, place: 'mixte', gymDays: 3 }).days[0].where).toBe('salle');
  });

  test('7 séances : 7 journées, jamais les mêmes grands muscles deux jours de suite', () => {
    for (const place of ['salle', 'maison', 'poids-corps'])
      for (const level of ['debutant', 'intermediaire', 'avance'])
        for (const goal of ['masse', 'seche']) {
          const p = buildProgram({ days: 7, place, level, goal });
          expect(p.days).toHaveLength(7);
          expect(new Set(p.days.map((d) => d.id)).size).toBe(7);
          p.days.forEach((d, i) => {
            expect(d.exercises.length).toBeGreaterThanOrEqual(4);
            const next = muscles(p.days[(i + 1) % 7]);
            const cur = muscles(d);
            expect(GROS.filter((x) => cur.has(x) && next.has(x))).toEqual([]);
          });
          expect(cleanProgram(p)).toEqual(p);
        }
    expect(buildProgram({ days: 7 }).days.map((d) => d.split)).toEqual([
      'push',
      'pull',
      'jambes',
      'push2',
      'pull2',
      'jambes2',
      'pullC',
    ]);
    // mixte : séances en salle bornées au nombre de séances
    const mixte = buildProgram({ days: 7, place: 'mixte', gymDays: 9 });
    expect(mixte.days.every((d) => d.where === 'salle')).toBe(true);
    expect(
      buildProgram({ days: 7, place: 'mixte', gymDays: 2 }).days.filter((d) => d.where === 'salle')
    ).toHaveLength(2);
  });

  test('jours de la semaine et fiche : 1 et 7 gardés tels quels', () => {
    expect(cleanMuscu({ trainDays: 1 }).trainDays).toBe(1);
    expect(cleanMuscu({ trainDays: 7 }).trainDays).toBe(7);
    expect(trainingWeekdays({ trainDays: 1 })).toEqual([2]);
    expect(trainingWeekdays({ trainDays: 7 })).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(cleanMuscu({ trainWeekdays: [0, 1, 2, 3, 4, 5, 6] }).trainDays).toBe(7);
  });

  test('semaine planifiée : 7 séances différentes, 1 séance le mercredi', () => {
    const p7 = buildProgram({ days: 7 });
    const w7 = weekPlan(p7, [], trainingWeekdays({ trainDays: 7 }), 0, null);
    expect(Object.keys(w7)).toHaveLength(7);
    expect(new Set(Object.values(w7).map((d) => d.id)).size).toBe(7);
    const p1 = buildProgram({ days: 1 });
    const w1 = weekPlan(p1, [], trainingWeekdays({ trainDays: 1 }), 0, null);
    expect(Object.keys(w1)).toEqual(['2']);
    expect(w1[2].id).toBe('j1');
  });

  test('nutrition et temps par semaine suivent le nombre de séances', () => {
    const n1 = muscuNeeds({ ...homme, trainDays: 1 });
    const n7 = muscuNeeds({ ...homme, trainDays: 7 });
    expect(n7.maintenance).toBeGreaterThan(n1.maintenance);
    // 7 séances : chaque jour est un jour d'entraînement
    expect(n7.train.kcal).toBe(n7.rest.kcal);
    // 1 séance : moyenne de la semaine conservée
    expect(Math.abs(n1.train.kcal + n1.rest.kcal * 6 - n1.kcal * 7)).toBeLessThan(80);
    expect(Number.isFinite(n1.rest.kcal) && Number.isFinite(n7.rest.kcal)).toBe(true);
    expect(tempsParSemaine({ days: 1 }).seances).toBe(1);
    expect(tempsParSemaine({ days: 7 }).seances).toBe(7);
  });
});
