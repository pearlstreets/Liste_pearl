// Bande « Mes repas » (Ma semaine) : repas prévus d'un jour, plat montré dans son rond, jour entièrement fait.
import { repasMange } from './suivi';

/** Repas prévus d'un jour de mealsByDay (recette ou repas libre), dans l'ordre matin, midi, soir. */
export const repasDuJour = (jour) =>
  [jour && jour.matin, jour && jour.midi, jour && jour.soir].filter((m) => m && (m.recipeId || m.free));

/** Plat montré : celui du soir, sinon du midi, sinon du matin (null si aucune recette connue). */
export function platDuJour(repas, recipeById) {
  for (let i = repas.length - 1; i >= 0; i--) {
    const r = repas[i].recipeId ? recipeById.get(repas[i].recipeId) : null;
    if (r) return r;
  }
  return null;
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
