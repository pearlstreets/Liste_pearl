// Retour après une pause : dates, textes selon l'usage, réglage, « On reprend ? », programmation réelle.
const mockStock = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStock.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStock.has(k) ? mockStock.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStock.delete(k);
  }),
  multiRemove: jest.fn(async () => {}),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => null),
  apiJsonWithStatus: jest.fn(async () => ({ ok: false, status: 500 })),
}));
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => null) }));
const mockCal = new Map();
let mockPerm;
const mockNotif = {
  getPermissionsAsync: jest.fn(async () => mockPerm),
  requestPermissionsAsync: jest.fn(async () => mockPerm),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockCal.keys()].map((identifier) => ({ identifier }))),
  cancelScheduledNotificationAsync: jest.fn(async (id) => {
    mockCal.delete(id);
  }),
  scheduleNotificationAsync: jest.fn(async (n) => {
    mockCal.set(n.identifier, n);
  }),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
};
jest.mock('expo-notifications', () => mockNotif);

const { dateRetour, notificationsRetour, retourActif } = require('../lib/menus/retourPause');
const { defaultReminders, REMINDER_REPRISE_ID } = require('../lib/menus/reminders');
const storage = require('../lib/menus/storage');
const service = require('../services/menuReminders');

const J = 24 * 3600 * 1000;
const t = (k) => k;
const avec = (o) => ({ ...defaultReminders(), ...o });
const ACCEPTE = avec({ shop: { on: true } });
const TOUT = { liste: true, menus: true, sport: true };
const MIDI = new Date(2027, 0, 4, 12, 20);

describe('dates', () => {
  test('toujours entre 10 h et 19 h, jamais avant 7 ou 21 jours pleins', () => {
    for (const jours of [7, 21])
      for (let h = 0; h < 24; h++) {
        const now = new Date(2027, 0, 4, h, 59);
        const d = dateRetour(now, jours);
        expect(d.getHours()).toBeGreaterThanOrEqual(10);
        expect(d.getHours() * 60 + d.getMinutes()).toBeLessThan(19 * 60);
        expect(d - now).toBeGreaterThanOrEqual(jours * J);
        expect(d - now).toBeLessThan((jours + 1) * J);
      }
  });
});

describe('règle', () => {
  test('réglage : suit les rappels acceptés, allumé ou éteint à la main', () => {
    expect(retourActif(defaultReminders())).toBe(false);
    expect(retourActif(null)).toBe(false);
    expect(retourActif(ACCEPTE)).toBe(true);
    expect(retourActif({ ...ACCEPTE, retour: { on: false } })).toBe(false);
    expect(retourActif(avec({ retour: { on: true } }))).toBe(true);
    expect(retourActif(avec({ retour: { on: 'oui' } }))).toBe(false);
  });
  test('deux au plus, sur ce qui sert vraiment', () => {
    const n = notificationsRetour({ reminders: ACCEPTE, usage: TOUT, t, now: MIDI });
    expect(n.map((x) => [x.identifier, x.content.title])).toEqual([
      ['menus-rappel-retour-7', 'listeTitre'],
      ['menus-rappel-retour-21', 'menusTitre'],
    ]);
    const sport = notificationsRetour({ reminders: ACCEPTE, usage: { sport: true }, t, now: MIDI });
    expect(sport.map((x) => x.content.body)).toEqual(['sportTexte', 'sportTexte']);
    expect(notificationsRetour({ reminders: ACCEPTE, usage: {}, t, now: MIDI })).toEqual([]);
  });
  test('« On reprend ? » prévu dans la même semaine : pas de doublon', () => {
    const calendrier = [
      { identifier: REMINDER_REPRISE_ID, trigger: { type: 'date', date: new Date(+MIDI + 5 * J) } },
    ];
    const n = notificationsRetour({ reminders: ACCEPTE, usage: TOUT, calendrier, t, now: MIDI });
    expect(n.map((x) => x.identifier)).toEqual(['menus-rappel-retour-21']);
  });
});

describe('programmation', () => {
  const i18n = { language: 'fr', t: (k) => k, on: jest.fn(), off: jest.fn() };
  const retours = () => [...mockCal.keys()].filter((id) => id.startsWith('menus-rappel-retour-')).sort();
  beforeEach(() => {
    mockStock.clear();
    mockCal.clear();
    jest.clearAllMocks();
    mockPerm = { status: 'granted', granted: true, canAskAgain: true };
    mockStock.set('SG_ITEMS', JSON.stringify([{ id: 1, name: 'pain' }]));
    service._resetMenuRemindersForTests();
  });

  test('programmées, refaites sans doublon, annulées quand le réglage s’éteint', async () => {
    await storage.saveReminders(ACCEPTE);
    await service.startMenuReminders(null, i18n);
    expect(retours()).toEqual(['menus-rappel-retour-21', 'menus-rappel-retour-7']);
    const n = mockCal.get('menus-rappel-retour-7');
    expect(n.content).toMatchObject({
      title: 'rappelsRetour.listeTitre',
      data: { app: 'liste', url: 'pearl-list://liste' },
    });
    await service.refreshMenuReminders();
    expect(retours()).toHaveLength(2);
    await storage.saveReminders({ ...ACCEPTE, retour: { on: false } });
    await service.refreshMenuReminders();
    expect(retours()).toEqual([]);
    expect(mockCal.has('menus-rappel-courses')).toBe(true);
  });

  test('aucun rappel accepté, ou permission absente : rien, et rien n’est demandé', async () => {
    await service.startMenuReminders(null, i18n);
    expect(mockCal.size).toBe(0);
    await storage.saveReminders(avec({ retour: { on: true } }));
    mockPerm = { status: 'undetermined', granted: false, canAskAgain: true };
    await service.refreshMenuReminders();
    expect(mockCal.size).toBe(0);
    expect(mockNotif.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  test('liste illisible ou vide : aucune notification sur la liste ; déconnexion : tout part', async () => {
    await storage.saveReminders(avec({ retour: { on: true } }));
    for (const v of ['{', '[]', 'null']) {
      mockStock.set('SG_ITEMS', v);
      await service.startMenuReminders(null, i18n);
      await service.refreshMenuReminders();
      expect(retours()).toEqual([]);
    }
    mockStock.set('SG_ITEMS', JSON.stringify([{ name: 'lait' }]));
    await service.refreshMenuReminders();
    expect(retours()).toHaveLength(2);
    await service.cancelMenuReminders();
    expect(mockCal.size).toBe(0);
  });
});
