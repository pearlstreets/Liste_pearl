// Volet Progrès de la Muscu : volume par muscle, récupération et fatigue, plateaux, score de force et
// records, calendrier, textes à partager (lib/menus/muscuStats.js).
import {
  zoneCible,
  zoneDe,
  volumeParMuscle,
  couleurRecup,
  fatigueAvantSeance,
  ficheMuscle,
  prochaineSeanceMuscle,
  plateaux,
  pointsSerie,
  scoreForce,
  niveauScore,
  recordsDetail,
  calendrierMois,
  moisVoisin,
  effortSeance,
  volumeExercice,
  texteSeance,
  texteProgramme,
} from '../lib/menus/muscuStats';

const at = (date, h = 10) => new Date(`${date}T${String(h).padStart(2, '0')}:00:00`).getTime();
const seance = (id, date, exos, extra = {}) => ({
  id,
  date,
  startedAt: at(date),
  endedAt: at(date) + 3600000,
  exercises: exos.map(([exId, sets, more]) => ({
    exId,
    sets: sets.map(([kg, reps]) => ({ kg, reps, done: true })),
    ...(more || {}),
  })),
  ...extra,
});

describe('zoneCible et volumeParMuscle', () => {
  test('zones selon niveau, objectif et petits muscles', () => {
    expect(zoneCible({ level: 'intermediaire', goal: 'masse' }, 'pectoraux')).toEqual({
      min: 10,
      max: 20,
    });
    expect(zoneCible({ level: 'debutant' }, 'dos')).toEqual({ min: 8, max: 14 });
    expect(zoneCible({ level: 'intermediaire', goal: 'maintien' }, 'dos')).toEqual({
      min: 6,
      max: 12,
    });
    expect(zoneCible({ level: 'intermediaire', goal: 'seche' }, 'dos')).toEqual({
      min: 10,
      max: 16,
    });
    const petit = zoneCible({ level: 'intermediaire' }, 'avant-bras');
    expect(petit.min).toBeLessThan(10);
    expect(petit.max).toBeGreaterThan(petit.min);
    expect(zoneCible(undefined, 'dos')).toEqual({ min: 10, max: 20 });
  });

  test('zoneDe', () => {
    expect(zoneDe(5, { min: 10, max: 20 })).toBe('sous');
    expect(zoneDe(10, { min: 10, max: 20 })).toBe('optimal');
    expect(zoneDe(21, { min: 10, max: 20 })).toBe('audessus');
  });

  test('séries de la semaine seulement, secondaires pour moitié, programme à 0', () => {
    const log = [
      seance('a', '2026-12-07', [
        [
          'developpe-couche',
          [
            [60, 8],
            [60, 8],
            [60, 8],
            [60, 8],
          ],
        ],
      ]),
      seance('b', '2026-12-05', [
        [
          'squat',
          [
            [80, 5],
            [80, 5],
          ],
        ],
      ]), // semaine d'avant
    ];
    const program = { days: [{ id: 'j1', exercises: [{ exId: 'curl-barre', sets: 3 }] }] };
    const v = volumeParMuscle(log, { today: '2026-12-09', level: 'intermediaire', program });
    const by = Object.fromEntries(v.map((x) => [x.muscle, x]));
    expect(by.pectoraux.sets).toBe(4);
    expect(by.pectoraux.zone).toBe('sous');
    expect(by.triceps.sets).toBe(2);
    expect(by.biceps.sets).toBe(0);
    expect(by.quadriceps).toBeUndefined();
  });

  test('journal abîmé : aucune erreur', () => {
    expect(volumeParMuscle(null)).toEqual([]);
    expect(
      volumeParMuscle([null, { date: 'x' }, { date: '2026-12-07' }], { today: '2026-12-08' })
    ).toEqual([]);
    expect(volumeParMuscle([], { today: 'pas une date' })).toEqual([]);
  });
});

describe('récupération et fatigue', () => {
  test('couleurRecup', () => {
    expect(couleurRecup(0.2)).toBe('fatigue');
    expect(couleurRecup(0.6)).toBe('moyen');
    expect(couleurRecup(0.95)).toBe('pret');
    expect(couleurRecup(undefined)).toBe('pret');
  });

  test('fatigueAvantSeance : muscles principaux fatigués', () => {
    const fin = at('2026-12-08', 10) + 3600000;
    const log = [
      seance('a', '2026-12-08', [
        [
          'developpe-couche',
          [
            [60, 8],
            [60, 8],
            [60, 8],
            [60, 8],
            [60, 8],
          ],
        ],
      ]),
    ];
    const plan = { exercises: [{ exId: 'ecarte-halteres' }, { exId: 'curl-barre' }] };
    const r = fatigueAvantSeance(plan, log, { nowMs: fin + 12 * 3600000 });
    expect(r.niveau).toBe('fatigue');
    expect(r.muscles[0].muscle).toBe('pectoraux');
    expect(r.muscles[0].principal).toBe(true);
    const repose = fatigueAvantSeance(plan, log, { nowMs: fin + 5 * 86400000 });
    expect(repose).toEqual({ niveau: 'ok', muscles: [] });
  });

  test('fatigueAvantSeance : état déjà calculé et entrées vides', () => {
    const recovery = { biceps: { pct: 0.7, hoursLeft: 10 } };
    const r = fatigueAvantSeance({ exercises: [{ exId: 'curl-barre' }] }, [], { recovery });
    expect(r.niveau).toBe('attention');
    expect(fatigueAvantSeance(null, null)).toEqual({ niveau: 'ok', muscles: [] });
    expect(fatigueAvantSeance({ exercises: [null, { exId: 'inconnu' }] }, 'x')).toEqual({
      niveau: 'ok',
      muscles: [],
    });
  });

  test('ficheMuscle et prochaine séance qui le travaille', () => {
    const program = {
      days: [
        { id: 'j1', exercises: [{ exId: 'squat', sets: 3 }] },
        { id: 'j2', exercises: [{ exId: 'developpe-couche', sets: 3 }] },
      ],
    };
    const log = [{ ...seance('a', '2026-12-08', [['squat', [[80, 5]]]]), dayId: 'j1' }];
    expect(prochaineSeanceMuscle(program, log, 'pectoraux').day.id).toBe('j2');
    expect(prochaineSeanceMuscle(program, log, 'triceps').day.id).toBe('j2');
    expect(prochaineSeanceMuscle(program, log, 'mollets')).toBeNull();
    expect(prochaineSeanceMuscle(null, log, 'dos')).toBeNull();
    const f = ficheMuscle('quadriceps', {
      recovery: { quadriceps: { pct: 0.3, lastMs: 5, hoursLeft: 40 } },
      program,
      log,
    });
    expect(f.couleur).toBe('fatigue');
    expect(f.prochain.day.id).toBe('j1');
    expect(ficheMuscle('dos', {}).couleur).toBe('pret');
  });
});

describe('plateaux', () => {
  const dates = [
    '2026-11-02',
    '2026-11-09',
    '2026-11-16',
    '2026-11-23',
    '2026-11-30',
    '2026-12-07',
  ];

  test('aucun progrès depuis 4 séances sur 3 semaines : plateau', () => {
    const log = dates.map((d, i) =>
      seance(`s${i}`, d, [['developpe-couche', [[i === 0 ? 60 : i === 1 ? 70 : 70, 8]]]])
    );
    const p = plateaux(log, { today: '2026-12-08' });
    expect(p).toHaveLength(1);
    expect(p[0].exId).toBe('developpe-couche');
    expect(p[0].seances).toBeGreaterThanOrEqual(4);
    expect(['variante', 'deload', 'reps']).toContain(p[0].suggestion);
  });

  test('progrès récent : pas de plateau', () => {
    const log = dates.map((d, i) =>
      seance(`s${i}`, d, [['developpe-couche', [[60 + i * 2.5, 8]]]])
    );
    expect(plateaux(log, { today: '2026-12-08' })).toEqual([]);
  });

  test('exercice abandonné ou trop peu de séances : ignoré', () => {
    const log = dates.map((d, i) => seance(`s${i}`, d, [['squat', [[100, 5]]]]));
    expect(plateaux(log, { today: '2027-02-01' })).toEqual([]);
    expect(plateaux(log.slice(0, 3), { today: '2026-11-17' })).toEqual([]);
    expect(plateaux(null)).toEqual([]);
  });

  test('séries lourdes et courtes : changer de fourchette', () => {
    const log = dates.map((d, i) => seance(`s${i}`, d, [['squat', [[i === 0 ? 100 : 110, 4]]]]));
    const p = plateaux(log, { today: '2026-12-08' });
    expect(p[0].suggestions).toContain('reps');
  });
});

describe('score de force et records', () => {
  test('pointsSerie : 1RM estimé / poids contre le repère', () => {
    // 100 kg x 1 au développé couché pour 66,7 kg = 1,5 x poids = 100 points.
    expect(pointsSerie('developpe-couche', 100, 1, 66.67)).toBe(100);
    expect(pointsSerie('developpe-couche', 0, 10, 70)).toBe(0);
    expect(pointsSerie('gainage', 0, 60, 70)).toBe(0);
    expect(pointsSerie('tractions', 0, 9, 70)).toBe(50);
    expect(pointsSerie('tractions', 20, 9, 70)).toBeGreaterThan(50);
    expect(pointsSerie('developpe-couche', 400, 10, 50)).toBe(120);
    expect(pointsSerie('inconnu', 50, 5, 70)).toBe(0);
  });

  test('scoreForce : global, par muscle, tendance, poids estimé', () => {
    const log = [
      seance('a', '2026-10-20', [['developpe-couche', [[60, 5]]]]),
      seance('b', '2026-12-07', [
        ['developpe-couche', [[80, 5]]],
        ['squat', [[100, 5]]],
      ]),
    ];
    const s = scoreForce(log, { poidsKg: 80, today: '2026-12-08' });
    expect(s.global).toBeGreaterThan(0);
    expect(s.parMuscle.map((x) => x.muscle)).toEqual(
      expect.arrayContaining(['pectoraux', 'quadriceps'])
    );
    expect(s.tendance).toBeGreaterThan(0);
    expect(s.poidsEstime).toBe(false);
    expect(scoreForce(log, { today: '2026-12-08' }).poidsEstime).toBe(true);
    expect(scoreForce([], { today: '2026-12-08' })).toBeNull();
    expect(niveauScore(10)).toBe('debutant');
    expect(niveauScore(90)).toBe('elite');
  });

  test('recordsDetail : charge, répétitions, volume', () => {
    const log = [
      seance('a', '2026-12-01', [
        [
          'developpe-couche',
          [
            [80, 3],
            [60, 12],
          ],
        ],
      ]),
      seance('b', '2026-12-05', [['pompes', [[0, 20]]]]),
    ];
    const r = recordsDetail(log);
    expect(r[0].exId).toBe('pompes');
    const dc = r.find((x) => x.exId === 'developpe-couche');
    expect(dc.charge).toMatchObject({ kg: 80, reps: 3 });
    expect(dc.reps).toMatchObject({ kg: 60, reps: 12 });
    expect(dc.volume.volume).toBe(720);
    expect(r.find((x) => x.exId === 'pompes').charge).toBeNull();
    expect(recordsDetail(undefined)).toEqual([]);
  });
});

describe('calendrier, détail et partage', () => {
  test('calendrierMois', () => {
    const log = [seance('a', '2026-12-07', [['squat', [[80, 5]]]]), seance('b', '2026-11-30', [])];
    const c = calendrierMois(log, 2026, 12);
    expect(c.nbJours).toBe(31);
    expect(c.decalage).toBe(1); // 1er décembre 2026 : un mardi
    expect(c.jours['2026-12-07']).toHaveLength(1);
    expect(c.total).toBe(1);
    expect(calendrierMois(null, 'x', 99).nbJours).toBeGreaterThan(27);
    expect(moisVoisin(2026, 12, 1)).toEqual({ annee: 2027, mois: 1 });
    expect(moisVoisin(2026, 1, -1)).toEqual({ annee: 2025, mois: 12 });
  });

  test('effort, volume et textes', () => {
    const s = seance('a', '2026-12-07', [
      [
        'developpe-couche',
        [
          [60, 10],
          [60, 8],
        ],
        { effort: 'hard' },
      ],
      ['gainage', [[0, 45]], { effort: 'ok' }],
    ]);
    expect(effortSeance(s)).toBe('hard');
    expect(effortSeance({ exercises: [{}] })).toBeNull();
    expect(volumeExercice(s.exercises[0])).toBe(1080);
    expect(volumeExercice(s.exercises[1])).toBe(0);
    const txt = texteSeance(s, {
      titre: 'Push',
      date: '7 déc.',
      exName: (id) => id,
      minutes: (n) => `${n} min`,
      series: (n) => `${n} séries`,
      volume: (v) => `${v} kg`,
      serieKg: (kg, r) => `${kg}x${r}`,
      serieBw: (r) => `${r}`,
      serieSec: (x) => `${x}s`,
    });
    expect(txt).toContain('Push');
    expect(txt).toContain('developpe-couche : 60x10, 60x8');
    expect(txt).toContain('gainage : 45s');
    expect(texteSeance(null)).toBe('');
    const prog = texteProgramme(
      { days: [{ id: 'j1', exercises: [{ exId: 'squat', sets: 4, repsMin: 6, repsMax: 8 }] }] },
      {
        titre: 'Programme',
        dayName: () => 'Jour 1',
        exName: (id) => id,
        ligne: (n, r) => `${n} x ${r}`,
      }
    );
    expect(prog).toBe('Programme\n\nJour 1\n• squat : 4 x 6-8');
    expect(texteProgramme(null)).toBe('');
  });
});
