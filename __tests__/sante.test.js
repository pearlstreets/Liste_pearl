// Santé connectée (services/sante.js) : module natif simulé présent, absent, refus.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  multiRemove: jest.fn(async (ks) => ks.forEach((k) => mockStore.delete(k))),
}));

const VIDE = { pas: null, sommeilH: null, poidsKg: null, kcalActives: null };
const D = (y, m, j, h = 0, mi = 0) => new Date(y, m - 1, j, h, mi);

function charger({ os, hk, hc, hkAbsent, hcAbsent }) {
  jest.resetModules();
  jest.doMock('react-native', () => ({ Platform: { OS: os } }));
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
  queryStatisticsForQuantity: jest.fn(async (id) => ({
    sumQuantity: { quantity: id.includes('StepCount') ? 8234.4 : 412.6 },
  })),
  queryQuantitySamples: jest.fn(async () => [{ quantity: 71.34, endDate: D(2026, 12, 10, 7) }]),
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
  aggregateRecord: jest.fn(async ({ recordType }) =>
    recordType === 'Steps'
      ? { COUNT_TOTAL: 5000 }
      : { ACTIVE_CALORIES_TOTAL: { inKilocalories: 300 } }
  ),
  readRecords: jest.fn(async (type) =>
    type === 'Weight'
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
    expect(r).toEqual({ pas: 8234, sommeilH: 7.5, poidsKg: 71.3, kcalActives: 413 });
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
      hk: hkSimule({ queryStatisticsForQuantity: boom, queryQuantitySamples: boom, queryCategorySamples: boom }),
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

describe('Android, Health Connect', () => {
  test('lireJour', async () => {
    const S = charger({ os: 'android', hc: hcSimule(), hkAbsent: true });
    expect(S.sourceSante()).toBe('android');
    expect(await S.lireJour('2026-12-10')).toEqual({ pas: 5000, sommeilH: 7.5, poidsKg: 79.6, kcalActives: 300 });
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
    expect(c['2026-12-10']).toEqual({ pas: 5000, sommeilH: 7.5, poidsKg: 79.6, kcalActives: 300 });
    expect(Object.keys(c).length).toBe(14); // le sommeil de la nuit est compté pour le jour du réveil
    expect(vus.length).toBe(1);
    expect((await S.lireCache())['2026-12-10'].pas).toBe(5000);
    await S.deconnecter();
    expect(await S.lireCache()).toEqual({});
  });
});

describe('utilitaires', () => {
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
    ).toEqual({ '2026-12-10': { pas: 1000, sommeilH: 16, poidsKg: null, kcalActives: null } });
  });
});
