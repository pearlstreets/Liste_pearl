// Registre horodaté des ingrédients exclus retirés volontairement (profile.excludedRemoved), pour qu'une
// fusion avec un autre appareil ne les ramène pas (sync.js, unirProfil). Fonctions pures, jamais de levée.
import { estObjet, arr } from './util';

const INTERDITES = ['__proto__', 'constructor', 'prototype'];

// Registre horodaté des ingrédients exclus (profile.excludedRemoved) : { <clé>: date }. Date positive = retrait
// volontaire ; date négative = remis à cette date (|date|). Seule la date la plus récente (en valeur absolue)
// compte pour une clé. Il ne concerne QUE excludedIngredients : allergies et régimes restent en union stricte.
export const REGISTRE_EXCLUS_MAX = 200;

/** Registre lisible quelle que soit sa forme : clés texte, dates entières non nulles, 200 au plus. */
export function cleanRegistreExclus(v) {
  if (!estObjet(v)) return {};
  const e = Object.entries(v).filter(
    ([k, t]) =>
      typeof k === 'string' && k && !INTERDITES.includes(k) && Number.isSafeInteger(t) && t !== 0
  );
  e.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return Object.fromEntries(e.slice(0, REGISTRE_EXCLUS_MAX));
}

/** Deux registres réunis : pour chaque clé, l'événement le plus récent (retrait ou remise). */
export function unirRegistreExclus(a, b) {
  const out = { ...cleanRegistreExclus(a) };
  for (const [k, t] of Object.entries(cleanRegistreExclus(b)))
    if (!(k in out) || Math.abs(t) > Math.abs(out[k])) out[k] = t;
  return cleanRegistreExclus(out);
}

/**
 * Note dans le registre les ingrédients exclus retirés (date positive) ou remis (date négative) entre
 * `avant` et `apres` (listes de clés). Rend le nouveau registre. Pur.
 */
export function noterRetraitsExclus(avant, apres, registre, now = Date.now()) {
  const a = new Set(arr(avant).map(String));
  const b = new Set(arr(apres).map(String));
  const t = Math.max(1, Math.round(Number(now) || 0));
  const out = { ...cleanRegistreExclus(registre) };
  for (const k of a) if (!b.has(k)) out[k] = t;
  for (const k of b) if (!a.has(k) && k in out) out[k] = -t;
  return cleanRegistreExclus(out);
}
