// Noms des onglets du bas et passage d'un onglet à l'autre.
// L'onglet « Acheter » réunit les anciens onglets Produits (segment « Comparer
// ma liste »), Boutiques (segment « Boutiques ») et Panier (segment « Panier »).
// Les anciens noms de route 'products', 'shops' et 'cart' restent valables :
// ils ouvrent Acheter sur le bon segment, avec tous leurs paramètres.

export const ROUTE_ACHETER = 'acheter';
export const ROUTE_MUSCU = 'muscu';
export const SEGMENT_COMPARER = 'comparer';
export const SEGMENT_BOUTIQUES = 'boutiques';
export const SEGMENT_PANIER = 'panier';
// Ordre des segments d'Acheter, de gauche à droite.
export const SEGMENTS_ACHETER = [SEGMENT_BOUTIQUES, SEGMENT_COMPARER, SEGMENT_PANIER];
export const ANCIENNES_ROUTES = { products: SEGMENT_COMPARER, shops: SEGMENT_BOUTIQUES, cart: SEGMENT_PANIER };

/** Segment d'Acheter valable, sinon `defaut`. */
export const segmentValable = (s, defaut) => (SEGMENTS_ACHETER.includes(s) ? s : defaut);

/**
 * Route réelle d'un nom d'onglet : { name, params }. Un ancien nom ('products',
 * 'shops', 'cart', par exemple lu dans CLE_ONGLET_APRES_RECHARGEMENT) devient
 * Acheter avec son segment ; tout autre nom est rendu tel quel.
 */
export function routeDOnglet(nom, params) {
  const segment = Object.prototype.hasOwnProperty.call(ANCIENNES_ROUTES, nom) ? ANCIENNES_ROUTES[nom] : undefined;
  if (segment) return { name: ROUTE_ACHETER, params: { ...(params || {}), segment, n: Date.now() } };
  return { name: nom, params };
}

/** navigation.navigate tolérant aux anciens noms d'onglet. Ne lève jamais. */
export function allerA(navigation, nom, params) {
  try {
    const r = routeDOnglet(nom, params);
    if (r.params === undefined) navigation.navigate(r.name);
    else navigation.navigate(r.name, r.params);
    return true;
  } catch {
    return false;
  }
}

const ACTIONS_DE_NAVIGATION = ['NAVIGATE', 'NAVIGATE_DEPRECATED', 'JUMP_TO'];

/**
 * Action de navigation vers un ancien onglet (navigate('cart', …), jumpTo('shops'))
 * réécrite vers Acheter et son segment, sans passer par l'écran caché : aucun
 * aller-retour, rien d'ajouté à l'historique du bouton retour. Toute autre action
 * est rendue telle quelle.
 */
export function actionVersAcheter(action) {
  if (!action || !ACTIONS_DE_NAVIGATION.includes(action.type)) return action;
  const p = action.payload;
  if (!p || typeof p.name !== 'string' || !Object.prototype.hasOwnProperty.call(ANCIENNES_ROUTES, p.name)) return action;
  const r = routeDOnglet(p.name, p.params);
  return { ...action, payload: { ...p, name: r.name, params: r.params } };
}

/**
 * État des onglets sans les anciens onglets cachés dans l'historique du bouton
 * retour (sauf celui affiché à l'instant, qui redirige aussitôt) : un retour ne
 * revient jamais sur un écran caché qui renverrait vers Acheter. Même objet
 * rendu si rien ne change.
 */
export function sansAnciennesRoutes(state) {
  if (!state || !Array.isArray(state.history) || !Array.isArray(state.routes)) return state;
  const nomDe = {};
  state.routes.forEach((r) => { if (r && r.key) nomDe[r.key] = r.name; });
  const actuelle = state.routes[state.index];
  const cleActuelle = actuelle ? actuelle.key : undefined;
  const history = state.history.filter((h) => !h || h.key === cleActuelle || !Object.prototype.hasOwnProperty.call(ANCIENNES_ROUTES, nomDe[h.key]));
  return history.length === state.history.length ? state : { ...state, history };
}

/** Surcharge du routeur des onglets (Tab.Navigator UNSTABLE_router). */
export function routeurOnglets(original) {
  return {
    getStateForAction(state, action, options) {
      const suivant = original.getStateForAction(state, actionVersAcheter(action), options);
      return suivant && suivant !== state ? sansAnciennesRoutes(suivant) : suivant;
    },
  };
}

/** Nombre d'articles du panier (KEY_CART brut ou déjà lu). 0 si illisible. */
export function compterPanier(valeur) {
  try {
    const arr = typeof valeur === 'string' ? JSON.parse(valeur) : valeur;
    if (!Array.isArray(arr)) return 0;
    return arr.reduce((s, it) => {
      const q = Number((it && it.qty) || 1);
      return s + (Number.isFinite(q) ? q : 1);
    }, 0);
  } catch {
    return 0;
  }
}
