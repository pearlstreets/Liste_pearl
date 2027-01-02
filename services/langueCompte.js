// Langue choisie dans Profil > Langue, recopiée sur le compte (e-mails et notifications du serveur). Le téléphone
// reste prioritaire : rien n'est relu d'ici. Jamais bloquant, aucune erreur montrée.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiJsonWithStatus } from './api';
import { getSecureItem } from './secureStorage';

// Choix pas encore reçu par le serveur { id, lang } : l'app se recharge parfois juste après (arabe), ou est hors connexion.
export const CLE_LANGUE_A_ENVOYER = 'PL_LANGUE_COMPTE_A_ENVOYER';

async function idCompte() {
  try {
    const auth = JSON.parse((await getSecureItem('KEY_AUTH')) || 'null');
    return (auth && auth.id) || null;
  } catch {
    return null;
  }
}

async function envoyer(id, lang) {
  const r = await apiJsonWithStatus('PUT', `/users/update-profile/?id=${encodeURIComponent(id)}`, { language_code: lang });
  // Panne passagère ou session à rafraîchir : gardé pour la prochaine fois. Refus net : abandonné.
  if (!r.ok && (r.status >= 500 || r.status === 401 || r.status === 429)) return;
  // Un autre choix fait pendant l'envoi reste à envoyer.
  const garde = JSON.parse((await AsyncStorage.getItem(CLE_LANGUE_A_ENVOYER)) || 'null');
  if (garde && garde.lang === lang) await AsyncStorage.removeItem(CLE_LANGUE_A_ENVOYER);
}

/** Langue choisie (« fr », « en-US »…) : envoyée au compte connecté ; sans compte, rien. Ne lève jamais. */
export async function envoyerLangueCompte(langue) {
  try {
    const lang = String(langue || '').toLowerCase().split(/[-_]/)[0];
    const id = await idCompte();
    if (!lang) return;
    if (!id) {
      // Choix plus récent que celui gardé pour un compte : l'ancien ne doit plus partir.
      await AsyncStorage.removeItem(CLE_LANGUE_A_ENVOYER);
      return;
    }
    await AsyncStorage.setItem(CLE_LANGUE_A_ENVOYER, JSON.stringify({ id, lang }));
    await envoyer(id, lang);
  } catch {
    /* renvoyée à la prochaine ouverture du Profil */
  }
}

/** Dernier choix resté sur le téléphone, pour ce même compte seulement. Ne lève jamais. */
export async function renvoyerLangueCompte() {
  try {
    const garde = JSON.parse((await AsyncStorage.getItem(CLE_LANGUE_A_ENVOYER)) || 'null');
    if (!garde || !garde.lang) return;
    const id = await idCompte();
    if (!id) return;
    if (String(garde.id) !== String(id)) {
      await AsyncStorage.removeItem(CLE_LANGUE_A_ENVOYER);
      return;
    }
    await envoyer(id, garde.lang);
  } catch {
    /* une autre fois */
  }
}
