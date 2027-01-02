// Feuille de partage du téléphone et mesure anonyme des partages faits (services/ecransUsage.js, chargé à la demande).
import { Share } from 'react-native';

/** Étape anonyme, sans jamais gêner l'action en cours. */
export function noterPartage(etape) {
  if (!etape) return;
  try {
    Promise.resolve(require('./ecransUsage').noterEtape(etape)).catch(() => {});
  } catch {
    /* mesure indisponible */
  }
}

/**
 * Ouvre la feuille de partage. Rend true si partagé, false si annulé (iPhone) ou impossible ; l'étape n'est notée
 * que dans le premier cas.
 */
export async function partager(contenu, etape) {
  try {
    const r = await Share.share(contenu);
    const fait = !!r && !(r.action && r.action === Share.dismissedAction);
    if (fait) noterPartage(etape);
    return fait;
  } catch {
    return false;
  }
}
