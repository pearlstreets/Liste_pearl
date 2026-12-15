// Noms des onglets du bas et passage d'un onglet à l'autre.
// L'onglet « Acheter » a deux segments : « Panier » (le panier, puis « À acheter » :
// l'ancien segment Comparer, sources Ma liste et Menus) et « Boutiques ».
// Les anciens noms de route 'products', 'shops' et 'cart' restent valables :
// ils ouvrent Acheter sur le bon segment, avec tous leurs paramètres. Le segment
// 'comparer' (constante SEGMENT_COMPARER, route 'products', 'shop' de Menus)
// reste accepté partout : il ouvre le Panier sur « À acheter ».

// Accueil : retiré de la barre le 15/12/2026 (route cachée qui ouvre Ma Liste) ; l'app s'ouvre sur
// Ma Liste, premier onglet (5 onglets ; TabLabel réduit la taille au besoin, jamais sous 8 pt).
export const ROUTE_ACCUEIL = 'accueil';
export const ROUTE_ACHETER = 'acheter';
export const ROUTE_MUSCU = 'muscu';
export const SEGMENT_COMPARER = 'comparer';
export const SEGMENT_BOUTIQUES = 'boutiques';
export const SEGMENT_PANIER = 'panier';
// Ordre des segments d'Acheter, de gauche à droite.
export const SEGMENTS_ACHETER = [SEGMENT_PANIER, SEGMENT_BOUTIQUES];
export const ANCIENNES_ROUTES = { products: SEGMENT_COMPARER, shops: SEGMENT_BOUTIQUES, cart: SEGMENT_PANIER };

// Ancien segment Comparer : c'est désormais la partie « À acheter » du Panier.
const normaliserSegment = (s) => (s === SEGMENT_COMPARER ? SEGMENT_PANIER : s);

/** Segment d'Acheter valable ('comparer' devient 'panier'), sinon `defaut` (même règle). */
export const segmentValable = (s, defaut) => {
  const n = normaliserSegment(s);
  return SEGMENTS_ACHETER.includes(n) ? n : normaliserSegment(defaut);
};

// Source de « À acheter » (ancien segment Comparer) : la liste de l'utilisateur (Ma liste) ou les
// courses du menu de la semaine (Menus). Paramètres de route : { segment:
// 'comparer', source, vue, n } ; vue = 'rayon' | 'recette' (courses du menu).
export const SOURCE_LISTE = 'liste';
export const SOURCE_MENUS = 'menus';
const SOURCES = [SOURCE_LISTE, SOURCE_MENUS];
export const VUES_COURSES = ['rayon', 'recette'];

/** Source valable, sinon `defaut`. */
export const sourceValable = (s, defaut) => (SOURCES.includes(s) ? s : defaut);

/**
 * Source demandée par les paramètres d'une route Acheter : celle des paramètres,
 * sinon Ma liste quand le segment Comparer est demandé sans source (ancienne route
 * 'products', « Comparer » depuis une recette ou Ma semaine), sinon null (rien à
 * changer).
 */
export function sourceDemandee(params) {
  if (!params || typeof params !== 'object') return null;
  const s = sourceValable(params.source, null);
  if (s) return s;
  return params.segment === SEGMENT_COMPARER ? SOURCE_LISTE : null;
}

/**
 * Vrai quand une route Acheter demande la partie « À acheter » du Panier :
 * segment 'comparer' (ancienne route 'products', « Comparer » d'une recette, de
 * Ma semaine, de Ma liste, 'shop' de Menus) ou source donnée (Ma liste, Menus).
 */
export function aAcheterDemande(params) {
  if (!params || typeof params !== 'object') return false;
  return params.segment === SEGMENT_COMPARER || !!sourceValable(params.source, null);
}

/** Vue des courses demandée ({ vue, n }) ou null. */
export function vueDemandee(params) {
  if (!params || typeof params !== 'object' || !VUES_COURSES.includes(params.vue)) return null;
  return { vue: params.vue, n: params.n };
}

/**
 * Segment d'ouverture d'Acheter sans demande : Boutiques si le panier est vide et
 * qu'aucune sélection n'attend dans « À acheter », sinon le Panier. Valeurs
 * brutes de KEY_CART et KEY_SELECTED ; illisible = vide.
 */
export function segmentDOuverture(panierBrut, selectionBrute) {
  let selection = 0;
  try {
    const arr = typeof selectionBrute === 'string' ? JSON.parse(selectionBrute) : selectionBrute;
    selection = Array.isArray(arr) ? arr.filter(Boolean).length : 0;
  } catch {
    selection = 0;
  }
  return compterPanier(panierBrut) > 0 || selection > 0 ? SEGMENT_PANIER : SEGMENT_BOUTIQUES;
}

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

// Segments de l'onglet Menus (les recettes seulement) et anciens segments redirigés.
export const SEGMENTS_MENUS = ['week', 'discover'];
export const VOLET_MUSCU_SUIVI = 'aujourdhui';

/**
 * Destination d'un segment de Menus demandé (route { segment, n }, MENUS_OUVRIR_SEGMENT, rappel) :
 * { menus: 'week' | 'discover' } reste dans Menus ; 'shop' (Courses) va dans Acheter > Panier > À acheter > Menus ;
 * l'ancien 'today' (suivi du jour) va dans l'onglet Muscu, volet Aujourd'hui ; tout le reste : null.
 */
export function destinationSegmentMenus(x) {
  if (SEGMENTS_MENUS.includes(x)) return { menus: x };
  if (x === 'shop') return { name: ROUTE_ACHETER, params: { segment: SEGMENT_COMPARER, source: SOURCE_MENUS } };
  if (x === 'today') return { name: ROUTE_MUSCU, params: { volet: VOLET_MUSCU_SUIVI } };
  return null;
}

/**
 * Onglet d'où vient une demande (recherche globale, lien, notification) qui ouvre l'onglet `ici` : l'onglet
 * affiché s'il est autre que `ici`, sinon le dernier autre onglet de l'historique (backBehavior="history").
 * `state` = navigation.getState() du navigateur d'onglets. null si rien de sûr. Ne lève jamais.
 */
export function ongletDOrigine(state, ici) {
  if (!state || !Array.isArray(state.routes)) return null;
  const courant = state.routes[state.index];
  if (courant && typeof courant.name === 'string' && courant.name !== ici) return courant.name;
  const historique = Array.isArray(state.history) ? state.history : [];
  for (let i = historique.length - 1; i >= 0; i -= 1) {
    const e = historique[i];
    if (!e || e.type !== 'route') continue;
    const r = state.routes.find((x) => x && x.key === e.key);
    if (r && typeof r.name === 'string' && r.name !== ici) return r.name;
  }
  return null;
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
