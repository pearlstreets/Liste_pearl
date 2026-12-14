// Fin du repos : la permission des notifications est expliquée une fois avant la demande système.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => {
    mockStore.delete(k);
  }),
  multiRemove: jest.fn(async (ks) => ks.forEach((k) => mockStore.delete(k))),
}));
const mockAlert = jest.fn();
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, Alert: { alert: mockAlert } }));
jest.mock('../services/api', () => ({
  getTokens: jest.fn(async () => null),
  apiJsonWithStatus: jest.fn(async () => ({ ok: false, status: 500 })),
}));
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => null) }));

const mockCal = new Map();
let mockPerm;
const mockNotif = {
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DATE: 'date' },
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => mockPerm),
  requestPermissionsAsync: jest.fn(async () => {
    mockPerm = { status: 'granted', granted: true };
    return mockPerm;
  }),
  getAllScheduledNotificationsAsync: jest.fn(async () =>
    [...mockCal.keys()].map((identifier) => ({ identifier }))
  ),
  cancelScheduledNotificationAsync: jest.fn(async (id) => {
    mockCal.delete(id);
  }),
  scheduleNotificationAsync: jest.fn(async (n) => {
    mockCal.set(n.identifier, n);
    return n.identifier;
  }),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
};
jest.mock('expo-notifications', () => mockNotif, { virtual: true });

const service = require('../services/menuReminders');

const i18n = { t: (k) => `«${k}»` };
const attendre = async (n = 5) => {
  for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0));
};

describe('explication avant la permission de fin du repos', () => {
  beforeEach(async () => {
    service._resetMenuRemindersForTests();
    mockStore.clear();
    mockCal.clear();
    mockAlert.mockReset();
    mockPerm = { status: 'undetermined', granted: false, canAskAgain: true };
    await service.startMenuReminders(null, i18n);
    await attendre();
    mockNotif.requestPermissionsAsync.mockClear();
    mockNotif.scheduleNotificationAsync.mockClear();
    mockCal.clear();
  });

  it('jamais demandée : explication d’abord, la demande système seulement après « Autoriser »', async () => {
    const fin = Date.now() + 90000;
    await service.programmerFinRepos(fin, { title: 'Repos', body: 'Série' });
    expect(mockNotif.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockCal.has(service.REPOS_NOTIF_ID)).toBe(false);
    expect(mockAlert).toHaveBeenCalledTimes(1);
    const [titre, texte, boutons] = mockAlert.mock.calls[0];
    expect(titre).toBe('«menus.muscu.reposNotifTitre»');
    expect(texte).toBe('«menus.muscu.reposNotifTexte»');
    expect(boutons.map((b) => b.text)).toEqual([
      '«menus.muscu.reposNotifPlusTard»',
      '«menus.muscu.reposNotifOui»',
    ]);
    boutons[1].onPress();
    await attendre(10);
    expect(mockNotif.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockCal.get(service.REPOS_NOTIF_ID).trigger.date.getTime()).toBe(fin);
  });

  it('« Autoriser » après la fin du repos annulée : rien de programmé', async () => {
    await service.programmerFinRepos(Date.now() + 90000);
    await service.annulerFinRepos();
    mockAlert.mock.calls[0][2][1].onPress();
    await attendre(10);
    expect(mockNotif.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockCal.size).toBe(0);
  });

  it('« Plus tard » : plus aucune explication ni demande, même après relance', async () => {
    await service.programmerFinRepos(Date.now() + 90000);
    expect(mockAlert).toHaveBeenCalledTimes(1);
    await service.programmerFinRepos(Date.now() + 90000);
    service._resetMenuRemindersForTests();
    await service.startMenuReminders(null, i18n);
    await service.programmerFinRepos(Date.now() + 90000);
    expect(mockAlert).toHaveBeenCalledTimes(1);
    expect(mockNotif.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockCal.has(service.REPOS_NOTIF_ID)).toBe(false);
  });

  it('permission déjà accordée : aucune explication', async () => {
    mockPerm = { status: 'granted', granted: true };
    await service.programmerFinRepos(Date.now() + 90000);
    expect(mockAlert).not.toHaveBeenCalled();
    expect(mockCal.has(service.REPOS_NOTIF_ID)).toBe(true);
  });
});
