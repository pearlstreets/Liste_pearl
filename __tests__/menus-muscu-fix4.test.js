// Correctifs d'essai Muscu : séries par muscle partagées (Aujourd'hui et Progrès), ligne de fatigue juste
// après une séance terminée (séries notées « Dur »).
import { volumeParMuscle, zoneCible, fatigueAvantSeance } from '../lib/menus/muscuStats';
import { cleanSession } from '../lib/menus/muscuTraining';
import { recoveryStatus } from '../lib/menus/muscuSetup';
import { exerciseById } from '../lib/menus/muscuExercises';
import { EFFORT_RPE } from '../lib/menus/muscuSeance';

const at = (date, h = 10) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).getTime();
const series = (n, kg, reps, rpe) =>
  Array.from({ length: n }, () => ({ kg, reps, done: true, ...(rpe ? { rpe } : {}) }));

// Séance « Haut du corps » telle que finish() l'écrit au journal (cleanSession, endedAt posé).
const hautDuCorps = (date, rpe) =>
  cleanSession({
    id: `h-${date}`,
    startedAt: at(date, 18),
    endedAt: at(date, 19),
    exercises: [
      { exId: 'developpe-couche', sets: series(3, 60, 8, rpe) },
      { exId: 'developpe-militaire', sets: series(3, 30, 8, rpe) },
    ],
  });

describe("séries par muscle : un seul calcul pour Aujourd'hui et Progrès", () => {
  test('demi-séries gardées (4,5 et non 5) et zone cible du niveau', () => {
    const log = [hautDuCorps('2026-12-08')];
    const v = volumeParMuscle(log, { today: '2026-12-09', level: 'debutant' });
    const by = Object.fromEntries(v.map((x) => [x.muscle, x]));
    // Militaire 3 + demi-séries du développé couché 1,5.
    expect(by.epaules.sets).toBe(4.5);
    expect(by.pectoraux.sets).toBe(3);
    expect(by.triceps.sets).toBe(3);
    expect(by.pectoraux).toMatchObject({ ...zoneCible({ level: 'debutant' }, 'pectoraux') });
    expect(by.epaules.zone).toBe('sous');
  });

  test('inclure : muscles prévus pas encore travaillés à 0, cardio et valeurs abîmées ignorés', () => {
    const v = volumeParMuscle([hautDuCorps('2026-12-08')], {
      today: '2026-12-09',
      inclure: ['biceps', 'cardio', null, 42, 'pectoraux'],
    });
    const by = Object.fromEntries(v.map((x) => [x.muscle, x]));
    expect(by.biceps).toMatchObject({ sets: 0, zone: 'sous' });
    expect(by.cardio).toBeUndefined();
    expect(by.pectoraux.sets).toBe(3);
    expect(volumeParMuscle(null, { today: '2026-12-09', inclure: 'x' })).toEqual([]);
  });
});

describe('ligne de fatigue avant la séance suivante', () => {
  const plan = { exercises: [{ exId: 'developpe-couche' }, { exId: 'developpe-militaire' }] };

  test('séance tout juste terminée, séries « Dur » : la ligne apparaît (état du contexte)', () => {
    const s = hautDuCorps('2026-12-08', EFFORT_RPE.hard);
    expect(s.exercises[0].sets[0].rpe).toBe(EFFORT_RPE.hard);
    const log = [s];
    const now = s.endedAt + 20 * 3600000; // le lendemain avant la séance
    // Même chemin que l'écran : récupération du contexte (recoveryStatus sur le journal), puis l'alerte.
    const recovery = recoveryStatus(log, exerciseById, now);
    expect(recovery.pectoraux.pct).toBeLessThan(0.7);
    const r = fatigueAvantSeance(plan, log, { recovery });
    expect(r.niveau).toBe('fatigue');
    expect(r.muscles.map((m) => m.muscle)).toEqual(
      expect.arrayContaining(['pectoraux', 'epaules'])
    );
    // Sans état fourni (calcul interne) : même résultat.
    expect(fatigueAvantSeance(plan, log, { nowMs: now }).niveau).toBe('fatigue');
  });

  test('vers 60 % : ligne « pas tout à fait récupérés » ; reposé : aucune ligne', () => {
    const s = hautDuCorps('2026-12-08', EFFORT_RPE.hard);
    const r = fatigueAvantSeance(plan, [s], { nowMs: s.endedAt + 45 * 3600000 });
    expect(r.niveau).toBe('attention');
    expect(r.muscles[0].pct).toBeGreaterThanOrEqual(0.5);
    expect(r.muscles[0].pct).toBeLessThan(0.8);
    expect(fatigueAvantSeance(plan, [s], { nowMs: s.endedAt + 4 * 86400000 })).toEqual({
      niveau: 'ok',
      muscles: [],
    });
  });
});
