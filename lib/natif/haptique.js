// Retour haptique (expo-haptics) : petites vibrations sur les gestes qui comptent (article coché, ajout au
// panier, commande validée, série terminée, repas mangé). Module natif chargé dans un try/catch : sur un
// ancien binaire sans expo-haptics (code parti en OTA par erreur), chaque appel est sans effet.
// Réglage « Vibrations » (Profil > Apparence) : activé par défaut, mémorisé sous CLE_VIBRATIONS.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLE_VIBRATIONS = 'pearl_list_vibrations';

let Haptics = null;
try {
  const m = require('expo-haptics');
  Haptics = m && typeof m.impactAsync === 'function' ? m : null;
} catch {
  Haptics = null;
}

let actif = true;
const abonnes = new Set();

/** Vrai quand le module natif est présent dans ce binaire. */
export const haptiqueDisponible = () => !!Haptics;

/** Réglage courant (true par défaut). */
export const vibrationsActives = () => actif;

/** Relit le réglage mémorisé (appelé au chargement du module). -> booléen. */
export async function chargerVibrations() {
  try {
    const v = await AsyncStorage.getItem(CLE_VIBRATIONS);
    actif = v !== '0';
  } catch {
    actif = true;
  }
  abonnes.forEach((f) => f(actif));
  return actif;
}

/** Active ou coupe les vibrations et mémorise le choix. */
export async function definirVibrations(v) {
  actif = !!v;
  abonnes.forEach((f) => f(actif));
  try {
    await AsyncStorage.setItem(CLE_VIBRATIONS, actif ? '1' : '0');
  } catch {
    /* gardé en mémoire pour cette session */
  }
}

/** Abonnement aux changements du réglage. -> fonction de désabonnement. */
export function surVibrations(f) {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

function jouer(fn) {
  if (!Haptics || !actif) return;
  try {
    const p = fn(Haptics);
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {
    /* sans effet */
  }
}

/** Tapotement léger (coche d'un article, ajout au panier, repas mangé). */
export const leger = () =>
  jouer((H) => H.impactAsync(H.ImpactFeedbackStyle ? H.ImpactFeedbackStyle.Light : 'light'));

/** Réussite (commande validée, série terminée). */
export const succes = () =>
  jouer((H) =>
    typeof H.notificationAsync === 'function'
      ? H.notificationAsync(H.NotificationFeedbackType ? H.NotificationFeedbackType.Success : 'success')
      : H.impactAsync(H.ImpactFeedbackStyle ? H.ImpactFeedbackStyle.Medium : 'medium')
  );

/** Changement de sélection (décoche, bascule). */
export const selection = () =>
  jouer((H) =>
    typeof H.selectionAsync === 'function'
      ? H.selectionAsync()
      : H.impactAsync(H.ImpactFeedbackStyle ? H.ImpactFeedbackStyle.Light : 'light')
  );

chargerVibrations().catch(() => {});
