// lib/menus/eligiblesCuisinees.js
// « Adapté à mon profil » suit les ingrédients remplacés (« Remplacer ») : une recette dont le remplaçant lève
// l'interdit revient dans la liste, une recette dont le remplaçant en crée un en sort. Seules les recettes
// remplacées sont relues, avec le même verdict que l'alerte de leur carte. Ne lève jamais.
import { rowFromId } from './catalog';
import { recetteAvecSubstitutions } from './coursesFoyer';
import { prepareElig, rejectWith } from './pool';

/**
 * base : { legacy, allowed } (recettes écrites à la main admises, masque des cases du catalogue ou null).
 * recipeById : id -> recette d'origine. Rend `base` telle quelle si rien ne change ; le masque, mémorisé, est copié.
 */
export function eligiblesCuisinees(base, { substitutions, recipeById, ingredients, profile } = {}) {
  try {
    if (!base || !substitutions || typeof substitutions !== 'object') return base;
    const e = prepareElig(profile);
    let { legacy, allowed } = base;
    for (const id of Object.keys(substitutions)) {
      const origine = recipeById(id);
      if (!origine || origine.custom) continue;
      const cuisinee = recetteAvecSubstitutions(origine, substitutions);
      if (cuisinee === origine) continue;
      const admise = !rejectWith(cuisinee, ingredients, e);
      // même verdict qu'à l'origine : la liste de départ fait foi
      if (admise === !rejectWith(origine, ingredients, e)) continue;
      const row = rowFromId(id);
      if (allowed && row >= 0 && row < allowed.length) {
        if (allowed === base.allowed) allowed = allowed.slice();
        allowed[row] = admise ? 1 : 0;
      } else if (Array.isArray(legacy)) {
        const sans = legacy.filter((r) => r.id !== id);
        legacy = admise ? [...sans, origine] : sans;
      }
    }
    return legacy === base.legacy && allowed === base.allowed ? base : { ...base, legacy, allowed };
  } catch {
    return base;
  }
}
