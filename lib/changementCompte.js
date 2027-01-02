// Un AUTRE compte se connecte sans déconnexion du précédent (session expirée) : ce qui appartient au
// précédent (listes, articles, envois en attente, historique des commandes) est mis de côté sur l'appareil, jamais versé au nouveau.
// Rendu si ce compte se reconnecte ; effacé à la déconnexion, comme le reste (services/auth.js).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { KEY_ITEMS, KEY_ACTIVE_LIST } from './listStore';
import { KEY_LISTS, KEY_LISTES_BASE } from './listesCompte';
import { KEY_FAVORIS_BASE, KEY_FAVORIS_COMMUNS } from './favorisCompte';
import { KEY_CART_FILE, KEY_ORDER_HISTORY } from './constants';
import { MENUS_KEY, readSyncState } from './menus/storage';

// Préfixe SG_ITEMS__ : effacée à la déconnexion.
export const KEY_PROPRIETAIRE = 'SG_ITEMS__PROPRIETAIRE';
/** Changement de compte en cours : terminé au passage suivant si l'app a été fermée au milieu. */
export const KEY_BASCULE = 'SG_ITEMS__BASCULE';
export const PREFIXE_ARCHIVE = 'SG_ARCHIVE_COMPTE__';
export const EVENEMENT_CHANGEMENT_COMPTE = 'COMPTE_CHANGE';

// Le panier et les favoris changent de compte par leurs propres modules (panierServeur, menusSync).
const AILLEURS = [KEY_PROPRIETAIRE, KEY_BASCULE, KEY_CART_FILE, KEY_FAVORIS_BASE, KEY_FAVORIS_COMMUNS];
const estDuCompte = (k) =>
  typeof k === 'string' &&
  !AILLEURS.includes(k) &&
  (k.startsWith('SG_ITEMS__') || k === KEY_ITEMS || k === KEY_LISTS || k === KEY_ACTIVE_LIST || k === KEY_ORDER_HISTORY);

// Copies d'affichage du compte (position, lieux de sport, boutiques) : jamais mises de côté, relues du serveur.
// Et sa dernière réception au panier (plaque, véhicule et place du drive) : jamais montrée au compte suivant.
const COPIES_AFFICHAGE = [
  'acheter:position:v1',
  'muscu:lieux:v1:salle',
  'muscu:lieux:v1:yoga',
  'muscu:salles:v1',
  'muscu:coachs:v1',
  'PL_DERNIERE_RECEPTION', // KEY_DERNIERE_RECEPTION de screens/cart/parcours/memoireCommande
];

/** À la déconnexion et au changement de compte. Ne lève jamais. */
export async function effacerCopiesAffichage() {
  try {
    // Chargé ici : le catalogue importe les services, qui n'ont pas à l'être au démarrage.
    const { viderCatalogues } = require('./shopsCache');
    if (typeof viderCatalogues === 'function') await viderCatalogues();
  } catch {}
  try {
    await AsyncStorage.multiRemove(COPIES_AFFICHAGE);
  } catch {}
}

async function proprietaireConnu() {
  const note = await AsyncStorage.getItem(KEY_PROPRIETAIRE);
  if (note) return note;
  // Version précédente de l'app : le compte de la dernière sauvegarde des menus.
  const etat = await readSyncState();
  return etat && etat.owner ? String(etat.owner) : null;
}

async function mettreDeCote(ancien, nouveau) {
  const cles = ((await AsyncStorage.getAllKeys()) || []).filter(estDuCompte);
  const paires = [];
  for (const k of cles) {
    const v = await AsyncStorage.getItem(k);
    // Base des listes nommées : relue du compte au retour, l'union ne perd rien.
    if (v !== null && k !== KEY_LISTES_BASE) paires.push([k, v]);
  }
  await AsyncStorage.setItem(PREFIXE_ARCHIVE + ancien, JSON.stringify(paires));
  await AsyncStorage.setItem(KEY_BASCULE, JSON.stringify({ nouveau, vide: false }));
  await finirBascule(nouveau, false);
}

const cleElement = (x) =>
  x && typeof x === 'object' && x.id != null ? 'id:' + x.id : JSON.stringify(x);

// Valeur mise de côté, complétée de ce qui a été saisi depuis (bascule interrompue) : rien ne se perd.
function reunir(rendue, presente) {
  if (!presente) return rendue;
  try {
    const a = JSON.parse(rendue);
    const b = JSON.parse(presente);
    if (!Array.isArray(a) || !Array.isArray(b)) return rendue;
    const vus = new Set(a.map(cleElement));
    return JSON.stringify([...a, ...b.filter((x) => !vus.has(cleElement(x)))]);
  } catch {
    return rendue;
  }
}

// Seconde moitié du changement, reprise telle quelle si l'app a été fermée au milieu : l'archive du
// précédent est déjà écrite et n'est plus touchée. `vide` : ses données ont déjà quitté l'appareil.
async function finirBascule(nouveau, vide) {
  await effacerCopiesAffichage();
  if (!vide) {
    const cles = ((await AsyncStorage.getAllKeys()) || []).filter(estDuCompte);
    if (cles.length) await AsyncStorage.multiRemove(cles);
    // Copie des listes dans les menus : retirée sans être notée comme une saisie, sinon ce vide pourrait
    // partir sur le compte précédent. La sauvegarde (menusSync) efface le reste des menus elle-même.
    await AsyncStorage.removeItem(MENUS_KEY.listes);
    await AsyncStorage.setItem(KEY_BASCULE, JSON.stringify({ nouveau, vide: true }));
  }
  const rendu = await AsyncStorage.getItem(PREFIXE_ARCHIVE + nouveau);
  if (rendu) {
    const gardees = [];
    for (const p of JSON.parse(rendu) || []) {
      if (Array.isArray(p) && estDuCompte(p[0]))
        gardees.push([p[0], reunir(p[1], await AsyncStorage.getItem(p[0]))]);
    }
    if (gardees.length) await AsyncStorage.multiSet(gardees);
  }
  await AsyncStorage.setItem(KEY_PROPRIETAIRE, nouveau);
  await AsyncStorage.removeItem(KEY_BASCULE);
  await AsyncStorage.removeItem(PREFIXE_ARCHIVE + nouveau);
}

/**
 * À appeler AVANT d'enregistrer les jetons du compte qui se connecte. Rend vrai si l'appareil portait
 * les données d'un autre compte. Sans propriétaire connu (invité), tout est gardé.
 * Lève seulement si un changement de compte n'a pas pu être écrit (téléphone plein) : la connexion doit
 * alors être refusée, sinon les listes du précédent partiraient sur le nouveau compte.
 */
export async function preparerCompte(id) {
  if (id === undefined || id === null || id === '') return false;
  const nouveau = String(id);
  let change = false;
  let aChanger = false;
  let refus = null;
  try {
    const enCours = JSON.parse((await AsyncStorage.getItem(KEY_BASCULE)) || 'null');
    if (enCours && enCours.nouveau) {
      aChanger = true;
      await finirBascule(enCours.nouveau, enCours.vide === true);
      change = true;
      aChanger = false;
    }
    const ancien = await proprietaireConnu();
    if (ancien && ancien !== nouveau) {
      aChanger = true;
      await mettreDeCote(ancien, nouveau);
      change = true;
    }
    await AsyncStorage.setItem(KEY_PROPRIETAIRE, nouveau);
  } catch (e) {
    // Des clés ont pu être retirées avant l'échec : les écrans relisent l'appareil dans tous les cas.
    if (aChanger) {
      refus = e || new Error('bascule');
      change = true;
    }
  }
  if (change) {
    try {
      // Chargé ici : `auth` reste utilisable sans react-native.
      require('react-native').DeviceEventEmitter.emit(EVENEMENT_CHANGEMENT_COMPTE);
    } catch {}
  }
  if (refus) throw refus;
  return change;
}
