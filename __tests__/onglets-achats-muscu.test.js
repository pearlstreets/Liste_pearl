// Onglets du bas : Panier réuni dans Acheter (segment « Panier »), Muscu à droite de Menus.
import { TabRouter, CommonActions } from '@react-navigation/routers';
import {
  ROUTE_ACHETER,
  ROUTE_MUSCU,
  SEGMENT_BOUTIQUES,
  SEGMENT_COMPARER,
  SEGMENT_PANIER,
  SEGMENTS_ACHETER,
  ANCIENNES_ROUTES,
  routeDOnglet,
  allerA,
  segmentValable,
  actionVersAcheter,
  sansAnciennesRoutes,
  routeurOnglets,
  compterPanier,
} from '../app/onglets';

describe('routeDOnglet', () => {
  test("'cart' ouvre Acheter sur le segment Panier, paramètres gardés", () => {
    const r = routeDOnglet('cart', { mode: 'collect', n: 1 });
    expect(r.name).toBe(ROUTE_ACHETER);
    expect(r.params.segment).toBe(SEGMENT_PANIER);
    expect(r.params.mode).toBe('collect');
    expect(typeof r.params.n).toBe('number');
  });
  test("'cart' sans paramètres", () => {
    expect(routeDOnglet('cart').params.segment).toBe(SEGMENT_PANIER);
  });
  test("'products' et 'shops' inchangés", () => {
    expect(routeDOnglet('products').params.segment).toBe(SEGMENT_COMPARER);
    expect(routeDOnglet('shops').params.segment).toBe(SEGMENT_BOUTIQUES);
  });
  test("'muscu' et les autres onglets rendus tels quels", () => {
    expect(routeDOnglet(ROUTE_MUSCU)).toEqual({ name: 'muscu', params: undefined });
    expect(routeDOnglet('menus', { segment: 'week' })).toEqual({ name: 'menus', params: { segment: 'week' } });
    expect(routeDOnglet('myList').name).toBe('myList');
  });
  test('nom hérité d’Object (toString) : pas un ancien onglet', () => {
    expect(routeDOnglet('toString').name).toBe('toString');
  });
});

describe('segments d’Acheter', () => {
  test('ordre : Panier, Boutiques (Comparer fusionné dans le Panier)', () => {
    expect(SEGMENTS_ACHETER).toEqual(['panier', 'boutiques']);
    expect(ANCIENNES_ROUTES).toEqual({ products: 'comparer', shops: 'boutiques', cart: 'panier' });
  });
  test('segmentValable', () => {
    expect(segmentValable('panier', 'comparer')).toBe('panier');
    expect(segmentValable(undefined, 'comparer')).toBe('panier');
    expect(segmentValable('comparer', null)).toBe('panier');
    expect(segmentValable(SEGMENT_COMPARER, 'boutiques')).toBe(SEGMENT_PANIER);
    expect(segmentValable('boutiques', null)).toBe('boutiques');
    expect(segmentValable('nimporte', null)).toBe(null);
  });
});

describe('allerA', () => {
  test("'cart' navigue vers Acheter", () => {
    const navigate = jest.fn();
    expect(allerA({ navigate }, 'cart')).toBe(true);
    expect(navigate.mock.calls[0][0]).toBe('acheter');
    expect(navigate.mock.calls[0][1].segment).toBe('panier');
  });
  test('ne lève jamais', () => {
    expect(allerA(null, 'cart')).toBe(false);
    expect(allerA({ navigate: () => { throw new Error('x'); } }, 'muscu')).toBe(false);
  });
});

describe('actionVersAcheter', () => {
  test('navigate et jumpTo vers un ancien onglet réécrits', () => {
    const a = actionVersAcheter({ type: 'NAVIGATE', payload: { name: 'cart', params: { mode: 'delivery', n: 3 } } });
    expect(a.payload.name).toBe('acheter');
    expect(a.payload.params.segment).toBe('panier');
    expect(a.payload.params.mode).toBe('delivery');
    expect(actionVersAcheter({ type: 'JUMP_TO', payload: { name: 'shops' } }).payload.params.segment).toBe('boutiques');
  });
  test('autres actions intactes (même objet)', () => {
    const b = { type: 'NAVIGATE', payload: { name: 'muscu' } };
    expect(actionVersAcheter(b)).toBe(b);
    const c = { type: 'GO_BACK' };
    expect(actionVersAcheter(c)).toBe(c);
    expect(actionVersAcheter(null)).toBe(null);
    const d = { type: 'NAVIGATE', payload: {} };
    expect(actionVersAcheter(d)).toBe(d);
  });
});

describe('sansAnciennesRoutes', () => {
  const routes = [
    { key: 'l', name: 'myList' },
    { key: 'a', name: 'acheter' },
    { key: 'c', name: 'cart' },
  ];
  test('retire les anciens onglets de l’historique, sauf celui affiché', () => {
    const s = { index: 1, routes, history: [{ type: 'route', key: 'l' }, { type: 'route', key: 'c' }, { type: 'route', key: 'a' }] };
    expect(sansAnciennesRoutes(s).history.map((h) => h.key)).toEqual(['l', 'a']);
    const affiche = { index: 2, routes, history: [{ type: 'route', key: 'l' }, { type: 'route', key: 'c' }] };
    expect(sansAnciennesRoutes(affiche)).toBe(affiche);
  });
  test('même objet si rien à retirer, tolère un état incomplet', () => {
    const s = { index: 0, routes, history: [{ type: 'route', key: 'l' }] };
    expect(sansAnciennesRoutes(s)).toBe(s);
    expect(sansAnciennesRoutes(null)).toBe(null);
    expect(sansAnciennesRoutes({ routes })).toEqual({ routes });
  });
});

describe('routeurOnglets (vrai routeur des onglets, retour « history »)', () => {
  const routeNames = ['myList', 'acheter', 'menus', 'muscu', 'profile', 'products', 'shops', 'cart'];
  const original = TabRouter({ backBehavior: 'history' });
  const routeur = { ...original, ...routeurOnglets(original) };
  const options = { routeNames, routeParamList: {}, routeGetIdList: {} };
  const courante = (s) => s.routes[s.index];

  test("navigate('cart', { mode }) ouvre Acheter, segment Panier, sans détour", () => {
    let s = routeur.getInitialState(options);
    s = routeur.getStateForAction(s, CommonActions.navigate('cart', { mode: 'collect', n: 1 }), options);
    expect(courante(s).name).toBe('acheter');
    expect(courante(s).params.segment).toBe('panier');
    expect(courante(s).params.mode).toBe('collect');
    // Retour : Ma liste, jamais l'écran caché.
    s = routeur.getStateForAction(s, CommonActions.goBack(), options);
    expect(courante(s).name).toBe('myList');
  });

  test('écran caché affiché (état restauré) puis redirigé : le retour ne boucle pas', () => {
    let s = routeur.getInitialState(options);
    // Passage direct sur 'cart' sans le routeur surchargé (état restauré).
    s = original.getStateForRouteFocus(s, s.routes.find((r) => r.name === 'cart').key);
    expect(courante(s).name).toBe('cart');
    s = routeur.getStateForAction(s, CommonActions.navigate('acheter', { segment: 'panier', n: 2 }), options);
    expect(courante(s).name).toBe('acheter');
    s = routeur.getStateForAction(s, CommonActions.goBack(), options);
    expect(courante(s).name).toBe('myList');
  });

  test("Muscu : onglet à part entière, retour vers Menus", () => {
    let s = routeur.getInitialState(options);
    s = routeur.getStateForAction(s, CommonActions.navigate('menus'), options);
    s = routeur.getStateForAction(s, CommonActions.navigate('muscu'), options);
    expect(courante(s).name).toBe('muscu');
    s = routeur.getStateForAction(s, CommonActions.goBack(), options);
    expect(courante(s).name).toBe('menus');
  });
});

describe('compterPanier', () => {
  test('somme des quantités (1 par défaut), comme avant', () => {
    expect(compterPanier(JSON.stringify([{ qty: 2 }, {}, { qty: '3' }]))).toBe(6);
    expect(compterPanier([{ qty: 0 }])).toBe(1);
  });
  test('illisible : 0, jamais d’exception', () => {
    expect(compterPanier('pas du json')).toBe(0);
    expect(compterPanier(null)).toBe(0);
    expect(compterPanier('{}')).toBe(0);
    expect(compterPanier([null, { qty: 'x' }])).toBe(2);
  });
});
