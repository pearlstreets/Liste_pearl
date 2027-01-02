// Rappels proposés sur l'appareil, après une réussite : séance ou cuisine terminée (un seul des deux, une fois),
// première semaine composée, courses terminées (une fois chacun). Pur, donc testable.
import { anyReminderOn, cleanReminders } from './reminders';

/** Réglage activé par « Oui » : séance du jour, veille du repas, composer ma semaine, jour des courses. */
export const REGLAGE_RAPPEL = { seance: 'seance', repas: 'prep', semaine: 'plan', courses: 'shop' };
/** Séance et cuisine partagent la mémoire d'origine : l'un proposé, l'autre ne l'est plus. */
export const estPremierRappel = (type) => type === 'seance' || type === 'repas';

/** Au plus une proposition tous les 7 jours, tous types confondus. */
export const ECART_PROPOSITIONS_MS = 7 * 24 * 60 * 60 * 1000;
export function tropTot(dernier, now = Date.now()) {
  // Date dans le futur (horloge reculée) : ignorée, sinon plus rien ne serait jamais proposé.
  return Number.isFinite(dernier) && dernier <= now && now - dernier < ECART_PROPOSITIONS_MS;
}

/**
 * Proposer le rappel maintenant ? Jamais deux fois sur l'appareil (`vu`), ni s'il est déjà actif (séance et
 * cuisine : ni avec un autre rappel), ni si le module manque ou si la permission est refusée définitivement.
 * Séance : seulement avec des jours prévus.
 */
export function rappelProposable({ type, vu, reminders, permission, joursSeance }) {
  if (vu || !REGLAGE_RAPPEL[type]) return false;
  if (estPremierRappel(type) ? anyReminderOn(reminders) : cleanReminders(reminders)[REGLAGE_RAPPEL[type]].on)
    return false;
  if (!permission || !permission.available) return false;
  if (!permission.granted && !permission.canAskAgain) return false;
  return type !== 'seance' || !!joursSeance;
}
