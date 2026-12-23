// Affichage des calories sans faux objectif : Mon suivi du jour, tableau de suivi (vue Jour et graphique) et
// carte du jour de Nutrition (plan prévu, jamais présenté comme mangé).
jest.mock('react-native', () => {
  const R = require('react');
  const hote =
    (tag) =>
    ({ children }) =>
      R.createElement(tag, null, children);
  return {
    Platform: { OS: 'ios', select: (o) => o.ios },
    StyleSheet: { create: (x) => x, hairlineWidth: 0.5 },
    I18nManager: { isRTL: false },
    DeviceEventEmitter: { emit() {} },
    View: hote('div'),
    Text: hote('span'),
    TextInput: hote('input'),
    TouchableOpacity: hote('div'),
    ScrollView: hote('div'),
  };
});
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => {}),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k) => k }) }));
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(null),
}));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/ui/marche', () => ({
  RAYON: {},
  ESPACE: {},
  TAILLES: {},
  MARCHE: {},
  TYPO: {},
}));
jest.mock('../components/ui/apparence', () => ({ SOMBRE: false, creerStyles: (f) => f() }));
jest.mock('../components/ui/TexteEquilibre', () => {
  const R = require('react');
  return ({ children }) => R.createElement('span', null, children);
});
const mockT = (k, o) => {
  if (!o || typeof o !== 'object') return k;
  const v = Object.keys(o)
    .filter((x) => x !== 'defaultValue')
    .map((x) => `${x}=${o[x]}`);
  return v.length ? `${k}(${v.join(',')})` : k;
};
jest.mock('../components/menus/useT', () => () => mockT);
jest.mock('../components/menus/ShareLink', () => () => null);
jest.mock('../components/menus/useProposal', () => () => false);
jest.mock('../components/menus/suivi/AjoutRepas', () => () => null);
jest.mock('../components/menus/photo/RepasPhoto', () => () => null);
jest.mock('../services/pearlOne', () => ({ useDroitsPearlOne: () => ({}) }));
jest.mock('../services/avisStore', () => ({ demanderAvisApresMoment: async () => {} }));
jest.mock('../lib/natif/haptique', () => ({ leger() {}, selection() {} }));
jest.mock('../lib/natif/sons', () => ({ jouerSon() {} }));
jest.mock('../components/menus/suivi/kit', () => {
  const R = require('react');
  const boite = ({ children }) => R.createElement('div', null, children);
  return {
    C: {},
    Carte: boite,
    Titre: boite,
    Etiquette: boite,
    Bouton: () => null,
    Rond: () => null,
    Coche: () => null,
    Visage: () => null,
    Segments: () => null,
    BarreFine: ({ valeur, max }) => R.createElement('hr', { title: `barre ${valeur}/${max}` }),
  };
});
jest.mock('../components/menus/suivi/AnimationsSuivi', () => {
  const R = require('react');
  const boite = ({ children }) => R.createElement('div', null, children);
  return { CarteRebond: boite, CocheCascade: boite, RebondVerres: boite };
});
jest.mock('../components/menus/suivi/Graphiques', () => {
  const R = require('react');
  return {
    Barres: ({ valeurs }) =>
      R.createElement('i', null, `objectifs:${valeurs.filter((x) => x.objectif > 0).length};`),
    Courbe: () => null,
  };
});
// Carte du jour de Nutrition.
jest.mock('../components/menus/MenusContext', () => ({
  useMenus: () => ({
    lang: 'fr',
    profile: null,
    recipes: [],
    texts: { ingredientName: (k) => k, recipeTitle: (k) => k },
  }),
}));
jest.mock('../components/menus/muscu/MuscuContext', () => ({
  useMuscu: () => ({
    profile: { sex: 'm', age: 30, heightCm: 178, weightKg: 75, trainDays: 3 },
    log: [],
  }),
}));
jest.mock('../components/menus/muscu/kit', () => {
  const R = require('react');
  const boite = ({ children }) => R.createElement('div', null, children);
  const rien = () => null;
  return {
    A: {},
    TYPE: {},
    MARCHE: {},
    Card: boite,
    Bar: rien,
    ChipToggle: rien,
    TextLink: rien,
    BlackButton: rien,
    Sheet: rien,
  };
});
jest.mock('../components/menus/muscu/ProfileForm', () => ({
  Fields: () => null,
  useFmt: () => String,
}));
jest.mock('../components/menus/theme', () => ({ T: {}, TAILLES: {} }));
jest.mock('../components/menus/ui', () => ({ SectionTitle: () => null }));
jest.mock('../components/menus/RecipeVisual', () => () => null);
jest.mock('../app/onglets', () => ({ allerA() {} }));
// Carte ouverte (Mon suivi du jour) et vue choisie (tableau) sans appui simulé.
let mockEtats = {};
jest.mock('react', () => {
  const R = jest.requireActual('react');
  return { ...R, useState: (v) => R.useState(v in mockEtats ? mockEtats[v] : v) };
});

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const S = require('../lib/menus/suivi');
const { SuiviDuJour } = require('../components/menus/suivi/AujourdhuiScreen');
const { GraphiquesSuivi } = require('../components/menus/suivi/TableauSuivi');

const today = S.dateDe();
const rang = S.rangSemaine(today);
const m = {
  lang: 'fr',
  plan: {
    weekStart: S.decaler(today, -rang),
    meals: [
      { key: `${rang}-midi`, day: rang, slot: 'midi', recipeId: 'a' },
      { key: `${rang}-soir`, day: rang, slot: 'soir', recipeId: 'b' },
    ],
  },
  recipeById: new Map([
    ['a', { id: 'a', kcal: 600 }],
    ['b', { id: 'b', kcal: 500 }],
  ]),
};
const FICHE = { sex: 'm', age: 30, heightCm: 178, weightKg: 75, trainDays: 3 };
const mange = S.basculerRepas(
  S.defaultSuivi(),
  today,
  S.repasDuPlan(m.plan.meals[0], { id: 'a', kcal: 600 }, 'A')
);
const rendre = (Composant, { muscu = null, suivi = S.defaultSuivi(), etats = {} } = {}) => {
  mockEtats = etats;
  return renderToStaticMarkup(
    React.createElement(Composant, { m, suivi, ext: { muscu, log: [] }, date: today })
  );
};

describe('Mon suivi du jour', () => {
  const ouvert = { false: true };
  test('sans besoins personnels : kcal et repas, ni objectif, ni barre de calories, ni mention', () => {
    const html = rendre(SuiviDuJour, { etats: ouvert });
    expect(html).toContain('suivi.kcalSeul(mange=0) · suivi.repasSur(x=0,count=2)');
    expect(html).not.toContain('suivi.kcalSur');
    expect(html).not.toContain('nutri.disclaimer');
    // Seules restent les barres des protéines, glucides et lipides.
    expect(html.match(/<hr/g)).toHaveLength(3);
    expect(rendre(SuiviDuJour, { suivi: mange })).toContain(
      'suivi.kcalSeul(mange=600) · suivi.repasSur(x=1,count=2)'
    );
  });
  test('avec besoins personnels : inchangé', () => {
    const html = rendre(SuiviDuJour, { muscu: FICHE, etats: ouvert });
    expect(html).toMatch(/suivi\.kcalSur\(mange=0,vise=\d{4}\) · suivi\.accRepas\(x=0,y=2\)/);
    expect(html).toContain('nutri.disclaimer');
    expect(html.match(/<hr/g)).toHaveLength(4);
  });
});

describe('tableau de suivi', () => {
  test('vue Jour', () => {
    const etats = { semaine: 'jour' };
    expect(rendre(GraphiquesSuivi, { etats })).toContain(
      'suivi.kcalSeul(mange=0) · suivi.repasSur(x=0,count=2)'
    );
    expect(rendre(GraphiquesSuivi, { muscu: FICHE, etats })).toMatch(
      /suivi\.kcalSur\(mange=0,vise=\d{4}\)/
    );
  });
  test("graphique : trait d'objectif et sa légende seulement avec un objectif", () => {
    const sans = rendre(GraphiquesSuivi, { suivi: mange });
    expect(sans).not.toContain('suivi.objectifTrait');
    expect(sans).not.toContain('objectifs:1;');
    const avec = rendre(GraphiquesSuivi, { suivi: mange, muscu: FICHE });
    expect(avec).toContain('suivi.objectifTrait');
    expect(avec).toContain('objectifs:1;');
  });
});

describe('Nutrition', () => {
  const nutrition = (props) => {
    mockEtats = {};
    const NutritionPanel = require('../components/menus/muscu/NutritionPanel').default;
    return renderToStaticMarkup(
      React.createElement(NutritionPanel, { dayTraining: false, ...props })
    );
  };
  test('le total du plan est annoncé comme prévu, quel que soit le jour', () => {
    expect(nutrition({ isToday: true })).toContain(
      '<span>muscu.av_st_today · accueilSemaine.etat_prevu</span>'
    );
    expect(nutrition({ isToday: false, dayLabel: 'Lundi' })).toContain(
      '<span>Lundi · accueilSemaine.etat_prevu</span>'
    );
  });
});
