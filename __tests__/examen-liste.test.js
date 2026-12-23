// Examen de Ma Liste : article racheté, ajout dans la liste d'un proche, listes reçues hors connexion.
const mockStore = new Map();
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
  setItem: jest.fn(async (k, v) => { mockStore.set(k, v); }),
  removeItem: jest.fn(async (k) => { mockStore.delete(k); }),
}));
let mockJeton = { access: 'a' };
jest.mock('../services/api', () => ({ getTokens: jest.fn(async () => mockJeton) }));
// Rendu minimal de l'anneau (kit Muscu).
jest.mock('react', () => ({ ...jest.requireActual('react'), useEffect: () => {} }));
jest.mock('react-native', () => ({
  I18nManager: { isRTL: false },
  Platform: { OS: 'ios', select: (o) => o.ios },
  StyleSheet: { create: (x) => x, hairlineWidth: 0.5, absoluteFill: {} },
  Animated: { View: 'Animated.View' },
  Easing: {},
  View: 'View',
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('../components/ui/IoniconsSens', () => ({ Ionicons: 'Ionicons' }));
jest.mock('../components/menus/theme', () => ({ T: {}, TAILLES: {}, SERIF: 'serif' }));
jest.mock('../components/ui/marche', () => ({ MARCHE: {} }));
jest.mock('../components/ui/apparence', () => ({ SOMBRE: false, creerStyles: () => ({}), selonMode: (x) => x, surChangementTheme: () => {} }));
jest.mock('../components/menus/useT', () => () => (k) => k);
jest.mock('../assets/muscu/hero-green.png', () => 1);
jest.mock('../assets/muscu/choice-green.png', () => 2);

import fs from 'fs';
import path from 'path';
import { fusionnerArticles } from '../lib/fusionListe';
import { appliquerOps, opsAjout, reappliquerFile } from '../screens/list/logiqueListe';
import { CLE_LISTES_RECUES, lireListesRecues, garderListesRecues, effacerListesRecues } from '../lib/listesRecuesCache';

const lait = (plus) => ({ id: 'a', name: 'Lait', qty: 3, unit: 'u', crossed: false, selected: true, ...plus });

describe('fusionnerArticles : article déjà acheté', () => {
  test('revient à acheter avec la seule quantité demandée, même id', () => {
    const r = fusionnerArticles([lait({ crossed: true, selected: false, crossedAt: 5 })], [{ name: 'lait', qty: 2, unit: 'u' }]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: 'a', qty: 2, crossed: false, selected: true });
    expect(r[0].crossedAt).toBeGreaterThan(5);
  });
  test('la ligne à acheter passe avant la ligne achetée', () => {
    const r = fusionnerArticles([lait({ id: 'b', crossed: true }), lait()], [{ name: 'Lait', qty: 1, unit: 'u' }]);
    expect(r[0]).toMatchObject({ id: 'b', qty: 3, crossed: true });
    expect(r[1]).toMatchObject({ id: 'a', qty: 4, crossed: false });
  });
});

describe('ajout dans une liste reçue', () => {
  test('article à acheter, même unité : quantité totale, rejouable sans doubler', () => {
    const ops = opsAjout([lait()], [{ name: 'lait', qty: 1, unit: 'u' }]);
    expect(ops).toEqual([{ op: 'add', item: { name: 'Lait', qty: 4, unit: 'u' } }]);
    expect(appliquerOps(appliquerOps([lait()], ops), ops)[0].qty).toBe(4);
  });
  test('article absent, acheté ou d\'une autre unité : la quantité ajoutée seule', () => {
    expect(opsAjout([], [{ name: 'pain' }])).toEqual([{ op: 'add', item: { name: 'Pain', qty: 1, unit: 'u' } }]);
    expect(opsAjout([lait({ crossed: true })], [{ name: 'lait', qty: 1 }])[0]).toEqual({ op: 'add', item: { name: 'Lait', qty: 1, unit: 'u' } });
    expect(opsAjout([lait()], [{ name: 'lait', qty: 1, unit: 'l' }])[0]).toEqual({ op: 'add', item: { name: 'Lait', qty: 1, unit: 'l' } });
  });
  test('même article deux fois dans un ajout : quantités cumulées', () => {
    const ops = opsAjout([], [{ name: 'pain', qty: 1 }, { name: 'pain', qty: 2 }]);
    expect(ops[1]).toEqual({ op: 'add', item: { name: 'Pain', qty: 3, unit: 'u' } });
  });
  test('« add » sur un article acheté : remplacé et remis à acheter, comme le serveur', () => {
    const r = appliquerOps([lait({ crossed: true, selected: false })], [{ op: 'add', item: { name: 'lait', qty: 1, unit: 'l' } }], 900);
    expect(r).toEqual([lait({ qty: 1, unit: 'l', crossedAt: 900 })]);
  });
  test('« add » sur un article à acheter : quantité remplacée, jamais ajoutée', () => {
    expect(appliquerOps([lait()], [{ op: 'add', item: { name: 'lait', qty: 5, unit: 'u' } }], 900)).toEqual([lait({ qty: 5 })]);
  });
  test('retiré ou acheté entre-temps par le proche : l\'ajout reste à acheter', () => {
    const ops = opsAjout([lait()], [{ name: 'lait', qty: 1, unit: 'u' }]);
    expect(appliquerOps([], ops)[0]).toMatchObject({ name: 'Lait', qty: 4, crossed: false });
    expect(appliquerOps([lait({ crossed: true })], ops)[0]).toMatchObject({ qty: 4, crossed: false });
  });
  test('opérations « qty » déjà en file : quantité posée, ignorées si l\'article est absent, comme le serveur', () => {
    const ops = [{ op: 'qty', name: 'Lait', qty: 4 }];
    expect(appliquerOps([lait()], ops)[0].qty).toBe(4);
    expect(appliquerOps([], ops)).toEqual([]);
  });
});

describe('listes reçues gardées sur l\'appareil', () => {
  beforeEach(() => { mockStore.clear(); mockJeton = { access: 'a' }; });
  const recue = { share_id: 1, owner: { id: 7 }, can_edit: true, items: [lait()] };

  test('gardées, écrasées même vides, effacées à la déconnexion (préfixe SG_ITEMS__)', async () => {
    expect(CLE_LISTES_RECUES.startsWith('SG_ITEMS__')).toBe(true);
    expect(await lireListesRecues()).toBeNull();
    await garderListesRecues([recue]);
    expect(await lireListesRecues()).toEqual([recue]);
    await garderListesRecues([]);
    expect(await lireListesRecues()).toEqual([]);
    await effacerListesRecues();
    expect(await lireListesRecues()).toBeNull();
  });
  test('réponse arrivée après la déconnexion : rien n\'est écrit', async () => {
    mockJeton = null;
    await garderListesRecues([recue]);
    expect(mockStore.size).toBe(0);
  });
  test('copie illisible : ignorée', async () => {
    mockStore.set(CLE_LISTES_RECUES, '{casse');
    expect(await lireListesRecues()).toBeNull();
  });
  test('les coches encore en file sont réappliquées à la bonne liste', () => {
    const autre = { ...recue, share_id: 2, owner: { id: 8 } };
    const r = reappliquerFile([recue, autre], [{ ownerId: '7', ops: [{ op: 'toggle', name: 'lait', crossed: true }] }]);
    expect(r[0].items[0].crossed).toBe(true);
    expect(r[1].items[0].crossed).toBe(false);
  });
});

test('scan : la connexion est vérifiée avant d\'ouvrir l\'appareil photo', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'screens/list/ListScreen.js'), 'utf8');
  const f = s.slice(s.indexOf('const lancerScan'), s.indexOf('const ajouterEssentiels'));
  expect(f.indexOf('getTokens()')).toBeGreaterThan(0);
  expect(f.indexOf('getTokens()')).toBeLessThan(f.indexOf('openCamera()'));
});

describe('RingTimer : sens de lecture', () => {
  const { I18nManager } = require('react-native');
  const { RingTimer } = require('../components/menus/muscu/kit');
  afterEach(() => { I18nManager.isRTL = false; });

  // Angles des deux moitiés, droite puis gauche.
  const angles = (isRTL, props) => {
    I18nManager.isRTL = isRTL;
    const out = [];
    const lire = (n) => {
      if (Array.isArray(n)) { n.forEach(lire); return; }
      if (!n || !n.props) return;
      [n.props.style].flat().forEach((s) => { if (s && s.transform) out.push(s.transform[0].rotate); });
      lire(n.props.children);
    };
    lire(RingTimer(props));
    return out;
  };

  test('gauche à droite : angles inchangés', () => {
    expect(angles(false, { progress: 0.25 })).toEqual(['-45deg', '-135deg']);
    expect(angles(false, { progress: 0.75 })).toEqual(['45deg', '-45deg']);
  });
  test('droite à gauche : angles opposés', () => {
    expect(angles(true, { progress: 0.25 })).toEqual(['45deg', '135deg']);
    expect(angles(true, { progress: 0.75 })).toEqual(['-45deg', '45deg']);
  });
  test('version lisse : interpolations opposées en droite à gauche', () => {
    const lisse = { interpolate: ({ outputRange }) => outputRange };
    expect(angles(false, { progress: 0.5, lisse })).toEqual([
      ['-135deg', '45deg', '45deg'],
      ['-135deg', '-135deg', '45deg'],
    ]);
    expect(angles(true, { progress: 0.5, lisse })).toEqual([
      ['135deg', '-45deg', '-45deg'],
      ['135deg', '135deg', '-45deg'],
    ]);
  });
});
