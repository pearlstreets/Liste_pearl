// Durées de recette affichées : minutes sous 2 heures (texte habituel), heures sous 2 jours, puis jours
// entiers. Texte seulement : filtres, tri et minuteurs gardent les minutes brutes.

export const DUREE_HEURES_MIN = 120;
export const DUREE_JOURS_MIN = 2 * 24 * 60;

/** dureeTexte(t, minutes) -> « 45 min », « 2 h 30 », « 60 jours ». t : textes de « menus » (useT). */
export function dureeTexte(t, minutes) {
  const n = Math.round(Number(minutes)) || 0;
  if (n < DUREE_HEURES_MIN) return t('recipe.minutes', { n: minutes });
  if (n >= DUREE_JOURS_MIN) return t('duree.jours', { count: Math.round(n / 1440) });
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m
    ? t('suivi.heuresMinutes', { h, m: String(m).padStart(2, '0') })
    : t('suivi.heures', { h });
}

/**
 * Phrase contenant une ou plusieurs durées en minutes. cle : phrase habituelle (« Repos : {{n}} min »),
 * gardée quand toutes les durées sont courtes ; cleLongue : la même sans l'unité (« Repos : {{n}} »).
 */
export function phraseDuree(t, cle, cleLongue, durees) {
  const noms = Object.keys(durees);
  if (noms.every((k) => !(Math.round(Number(durees[k])) >= DUREE_HEURES_MIN))) return t(cle, durees);
  return t(cleLongue, Object.fromEntries(noms.map((k) => [k, dureeTexte(t, durees[k])])));
}
