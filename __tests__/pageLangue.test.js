/** Page de langue, design « liste claire » commun aux 4 apps (27/12/2026). */
jest.mock('react-native', () => ({
  FlatList: 'FlatList', Text: 'Text', TouchableOpacity: 'TouchableOpacity', Image: 'Image', View: 'View',
  StyleSheet: { create: (x) => x, hairlineWidth: 1 },
}));
jest.mock('../assets/icon.png', () => 1);
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {}, TAILLES: { marge: 20 } }));
jest.mock('../components/commun/theme', () => ({ THEME: {} }));

const fs = require('fs');
const path = require('path');
const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const CODES = ['en', 'fr', 'es', 'de', 'it', 'pt', 'nl', 'zh', 'ja', 'ru', 'ar', 'sv', 'th'];
const { languesTriees } = require('../components/commun/SelecteurLangue');

describe('page de langue', () => {
  test('titre et noms traduits dans les 13 langues', () => {
    CODES.forEach((l) => {
      const d = JSON.parse(lire(`locales/${l}.json`));
      ['titre', ...CODES].forEach((k) => expect(d.choixLangue[k]).toBeTruthy());
      expect(d.auth.continue).toBeTruthy();
    });
  });
  test('un drapeau par langue', () => {
    const src = lire('components/commun/SelecteurLangue.js');
    CODES.forEach((c) => {
      const m = src.match(new RegExp(`^  ${c}: require\\('\\.\\./\\.\\./(assets/drapeaux/\\w+\\.webp)'\\)`, 'm'));
      expect(m && fs.existsSync(path.join(__dirname, '..', m[1]))).toBe(true);
    });
  });
  test('langue active en tête, aucune perdue', () => {
    const t = languesTriees('ja-JP').map((l) => l.code);
    expect(t[0]).toBe('ja');
    expect([...t].sort()).toEqual([...CODES].sort());
  });
  test('premier lancement : rien enregistré avant Continuer', () => {
    const src = lire('screens/auth/FirstLaunchLanguage.js');
    const toucher = src.slice(src.indexOf('const toucher'), src.indexOf('const estChoisie'));
    expect(toucher).not.toMatch(/changeLanguage|setItem|onDone/);
    const continuer = src.slice(src.indexOf('const continuer'));
    expect(continuer.indexOf("setItem('APP_LANGUAGE'")).toBeGreaterThan(-1);
    expect(continuer.indexOf("setItem('APP_LANGUAGE'")).toBeLessThan(continuer.indexOf('onDone()'));
  });
});
