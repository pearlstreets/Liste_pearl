// Semaine partagée par un lien : création du lien (compte connecté) et lecture d'un lien reçu (sans compte).
import { apiJsonWithStatus, getTokens } from './api';
import { chargeSemaine } from '../lib/menus/partage';
import { joursSemaineRecue } from '../lib/menus/sharedWeek';

const CHEMIN = '/users/list-menus/week-share/';
export const DELAI_CREATION_MS = 4000;
const DELAI_LECTURE_MS = 8000;

async function demanderCode(meals, recipeById) {
  try {
    const repas = chargeSemaine(meals, recipeById);
    if (!repas.length) return '';
    const jetons = await getTokens();
    if (!jetons || !jetons.access) return '';
    const res = await apiJsonWithStatus('POST', CHEMIN, { meals: repas }, { timeoutMs: DELAI_CREATION_MS });
    return res.ok && res.data && typeof res.data.code === 'string' ? res.data.code : '';
  } catch {
    return '';
  }
}

/**
 * Code du lien de la semaine, ou '' : sans compte, sans plat du catalogue, refus du serveur ou hors ligne, la
 * semaine se partage sans lien. Rend toujours la main en 4 s (le renouvellement du jeton peut durer davantage).
 */
export async function creerLienSemaine(meals, recipeById) {
  let minuteur;
  const fin = new Promise((r) => {
    minuteur = setTimeout(() => r(''), DELAI_CREATION_MS);
  });
  try {
    return await Promise.race([demanderCode(meals, recipeById), fin]);
  } finally {
    clearTimeout(minuteur);
  }
}

/**
 * Semaine d'un lien reçu : { etat: 'ok', jours } | { etat: 'expire' } (404) | { etat: 'occupe' } (trop de
 * lectures, serveur indisponible) | { etat: 'horsLigne' }. Ne lève jamais.
 */
export async function lireSemaineRecue(code) {
  try {
    const res = await apiJsonWithStatus('GET', `${CHEMIN}${encodeURIComponent(code)}/`, undefined, {
      timeoutMs: DELAI_LECTURE_MS,
    });
    if (res.status === 404) return { etat: 'expire' };
    const jours = res.ok ? joursSemaineRecue(res.data) : [];
    return jours.length ? { etat: 'ok', jours } : { etat: 'occupe' };
  } catch {
    return { etat: 'horsLigne' };
  }
}
