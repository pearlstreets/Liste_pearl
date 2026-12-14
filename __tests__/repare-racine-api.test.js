// services/api.js : 401 sans jeton de rafraîchissement => session expirée annoncée ; lectures
// (GET) retentées une fois après une pause, écritures jamais renvoyées ; erreur réseau typée.

const mockSecure = new Map();
const mockEmit = jest.fn();

jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: (...a) => mockEmit(...a) } }));
jest.mock('../services/config', () => ({ CONFIG: { API_URL: 'https://api.test/api/v1' }, APP_HEADERS: {} }));
jest.mock('../services/provenanceInstall', () => ({ EN_TETE_PROVENANCE: 'X-Prov', provenanceInstallation: () => '' }));
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async (k) => (mockSecure.has(k) ? mockSecure.get(k) : null)),
  setSecureItem: jest.fn(async (k, v) => { mockSecure.set(k, v); }),
  removeSecureItem: jest.fn(async (k) => { mockSecure.delete(k); }),
}));
jest.mock('../i18n', () => ({ __esModule: true, default: { t: (k, o) => (o && o.defaultValue) || k } }));

const reponse = (status, corps = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => corps });
const erreurAbort = () => Object.assign(new Error('Aborted'), { name: 'AbortError' });

let api;
beforeEach(() => {
  jest.resetModules();
  jest.useRealTimers();
  mockSecure.clear();
  mockEmit.mockClear();
  global.fetch = jest.fn();
  api = require('../services/api');
});

afterEach(() => {
  jest.useRealTimers();
});

test('401 avec un jeton et sans refresh : session purgée et SESSION_EXPIREE annoncée', async () => {
  mockSecure.set('MARKETPLACE_TOKENS', JSON.stringify({ access: 'x.y.z' }));
  mockSecure.set('KEY_AUTH', '{}');
  global.fetch.mockResolvedValue(reponse(401, { detail: 'non' }));
  await api.apiGet('/profil/');
  expect(mockEmit).toHaveBeenCalledWith('SESSION_EXPIREE');
  expect(mockSecure.has('MARKETPLACE_TOKENS')).toBe(false);
  expect(mockSecure.has('KEY_AUTH')).toBe(false);
});

test('401 sans aucun jeton (invité) : rien annoncé', async () => {
  global.fetch.mockResolvedValue(reponse(401, {}));
  await api.apiGet('/public/');
  expect(mockEmit).not.toHaveBeenCalled();
});

test('GET : une panne réseau est retentée une fois, après une pause', async () => {
  jest.useFakeTimers();
  global.fetch
    .mockRejectedValueOnce(new TypeError('Network request failed'))
    .mockResolvedValueOnce(reponse(200, { ok: 1 }));
  const p = api.apiGet('/liste/');
  await jest.advanceTimersByTimeAsync(1000);
  await expect(p).resolves.toEqual({ ok: 1 });
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

test('GET : deux échecs => erreur typée TIMEOUT traduite', async () => {
  jest.useFakeTimers();
  global.fetch.mockRejectedValue(erreurAbort());
  const p = api.apiGet('/liste/');
  const attente = expect(p).rejects.toMatchObject({ code: 'TIMEOUT', name: 'AbortError' });
  await jest.advanceTimersByTimeAsync(1000);
  await attente;
  expect(global.fetch).toHaveBeenCalledTimes(2);
});

test('POST : jamais renvoyé, erreur typée RESEAU', async () => {
  global.fetch.mockRejectedValue(new TypeError('Network request failed'));
  await expect(api.apiPost('/paiement/', { a: 1 })).rejects.toMatchObject({ code: 'RESEAU' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
});

test('erreurReseau : message lisible', () => {
  expect(api.erreurReseau(erreurAbort()).message).toMatch(/trop de temps/);
  expect(api.erreurReseau(new TypeError('x')).message).toMatch(/Connexion impossible/);
});
