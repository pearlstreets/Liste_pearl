// Audit du 28/12, recettes : étiquettes de régime de tout le catalogue, et la saisie jamais perdue.
const mockEcouteurs = [];
let mockScheme = 'light';
jest.mock('react-native', () => ({
  Appearance: {
    getColorScheme: () => mockScheme,
    addChangeListener: (f) => mockEcouteurs.push(f),
    setColorScheme: () => {},
  },
  StyleSheet: { create: (x) => x, hairlineWidth: 1, absoluteFillObject: {}, flatten: (x) => x },
  Settings: { get: () => null, set: () => {} },
  Keyboard: { isVisible: () => false, addListener: () => ({ remove() {} }) },
  Platform: { OS: 'ios', select: (o) => o.ios },
  DeviceEventEmitter: { addListener: () => ({ remove() {} }), emit() {} },
  Dimensions: { get: () => ({ width: 400, height: 800 }) },
  PixelRatio: { get: () => 2, roundToNearestPixel: (x) => x },
  I18nManager: { isRTL: false },
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
  TouchableOpacity: 'TouchableOpacity',
  KeyboardAvoidingView: 'KeyboardAvoidingView',
  Alert: { alert: () => {} },
  BackHandler: { addEventListener: () => ({ remove() {} }) },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));
jest.mock('../services/cookAlerts', () => ({ cookScreenOpen: () => false }));
// Choix « Automatique » enregistré.
jest.mock('expo-secure-store', () => ({ getItem: () => 'auto' }));
jest.mock('../services/myRecipesApi', () => ({ importRecipe: jest.fn() }));
jest.mock('../services/recipePhotos', () => ({ pickPhoto: jest.fn(), photoSources: () => [] }));
jest.mock('../components/ui/ImageCache', () => 'ImageCache');
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/menus/theme', () => ({ T: {}, SERIF: {}, TAILLES: {} }));
jest.mock('../components/menus/ui', () => ({
  Chip: 'Chip',
  Field: 'Field',
  PrimaryButton: 'PrimaryButton',
  GhostButton: 'GhostButton',
  RoundIcon: 'RoundIcon',
  Stepper: 'Stepper',
}));
jest.mock('../components/menus/MenusContext', () => ({
  useMenus: () => ({ texts: {}, saveMyRecipe: jest.fn() }),
}));
jest.mock('../components/menus/useT', () => () => (k) => k);

// Pas de moteur de rendu dans le dépôt : les hooks de l'écran sont rejoués à la main.
const mockHooks = { memoire: [], i: 0, effets: [], rendre: null };
jest.mock('react', () => {
  const vrai = jest.requireActual('react');
  const case_ = (init) => {
    const i = mockHooks.i++;
    if (!(i in mockHooks.memoire)) mockHooks.memoire[i] = init();
    return i;
  };
  return {
    ...vrai,
    useState: (v) => {
      const i = case_(() => (typeof v === 'function' ? v() : v));
      const poser = (x) => {
        mockHooks.memoire[i] = typeof x === 'function' ? x(mockHooks.memoire[i]) : x;
        mockHooks.rendre();
      };
      return [mockHooks.memoire[i], poser];
    },
    useRef: (v) => mockHooks.memoire[case_(() => ({ current: v }))],
    useMemo: (f) => f(),
    useCallback: (f) => f,
    useEffect: (f, deps) => mockHooks.effets.push({ i: case_(() => ({})), f, deps }),
  };
});

const fs = require('fs');
const path = require('path');

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('régimes : tout le catalogue', () => {
  const { getIngredients, getRecipe, getRecipes } = require('../lib/menus/recipes');
  const { getCore, idFromRow } = require('../lib/menus/catalog');
  const { recipeHasAlcohol, respecteRegime } = require('../lib/menus/allergens');
  const ingredients = getIngredients();
  const ids = getRecipes().map((r) => r.id);
  const core = getCore();
  for (let i = 0; i < core.N; i++) ids.push(idFromRow(i));
  const recettes = [...new Set(ids)].map((id) => getRecipe(id)).filter(Boolean);
  const viandes = ['khlii', 'graisse-canard', 'saindoux'];
  const chair = (k) =>
    viandes.includes(k) || (ingredients[k] && ingredients[k].aisle === 'viandes-poissons');
  const fautes = (tag, mauvais) =>
    recettes
      .filter((r) => (r.tags || []).includes(tag) && mauvais(r))
      .map((r) => r.id)
      .slice(0, 10);

  test('halal possible : ni alcool (mirin, madère...) ni porc', () => {
    expect(recettes.length).toBeGreaterThan(4000);
    expect(fautes('halal-possible', (r) => recipeHasAlcohol(r))).toEqual([]);
    const porc = (r) =>
      r.ingredients.some((i) => !respecteRegime('sans-porc', i.key, ingredients[i.key]));
    expect(fautes('halal-possible', porc)).toEqual([]);
    expect(fautes('sans-porc', porc)).toEqual([]);
  });

  test('végétarien et vegan : ni viande ni poisson', () => {
    const aChair = (r) => r.ingredients.some((i) => chair(i.key));
    expect(fautes('vegetarien', aChair)).toEqual([]);
    expect(fautes('vegan', aChair)).toEqual([]);
  });

  test('toute viande hors rayon est refusée aux végétariens, le mirin reste vegan', () => {
    for (const k of viandes) expect(respecteRegime('vegetarien', k, ingredients[k])).toBe(false);
    for (const k of ['mirin', 'cognac', 'madere', 'vin-shaoxing']) {
      expect(respecteRegime('halal-possible', k, ingredients[k])).toBe(false);
      expect(respecteRegime('vegan', k, ingredients[k])).toBe(true);
    }
    const mirin = recettes.filter((r) => r.ingredients.some((i) => i.key === 'mirin'));
    expect(mirin.some((r) => r.tags.includes('vegan'))).toBe(true);
  });
});

describe('saisie d une recette : rien ne la remplace ni ne la recharge', () => {
  // Monte l'écran et rend de quoi relire ses champs et le démonter.
  const monter = () => {
    const Ecran = require('../components/menus/RecipeEditScreen').default;
    Object.assign(mockHooks, { memoire: [], i: 0, effets: [] });
    let arbre;
    mockHooks.rendre = () => {
      Object.assign(mockHooks, { i: 0, effets: [] });
      arbre = Ecran({ onClose: () => {} });
      for (const { i, f, deps } of mockHooks.effets) {
        const e = mockHooks.memoire[i];
        if (e.deps && deps && deps.every((d, n) => Object.is(d, e.deps[n]))) continue;
        if (e.fin) e.fin();
        e.deps = deps;
        e.fin = f();
      }
    };
    mockHooks.rendre();
    const parcourir = (noeud, liste) => {
      if (Array.isArray(noeud)) noeud.forEach((n) => parcourir(n, liste));
      else if (noeud && noeud.props) {
        if (noeud.type === 'Field') liste.push(noeud.props);
        parcourir(noeud.props.children, liste);
      }
      return liste;
    };
    const champs = () => parcourir(arbre, []);
    return {
      champs,
      champ: (placeholder) => champs().find((p) => p.placeholder === placeholder),
      demonter: () => mockHooks.memoire.forEach((e) => e && e.fin && e.fin()),
    };
  };
  const TITRE = 'myRecipes.titlePlaceholder';

  test('le mode automatique et la mise à jour attendent la fermeture', () => {
    const apparence = require('../components/ui/apparence');
    const { rechargementPossible } = require('../services/otaRapide');
    const ecran = monter();
    mockScheme = 'dark';
    mockEcouteurs.forEach((f) => f({ colorScheme: 'dark' }));
    expect(apparence.MODE).toBe('clair');
    expect(rechargementPossible()).toBe(true);
    ecran.champ(TITRE).onChangeText('Mon titre');
    expect(rechargementPossible()).toBe(false);
    ecran.demonter();
    expect(apparence.MODE).toBe('sombre');
    expect(rechargementPossible()).toBe(true);
  });

  test('un import après la saisie garde ce qui est tapé', async () => {
    const { importRecipe } = require('../services/myRecipesApi');
    importRecipe.mockResolvedValue({
      status: 'ok',
      data: { title: 'Titre importé', steps: ['Cuire'], source_url: 'https://a.fr/r' },
    });
    const ecran = monter();
    ecran.champ(TITRE).onChangeText('Mon titre');
    await ecran
      .champs()
      .find((p) => p.onSubmitEditing)
      .onSubmitEditing('https://a.fr/r');
    expect(ecran.champ(TITRE).value).toBe('Mon titre');
    expect(ecran.champ('myRecipes.stepPlaceholder').value).toBe('Cuire');
  });

  test('la pile n est pas remplacée sous la saisie (rappel, fiche, segment)', () => {
    const src = lire('components/menus/MenusScreen.js');
    expect(src).toMatch(
      /!onboarded \|\| saisieOuverte\) return undefined;\s+const ouvrir = \(\) => \{\s+const c = takePendingMenuReminder/
    );
    expect(src).toMatch(/if \(saisieOuverte\) \{\s+apresSaisie\.current = true;/);
    expect(src).toMatch(/if \(saisieRef\.current\) return;[^\n]*\n\s+setStack\(\[\]\);/);
  });

  test('la note personnelle est écrite en quittant la fiche ou l app', () => {
    const src = lire('components/menus/RecipeScreen.js');
    expect(src).toMatch(
      /AppState\.addEventListener\('change'[\s\S]{0,200}ecrire\(\);[\s\S]{0,120}sub\.remove\(\);\s+ecrire\(\);/
    );
    expect(src).toMatch(/noteAEnregistrer\.current = v;/);
  });
});
