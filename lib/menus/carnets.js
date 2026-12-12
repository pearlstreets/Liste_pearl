// Carnets de recettes favorites (« Dîners d'invités »...), sauvegardés sur le compte (clé de synchro « carnets »).
// Fonctions pures, tolérantes à tout format : jamais de levée.
//
// Format : { v: 1, carnets: { <id>: { name, ids: [recettes], u: date de modification } },
//            supprimes: { <id>: date de suppression } }.
// Un carnet supprimé laisse une marque (`supprimes`) pour qu'une fusion ne le ramène pas, sauf s'il a été
// modifié depuis sur un autre appareil.
import { estObjet, arr, coupeTexte } from './util';

export const CARNETS_MAX = 30;
export const RECETTES_PAR_CARNET_MAX = 500;
export const NOM_CARNET_MAX = 40;
const SUPPRIMES_MAX = 100;
const INTERDITES = ['__proto__', 'constructor', 'prototype'];

const idValide = (id) =>
  typeof id === 'string' && id !== '' && id.length <= 40 && !INTERDITES.includes(id);
const dateValide = (t) => Number.isSafeInteger(t) && t > 0;
const sansDouble = (a) => a.filter((x, i) => a.indexOf(x) === i);

export const carnetsVides = () => ({ v: 1, carnets: {}, supprimes: {} });

/** Nom affichable d'un carnet : texte nettoyé, borné, sans espaces en trop. */
export const nomCarnet = (n) =>
  typeof n === 'string' ? coupeTexte(n.replace(/\s+/g, ' ').trim(), NOM_CARNET_MAX) : '';

function bornerSuppressions(s) {
  return Object.fromEntries(
    Object.entries(s)
      .sort((a, b) => b[1] - a[1])
      .slice(0, SUPPRIMES_MAX)
  );
}

/** Valeur lisible quelle que soit sa forme : carnets valides gardés, le reste ignoré. */
export function cleanCarnets(v) {
  const o = estObjet(v) ? v : {};
  const supprimes = {};
  if (estObjet(o.supprimes))
    for (const [id, t] of Object.entries(o.supprimes))
      if (idValide(id) && dateValide(t)) supprimes[id] = t;
  const carnets = {};
  if (estObjet(o.carnets)) {
    for (const [id, c] of Object.entries(o.carnets)) {
      if (!idValide(id) || !estObjet(c)) continue;
      const u = dateValide(c.u) ? c.u : 1;
      if (supprimes[id] >= u) continue;
      const name = nomCarnet(c.name);
      if (!name) continue;
      if (Object.keys(carnets).length >= CARNETS_MAX) break;
      const ids = sansDouble(arr(c.ids).filter((x) => typeof x === 'string' && x)).slice(
        0,
        RECETTES_PAR_CARNET_MAX
      );
      carnets[id] = { name, ids, u };
    }
  }
  return { v: 1, carnets, supprimes: bornerSuppressions(supprimes) };
}

/** Forme attendue pour la synchro. */
export const carnetsValides = (v) => estObjet(v);

/** Nouveau carnet (nom vide, doublon de nom ou nombre maximal atteint : état inchangé). */
export function creerCarnet(state, name, id, now = Date.now()) {
  const s = cleanCarnets(state);
  const n = nomCarnet(name);
  if (!n || !idValide(id) || s.carnets[id]) return s;
  if (Object.keys(s.carnets).length >= CARNETS_MAX) return s;
  const bas = n.toLowerCase();
  if (Object.values(s.carnets).some((c) => c.name.toLowerCase() === bas)) return s;
  const supprimes = { ...s.supprimes };
  delete supprimes[id];
  return { ...s, carnets: { ...s.carnets, [id]: { name: n, ids: [], u: now } }, supprimes };
}

/** Ajoute (on = true) ou retire (on = false) une recette d'un carnet ; sans `on`, bascule. */
export function basculerRecette(state, carnetId, recipeId, on, now = Date.now()) {
  const s = cleanCarnets(state);
  const c = s.carnets[carnetId];
  if (!c || typeof recipeId !== 'string' || !recipeId) return s;
  const dedans = c.ids.includes(recipeId);
  const veut = typeof on === 'boolean' ? on : !dedans;
  if (veut === dedans) return s;
  if (veut && c.ids.length >= RECETTES_PAR_CARNET_MAX) return s;
  const ids = veut ? [...c.ids, recipeId] : c.ids.filter((x) => x !== recipeId);
  return { ...s, carnets: { ...s.carnets, [carnetId]: { ...c, ids, u: now } } };
}

/** Supprime un carnet (les recettes restent en favoris). */
export function supprimerCarnet(state, carnetId, now = Date.now()) {
  const s = cleanCarnets(state);
  if (!s.carnets[carnetId]) return s;
  const carnets = { ...s.carnets };
  delete carnets[carnetId];
  return { ...s, carnets, supprimes: bornerSuppressions({ ...s.supprimes, [carnetId]: now }) };
}

/** Carnets triés par nom : [{ id, name, ids }]. */
export function listeCarnets(state, locale) {
  const s = cleanCarnets(state);
  return Object.entries(s.carnets)
    .map(([id, c]) => ({ id, name: c.name, ids: c.ids }))
    .sort((a, b) => {
      try {
        return a.name.localeCompare(b.name, locale);
      } catch {
        return a.name < b.name ? -1 : 1;
      }
    });
}

/** Identifiants des carnets qui contiennent cette recette. */
export function carnetsDeRecette(state, recipeId) {
  const s = cleanCarnets(state);
  return Object.keys(s.carnets).filter((id) => s.carnets[id].ids.includes(recipeId));
}

/** Favoris d'un carnet (seulement ceux encore en favoris, dans l'ordre des favoris). */
export function favorisDuCarnet(state, carnetId, favorites) {
  const s = cleanCarnets(state);
  const c = s.carnets[carnetId];
  const fav = arr(favorites);
  if (!c) return fav;
  const dans = new Set(c.ids);
  return fav.filter((id) => dans.has(id));
}

/**
 * Réunit deux versions (vrai conflit entre deux appareils) : carnets des deux côtés, recettes réunies, nom
 * du plus récent ; un carnet supprimé ne revient pas, sauf modifié après sa suppression.
 */
export function unirCarnets(ancien, recent) {
  const A = cleanCarnets(ancien);
  const B = cleanCarnets(recent);
  const supprimes = { ...A.supprimes };
  for (const [id, t] of Object.entries(B.supprimes)) if (!(supprimes[id] >= t)) supprimes[id] = t;
  const carnets = {};
  for (const id of new Set([...Object.keys(B.carnets), ...Object.keys(A.carnets)])) {
    const a = A.carnets[id];
    const b = B.carnets[id];
    let c;
    if (a && b) {
      const [vieux, neuf] = a.u > b.u ? [b, a] : [a, b];
      c = { name: neuf.name, ids: sansDouble([...neuf.ids, ...vieux.ids]), u: Math.max(a.u, b.u) };
    } else c = a || b;
    if (supprimes[id] >= c.u) continue;
    carnets[id] = c;
  }
  return cleanCarnets({ v: 1, carnets, supprimes });
}
