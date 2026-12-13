// « Ce soir » : le plat du soir prévu aujourd'hui, et d'autres plats de la même semaine à échanger avec lui
// selon le temps qu'on a. Module pur, ne lève jamais.
//
// Règles d'un échange (la liste de courses et le budget restent identiques) :
// - seuls les plats midi et soir des jours suivants de la semaine sont proposés (jamais un jour passé, jamais
//   le petit-déjeuner, jamais un repas libre) ;
// - un reste (leftoverOf), un plat dont un reste dépend, ou un plat déjà préparé en batch (batchOf) n'est
//   jamais échangé : son lien serait cassé et la liste de courses changerait ;
// - les deux repas doivent avoir le même nombre de convives (persons) : les quantités achetées ne bougent pas ;
// - le plat part avec ce qui lui appartient (recette, « Gardé », recette personnelle confirmée, accompagnement
//   choisi) ; le créneau garde ce qui lui appartient (jour, convives choisis, portions). Un plat « Gardé »
//   peut donc être proposé : il reste gardé, à sa nouvelle place.
// - aucun des deux repas n'a de reste et ils ont les mêmes convives : leurs portions cuisinées (cookPersons)
//   restent justes sans recalcul, rien d'autre dans la semaine ne bouge.

const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);

/** Temps proposés (minutes) ; null = « Pas pressé », sans filtre. */
export const TEMPS_CE_SOIR = [20, 30, null];

// Champs qui suivent le plat lors d'un échange (le reste suit le créneau).
const CHAMPS_DU_PLAT = ['recipeId', 'locked', 'manual', 'okFor', 'sideId'];

const parseCle = (k) => {
  const m = /^([0-6])-(matin|midi|soir)$/.exec(String(k));
  return m ? { day: Number(m[1]), slot: m[2] } : null;
};

const repasDe = (plan, key) =>
  estObjet(plan) ? arr(plan.meals).find((m) => estObjet(m) && m.key === key) || null : null;

const recetteDe = (recettes, id) => {
  try {
    if (!id || !recettes) return null;
    if (typeof recettes === 'function') return recettes(id) || null;
    if (typeof recettes.get === 'function') return recettes.get(id) || null;
    return estObjet(recettes[id]) ? recettes[id] : null;
  } catch {
    return null;
  }
};

const minutesDe = (r) => {
  const n = Number(r && r.timeMin);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** Repas du soir prévu aujourd'hui (jour 0 à 6 de la semaine), avec une recette ; sinon null. */
export function repasCeSoir(plan, jour) {
  if (!Number.isInteger(jour) || jour < 0 || jour > 6) return null;
  const m = repasDe(plan, `${jour}-soir`);
  return m && m.recipeId && !m.free ? m : null;
}

/** Le repas peut-il changer de place sans rien casser (voir les règles en tête du fichier) ? */
export function peutEchanger(plan, meal) {
  if (!estObjet(meal) || !meal.recipeId || meal.free || meal.leftoverOf || meal.batchOf) return false;
  const k = parseCle(meal.key);
  if (!k || (k.slot !== 'midi' && k.slot !== 'soir')) return false;
  return !arr(plan && plan.meals).some((m) => estObjet(m) && m.leftoverOf === meal.key);
}

const memesConvives = (a, b) =>
  Math.abs((Number(a && a.persons) || 0) - (Number(b && b.persons) || 0)) < 0.01;

/**
 * Plats de la semaine à proposer à la place de ce soir : [{ meal, recipe, timeMin }], 3 au plus, du plus
 * rapide au plus long. maxMin : temps total maximal (null = sans filtre). recettes : Map, objet ou fonction
 * id -> recette. opts.exclure : clés de repas à ne pas proposer (plats qui ne conviennent plus, par exemple).
 */
export function propositionsCeSoir(plan, jour, maxMin, recettes, opts = {}) {
  try {
    const soir = repasCeSoir(plan, jour);
    if (!soir || !peutEchanger(plan, soir)) return [];
    const max = Number.isFinite(Number(opts.max)) && opts.max > 0 ? Math.floor(opts.max) : 3;
    const limite = maxMin === null || maxMin === undefined ? null : Number(maxMin);
    const exclure = opts.exclure instanceof Set ? opts.exclure : new Set(arr(opts.exclure));
    const vus = new Set([soir.recipeId]);
    const out = [];
    const repas = arr(plan.meals)
      .filter((m) => estObjet(m) && parseCle(m.key))
      .map((m) => ({ m, k: parseCle(m.key) }))
      .sort((a, b) => a.k.day - b.k.day || (a.k.slot === 'midi' ? -1 : 1));
    for (const { m, k } of repas) {
      if (k.day <= jour || exclure.has(m.key) || vus.has(m.recipeId)) continue;
      if (!peutEchanger(plan, m) || !memesConvives(m, soir)) continue;
      const recipe = recetteDe(recettes, m.recipeId);
      if (!recipe) continue;
      const timeMin = minutesDe(recipe);
      if (limite !== null && (timeMin === null || timeMin > limite)) continue;
      vus.add(m.recipeId);
      out.push({ meal: m, recipe, timeMin });
    }
    // tri stable : à temps égal, le jour le plus proche d'abord
    out.sort((a, b) => (a.timeMin ?? Infinity) - (b.timeMin ?? Infinity));
    return out.slice(0, max);
  } catch {
    return [];
  }
}

/**
 * Échange les plats des repas cleA et cleB (voir les règles en tête du fichier) -> nouveau plan. Plan rendu tel
 * quel si l'échange n'est pas permis. Budget, empreinte et liste de courses ne changent pas : mêmes recettes,
 * mêmes convives.
 */
export function echangerRepas(plan, cleA, cleB) {
  try {
    if (!estObjet(plan) || !Array.isArray(plan.meals) || cleA === cleB) return plan;
    const a = repasDe(plan, cleA);
    const b = repasDe(plan, cleB);
    if (!peutEchanger(plan, a) || !peutEchanger(plan, b) || !memesConvives(a, b)) return plan;
    const poser = (cible, source) => {
      const o = { ...cible };
      for (const f of CHAMPS_DU_PLAT) {
        if (source[f] === undefined) delete o[f];
        else o[f] = source[f];
      }
      return o;
    };
    const meals = plan.meals.map((m) =>
      m === a ? poser(a, b) : m === b ? poser(b, a) : m
    );
    return { ...plan, meals };
  } catch {
    return plan;
  }
}
