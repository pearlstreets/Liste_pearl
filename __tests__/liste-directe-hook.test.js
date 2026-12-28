// useListeDirecte : rythme, pause en arrière-plan, arrêt, échecs, relectures. React réduit à un seul rendu.
let mockNettoyage;
jest.mock('react', () => ({ useRef: (v) => ({ current: v }), useEffect: (f) => { mockNettoyage = f(); } }));
let mockAppel;
const mockEtat = { currentState: 'active' };
jest.mock('react-native', () => ({
  AppState: {
    get currentState() { return mockEtat.currentState; },
    addEventListener: (_n, f) => { mockAppel = f; return { remove: () => { mockAppel = null; } }; },
  },
}));
const mockVersions = jest.fn();
jest.mock('../services/sharedLists', () => ({ getVersionsListes: (...a) => mockVersions(...a) }));

const { useListeDirecte } = require('../screens/list/useListeDirecte');

const rep = (d) => ({ ok: true, status: 200, data: { status: true, data: { mine: 1, lists: { 9: 1 }, granted: 1, interval_ms: 3000, ...d } } });
let a;
let occupe;
const avancer = (ms) => jest.advanceTimersByTimeAsync(ms);
// React est simulé : le hook s'appelle ici comme une simple fonction.
const demarrer = useListeDirecte;
const lancer = (actif = true) => demarrer(actif, a);

beforeEach(() => {
  jest.useFakeTimers();
  mockEtat.currentState = 'active';
  mockNettoyage = undefined;
  occupe = false;
  mockVersions.mockReset().mockResolvedValue(rep());
  a = {
    occupe: () => occupe,
    lireConnu: () => ({ mine: 1, listes: [{ share_id: 9, version: 1 }] }),
    onMaListe: jest.fn(), onRecues: jest.fn(async () => true), onAcces: jest.fn(),
  };
});
afterEach(() => { if (mockNettoyage) mockNettoyage(); jest.useRealTimers(); });

test('inactif : aucune lecture', async () => {
  lancer(false);
  await avancer(60000);
  expect(mockVersions).not.toHaveBeenCalled();
});
test('une lecture toutes les 3 s, rien relu sans changement', async () => {
  lancer();
  await avancer(9000);
  expect(mockVersions).toHaveBeenCalledTimes(3);
  expect(a.onMaListe).not.toHaveBeenCalled();
  expect(a.onRecues).not.toHaveBeenCalled();
});
test('changement : relu une seule fois pour le même état', async () => {
  mockVersions.mockResolvedValue(rep({ mine: 2, lists: { 9: 2 } }));
  lancer();
  await avancer(9000);
  expect(a.onMaListe).toHaveBeenCalledTimes(1);
  expect(a.onRecues).toHaveBeenCalledTimes(1);
});
test('relecture des listes reçues ratée : refaite', async () => {
  a.onRecues.mockResolvedValueOnce(false);
  mockVersions.mockResolvedValue(rep({ lists: { 9: 2 } }));
  lancer();
  await avancer(9000);
  expect(a.onRecues).toHaveBeenCalledTimes(2);
});
test('relecture des listes reçues toujours ratée : attente doublée', async () => {
  a.onRecues.mockResolvedValue(false);
  mockVersions.mockResolvedValue(rep({ lists: { 9: 2 } }));
  lancer();
  await avancer(12500);
  expect(a.onRecues).toHaveBeenCalledTimes(3); // 3, 6 et 12 s
  expect(mockVersions).toHaveBeenCalledTimes(4); // les versions restent lues
});
test('modification en cours : on attend, puis le changement est vu', async () => {
  occupe = true;
  mockVersions.mockResolvedValue(rep({ mine: 2 }));
  lancer();
  await avancer(6000);
  expect(mockVersions).not.toHaveBeenCalled();
  occupe = false;
  await avancer(3000);
  expect(a.onMaListe).toHaveBeenCalledTimes(1);
});
test('accès gagné ou perdu : signalé, pas à la première lecture', async () => {
  lancer();
  await avancer(3000);
  expect(a.onAcces).not.toHaveBeenCalled();
  mockVersions.mockResolvedValue(rep({ granted: 2 }));
  await avancer(6000);
  expect(a.onAcces).toHaveBeenCalledTimes(1);
});
test.each([['404', { ok: false, status: 404 }], ['intervalle 0', rep({ interval_ms: 0 })]])('%s : arrêt', async (_n, r) => {
  mockVersions.mockResolvedValue(r);
  lancer();
  await avancer(120000);
  expect(mockVersions).toHaveBeenCalledTimes(1);
});
test('intervalle du serveur suivi, 2 s au moins', async () => {
  mockVersions.mockResolvedValue(rep({ interval_ms: 100 }));
  lancer();
  await avancer(3000 + 2000 * 2);
  expect(mockVersions).toHaveBeenCalledTimes(3);
});
test('échecs : attente doublée, 60 s au plus, puis retour à 3 s', async () => {
  mockVersions.mockRejectedValue(new Error('réseau'));
  lancer();
  await avancer(3000);
  await avancer(5999);
  expect(mockVersions).toHaveBeenCalledTimes(1);
  await avancer(1);
  expect(mockVersions).toHaveBeenCalledTimes(2);
  await avancer(12000 + 24000 + 48000);
  expect(mockVersions).toHaveBeenCalledTimes(5);
  mockVersions.mockResolvedValue(rep());
  await avancer(60000);
  expect(mockVersions).toHaveBeenCalledTimes(6);
  await avancer(3000);
  expect(mockVersions).toHaveBeenCalledTimes(7);
});
test('arrière-plan : arrêté ; retour : lu tout de suite', async () => {
  lancer();
  mockAppel('background');
  await avancer(60000);
  expect(mockVersions).not.toHaveBeenCalled();
  mockAppel('active');
  await avancer(0);
  expect(mockVersions).toHaveBeenCalledTimes(1);
});
test('écran quitté pendant une lecture : plus rien', async () => {
  let finir;
  mockVersions.mockImplementation(() => new Promise((r) => { finir = r; }));
  lancer();
  await avancer(3000);
  mockNettoyage();
  finir(rep({ mine: 2 }));
  await avancer(60000);
  expect(a.onMaListe).not.toHaveBeenCalled();
  expect(mockVersions).toHaveBeenCalledTimes(1);
  expect(mockAppel).toBeNull();
});
