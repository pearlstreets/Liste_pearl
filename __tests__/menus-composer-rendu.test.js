// Rendu des écrans du parcours « Composer ma semaine » (HTML statique) : récapitulatif d'un habitué, étapes, allergie
// verrouillée, repas unique avec ce qu'il reste à prendre. Clé affichée telle quelle avec ses variables.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ComposerSemaine from '../components/menus/compose/ComposerSemaine';
import EtapeVous, { useMoi } from '../components/menus/compose/EtapeVous';
import EtapeRepas from '../components/menus/compose/EtapeRepas';
import EtapeGouts from '../components/menus/compose/EtapeGouts';
import EtapeChez from '../components/menus/compose/EtapeChez';
import Composition from '../components/menus/compose/Composition';
import { besoinsDuJour } from '../lib/menus/needs';
import { normalizeProfile } from '../lib/menus/profile';

let mockCtx = {};
jest.mock('../components/menus/MenusContext', () => ({ useMenus: () => mockCtx }));
jest.mock('../components/menus/useT', () => ({
  __esModule: true,
  default: () => (k, o) => (o ? `${k}(${Object.values(o).join('|')})` : k),
}));
jest.mock('react-native', () => {
  const R = require('react');
  const attr = (p) => ({
    role: p.accessibilityRole,
    'aria-label': p.accessibilityLabel,
    'aria-disabled': p.disabled || (p.accessibilityState && p.accessibilityState.disabled) ? 'true' : undefined,
  });
  const boite = (p) => R.createElement('div', attr(p), p.children);
  class Value {
    setValue() {}
    interpolate() {
      return 0;
    }
  }
  return {
    View: boite,
    Text: (p) => R.createElement('span', attr(p), p.children),
    ScrollView: boite,
    TouchableOpacity: boite,
    Modal: boite,
    Switch: () => null,
    ActivityIndicator: () => null,
    TextInput: (p) => R.createElement('input', { ...attr(p), defaultValue: p.value }),
    FlatList: (p) =>
      R.createElement(
        'div',
        null,
        p.ListHeaderComponent,
        p.data.map((item) => R.createElement(R.Fragment, { key: p.keyExtractor(item) }, p.renderItem({ item })))
      ),
    Animated: { View: boite, Text: (p) => R.createElement('i', null, p.children), Value, timing: () => ({ start() {}, stop() {} }) },
    Easing: { in: () => null, out: () => null, inOut: () => null, cubic: null, quad: null, sin: null, bounce: null },
    Pressable: boite,
    StatusBar: () => null,
    Keyboard: { addListener: () => ({ remove() {} }), dismiss() {} },
    Alert: { alert() {} },
    AppState: { addEventListener: () => ({ remove() {} }) },
    AccessibilityInfo: { addEventListener: () => ({ remove() {} }), isReduceMotionEnabled: () => Promise.resolve(false) },
    Appearance: { getColorScheme: () => 'light', addChangeListener: () => ({ remove() {} }) },
    I18nManager: { isRTL: false },
    PixelRatio: { getFontScale: () => 1 },
    Platform: { OS: 'ios', select: (o) => o.ios },
    StyleSheet: { create: (x) => x, flatten: (x) => x, hairlineWidth: 1, absoluteFill: {}, absoluteFillObject: {} },
    Dimensions: { get: () => ({ width: 390, height: 844 }), addEventListener: () => ({ remove() {} }) },
    useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
    useColorScheme: () => 'light',
  };
});
jest.mock('../assets/ombre-bas.png', () => 1);
jest.mock('../components/menus/RecipeVisual', () => ({ __esModule: true, default: () => null, IngredientThumb: () => null }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null, MaterialCommunityIcons: () => null }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/ui/TexteEquilibre', () => ({
  __esModule: true,
  default: (p) => require('react').createElement('span', null, p.children),
}));
jest.mock('../components/menus/muscu/kit', () => ({
  A: {},
  MAX_FONT: 1.3,
  useRangeeSens: () => null,
  ProgressSegments: () => null,
}));
jest.mock('../components/menus/muscu/useMouvementReduit', () => ({ __esModule: true, default: () => true }));
jest.mock('../lib/natif/haptique', () => ({ leger() {}, selection() {}, succes() {} }));
jest.mock('../lib/menus/storage', () => ({ loadMuscu: () => Promise.resolve(null) }));
jest.mock('../components/menus/gouts/api', () => ({ preferenceIngredient: () => Promise.resolve() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: () => Promise.resolve(null), setItem: () => Promise.resolve() },
}));

const ingredients = require('../data/menus/ingredients.json');
const poser = (p) => {
  mockCtx = {
    profile: normalizeProfile(p),
    gouts: { ingredients: { _: { tomate: 'adore', carotte: 'evite' } } },
    updateProfile: () => Promise.resolve(),
    setFridge: () => Promise.resolve(),
    fridge: ['carotte'],
    fridgeDetails: {},
    ingredients,
    texts: { ingredientName: (k) => k },
    lang: 'fr',
  };
  return mockCtx.profile;
};
const moi = { id: 'a', name: '', child: false, sex: 'f', age: 35, heightCm: 165, weightKg: 60, repas: ['soir'] };
const base = { mode: 'perso', members: [moi], adults: 1, children: 0, budget: 60 };
const Etape = ({ C }) => {
  const { profile, updateProfile } = mockCtx;
  const moiEtat = useMoi(profile, updateProfile);
  return <C profile={profile} updateProfile={updateProfile} moiEtat={moiEtat} valider={{ current: null }} memoire={{ eteints: { current: new Set() }, grilleTouchee: { current: false } }} />;
};
const rendre = (x) => renderToStaticMarkup(x).replace(/&#x27;/g, "'");

test('habitué : récapitulatif direct, une seule action, repas gardés signalés', () => {
  const p = poser(base);
  const html = rendre(<ComposerSemaine gardes onComposer={() => {}} onFermer={() => {}} onSport={() => {}} />);
  const b = besoinsDuJour(p, p.members[0], null);
  expect(html).toContain('composer.recapTitre');
  expect(html).toContain(`${b.kcal} kcal`);
  expect(html).toContain('composer.goutsCompte(1|1)');
  expect(html).toContain('composer.aliments(1)');
  expect(html).toContain('composer.sportInvite');
  expect(html).toContain('composer.gardes');
  expect(html).toContain('week.compose');
  expect(html).not.toContain('composer.passer');
});
test('Vous : fiche remplie, ou proposée en mode simple', () => {
  poser(base);
  expect(rendre(<Etape C={EtapeVous} />)).toContain('value="35"');
  poser({ mode: 'simple', adults: 2, children: 1 });
  const html = rendre(<Etape C={EtapeVous} />);
  expect(html).toContain('nutri.weight');
  expect(html).toContain('composer.repereStandard');
});
test('Vos repas : un seul repas, sa quantité et ce qu’il reste', () => {
  const p = poser(base);
  const b = besoinsDuJour(p, p.members[0], null);
  expect(b.reste).toBeGreaterThan(0);
  const html = rendre(<Etape C={EtapeRepas} />);
  expect(html).toContain(`composer.repasKcal(${b.repas[0].kcal}|${b.repas[0].protein})`);
  expect(html).toContain(`composer.reste(${b.reste})`);
  expect(html).toContain('nutri.disclaimer');
});
test('Vos goûts : état dit à voix haute, allergie verrouillée, un rayon à la fois', () => {
  poser({ ...base, excludedIngredients: ['celeri'] });
  const html = rendre(<EtapeGouts />);
  expect(html).toContain('aria-label="tomate, gouts.ingredients.adore"');
  expect(html).toContain('aria-label="carotte, gouts.ingredients.evite"');
  expect(html).toMatch(/aria-label="celeri[^"]*, composer\.allergie" aria-disabled="true"/);
  expect(html).not.toContain('aria-label="riz,');
});
test('Chez vous : aliment coché, choix des courses', () => {
  poser({ ...base, prefs: { courses: 'peu' } });
  const html = rendre(<EtapeChez />);
  expect(html).toContain('aria-label="carotte, composer.coche"');
  expect(html).toContain('composer.acheterSous');
  expect(html).toContain('composer.peuSous');
});
test('composition : aliments autour de l’assiette, sans boutons tant que la semaine se calcule', () => {
  poser(base);
  const props = { plan: null, etapes: [['Besoins', '2000 kcal'], ['Goûts', null]], aliments: [{ cle: 'tomate', emoji: '🍅' }, { cle: 'carotte', emoji: '🥕' }] };
  const html = rendre(<Composition {...props} onVoir={() => {}} onPartager={() => {}} />);
  expect(html).toContain('prep.titre');
  expect(html).toContain('🥕');
  expect(html).toContain('aria-label="Besoins. 2000 kcal"');
  expect(html).not.toContain('prep.voir');
  // animations réduites : aucun aliment ne tourne
  expect(rendre(<Composition {...props} reduit onVoir={() => {}} onPartager={() => {}} />)).not.toContain('🥕');
});
test('Vous : taper son âge chiffre par chiffre ne fait jamais de « Moi » un enfant', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../components/menus/compose/EtapeVous.js'), 'utf8');
  expect(src).toMatch(/value=\{moi\.age\}[\s\S]{0,160}min=\{CHILD_AGE\}/);
});
