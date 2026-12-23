// Mémoire de l'appareil pour le rappel proposé en fin de séance ou de cuisine (une seule fois en tout).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getMenuReminderPermission } from './menuReminders';
import { rappelProposable } from '../lib/menus/rappelPropose';
import { seanceReminderInfo } from '../lib/menus/reminders';
// Chargé à la demande : le stockage des menus est lourd.
const stockageMenus = () => require('../lib/menus/storage');

export const CLE_RAPPEL_PROPOSE = 'rappel_propose_vu';
let vuIci = false; // même si l'écriture échoue : jamais deux fois pendant ce lancement

/** Proposer le rappel (type 'seance' ou 'repas') ? Ne demande rien au téléphone, ne lève jamais. */
export async function rappelAProposer(type) {
  try {
    if (vuIci || (await AsyncStorage.getItem(CLE_RAPPEL_PROPOSE))) return false;
    const [reminders, permission, fiche] = await Promise.all([
      stockageMenus().loadReminders(),
      getMenuReminderPermission(),
      type === 'seance' ? stockageMenus().loadMuscu() : null,
    ]);
    return rappelProposable({
      type,
      vu: vuIci,
      reminders,
      permission,
      joursSeance: !!seanceReminderInfo(fiche),
    });
  } catch {
    return false;
  }
}

/** Carte affichée : plus jamais proposée sur cet appareil, quelle que soit la réponse. */
export function noterRappelPropose() {
  vuIci = true;
  return AsyncStorage.setItem(CLE_RAPPEL_PROPOSE, '1').catch(() => {});
}
