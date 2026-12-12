// Enseigne favorite : choisie une fois (Courses, Réglages ou Menu en une phrase), la liste suit.
// Une seule source de vérité { id, mode } : id = enseigne de lib/menus/enseignes.js ou 'pearl'
// (commerçants Pearl Streets), mode = drive | livraison | magasin.
// Les prix restent l'estimation Pearl marquée « ~ » : aucune enseigne ne fournit de prix ici.
//
// Clés : 'menus.enseigne.favorite' (nouvelle) et 'menus.express.store' (dernier choix du Menu en une
// phrase, gardée et toujours écrite) : un choix fait avant cette version n'est pas perdu.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { MODES, enseigneById, adapterFor } from './enseignes';

export const FAVORITE_KEY = 'menus.enseigne.favorite';
export const EXPRESS_STORE_KEY = 'menus.express.store';
export const PEARL_ID = 'pearl';

function parse(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

/**
 * Valeur propre ou null. Id inconnu ou retiré : id null mais le mode est gardé (s'il est valable).
 * Mode absent ou que l'enseigne ne propose pas : premier mode de l'enseigne (livraison pour Pearl).
 */
export function normalizeFavorite(v) {
  if (!v || typeof v !== 'object') return null;
  const rawMode = MODES.includes(v.mode) ? v.mode : null;
  const id = typeof v.id === 'string' ? v.id : null;
  if (id === PEARL_ID) return { id: PEARL_ID, mode: rawMode || 'livraison' };
  const e = id ? enseigneById(id) : null;
  if (e) {
    const modes = Array.isArray(e.modes) && e.modes.length ? e.modes : MODES;
    return { id: e.id, mode: rawMode && modes.includes(rawMode) ? rawMode : modes[0] };
  }
  return rawMode ? { id: null, mode: rawMode } : null;
}

/** Enseigne favorite enregistrée, sinon dernier choix du Menu en une phrase, sinon null. Ne jette jamais. */
export async function loadFavorite(storage = AsyncStorage) {
  let fav = null;
  try {
    fav = normalizeFavorite(parse(await storage.getItem(FAVORITE_KEY)));
  } catch {
    fav = null;
  }
  if (fav && fav.id) return fav;
  let legacy = null;
  try {
    legacy = normalizeFavorite(parse(await storage.getItem(EXPRESS_STORE_KEY)));
  } catch {
    legacy = null;
  }
  if (legacy && legacy.id) return legacy;
  return fav || legacy || null;
}

const listeners = new Set();

/** Prévenu à chaque changement (Courses, Réglages et Menu en une phrase restent d'accord). */
export function onFavoriteChange(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Enregistre le choix (les deux clés) et prévient les écrans ouverts. Rend la valeur retenue ou null. */
export async function saveFavorite(value, storage = AsyncStorage) {
  const fav = normalizeFavorite(value);
  if (!fav || !fav.id) return null;
  const raw = JSON.stringify(fav);
  await Promise.all([
    Promise.resolve()
      .then(() => storage.setItem(FAVORITE_KEY, raw))
      .catch(() => {}),
    Promise.resolve()
      .then(() => storage.setItem(EXPRESS_STORE_KEY, raw))
      .catch(() => {}),
  ]);
  for (const fn of Array.from(listeners)) {
    try {
      fn(fav);
    } catch {
      // un écran qui plante ne bloque pas les autres
    }
  }
  return fav;
}

/**
 * Ce que l'écran peut proposer pour la favorite, selon l'adaptateur (en-tête de enseignes.js) :
 * { kind: 'pearl' | 'enseigne', enseigne, searchUrl(name) | null, siteUrl | null }.
 * Pas de favorite (ou id inconnu) : comportement Pearl d'aujourd'hui.
 * Recherche article par article seulement si l'adaptateur la fournit et hors mode magasin (comme Express).
 */
export function favoriteActions(fav) {
  const f = normalizeFavorite(fav);
  if (!f || !f.id || f.id === PEARL_ID) {
    return { kind: 'pearl', enseigne: null, searchUrl: null, siteUrl: null };
  }
  const e = enseigneById(f.id);
  const ad = adapterFor(f.id);
  const inStore = f.mode === 'magasin' || !e.search;
  const search =
    !inStore && ad && typeof ad.searchUrl === 'function'
      ? (name) => {
          try {
            return ad.searchUrl(name) || null;
          } catch {
            return null;
          }
        }
      : null;
  return {
    kind: 'enseigne',
    enseigne: e,
    searchUrl: search,
    siteUrl: (ad && typeof ad.siteUrl === 'string' && ad.siteUrl) || null,
  };
}
