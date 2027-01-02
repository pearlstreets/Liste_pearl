// Série de jours (lib/serieJours.js) : règles pures, dates locales, données abîmées.
import {
  appliquerCoches, bilanSemaine, calculerSerie, dateLocale, decaler, estDate, joursActifs, lundiDe, nettoyerJournal,
  resumer, septDerniersJours, JOURNAL_JOURS,
} from '../lib/serieJours';

const J = '2027-01-06'; // mercredi
const actifs = (...reculs) => Object.fromEntries(reculs.map((i) => [decaler(J, -i), { courses: 1, cuisine: 0, sport: 0 }]));

describe('dates', () => {
  test('jour local de part et d\'autre de minuit', () => {
    expect(dateLocale(new Date(2027, 0, 6, 23, 59, 59))).toBe('2027-01-06');
    expect(dateLocale(new Date(2027, 0, 7, 0, 0, 0))).toBe('2027-01-07');
    expect(dateLocale(new Date(2027, 0, 6, 12).getTime())).toBe('2027-01-06');
    expect(dateLocale(NaN)).toBe(null);
  });
  test('changements d\'heure, d\'année et 29 février', () => {
    expect(decaler('2027-03-29', -1)).toBe('2027-03-28');
    expect(decaler('2027-03-28', -1)).toBe('2027-03-27');
    expect(decaler('2026-10-26', -1)).toBe('2026-10-25');
    expect(decaler('2026-12-31', 1)).toBe('2027-01-01');
    expect(decaler('2028-03-01', -1)).toBe('2028-02-29');
  });
  test('lundi de la semaine et dates invalides', () => {
    expect(lundiDe('2027-01-04')).toBe('2027-01-04');
    expect(lundiDe('2027-01-10')).toBe('2027-01-04');
    expect(estDate('2027-02-31')).toBe(false);
    expect(estDate('2027-13-01')).toBe(false);
    expect(estDate(null)).toBe(false);
  });
});

describe('calculerSerie', () => {
  test('jours d\'affilée, aujourd\'hui compris', () => {
    expect(calculerSerie(actifs(0, 1, 2), J)).toBe(3);
    expect(calculerSerie({}, J)).toBe(0);
    expect(calculerSerie(null, J)).toBe(0);
  });
  test('aujourd\'hui pas encore fait : la série tient', () => {
    expect(calculerSerie(actifs(1, 2, 3), J)).toBe(3);
  });
  test('un jour de repos toléré, sans s\'ajouter au nombre', () => {
    expect(calculerSerie(actifs(0, 1, 3, 4), J)).toBe(4);
    // Repos hier, rien encore aujourd'hui : la série tient jusqu'à minuit, puis s'arrête.
    expect(calculerSerie(actifs(2, 3), J)).toBe(2);
    expect(calculerSerie(actifs(2, 3), decaler(J, 1))).toBe(0);
  });
  test('deux repos en moins de 7 jours : la série s\'arrête au second', () => {
    expect(calculerSerie(actifs(0, 2, 4), J)).toBe(2);
    expect(calculerSerie(actifs(0, 3), J)).toBe(1);
    // Repos à 1 et à 7 jours : 6 jours d'écart, refusé. À 1 et à 8 : accepté.
    expect(calculerSerie(actifs(0, 2, 3, 4, 5, 6, 8, 9), J)).toBe(6);
    expect(calculerSerie(actifs(0, 2, 3, 4, 5, 6, 7, 9), J)).toBe(8);
  });
  test('passage à l\'heure d\'été : aucun jour sauté ni doublé', () => {
    const jours = Object.fromEntries(['2027-03-26', '2027-03-27', '2027-03-28', '2027-03-29'].map((d) => [d, { courses: 1 }]));
    expect(calculerSerie(jours, '2027-03-29')).toBe(4);
  });
});

describe('journal des courses', () => {
  test('ajouts, retraits au bon jour, jamais sous zéro', () => {
    let j = appliquerCoches(null, [{ date: J, n: 1 }, { date: J, n: 2 }], J);
    expect(j.jours).toEqual({ [J]: 3 });
    j = appliquerCoches(j, [{ date: decaler(J, -1), n: 2 }, { date: J, n: -3 }], J);
    expect(j.jours).toEqual({ [decaler(J, -1)]: 2 });
    expect(appliquerCoches(j, [{ date: J, n: -5 }], J).jours).toEqual({ [decaler(J, -1)]: 2 });
  });
  test('borné à 90 jours', () => {
    const plein = { jours: {} };
    for (let i = 0; i < 200; i++) plein.jours[decaler(J, -i)] = 1;
    const dates = Object.keys(nettoyerJournal(plein, J).jours);
    expect(dates.length).toBe(JOURNAL_JOURS);
    expect(dates).toContain(J);
  });
  test('valeurs abîmées tolérées', () => {
    for (const brut of [null, 'x', 3, [], { jours: [] }, { jours: null }]) expect(nettoyerJournal(brut, J)).toEqual({ v: 1, jours: {} });
    expect(nettoyerJournal({ jours: { zz: 3, [J]: '2', '2027-01-05': 'abc', '2027-01-04': -1 } }, J).jours).toEqual({ [J]: 2 });
    expect(appliquerCoches('x', [null, { date: 'x', n: 1 }, { date: J, n: NaN }], J).jours).toEqual({});
  });
});

describe('ce qui compte', () => {
  const suivi = { jours: {
    [J]: { repas: [{ source: 'menu', mange: true }, { source: 'libre', mange: true }, { source: 'menu', mange: false }, { source: 'libre', recetteId: 'r1' }] },
    '2027-01-05': { seance: { faite: true, minutes: 30 } },
    '2027-01-04': { seance: { faite: false } },
    '2027-01-09': { repas: [{ source: 'menu' }] },
  } };
  const seances = [
    { date: '2027-01-05', startedAt: 1, endedAt: 2 },
    { date: '2027-01-04', startedAt: 5, endedAt: null },
    null, { date: 'zz', startedAt: 1, endedAt: 2 },
  ];
  test('repas faits maison, séances terminées, rien à venir, séance jamais comptée deux fois', () => {
    expect(joursActifs({ suivi, seances, journal: { jours: { [J]: 4 } } }, J)).toEqual({
      [J]: { courses: 4, cuisine: 2, sport: 0 },
      '2027-01-05': { courses: 0, cuisine: 0, sport: 1 },
    });
  });
  test('données abîmées : aucun jour, aucune erreur', () => {
    for (const d of [undefined, {}, { suivi: 'x', seances: 'x', journal: 'x' }, { suivi: { jours: { [J]: null } }, seances: [3] }, { suivi: { jours: { [J]: { repas: 'x' } } } }])
      expect(joursActifs(d, J)).toEqual({});
  });
  test('7 derniers jours dans l\'ordre', () => {
    const l = septDerniersJours(actifs(0, 6, 7), J);
    expect(l.map((x) => x.date)).toEqual([6, 5, 4, 3, 2, 1, 0].map((i) => decaler(J, -i)));
    expect(l.map((x) => x.courses)).toEqual([1, 0, 0, 0, 0, 0, 1]);
    expect(l[6].aujourdhui).toBe(true);
  });
});

describe('bilan de la semaine', () => {
  const jours = {
    '2027-01-03': { courses: 5, cuisine: 1, sport: 1 }, // dimanche
    '2026-12-28': { courses: 2, cuisine: 0, sport: 0 }, // lundi d'avant
    '2026-12-27': { courses: 50, cuisine: 50, sport: 50 },
    '2027-01-04': { courses: 1, cuisine: 2, sport: 0 },
  };
  test('lundi et mardi : la semaine passée terminée', () => {
    const passee = { passee: true, courses: 7, cuisine: 1, sport: 1 };
    expect(bilanSemaine(jours, '2027-01-04')).toEqual(passee);
    expect(bilanSemaine(jours, '2027-01-05')).toEqual(passee);
  });
  test('dès mercredi et jusqu\'au dimanche : la semaine en cours', () => {
    const enCours = { passee: false, courses: 1, cuisine: 2, sport: 0 };
    expect(bilanSemaine(jours, '2027-01-06')).toEqual(enCours);
    expect(bilanSemaine(jours, '2027-01-10')).toEqual(enCours);
  });
  test('résumé complet sans aucune donnée', () => {
    expect(resumer(undefined, J)).toMatchObject({ date: J, serie: 0, bilan: { courses: 0, cuisine: 0, sport: 0 } });
  });
});
