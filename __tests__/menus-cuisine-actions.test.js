// Écran de cuisine, une action à la fois : navigation, dernier bouton, consigne repliée, coupes, 13 langues.
import React from 'react';
import { createRoot } from 'react-dom/client';
import KitchenMode from '../components/menus/KitchenMode';
import CookMode from '../components/menus/CookMode';
import { tailleBouton } from '../components/menus/cuisine/ui';
import { longueurVue } from '../lib/menus/phrases';
import { scheduleCookAlarms } from '../services/cookAlerts';
import { phrasesDe } from '../components/menus/cuisine/LignesAliments';
import { actionsDeRecette } from '../lib/menus/actions';
import { getIngredients, getRecipes, getTexts } from '../lib/menus/recipes';

const LANGUES = 'fr en de es it nl pt ru sv ar ja zh th'.split(' ');
const GESTES =
  'laver eplucher couper melanger battre mixer ajouter assaisonner prechauffer bouillir cuire four retourner egoutter etaler repos servir autre'.split(
    ' '
  );

const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k) => (mockStore.has(k) ? mockStore.get(k) : null),
    setItem: async (k, v) => void mockStore.set(k, v),
    removeItem: async (k) => void mockStore.delete(k),
  },
}));
jest.mock('react-native', () => {
  const R = require('react');
  const boite = (p) =>
    R.createElement(
      'div',
      {
        ref: (n) =>
          n && ((n.presser = p.disabled ? null : p.onPress), (n.nom = p.accessibilityLabel)),
      },
      p.children
    );
  const anim = { start: (f) => f && f({ finished: true }), stop() {} };
  class Value {
    setValue() {}
    interpolate() {
      return 0;
    }
  }
  return {
    View: boite,
    ScrollView: boite,
    TouchableOpacity: boite,
    TouchableWithoutFeedback: (p) => p.children,
    Text: (p) => R.createElement('span', null, p.children),
    Animated: { View: boite, Value, timing: () => anim, spring: () => anim, add: () => 0 },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    AppState: { addEventListener: () => ({ remove() {} }) },
    Linking: {},
    I18nManager: { isRTL: false },
    Platform: { OS: 'ios' },
    useWindowDimensions: () => ({ width: 375, height: 800, fontScale: 1 }),
  };
});
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(null),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../components/DeuxEcrans', () => ({ __esModule: true, default: (p) => p.children }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: () => null }));
jest.mock('../components/ui/apparence', () => ({
  creerStyles: (f) => f(),
  selonMode: (a) => a,
  surChangementTheme: () => {},
  SOMBRE: false,
}));
jest.mock('../components/ui/anim', () => ({ useMouvementReduit: () => true, SORTIE: null }));
jest.mock('../components/ui/TexteEquilibre', () => ({
  __esModule: true,
  default: (p) => require('react').createElement('span', null, p.children),
}));
jest.mock('../components/ui/ImageCache', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/menus/useT', () => {
  const m = require('../locales/fr.json').menus;
  const t = (k, o) => {
    const v = k.split('.').reduce((x, c) => (x == null ? x : x[c]), m);
    if (typeof v !== 'string')
      return o && typeof o === 'object' && 'defaultValue' in o ? o.defaultValue : k;
    return v.replace(/\{\{(\w+)\}\}/g, (_, c) => (o && o[c] != null ? o[c] : ''));
  };
  return { __esModule: true, default: () => t };
});
let mockMenus;
jest.mock('../components/menus/MenusContext', () => ({ useMenus: () => mockMenus }));
jest.mock('../components/menus/useRecipeSteps', () => ({
  __esModule: true,
  default: (id) => ({
    steps: id === 'r1' ? mockEtapes : mockVraies[id],
    status: 'ready',
  }),
  StepsPending: () => null,
}));
const mockVoix = jest.fn();
jest.mock('../components/menus/useLectureVoix', () => ({
  __esModule: true,
  default: (texte) => {
    mockVoix(texte);
    return null;
  },
}));
jest.mock('../components/menus/BoutonLectureVoix', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../components/menus/RecipeVisual', () => ({ IngredientThumb: () => null }));
jest.mock('../components/menus/MinuteursLibres', () => ({
  __esModule: true,
  default: () => null,
  oublierMinuteursLibres: () => {},
  RappelMinuteurs: () => null,
}));
jest.mock('../components/menus/gouts/NoteRapide', () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock('../components/menus/gouts/useNotePrivee', () => ({
  __esModule: true,
  default: () => ({}),
}));
jest.mock('../components/menus/useCuisineFinie', () => ({
  __esModule: true,
  default: () => () => {},
}));
jest.mock('../components/menus/cuisine/Fin', () => ({ __esModule: true, default: () => 'FIN' }));
jest.mock('../components/menus/cuisine/Prep', () => ({
  __esModule: true,
  default: (p) => {
    const { TouchableOpacity } = require('react-native');
    return require('react').createElement(TouchableOpacity, {
      accessibilityLabel: 'COMMENCER',
      onPress: p.onCommencer,
    });
  },
}));
jest.mock('../services/cookAlerts', () => ({
  feedback: () => {},
  keepScreenOn: () => {},
  askCookPermission: async () => true,
  scheduleCookAlarms: jest.fn(),
  cancelCookAlarms: () => {},
}));
jest.mock('../lib/natif/sons', () => ({ jouerSon: () => {} }));
jest.mock('../lib/natif/haptique', () => ({ leger() {}, succes() {}, selection() {} }));
jest.mock('../lib/natif/sonsMinuteur', () => ({
  useSonsMinuteurs: () => {},
  sonLancement: () => {},
  ambianceDe: () => null,
}));
jest.mock('../services/photoManifest', () => ({ useManifestVersion: () => 0 }));
jest.mock('../lib/menus/photoManifest', () => ({
  remoteIngredientSource: () => null,
  remoteCoupeSource: () => null,
}));
jest.mock('../lib/menus/recipes', () => ({
  ...jest.requireActual('../lib/menus/recipes'),
  getTexts: (l) => {
    const vrais = jest.requireActual('../lib/menus/recipes').getTexts(l);
    return { ...vrais, recipeSteps: (id) => (id === 'r1' ? mockFr : vrais.recipeSteps(id)) };
  },
}));

/* ------------------------------- recette d'essai ------------------------------- */

const mockEtapes = [
  'Couper la carotte en dés, puis la mélanger avec le sel. Laisser reposer 10 à 12 minutes à couvert au frais.',
  'Servir le plat. Former une boule.',
];
let mockFr = mockEtapes;
const mockVraies = {}; // étapes françaises des recettes réelles
const recette = {
  id: 'r1',
  servings: 2,
  timeMin: 20,
  ingredients: [
    { key: 'carotte', qty: 3, unit: 'u' },
    { key: 'sel', qty: 5, unit: 'g' },
  ],
  stepTimers: { 0: 600 },
};

/* ------------------------------- page minimale pour react-dom ------------------------------- */

global.window = global.window || { addEventListener() {}, removeEventListener() {} };
global.window.HTMLIFrameElement = global.window.HTMLIFrameElement || class {};
global.IS_REACT_ACT_ENVIRONMENT = false;
const doc = { nodeType: 9, addEventListener() {}, defaultView: global.window };
const noeud = (type, nom, texte) => ({
  nodeType: type,
  nodeName: nom,
  tagName: nom,
  namespaceURI: 'http://www.w3.org/1999/xhtml',
  ownerDocument: doc,
  style: {},
  enfants: [],
  nodeValue: texte,
  addEventListener() {},
  removeEventListener() {},
  setAttribute() {},
  removeAttribute() {},
  get firstChild() {
    return this.enfants[0] || null;
  },
  get textContent() {
    return type === 3 ? this.nodeValue : this.enfants.map((e) => e.textContent).join('|');
  },
  set textContent(v) {
    this.enfants = v ? [noeud(3, '#text', v)] : [];
  },
  appendChild(e) {
    this.insertBefore(e, null);
  },
  insertBefore(e, avant) {
    if (e.parentNode) e.parentNode.removeChild(e);
    e.parentNode = this;
    const i = avant ? this.enfants.indexOf(avant) : -1;
    if (i < 0) this.enfants.push(e);
    else this.enfants.splice(i, 0, e);
  },
  removeChild(e) {
    this.enfants = this.enfants.filter((x) => x !== e);
    e.parentNode = null;
  },
});
doc.createElement = (n) => noeud(1, n.toUpperCase());
doc.createTextNode = (v) => noeud(3, '#text', v);

const vraieHeure = Date.now;
let mockAvance = 0; // minutes qui passent en mode optimisé
Date.now = () => vraieHeure() + mockAvance;

let page;
let racine;
const attendre = () => new Promise((r) => setTimeout(r, 30));
const tous = (n) => [n, ...n.enfants.flatMap(tous)];
const boutons = () => tous(page).filter((n) => n.nodeType === 1 && n.presser);
const bouton = (nom) => boutons().find((n) => n.nom === nom);
const presser = async (nom) => {
  const b = bouton(nom);
  if (!b) throw new Error(`« ${nom} » absent : ${boutons().map((x) => x.nom)}`);
  b.presser();
  await attendre();
};
const vu = () => page.textContent.replace(/\u00a0/g, ' ');
const monter = async (element) => {
  page = noeud(1, 'DIV');
  doc.documentElement = page;
  racine = createRoot(page, {
    onUncaughtError: (e) => process.stdout.write(`ERREUR ${e && e.stack}\n`),
  });
  racine.render(element);
  // premier rendu : les données des recettes se chargent
  for (let n = 0; n < 100 && !boutons().length; n++) await attendre();
};
const cuisine = () => monter(<KitchenMode id="r1" persons={2} onClose={() => {}} />);
const pas = () => monter(<CookMode id="r1" persons={2} onClose={() => {}} pasAPas />);

beforeEach(() => {
  mockStore.clear();
  mockFr = mockEtapes;
  scheduleCookAlarms.mockClear();
  mockMenus = {
    recipeById: new Map([['r1', recette]]),
    texts: { recipeTitle: () => 'Essai', ingredientName: (k) => k[0].toUpperCase() + k.slice(1) },
    ingredients: { carotte: { key: 'carotte' }, sel: { key: 'sel' } },
    lang: 'fr',
    markCooked: async () => {},
    profile: {},
    plan: null,
    substitutions: {},
    qualites: {},
  };
});
afterEach(async () => {
  racine.unmount();
  await attendre();
});

describe('mode optimisé', () => {
  test('actions une à une, « Suivant » ne lance rien, dernier bouton inchangé, retours', async () => {
    await cuisine();
    await presser('COMMENCER');
    expect(vu()).toContain('Coupez');
    expect(vu()).toContain('En dés');
    expect(vu()).toContain('Mélangez · Carotte'); // « Ensuite »
    expect(vu()).not.toContain('Laisser reposer 10');
    expect(bouton('Lancer')).toBeUndefined();

    await presser('Suivant');
    expect(vu()).toContain('Mélangez');
    expect(vu()).toContain('Sel');
    expect(vu()).not.toContain('En dés');
    expect(mockStore.size).toBe(0);
    expect(scheduleCookAlarms).not.toHaveBeenCalled();

    await presser('Précédent');
    expect(vu()).toContain('En dés');
    await presser('Suivant');
    await presser('Suivant');
    for (const x of ['Laissez reposer', '10-12 min', 'À couvert', 'Au frais'])
      expect(vu()).toContain(x);
    expect(bouton('Suivant')).toBeUndefined();

    await presser('Lancer');
    expect(mockStore.size).toBe(1);
    expect(vu()).toContain('Laissez reposer');
    await presser("C'est fait");
    expect(vu()).toContain('Servez');
    await presser('Suivant');
    // geste « autre » : sa phrase dans le texte affiché
    expect(vu()).toContain('Former une boule');
    expect(vu()).not.toContain('Servir le plat');
    await presser('Précédent');
    await presser('Retour'); // défait « C'est fait »
    await presser('Retour'); // défait « Lancer » : étape retrouvée à sa dernière action
    expect(vu()).toContain('Laissez reposer');
    expect(bouton('Lancer')).toBeDefined();
  });

  test('recette quittée en cours d’étape lancée : reprise à sa dernière action', async () => {
    await cuisine();
    await presser('COMMENCER');
    await presser('Suivant');
    await presser('Suivant');
    await presser('Lancer');
    racine.unmount();
    await attendre();
    await cuisine();
    expect(vu()).toContain('Laissez reposer');
    expect(bouton("C'est fait")).toBeDefined();
  });

  test('consigne repliée, ouverte puis refermée ; voix : l’étape complète', async () => {
    await cuisine();
    await presser('COMMENCER');
    expect(vu()).not.toContain('puis la mélanger');
    expect(mockVoix.mock.calls.at(-1)[0].replace(/\u00a0/g, ' ')).toBe(mockEtapes[0]);
    await presser('Voir la consigne');
    expect(vu()).toContain(mockEtapes[0]);
    await presser('Fermer');
    expect(vu()).not.toContain('puis la mélanger');
  });

  test('sans texte français utilisable : première phrase en titre, reste derrière le bouton', async () => {
    mockFr = [];
    await cuisine();
    await presser('COMMENCER');
    expect(vu()).toContain('Couper la carotte en dés, puis la mélanger avec le sel');
    expect(vu()).not.toContain('Laisser reposer 10');
    expect(bouton('Voir la consigne')).toBeDefined();
    expect(bouton('Lancer')).toBeDefined();
  });
});

test('pas à pas : actions, étapes, retour à la dernière action, fin', async () => {
  await pas();
  await presser('COMMENCER');
  expect(vu()).toContain('En dés');
  expect(bouton('Précédent')).toBeUndefined();
  await presser('Suivant');
  await presser('Suivant');
  expect(vu()).toContain('Laissez reposer');
  expect(mockStore.size).toBe(0);
  await presser('Suivant');
  expect(vu()).toContain('Servez');
  await presser('Suivant');
  expect(vu()).toContain('Former une boule');
  expect(bouton('Suivant')).toBeUndefined();
  await presser('Précédent');
  await presser('Précédent');
  expect(vu()).toContain('Laissez reposer');
  await presser('Précédent');
  expect(vu()).toContain('Mélangez');
  await presser('Suivant');
  await presser('Suivant');
  await presser('Suivant');
  await presser(require('../locales/fr.json').menus.cook.v2.finish);
  expect(vu()).toContain('FIN');
});

describe('recettes réelles, avec leurs vraies actions', () => {
  const fr = getTexts('fr');
  const FR = require('../locales/fr.json').menus;
  const net = (x) => x.replace(/[\u00ad\u200b\u2060\u2066-\u2069]/g, '').replace(/\s/g, ' ');
  const vuNet = () => net(vu());
  const phrases = (texte) => phrasesDe(texte, 'fr');
  const ouvrir = (id) => {
    const r = getRecipes().find((x) => x.id === id);
    mockVraies[id] = fr.recipeSteps(id);
    mockMenus = {
      ...mockMenus,
      recipeById: new Map([[id, r]]),
      texts: fr,
      ingredients: getIngredients(),
    };
    return actionsDeRecette({
      frSteps: mockVraies[id],
      ingredients: r.ingredients,
      nomFr: (k) => fr.ingredientName(k),
    });
  };
  const nomVu = (texte, key) =>
    [fr.ingredientName(key), FR.recipe.plural[key]].some(
      (x) => x && texte.includes(net(x).replace(/ \(.*/, ''))
    );
  const titreDe = (a, etape) =>
    net(a.geste === 'autre' ? phrases(etape)[a.phrase] : FR.cook.geste[a.geste]);
  const IDS = [
    'gyros-pita-tzatziki',
    'poule-au-pot-halal',
    'papillote-cabillaud-legumes',
    'pizza-kebab-sauce-blanche',
    'pate-brisee-maison',
  ];

  test.each(IDS)(
    '%s, pas à pas : chaque action, ses aliments, ses coupes, ses repères',
    async (id) => {
      const attendu = ouvrir(id);
      await monter(<CookMode id={id} persons={4} onClose={() => {}} pasAPas />);
      await presser('COMMENCER');
      for (let e = 0; e < attendu.length; e++) {
        const texte = net(mockVraies[id][e]);
        for (let i = 0; i < attendu[e].length; i++) {
          const a = attendu[e][i];
          const ici = vuNet();
          expect(ici).toContain(titreDe(a, mockVraies[id][e]));
          for (const l of a.lignes) {
            expect([l.key, nomVu(ici, l.key)]).toEqual([l.key, true]);
            if (a.geste === 'couper') expect(ici).toContain(FR.cook.coupe[l.forme]);
          }
          if (a.reperes.temp) expect(ici).toContain(`${a.reperes.temp} °C`);
          if (a.reperes.min >= 1 && a.reperes.min < 120) {
            const { min, minMax } = a.reperes;
            expect(ici).toContain(`${minMax ? `${min}-${minMax}` : min} min`);
          }
          if (a.reperes.frais) expect(ici).toContain(FR.cook.repere.frais);
          // la consigne entière n'est jamais écrite sous un geste
          if (a.geste !== 'autre') expect(ici).not.toContain(texte);
          if (e < attendu.length - 1 || i < attendu[e].length - 1) await presser('Suivant');
        }
      }
      expect(bouton('Suivant')).toBeUndefined();
      await presser(FR.cook.v2.finish);
      expect(vu()).toContain('FIN');
    }
  );

  test.each(IDS)(
    '%s, mode optimisé : toutes les actions passent, jusqu’à la fin',
    async (id) => {
      const attendu = ouvrir(id);
      await monter(<KitchenMode id={id} persons={4} onClose={() => {}} />);
      await presser('COMMENCER');
      const vues = [];
      for (let n = 0; n < 60 && !vu().includes('FIN'); n++) {
        vues.push(vuNet());
        const b = ['Suivant', FR.cook.k.launchCook, 'Lancer', "C'est fait"].find(bouton);
        if (b) await presser(b);
        else {
          // rien à faire : dix minutes passent
          mockAvance += 600000;
          await new Promise((f) => setTimeout(f, 600));
        }
      }
      expect(vu()).toContain('FIN');
      attendu.forEach((l, e) =>
        l.forEach((a) => {
          const titre = titreDe(a, mockVraies[id][e]);
          const cles = a.lignes.map((x) => x.key);
          const trouve = vues.some((v) => v.includes(titre) && cles.every((k) => nomVu(v, k)));
          expect([e, titre, cles, trouve]).toEqual([e, titre, cles, true]);
        })
      );
    },
    60000
  );
});

describe('textes', () => {
  const lire = (l) => require(`../locales/${l}.json`).menus.cook;
  test.each(LANGUES)('%s : gestes, repères et consigne', (l) => {
    const c = lire(l);
    expect(Object.keys(c.geste).sort()).toEqual([...GESTES].sort());
    expect(Object.keys(c.repere).sort()).toEqual(
      ['couvert', 'doux', 'eau', 'frais', 'moyen', 'secondes', 'vif'].sort()
    );
    const tout = [...Object.values(c.geste), ...Object.values(c.repere), c.consigne];
    for (const x of tout) expect(x).toMatch(/^[^—–]+$/);
    expect(c.repere.secondes).toContain('{{n}}');
  });

  test.each(LANGUES)('%s : « Lancer la cuisson » sur une ligne à 375 points', (l) => {
    const place = 375 - 40 - 140 - 20 - 30;
    const label = lire(l).k.launchCook;
    const taille = tailleBouton(label, place);
    expect(taille).toBeGreaterThanOrEqual(13);
    expect(taille * longueurVue(label) * 0.55).toBeLessThanOrEqual(place);
  });
});
