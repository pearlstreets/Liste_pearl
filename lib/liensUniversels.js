// Liens universels de Pearl List (https://pearlstreets.com/list/...) : lecture de l'adresse et destination en
// attente, prise par l'écran Menus. Module pur (aucun React, aucun stockage), jamais d'exception.

export const HOTES = ['pearlstreets.com', 'www.pearlstreets.com'];
export const PREFIXE = '/list/';
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
// Bouton « Ouvrir dans Pearl List » des pages web (recette, semaine, invitation).
const APP_RE = /^pearl-list:\/\/+(recette|semaine|invitation)\/([A-Za-z0-9_-]{1,80})\/?(?:[?#].*)?$/i;
const CODE_RE = /^[A-Za-z0-9_-]{4,64}$/; // semaine et invitation : code du serveur

/**
 * Adresse -> { type: 'recette' | 'semaine' | 'invitation', id } ou null.
 *   https://pearlstreets.com/list/recette/<id>
 *   https://pearlstreets.com/list/semaine/<code>
 *   https://pearlstreets.com/list/invitation/<code>
 *   pearl-list://recette/<id>, pearl-list://semaine/<code>, pearl-list://invitation/<code>
 */
export function lireLien(url) {
  if (typeof url !== 'string') return null;
  const app = APP_RE.exec(url.trim());
  if (app) {
    const type = app[1].toLowerCase();
    return type === 'recette' || CODE_RE.test(app[2]) ? { type, id: app[2] } : null;
  }
  const m = /^https:\/\/([^/?#:]+)(\/[^?#]*)?/i.exec(url.trim());
  if (!m || !HOTES.includes(m[1].toLowerCase())) return null;
  const chemin = m[2] || '';
  if (!chemin.toLowerCase().startsWith(PREFIXE)) return null;
  const morceaux = chemin.slice(PREFIXE.length).replace(/\/+$/, '').split('/');
  if (morceaux.length !== 2) return null;
  let id = morceaux[1];
  try {
    id = decodeURIComponent(id);
  } catch {
    return null;
  }
  const type = morceaux[0].toLowerCase();
  if (!['recette', 'semaine', 'invitation'].includes(type) || !ID_RE.test(id)) return null;
  return { type, id };
}

let enAttente = null;
const ouvertures = new Set();

/** Garde la destination et prévient l'écran Menus s'il est déjà là. */
export function poserLien(dest) {
  if (!dest || typeof dest.type !== 'string') return;
  enAttente = dest;
  for (const fn of [...ouvertures]) {
    try {
      fn(dest);
    } catch {
      /* un abonné défaillant n'arrête pas les autres */
    }
  }
}

export const lienEnAttente = () => !!enAttente;

/** Rend la destination en attente et l'oublie. */
export function prendreLien() {
  const d = enAttente;
  enAttente = null;
  return d;
}

/** fn(destination) quand un lien vient d'être posé. Renvoie le désabonnement. */
export function onLienOuvert(fn) {
  ouvertures.add(fn);
  return () => ouvertures.delete(fn);
}

/** Lien reçu (lancement ou app ouverte) : retient la destination. -> vrai si c'est un lien Pearl List. */
export function recevoirUrl(url) {
  const d = lireLien(url);
  if (!d) return false;
  poserLien(d);
  return true;
}

export function _reinitialiser() {
  enAttente = null;
  ouvertures.clear();
}
