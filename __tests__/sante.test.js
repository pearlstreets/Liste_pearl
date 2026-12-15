// Santé connectée (services/sante.js) : module natif simulé présent, absent, refus.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  multiRemove: jest.fn(async (ks) => ks.forEach((k) => mockStore.delete(k))),
}));

const NOUVEAUX_VIDES = { fcRepos: null, seances: null, masseGrasse: null, distanceKm: null, eauMl: null };
const VIDE = { pas: null, sommeilH: null, poidsKg: null, kcalActives: null, ...NOUVEAUX_VIDES };
const D = (y, m, j, h = 0, mi = 0) => new Date(y, m - 1, j, h, mi);

function charger({ os, hk, hc, hkAbsent, hcAbsent, version = 34 }) {
  jest.resetModules();
  jest.doMock('react-native', () => ({ Platform: { OS: os, Version: version } }));
  if (hkAbsent)
    jest.doMock('@kingstinct/react-native-healthkit', () => {
      throw new Error('module natif absent');
    });
  else jest.doMock('@kingstinct/react-native-healthkit', () => hk || {});
  if (hcAbsent)
    jest.doMock('react-native-health-connect', () => {
      throw new Error('module natif absent');
    });
  else jest.doMock('react-native-health-connect', () => hc || {});
  return require('../services/sante');
}

const hkSimule = (over = {}) => ({
  isHealthDataAvailableAsync: jest.fn(async () => true),
  requestAuthorization: jest.fn(async () => true),
  queryStatisticsForQuantity: jest.fn(async (id) =>
    id.includes('RestingHeartRate')
      ? { averageQuantity: { quantity: 58.4 } }
      : {
          sumQuantity: {
            quantity: id.includes('StepCount')
              ? 8234.4
              : id.includes('Distance')
                ? 6.237
                : id.includes('Water')
                  ? 1500
                  : 412.6,
          },
        }
  ),
  queryQuantitySamples: jest.fn(async (id) =>
    id.includes('BodyFat')
      ? [{ quantity: 0.224, endDate: D(2026, 12, 10, 7) }]
      : [{ quantity: 71.34, endDate: D(2026, 12, 10, 7) }]
  ),
  queryWorkoutSamples: jest.fn(async () => [
    // course de 30 min vue par la montre et par une autre app (recouvrement), puis 20 min de vélo
    { startDate: D(2026, 12, 10, 7), endDate: D(2026, 12, 10, 7, 30), duration: { quantity: 1800, unit: 's' }, totalEnergyBurned: { quantity: 250, unit: 'kcal' }, workoutActivityType: 37 },
    { startDate: D(2026, 12, 10, 7, 5), endDate: D(2026, 12, 10, 7, 30), duration: { quantity: 1500, unit: 's' }, totalEnergyBurned: { quantity: 230, unit: 'kcal' }, workoutActivityType: 37 },
    { startDate: D(2026, 12, 10, 18), endDate: D(2026, 12, 10, 18, 20), duration: { quantity: 1200, unit: 's' }, workoutActivityType: 13 },
    // commencée la veille au soir : reste sur la veille
    { startDate: D(2026, 12, 9, 23, 30), endDate: D(2026, 12, 10, 0, 10), duration: { quantity: 2400, unit: 's' }, workoutActivityType: 52 },
  ]),
  queryCategorySamples: jest.fn(async () => [
    // deux sources qui se recouvrent : 23h-6h30 et 0h-4h, plus une phase « éveillé » ignorée
    { value: 1, startDate: D(2026, 12, 9, 23), endDate: D(2026, 12, 10, 6, 30) },
    { value: 3, startDate: D(2026, 12, 10, 0), endDate: D(2026, 12, 10, 4) },
    { value: 2, startDate: D(2026, 12, 10, 6, 30), endDate: D(2026, 12, 10, 7, 30) },
  ]),
  ...over,
});

const hcSimule = (over = {}) => ({
  SdkAvailabilityStatus: { SDK_AVAILABLE: 3 },
  getSdkStatus: jest.fn(async () => 3),
  initialize: jest.fn(async () => true),
  requestPermission: jest.fn(async (l) => l),
  aggregateRecord: jest.fn(async ({ recordType, timeRangeFilter }) => {
    if (recordType === 'Steps') return { COUNT_TOTAL: 5000 };
    if (recordType === 'RestingHeartRate') return { BPM_AVG: 61.2 };
    if (recordType === 'Distance') return { DISTANCE: { inKilometers: 4.5 } };
    if (recordType === 'Hydration') return { VOLUME_TOTAL: { inMilliliters: 750 } };
    // calories d'une séance (fenêtre de moins d'un jour) ou de la journée entière
    const duree = Date.parse(timeRangeFilter.endTime) - Date.parse(timeRangeFilter.startTime);
    return { ACTIVE_CALORIES_TOTAL: { inKilocalories: duree < 86400000 / 2 ? 180 : 300 } };
  }),
  readRecords: jest.fn(async (type) =>
    type === 'BodyFat'
      ? {
          records: [
            { time: D(2026, 12, 10, 6).toISOString(), percentage: 25.1 },
            { time: D(2026, 12, 10, 7).toISOString(), percentage: 24.8 },
          ],
        }
      : type === 'ExerciseSession'
        ? {
            records: [
              { startTime: D(2026, 12, 10, 12).toISOString(), endTime: D(2026, 12, 10, 12, 45).toISOString(), exerciseType: 56 },
            ],
          }
        : type === 'Weight'
      ? {
          records: [
            { time: D(2026, 12, 10, 6).toISOString(), weight: { inKilograms: 80 } },
            { time: D(2026, 12, 10, 20).toISOString(), weight: { inKilograms: 79.6 } },
          ],
        }
      : {
          records: [
            { startTime: D(2026, 12, 9, 23).toISOString(), endTime: D(2026, 12, 10, 6, 30).toISOString() },
          ],
        }
  ),
  ...over,
});

beforeEach(() => mockStore.clear());

describe('iOS, module présent', () => {
  test('lireJour : pas, calories, poids, sommeil (union des sources)', async () => {
    const S = charger({ os: 'ios', hk: hkSimule(), hcAbsent: true });
    expect(S.moduleNatifPresent()).toBe(true);
    expect(await S.estDisponible()).toBe(true);
    const r = await S.lireJour('2026-12-10');
    expect(r).toEqual({
      pas: 8234,
      sommeilH: 7.5,
      poidsKg: 71.3,
      kcalActives: 413,
      fcRepos: 58,
      seances: { nombre: 2, minutes: 50, kcal: 250 },
      masseGrasse: 22.4,
      distanceKm: 6.24,
      eauMl: 1500,
    });
  });

  test('demanderAcces accordé : connecté et mémorisé', async () => {
    const hk = hkSimule();
    const S = charger({ os: 'ios', hk, hcAbsent: true });
    expect(await S.estConnecte()).toBe(false);
    expect(await S.demanderAcces()).toEqual({ ok: true, raison: null });
    expect(hk.requestAuthorization).toHaveBeenCalledWith(
      expect.objectContaining({ toRead: expect.any(Array) })
    );
    expect(await S.estConnecte()).toBe(true);
  });

  test('refus : ok faux, rien de mémorisé', async () => {
    const S = charger({ os: 'ios', hk: hkSimule({ requestAuthorization: jest.fn(async () => false) }), hcAbsent: true });
    expect(await S.demanderAcces()).toEqual({ ok: false, raison: 'refus' });
    expect(await S.estConnecte()).toBe(false);
  });

  test('une lecture qui échoue donne null sans exception', async () => {
    const boom = jest.fn(async () => {
      throw new Error('refusé');
    });
    const S = charger({
      os: 'ios',
      hk: hkSimule({
        queryStatisticsForQuantity: boom,
        queryQuantitySamples: boom,
        queryCategorySamples: boom,
        queryWorkoutSamples: boom,
      }),
      hcAbsent: true,
    });
    expect(await S.lireJour('2026-12-10')).toEqual(VIDE);
    expect(await S.dernierPoids()).toBe(null);
  });

  test('date invalide et période', async () => {
    const S = charger({ os: 'ios', hk: hkSimule(), hcAbsent: true });
    expect(await S.lireJour('pas une date')).toEqual(VIDE);
    expect(await S.lireJour('2026-02-31')).toEqual(VIDE);
    const p = await S.lirePeriode('2026-12-09', '2026-12-11');
    expect(Object.keys(p)).toEqual(['2026-12-09', '2026-12-10', '2026-12-11']);
    expect(await S.lirePeriode('2026-12-11', '2026-12-09')).toEqual({});
  });

  test('valeurs aberrantes écartées', async () => {
    const S = charger({
      os: 'ios',
      hk: hkSimule({
        queryStatisticsForQuantity: jest.fn(async () => ({ sumQuantity: { quantity: 9e9 } })),
        queryQuantitySamples: jest.fn(async () => [{ quantity: 5 }]),
        queryCategorySamples: jest.fn(async () => []),
      }),
      hcAbsent: true,
    });
    const r = await S.lireJour('2026-12-10');
    expect(r.pas).toBe(100000);
    expect(r.kcalActives).toBe(5000);
    expect(r.poidsKg).toBe(null);
    expect(r.sommeilH).toBe(null);
  });
});

describe('module natif absent (ancien binaire)', () => {
  test.each(['ios', 'android'])('%s : tout répond « non disponible » sans planter', async (os) => {
    const S = charger({ os, hkAbsent: true, hcAbsent: true });
    expect(S.moduleNatifPresent()).toBe(false);
    expect(S.sourceSante()).toBe(null);
    expect(await S.estDisponible()).toBe(false);
    expect(await S.demanderAcces()).toEqual({ ok: false, raison: 'indisponible' });
    expect(await S.lireJour('2026-12-10')).toEqual(VIDE);
    expect(await S.lirePeriode('2026-12-09', '2026-12-10')).toEqual({
      '2026-12-09': VIDE,
      '2026-12-10': VIDE,
    });
    expect(await S.dernierPoids()).toBe(null);
    expect(await S.estConnecte()).toBe(false);
    expect(await S.lireCache()).toEqual({});
    expect(await S.synchroniser({ force: true })).toEqual({});
  });

  test('plateforme web : rien', async () => {
    const S = charger({ os: 'web', hkAbsent: true, hcAbsent: true });
    expect(await S.estDisponible()).toBe(false);
  });
});

// Health Connect ne lit ni les pas ni la fréquence cardiaque au repos (refus Google Play du 15/12/2026).
const ANDROID_NOUVEAUX = {
  fcRepos: null,
  seances: { nombre: 1, minutes: 45, kcal: 180 },
  masseGrasse: 24.8,
  distanceKm: 4.5,
  eauMl: 750,
};

describe('Android, Health Connect', () => {
  test('lireJour', async () => {
    const S = charger({ os: 'android', hc: hcSimule(), hkAbsent: true });
    expect(S.sourceSante()).toBe('android');
    expect(await S.lireJour('2026-12-10')).toEqual({
      pas: null,
      sommeilH: 7.5,
      poidsKg: 79.6,
      kcalActives: 300,
      ...ANDROID_NOUVEAUX,
    });
    expect(await S.dernierPoids(D(2026, 12, 12))).toEqual({ poidsKg: 79.6, date: '2026-12-10' });
  });

  test('Health Connect indisponible ou mise à jour requise', async () => {
    const S = charger({ os: 'android', hc: hcSimule({ getSdkStatus: jest.fn(async () => 2) }), hkAbsent: true });
    expect(await S.estDisponible()).toBe(false);
    expect(await S.demanderAcces()).toEqual({ ok: false, raison: 'indisponible' });
    expect(await S.lireJour('2026-12-10')).toEqual(VIDE);
  });

  test('refus : aucune permission accordée', async () => {
    const S = charger({ os: 'android', hc: hcSimule({ requestPermission: jest.fn(async () => []) }), hkAbsent: true });
    expect(await S.demanderAcces()).toEqual({ ok: false, raison: 'refus' });
    expect(await S.estConnecte()).toBe(false);
  });

  test('synchroniser : garde les valeurs, déconnecter les efface', async () => {
    const S = charger({ os: 'android', hc: hcSimule(), hkAbsent: true });
    expect(await S.synchroniser({ force: true, now: D(2026, 12, 10, 12) })).toEqual({});
    await S.demanderAcces();
    const vus = [];
    S.ecouterSante((v) => vus.push(v));
    const c = await S.synchroniser({ force: true, now: D(2026, 12, 10, 12) });
    expect(c['2026-12-10']).toEqual({ pas: null, sommeilH: 7.5, poidsKg: 79.6, kcalActives: 300, ...ANDROID_NOUVEAUX });
    expect(Object.keys(c).length).toBe(14); // le sommeil de la nuit est compté pour le jour du réveil
    expect(vus.length).toBe(1);
    expect((await S.lireCache())['2026-12-10'].poidsKg).toBe(79.6);
    await S.deconnecter();
    expect(await S.lireCache()).toEqual({});
  });
});

describe('Android 7 (API 24 et 25) et lectures en échec', () => {
  test('Android 7 : Health Connect jamais chargé, rien de disponible', async () => {
    const hc = hcSimule();
    const S = charger({ os: 'android', hc, hkAbsent: true, version: 25 });
    expect(S.moduleNatifPresent()).toBe(false);
    expect(S.sourceSante()).toBe(null);
    expect(await S.estDisponible()).toBe(false);
    expect(await S.demanderAcces()).toEqual({ ok: false, raison: 'indisponible' });
    expect(hc.getSdkStatus).not.toHaveBeenCalled();
  });

  test('synchroniser : une relecture en échec garde les valeurs déjà lues', async () => {
    const hc = hcSimule();
    const S = charger({ os: 'android', hc, hkAbsent: true });
    await S.demanderAcces();
    const c = await S.synchroniser({ force: true, now: D(2026, 12, 10, 12) });
    expect(c['2026-12-10'].poidsKg).toBe(79.6);
    // Accès momentanément refusé : chaque lecture lève une erreur.
    hc.aggregateRecord.mockImplementation(async () => {
      throw new Error('verrouillé');
    });
    hc.readRecords.mockImplementation(async () => {
      throw new Error('verrouillé');
    });
    const c2 = await S.synchroniser({ force: true, now: D(2026, 12, 10, 12) });
    expect(c2['2026-12-10']).toEqual(c['2026-12-10']);
    // Service indisponible : rien n'est effacé non plus.
    hc.getSdkStatus.mockImplementation(async () => 2);
    const c3 = await S.synchroniser({ force: true, now: D(2026, 12, 10, 12) });
    expect(c3).toEqual(c);
  });

  test('fusionnerLectures : champ en échec gardé, champ lu vide confirmé', () => {
    const S = charger({ os: 'ios', hkAbsent: true, hcAbsent: true });
    const avant = { '2026-12-10': { ...VIDE, pas: 4000, poidsKg: 80 }, '2026-12-09': { ...VIDE, pas: 10 } };
    const lus = {
      '2026-12-10': { lu: true, echecs: new Set(['poidsKg']), valeurs: { ...VIDE, pas: 5000 } },
      '2026-12-09': { lu: true, echecs: new Set(), valeurs: { ...VIDE } },
      '2026-12-08': { lu: false, echecs: new Set(), valeurs: { ...VIDE } },
    };
    expect(S.fusionnerLectures(avant, lus)).toEqual({ '2026-12-10': { ...VIDE, pas: 5000, poidsKg: 80 } });
  });
});

describe('utilitaires', () => {
  test('regrouperSeances : recouvrements comptés une fois, kcal du plus grand', () => {
    const S = charger({ os: 'ios', hkAbsent: true, hcAbsent: true });
    const m = 60000;
    expect(
      S.regrouperSeances([
        { debut: 0, fin: 30 * m, kcal: 250 },
        { debut: 10 * m, fin: 40 * m, kcal: 300 },
        { debut: 60 * m, fin: 80 * m },
        { debut: 90 * m, fin: 90 * m }, // durée nulle ignorée
        null,
      ])
    ).toEqual({ nombre: 2, minutes: 60, kcal: 300 });
    expect(S.regrouperSeances([])).toBe(null);
    expect(S.regrouperSeances(null)).toBe(null);
    // séances qui se touchent sans se recouvrir : deux séances
    expect(S.regrouperSeances([{ debut: 0, fin: 10 * m }, { debut: 10 * m, fin: 20 * m }])).toEqual({
      nombre: 2,
      minutes: 20,
      kcal: 0,
    });
  });
  test('seancesParJour : rangées par jour de début', () => {
    const S = charger({ os: 'ios', hkAbsent: true, hcAbsent: true });
    const t = (j, h, mi = 0) => D(2026, 12, j, h, mi).getTime();
    expect(
      S.seancesParJour([
        { debut: t(9, 23, 30), fin: t(10, 0, 30), kcal: 100 },
        { debut: t(10, 7), fin: t(10, 7, 45), kcal: 200 },
        { debut: t(10, 18), fin: t(10, 18, 15) },
        { debut: NaN, fin: 5 },
      ])
    ).toEqual({
      '2026-12-09': { nombre: 1, minutes: 60, kcal: 100 },
      '2026-12-10': { nombre: 2, minutes: 60, kcal: 200 },
    });
  });
  test('nettoyerJours : nouvelles données bornées, anciennes valeurs gardées sans elles', () => {
    const S = charger({ os: 'ios', hkAbsent: true, hcAbsent: true });
    expect(
      S.nettoyerJours({
        '2026-12-08': { pas: 3000 }, // cache d'une version précédente
        '2026-12-09': { fcRepos: 300, masseGrasse: 90, distanceKm: 0, eauMl: -2, seances: { nombre: 0, minutes: 30 } },
        '2026-12-10': {
          fcRepos: 59.6,
          masseGrasse: 0.183,
          distanceKm: 512,
          eauMl: 25000,
          seances: { nombre: 2.2, minutes: 44.6, kcal: 'x' },
        },
      })
    ).toEqual({
      '2026-12-08': { pas: 3000, sommeilH: null, poidsKg: null, kcalActives: null, ...NOUVEAUX_VIDES },
      '2026-12-10': {
        pas: null,
        sommeilH: null,
        poidsKg: null,
        kcalActives: null,
        fcRepos: 60,
        masseGrasse: 18.3,
        distanceKm: 200,
        eauMl: 10000,
        seances: { nombre: 2, minutes: 45, kcal: 0 },
      },
    });
  });
  test('demande d’accès : tous les types en une fois', async () => {
    const hk = hkSimule();
    const S = charger({ os: 'ios', hk, hcAbsent: true });
    await S.demanderAcces();
    expect(hk.requestAuthorization.mock.calls[0][0].toRead).toEqual(
      expect.arrayContaining([
        'HKQuantityTypeIdentifierRestingHeartRate',
        'HKWorkoutTypeIdentifier',
        'HKQuantityTypeIdentifierBodyFatPercentage',
        'HKQuantityTypeIdentifierDistanceWalkingRunning',
        'HKQuantityTypeIdentifierDietaryWater',
      ])
    );
    const hc = hcSimule();
    const A = charger({ os: 'android', hc, hkAbsent: true });
    await A.demanderAcces();
    expect(hc.requestPermission.mock.calls[0][0].map((p) => p.recordType)).toEqual(
      expect.arrayContaining(['SleepSession', 'ExerciseSession', 'BodyFat', 'Distance', 'Hydration'])
    );
    expect(hc.requestPermission.mock.calls[0][0].map((p) => p.recordType)).not.toEqual(
      expect.arrayContaining(['Steps'])
    );
    expect(hc.requestPermission.mock.calls[0][0].map((p) => p.recordType)).not.toEqual(
      expect.arrayContaining(['RestingHeartRate'])
    );
  });
  test('dureeUnionHeures', () => {
    const S = charger({ os: 'ios', hkAbsent: true, hcAbsent: true });
    const h = 3600000;
    expect(S.dureeUnionHeures([[0, 2 * h], [h, 3 * h], [5 * h, 6 * h]])).toBe(4);
    expect(S.dureeUnionHeures([[5, 1], [NaN, 3], null])).toBe(0);
    expect(S.dureeUnionHeures(null)).toBe(0);
  });
  test('nettoyerJours écarte les jours vides et les clés invalides', () => {
    const S = charger({ os: 'ios', hkAbsent: true, hcAbsent: true });
    expect(
      S.nettoyerJours({
        '2026-12-10': { pas: 1000.4, sommeilH: 30, poidsKg: 10 },
        '2026-12-09': { pas: 0 },
        demain: { pas: 5 },
      })
    ).toEqual({ '2026-12-10': { pas: 1000, sommeilH: 16, poidsKg: null, kcalActives: null, ...NOUVEAUX_VIDES } });
  });
});
