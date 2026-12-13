// Muscu : Aujourd'hui (carte de montée) et Progrès (Cette semaine par muscle) listent les mêmes muscles dans le
// même ordre ; « il y a … » ne dit jamais « il y a 0 h ».
import { musclesDeLaSemaine, volumeParMuscle } from '../lib/menus/muscuStats';
import { cleanSession } from '../lib/menus/muscuTraining';
import { exerciseById } from '../lib/menus/muscuExercises';

// ilYa est une fonction pure : le kit d'interface (modules natifs) n'est pas utile ici.
jest.mock('../components/menus/muscu/kit', () => ({ A: {} }));
jest.mock('../components/ui/marche', () => ({ ETATS: {}, ESPACE: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: () => ({}) }));
const { ilYa } = require('../components/menus/muscu/progres/commun');

const at = (date, h = 10) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).getTime();
const series = (n) => Array.from({ length: n }, () => ({ kg: 50, reps: 8, done: true }));
const seance = (date) =>
  cleanSession({
    id: `s-${date}`,
    startedAt: at(date, 18),
    endedAt: at(date, 19),
    exercises: [
      { exId: 'developpe-couche', sets: series(3) },
      { exId: 'developpe-militaire', sets: series(3) },
    ],
  });

describe('musclesDeLaSemaine', () => {
  const log = [seance('2026-12-08')];
  const travailles = volumeParMuscle(log, { today: '2026-12-09' })
    .filter((v) => v.sets > 0)
    .map((v) => v.muscle);
  // Prévus : un muscle déjà travaillé et deux pas encore faits ; un prévu à 0 ne compte pas.
  const planned = { [travailles[0]]: 6, 'ischios': 4, fessiers: 8, mollets: 0 };
  const opts = { today: '2026-12-09', level: 'intermediaire', planned };

  test('prévus cette semaine et travaillés cette semaine, sans doublon', () => {
    const noms = musclesDeLaSemaine(log, opts).map((v) => v.muscle);
    const attendu = new Set([...travailles, 'ischios', 'fessiers']);
    expect(new Set(noms)).toEqual(attendu);
    expect(noms).toHaveLength(attendu.size);
    expect(noms).not.toContain('mollets');
    // Un muscle aidant (secondaire du développé couché) est bien dans la liste même s'il n'est pas prévu.
    for (const m of exerciseById('developpe-couche').also || []) expect(noms).toContain(m);
  });

  test('ordre : travaillés d’abord, puis prévus les plus chargés', () => {
    const v = musclesDeLaSemaine(log, opts);
    const premierAZero = v.findIndex((x) => x.sets === 0);
    expect(v.slice(premierAZero).every((x) => x.sets === 0)).toBe(true);
    expect(v.slice(premierAZero).map((x) => x.muscle)).toEqual(['fessiers', 'ischios']);
  });

  test('même résultat pour les deux écrans (mêmes entrées, même liste)', () => {
    expect(musclesDeLaSemaine(log, opts)).toEqual(musclesDeLaSemaine([...log], { ...opts }));
  });

  test('sans plan : muscles du journal, entrées invalides tolérées', () => {
    expect(musclesDeLaSemaine(log, { today: '2026-12-09' }).map((v) => v.muscle).sort()).toEqual(
      [...travailles].sort()
    );
    expect(musclesDeLaSemaine(null, { today: '2026-12-09', planned: null })).toEqual([]);
  });
});

describe('ilYa', () => {
  const t = (k, o) => (typeof o === 'string' ? o : o.defaultValue.replace('{{count}}', o.count));
  const now = at('2026-12-09', 12);
  test('moins d’une heure : pas de « 0 h »', () => {
    expect(ilYa(t, now - 5 * 60000, now)).toBe("il y a moins d'une heure");
    expect(ilYa(t, now - 59 * 60000, now)).toBe("il y a moins d'une heure");
    expect(ilYa(t, now + 60000, now)).toBe("il y a moins d'une heure");
  });
  test('heures puis jours', () => {
    expect(ilYa(t, now - 60 * 60000, now)).toBe('il y a 1 h');
    expect(ilYa(t, now - 5 * 3600000, now)).toBe('il y a 5 h');
    expect(ilYa(t, now - 50 * 3600000, now)).toBe('il y a 2 jours');
    expect(ilYa(t, 0, now)).toBe('');
  });
});
