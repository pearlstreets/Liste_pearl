// « Je pars faire les courses » (services/presenceCourses.js) : envoi, état local de 2 h, hors ligne, corruption.
const mockStock = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStock.has(k) ? mockStock.get(k) : null)),
  setItem: jest.fn(async (k, v) => {
    mockStock.set(k, v);
  }),
}));
jest.mock('../services/api', () => ({ apiJsonWithStatus: jest.fn() }));
let mockConnecte = true;
jest.mock('../lib/natif/reseau', () => ({ lireConnexion: jest.fn(async () => mockConnecte) }));
jest.mock('../services/ecransUsage', () => ({ noterEtape: jest.fn() }));

const fs = require('fs');
const path = require('path');
const { apiJsonWithStatus } = require('../services/api');
const { noterEtape } = require('../services/ecransUsage');
const P = require('../services/presenceCourses');

const T0 = 1800000000000;
const MIN = 60000;
const rep = (prevenus) => ({ ok: true, status: 200, data: { status: true, data: { prevenus } } });

beforeEach(() => {
  mockStock.clear();
  mockConnecte = true;
  jest.clearAllMocks();
  apiJsonWithStatus.mockResolvedValue(rep(2));
});

test('départ sur ma liste : envoi sans owner_id, délai borné, étape anonyme, état de 2 h', async () => {
  expect(await P.signalerCourses(P.MA_LISTE, 'depart', T0)).toEqual({ ok: true, prevenus: 2, at: T0 });
  expect(apiJsonWithStatus).toHaveBeenCalledWith(
    'POST',
    '/users/list-share/presence/',
    { action: 'depart' },
    { timeoutMs: P.PRESENCE_TIMEOUT_MS }
  );
  expect(noterEtape).toHaveBeenCalledWith('courses_depart');
  expect(await P.departEnCours(P.MA_LISTE, T0 + 119 * MIN)).toBe(T0);
  expect(await P.departEnCours(P.MA_LISTE, T0 + 120 * MIN)).toBeNull();
});

test('liste reçue : owner_id envoyé, état séparé ; « fini » l’efface', async () => {
  await P.signalerCourses(12, 'depart', T0);
  expect(apiJsonWithStatus.mock.calls[0][2]).toEqual({ action: 'depart', owner_id: 12 });
  expect(await P.departEnCours(P.MA_LISTE, T0)).toBeNull();
  expect(await P.departEnCours('12', T0)).toBe(T0);
  apiJsonWithStatus.mockResolvedValue(rep(0));
  expect(await P.signalerCourses(12, 'fini', T0 + MIN)).toEqual({ ok: true, prevenus: 0, at: null });
  expect(noterEtape).toHaveBeenLastCalledWith('courses_finies');
  expect(await P.departEnCours(12, T0 + MIN)).toBeNull();
});

test('deux listes à la suite : aucun état perdu', async () => {
  await Promise.all([P.signalerCourses(P.MA_LISTE, 'depart', T0), P.signalerCourses(12, 'depart', T0)]);
  expect(await P.departEnCours(P.MA_LISTE, T0)).toBe(T0);
  expect(await P.departEnCours(12, T0)).toBe(T0);
});

test('hors ligne, erreur ou refus : message, état inchangé, aucune étape, rien ne lève', async () => {
  mockConnecte = false;
  expect(await P.signalerCourses(P.MA_LISTE, 'depart', T0)).toEqual({ ok: false, raison: 'horsLigne' });
  expect(apiJsonWithStatus).not.toHaveBeenCalled();
  mockConnecte = true;
  apiJsonWithStatus.mockRejectedValueOnce(Object.assign(new Error(), { code: 'RESEAU' }));
  expect((await P.signalerCourses(P.MA_LISTE, 'depart', T0)).raison).toBe('horsLigne');
  apiJsonWithStatus.mockRejectedValueOnce(Object.assign(new Error(), { code: 'TIMEOUT' }));
  expect((await P.signalerCourses(P.MA_LISTE, 'depart', T0)).raison).toBe('erreur');
  for (const r of [null, { ok: false, status: 404, data: null }, { ok: true, status: 200, data: { status: false } }]) {
    apiJsonWithStatus.mockResolvedValueOnce(r);
    expect((await P.signalerCourses(P.MA_LISTE, 'depart', T0)).raison).toBe('erreur');
  }
  expect(mockStock.size).toBe(0);
  expect(noterEtape).not.toHaveBeenCalled();
});

test('valeur stockée corrompue ou dans le futur : ignorée, réparée au prochain appui', async () => {
  for (const v of ['{', '[]', '7', '{"moi":"x"}', JSON.stringify({ moi: T0 + MIN })]) {
    mockStock.set(P.CLE_PRESENCE, v);
    expect(await P.departEnCours(P.MA_LISTE, T0)).toBeNull();
  }
  await P.signalerCourses(P.MA_LISTE, 'depart', T0);
  expect(await P.departEnCours(P.MA_LISTE, T0)).toBe(T0);
});

test('effacée à la déconnexion ; affichée seulement sur une liste réellement partagée', () => {
  const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  const bloc = /const USER_KEYS_TO_REMOVE = \[([\s\S]*?)\];/.exec(lire('services/auth.js'))[1];
  expect(bloc).toContain(`'${P.CLE_PRESENCE}'`);
  const liste = lire('screens/list/ListScreen.js');
  expect(liste).toMatch(/const listePresence = !isLoggedIn \|\| modeSelection \? null/);
  expect(liste).toMatch(/activeListId === DEFAULT_LIST_ID && \(granted\.accepted\.length > 0 \|\| membres\.length > 1\) \? MA_LISTE : null/);
});
