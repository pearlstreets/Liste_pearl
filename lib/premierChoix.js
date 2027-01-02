// « Que voulez-vous faire ? » : une seule fois par appareil, au tout premier lancement, après le choix de la langue.
// La demande est notée avant le choix de la langue : en arabe, l'app se recharge juste après, l'écran vient alors au
// chargement suivant. Jamais à quelqu'un qui a déjà des données ou un compte, ni quand un lien a ouvert l'app.
// Au moindre échec ou retard du stockage : pas d'écran.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';

export const CLE_PREMIER_CHOIX = 'PL_PREMIER_CHOIX';
export const LECTURE_MAX_MS = 1500;
/** Choix -> onglet ouvert et étape notée. */
export const CHOIX = [
  { id: 'courses', onglet: 'myList', etape: 'accueil_choix_courses', icone: 'cart-outline' },
  { id: 'repas', onglet: 'menus', etape: 'accueil_choix_repas', icone: 'restaurant-outline' },
  { id: 'sport', onglet: 'muscu', etape: 'accueil_choix_sport', icone: 'barbell-outline' },
];

const CLES = ['SG_ITEMS', 'SG_LISTS', 'KEY_CART', 'KEY_FAV_SHOPS', 'KEY_FAVS', 'KEY_FAV_PRODUCTS', 'KEY_ORDER_HISTORY', 'KEY_PROFILE'];
// Menus et Sport : seulement ce que la personne a créé. Des clés techniques MENUS_ (compteur de lancements de
// services/avisStore.js) sont écrites dès le tout premier démarrage.
const MENUS = ['PROFILE', 'PLAN', 'HISTORY', 'FAVORITES', 'NOTES', 'COOKED', 'FRIDGE', 'MY_RECIPES', 'MUSCU', 'MUSCU_PROGRAM',
  'MUSCU_LOG', 'SUIVI', 'HOUSEHOLD', 'PERSONNES', 'LISTES'].map((n) => 'MENUS_' + n);
const PREFIXES = ['SG_ITEMS__', 'SG_ARCHIVE_COMPTE__'];
const estDonnee = (k) => typeof k === 'string' && (CLES.includes(k) || MENUS.includes(k) || PREFIXES.some((p) => k.startsWith(p)));
const VIDES = ['', '[]', '{}', 'null'];

/** Vrai si ces paires [clé, valeur] montrent une app déjà utilisée. Pure. */
export const dejaUtilisee = (paires) =>
  (Array.isArray(paires) ? paires : []).some(
    (p) => Array.isArray(p) && estDonnee(p[0]) && typeof p[1] === 'string' && !VIDES.includes(p[1].trim())
  );

async function decider(premierLancement) {
  const etat = await AsyncStorage.getItem(CLE_PREMIER_CHOIX);
  if (etat ? etat !== 'attente' : !premierLancement) return false;
  const cles = ((await AsyncStorage.getAllKeys()) || []).filter(estDonnee);
  if (cles.length && dejaUtilisee(await AsyncStorage.multiGet(cles))) return false;
  if (await Linking.getInitialURL()) return false;
  // Sans écriture possible, l'écran reviendrait à chaque lancement : il n'est pas montré.
  if (!etat) await AsyncStorage.setItem(CLE_PREMIER_CHOIX, 'attente');
  return true;
}

/** À lire au démarrage. `premierLancement` : aucune langue enregistrée. Rend toujours la main, ne lève jamais. */
export async function premierChoixAMontrer(premierLancement) {
  let minuteur;
  const fin = new Promise((r) => { minuteur = setTimeout(() => r(false), LECTURE_MAX_MS); });
  try {
    return await Promise.race([decider(!!premierLancement), fin]);
  } catch {
    return false;
  } finally {
    clearTimeout(minuteur);
  }
}

/** Choix fait, passé ou remplacé par un lien : ne revient plus. Ne lève jamais. */
export async function noterPremierChoix() {
  try {
    await AsyncStorage.setItem(CLE_PREMIER_CHOIX, 'vu');
  } catch {}
}
