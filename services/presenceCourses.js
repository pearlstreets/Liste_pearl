// « Je pars faire les courses » / « J'ai fini les courses » : prévient les autres personnes d'une liste partagée.
// L'état (parti depuis quand, par liste) reste sur l'appareil, 2 h au plus comme sur le serveur, et part à la
// déconnexion (services/auth.js). Rien ne lève : chaque envoi rend un résultat à afficher.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiJsonWithStatus } from './api';
import { lireConnexion } from '../lib/natif/reseau';
import { noterEtape } from './ecransUsage';

export const CLE_PRESENCE = 'LISTE_PRESENCE';
export const DUREE_PRESENCE_MS = 2 * 60 * 60 * 1000;
export const PRESENCE_TIMEOUT_MS = 8000;
const CHEMIN = '/users/list-share/presence/';
/** Ma propre liste (owner_id absent de l'envoi). */
export const MA_LISTE = 'moi';

const encoreVrai = (at, now) => Number.isFinite(at) && at <= now && now - at < DUREE_PRESENCE_MS;

// { liste: heure du départ } sans les départs expirés, dans le futur ou illisibles.
async function lireTout(now) {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(CLE_PRESENCE)) || '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, at]) => encoreVrai(at, now)));
  } catch {
    return {};
  }
}

// Une écriture à la fois : deux listes touchées de suite ne s'effacent pas l'une l'autre.
let file = Promise.resolve();
function ecrire(liste, at, now) {
  file = file.then(async () => {
    try {
      const v = await lireTout(now);
      if (at === null) delete v[liste];
      else v[liste] = at;
      await AsyncStorage.setItem(CLE_PRESENCE, JSON.stringify(v));
    } catch {
      /* stockage plein : l'état reste affiché pendant ce passage */
    }
  });
  return file;
}

/** Heure du départ en cours pour cette liste, ou null. */
export async function departEnCours(liste, now = Date.now()) {
  await file;
  const at = (await lireTout(now))[String(liste)];
  return at === undefined ? null : at;
}

/**
 * Prévient les autres. liste : MA_LISTE ou l'id du propriétaire de la liste reçue ; action : 'depart' | 'fini'.
 * -> { ok: true, prevenus, at } (at : heure du départ, null après « fini »)
 *  | { ok: false, raison: 'horsLigne' | 'erreur' } (état local inchangé : l'appui peut être refait).
 */
export async function signalerCourses(liste, action, now = Date.now()) {
  const cle = String(liste);
  try {
    if (!(await lireConnexion())) return { ok: false, raison: 'horsLigne' };
    const r = await apiJsonWithStatus(
      'POST',
      CHEMIN,
      { action, ...(cle === MA_LISTE ? {} : { owner_id: liste }) },
      { timeoutMs: PRESENCE_TIMEOUT_MS }
    );
    if (!r || !r.ok || !r.data || r.data.status === false) return { ok: false, raison: 'erreur' };
    const n = Number(r.data.data && r.data.data.prevenus);
    const at = action === 'depart' ? now : null;
    await ecrire(cle, at, now);
    noterEtape(action === 'depart' ? 'courses_depart' : 'courses_finies');
    return { ok: true, prevenus: Number.isFinite(n) && n > 0 ? n : 0, at };
  } catch (e) {
    return { ok: false, raison: e && e.code === 'RESEAU' ? 'horsLigne' : 'erreur' };
  }
}
