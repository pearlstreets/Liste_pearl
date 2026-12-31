// Dernière position connue de l'onglet Acheter (GPS ou adresse du compte), gardée sur le téléphone : tri et
// distances justes dès l'ouverture. Effacée à la déconnexion et au changement de compte (lib/changementCompte.js).
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLE_POSITION = 'acheter:position:v1';
// Lecture sans demande de l'utilisateur : une position récente du téléphone suffit, relue ensuite en fond.
export const AGE_IMMEDIAT_MS = 6 * 60 * 60 * 1000;
export const AGE_FRAIS_MS = 10 * 60 * 1000;

const valable = (p) => !!p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && (p.source === 'gps' || p.source === 'adresse');

/** { latitude, longitude, source, gardee: true } ou null ; jamais d'erreur levée. */
export async function lirePositionGardee() {
  try {
    const p = JSON.parse((await AsyncStorage.getItem(CLE_POSITION)) || 'null');
    return valable(p) ? { latitude: p.latitude, longitude: p.longitude, source: p.source, gardee: true } : null;
  } catch {
    return null;
  }
}

export function garderPosition(p) {
  if (!valable(p)) return;
  AsyncStorage.setItem(CLE_POSITION, JSON.stringify({ latitude: p.latitude, longitude: p.longitude, source: p.source })).catch(() => {});
}

export function oublierPosition() {
  AsyncStorage.removeItem(CLE_POSITION).catch(() => {});
}

/**
 * Position GPS, autorisation déjà donnée ; `poser(position)` à chaque lecture. Rend true dès qu'une position est posée.
 * `demander` (tap sur « Près de moi ») : position de moins de 10 minutes, sinon lue sur place. Sans demande :
 * dernière position connue posée tout de suite, puis relue en fond si elle a plus de 10 minutes.
 */
export async function lireGps(Location, demander, poser) {
  const donner = (pos) => {
    const c = pos && pos.coords;
    if (!c || !Number.isFinite(c.latitude) || !Number.isFinite(c.longitude)) return false;
    poser({ latitude: c.latitude, longitude: c.longitude, source: 'gps' });
    return true;
  };
  const surPlace = () => Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const connue = await Location.getLastKnownPositionAsync({ maxAge: demander ? AGE_FRAIS_MS : AGE_IMMEDIAT_MS }).catch(() => null);
  if (!connue) return donner(await surPlace());
  const ok = donner(connue);
  if (!demander && !(Date.now() - connue.timestamp < AGE_FRAIS_MS)) surPlace().then(donner).catch(() => {});
  return ok;
}
