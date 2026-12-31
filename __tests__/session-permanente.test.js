// Personne n'est déconnecté sans l'avoir demandé : seul un 401 JSON de /token/refresh/ ferme la
// session, après relecture du jeton le plus récent ; un stockage illisible ne vaut pas « déconnecté ».

const mockStore = new Map();
const mockSecure = new Map();
const mockPannes = { lecture: false, ecriture: false, repere: false, repereEcriture: false };
const mockEmit = jest.fn();

jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: (...a) => mockEmit(...a) } }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (k, v) => {
    if (mockPannes.repereEcriture) throw new Error('plein');
    mockStore.set(k, v);
  }),
  getItem: jest.fn(async (k) => {
    if (mockPannes.repere) throw new Error('verrouillé');
    return mockStore.has(k) ? mockStore.get(k) : null;
  }),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
}));
jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK: 0,
  isAvailableAsync: jest.fn(async () => true),
  getItemAsync: jest.fn(async (k) => {
    if (mockPannes.lecture) throw new Error('keystore');
    return mockSecure.has(k) ? mockSecure.get(k) : null;
  }),
  setItemAsync: jest.fn(async (k, v) => {
    if (mockPannes.ecriture) throw new Error('keystore');
    mockSecure.set(k, v);
  }),
  deleteItemAsync: jest.fn(async (k) => { mockSecure.delete(k); }),
}));
jest.mock('../services/config', () => ({ CONFIG: { API_URL: 'https://api.test/api/v1' }, APP_HEADERS: {} }));
jest.mock('../services/provenanceInstall', () => ({ EN_TETE_PROVENANCE: 'X-Prov', provenanceInstallation: () => '' }));

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64');
const jeton = (s, user = 1, n = 0) =>
  `${b64({ a: 1 })}.${b64({ exp: Math.floor(Date.now() / 1000) + s, user_id: user, n })}.sig`;
const rep = (status, corps) => ({ ok: status >= 200 && status < 300, status, json: async () => corps });
const html = (status) => ({ ok: status < 300, status, json: async () => { throw new SyntaxError('<html>'); } });
const estRefresh = (u) => String(u).endsWith('/token/refresh/');
const presentes = () =>
  global.fetch.mock.calls.filter(([u]) => estRefresh(u)).map(([, o]) => JSON.parse(o.body).refresh);

let api;
let storage;
const recharger = () => {
  jest.resetModules();
  api = require('../services/api');
  storage = require('../services/secureStorage');
};

beforeEach(async () => {
  mockStore.clear();
  mockSecure.clear();
  Object.keys(mockPannes).forEach((k) => { mockPannes[k] = false; });
  mockEmit.mockClear();
  global.fetch = jest.fn();
  mockStore.set('PEARL_SECURE_STORE_INSTALL', '1');
  recharger();
  await storage.setSecureItem('KEY_AUTH', '{"id":1}');
});

const sessionGardee = async (refresh = 'R1') => {
  expect((await api.getTokens()).refresh).toBe(refresh);
  expect(await storage.getSecureItem('KEY_AUTH')).toBe('{"id":1}');
  expect(mockEmit).not.toHaveBeenCalledWith('SESSION_EXPIREE');
};

describe('règle 1 : ce qui ferme la session', () => {
  test.each([
    ['400', () => rep(400, { detail: 'x' })],
    ['403', () => rep(403, { detail: 'x' })],
    ['408', () => rep(408, {})],
    ['429', () => rep(429, { detail: 'x' })],
    ['500', () => rep(500, { detail: 'x' })],
    ['503', () => rep(503, { detail: 'x' })],
    ['401 en page HTML', () => html(401)],
    ['401 sans corps connu', () => rep(401, {})],
    ['200 en page HTML', () => html(200)],
    ['200 sans jeton', () => rep(200, { ok: true })],
    ['réseau coupé', () => { throw new TypeError('Network request failed'); }],
    ['délai dépassé', () => { throw Object.assign(new Error('Aborted'), { name: 'AbortError' }); }],
  ])('%s : session gardée', async (_, reponse) => {
    const vieux = jeton(-10);
    await api.saveTokens(vieux, 'R1');
    global.fetch.mockImplementation(async (u) => (estRefresh(u) ? reponse() : rep(401, { detail: 'expiré' })));
    await api.apiPost('/users/x/', {});
    await sessionGardee();
    // Jamais envoyée comme une requête d'invité.
    const envoi = global.fetch.mock.calls.find(([u]) => !estRefresh(u));
    expect(envoi[1].headers.Authorization).toBe(`Bearer ${vieux}`);
  });

  test('401 JSON du rafraîchissement : session fermée, annoncée une fois', async () => {
    await api.saveTokens(jeton(-10), 'R1');
    global.fetch.mockImplementation(async () => rep(401, { detail: 'Token is blacklisted', code: 'token_not_valid' }));
    await api.apiGet('/users/x/');
    expect(await api.getTokens()).toBeNull();
    expect(await storage.getSecureItem('KEY_AUTH')).toBeNull();
    expect(mockEmit.mock.calls).toEqual([['SESSION_EXPIREE']]);
    expect(presentes()).toEqual(['R1']);
  });

  test('401 d une route quelconque, rafraîchissement réussi : session gardée', async () => {
    await api.saveTokens(jeton(3600), 'R1');
    global.fetch.mockImplementation(async (u) =>
      estRefresh(u) ? rep(200, { access: jeton(3600, 1, 2), refresh: 'R2' }) : rep(401, { detail: 'non' })
    );
    await api.apiGet('/users/x/');
    await sessionGardee('R2');
  });
});

describe('règles 2 et 3 : le jeton le plus récent', () => {
  test('refus alors qu un jeton plus récent est enregistré : réessayé une fois avec lui', async () => {
    const r1 = jeton(9999, 1, 1);
    const r2 = jeton(9999, 1, 2);
    const r3 = jeton(9999, 1, 3);
    await api.saveTokens(jeton(-10), r1);
    global.fetch.mockImplementation(async (u, o) => {
      if (JSON.parse(o.body).refresh === r1) {
        await api.saveTokens(jeton(-5), r2);
        return rep(401, { detail: 'Token is blacklisted' });
      }
      return rep(200, { access: jeton(3600), refresh: r3 });
    });
    expect((await api.refreshTokens(r1)).refresh).toBe(r3);
    expect(presentes()).toEqual([r1, r2]);
    await sessionGardee(r3);
  });

  test('refus d un ancien compte : la session du compte connecté entre-temps est gardée', async () => {
    const ancien = jeton(9999, 1);
    const autre = jeton(9999, 2);
    await api.saveTokens(jeton(-10), ancien);
    global.fetch.mockImplementation(async () => {
      await api.saveTokens(jeton(3600, 2), autre);
      return rep(401, { detail: 'Token is blacklisted' });
    });
    expect(await api.refreshTokens(ancien)).toBeNull();
    expect(presentes()).toHaveLength(1);
    await sessionGardee(autre);
  });

  test('réponse tardive : n écrase pas une paire plus récente', async () => {
    await api.saveTokens(jeton(-10), 'R1');
    global.fetch.mockImplementation(async () => {
      await api.saveTokens(jeton(3600), 'R9');
      return rep(200, { access: jeton(3600), refresh: 'R2' });
    });
    await api.refreshTokens('R1');
    await sessionGardee('R9');
  });

  test('déconnexion choisie pendant un rafraîchissement : ne se rouvre pas', async () => {
    await api.saveTokens(jeton(-10), 'R1');
    global.fetch.mockImplementation(async () => {
      await api.clearTokens();
      return rep(200, { access: jeton(3600), refresh: 'R2' });
    });
    expect(await api.refreshTokens('R1')).toBeNull();
    expect(await api.getTokens()).toBeNull();
    expect(mockEmit).not.toHaveBeenCalled();
  });

  test('trousseau en échec à l écriture du jeton tourné : la copie chiffrée survit à la fermeture', async () => {
    await api.saveTokens(jeton(-10), 'R1');
    global.fetch.mockResolvedValue(rep(200, { access: jeton(3600), refresh: 'R2' }));
    mockPannes.ecriture = true;
    await api.refreshTokens('R1');
    expect((await api.getTokens()).refresh).toBe('R2');
    mockPannes.ecriture = false;
    recharger();
    expect((await api.getTokens()).refresh).toBe('R1');
  });
});

describe('règle 4 : stockage momentanément illisible', () => {
  test('lecture en échec à froid : erreur, rien d effacé, puis session retrouvée', async () => {
    await api.saveTokens(jeton(3600), 'R1');
    recharger();
    mockPannes.lecture = true;
    await expect(storage.getSecureItem('KEY_AUTH')).rejects.toThrow('keystore');
    expect(await api.getTokens()).toBeNull();
    mockPannes.lecture = false;
    await sessionGardee();
  });

  test('lecture en échec app ouverte : dernière valeur connue', async () => {
    await api.saveTokens(jeton(3600), 'R1');
    mockPannes.lecture = true;
    await sessionGardee();
  });

  test('iPhone verrouillé au lancement (repère illisible) : session retrouvée sans relancer l app', async () => {
    await api.saveTokens(jeton(3600), 'R1');
    recharger();
    mockPannes.repere = true;
    mockPannes.lecture = true;
    await expect(storage.getSecureItem('KEY_AUTH')).rejects.toThrow();
    mockPannes.repere = false;
    mockPannes.lecture = false;
    await sessionGardee();
  });

  test('repère d installation impossible à écrire (téléphone plein) : session jamais effacée', async () => {
    await api.saveTokens(jeton(3600), 'R1');
    mockStore.delete('PEARL_SECURE_STORE_INSTALL');
    mockPannes.repereEcriture = true;
    recharger();
    await sessionGardee();
    mockPannes.repereEcriture = false;
    await sessionGardee();
  });

  test('démarrage : illisible distingué de déconnecté', async () => {
    const { lireSessionDemarrage } = require('../screens/auth/session');
    const lire = jest.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue('{"id":1}');
    const enPanne = async () => { throw new Error('x'); };
    expect(await lireSessionDemarrage(lire, [0])).toEqual({ raw: '{"id":1}', illisible: false });
    expect(await lireSessionDemarrage(enPanne, [0])).toEqual({ raw: null, illisible: true });
    expect(await lireSessionDemarrage(async () => null, [0])).toEqual({ raw: null, illisible: false });
  });
});
