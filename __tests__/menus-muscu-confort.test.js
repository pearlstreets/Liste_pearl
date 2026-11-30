// Confort Muscu : zones tactiles de 44 points, libellés lus par VoiceOver et TalkBack, bouton du démarrage
// remonté au-dessus du clavier et défilement vers le champ touché.
jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (o) => o.ios },
  StyleSheet: { create: (x) => x, hairlineWidth: 0.5, absoluteFill: {} },
  Alert: { alert: jest.fn() },
  Keyboard: { addListener: () => ({ remove() {} }), dismiss: jest.fn() },
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
  Modal: 'Modal',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  KeyboardAvoidingView: 'KeyboardAvoidingView',
  InputAccessoryView: 'InputAccessoryView',
  ImageBackground: 'ImageBackground',
  Image: 'Image',
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/menus/theme', () => ({ T: {}, TAILLES: {}, SERIF: 'serif' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../assets/muscu/hero-green.png', () => 1);
jest.mock('../assets/muscu/choice-green.png', () => 2);
jest.mock('../components/menus/muscu/MuscuContext', () => ({ useMuscu: () => ({}) }));
jest.mock('../components/menus/muscu/ProfileForm', () => ({
  parseNum: () => undefined,
  numText: () => '',
  numInput: (x) => x,
  useDecimalSep: () => ',',
}));
jest.mock('../lib/menus/muscuSetup', () => ({ defaultHome: () => ({}) }));

const {
  hitSlopFor,
  a11yLabel,
  MAX_FONT,
  MIN_TOUCH,
  rangeeSens,
} = require('../components/menus/muscu/kit');
const { keyboardLift, scrollToShow } = require('../components/menus/muscu/Onboarding');

describe('hitSlopFor', () => {
  test('atteint 44 points pour un petit bouton rond', () => {
    expect(hitSlopFor(34) * 2 + 34).toBeGreaterThanOrEqual(MIN_TOUCH);
    expect(hitSlopFor(28) * 2 + 28).toBeGreaterThanOrEqual(MIN_TOUCH);
  });
  test('garde la marge déjà donnée (6) aux boutons assez grands', () => {
    expect(hitSlopFor(40)).toBe(6);
    expect(hitSlopFor(62)).toBe(6);
  });
  test('bornée à 16 et sûre sur une taille absurde', () => {
    expect(hitSlopFor(2)).toBe(16);
    expect(hitSlopFor(undefined)).toBe(6);
    expect(hitSlopFor(-5)).toBe(6);
    expect(hitSlopFor('abc')).toBe(6);
  });
});

describe('a11yLabel', () => {
  test('assemble les textes non vides', () => {
    expect(a11yLabel('Squat', 'Quadriceps', 'Barre')).toBe('Squat, Quadriceps, Barre');
    expect(a11yLabel('Âge', '', null, undefined, ' ans ')).toBe('Âge, ans');
    expect(a11yLabel(4)).toBe('4');
  });
  test('undefined sans texte (un élément React n’est pas lu)', () => {
    expect(a11yLabel()).toBeUndefined();
    expect(a11yLabel(null, '', { type: 'View' })).toBeUndefined();
  });
});

test('plafond des polices du kit', () => {
  expect(MAX_FONT).toBe(1.3);
});

describe('keyboardLift', () => {
  test('hauteur cachée par le clavier, au-dessus de la barre d’onglets', () => {
    // Écran de 667 points, barre d'onglets de 88 : bas de la vue à 579 ; clavier + barre OK à 667 - 260.
    expect(keyboardLift(579, 407)).toBe(172);
  });
  test('0 sans recouvrement ou sans mesure', () => {
    expect(keyboardLift(400, 500)).toBe(0);
    expect(keyboardLift(NaN, 400)).toBe(0);
    expect(keyboardLift(579, undefined)).toBe(0);
  });
});

describe('scrollToShow', () => {
  test('champ déjà visible : aucun défilement', () => {
    expect(scrollToShow(100, 220, 0, 400)).toBeNull();
  });
  test('champ sous la zone visible : défile pour montrer son bas', () => {
    expect(scrollToShow(500, 620, 0, 300)).toBe(332);
  });
  test('champ au-dessus : défile pour montrer son haut', () => {
    expect(scrollToShow(100, 220, 300, 300)).toBe(88);
  });
  test('champ plus haut que la zone : montré par son haut', () => {
    expect(scrollToShow(500, 700, 0, 100)).toBe(488);
  });
  test('zone non mesurée : rien', () => {
    expect(scrollToShow(500, 620, 0, 0)).toBeNull();
    expect(scrollToShow(NaN, 620, 0, 300)).toBeNull();
  });
});

describe('rangeeSens (onglets et jours en arabe)', () => {
  test('arabe sans droite à gauche natif : rangée inversée', () => {
    expect(rangeeSens('ar', false)).toEqual({ flexDirection: 'row-reverse' });
    expect(rangeeSens('ar-SA', false)).toEqual({ flexDirection: 'row-reverse' });
  });
  test('arabe déjà en droite à gauche : React Native retourne seul, pas de double inversion', () => {
    expect(rangeeSens('ar', true)).toBeNull();
  });
  test('langues de gauche à droite : rien', () => {
    expect(rangeeSens('fr', false)).toBeNull();
    expect(rangeeSens('en', true)).toBeNull();
    expect(rangeeSens(undefined, false)).toBeNull();
  });
});
