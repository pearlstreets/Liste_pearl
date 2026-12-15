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

const { etapeDe, ETAPES, JOURS, DEBUT_MS, PAS_MS } = require('../components/menus/PreparationMenus');

const LOCALES = ['ar', 'de', 'en', 'es', 'fr', 'it', 'ja', 'nl', 'pt', 'ru', 'sv', 'th', 'zh'];

describe('préparation des menus', () => {
  test('les étapes avancent avec les jours remplis, de la première à la dernière', () => {
    expect(etapeDe(0)).toBe(0);
    expect(etapeDe(JOURS)).toBe(ETAPES.length - 1);
    for (let n = 1; n <= JOURS; n += 1) expect(etapeDe(n)).toBeGreaterThanOrEqual(etapeDe(n - 1));
    expect(etapeDe(-3)).toBe(0);
    expect(etapeDe(99)).toBe(ETAPES.length - 1);
  });

  test('la préparation dure environ 4 secondes', () => {
    const total = DEBUT_MS + PAS_MS * JOURS;
    expect(total).toBeGreaterThanOrEqual(3500);
    expect(total).toBeLessThanOrEqual(5000);
  });

  test('les 13 langues ont tous les textes', () => {
    const cles = ['surtitre', 'titre', 'recettes', 'pret', 'pretSous', 'voir', ...ETAPES.map((e) => `l_${e}`)];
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
