// Demande d'avis aux moments forts : commande livrée, 7 jours de série réussie ; 120 jours entre deux
// demandes, jamais pendant un paiement (lib/menus/avisStoreRegle.js, services/avisStore.js).
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
}));
// Chargé par services/muscuFetes.js (jour de la dernière fête Muscu), inutile ici.
jest.mock('../services/partageMenus', () => ({ claimProposal: async () => true }));
jest.mock('../lib/menus/storage', () => ({
  loadHistory: jest.fn(async () => []),
  loadMuscuLog: jest.fn(async () => []),
  loadPlan: jest.fn(async () => null),
}));

const JOUR = 86400000;
const { doitDemanderAvisMoment, SERIE_MIN_AVIS } = require('../lib/menus/avisStoreRegle');

describe('règle des moments forts', () => {
  const now = Date.UTC(2026, 11, 13);
  const base = { lancements: 3, dernier: 0, now };
  test('commande livrée et série de 7 jours', () => {
    expect(SERIE_MIN_AVIS).toBe(7);
    expect(doitDemanderAvisMoment({ ...base, moment: 'commandeLivree' })).toBe(true);
    expect(doitDemanderAvisMoment({ ...base, moment: 'serie', serie: 7 })).toBe(true);
    expect(doitDemanderAvisMoment({ ...base, moment: 'serie', serie: 6 })).toBe(false);
    expect(doitDemanderAvisMoment({ ...base, moment: 'autre' })).toBe(false);
  });
  test('jamais pendant un paiement, ni au premier lancement', () => {
    expect(doitDemanderAvisMoment({ ...base, moment: 'commandeLivree', paiementEnCours: true })).toBe(false);
    expect(doitDemanderAvisMoment({ ...base, lancements: 1, moment: 'commandeLivree' })).toBe(false);
  });
  test('120 jours au moins entre deux demandes', () => {
    const m = { ...base, moment: 'commandeLivree' };
    expect(doitDemanderAvisMoment({ ...m, dernier: now - 119 * JOUR })).toBe(false);
    expect(doitDemanderAvisMoment({ ...m, dernier: now - 120 * JOUR })).toBe(true);
    expect(doitDemanderAvisMoment({ ...m, dernier: now + JOUR })).toBe(false);
    expect(doitDemanderAvisMoment()).toBe(false);
  });
});

describe('service : demanderAvisApresMoment', () => {
  let S;
  function charger(present = true) {
    jest.resetModules();
    S = { isAvailableAsync: jest.fn(async () => true), requestReview: jest.fn(async () => {}) };
    if (present) jest.doMock('expo-store-review', () => S);
    else
      jest.doMock('expo-store-review', () => {
        throw new Error('absent');
      });
    return require('../services/avisStore');
  }
  beforeEach(() => mockStore.clear());

  test('demandée une fois, puis plus avant 120 jours (délai commun)', async () => {
    const A = charger();
    mockStore.set(A.CLE_AVIS, JSON.stringify({ lancements: 4, dernier: 0 }));
    const now = Date.UTC(2026, 11, 13);
    expect(await A.demanderAvisApresMoment({ moment: 'commandeLivree', now })).toBe(true);
    expect(S.requestReview).toHaveBeenCalledTimes(1);
    expect(await A.demanderAvisApresMoment({ moment: 'serie', serie: 9, now: now + 10 * JOUR })).toBe(false);
    expect(await A.demanderAvisSiOpportun({ semaines: 9, seances: 9, now: now + 10 * JOUR })).toBe(false);
    expect(await A.demanderAvisApresMoment({ moment: 'serie', serie: 9, now: now + 121 * JOUR })).toBe(true);
  });

  test('pendant un paiement (panier ou pourboire) : rien', async () => {
    const A = charger();
    mockStore.set(A.CLE_AVIS, JSON.stringify({ lancements: 4, dernier: 0 }));
    A.signalerPaiement('panier', true);
    A.signalerPaiement('pourboire', true);
    expect(await A.demanderAvisApresMoment({ moment: 'commandeLivree' })).toBe(false);
    A.signalerPaiement('panier', false);
    expect(A.paiementActif()).toBe(true);
    expect(await A.demanderAvisApresMoment({ moment: 'commandeLivree' })).toBe(false);
    A.signalerPaiement('pourboire', false);
    expect(await A.demanderAvisApresMoment({ moment: 'commandeLivree' })).toBe(true);
    expect(S.requestReview).toHaveBeenCalledTimes(1);
  });

  test('jamais le jour d’une fête (courses terminées), même après relance ; un autre jour : oui', async () => {
    const A = charger();
    mockStore.set(A.CLE_AVIS, JSON.stringify({ lancements: 4, dernier: 0 }));
    const now = new Date(2026, 11, 13, 10).getTime();
    A.noterFete(now);
    expect(await A.demanderAvisSiOpportun({ semaines: 9, seances: 9, now: now + 5000 })).toBe(false);
    A._reinitialiser();
    expect(await A.demanderAvisSiOpportun({ semaines: 9, seances: 9, now: now + 3600000 })).toBe(false);
    expect(JSON.parse(mockStore.get(A.CLE_AVIS)).dernier).toBe(0);
    expect(await A.demanderAvisSiOpportun({ semaines: 9, seances: 9, now: now + JOUR })).toBe(true);
  });

  test('série : jamais le jour d’une fête, un autre jour oui ; commande livrée : même règle', async () => {
    const A = charger();
    mockStore.set(A.CLE_AVIS, JSON.stringify({ lancements: 4, dernier: 0 }));
    const now = new Date(2026, 11, 13, 10).getTime();
    A.noterFete(now);
    expect(await A.demanderAvisApresMoment({ moment: 'serie', serie: 7, now: now + 2500 })).toBe(false);
    expect(await A.demanderAvisApresMoment({ moment: 'serie', serie: 7, now: now + JOUR })).toBe(true);
    mockStore.set(A.CLE_AVIS, JSON.stringify({ lancements: 4, dernier: 0 }));
    A.noterFete(now);
    expect(await A.demanderAvisApresMoment({ moment: 'commandeLivree', now: now + 3000 })).toBe(false);
    A._reinitialiser();
    expect(await A.demanderAvisApresMoment({ moment: 'commandeLivree', now: now + 3600000 })).toBe(false);
    expect(await A.demanderAvisApresMoment({ moment: 'commandeLivree', now: now + JOUR })).toBe(true);
  });

  test('module natif absent : false, rien écrit', async () => {
    const A = charger(false);
    mockStore.set(A.CLE_AVIS, JSON.stringify({ lancements: 4, dernier: 0 }));
    expect(await A.demanderAvisApresMoment({ moment: 'commandeLivree' })).toBe(false);
    expect(JSON.parse(mockStore.get(A.CLE_AVIS)).dernier).toBe(0);
  });
});
