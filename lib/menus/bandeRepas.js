// Bande « Mes repas » (Ma semaine) : repas prévus d'un jour, rangées de cartes, jour entièrement fait.
import { repasMange } from './suivi';

/** Repas prévus d'un jour de mealsByDay (recette ou repas libre), dans l'ordre matin, midi, soir. */
export const repasDesCreneaux = (jour) =>
  [jour && jour.matin, jour && jour.midi, jour && jour.soir].filter((m) => m && (m.recipeId || m.free));

/** Repas en rangées : deux repas qui se suivent et que `cote` accepte vont ensemble, les autres restent seuls. */
export function rangeesRepas(repas, cote) {
  const out = [];
  const liste = repas.filter(Boolean);
  // Trois plats : le premier seul, midi et soir ensemble.
  let i = 0;
  if (liste.length === 3 && liste.every(cote)) out.push([liste[i++]]);
  while (i < liste.length) {
    const b = liste[i + 1];
    if (b && cote(liste[i]) && cote(b)) {
      out.push([liste[i], b]);
      i += 2;
    } else out.push([liste[i++]]);
  }
  return out;
}

/** Tous les repas cuisinables du jour sont cochés « Mangé » (faux s'il n'y en a aucun). */
export function repasTousFaits(repas, suivi, date) {
  const recettes = repas.filter((m) => m.recipeId && !m.free);
  return !!(
    suivi &&
    date &&
    recettes.length &&
    recettes.every((m) => repasMange(suivi, date, `menu:${m.key}`, m.recipeId))
  );
}

/** Jour passé dont les repas cuisinables ne sont pas tous cochés « Mangé » (faux tant que le suivi n'est pas lu). */
export const repasManques = (repas, suivi, date, today) =>
  !!(suivi && date && today && date < today) &&
  repas.some((m) => m.recipeId && !m.free) &&
  !repasTousFaits(repas, suivi, date);
