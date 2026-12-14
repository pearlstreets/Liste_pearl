// Correctifs Muscu et suivi : durée d'une séance oubliée ouverte, résumé lu des graphiques, santé connectée
// sans aucune donnée lue.
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  multiRemove: jest.fn(async () => {}),
}));
jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (o) => o.ios },
  StyleSheet: { create: (x) => x, hairlineWidth: 0.5 },
  AppState: { addEventListener: () => ({ remove() {} }) },
  View: 'View',
  Text: 'Text',
}));
jest.mock('../components/menus/suivi/kit', () => ({ C: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../components/menus/MenusContext', () => ({ useMenus: () => ({}) }));
jest.mock('../services/menusSync', () => ({}));
jest.mock('../lib/menus/storage', () => ({}));
jest.mock('../lib/menus/needs', () => ({}));
jest.mock('../lib/menus/muscu', () => ({}));
jest.mock('../lib/menus/muscuMoves', () => ({}));
jest.mock('../lib/menus/suivi', () => ({}));
jest.mock('../lib/menus/personnes', () => ({}));
jest.mock('../lib/menus/muscuSetup', () => ({}));
jest.mock('../lib/menus/muscuTraining', () => ({}));
jest.mock('../lib/menus/muscuExercises', () => ({}));
jest.mock('../lib/menus/muscuMontee', () => ({}));
jest.mock('../lib/menus/muscuProgramme', () => ({}));
jest.mock('../lib/menus/muscuModeles', () => ({}));
jest.mock('../lib/menus/muscuCommandes', () => ({}));

const { finSeanceBornee, SEANCE_OUBLIEE_MS } = require('../components/menus/muscu/MuscuContext');
const { resumeSerie, libelleSerie } = require('../components/menus/suivi/Graphiques');
const { lecturesVides } = require('../services/sante');

describe('fin de séance bornée (séance oubliée ouverte)', () => {
  const debut = 1.7e12;
  const seance = {
    startedAt: debut,
    exercises: [
      {
        rest: 60,
        sets: [
          { done: true, reps: 10 },
          { done: true, reps: 8 },
          { done: false, reps: 8 },
        ],
      },
      {
        rest: 120,
        sets: [
          { done: true, reps: 5 },
          { done: true, reps: 0 },
        ],
      },
    ],
  };
  it('garde l’heure réelle jusqu’à 3 h', () => {
    expect(finSeanceBornee(seance, debut + 75 * 60000)).toBe(debut + 75 * 60000);
    expect(finSeanceBornee(seance, debut + SEANCE_OUBLIEE_MS)).toBe(debut + SEANCE_OUBLIEE_MS);
  });
  it('estime la durée par les séries faites au delà de 3 h', () => {
    // 2 séries à (45 + 60) s, 1 série à (45 + 120) s.
    expect(finSeanceBornee(seance, debut + 20 * 3600000)).toBe(debut + (2 * 105 + 165) * 1000);
  });
  it('au moins 1 min, au plus 3 h, et sans début valable : now', () => {
    expect(finSeanceBornee({ startedAt: debut, exercises: [] }, debut + 10 * 3600000)).toBe(
      debut + 60000
    );
    const longue = {
      startedAt: debut,
      exercises: [{ rest: 600, sets: Array.from({ length: 40 }, () => ({ done: true, reps: 5 })) }],
    };
    expect(finSeanceBornee(longue, debut + 30 * 3600000)).toBe(debut + SEANCE_OUBLIEE_MS);
    expect(finSeanceBornee({}, 123)).toBe(123);
    expect(finSeanceBornee(null, 123)).toBe(123);
  });
});

describe('résumé des graphiques pour le lecteur d’écran', () => {
  it('min, max, dernière valeur et tendance', () => {
    expect(resumeSerie([80, null, 79.44, 78.06])).toEqual({
      n: 3,
      min: 78.1,
      max: 80,
      dernier: 78.1,
      tendance: 'baisse',
    });
    expect(resumeSerie([70, 75]).tendance).toBe('hausse');
    expect(resumeSerie([80, 80.5]).tendance).toBe('stable');
    expect(resumeSerie([5]).tendance).toBe('stable');
    expect(resumeSerie([null, undefined])).toBeNull();
    expect(resumeSerie(undefined)).toBeNull();
  });
  it('texte lu, avec ou sans description', () => {
    const t = (k, o) => (o ? `${k}:${o.n}/${o.min}/${o.max}/${o.dernier}` : k);
    expect(libelleSerie(t, [1, 2, 3])).toBe('suivi.grapheResume:3/1/3/3 suivi.graphe_hausse');
    expect(libelleSerie(t, [], 'Poids')).toBe('Poids. suivi.grapheVide');
  });
});

describe('santé connectée sans donnée lue', () => {
  const vide = { pas: null, sommeilH: null, poidsKg: null };
  it('vrai seulement quand des jours lus sans échec sont tous vides', () => {
    expect(lecturesVides({ a: { lu: true, valeurs: vide, echecs: new Set() } })).toBe(true);
    expect(
      lecturesVides({
        a: { lu: true, valeurs: vide, echecs: new Set() },
        b: { lu: true, valeurs: { ...vide, pas: 12 }, echecs: new Set() },
      })
    ).toBe(false);
    expect(lecturesVides({ a: { lu: true, valeurs: vide, echecs: new Set(['pas']) } })).toBe(false);
    expect(lecturesVides({ a: { lu: false, valeurs: vide, echecs: new Set() } })).toBe(false);
    expect(lecturesVides({})).toBe(false);
    expect(lecturesVides(null)).toBe(false);
  });
});
