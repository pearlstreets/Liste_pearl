// « Économie estimée » de Ma semaine : ce que les repas cuisinés à la maison font gagner face à des repas pris
// à l'extérieur. Estimation indicative (jamais une dépense mesurée), calculée avec les MÊMES coûts par repas et les
// MÊMES convives que les cartes repas et le budget de Ma semaine. Montants en euros, comme le reste de Menus.
import { estObjet, estNombre, arr, round2 } from './util';

/** Prix moyen d'un repas pris à l'extérieur (livré ou au restaurant), en euros par personne. */
export const PRIX_REPAS_DEHORS_PAR_PERS = 15;

/** Plafond mensuel de l'économie annoncée (euros), pour ne jamais promettre un gain irréaliste. */
export const PLAFOND_MOIS = 250;

/** Plafond de la semaine : plafond mensuel ramené à une semaine (250 × 12 / 52, arrondi), soit 58 €. */
export const PLAFOND_SEMAINE = Math.round((PLAFOND_MOIS * 12) / 52);

// Repas cuisiné à la maison : une recette posée, ni repas libre (restaurant, invités...), ni petit-déjeuner.
// Un reste compte comme un repas maison. Le budget achète ses portions au repas source (cookPersons = convives du
// repas + convives de ses restes) et ne lui ajoute rien. Ici, chaque repas est compté à son prix par personne
// × ses propres convives : source et reste réunis donnent donc exactement prix × cookPersons, le même coût que le
// budget (aucune portion comptée deux fois, aucune oubliée).
function estRepasMaison(meal) {
  return estObjet(meal) && !!meal.recipeId && !meal.free && meal.slot !== 'matin';
}

/**
 * economieSemaine({ meals, costs }) -> économie estimée de la semaine, ou null quand rien n'est à annoncer
 * (aucun repas maison, aucun coût connu).
 * - meals : repas du plan (plan.meals), convives de chaque repas dans `persons`.
 * - costs : { [meal.key]: coût estimé par personne } (celui affiché sur les cartes repas, accompagnement compris).
 * Rend { economie, brut, plafonne, coutParPers, repas, portions, prixDehors, plafond } :
 * economie = min(somme des gains par repas, PLAFOND_SEMAINE), gain d'un repas =
 * max(0, PRIX_REPAS_DEHORS_PAR_PERS × convives − coût estimé du repas) ; coutParPers = coût total / portions.
 */
export function economieSemaine({ meals, costs } = {}) {
  try {
    const prix = estObjet(costs) ? costs : {};
    let brut = 0;
    let total = 0;
    let portions = 0;
    let repas = 0;
    for (const meal of arr(meals)) {
      if (!estRepasMaison(meal)) continue;
      const convives = Number(meal.persons);
      const parPers = prix[meal.key];
      if (!estNombre(convives) || !(convives > 0) || !estNombre(parPers) || parPers < 0) continue;
      const cout = parPers * convives;
      brut += Math.max(0, PRIX_REPAS_DEHORS_PAR_PERS * convives - cout);
      total += cout;
      portions += convives;
      repas += 1;
    }
    if (!repas || !(portions > 0) || !(total > 0)) return null;
    const economie = round2(Math.min(brut, PLAFOND_SEMAINE));
    const coutParPers = round2(total / portions);
    if (!estNombre(economie) || !estNombre(coutParPers)) return null;
    return {
      economie,
      brut: round2(brut),
      plafonne: brut > PLAFOND_SEMAINE,
      coutParPers,
      repas,
      portions: round2(portions),
      prixDehors: PRIX_REPAS_DEHORS_PAR_PERS,
      plafond: PLAFOND_SEMAINE,
    };
  } catch {
    return null;
  }
}
