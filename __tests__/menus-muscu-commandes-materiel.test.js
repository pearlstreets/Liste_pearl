// Commandes rapides de « Demander » (cas limites) et filtre du matériel (élastiques jamais proposés en salle).
import { lireCommande } from '../lib/menus/muscuCommandes';
import { ownedAt, canDo } from '../lib/menus/muscuSetup';
import {
  exercisesFor,
  exerciseById,
  setCustomExercises,
  allExercises,
  cleanCustomExercise,
  EXERCISES,
} from '../lib/menus/muscuExercises';
import { buildProgram } from '../lib/menus/muscuTraining';

afterEach(() => setCustomExercises([]));

describe('lireCommande : consignes seulement quand elles sont dites', () => {
  test('négation collée au muscle, article compris', () => {
    expect(lireCommande('sans les bras cette semaine').type).toBe('sans');
    expect(lireCommande('skip legs').type).toBe('sans');
    expect(lireCommande("pas d'abdos").muscles).toEqual(['abdos', 'obliques']);
  });

  test('« sans » portant sur le matériel n’est pas une consigne de muscle', () => {
    expect(lireCommande('exercices dos sans machine')).toBeNull();
    expect(lireCommande('séance jambes sans barre')).toBeNull();
    expect(lireCommande('pectoraux sans matériel')).toBeNull();
  });

  test('renfort : plus de, davantage, focus', () => {
    expect(lireCommande("davantage d'épaules").muscles).toEqual(['epaules']);
    expect(lireCommande('focus fessiers').muscles).toEqual(['fessiers']);
    expect(lireCommande('more arms please').type).toBe('plus');
  });

  test('un muscle cité avec une durée ou un matériel reste une demande d’exercices', () => {
    expect(lireCommande('une séance jambes de 30 min')).toBeNull();
    expect(lireCommande('que des haltères pour les bras')).toBeNull();
  });

  test('durées et matériel seuls', () => {
    expect(lireCommande('séance de 47 min')).toEqual({ type: 'duree', min: 45 });
    expect(lireCommande('2h')).toEqual({ type: 'duree', min: 120 });
    expect(lireCommande('seulement kettlebell')).toEqual({ type: 'materiel', equip: ['kettlebell'] });
    expect(lireCommande('des haltères')).toBeNull();
    expect(lireCommande('séance de 300 min')).toBeNull();
  });

  test('jamais d’exception', () => {
    for (const v of [undefined, 42, {}, [], '   ', '!!!', 'é'.repeat(5000)]) expect(() => lireCommande(v)).not.toThrow();
  });
});

describe('matériel : élastiques', () => {
  test('jamais en salle, seulement s’ils sont cochés à la maison', () => {
    const salle = ownedAt('salle');
    expect(salle.has('elastique')).toBe(false);
    expect(exercisesFor('salle').some((x) => x.equip === 'elastique')).toBe(false);
    expect(exercisesFor(salle).some((x) => x.equip === 'elastique')).toBe(false);
    const sans = ownedAt('maison', { items: [] });
    const avec = ownedAt('maison', { items: ['elastiques'] });
    expect(sans.has('elastique')).toBe(false);
    expect(avec.has('elastique')).toBe(true);
    const elast = EXERCISES.filter((x) => x.equip === 'elastique');
    if (elast.length) {
      expect(canDo(elast[0], sans)).toBe(false);
      expect(exercisesFor(avec).some((x) => x.equip === 'elastique')).toBe(true);
    }
  });

  test('un programme de salle ne contient aucun exercice à élastique', () => {
    for (const days of [2, 3, 4, 5, 6]) {
      const p = buildProgram({ days, place: 'salle', owned: { salle: ownedAt('salle'), maison: ownedAt('maison') } });
      const equips = p.days.flatMap((d) => d.exercises.map((x) => (exerciseById(x.exId) || {}).equip));
      expect(equips).not.toContain('elastique');
    }
  });
});

describe('exercices personnels dans la bibliothèque', () => {
  test('visibles dans « Tous » et filtrés par matériel comme les autres', () => {
    setCustomExercises([
      { id: 'perso-a1', name: 'Pompes déclinées', muscle: 'pectoraux', equip: 'poids-corps', unit: 'reps' },
      { id: 'perso-b2', name: 'Tirage élastique', muscle: 'dos', equip: 'elastique', unit: 'reps' },
    ]);
    const ids = allExercises().map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['perso-a1', 'perso-b2']));
    expect(exercisesFor('salle').map((x) => x.id)).toContain('perso-a1');
    expect(exercisesFor('salle').map((x) => x.id)).not.toContain('perso-b2');
    expect(exerciseById('perso-a1')).toMatchObject({ custom: true, name: 'Pompes déclinées', bw: true });
  });

  test('saisie assainie : nom vide refusé, valeurs inconnues ramenées au défaut', () => {
    expect(cleanCustomExercise({ id: 'perso-x', name: '   ' })).toBeNull();
    expect(cleanCustomExercise({ id: 'perso-y', name: 'Ma posture', muscle: 'yoga' }).muscle).toBe('yoga');
    expect(cleanCustomExercise({ id: 'autre', name: 'X' })).toBeNull();
    expect(cleanCustomExercise({ id: 'perso-x1', name: ' Gainage  latéral ', muscle: '??', equip: '??', unit: '??' })).toEqual({
      id: 'perso-x1',
      name: 'Gainage latéral',
      muscle: 'abdos',
      equip: 'poids-corps',
      unit: 'reps',
    });
  });
});
