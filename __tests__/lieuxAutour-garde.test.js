// Salles autour de soi : la dernière liste s'affiche dès l'ouverture, puis se relit sans la retirer (31/12).
import * as L from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiGet } from '../services/api';
import LieuxAutour from '../components/menus/muscu/LieuxAutour';

// React réduit à un seul composant : états gardés d'un rendu à l'autre, effets joués une fois.
const mockR = { cases: [], i: 0, effets: [] };
jest.mock('react', () => {
  const vrai = jest.requireActual('react');
  const une = (init) => {
    const k = mockR.i++;
    if (!(k in mockR.cases)) mockR.cases[k] = init();
    return k;
  };
  const faux = {
    ...vrai,
    memo: (c) => c,
    useRef: (v) => mockR.cases[une(() => ({ current: v }))],
    useMemo: (f) => f(),
    useCallback: (f) => mockR.cases[une(() => f)],
    useState: (v) => {
      const k = une(() => v);
      return [
        mockR.cases[k],
        (x) => {
          mockR.cases[k] = typeof x === 'function' ? x(mockR.cases[k]) : x;
        },
      ];
    },
    useEffect: (f) => une(() => mockR.effets.push(f)),
  };
  return { ...faux, __esModule: true, default: faux };
});
jest.mock('react-native', () => ({
  Platform: { OS: 'ios' },
  Linking: {},
  Keyboard: { dismiss: () => {} },
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
  View: 'View',
  useWindowDimensions: () => ({ height: 800 }),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: 'fr' } }) }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, ESPACE: {}, RAYON: {} }));
jest.mock('../components/ui/apparence', () => ({ creerStyles: () => ({}) }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/Squelette', () => ({ Squelette: 'Squelette', BlocSquelette: 'Bloc' }));
jest.mock('../components/menus/muscu/kit', () => ({ Sheet: 'Sheet', BlackButton: 'BlackButton' }));
jest.mock('../components/menus/muscu/PhotoLieu', () => 'PhotoLieu');
jest.mock('../components/menus/muscu/RepereLieu', () => 'RepereLieu');
jest.mock('../components/menus/muscu/cartesNatives', () => ({ cartesNatives: () => null }));
jest.mock('../services/api', () => ({ apiGet: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map();
  return {
    __esModule: true,
    default: {
      m,
      getItem: async (k) => (m.has(k) ? m.get(k) : null),
      setItem: async (k, v) => void m.set(k, v),
      removeItem: async (k) => void m.delete(k),
    },
  };
});
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(),
}));

const CLE = 'muscu:lieux:v1:salle';
const LYON = { lat: 45.761234, lng: 4.831234 };
const liste = (nom) => ({ centre: LYON, lieux: [{ id: nom, nom, distance_m: 300, ...LYON }] });
const ok = (nom) => ({ statusCode: 200, data: liste(nom) });
const garder = (plus = {}) =>
  AsyncStorage.m.set(
    CLE,
    JSON.stringify({
      at: Date.now() - 3600000,
      rep: liste('Ancienne'),
      ici: { lat: 45.761, lng: 4.831 },
      adresse: { city: 'Lyon', postalCode: '69001' },
      profil: '',
      ...plus,
    })
  );
const enregistre = () => JSON.parse(AsyncStorage.m.get(CLE) || 'null');
const attendre = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
const rendre = (lieu = null) => {
  mockR.i = 0;
  const arbre = LieuxAutour({
    t: (k, o) => (o && o.ville ? `${k} ${o.ville}` : k),
    genre: 'salle',
    boutiques: [],
    lieu,
    onClose: () => {},
  });
  mockR.effets.splice(0).forEach((f) => f());
  return JSON.stringify(arbre);
};
const ouvrir = async (lieu) => {
  rendre(lieu);
  await attendre();
  return rendre(lieu);
};
const jamais = () => new Promise(() => {});
const position = ({ lat, lng }) =>
  L.getLastKnownPositionAsync.mockResolvedValue({ coords: { latitude: lat, longitude: lng } });

beforeEach(() => {
  jest.useFakeTimers();
  jest.resetAllMocks();
  mockR.cases = [];
  mockR.effets = [];
  AsyncStorage.m.clear();
  L.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
  L.reverseGeocodeAsync.mockResolvedValue([{ city: 'Lyon', postalCode: '69001' }]);
  position(LYON);
});
afterEach(() => jest.useRealTimers());

it('première ouverture : attente, puis liste gardée avec une position arrondie et sa ville', async () => {
  apiGet.mockResolvedValue(ok('Neuve'));
  expect(rendre()).toContain('Squelette');
  await attendre();
  expect(rendre()).toContain('Neuve');
  expect(enregistre()).toMatchObject({
    ici: { lat: 45.761, lng: 4.831 },
    adresse: { city: 'Lyon' },
    rep: { lieux: [{ nom: 'Neuve' }] },
  });
});

it('réouverture : la liste gardée tout de suite, remplacée par la réponse', async () => {
  garder();
  let repondre;
  apiGet.mockReturnValue(new Promise((r) => (repondre = r)));
  const html = await ouvrir();
  expect(html).toContain('Ancienne');
  expect(html).toContain('muscu.salles_autour Lyon');
  expect(html).not.toContain('Squelette');
  repondre(ok('Neuve'));
  await attendre();
  expect(rendre()).toContain('Neuve');
});

it('réseau en panne ou ville illisible : la liste et sa ville restent', async () => {
  garder();
  apiGet.mockResolvedValue({ statusCode: 503, data: {} });
  L.reverseGeocodeAsync.mockRejectedValue(new Error('x'));
  const html = await ouvrir();
  expect(html).toContain('Ancienne');
  expect(html).toContain('muscu.salles_autour Lyon');
  expect(html).not.toContain('muscu.salles_panne');
});

it('autre ville : l’ancienne garde son nom jusqu’à la nouvelle liste, puis tout change', async () => {
  garder();
  position({ lat: 48.857, lng: 2.352 });
  L.reverseGeocodeAsync.mockResolvedValue([{ city: 'Paris', postalCode: '75001' }]);
  let repondre;
  apiGet.mockReturnValue(new Promise((r) => (repondre = r)));
  expect(await ouvrir()).toContain('muscu.salles_autour Lyon');
  repondre(ok('Parisienne'));
  await attendre();
  const html = rendre();
  expect(html).toContain('Parisienne');
  expect(html).toContain('muscu.salles_autour Paris');
  expect(enregistre().adresse.city).toBe('Paris');
});

it('localisation retirée : liste effacée, retour à la demande de ville', async () => {
  garder();
  L.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
  const html = await ouvrir();
  expect(html).toContain('muscu.salles_position');
  expect(html).not.toContain('Ancienne');
  expect(enregistre()).toBeNull();
});

it('trop ancienne, ou ville du profil changée : pas montrée', async () => {
  L.getLastKnownPositionAsync.mockImplementation(jamais);
  L.getCurrentPositionAsync.mockImplementation(jamais);
  garder({ at: Date.now() - 8 * 24 * 3600000 });
  expect(await ouvrir()).toContain('Squelette');
  mockR.cases = [];
  garder({ ici: null, profil: 'Nice' });
  expect(await ouvrir({ city: 'Lyon' })).toContain('Squelette');
  mockR.cases = [];
  expect(await ouvrir({ city: 'Nice' })).toContain('Ancienne');
});

it('ville tapée : jamais enregistrée', async () => {
  L.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: false });
  await ouvrir();
  apiGet.mockResolvedValue(ok('Tapée'));
  const trouver = (n) => {
    if (!n || typeof n !== 'object') return null;
    if (Array.isArray(n)) return n.reduce((a, x) => a || trouver(x), null);
    return n.type === 'TextInput' ? n : trouver(n.props && n.props.children);
  };
  const arbre = () => {
    mockR.i = 0;
    return LieuxAutour({ t: (k) => k, genre: 'salle', boutiques: [], lieu: null });
  };
  trouver(arbre()).props.onChangeText('Brest');
  trouver(arbre()).props.onSubmitEditing();
  await attendre();
  expect(rendre()).toContain('Tapée');
  expect(enregistre()).toBeNull();
});
