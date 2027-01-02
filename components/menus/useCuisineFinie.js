// Fin du mode cuisine : le repas de la semaine cuisiné est coché « Mangé » dans le suivi (MENUS_SUIVI), comme la
// case de sa carte. Seulement pour un repas du plan avec ce plat, daté d'aujourd'hui ou d'avant ; jamais décoché.
import { useCallback } from 'react';
import { useMenus } from './MenusContext';
import { dateDe, lireSuivi, marquerRepasPlan } from '../../lib/menus/suivi';
import { repasCuisineFinie } from '../../lib/menus/menusElan';
import { mealSide } from '../../lib/menus/sides';
import { memoriserCapRepas } from './cuisine/Fin';

export default function useCuisineFinie(id, mealKey) {
  const m = useMenus();
  return useCallback(async () => {
    try {
      if (!m || !mealKey) return;
      const r = repasCuisineFinie(m.plan, mealKey, id, dateDe());
      const recipe = r && m.recipeById ? m.recipeById.get(id) : null;
      if (!recipe) return;
      const titre = m.texts && m.texts.recipeTitle ? m.texts.recipeTitle(id) : '';
      const side = mealSide(r.meal, m.recipeById);
      await marquerRepasPlan(r.date, r.meal, recipe, titre, side, null, m.profile);
      await memoriserCapRepas(await lireSuivi());
    } catch {
      // le suivi n'empêche jamais la fermeture du mode cuisine
    }
  }, [m, id, mealKey]);
}
