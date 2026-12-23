// Dernière réponse du serveur pour les listes reçues : les listes des proches restent lisibles hors connexion.
// Copie brute, sans les opérations encore en file (lib/fileEnvois.js) : elles sont réappliquées à la lecture.
// Clé préfixée SG_ITEMS__ : effacée à la déconnexion, comme les listes.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getTokens } from '../services/api';

export const CLE_LISTES_RECUES = 'SG_ITEMS__LISTES_RECUES';

/** Dernières listes reçues gardées sur l'appareil ; null si aucune ou illisible. */
export async function lireListesRecues() {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(CLE_LISTES_RECUES)) || 'null');
    return Array.isArray(v) ? v.filter((l) => !!l && typeof l === 'object' && !Array.isArray(l)) : null;
  } catch {
    return null;
  }
}

/** Remplace la copie, même par une liste vide (un partage retiré disparaît). Rien sans compte connecté. */
export async function garderListesRecues(listes) {
  try {
    // Réponse arrivée après une déconnexion : ne pas laisser la liste d'un proche au compte suivant.
    if (!(await getTokens())) return;
    await AsyncStorage.setItem(CLE_LISTES_RECUES, JSON.stringify(Array.isArray(listes) ? listes : []));
  } catch {
    /* au pire, la copie d'avant reste */
  }
}

export async function effacerListesRecues() {
  try {
    await AsyncStorage.removeItem(CLE_LISTES_RECUES);
  } catch {
    /* rien */
  }
}
