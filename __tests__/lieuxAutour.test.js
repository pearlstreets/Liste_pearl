// Salles autour de soi : position du téléphone, ville inconnue, boutiques de la bonne ville (31/12).
import * as L from 'expo-location';
import { lireLieux, perlesAutour } from '../lib/menus/salles';
import { lirePosition } from '../components/menus/muscu/LieuxAutour';

jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, Linking: {} }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({}) }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, ESPACE: {}, RAYON: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: () => ({}) }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/ui/Squelette', () => ({}));
jest.mock('../components/menus/muscu/kit', () => ({}));
jest.mock('../services/api', () => ({ apiGet: jest.fn() }));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

beforeEach(() => jest.resetAllMocks());

it('position acceptée : le point et la ville où l’on est', async () => {
  L.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  L.getLastKnownPositionAsync.mockResolvedValue({ coords: { latitude: 45.76, longitude: 4.83 } });
  L.reverseGeocodeAsync.mockResolvedValue([{ city: 'Lyon', postalCode: '69001' }]);
  expect(await lirePosition()).toEqual({
    lat: 45.76,
    lng: 4.83,
    city: 'Lyon',
    postalCode: '69001',
  });
});

it('position refusée : null, sans insister', async () => {
  L.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
  expect(await lirePosition()).toBeNull();
  expect(L.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

it('position introuvable : null au bout de 10 s, jamais une attente sans fin', async () => {
  jest.useFakeTimers();
  L.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  L.getLastKnownPositionAsync.mockResolvedValue(null);
  L.getCurrentPositionAsync.mockReturnValue(new Promise(() => {}));
  const p = lirePosition();
  await jest.advanceTimersByTimeAsync(10000);
  expect(await p).toBeNull();
  jest.useRealTimers();
});

it('ville inconnue : on redemande la ville ; réponse illisible : panne', () => {
  expect(lireLieux({ statusCode: 400, data: { code: 'ville' } }).etat).toBe('position');
  expect(lireLieux({ statusCode: 503, data: { code: 'indisponible' } }).etat).toBe('panne');
  expect(lireLieux(null).etat).toBe('panne');
  expect(lireLieux({ statusCode: 200, data: { lieux: [] } }).etat).toBe('ok');
});

it('boutiques Pearl Streets de la ville cherchée seulement', () => {
  const b = (name, address, genres = ['salle']) => ({ name, address, genres });
  const l = [
    b('Paris', '1 rue A, 75011 Paris'),
    b('Lyon', '1 rue B, 69001 Lyon'),
    b('Danse', '1 rue C, 69001 Lyon', ['danse']),
  ];
  const noms = (autour) => perlesAutour(l, 'salle', autour).map((x) => x.name);
  expect(noms({ city: 'Lyon', postalCode: '' })).toEqual(['Lyon']);
  expect(noms({ city: '', postalCode: '' })).toEqual([]);
});
