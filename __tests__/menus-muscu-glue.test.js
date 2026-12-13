// Liens entre les morceaux de Muscu : repos par défaut des réglages appliqué aux exercices ajoutés ou remplacés
// pendant la séance (comme ceux du programme), repos court des supersets inchangé.
import { sessionExercise } from '../lib/menus/muscuTraining';
import { restAfter, SUPERSET_REST } from '../lib/menus/muscuSeance';

describe('repos par défaut des réglages pour un exercice ajouté en séance', () => {
  test('sans réglage : repos conseillé du schéma', () => {
    expect(sessionExercise([], 'developpe-couche', 'masse').rest).toBe(150);
    expect(
      sessionExercise([], 'curl-barre', 'masse', undefined, { repos: { poly: null, iso: null } })
        .rest
    ).toBe(75);
  });
  test('réglage polyarticulaire / isolation pris tel quel', () => {
    const profile = { repos: { poly: 200, iso: 45 } };
    expect(sessionExercise([], 'developpe-couche', 'masse', undefined, profile).rest).toBe(200);
    expect(sessionExercise([], 'curl-barre', 'masse', undefined, profile).rest).toBe(45);
  });
  test('exercice en secondes et valeur hors bornes : réglage ignoré', () => {
    expect(
      sessionExercise([], 'gainage', 'masse', undefined, { repos: { poly: 200, iso: 200 } }).rest
    ).toBe(60);
    expect(sessionExercise([], 'curl-barre', 'masse', undefined, { repos: { iso: 5 } }).rest).toBe(
      75
    );
    expect(sessionExercise([], 'curl-barre', 'masse', undefined, { repos: 'abîmé' }).rest).toBe(75);
  });
  test('superset : repos court entre membres même avec un repos réglé', () => {
    const set = { kg: 10, reps: 10, done: false };
    const s = {
      exercises: [
        { exId: 'curl-barre', rest: 45, superset: 'A', sets: [set, set] },
        { exId: 'extension-triceps-poulie', rest: 45, superset: 'A', sets: [set, set] },
      ],
    };
    expect(restAfter(s, 0, 0, { i: 1, j: 0 })).toBe(Math.min(45, SUPERSET_REST));
    expect(restAfter(s, 1, 0, { i: 0, j: 1 })).toBe(45);
  });
});
