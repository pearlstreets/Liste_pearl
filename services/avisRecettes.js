// Notes et avis des recettes Pearl List (serveur Pearl Streets).
// Lecture sans compte ; écriture avec le compte client. Cache court en mémoire.
import { apiJsonWithStatus, getTokens } from './api';
import { NOTES_IDS_MAX, notesPropres, recetteNotable, resumePropre } from '../lib/menus/avis';

const BASE = '/users/list-menus';
const CACHE_MS = 60 * 1000;
const TIMEOUT_MS = 8000;

const cacheAvis = new Map(); // recipeId -> { t, resume } (première page)
const cacheNotes = new Map(); // recipeId -> { t, note | null }

const frais = (e) => e && Date.now() - e.t < CACHE_MS;
const urlAvis = (id) => `${BASE}/recettes/${encodeURIComponent(id)}/avis/`;

export async function estConnecte() {
  try {
    const tokens = await getTokens();
    return !!(tokens && tokens.access);
  } catch {
    return false;
  }
}

/** Erreur portant le code du serveur (`auth`, `customer_account_required`, `text_too_long`…). */
function erreur(res) {
  const e = new Error('avis');
  e.status = res ? res.status : 0;
  e.code =
    res && (res.status === 401 || (res.status === 403 && !(res.data && res.data.code)))
      ? 'auth'
      : (res && res.data && res.data.code) || 'network';
  return e;
}

export function oublierAvis(recipeId) {
  cacheAvis.delete(recipeId);
  cacheNotes.delete(recipeId);
}

/** Résumé et avis d'une recette (page 1 en cache). Lève une erreur si le serveur ne répond pas. */
export async function lireAvis(recipeId, { page = 1, force = false } = {}) {
  if (!recetteNotable(recipeId)) return null;
  const e = cacheAvis.get(recipeId);
  if (page === 1 && !force && frais(e)) return e.resume;
  const q = page > 1 ? `?page=${page}` : '';
  const res = await apiJsonWithStatus('GET', urlAvis(recipeId) + q, undefined, {
    timeoutMs: TIMEOUT_MS,
  });
  const resume = res.ok ? resumePropre(res.data) : null;
  if (!resume) throw erreur(res);
  if (page === 1) cacheAvis.set(recipeId, { t: Date.now(), resume });
  return resume;
}

async function ecrire(method, recipeId, body) {
  const res = await apiJsonWithStatus(method, urlAvis(recipeId), body, { timeoutMs: TIMEOUT_MS });
  const resume = res.ok ? resumePropre(res.data) : null;
  if (!resume) throw erreur(res);
  oublierAvis(recipeId);
  cacheAvis.set(recipeId, { t: Date.now(), resume });
  return resume;
}

/** Crée ou modifie mon avis ; rend le résumé à jour. */
export const envoyerAvis = (recipeId, note, texte) =>
  ecrire('POST', recipeId, { note, texte: texte || '' });

/** Retire mon avis ; rend le résumé à jour. */
export const supprimerAvis = (recipeId) => ecrire('DELETE', recipeId);

/** Bascule « Utile » ; rend { jeTrouveUtile, utile }. */
export async function basculerUtile(recipeId, avisId) {
  const res = await apiJsonWithStatus('POST', `${BASE}/avis/${avisId}/utile/`, undefined, {
    timeoutMs: TIMEOUT_MS,
  });
  if (!res.ok || !res.data || typeof res.data.je_trouve_utile !== 'boolean') throw erreur(res);
  cacheAvis.delete(recipeId);
  return { jeTrouveUtile: res.data.je_trouve_utile, utile: Number(res.data.utile_count) || 0 };
}

/**
 * Notes de plusieurs recettes pour les cartes : { id: { moyenne, nombre } }, seulement celles qui ont
 * de vrais avis. Hors ligne ou erreur : ce qui est en cache, jamais d'erreur.
 */
export async function lireNotes(ids) {
  const voulus = [...new Set((ids || []).filter(recetteNotable))];
  const out = {};
  const manquants = [];
  for (const id of voulus) {
    const e = cacheNotes.get(id);
    if (frais(e)) {
      if (e.note) out[id] = e.note;
    } else manquants.push(id);
  }
  for (let i = 0; i < manquants.length; i += NOTES_IDS_MAX) {
    const lot = manquants.slice(i, i + NOTES_IDS_MAX);
    try {
      const res = await apiJsonWithStatus(
        'GET',
        `${BASE}/recettes/notes/?ids=${lot.map(encodeURIComponent).join(',')}`,
        undefined,
        { timeoutMs: TIMEOUT_MS }
      );
      if (!res.ok) continue;
      const notes = notesPropres(res.data);
      const t = Date.now();
      for (const id of lot) {
        cacheNotes.set(id, { t, note: notes[id] || null });
        if (notes[id]) out[id] = notes[id];
      }
    } catch {
      /* hors ligne : rien de plus */
    }
  }
  return out;
}
