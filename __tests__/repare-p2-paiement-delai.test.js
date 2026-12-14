// Constat 41 : le paiement ne doit pas être coupé au délai habituel (8 s).
// apiPost accepte un `timeoutMs` facultatif, payOrderApi l'utilise (40 s).

jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: jest.fn() } }));
jest.mock('../services/config', () => ({ CONFIG: { API_URL: 'https://api.test/api/v1' }, APP_HEADERS: {} }));
jest.mock('../services/provenanceInstall', () => ({ EN_TETE_PROVENANCE: 'X-Prov', provenanceInstallation: () => '' }));
jest.mock('../services/secureStorage', () => ({
  getSecureItem: jest.fn(async () => null),
  setSecureItem: jest.fn(async () => {}),
  removeSecureItem: jest.fn(async () => {}),
}));
jest.mock('../i18n', () => ({ __esModule: true, default: { t: (k, o) => (o && o.defaultValue) || k } }));

const reponse = (corps = {}) => ({ ok: true, status: 200, json: async () => corps });

let spy;
beforeEach(() => {
  jest.resetModules();
  global.fetch = jest.fn(async () => reponse({ status: true }));
  spy = jest.spyOn(global, 'setTimeout');
});

afterEach(() => spy.mockRestore());

const delaisPoses = () => spy.mock.calls.map((c) => c[1]);

test('apiPost sans option garde le délai habituel', async () => {
  const api = require('../services/api');
  await api.apiPost('/x/', { a: 1 });
  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(delaisPoses()).not.toContain(40000);
});

test('apiPost avec timeoutMs pose ce délai et envoie le même corps', async () => {
  const api = require('../services/api');
  const res = await api.apiPost('/x/', { a: 1 }, { timeoutMs: 40000 });
  expect(res).toEqual({ status: true });
  expect(delaisPoses()).toContain(40000);
  const [url, opts] = global.fetch.mock.calls[0];
  expect(url).toBe('https://api.test/api/v1/x/');
  expect(opts.method).toBe('POST');
  expect(opts.body).toBe(JSON.stringify({ a: 1 }));
  expect(opts.timeoutMs).toBeUndefined();
});

test('payOrderApi : un seul envoi, délai de 40 s, aucune nouvelle tentative', async () => {
  const pay = require('../services/payment');
  const corps = { orderId: '42', paymentMode: 'card', payment_method_id: 'pm_1' };
  const res = await pay.payOrderApi(corps);
  expect(res).toEqual({ status: true });
  expect(pay.DELAI_PAIEMENT_MS).toBe(40000);
  expect(delaisPoses()).toContain(40000);
  expect(global.fetch).toHaveBeenCalledTimes(1);
  const [url, opts] = global.fetch.mock.calls[0];
  expect(url).toBe('https://api.test/api/v1/payment/user/order/payment/');
  expect(JSON.parse(opts.body)).toEqual(corps);
});

test('payOrderApi : délai dépassé => erreur TIMEOUT remontée, pas de renvoi du paiement', async () => {
  global.fetch = jest.fn(async () => { throw Object.assign(new Error('Aborted'), { name: 'AbortError' }); });
  const pay = require('../services/payment');
  await expect(pay.payOrderApi({ orderId: '42' })).rejects.toMatchObject({ code: 'TIMEOUT' });
  expect(global.fetch).toHaveBeenCalledTimes(1);
});
