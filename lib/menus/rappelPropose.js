// Rappel proposé une seule fois par appareil, après une séance ou une cuisine terminée. Pur, donc testable.
import { anyReminderOn } from './reminders';

/** Réglage activé par « Oui » : séance du jour, ou préparation la veille du repas (jours prévus seulement). */
export const REGLAGE_RAPPEL = { seance: 'seance', repas: 'prep' };

/**
 * Proposer le rappel maintenant ? Jamais deux fois sur l'appareil (`vu`), ni avec un rappel déjà actif, ni si le
 * module manque ou si la permission est refusée définitivement. Séance : seulement avec des jours prévus.
 */
export function rappelProposable({ type, vu, reminders, permission, joursSeance }) {
  if (vu || !REGLAGE_RAPPEL[type] || anyReminderOn(reminders)) return false;
  if (!permission || !permission.available) return false;
  if (!permission.granted && !permission.canAskAgain) return false;
  return type !== 'seance' || !!joursSeance;
}
