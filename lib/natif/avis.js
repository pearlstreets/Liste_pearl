// Fenêtre d'avis du système (expo-store-review). Module natif chargé dans un try/catch : sur un ancien
// binaire sans le module, aucune demande n'est faite.
let StoreReview = null;
try {
  const m = require('expo-store-review');
  StoreReview =
    m && typeof m.requestReview === 'function' && typeof m.isAvailableAsync === 'function' ? m : null;
} catch {
  StoreReview = null;
}

/** Vrai quand le module natif est présent dans ce binaire. */
export const avisDisponible = () => !!StoreReview;

/** Le système peut-il afficher la fenêtre d'avis ? Jamais d'exception. */
export async function avisPossible() {
  if (!StoreReview) return false;
  try {
    return !!(await StoreReview.isAvailableAsync());
  } catch {
    return false;
  }
}

/** Ouvre la fenêtre d'avis du système. -> true si la demande est partie. Jamais d'exception. */
export async function demanderAvisSysteme() {
  if (!StoreReview) return false;
  try {
    await StoreReview.requestReview();
    return true;
  } catch {
    return false;
  }
}
