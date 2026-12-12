// État du réseau (@react-native-community/netinfo). Module natif chargé dans un try/catch : sur un ancien
// binaire sans netinfo, l'app se croit toujours connectée et rien ne s'abonne (aucun bandeau, aucune file
// rejouée hors du chemin habituel).
let NetInfo = null;
try {
  const m = require('@react-native-community/netinfo');
  const n = m && m.default ? m.default : m;
  NetInfo = n && typeof n.addEventListener === 'function' && typeof n.fetch === 'function' ? n : null;
} catch {
  NetInfo = null;
}

/** Vrai quand le module natif est présent dans ce binaire. */
export const reseauDisponible = () => !!NetInfo;

/**
 * Lecture d'un état NetInfo : hors connexion seulement si le système le dit clairement
 * (isConnected false, ou internet injoignable confirmé false). Inconnu (null) = connecté.
 */
export function estConnecte(etat) {
  if (!etat || typeof etat !== 'object') return true;
  if (etat.isConnected === false) return false;
  if (etat.isInternetReachable === false) return false;
  return true;
}

let dernier = true;
/** Dernier état connu (true tant que rien n'a été lu). */
export const connecteMaintenant = () => dernier;

/** Lit l'état du réseau. -> Promise<booléen> (true si inconnu ou module absent). */
export async function lireConnexion() {
  if (!NetInfo) return true;
  try {
    dernier = estConnecte(await NetInfo.fetch());
  } catch {
    dernier = true;
  }
  return dernier;
}

/**
 * Appelle f(connecte) à chaque changement d'état (pas deux fois de suite la même valeur).
 * -> fonction de désabonnement (sans effet si le module manque).
 */
export function ecouterReseau(f) {
  if (!NetInfo) return () => {};
  let precedent = null;
  try {
    const fin = NetInfo.addEventListener((etat) => {
      const c = estConnecte(etat);
      dernier = c;
      if (c === precedent) return;
      precedent = c;
      try {
        f(c);
      } catch {
        /* l'abonné ne casse pas l'écoute */
      }
    });
    return typeof fin === 'function' ? fin : () => {};
  } catch {
    return () => {};
  }
}
