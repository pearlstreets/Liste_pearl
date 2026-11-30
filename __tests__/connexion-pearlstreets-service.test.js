// Retour de l'app Pearl Streets : contrôle du state, échange unique du code.
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, Linking: { openURL: jest.fn(() => Promise.resolve()), getInitialURL: jest.fn(() => Promise.resolve(null)), addEventListener: jest.fn() } }));
const stock = {};
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async (k) => (k in stock ? stock[k] : null)),
  setSecureItem: jest.fn(async (k, v) => { stock[k] = v; }),
  removeSecureItem: jest.fn(async (k) => { delete stock[k]; }),
}));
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
