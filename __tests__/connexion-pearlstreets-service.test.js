// Retour de l'app Pearl Streets : contrôle du state, échange unique du code.
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, Linking: { openURL: jest.fn(() => Promise.resolve()), getInitialURL: jest.fn(() => Promise.resolve(null)), addEventListener: jest.fn() } }));
const stock = {};
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async (k) => (k in stock ? stock[k] : null)),
  setSecureItem: jest.fn(async (k, v) => { stock[k] = v; }),
  removeSecureItem: jest.fn(async (k) => { delete stock[k]; }),
}));
// Modules natifs : undefined = absent du binaire.
let mockLanceur;
let mockAlea;
jest.mock('expo-intent-launcher', () => ({ get startActivityAsync() { return mockLanceur; } }));
let mockVersion = '1.0.21';
jest.mock('expo-application', () => ({ get nativeApplicationVersion() { return mockVersion; } }));
jest.mock('expo-crypto', () => ({ get getRandomValues() { return mockAlea; } }));
jest.mock('../services/api', () => ({ apiJsonWithStatus: jest.fn() }));
jest.mock('../services/auth', () => ({ finaliserConnexion: jest.fn(async () => ({ success: true })) }));
jest.mock('../screens/auth/session', () => ({ purgerSessionSiNonConservee: jest.fn(async () => {}) }));

const { Linking } = require('react-native');
const { apiJsonWithStatus } = require('../services/api');
const { finaliserConnexion } = require('../services/auth');
const { challengeDe } = require('../lib/pkce');

function charger() {
  let svc;
  jest.isolateModules(() => { svc = require('../services/connexionPearlStreets'); });
  return svc;
}

async function demarrer(svc) {
  await svc.demarrerConnexionPearlStreets();
  const url = Linking.openURL.mock.calls[Linking.openURL.mock.calls.length - 1][0];
  const q = new URL(url.replace('pearlstreets://', 'https://x/'));
  return { challenge: q.searchParams.get('challenge'), state: q.searchParams.get('state') };
}

beforeEach(() => {
  for (const k of Object.keys(stock)) delete stock[k];
  jest.clearAllMocks();
});

test('code échangé une seule fois avec le verifier, puis connexion normale', async () => {
  const svc = charger();
  const { challenge, state } = await demarrer(svc);
  const verifier = JSON.parse(stock.PEARL_STREETS_CONNEXION).verifier;
  expect(challengeDe(verifier)).toBe(challenge);
  const data = { status: true, access_token: 'a', refresh_token: 'r', user: { id: 1 } };
  apiJsonWithStatus.mockResolvedValue({ ok: true, status: 200, data });
  const recus = [];
  svc.ecouterConnexionPearlStreets((r) => recus.push(r));
  const url = `pearl-list://connexion-pearlstreets?code=CODE&state=${state}`;
  await svc.traiterLienPearlStreets(url);
  await svc.traiterLienPearlStreets(url);
  expect(apiJsonWithStatus).toHaveBeenCalledTimes(1);
  expect(apiJsonWithStatus).toHaveBeenCalledWith('POST', '/user/list-link/redeem/', { code: 'CODE', verifier }, expect.any(Object));
  expect(finaliserConnexion).toHaveBeenCalledWith(data);
  expect(recus).toContainEqual({ ok: true });
  expect(stock.PEARL_STREETS_CONNEXION).toBeUndefined();
});

test('state différent : refusé, aucun échange', async () => {
  const svc = charger();
  await demarrer(svc);
  const recus = [];
  svc.ecouterConnexionPearlStreets((r) => recus.push(r));
  await svc.traiterLienPearlStreets('pearl-list://connexion-pearlstreets?code=X&state=autre');
  expect(apiJsonWithStatus).not.toHaveBeenCalled();
  expect(recus).toEqual([{ erreur: 'expire' }]);
});

test('refus dans Pearl Streets', async () => {
  const svc = charger();
  const { state } = await demarrer(svc);
  const recus = [];
  svc.ecouterConnexionPearlStreets((r) => recus.push(r));
  await svc.traiterLienPearlStreets(`pearl-list://connexion-pearlstreets?erreur=refus&state=${state}`);
  expect(recus).toEqual([{ erreur: 'refus' }]);
});

test('code invalide et délai dépassé', async () => {
  const svc = charger();
  let { state } = await demarrer(svc);
  const recus = [];
  svc.ecouterConnexionPearlStreets((r) => recus.push(r));
  apiJsonWithStatus.mockResolvedValueOnce({ ok: false, status: 400, data: { error: 'code_invalide' } });
  await svc.traiterLienPearlStreets(`pearl-list://connexion-pearlstreets?code=A&state=${state}`);
  ({ state } = await demarrer(svc));
  apiJsonWithStatus.mockRejectedValueOnce(Object.assign(new Error('abort'), { name: 'AbortError' }));
  await svc.traiterLienPearlStreets(`pearl-list://connexion-pearlstreets?code=B&state=${state}`);
  expect(recus.filter((r) => r.erreur)).toEqual([{ erreur: 'code_invalide' }, { erreur: 'timeout' }]);
});

describe('réseau coupé au retour dans l app', () => {
  const coupure = () => Object.assign(new Error('réseau'), { name: 'TypeError', code: 'RESEAU' });
  beforeEach(() => { jest.useFakeTimers(); apiJsonWithStatus.mockReset(); });
  afterEach(() => { jest.useRealTimers(); apiJsonWithStatus.mockReset(); });

  async function revenir(svc, state) {
    const recus = [];
    svc.ecouterConnexionPearlStreets((r) => recus.push(r));
    const p = svc.traiterLienPearlStreets(`https://pearlstreets.com/list-connexion/retour?code=R&state=${state}`);
    await jest.advanceTimersByTimeAsync(10000);
    await p;
    return recus;
  }

  test('premier essai coupé : le même code est renvoyé et la personne est connectée', async () => {
    const svc = charger();
    const { state } = await demarrer(svc);
    apiJsonWithStatus.mockRejectedValueOnce(coupure())
      .mockResolvedValueOnce({ ok: true, status: 200, data: { status: true, access_token: 'a' } });
    const recus = await revenir(svc, state);
    expect(apiJsonWithStatus).toHaveBeenCalledTimes(2);
    expect(apiJsonWithStatus.mock.calls[1]).toEqual(apiJsonWithStatus.mock.calls[0]);
    expect(recus).toContainEqual({ ok: true });
    expect(recus.filter((r) => r.erreur)).toEqual([]);
  });

  test('toujours coupé : quatre essais puis échec annoncé', async () => {
    const svc = charger();
    const { state } = await demarrer(svc);
    apiJsonWithStatus.mockImplementation(async () => { throw coupure(); });
    const recus = await revenir(svc, state);
    expect(apiJsonWithStatus).toHaveBeenCalledTimes(4);
    expect(recus.filter((r) => r.erreur)).toEqual([{ erreur: 'echec' }]);
  });

  test('délai dépassé ou code refusé : aucun nouvel essai', async () => {
    const svc = charger();
    const { state } = await demarrer(svc);
    apiJsonWithStatus.mockRejectedValueOnce(Object.assign(new Error('délai'), { name: 'AbortError', code: 'TIMEOUT' }));
    const recus = await revenir(svc, state);
    expect(apiJsonWithStatus).toHaveBeenCalledTimes(1);
    expect(recus.filter((r) => r.erreur)).toEqual([{ erreur: 'timeout' }]);
  });
});

test('aucune demande en cours : lien ignoré sans message', async () => {
  const svc = charger();
  const recus = [];
  svc.ecouterConnexionPearlStreets((r) => recus.push(r));
  await svc.traiterLienPearlStreets('pearl-list://connexion-pearlstreets?code=X&state=s');
  expect(recus).toEqual([]);
  expect(apiJsonWithStatus).not.toHaveBeenCalled();
});

test('app Pearl Streets absente', async () => {
  const svc = charger();
  Linking.openURL.mockRejectedValueOnce(new Error('no app'));
  expect(await svc.demarrerConnexionPearlStreets()).toEqual({ erreur: 'installer' });
  expect(stock.PEARL_STREETS_CONNEXION).toBeUndefined();
});

test('demande relue après redémarrage à froid', async () => {
  let svc = charger();
  const { state } = await demarrer(svc);
  svc = charger(); // mémoire perdue, stockage chiffré gardé
  apiJsonWithStatus.mockResolvedValue({ ok: true, status: 200, data: { status: true, access_token: 'a' } });
  const recus = [];
  svc.ecouterConnexionPearlStreets((r) => recus.push(r));
  await svc.traiterLienPearlStreets(`pearl-list://connexion-pearlstreets?code=C&state=${state}`);
  expect(recus).toContainEqual({ ok: true });
});

describe('iOS : retour par lien universel', () => {
  afterEach(() => { mockVersion = '1.0.21'; });

  test('binaire 1.0.21+ : demande retour=https, code reçu par https échangé', async () => {
    const svc = charger();
    expect(svc.connexionPearlStreetsDisponible()).toBe(true);
    await svc.demarrerConnexionPearlStreets();
    const lien = Linking.openURL.mock.calls[0][0];
    expect(lien).toMatch(/^pearlstreets:\/\/connexion-list\?challenge=[A-Za-z0-9_-]{43}&state=[A-Za-z0-9]{32}&retour=https$/);
    const state = new URL(lien.replace('pearlstreets://', 'https://x/')).searchParams.get('state');
    apiJsonWithStatus.mockResolvedValue({ ok: true, status: 200, data: { status: true, access_token: 'a', refresh_token: 'r', user: {} } });
    const recus = [];
    svc.ecouterConnexionPearlStreets((r) => recus.push(r));
    await svc.traiterLienPearlStreets(`https://pearlstreets.com/list-connexion/retour?code=CODEH&state=${state}`);
    expect(apiJsonWithStatus).toHaveBeenCalledWith('POST', '/user/list-link/redeem/', expect.objectContaining({ code: 'CODEH' }), expect.any(Object));
    expect(recus).toContainEqual({ ok: true });
  });

  test('binaire avant 1.0.21 : bouton absent (Safari ouvrirait le lien)', () => {
    mockVersion = '1.0.20';
    expect(charger().connexionPearlStreetsDisponible()).toBe(false);
    mockVersion = null;
    expect(charger().connexionPearlStreetsDisponible()).toBe(false);
  });
});

describe('générateur sûr et lancement ciblé', () => {
  const { Platform } = require('react-native');
  const cryptoOrigine = globalThis.crypto;
  afterEach(() => {
    Platform.OS = 'ios';
    Object.defineProperty(globalThis, 'crypto', { value: cryptoOrigine, configurable: true, writable: true });
    mockLanceur = undefined;
    mockAlea = undefined;
  });

  test('sans générateur cryptographique : rien n est ouvert, bouton absent', async () => {
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true });
    const svc = charger();
    expect(svc.sourceAlea()).toBeNull();
    expect(svc.connexionPearlStreetsDisponible()).toBe(false);
    expect(await svc.demarrerConnexionPearlStreets()).toEqual({ erreur: 'echec' });
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  test('expo-crypto pris quand globalThis.crypto manque (Hermes)', async () => {
    Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true, writable: true });
    const getRandomValues = jest.fn((a) => cryptoOrigine.getRandomValues(a));
    mockAlea = getRandomValues;
    const svc = charger();
    expect(await svc.demarrerConnexionPearlStreets()).toEqual({ ok: true });
    expect(getRandomValues).toHaveBeenCalled();
  });

  test('Android : lien envoyé à l activité Pearl Streets nommée, jamais par le schéma seul', async () => {
    Platform.OS = 'android';
    const startActivityAsync = jest.fn(() => Promise.resolve({ resultCode: 0 }));
    mockLanceur = startActivityAsync;
    const svc = charger();
    expect(svc.connexionPearlStreetsDisponible()).toBe(true);
    expect(await svc.demarrerConnexionPearlStreets()).toEqual({ ok: true });
    expect(Linking.openURL).not.toHaveBeenCalled();
    const [action, params] = startActivityAsync.mock.calls[0];
    expect(action).toBe('android.intent.action.VIEW');
    expect(params.packageName).toBe('com.marketplace.users');
    expect(params.className).toBe('com.marketplace.users.MainActivity');
    expect(params.data).toMatch(/^pearlstreets:\/\/connexion-list\?challenge=[A-Za-z0-9_-]{43}&state=[A-Za-z0-9]{32}$/);
  });

  test('Android : app Pearl Streets absente, proposer de l installer', async () => {
    Platform.OS = 'android';
    mockLanceur = jest.fn(() => Promise.reject(new Error('ActivityNotFound')));
    const svc = charger();
    expect(await svc.demarrerConnexionPearlStreets()).toEqual({ erreur: 'installer' });
    expect(stock.PEARL_STREETS_CONNEXION).toBeUndefined();
  });

  test('Android sans lanceur ciblé (ancien binaire) : bouton absent', () => {
    Platform.OS = 'android';
    const svc = charger();
    expect(svc.connexionPearlStreetsDisponible()).toBe(false);
  });

  test('compte connecté remis avec le résultat', async () => {
    const svc = charger();
    const { state } = await demarrer(svc);
    finaliserConnexion.mockResolvedValueOnce({ success: true, user: { email: 'a@b.c' } });
    apiJsonWithStatus.mockResolvedValue({ ok: true, status: 200, data: { status: true, access_token: 'a', refresh_token: 'r', user: {} } });
    const recus = [];
    svc.ecouterConnexionPearlStreets((r) => recus.push(r));
    await svc.traiterLienPearlStreets(`pearl-list://connexion-pearlstreets?code=C2&state=${state}`);
    expect(recus).toContainEqual({ ok: true, compte: 'a@b.c' });
  });
});
