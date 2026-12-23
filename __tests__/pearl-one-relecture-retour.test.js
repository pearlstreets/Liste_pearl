// Pearl One : au retour de la page d'abonnement du site, le statut est relu et le pop-up se ferme.
const mockCases = [];
let mockI = 0;
const mockEffets = [];
const mockMemes = (a, b) => !!a && !!b && a.length === b.length && a.every((x, i) => x === b[i]);
jest.mock('react', () => ({
  useRef: (v) => (mockCases[mockI] = mockCases[mockI] || { current: v }) && mockCases[mockI++],
  useCallback: (f, deps) => {
    const i = mockI++;
    if (!mockCases[i] || !mockMemes(mockCases[i].deps, deps)) mockCases[i] = { deps, f };
    return mockCases[i].f;
  },
  useEffect: (f, deps) => {
    const i = mockI++;
    const avant = mockCases[i];
    if (avant && mockMemes(avant.deps, deps)) return;
    mockCases[i] = { deps, fin: null };
    mockEffets.push(() => {
      if (avant && avant.fin) avant.fin();
      mockCases[i].fin = f() || null;
    });
  },
}));
let mockEcoute = null;
jest.mock('react-native', () => ({
  AppState: {
    addEventListener: (_, f) => {
      mockEcoute = f;
      return { remove: () => { if (mockEcoute === f) mockEcoute = null; } };
    },
  },
}));
jest.mock('../services/pearlOne', () => ({ lireDroitsPearlOne: jest.fn() }));

import { lireDroitsPearlOne } from '../services/pearlOne';
import { useRelectureAuRetour } from '../components/menus/pearlOne/useRelectureAuRetour';

const fermer = jest.fn();
const rendre = (visible) => {
  mockI = 0;
  // eslint-disable-next-line react-hooks/rules-of-hooks
  useRelectureAuRetour(visible, fermer);
  mockEffets.splice(0).forEach((f) => f());
};
const demonter = () => mockCases.forEach((c) => c && c.fin && c.fin());
const avancer = (ms) => jest.advanceTimersByTimeAsync(ms);
const forcees = () => lireDroitsPearlOne.mock.calls.filter(([o]) => o && o.forcer).length;
let membre;

beforeEach(() => {
  jest.useFakeTimers();
  mockCases.length = 0;
  fermer.mockClear();
  membre = false;
  lireDroitsPearlOne.mockReset().mockImplementation(async () => ({ membre }));
});
afterEach(() => {
  demonter();
  jest.useRealTimers();
});

const ouvrirPuisPartir = async () => {
  rendre(true);
  await avancer(0);
  mockEcoute('inactive');
  mockEcoute('background');
};

test('abonnement actif au retour : une seule lecture forcée, pop-up fermé', async () => {
  await ouvrirPuisPartir();
  membre = true;
  mockEcoute('active');
  await avancer(20000);
  expect(fermer).toHaveBeenCalledTimes(1);
  expect(forcees()).toBe(1);
});

test('paiement confirmé avec retard : relu quelques secondes plus tard', async () => {
  await ouvrirPuisPartir();
  mockEcoute('active');
  await avancer(1000);
  expect(fermer).not.toHaveBeenCalled();
  membre = true;
  await avancer(4000);
  expect(fermer).toHaveBeenCalledTimes(1);
});

test('pas abonné ou hors ligne : le pop-up reste, trois lectures au plus', async () => {
  await ouvrirPuisPartir();
  lireDroitsPearlOne.mockImplementation(async () => { throw new Error('réseau'); });
  mockEcoute('active');
  await avancer(60000);
  expect(fermer).not.toHaveBeenCalled();
  expect(forcees()).toBe(3);
});

test('déjà membre à l’ouverture (il compare) : le pop-up ne se ferme pas seul', async () => {
  membre = true;
  await ouvrirPuisPartir();
  mockEcoute('active');
  await avancer(20000);
  expect(forcees()).toBe(1);
  expect(fermer).not.toHaveBeenCalled();
});

test('pop-up fermé avant de partir ou écran quitté : aucune lecture forcée', async () => {
  rendre(true);
  rendre(false);
  mockEcoute('background');
  mockEcoute('active');
  await avancer(20000);
  expect(forcees()).toBe(0);
  rendre(true);
  await avancer(0);
  mockEcoute('background');
  mockEcoute('active');
  demonter();
  await avancer(20000);
  expect(forcees()).toBe(0);
});
