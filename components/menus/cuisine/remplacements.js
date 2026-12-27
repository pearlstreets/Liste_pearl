// Rappel des ingrédients remplacés dans les étapes (« Yaourt grec à la place de : Crème fraîche »).
import { getTexts } from '../../../lib/menus/recipes';
import { isMondeId } from '../../../lib/menus/catalog';
import { buildCookPlan } from '../../../lib/menus/cookPlan';
import { clesParEtape } from '../../../lib/menus/cuisineVue';

/** Ingrédients cités par chaque étape (plan du mode optimisé, sur le texte français quand il existe). */
export function clesDesEtapes(recipe, steps, lang) {
  if (!recipe || !steps || !steps.length) return {};
  try {
    let fr = { recipeSteps: () => [], ingredientName: (k) => k };
    try {
      fr = getTexts('fr');
    } catch {}
    let frSteps = [];
    try {
      frSteps = isMondeId(recipe.id) ? (lang === 'fr' ? steps : []) : fr.recipeSteps(recipe.id);
    } catch {}
    return clesParEtape(
      buildCookPlan({ recipe, steps, frSteps, ingredientName: fr.ingredientName }).tasks
    );
  } catch {
    return {};
  }
}

/** Texte du rappel, un remplacement par ligne ; '' sans remplacement. */
export const texteRemplacements = (liste, t, nom) =>
  (liste || [])
    .map((r) => t('recettesPlus.sub.instead', { par: nom(r.par), de: nom(r.de) }))
    .join('\n');
