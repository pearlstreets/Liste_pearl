// Connexion Google et Apple : un geste, compte créé si besoin ; boutons cachés
// quand l'app installée n'a pas les modules natifs ou l'identifiant Google.
let mockPlateforme = 'ios';
let mockExtra = {};
let mockNatifs = { apple: true, google: true };
const mockSignInApple = jest.fn();
const mockGoogle = { configure: jest.fn(), hasPlayServices: jest.fn(), signIn: jest.fn(), signOut: jest.fn(() => Promise.resolve()) };
jest.mock('react-native', () => ({
  Platform: { get OS() { return mockPlateforme; } },
  TurboModuleRegistry: { get: () => (mockNatifs.google ? {} : null) },
  NativeModules: {},
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { get expoConfig() { return { extra: mockExtra }; } } }));
jest.mock('../lib/natif/charger', () => ({
  chargerNatif: () => (mockNatifs.apple ? { signInAsync: mockSignInApple, AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 } } : null),
}));
jest.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: mockGoogle }), { virtual: true });
jest.mock('../services/api', () => ({ apiPost: jest.fn() }));
jest.mock('../services/auth', () => ({ finaliserConnexion: jest.fn(async (d) => (d && d.status ? { success: true, user: d.user } : { success: false, message: '', accountStatus: '' })) }));

const { apiPost } = require('../services/api');
const { appleDisponible, googleDisponible, connecterAvec } = require('../services/connexionSociale');

const GOOGLE = { connexionGoogle: { webClientId: 'web', iosClientId: 'ios', android: true } };

beforeEach(() => {
  mockPlateforme = 'ios'; mockExtra = GOOGLE; mockNatifs = { apple: true, google: true };
  apiPost.mockReset(); mockSignInApple.mockReset(); mockGoogle.signIn.mockReset();
});

test('boutons cachés sans module natif, sans identifiant Google, et Apple jamais sur Android', () => {
  expect([appleDisponible(), googleDisponible()]).toEqual([true, true]);
  mockNatifs = { apple: false, google: false };
  expect([appleDisponible(), googleDisponible()]).toEqual([false, false]);
  mockNatifs = { apple: true, google: true };
  mockExtra = { connexionGoogle: { webClientId: 'web', iosClientId: '', android: false } };
  expect(googleDisponible()).toBe(false);
  mockPlateforme = 'android';
  expect([appleDisponible(), googleDisponible()]).toEqual([false, false]);
});

test('Apple : jeton et nom envoyés, compte créé si besoin', async () => {
  mockSignInApple.mockResolvedValue({ identityToken: 'j', fullName: { givenName: 'Léa', familyName: 'B' } });
  apiPost.mockResolvedValue({ status: true, nouveau_compte: true, user: { id: 1 } });
  expect(await connecterAvec('apple', { langue: 'fr-FR' })).toMatchObject({ success: true, nouveau: true });
  expect(apiPost.mock.calls[0][0]).toBe('/users/login/');
  expect(apiPost.mock.calls[0][1]).toEqual({
    login_type: 'apple', social_token: 'j', creer_si_absent: true, termCondition: true, firstName: 'Léa', lastName: 'B', language: 'fr',
  });
});

test('annulation : rien envoyé, pas d’erreur', async () => {
  mockSignInApple.mockRejectedValue(Object.assign(new Error('x'), { code: 'ERR_REQUEST_CANCELED' }));
  expect(await connecterAvec('apple')).toEqual({ annule: true });
  mockGoogle.signIn.mockResolvedValue({ type: 'cancelled' });
  expect(await connecterAvec('google')).toEqual({ annule: true });
  expect(apiPost).not.toHaveBeenCalled();
});

test('Google : jeton envoyé ; sans jeton, échec sans appel', async () => {
  mockGoogle.signIn.mockResolvedValue({ type: 'success', data: { idToken: 'g', user: { givenName: 'Léa', familyName: null } } });
  apiPost.mockResolvedValue({ status: true, user: { id: 1 } });
  expect(await connecterAvec('google', { langue: 'en' })).toMatchObject({ success: true, nouveau: false });
  expect(apiPost.mock.calls[0][1]).toMatchObject({ login_type: 'google', social_token: 'g', firstName: 'Léa', lastName: '' });
  apiPost.mockClear();
  mockGoogle.signIn.mockResolvedValue({ type: 'success', data: { idToken: null, user: {} } });
  expect((await connecterAvec('google')).success).toBe(false);
  expect(apiPost).not.toHaveBeenCalled();
});

test('plugin Google : schéma ajouté seulement avec un identifiant', () => {
  const plugin = require('../plugins/withConnexionGoogle');
  const sans = { name: 'x', slug: 'x', extra: { connexionGoogle: { iosClientId: '' } } };
  expect(plugin(sans)).toBe(sans);
  expect(plugin({ name: 'x', slug: 'x', extra: { connexionGoogle: { iosClientId: '1-a.apps.googleusercontent.com' } } }).mods.ios.infoPlist).toBeDefined();
});
