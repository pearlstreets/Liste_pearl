// Signaler un avis ou bloquer son auteur : logique pure, service et étapes.
const mockStock = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k) => (mockStock.has(k) ? mockStock.get(k) : null),
    setItem: async (k, v) => void mockStock.set(k, v),
  },
}));
const mockApi = jest.fn();
jest.mock('../services/api', () => ({ apiJsonWithStatus: (...a) => mockApi(...a), getTokens: async () => null }));
const A = require('../lib/menus/avis');
const S = require('../services/avisRecettes');

const avis = (id) => ({ id, note: 4, texte: 'x', prenom: 'Zoé', created_at: '2027-01-01' });
const reponse = (ids) => ({ ok: true, status: 200, data: { nombre: ids.length, repartition: { 4: ids.length }, avis: ids.map(avis) } });

beforeEach(() => {
  mockStock.clear();
  mockApi.mockReset();
  S.oublierAvis('r1');
});

test('avis retiré puis remis à sa place, sans doublon', () => {
  const l = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const sans = A.sansAvis(l, [2]);
  expect(sans).toEqual([{ id: 1 }, { id: 3 }]);
  expect(A.remettreAvis(sans, { id: 2 }, 1)).toEqual(l);
  expect(A.remettreAvis(l, { id: 2 }, 0)).toBe(l);
  expect(A.remettreAvis([], { id: 2 }, -1)).toEqual([{ id: 2 }]);
});

test('valeur stockée corrompue tolérée, liste bornée', () => {
  expect(A.signalesPropres('{x')).toEqual([]);
  expect(A.signalesPropres('{"a":1}')).toEqual([]);
  expect(A.signalesPropres(null)).toEqual([]);
  expect(A.signalesPropres(JSON.stringify(Array.from({ length: 300 }, (_, i) => i)))).toHaveLength(A.SIGNALES_MAX);
});

test('avis signalé : motif envoyé, plus montré aux lectures suivantes', async () => {
  mockApi.mockResolvedValueOnce({ ok: true, status: 200, data: { id: 2, signale: true } });
  await S.signalerAvis('r1', 2, 'spam');
  expect(mockApi.mock.calls[0].slice(0, 3)).toEqual(['POST', '/users/list-menus/avis/2/signaler/', { motif: 'spam' }]);
  mockApi.mockResolvedValueOnce(reponse([1, 2, 3]));
  expect((await S.lireAvis('r1')).avis.map((a) => a.id)).toEqual([1, 3]);
});

test('échec : erreur levée, rien de masqué', async () => {
  mockApi.mockResolvedValueOnce({ ok: false, status: 500, data: null });
  await expect(S.signalerAvis('r1', 2, 'autre')).rejects.toMatchObject({ code: 'network' });
  expect(mockStock.size).toBe(0);
  mockApi.mockResolvedValueOnce({ ok: false, status: 401, data: null });
  await expect(S.bloquerAuteur(2)).rejects.toMatchObject({ code: 'auth' });
});

test('auteur bloqué : avis relus au serveur, cache vidé', async () => {
  mockApi.mockResolvedValueOnce(reponse([1, 2]));
  await S.lireAvis('r1');
  mockApi.mockResolvedValueOnce({ ok: true, status: 200, data: { bloque: true } });
  await S.bloquerAuteur(2);
  mockApi.mockResolvedValueOnce(reponse([1]));
  expect((await S.lireAvis('r1')).avis).toHaveLength(1);
});
