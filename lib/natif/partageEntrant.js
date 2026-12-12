// Adaptateur expo-share-intent (contenu partagé vers Pearl List) : sans effet si le module natif est
// absent du binaire (le crochet rend alors toujours « aucun partage »).
import { chargerNatif } from './charger';

const mod = chargerNatif('ExpoShareIntentModule', () => require('expo-share-intent'));

export const partageDisponible = () => !!(mod && typeof mod.useShareIntent === 'function');

const AUCUN = { hasShareIntent: false, shareIntent: null, resetShareIntent: () => {} };
const sansPartage = () => AUCUN;

/** Crochet : { hasShareIntent, shareIntent, resetShareIntent }. Choisi une fois au chargement. */
export const utiliserPartageEntrant = partageDisponible()
  ? (options) => mod.useShareIntent({ resetOnBackground: true, ...(options || {}) })
  : sansPartage;
