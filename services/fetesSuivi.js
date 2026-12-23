// Mémoire des fêtes du suivi, par personne et sur l'appareil : jour de la dernière fête d'eau et de la dernière belle
// journée, paliers de jours réussis déjà montrés. Règles : lib/menus/fetesSuivi.js.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLE_FETES_SUIVI = 'suivi_fetes';

const objet = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
const qui = (personneId) => String(personneId || 'moi');
let tout = null; // { [personne]: { eau, journee, paliers } }, relu une seule fois
let lecture = null;

function charger() {
  if (!lecture)
    lecture = AsyncStorage.getItem(CLE_FETES_SUIVI)
      .then((brut) => objet(brut ? JSON.parse(brut) : null) || {})
      .catch(() => ({}))
      .then((v) => {
        tout = v;
        return v;
      });
  return lecture;
}

/** Mémoire de la personne, ou null si rien n'a encore été noté (rien n'est alors fêté). */
export const lireFetesSuivi = async (personneId) => objet((await charger())[qui(personneId)]);

/** Enregistre la mémoire de la personne ; gardée en mémoire vive même si l'appareil refuse d'écrire. */
export async function noterFetesSuivi(personneId, memoire) {
  await charger();
  tout = { ...tout, [qui(personneId)]: memoire };
  lecture = Promise.resolve(tout);
  await AsyncStorage.setItem(CLE_FETES_SUIVI, JSON.stringify(tout)).catch(() => {});
}

export function _resetFetesSuiviForTests() {
  tout = null;
  lecture = null;
}
