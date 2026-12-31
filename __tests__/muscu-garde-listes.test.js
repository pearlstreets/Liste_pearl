// Coachs et salles de l'accueil Sport : dernière liste gardée sur le téléphone, relue une fois par session (31/12).
const mockStore = new Map();
const mockEcoute = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (k) => (mockStore.has(k) ? mockStore.get(k) : null),
  setItem: async (k, v) => void mockStore.set(k, v),
  removeItem: async (k) => void mockStore.delete(k),
}));
jest.mock('react-native', () => ({
  DeviceEventEmitter: { addListener: (ev, f) => (mockEcoute[ev] = f) },
}));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, ESPACE: {}, TAILLES: {}, RAYON: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: () => ({}) }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/menus/muscu/kit', () => ({ MAX_FONT: 1.3 }));
jest.mock('../components/menus/muscu/SectionAccueil', () => () => null);
jest.mock('../components/menus/muscu/RangeePearl', () => () => null);
jest.mock('../components/menus/muscu/LieuxAutour', () => () => null);
jest.mock('../components/menus/usePearl', () => ({ useKnownPlace: () => null }));
const mockLire = jest.fn();
jest.mock('../services/products', () => ({ getShopsByCategory: (...a) => mockLire(...a) }));

const boutique = (id, sous) => ({
  id,
  name: `B${id}`,
  products: [{ id: `${id}-${sous}`, price: 10, image: '', subcategorySlug: sous, description: 'long' }],
});
const serveur = (par) => mockLire.mockImplementation(async (_c, { subcategory: s }) => par[s] || []);
const ids = (l) => l.map((x) => x.id).sort();
let S;
let C;
const lancement = () => {
  jest.resetModules();
  S = require('../components/menus/muscu/SallesPearl');
  C = require('../components/menus/muscu/CoachsPearl');
};
const attendre = () => new Promise((r) => setImmediate(r));

beforeEach(() => {
  mockStore.clear();
  mockLire.mockReset();
  lancement();
});

it('lancement suivant : aperçu sans réseau, puis une seule relecture par session', async () => {
  serveur({
    sports_coaching: [boutique(9, 'sports_coaching')],
    yoga: [boutique(1, 'yoga'), boutique(9, 'yoga')],
  });
  await Promise.all([S.lireSalles(), C.lireCoachs()]);
  // Les coachs ne sont lus qu'une fois pour les deux rubriques.
  expect(mockLire).toHaveBeenCalledTimes(8);
  await attendre();
  expect(mockStore.get('muscu:salles:v1')).not.toContain('long');

  lancement();
  mockLire.mockClear();
  expect(ids(await S.sallesGardees())).toEqual([1]);
  expect(ids(await C.coachsGardes())).toEqual([9]);
  expect(mockLire).not.toHaveBeenCalled();
  serveur({ yoga: [boutique(2, 'yoga')] });
  expect(ids(await S.lireSalles())).toEqual([2]);
  const n = mockLire.mock.calls.length;
  await S.lireSalles();
  expect(mockLire).toHaveBeenCalledTimes(n);
});

it('relecture partielle ou en panne : une source vide garde sa dernière liste', async () => {
  serveur({ yoga: [boutique(1, 'yoga')], crossfit: [boutique(2, 'crossfit')] });
  await S.lireSalles();
  await attendre();
  lancement();
  serveur({ yoga: [boutique(3, 'yoga')] });
  expect(ids(await S.lireSalles())).toEqual([2, 3]);
  await attendre();
  lancement();
  mockLire.mockRejectedValue(new Error('hors ligne'));
  expect(ids(await S.lireSalles())).toEqual([2, 3]);
});

it('plus de 24 h : ignorée', async () => {
  const at = Date.now() - 25 * 3600000;
  mockStore.set('muscu:coachs:v1', JSON.stringify({ at, liste: [boutique(9, 'sports_coaching')] }));
  mockStore.set('muscu:salles:v1', JSON.stringify({ yoga: { at, liste: [boutique(1, 'yoga')] } }));
  expect(await C.coachsGardes()).toEqual([]);
  expect(await S.sallesGardees()).toEqual([]);
});

it('déconnexion pendant la lecture : rien n’est écrit, la mémoire est vidée', async () => {
  let repondre;
  mockLire.mockReturnValue(new Promise((r) => (repondre = r)));
  const p = C.lireCoachs();
  mockEcoute.USER_DATA_CLEARED();
  repondre([boutique(9, 'sports_coaching')]);
  await p;
  await attendre();
  expect(mockStore.size).toBe(0);
  serveur({});
  expect(await C.lireCoachs()).toEqual([]);
});

it('l’exercice qui vient est téléchargé pendant le repos, sans démarrer', () => {
  const lire = (f) =>
    require('fs').readFileSync(require('path').join(__dirname, '../components/menus/muscu', f), 'utf8');
  expect(lire('WorkoutScreen.js')).toMatch(/playing=\{!player && !rest\}\s+precharger=\{!!rest\}/);
  const anim = lire('AnimLoop.js');
  expect(anim).toContain('if ((!active && !precharger) || !key || ready) return undefined;');
  expect(anim).toContain('[active, precharger, key, ready, uris]');
});
