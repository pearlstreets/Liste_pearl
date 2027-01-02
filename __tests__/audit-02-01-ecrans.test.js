// Audit du 02/01/2027, écrans : mots de passe, lecteur d'écran, panier, commandes, confidentialité, appareil photo.
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  MediaTypeOptions: { Images: 'Images' },
}));
jest.mock('react-native', () => ({
  Alert: { alert: jest.fn() },
  AccessibilityInfo: { announceForAccessibility: jest.fn() },
}));
jest.mock('../i18n', () => ({ __esModule: true, default: { t: (k) => k } }));

const fs = require('fs');
const path = require('path');
const ImagePicker = require('expo-image-picker');
const { Alert, AccessibilityInfo } = require('react-native');
const { openCamera } = require('../utils/openCamera');
const { annoncer } = require('../utils/annoncer');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const LANGUES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];
const textes = (l) => JSON.parse(lire(`locales/${l}.json`));

beforeEach(() => jest.clearAllMocks());

describe('appareil photo', () => {
  test('ouverture impossible : message clair et aucune photo', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ status: 'granted' });
    ImagePicker.launchCameraAsync.mockRejectedValue(new Error('no camera'));
    await expect(openCamera()).resolves.toBeNull();
    expect(Alert.alert).toHaveBeenCalledWith('listScreen.scan', 'camera.openError');
  });

  test('photo prise, annulée ou refusée : comme avant', async () => {
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ status: 'granted' });
    ImagePicker.launchCameraAsync.mockResolvedValueOnce({ assets: [{ uri: 'file:///a.jpg' }] }).mockResolvedValueOnce({ canceled: true });
    expect(await openCamera()).toBe('file:///a.jpg');
    expect(await openCamera()).toBeNull();
    expect(Alert.alert).not.toHaveBeenCalled();
    ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ status: 'denied' });
    expect(await openCamera()).toBeNull();
    expect(Alert.alert).toHaveBeenCalledWith('camera.permissionDenied', 'camera.enableCameraSettings');
  });
});

describe('mots de passe', () => {
  test('une seule règle pour l’inscription, l’oubli et le changement', () => {
    for (const f of ['screens/auth/AuthScreen.js', 'screens/auth/MotDePasseOublie.js', 'screens/profile/modales/SecuriteCompte.js']) {
      expect(lire(f)).toContain('!PASSWORD_INSCRIPTION_RE.test(');
      expect(lire(f)).not.toMatch(/\bPASSWORD_RE\b|@\$!%/);
    }
  });

  test.each(LANGUES)('%s : le message ne limite plus les caractères spéciaux', (l) => {
    const { auth } = textes(l);
    for (const c of ['errorPasswordRule', 'passwordRuleHint']) {
      expect(auth[c]).toContain('8');
      expect(auth[c]).not.toContain('@$!');
    }
  });
});

describe('lecteur d’écran', () => {
  test('annoncer : dit le texte, jamais un texte vide', () => {
    annoncer('');
    expect(AccessibilityInfo.announceForAccessibility).not.toHaveBeenCalled();
    annoncer('Code invalide');
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Code invalide');
  });

  test('connexion, inscription et mot de passe oublié : chaque refus est annoncé', () => {
    const auth = lire('screens/auth/AuthScreen.js');
    expect(auth).toContain('setErrorBrut(texte); annoncer(texte);');
    expect(auth).toContain("annoncer(t('auth.cguErreur'))");
    expect(auth.match(/montrerErreursChamps\((\{ email|fe\))/g)).toHaveLength(4);
    expect(lire('screens/auth/MotDePasseOublie.js')).toContain('setErreurBrut(texte); annoncer(texte);');
  });

  test('panier : la case d’une boutique dit son état', () => {
    const src = lire('screens/cart/CartScreen.js');
    expect(src).toContain("accessibilityRole=\"checkbox\" accessibilityState={{ checked: toutCoche ? true : someSelected ? 'mixed' : false, disabled: cochables.length === 0 }}");
    expect(src).toContain('<TouchableOpacity accessible={false} onPress={() => toggleShopSelection(group)}');
  });

  test('commandes : retour, croix et étoiles ont un libellé', () => {
    for (const f of ['screens/cart/orders/DetailCommande.js', 'screens/cart/OrderTracker.js', 'screens/cart/CartScreen.js']) {
      // Balise entière : les props peuvent tenir sur deux lignes.
      const boutons = lire(f).split('<TouchableOpacity ').slice(1).map((b) => b.split('<Ionicons')[0]).filter((b) => /style=\{\w+\.(closeBtn|modalBack)\}/.test(b));
      expect(boutons.length).toBeGreaterThan(0);
      boutons.forEach((l) => expect(l).toMatch(/accessibilityRole="button" accessibilityLabel=/));
    }
    expect(lire('screens/cart/orders/DetailCommande.js')).toContain('accessibilityLabel={`${v} / 5`} hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}');
  });
});

describe('confidentialité', () => {
  test('ligne du groupe Plus, pour tous, sans passer par les menus', () => {
    const profil = lire('screens/profile/ProfileScreen.js');
    const plus = profil.slice(profil.indexOf("'profile.groupePlus'"));
    expect(plus.indexOf('ouvrirConfidentialite')).toBeGreaterThan(-1);
    expect(plus.indexOf('ouvrirConfidentialite')).toBeLessThan(plus.indexOf('{isAuth ? ('));
    const page = lire('screens/profile/modales/ModaleConfidentialite.js');
    expect(page).toContain('<PrivacySection connected={false} />');
    expect(page).not.toContain('onboarded');
  });

  test.each(LANGUES)('%s : textes présents', (l) => {
    const d = textes(l);
    expect(d.profile.confidentialite).toBeTruthy();
    expect(d.profile.confidentialiteAide).toBeTruthy();
    expect(d.camera.openError).toBeTruthy();
  });
});
