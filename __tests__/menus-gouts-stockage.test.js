// Écrans « goûts » : duel une fois par jour avec l'état gardé sur l'appareil, vues de la note privée,
// rappel anti-gaspi de la veille (notification locale programmée, annulée, sans permission = rien).
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
}));

const mockPlanifiees = new Map();
const mockNotif = {
  scheduleNotificationAsync: jest.fn(async (req) => {
    mockPlanifiees.set(req.identifier, req);
    return req.identifier;
  }),
  cancelScheduledNotificationAsync: jest.fn(async (id) => {
    mockPlanifiees.delete(id);
  }),
  getAllScheduledNotificationsAsync: jest.fn(async () =>
    [...mockPlanifiees.keys()].map((identifier) => ({ identifier }))
  ),
  setNotificationChannelAsync: jest.fn(async () => {}),
  SchedulableTriggerInputTypes: { DATE: 'date' },
};
jest.mock('expo-notifications', () => mockNotif);
let mockPermission = true;
jest.mock('../services/menuReminders', () => ({
  getMenuReminderPermission: jest.fn(async () => ({ granted: mockPermission })),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

const S = require('../components/menus/gouts/stockage');
const L = require('../components/menus/gouts/logique');
const R = require('../components/menus/gouts/rappelAntiGaspi');

const jour = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0).getTime();

beforeEach(() => {
  mockStore.clear();
  mockPlanifiees.clear();
  mockPermission = true;
  R._resetRappelsAntiGaspi();
  jest.clearAllMocks();
});

describe('duel « A ou B ? » : fréquence gardée sur l appareil', () => {
  test('au plus une fois par jour, relu après redémarrage', async () => {
    const lundi = jour(2026, 12, 14, 9);
    expect(L.duelAujourdhui(await S.lireEtatDuel(), lundi)).toBe(true);
    await S.ecrireEtatDuel(L.apresDuel(await S.lireEtatDuel(), 'choisi', lundi));
    // le soir même : plus proposé
    expect(L.duelAujourdhui(await S.lireEtatDuel(), jour(2026, 12, 14, 21))).toBe(false);
    // le lendemain : de nouveau
    expect(L.duelAujourdhui(await S.lireEtatDuel(), jour(2026, 12, 15, 9))).toBe(true);
  });

  test('trois refus de suite : pause de 7 jours, puis il revient', async () => {
    for (let d = 14; d <= 16; d++) {
      const e = await S.lireEtatDuel();
      expect(L.duelAujourdhui(e, jour(2026, 12, d))).toBe(true);
      await S.ecrireEtatDuel(L.apresDuel(e, 'ignore', jour(2026, 12, d)));
    }
    expect(L.duelAujourdhui(await S.lireEtatDuel(), jour(2026, 12, 18))).toBe(false);
    expect(L.duelAujourdhui(await S.lireEtatDuel(), jour(2026, 12, 22))).toBe(false);
    expect(L.duelAujourdhui(await S.lireEtatDuel(), jour(2026, 12, 23))).toBe(true);
  });

  test('valeur abîmée ou ancienne : proposé, sans erreur', async () => {
    mockStore.set(S.CLES.duel, '{pas du json');
    expect(L.duelAujourdhui(await S.lireEtatDuel(), jour(2026, 12, 14))).toBe(true);
    mockStore.set(S.CLES.duel, JSON.stringify({ jour: 'hier', refusSuite: 'x' }));
    expect(await S.lireEtatDuel()).toEqual({ jour: null, refusSuite: 0, pauseJusque: null });
  });
});

describe('note privée : vues gardées', () => {
  test('notée puis écartée : la note reste', async () => {
    await S.marquerNoteVue('r1', 'aime');
    await S.marquerNoteVue('r1');
    const v = await S.lireVuesNote();
    expect(v.r1.note).toBe('aime');
    expect(v.r1.at).toBeGreaterThan(0);
  });
});

describe('rappel anti-gaspi de la veille', () => {
  const opts = (extra = {}) => ({
    peremptions: { yaourt: '2099-01-02', courgette: '2099-01-02', lait: '2099-01-05', absent: '2099-01-02' },
    frigo: ['yaourt', 'courgette', 'lait'],
    actif: true,
    nomDe: (k) => k.toUpperCase(),
    titre: 'À utiliser demain',
    texte: (noms, n) => `${noms} (${n})`,
    ...extra,
  });

  test('un rappel par date, la veille à 18 h, seulement les produits du frigo', async () => {
    // dates lointaines retirées par nettoyerPeremptions (> 366 jours) : on fixe l'horloge
    jest.useFakeTimers({ now: jour(2098, 12, 31, 10), doNotFake: ['nextTick', 'setImmediate'] });
    try {
      await R.programmerRappelsAntiGaspi(opts());
      const ids = [...mockPlanifiees.keys()].sort();
      expect(ids).toEqual(['menus-antigaspi-2099-01-02', 'menus-antigaspi-2099-01-05']);
      const a = mockPlanifiees.get('menus-antigaspi-2099-01-02');
      expect(a.content.body).toBe('COURGETTE, YAOURT (2)');
      expect(a.content.data).toEqual({ source: 'menus', target: 'week' });
      const d = a.trigger.date;
      expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2099, 0, 1, 18]);
    } finally {
      jest.useRealTimers();
    }
  });

  test('réglage coupé : tout est annulé', async () => {
    jest.useFakeTimers({ now: jour(2098, 12, 31, 10), doNotFake: ['nextTick', 'setImmediate'] });
    try {
      await R.programmerRappelsAntiGaspi(opts());
      expect(mockPlanifiees.size).toBe(2);
      mockPlanifiees.set('autre-rappel', { identifier: 'autre-rappel' });
      await R.programmerRappelsAntiGaspi(opts({ actif: false }));
      // seuls nos rappels sont annulés
      expect([...mockPlanifiees.keys()]).toEqual(['autre-rappel']);
    } finally {
      jest.useRealTimers();
    }
  });

  test('sans permission : rien de programmé, jamais de demande, réessayé ensuite', async () => {
    jest.useFakeTimers({ now: jour(2098, 12, 31, 10), doNotFake: ['nextTick', 'setImmediate'] });
    try {
      mockPermission = false;
      await R.programmerRappelsAntiGaspi(opts());
      expect(mockPlanifiees.size).toBe(0);
      mockPermission = true;
      await R.programmerRappelsAntiGaspi(opts());
      expect(mockPlanifiees.size).toBe(2);
    } finally {
      jest.useRealTimers();
    }
  });

  test('notification en erreur : ne lève jamais', async () => {
    mockNotif.getAllScheduledNotificationsAsync.mockRejectedValueOnce(new Error('x'));
    mockNotif.scheduleNotificationAsync.mockRejectedValueOnce(new Error('y'));
    jest.useFakeTimers({ now: jour(2098, 12, 31, 10), doNotFake: ['nextTick', 'setImmediate'] });
    try {
      await expect(R.programmerRappelsAntiGaspi(opts())).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
