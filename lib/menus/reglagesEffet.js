// Effet d'un réglage des menus AVANT de l'appliquer (« 4 repas vont changer ») : quels repas de la semaine ne
// conviendraient plus avec le profil modifié. Mêmes règles que la composition (pool.js : régime, allergies,
// exclusions, temps maximal, équipement). Fonction pure, jamais de levée : en cas de doute, aucun repas compté.
import { estObjet, arr, parseMealKey } from './util';
import { prepareElig, rejectWith, unsuitableMeals } from './pool';

/**
 * repasAChanger(plan, { recipes, ingredients, profile, avant, texts })
 * -> { total, regime: [clés], autres: [clés] }
 * regime : repas qui ne conviennent plus au régime, aux allergies ou aux exclusions (remplacés ensemble,
 * replaceUnsuitable) ; autres : repas devenus trop longs ou sans l'appareil voulu (verrouillés et choisis à la
 * main jamais comptés), seulement si le profil d'avant les acceptait.
 */
export function repasAChanger(plan, opts = {}) {
  const o = estObjet(opts) ? opts : {};
  const vide = { total: 0, regime: [], autres: [] };
  if (!estObjet(plan) || !Array.isArray(plan.meals) || !estObjet(o.profile)) return vide;
  try {
    const regime = unsuitableMeals(plan, {
      recipes: o.recipes,
      ingredients: o.ingredients,
      profile: o.profile,
      texts: o.texts,
    }).map((b) => b.key);
    const dejaPris = new Set(regime);
    const e = prepareElig(o.profile);
    const e0 = prepareElig(estObjet(o.avant) ? o.avant : {});
    const ings = estObjet(o.ingredients) ? o.ingredients : {};
    const get =
      o.recipes && typeof o.recipes.get === 'function' ? (id) => o.recipes.get(id) : () => null;
    const autres = [];
    for (const m of arr(plan.meals)) {
      if (!estObjet(m) || !m.recipeId || m.free || m.leftoverOf || m.batchOf) continue;
      if (m.locked || m.manual || dejaPris.has(m.key) || !parseMealKey(m.key)) continue;
      let r = null;
      try {
        r = get(m.recipeId);
      } catch {
        r = null;
      }
      if (!estObjet(r) || r.custom) continue;
      const why = rejectWith(r, ings, e);
      if (why !== 'time' && why !== 'equipment') continue;
      if (rejectWith(r, ings, e0) === why) continue;
      autres.push(m.key);
    }
    return { total: regime.length + autres.length, regime, autres };
  } catch {
    return vide;
  }
}

/** Clés du profil modifiées par un brouillon (comparaison JSON, ordre des clés du brouillon). */
export function clesModifiees(avant, brouillon) {
  const a = estObjet(avant) ? avant : {};
  const b = estObjet(brouillon) ? brouillon : {};
  const out = [];
  for (const k of Object.keys(b)) {
    let diff;
    try {
      diff = JSON.stringify(a[k]) !== JSON.stringify(b[k]);
    } catch {
      diff = true;
    }
    if (diff) out.push(k);
  }
  return out;
}

/**
 * « Annuler » après « Appliquer » : plan courant où seuls les repas changés par l'application (`cles`) et
 * restés tels quels depuis (même recette que dans `apres`) reprennent leur version d'avant. Verrou, échange
 * manuel ou autre modification faite entre-temps : gardés. Sans `apres`, un repas est repris s'il diffère
 * d'avant. -> { plan, n } (n = repas repris) ou null (rien à reprendre, autre semaine, données invalides).
 */
export function planAnnule(courant, avant, apres, cles) {
  if (!estObjet(courant) || !Array.isArray(courant.meals)) return null;
  if (!estObjet(avant) || !Array.isArray(avant.meals)) return null;
  if (courant.weekStart !== avant.weekStart) return null;
  const set = new Set(arr(cles).filter((k) => typeof k === 'string' && k));
  if (!set.size) return null;
  const parCle = (p) => {
    const map = new Map();
    for (const m of arr(p && p.meals)) if (estObjet(m) && m.key) map.set(m.key, m);
    return map;
  };
  const av = parCle(avant);
  const ap = estObjet(apres) && Array.isArray(apres.meals) ? parCle(apres) : null;
  let n = 0;
  const meals = courant.meals.map((m) => {
    if (!estObjet(m) || !set.has(m.key) || !av.has(m.key)) return m;
    const ancien = av.get(m.key);
    if (m.recipeId === ancien.recipeId) return m;
    if (m.locked && !ancien.locked) return m;
    if (ap) {
      const x = ap.get(m.key);
      if (!x || x.recipeId !== m.recipeId || !!x.manual !== !!m.manual) return m;
    }
    n++;
    return ancien;
  });
  return n ? { plan: { ...courant, meals }, n } : null;
}
