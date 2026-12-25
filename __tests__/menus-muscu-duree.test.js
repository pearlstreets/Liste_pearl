import {
  chronoDuree,
  dureeLongue,
  minutesEnSecondes,
  pasDuree,
  plageDuree,
  progresDuree,
  secMax,
} from '../lib/menus/muscuDuree';
import { CARDIO } from '../lib/menus/muscuCardio';
import { exerciseById, exercisesFor, reglagesTenu } from '../lib/menus/muscuExercises';

const fr = require('../locales/fr.json').menus.muscu;
const t = (k, o = {}) =>
  k
    .replace('muscu.', '')
    .split('.')
    .reduce((x, c) => x[c], fr)
    .replace(/\{\{(\w+)\}\}/g, (_, v) => o[v]);

describe('durées des séries', () => {
  test('boutons : 5 s, 30 s, 1 min, 5 min, et le retour passe par les mêmes valeurs', () => {
    expect([30, 120, 300, 3600].map((v) => pasDuree(v))).toEqual([5, 30, 60, 300]);
    const monte = [100];
    while (monte[monte.length - 1] < 7200) monte.push(monte[monte.length - 1] + pasDuree(monte[monte.length - 1]));
    const descend = [monte[monte.length - 1]];
    while (descend[0] > 100) descend.unshift(descend[0] - pasDuree(descend[0], -1));
    expect(descend).toEqual(monte);
  });

  test('textes : secondes pour une tenue, minutes pour une longue durée', () => {
    expect(plageDuree(t, 30, 60)).toBe('30-60 s');
    expect(plageDuree(t, 1200, 1800)).toBe('20-30 min');
    expect(plageDuree(t, 1800, 1800)).toBe('30 min');
    expect(chronoDuree(245)).toBe('4:05');
    expect(chronoDuree(3725)).toBe('1:02:05');
    expect(minutesEnSecondes('2,5')).toBe(150);
    expect(minutesEnSecondes('abc')).toBeUndefined();
    expect([dureeLongue(90), dureeLongue(120)]).toEqual([false, true]);
    expect([progresDuree(45), progresDuree(300), progresDuree(1800)]).toEqual([5, 15, 60]);
  });
});

describe('cardio complet', () => {
  test('chaque séance a des valeurs de départ valables', () => {
    expect(CARDIO.length).toBeGreaterThan(150);
    CARDIO.forEach(([id]) => {
      const ex = exerciseById(id);
      const r = reglagesTenu(ex);
      const ok =
        ex.muscle === 'cardio' &&
        ex.unit === 'sec' &&
        r.sets >= 1 &&
        r.repsMin > 0 &&
        r.repsMin <= r.repsMax &&
        r.repsMax <= secMax(ex) &&
        r.rest >= 10 &&
        r.rest <= 600;
      expect([id, ok]).toEqual([id, true]);
    });
  });

  test('courir, marcher, nager : proposés partout, avec leur lieu traduit', () => {
    const maison = new Set(exercisesFor('maison').map((x) => x.id));
    ['course-footing', 'marche-rapide', 'nage-crawl', 'velo-balade'].forEach((id) =>
      expect([id, maison.has(id)]).toEqual([id, true])
    );
    new Set(CARDIO.map(([id]) => exerciseById(id).lieu).filter(Boolean)).forEach((l) =>
      expect(fr[`equip_${l}`]).toBeTruthy()
    );
  });
});
