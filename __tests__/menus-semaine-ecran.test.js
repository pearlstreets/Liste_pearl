// Ecran Ma semaine : nombre entier de convives sur les cartes, bandeau « semaine modifiee depuis le dernier ajout »
// affiche seulement apres un ajout a la liste pour cette semaine.
jest.mock('../services/ecransUsage', () => ({ noterEtape: jest.fn(), useEcran: jest.fn(), viderEcrans: jest.fn() }));
jest.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  ScrollView: 'ScrollView',
  TouchableOpacity: 'TouchableOpacity',
  StyleSheet: { create: (x) => x },
  DeviceEventEmitter: { addListener: () => ({ remove() {} }), emit() {} },
  InteractionManager: { runAfterInteractions: (f) => (f(), { cancel() {} }) },
  useWindowDimensions: () => ({ width: 400, height: 800 }),
  Platform: { OS: 'android', select: (o) => o.android },
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k, i18n: {} }) }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/menus/RecipeVisual', () => 'RecipeVisual');
jest.mock('../components/menus/theme', () => ({ T: {} }));
jest.mock('../components/menus/ui', () => ({}));
jest.mock('../components/menus/Sheets', () => ({}));
jest.mock('../components/menus/MenusContext', () => ({ useMenus: () => null }));
jest.mock('../components/menus/usePearl', () => ({}));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../lib/menus/listBridge', () => ({}));
jest.mock('../services/partageSemaine', () => ({ creerLienSemaine: async () => '' }));
jest.mock('../lib/menus/pearl', () => ({ nearbyShops: () => [] }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
// Accueil (héros, élan, ronds, médailles) : composants visuels, sans objet pour ces fonctions pures.
// Case « mangé » des cartes (animations de components/ui/anim) : hors sujet ici.
jest.mock('../components/menus/suivi/CaseMange', () => 'CaseMange');
jest.mock('../components/ui/anim', () => ({ BoutonRessort: 'BoutonRessort' }));
jest.mock('../components/menus/muscu/SectionAccueil', () => 'SectionAccueil');
jest.mock('../components/menus/muscu/Raccourcis', () => 'Raccourcis');
jest.mock('../components/menus/muscu/RubanElan', () => 'RubanElan');
jest.mock('../components/menus/muscu/useMouvementReduit', () => ({ __esModule: true, default: () => true, useJouerUneFois: () => false }));
jest.mock('../components/menus/semaine/HerosCeSoir', () => ({ __esModule: true, default: 'HerosCeSoir', useCuisineEnCours: () => null }));
jest.mock('../components/menus/semaine/RondsSemaine', () => 'RondsSemaine');
jest.mock('../components/menus/semaine/BandeSemaine', () => 'BandeSemaine');
jest.mock('../components/menus/semaine/JourRepas', () => 'JourRepas');
jest.mock('../components/menus/semaine/ApportsJour', () => 'ApportsJour');
jest.mock('../components/menus/muscu/kit', () => ({ useRangeeSens: () => null }));
jest.mock('../components/menus/semaine/MedaillesMenus', () => 'MedaillesMenus');
jest.mock('../components/menus/semaine/PastillesSemaine', () => 'PastillesSemaine');
jest.mock('../components/menus/semaine/Entree', () => 'Entree');
jest.mock('../components/menus/semaine/useElanMenus', () => () => ({}));
describe('ecran Ma semaine : convives et bandeau', () => {
  const { headcountFor, changedSinceLastSend } = require('../components/menus/WeekScreen');

  test('convives : nombre entier de personnes (adultes + enfants), enfants a la cantine le midi en semaine', () => {
    const p = { adults: 2, children: 2, kidsCantine: true };
    expect(headcountFor(p, 0, 'midi')).toBe(2);
    expect(headcountFor(p, 0, 'soir')).toBe(4);
    expect(headcountFor(p, 5, 'midi')).toBe(4);
    expect(headcountFor({ adults: 1 }, 0, 'midi')).toBe(1);
    expect(headcountFor(null, 0, 'midi')).toBeGreaterThanOrEqual(1);
  });

  test('bandeau : seulement apres un ajout a la liste de cette semaine, puis une modification', () => {
    const plan = {
      weekStart: '2026-11-02',
      meals: [
        { key: '0-midi', day: 0, slot: 'midi', recipeId: 'a', persons: 2 },
        { key: '0-soir', day: 0, slot: 'soir', recipeId: 'b', persons: 2 },
      ],
    };
    expect(changedSinceLastSend(plan, [])).toBe(false);
    expect(changedSinceLastSend(plan, [{ ...plan, weekStart: '2026-10-26', meals: [] }])).toBe(false);
    expect(changedSinceLastSend(plan, [{ ...plan, savedAt: 1 }])).toBe(false);
    const swapped = { ...plan, meals: [plan.meals[0], { ...plan.meals[1], recipeId: 'c' }] };
    expect(changedSinceLastSend(swapped, [{ ...plan, savedAt: 1 }])).toBe(true);
    // le dernier envoi de la semaine compte
    expect(changedSinceLastSend(swapped, [{ ...plan, savedAt: 1 }, { ...swapped, savedAt: 2 }])).toBe(false);
  });

  test('menu ⋯ de l en-tete : toutes les fonctions de l ancien en-tete et des liens, dans l ordre', () => {
    const { menuSemaineCles } = require('../components/menus/WeekScreen');
    const tout = {
      plan: true,
      month: true,
      batch: true,
      express: true,
      shop: true,
      buy: true,
      share: true,
      shared: true,
    };
    expect(menuSemaineCles(tout)).toEqual([
      'month',
      'batch',
      'express',
      'shop',
      'buy',
      'share',
      'shared',
      'settings',
      'regenerate',
    ]);
    // sans semaine : ni courses, ni achat, ni partage, ni recomposition ; reglages toujours la
    expect(menuSemaineCles({ ...tout, plan: false })).toEqual(['month', 'batch', 'express', 'shared', 'settings']);
    // « Tout reinitialiser » n'est plus dans le ⋯ (seulement Reglages > Zone dangereuse), meme demande
    expect(menuSemaineCles({ ...tout, reset: true })).not.toContain('reset');
    expect(menuSemaineCles(null)).toEqual(['settings']);
  });

  test('fin d ajout : « Voir ma liste » et un seul bouton d achat vers Acheter (source selon ce qui a ete ajoute)', () => {
    const fs = require('fs');
    const path = require('path');
    const lire = (f) => fs.readFileSync(path.join(__dirname, '..', 'components', 'menus', f), 'utf8');
    const sheets = lire('Sheets.js');
    const added = sheets.slice(sheets.indexOf('export const AddedSheet'), sheets.indexOf('export const PickProductsSheet'));
    expect(added).not.toMatch(/compareHint|compareList|onCompare|onSeeShopping|reviewShopping/);
    expect(added).toMatch(/added\.seeList/);
    expect(added.match(/courses\.acheterIngredients/g)).toHaveLength(1);
    // Ma semaine : les menus de la semaine -> source Menus ; recette et Courses : Ma liste -> source Ma liste
    expect(lire('WeekScreen.js')).toMatch(/segment: SEGMENT_COMPARER, source: SOURCE_MENUS/);
    expect(lire('RecipeScreen.js')).toMatch(/segment: SEGMENT_COMPARER, source: SOURCE_LISTE/);
    expect(lire('ShoppingScreen.js')).toMatch(/segment: SEGMENT_COMPARER, source: SOURCE_LISTE/);
    // « Tout reinitialiser » reste dans Reglages > Zone dangereuse, avec la meme fonction
    expect(lire('SettingsScreen.js')).toMatch(/askResetAll\(\{ t, resetAll/);
    expect(lire('WeekScreen.js')).not.toMatch(/askResetAll/);
  });

  test('feuille ⋯ de la carte repas : convives, garder, accompagnement si utile, retirer', () => {
    const { menuRepasCles } = require('../components/menus/WeekScreen');
    expect(menuRepasCles({ side: true })).toEqual(['guests', 'lock', 'side', 'remove']);
    expect(menuRepasCles({ side: false })).toEqual(['guests', 'lock', 'remove']);
    expect(menuRepasCles()).toEqual(['guests', 'lock', 'remove']);
  });
});
