// « Me prévenir » des listes partagées et langue envoyée au compte.
const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8').replace(/\r/g, '');

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
const mockApi = { apiJsonWithStatus: jest.fn() };
jest.mock('../services/api', () => mockApi);
let mockAuth = null;
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => mockAuth) }));
jest.mock('../i18n', () => ({ __esModule: true, default: { language: 'fr', t: (k) => k } }));
let mockPerm;
jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  getPermissionsAsync: jest.fn(async () => mockPerm),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'denied', granted: false, canAskAgain: false })),
  setNotificationChannelAsync: jest.fn(async () => null),
  getDevicePushTokenAsync: jest.fn(),
}));

const push = require('../services/pushDirect');
const { envoyerLangueCompte, renvoyerLangueCompte, CLE_LANGUE_A_ENVOYER } = require('../services/langueCompte');

const JAMAIS = { status: 'undetermined', granted: false, canAskAgain: true };

beforeEach(() => {
  mockStore.clear();
  mockPerm = JAMAIS;
  mockAuth = JSON.stringify({ id: 42 });
  mockApi.apiJsonWithStatus.mockReset();
  mockApi.apiJsonWithStatus.mockResolvedValue({ ok: true, status: 200, data: { status: true } });
  push._resetPushDirectForTests();
});

describe('proposition après un partage', () => {
  test('une seule fois par téléphone, même après un redémarrage', async () => {
    expect(await push.proposerPermissionListe()).toBe(true);
    expect(await push.proposerPermissionListe()).toBe(false);
    push._resetPushDirectForTests();
    expect(await push.proposerPermissionListe()).toBe(false);
  });
  test('deux moments en même temps : une seule carte', async () => {
    const r = await Promise.all([push.proposerPermissionListe(), push.proposerPermissionListe()]);
    expect(r.filter(Boolean)).toHaveLength(1);
  });
  test('une commande reste proposée ensuite, et sa mémoire déjà enregistrée compte', async () => {
    await push.proposerPermissionListe();
    expect(await push.proposerPermission('#1')).toBe(true);
    mockStore.set(push.CLE_PROPOSITIONS, JSON.stringify(['#1', '#2']));
    expect(await push.proposerPermissionListe()).toBe(false);
  });
  test('accordée, refusée, déjà demandée ou mémoire illisible : rien', async () => {
    mockPerm = { status: 'granted', granted: true };
    expect(await push.proposerPermissionListe()).toBe(false);
    mockPerm = { status: 'denied', granted: false, canAskAgain: false };
    expect(await push.proposerPermissionListe()).toBe(false);
    mockPerm = JAMAIS;
    mockStore.set(push.CLE_PROPOSITIONS, '{');
    expect(await push.proposerPermissionListe()).toBe(false);
    mockStore.clear();
    await push.demanderPermission(); // refusée
    push._resetPushDirectForTests();
    expect(await push.proposerPermissionListe()).toBe(false);
  });
  test('branchée sur les quatre moments, dans la page et jamais en fenêtre', () => {
    const feuille = lire('screens/list/FeuillePartage.js');
    expect(feuille).toContain('moment={liensEnvoyes}');
    expect(feuille).toContain('moment={demandesEnvoyees}');
    expect(lire('screens/list/DemandesPartage.js')).toContain('moment={acceptes}');
    expect(lire('screens/list/ListScreen.js')).toContain('moment={partagesAcceptes}');
    expect(lire('screens/list/CartePrevenirListe.js')).not.toMatch(/Modal|Alert/);
  });
  test('texte dans les 13 langues, sans tiret long', () => {
    const textes = fs.readdirSync(path.join(__dirname, '../locales')).filter((f) => f.endsWith('.json'))
      .map((f) => require(`../locales/${f}`).listScreen.prevenirQuestion);
    expect(textes).toHaveLength(13);
    expect(new Set(textes).size).toBe(13);
    textes.forEach((x) => expect(x).not.toMatch(/[—–]/));
  });
});

describe('langue du compte', () => {
  test.each(['fr', 'en', 'es', 'zh', 'ar', 'de', 'nl', 'it', 'pt', 'ja', 'th', 'sv', 'ru'])('%s : la langue seule est envoyée', async (l) => {
    await envoyerLangueCompte(l);
    expect(mockApi.apiJsonWithStatus.mock.calls).toEqual([['PUT', '/users/update-profile/?id=42', { language_code: l }]]);
    expect(mockStore.has(CLE_LANGUE_A_ENVOYER)).toBe(false);
  });
  test('sans compte : rien', async () => {
    mockAuth = null;
    await envoyerLangueCompte('de');
    expect(mockApi.apiJsonWithStatus).not.toHaveBeenCalled();
    expect(mockStore.size).toBe(0);
  });
  test('hors connexion ou serveur en panne : gardée, puis renvoyée une fois', async () => {
    mockApi.apiJsonWithStatus.mockRejectedValueOnce(new Error('réseau'));
    await envoyerLangueCompte('ar');
    mockApi.apiJsonWithStatus.mockResolvedValueOnce({ ok: false, status: 502, data: null });
    await renvoyerLangueCompte();
    expect(mockStore.has(CLE_LANGUE_A_ENVOYER)).toBe(true);
    await renvoyerLangueCompte();
    await renvoyerLangueCompte();
    expect(mockApi.apiJsonWithStatus).toHaveBeenCalledTimes(3);
  });
  test('refus net abandonné ; autre compte connecté : jamais envoyée', async () => {
    mockApi.apiJsonWithStatus.mockResolvedValueOnce({ ok: false, status: 403, data: null });
    await envoyerLangueCompte('it');
    expect(mockStore.has(CLE_LANGUE_A_ENVOYER)).toBe(false);
    mockStore.set(CLE_LANGUE_A_ENVOYER, JSON.stringify({ id: 7, lang: 'it' }));
    mockApi.apiJsonWithStatus.mockClear();
    await renvoyerLangueCompte();
    expect(mockApi.apiJsonWithStatus).not.toHaveBeenCalled();
    expect(mockStore.has(CLE_LANGUE_A_ENVOYER)).toBe(false);
  });
});
