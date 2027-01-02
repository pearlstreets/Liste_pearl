// Export de mes données (portabilité) : clés sauvegardées sur le compte, sans les photos.
jest.mock('../services/ecransUsage', () => ({ noterEtape: jest.fn(), useEcran: jest.fn(), viderEcrans: jest.fn() }));
jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() },
  Linking: { openURL: jest.fn() },
  Share: { share: jest.fn() },
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  View: 'View',
  Platform: { OS: 'ios', select: (o) => o.ios },
  StyleSheet: { create: (x) => x },
}));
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
jest.mock('../components/menus/ui', () => ({ SectionTitle: 'SectionTitle' }));
jest.mock('../components/menus/RemindersSection', () => ({ Ligne: 'Ligne' }));
jest.mock('../components/menus/MenusContext', () => ({ useMenus: () => ({}) }));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../services/menusUsage', () => ({
  isMenusUsageEnabled: async () => true,
  setMenusUsageEnabled: async () => {},
}));
jest.mock('../services/config', () => ({ LEGAL_URLS: { privacy: 'https://exemple.test' } }));
jest.mock('../components/menus/theme', () => ({ T: {} }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: (f) => f() }));
jest.mock('../components/ui/TexteEquilibre', () => 'TexteEquilibre');

const { donneesExportables } = require('../components/menus/PrivacySection');
const { MENUS_KEY } = require('../lib/menus/storage');

beforeEach(() => mockStore.clear());

test('rassemble les clés sauvegardées, enveloppe retirée, suivi sans photos', async () => {
  mockStore.set(MENUS_KEY.favorites, JSON.stringify({ v: 1, data: ['r1', 'r2'] }));
  mockStore.set(
    MENUS_KEY.suivi,
    JSON.stringify({ v: 1, jours: { '2026-12-14': { eau: 3 } }, mesures: [], photos: ['file:///a.jpg'] })
  );
  mockStore.set(MENUS_KEY.notes, '{illisible');
  mockStore.set(MENUS_KEY.muscuActive, JSON.stringify({ v: 1, data: { id: 's' } }));
  const r = await donneesExportables(new Date('2026-12-14T10:00:00Z'));
  expect(r.app).toBe('Pearl List');
  expect(r.exportedAt).toBe('2026-12-14T10:00:00.000Z');
  expect(r.data.favorites).toEqual(['r1', 'r2']);
  expect(r.data.suivi.jours['2026-12-14']).toEqual({ eau: 3 });
  expect(r.data.suivi.photos).toBeUndefined();
  expect(r.data.notes).toBeUndefined(); // illisible : sautée
  expect(r.data.muscuActive).toBeUndefined(); // hors sauvegarde du compte
  expect(JSON.stringify(r)).not.toContain('file:///');
});

test('appareil vide : export vide, jamais d erreur', async () => {
  const r = await donneesExportables();
  expect(r.data).toEqual({});
});

test('« Ma liste » fait partie de l export', async () => {
  mockStore.set('SG_ACTIVE_LIST', 'fete');
  mockStore.set('SG_ITEMS__default', JSON.stringify([{ id: '1', name: 'Lait' }]));
  expect((await donneesExportables()).data).toEqual({ maListe: [{ id: '1', name: 'Lait' }] });
  mockStore.set('SG_ITEMS__default', '{illisible');
  expect((await donneesExportables()).data).toEqual({});
});
