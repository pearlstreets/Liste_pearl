// Pesées et eau communes au suivi et à Muscu, repas en un geste, pesée rapide, export CSV, fin de
// l'abonnement (personnes en lecture seule) et rappels « Séance du jour » / « Pesée du matin ».
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
}));
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => null) }));
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => null),
  apiJsonWithStatus: jest.fn(async () => ({ ok: false, status: 500 })),
}));

const S = require('../lib/menus/suivi');
const {
  cleanMuscu,
  currentWeight,
  weightTrend,
  waterOf,
  addWeight,
} = require('../lib/menus/muscu');
const { lecturesASignaler, etatPersonnes } = require('../lib/menus/personnes');
const R = require('../lib/menus/reminders');

const FICHE = { sex: 'm', age: 30, heightCm: 180, weightKg: 80, trainDays: 3 };

describe('pesée et eau : une seule source', () => {
  test('une pesée saisie dans Aujourd’hui alimente Muscu (poids actuel et tendance)', () => {
    let suivi = S.defaultSuivi();
    suivi = S.setPoids(suivi, '2026-12-01', 80);
    suivi = S.setPoids(suivi, '2026-12-08', 79.4);
    suivi = S.setPoids(suivi, '2026-12-15', 78.9);
    const fiche = cleanMuscu(FICHE);
    expect(currentWeight(fiche)).toBe(80);
    const vue = S.ficheMuscuAvecSuivi(fiche, suivi);
    expect(currentWeight(vue)).toBe(78.9);
    const tr = weightTrend(vue, '2026-12-15');
    expect(tr).not.toBeNull();
    expect(tr.change).toBeLessThan(0);
  });

  test('anciennes pesées et eau de la fiche gardées, le suivi l’emporte pour une même date', () => {
    let fiche = addWeight(cleanMuscu(FICHE), '2026-12-01', 81);
    fiche = addWeight(fiche, '2026-12-02', 80.5);
    fiche = cleanMuscu({ ...fiche, water: { '2026-12-02': 4 } });
    const suivi = S.setPoids(S.defaultSuivi(), '2026-12-02', 80.1);
    const vue = S.ficheMuscuAvecSuivi(fiche, suivi);
    expect(vue.weights).toEqual([
      { date: '2026-12-01', kg: 81 },
      { date: '2026-12-02', kg: 80.1 },
    ]);
    expect(waterOf(vue, '2026-12-02')).toBe(4);
    // fiche stockée jamais modifiée
    expect(fiche.weights[1].kg).toBe(80.5);
  });

  test('eau ajoutée dans Muscu (écrite dans le suivi) visible des deux côtés, jamais masquée', () => {
    const d = '2026-12-02';
    const fiche = cleanMuscu({ ...FICHE, water: { [d]: 3 } });
    // Muscu : +1 verre à partir des 3 restés dans la fiche
    let suivi = S.addEau(S.defaultSuivi(), d, 1, waterOf(fiche, d));
    expect(S.jourEffectif(suivi, d, { muscu: fiche }).eau).toBe(4);
    expect(waterOf(S.ficheMuscuAvecSuivi(fiche, suivi), d)).toBe(4);
    // Aujourd'hui : +1 sur la valeur affichée
    suivi = S.addEau(suivi, d, 1, 4);
    expect(waterOf(S.ficheMuscuAvecSuivi(fiche, suivi), d)).toBe(5);
    // Muscu redescend à 0 : le 0 du suivi masque bien l'ancienne valeur de la fiche
    suivi = S.addEau(suivi, d, -5, 0);
    expect(waterOf(S.ficheMuscuAvecSuivi(fiche, suivi), d)).toBe(0);
    expect(S.jourEffectif(suivi, d, { muscu: fiche }).eau).toBe(0);
  });

  test('pesée saisie dans Muscu (écrite dans le suivi) vue telle quelle dans Aujourd’hui', () => {
    const d = '2026-12-03';
    const fiche = addWeight(cleanMuscu(FICHE), d, 82);
    const suivi = S.setPoids(S.defaultSuivi(), d, 79.8);
    const j = S.jourEffectif(suivi, d, { muscu: S.ficheMuscuAvecSuivi(fiche, suivi) });
    expect(j.poids).toBe(79.8);
    // pesée retirée : plus rien dans le suivi
    expect(S.setPoids(suivi, d, null).jours[d]).toBeUndefined();
  });

  test('sans suivi ou fiche illisible : rien ne change, jamais d’exception', () => {
    const fiche = cleanMuscu(FICHE);
    expect(S.ficheMuscuAvecSuivi(fiche, null)).toBe(fiche);
    expect(S.ficheMuscuAvecSuivi(fiche, S.defaultSuivi())).toBe(fiche);
    expect(S.ficheMuscuAvecSuivi(null, S.defaultSuivi())).toBeNull();
    // poids hors des bornes de la fiche (20 à 30 kg) ignoré
    const s = S.setPoids(S.defaultSuivi(), '2026-12-01', 25);
    expect(S.ficheMuscuAvecSuivi(fiche, s)).toBe(fiche);
  });
});

describe('pesée rapide', () => {
  test('valeur tapée au clavier', () => {
    expect(S.lirePoidsSaisi('72,46')).toBe(72.5);
    expect(S.lirePoidsSaisi(' 80.1 ')).toBe(80.1);
    expect(S.lirePoidsSaisi('7')).toBeNull();
    expect(S.lirePoidsSaisi('abc')).toBeNull();
    expect(S.lirePoidsSaisi('')).toBeNull();
    expect(S.lirePoidsSaisi('500')).toBeNull();
  });

  test('répétition de plus en plus rapide, jamais sous 40 ms', () => {
    const d = [0, 1, 2, 5, 10, 30, 100].map(S.delaiRepetition);
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeLessThanOrEqual(d[i - 1]);
    expect(d[0]).toBeGreaterThan(200);
    expect(d[d.length - 1]).toBe(40);
    expect(S.delaiRepetition(undefined)).toBe(d[0]);
  });
});

describe('repas en un geste', () => {
  const date = '2026-12-10';
  const plan = [
    S.repasDuPlan({ key: '3-midi' }, { id: 'r1', kcal: 600, protein: 30 }, 'Poulet'),
    S.repasDuPlan({ key: '3-soir' }, { id: 'r2', kcal: 500, protein: 20 }, 'Soupe'),
  ];

  test('tout le plan du jour mangé, sans doublon ni décoche', () => {
    let s = S.basculerRepas(S.defaultSuivi(), date, plan[0]);
    s = S.toutLePlanMange(s, date, plan);
    expect(S.repasMange(s, date, 'menu:3-midi', 'r1')).toBe(true);
    expect(S.repasMange(s, date, 'menu:3-soir', 'r2')).toBe(true);
    expect(s.jours[date].repas).toHaveLength(2);
    // second appui : rien ne change
    expect(S.toutLePlanMange(s, date, plan)).toEqual(s);
    expect(S.toutLePlanMange(s, date, null)).toEqual(s);
  });

  test('comme hier : repas libres de la veille recopiés une seule fois', () => {
    let s = S.ajouterRepas(
      S.defaultSuivi(),
      '2026-12-09',
      S.repasLibre({ titre: 'Yaourt', kcal: 120, now: 1 })
    );
    s = S.ajouterRepas(s, '2026-12-09', S.repasLibre({ titre: 'Pomme', kcal: 80, now: 2 }));
    s = S.basculerRepas(s, '2026-12-09', plan[0]); // repas du plan : jamais recopié
    expect(S.libresDeLaVeille(s, date)).toHaveLength(2);
    const a = S.commeHier(s, date, 1000);
    const libres = a.jours[date].repas.filter((r) => r.source === 'libre');
    expect(libres.map((r) => r.titre).sort()).toEqual(['Pomme', 'Yaourt']);
    expect(new Set(libres.map((r) => r.id)).size).toBe(2);
    expect(a.jours[date].repas.some((r) => r.source === 'menu')).toBe(false);
    // deuxième appui : pas de doublon
    expect(S.commeHier(a, date, 2000).jours[date].repas).toHaveLength(2);
    // veille vide : rien
    expect(S.libresDeLaVeille(S.defaultSuivi(), date)).toEqual([]);
    expect(S.commeHier(S.defaultSuivi(), date)).toEqual(S.defaultSuivi());
  });
});

describe('export CSV', () => {
  test('séances et suivi, champs protégés', () => {
    let s = S.setPoids(S.defaultSuivi(), '2026-12-01', 80);
    s = S.addEau(s, '2026-12-01', 6);
    s = S.ajouterRepas(s, '2026-12-01', S.repasLibre({ titre: 'x', kcal: 700, now: 1 }));
    const log = [
      {
        date: '2026-12-02',
        name: 'Haut, "push"',
        startedAt: Date.UTC(2026, 11, 2, 10),
        endedAt: Date.UTC(2026, 11, 2, 10, 45),
        exercises: [
          {
            exId: 'a',
            sets: [
              { done: true, reps: 10, kg: 50 },
              { done: false, reps: 10, kg: 50 },
            ],
          },
        ],
      },
      { date: '2026-12-03', startedAt: 5, endedAt: 5 }, // séance jamais finie : ignorée
    ];
    const csv = S.exporterCsv(
      s,
      { log, muscu: { weights: [{ date: '2026-11-30', kg: 81 }] } },
      {
        seances: 'Séances',
        date: 'Date',
      }
    );
    const lignes = csv.split('\n');
    expect(lignes[0]).toBe('Séances');
    expect(lignes[1].startsWith('Date,')).toBe(true);
    expect(lignes[2]).toBe('2026-12-02,"Haut, ""push""",45,1,500');
    expect(csv).toContain('2026-11-30,81,,,,,');
    expect(csv).toContain('2026-12-01,80,6,,,700,');
    expect(csv).toContain('2026-12-02,,,,,,45');
    expect(() => S.exporterCsv(null, {}, {})).not.toThrow();
  });
});

describe('fin de l’abonnement : lecture seule signalée une fois', () => {
  const membres = [
    { id: 'moi', name: 'Léa', principal: true, age: 30 },
    { id: 'p2', name: 'Tom', age: 32 },
  ];
  const bundle = { suivies: ['p2'] };

  test('personne passée en lecture seule signalée, puis plus après « Compris »', () => {
    const etat = etatPersonnes(membres, bundle, 1);
    const r = lecturesASignaler(etat, []);
    expect(r.aSignaler).toEqual([{ id: 'p2', prenom: 'Tom' }]);
    expect(lecturesASignaler(etat, ['p2']).aSignaler).toEqual([]);
  });

  test('abonnement actif : rien ; redevenue modifiable : oubliée', () => {
    const etat = etatPersonnes(membres, bundle, 2);
    expect(lecturesASignaler(etat, ['p2'])).toEqual({ aSignaler: [], vus: [] });
    expect(lecturesASignaler(null, null)).toEqual({ aSignaler: [], vus: [] });
  });
});

describe('rappels Séance du jour et Pesée du matin', () => {
  const t = (k, o) => (o && o.heure ? `${k}:${o.heure}` : k);

  test('désactivés par défaut, valeurs corrompues remises au défaut', () => {
    const d = R.defaultReminders();
    expect(d.seance).toEqual({ on: false, avance: 60 });
    expect(d.pesee).toEqual({ on: false, hour: 7, minute: 30, weekday: null });
    expect(R.cleanReminders({ pesee: { on: true, hour: 30, minute: 'x' } }).pesee).toEqual({
      on: true,
      hour: 7,
      minute: 30,
      weekday: null,
    });
    expect(R.anyReminderOn({ pesee: { on: true } })).toBe(true);
  });

  test('séance du jour : non proposée sans jours d’entraînement, sans plantage', () => {
    expect(R.seanceReminderInfo(null)).toBeNull();
    expect(R.seanceReminderInfo({ trainDays: 3 })).toBeNull(); // fiche pas remplie
    expect(R.seanceReminderInfo({ ...FICHE, trainDays: 0 })).toBeNull();
    expect(R.seanceReminderInfo({ ...FICHE, trainWeekdays: [], trainDays: 0 })).toBeNull();
    const info = R.seanceReminderInfo({ ...FICHE, trainHour: 18, trainWeekdays: [0, 2, 4] });
    expect(info).toEqual({ weekdays: [0, 2, 4], hour: 17, minute: 0, seanceHour: 18 });
    const out = R.buildReminderSchedule({
      reminders: { seance: { on: true } },
      t,
      muscu: { ...FICHE, trainDays: 0 },
    });
    expect(out).toEqual([]);
  });

  test('calendrier : une séance par jour d’entraînement, pesée tous les jours', () => {
    const out = R.buildReminderSchedule({
      reminders: { seance: { on: true }, pesee: { on: true, hour: 6, minute: 45 } },
      t,
      muscu: { ...FICHE, trainHour: 7, trainWeekdays: [0, 3] },
    });
    expect(out.map((x) => x.identifier)).toEqual([
      'menus-rappel-seance-0',
      'menus-rappel-seance-3',
      R.REMINDER_PESEE_ID,
    ]);
    expect(out[0].trigger).toEqual({ type: 'weekly', weekday: 2, hour: 6, minute: 0 });
    expect(out[0].content.body).toBe('reminders.seanceBody:07:00');
    expect(out[2].trigger).toEqual({ type: 'daily', hour: 6, minute: 45 });
    expect(R.reminderTarget(out[2].content.data).target).toBe('today');
  });
});

describe('pesée en attente jamais reportée sur un autre jour', () => {
  test('brouillon du jour affiché : en attente', () => {
    expect(S.peseeEnAttente('2026-12-12', '2026-12-12', 72.4)).toEqual({
      date: '2026-12-12',
      kg: 72.4,
    });
  });
  test('brouillon vide : rien en attente', () => {
    expect(S.peseeEnAttente('2026-12-12', '2026-12-12', null)).toBeNull();
  });
  test('pesée modifiée, jour changé avant 1,5 s, puis sortie : rien écrit sur le nouveau jour', () => {
    // Suite des rendus de l'écran : chaque rendu repart de la date du rendu précédent.
    let dateAvant = '2026-12-12';
    let attente = null;
    const rendu = (date, kg) => {
      attente = S.peseeEnAttente(dateAvant, date, kg);
      dateAvant = date;
    };
    rendu('2026-12-12', 72.4); // pesée ajustée
    expect(attente).toEqual({ date: '2026-12-12', kg: 72.4 });
    attente = null; // changerJour enregistre la pesée du 12 puis change de jour
    rendu('2026-12-11', 72.4); // même rendu : ancien brouillon, nouvelle date
    expect(attente).toBeNull();
    rendu('2026-12-11', null); // brouillon remis à zéro
    expect(attente).toBeNull(); // sortie de l'écran : rien à écrire
  });
});
