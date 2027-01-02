// Pourboire après livraison : un seul débit par commande, quoi qu'il arrive. Chaque tentative est écrite sur
// l'appareil AVANT l'appel avec sa clé d'idempotence ; la clé n'est oubliée que sur un refus certain. Issue
// inconnue (coupure, délai, 5xx, app tuée) : le nouvel essai reprend la même clé et le même montant, le
// serveur et Stripe ne débitent donc pas deux fois.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { addDeliveryTip } from '../../../services/delivery';
import { lireConnexion } from '../../../lib/natif/reseau';

// { [orderId]: { montant, cle, envoye?, total? } }. Gardé à la déconnexion : effacer une tentative en suspens
// permettrait un second débit au retour du compte.
export const KEY_POURBOIRES = 'PL_POURBOIRES';

async function lire() {
  const brut = await AsyncStorage.getItem(KEY_POURBOIRES);
  try {
    const v = JSON.parse(brut || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

async function noter(orderId, entree) {
  const tous = await lire();
  if (entree) tous[orderId] = entree;
  else delete tous[orderId];
  await AsyncStorage.setItem(KEY_POURBOIRES, JSON.stringify(tous));
}

/** Total des pourboires de la commande si un pourboire est déjà passé depuis cet appareil, sinon 0. */
export async function pourboireEnvoye(orderId) {
  try {
    const e = (await lire())[orderId];
    return e && e.envoye ? Number(e.total) || Number(e.montant) || 0 : 0;
  } catch {
    return 0;
  }
}

// Refus certain : rien n'est débité. `reprise` : un essai précédent est resté sans réponse, seul le refus de la
// carte pour cette même clé (402) tranche ; un 400, 401 ou 429 ne dit rien de l'essai précédent.
function refusCertain(e, reprise) {
  const statut = e && e.status;
  const paiement = e && e.body && e.body.data && e.body.data.status;
  if (statut === 402) return paiement !== 'processing';
  if (reprise || statut === 408 || statut === 409) return false;
  return statut >= 400 && statut < 500;
}

let enCours = false;

/**
 * Ne lève jamais. Rend { etat } : 'envoye' (avec total), 'refuse' (rien débité), 'inconnu' (avec le montant à
 * réessayer), 'occupe' (un envoi est déjà en cours).
 */
export async function envoyerPourboire(orderId, amount) {
  if (enCours) return { etat: 'occupe' };
  enCours = true;
  try {
    let entree;
    let reprise;
    try {
      entree = (await lire())[orderId];
      if (entree && entree.envoye)
        return { etat: 'envoye', total: Number(entree.total) || Number(entree.montant) };
      reprise = !!entree;
      // Autre montant alors que le premier est en suspens : ce serait un second débit.
      if (reprise && entree.montant !== amount) return { etat: 'inconnu', montant: entree.montant };
      if (!reprise) {
        // Hors connexion : rien ne part, le choix du montant reste libre.
        if (!(await lireConnexion())) return { etat: 'refuse' };
        entree = { montant: amount, cle: `tip-${orderId}-${amount}-${Date.now()}` };
        await noter(orderId, entree);
      }
    } catch {
      // Tentative impossible à lire ou à écrire : rien n'est envoyé.
      return { etat: 'refuse' };
    }
    let res;
    try {
      res = await addDeliveryTip(orderId, amount, entree.cle);
    } catch (e) {
      if (!refusCertain(e, reprise)) return { etat: 'inconnu', montant: amount };
      await noter(orderId, null).catch(() => {});
      return { etat: 'refuse' };
    }
    if (!res || res.status !== 'success') return { etat: 'inconnu', montant: amount };
    const total = Number(res.data && res.data.tip_amount) || amount;
    await noter(orderId, { ...entree, envoye: true, total }).catch(() => {});
    return { etat: 'envoye', total };
  } finally {
    enCours = false;
  }
}
