// Préparation animée des menus après le questionnaire (différente de celle de Muscu).
import fs from 'fs';
import path from 'path';

jest.mock('react-native', () => ({
  Platform: { OS: 'ios', select: (o) => o.ios },
  StyleSheet: { create: (x) => x, hairlineWidth: 0.5, absoluteFill: {} },
  I18nManager: { isRTL: false },
  Animated: { Value: function Value() {}, View: 'Animated.View' },
  Easing: { out: () => () => 0, cubic: () => 0 },
  AccessibilityInfo: {},
  useWindowDimensions: () => ({ width: 375, height: 667 }),
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
  Image: 'Image',
}));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, TAILLES: { marge: 16 }, ESPACE: {} }));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../components/menus/MenusContext', () => ({ useMenus: () => ({}) }));
jest.mock('../lib/menus/recipeImages', () => ({}));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/menus/ui', () => ({ PrimaryButton: () => null }));
jest.mock('../lib/natif/sons', () => ({ jouerSon: jest.fn() }));
jest.mock('../lib/natif/haptique', () => ({ leger: jest.fn(), succes: jest.fn() }));

jest.mock('../components/menus/muscu/CompositionProgramme', () => 'CompositionProgramme');
const { personnesDe } = require('../components/menus/PreparationMenus');
const ETAPES = ['gouts', 'saison', 'equilibre', 'courses'];

const LOCALES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];

describe('préparation des menus', () => {
  test('personnes du foyer : mode personnalisé, sinon adultes et enfants', () => {
    expect(personnesDe({ adults: 2, children: 1 })).toBe(3);
    expect(personnesDe(null)).toBe(0);
    expect(personnesDe({ mode: 'simple', adults: 1 })).toBe(1);
  });

  test('même écran que Muscu, avec les icônes de plats sur les côtés', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'menus', 'PreparationMenus.js'), 'utf8');
    expect(src).toMatch(/<CompositionProgramme/);
    expect(src).toMatch(/icones=\{ICONES_MENUS\}/);
    const compo = fs.readFileSync(
      path.join(__dirname, '..', 'components', 'menus', 'muscu', 'CompositionProgramme.js'),
      'utf8'
    );
    expect(compo).toMatch(/<IconesCotes icones=\{icones \|\| ICONES_MUSCU\}/);
  });

  test('les 13 langues ont tous les textes', () => {
    const cles = ['surtitre', 'titre', 'nPers', 'nRepas', 'pret', 'pretSous', 'voir', ...ETAPES.map((e) => `l_${e}`)];
    for (const l of LOCALES) {
      const d = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'locales', `${l}.json`), 'utf8'));
      for (const k of cles) expect(typeof d.menus.prep[k]).toBe('string');
      expect(typeof d.menus.muscu.compo_surtitre).toBe('string');
    }
  });

  test("l'onboarding montre la préparation avant de composer la semaine", () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'menus', 'Onboarding.js'), 'utf8');
    expect(src).toMatch(/<PreparationMenus onFinish=\{apresPrepa\}/);
    expect(src).toMatch(/finishOnboarding\(null, \{ generate: true \}\)/);
  });
});
