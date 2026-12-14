// Contenu partagé vers Pearl List depuis une autre app (feuille de partage du téléphone) :
//   - une page web (lien) -> « Ma recette » avec le lien pré-rempli et l'import lancé ;
//   - un texte -> ajouté à Ma Liste (lu par parseMulti).
// Module pur (aucun React, aucun module natif) : lecture du partage et destination en attente,
// prise par l'écran concerné quand il est prêt. Jamais d'exception.

const URL_RE = /https?:\/\/[^\s<>"']+/i;
const TEXTE_MAX = 2000;

// Lignes du texte partagé autres que le lien (lien retiré, lignes vides ignorées).
function lignesHorsLien(texte, url) {
  return texte
    .split(/\r?\n/)
    .map((l) => l.split(url).join('').replace(URL_RE, '').trim())
    .filter((l) => /[\p{L}\p{N}]/u.test(l));
}

/** Partage reçu ({ text, webUrl, ... }) -> { type: 'recette', url, texteListe? } | { type: 'liste', texte } | null.
 *  `texteListe` : présent quand le texte porte, en plus du lien, au moins 2 lignes (une liste de
 *  courses avec un lien, par ex.). L'écran qui reçoit peut alors proposer Recette ou Liste. */
export function analyserPartage(partage) {
  if (!partage || typeof partage !== 'object') return null;
  const lien =
    typeof partage.webUrl === 'string' && /^https?:\/\//i.test(partage.webUrl)
      ? partage.webUrl
      : null;
  const texte = typeof partage.text === 'string' ? partage.text.trim() : '';
  const url = lien || (URL_RE.exec(texte) || [])[0] || null;
  if (url) {
    const dest = { type: 'recette', url: url.replace(/[).,;!?]+$/, '') };
    const reste = texte ? lignesHorsLien(texte, url) : [];
    if (reste.length >= 2) dest.texteListe = reste.join('\n').slice(0, TEXTE_MAX);
    return dest;
  }
  if (texte) return { type: 'liste', texte: texte.slice(0, TEXTE_MAX) };
  return null;
}

// Lien d'ouverture posé par expo-share-intent (pearl-list://dataUrl=<clé>) : traité seulement par
// RecepteurPartage (app/Racine.js), jamais par la navigation ni les autres écouteurs de liens.
const URL_PARTAGE_RE = /^pearl-list:\/\/+dataUrl=/i;

/** Vrai pour une URL d'ouverture du partage entrant (expo-share-intent). */
export function estUrlPartageEntrant(url) {
  return typeof url === 'string' && URL_PARTAGE_RE.test(url.trim());
}

/** Filtre de la config linking de la navigation : faux pour les URL du partage entrant. */
export function lienPourNavigation(url) {
  return !estUrlPartageEntrant(url);
}

let enAttente = null;
const abonnes = new Set();

/** Garde la destination et prévient les écrans abonnés. */
export function poserPartage(dest) {
  if (!dest || (dest.type !== 'recette' && dest.type !== 'liste')) return;
  enAttente = { ...dest, at: Date.now() };
  for (const fn of [...abonnes]) {
    try {
      fn(enAttente);
    } catch {
      /* un abonné défaillant n'arrête pas les autres */
    }
  }
}

/** Destination en attente de ce type (puis oubliée), ou null. */
export function prendrePartage(type) {
  if (!enAttente || (type && enAttente.type !== type)) return null;
  const d = enAttente;
  enAttente = null;
  return d;
}

export const partageEnAttente = (type) => !!enAttente && (!type || enAttente.type === type);

/** fn(destination) à chaque partage reçu. Renvoie le désabonnement. */
export function onPartage(fn) {
  if (typeof fn !== 'function') return () => {};
  abonnes.add(fn);
  return () => abonnes.delete(fn);
}
