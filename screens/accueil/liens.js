// Liens profonds pearl-list:// : lecture pure d'un lien (ou d'un chemin sans schéma) en destination.
//
//   pearl-list://recette/<id>   -> { type: 'recette', id }
//   pearl-list://boutique/<id>  -> { type: 'boutique', id }
//   pearl-list://commande/<id>  -> { type: 'commande', id }
//   pearl-list://seance         -> { type: 'seance' }
//   pearl-list://liste          -> { type: 'liste' }
//   pearl-list://accueil        -> { type: 'accueil' }
//
// Les liens déjà gérés ailleurs (partage, connexion-pearlstreets, stripe-redirect) rendent null : ils
// gardent leur propre traitement (app/Racine.js, services/connexionPearlStreets.js, Stripe).
// Aucune dépendance : testable tel quel (__tests__/accueil-liens.test.js).

export const SCHEMA = 'pearl-list://';

// Noms acceptés (français, puis anglais pour les notifications du serveur) -> type.
const TYPES = {
  recette: 'recette',
  recipe: 'recette',
  boutique: 'boutique',
  shop: 'boutique',
  commande: 'commande',
  order: 'commande',
  seance: 'seance',
  séance: 'seance',
  workout: 'seance',
  muscu: 'seance',
  liste: 'liste',
  list: 'liste',
  accueil: 'accueil',
  home: 'accueil',
};
const AVEC_ID = ['recette', 'boutique', 'commande'];
const ID_VALIDE = /^[A-Za-z0-9_.:-]{1,80}$/;

function decoder(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
}

/**
 * Destination d'un lien pearl-list:// ou d'un chemin déjà sans schéma ('recette/12').
 * null pour tout le reste (autre schéma, lien inconnu, identifiant manquant ou invalide). Ne lève jamais.
 */
export function analyserLien(url) {
  try {
    if (typeof url !== 'string') return null;
    let s = url.trim();
    if (!s || s.length > 500) return null;
    const schema = /^[a-z][a-z0-9+.-]*:\/\//i.exec(s);
    if (schema) {
      if (schema[0].toLowerCase() !== SCHEMA) return null;
      s = s.slice(schema[0].length);
    }
    s = s.split(/[?#]/)[0];
    const parts = s.split('/').filter(Boolean);
    if (!parts.length) return null;
    const nom = decoder(parts[0]);
    const type = nom ? TYPES[nom.toLowerCase()] : undefined;
    if (!type) return null;
    if (!AVEC_ID.includes(type)) return parts.length === 1 ? { type } : null;
    if (parts.length !== 2) return null;
    const id = decoder(parts[1]);
    if (!id || !ID_VALIDE.test(id)) return null;
    return { type, id };
  } catch {
    return null;
  }
}

/**
 * Destination d'une notification : data.url (lien pearl-list://), sinon data.screen avec son
 * identifiant (data.id, ou recipe_id / shop_id / order_id selon l'écran). null sinon. Ne lève jamais.
 */
export function analyserDonneesPush(data) {
  try {
    if (!data || typeof data !== 'object') return null;
    if (typeof data.url === 'string' && data.url) {
      const parUrl = analyserLien(data.url);
      if (parUrl) return parUrl;
    }
    if (typeof data.screen !== 'string' || !data.screen) return null;
    const ecran = data.screen.trim().toLowerCase();
    const type = TYPES[ecran];
    if (!type) return null;
    if (!AVEC_ID.includes(type)) return { type };
    const champs = {
      recette: ['id', 'recipe_id', 'recipeId'],
      boutique: ['id', 'shop_id', 'shopId'],
      commande: ['id', 'order_id', 'client_order_id', 'external_order_id'],
    }[type];
    const brut = champs.map((k) => data[k]).find((v) => v !== undefined && v !== null && v !== '');
    const id = brut === undefined ? '' : String(brut);
    return ID_VALIDE.test(id) ? { type, id } : null;
  } catch {
    return null;
  }
}
