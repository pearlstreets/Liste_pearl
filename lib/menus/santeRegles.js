// Règles pures de la santé connectée (aucun module natif, aucun stockage).

/** Part des calories actives mesurées (montre) qui s'ajoute au besoin du jour : la moitié au plus. */
export const PART_KCAL_ACTIVES = 0.5;
/** Plafond du supplément : une mesure aberrante ne gonfle pas l'objectif. */
export const BONUS_KCAL_MAX = 1000;

/** Supplément de besoin (kcal) pour des calories actives mesurées : 50 % arrondis, plafonné, 0 si invalide. */
export function bonusKcalActives(kcalActives) {
  const k = Number(kcalActives);
  if (!Number.isFinite(k) || k <= 0) return 0;
  return Math.min(BONUS_KCAL_MAX, Math.round(k * PART_KCAL_ACTIVES));
}

/**
 * Objectif du jour avec le supplément ; sans objectif de base (0 = inconnu), rien n'est ajouté.
 * dejaCompte = supplément d'entraînement déjà inclus dans la base (jour de séance Muscu) : il est retiré du
 * supplément pour que la même dépense ne soit pas comptée deux fois.
 */
export const kcalAvecActives = (base, kcalActives, dejaCompte = 0) => {
  const b = Math.round(Number(base) || 0);
  if (b <= 0) return b;
  const deja = Math.max(0, Math.round(Number(dejaCompte) || 0));
  return b + Math.max(0, bonusKcalActives(kcalActives) - deja);
};
