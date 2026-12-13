// Parcours « Mon menu » : équipement de la cuisine, animaux, objectifs, résumé des réglages, niveau de prix,
// Nutri-Score, ingrédients principaux et ingrédient de chaque étape. Fonctions pures, jamais d'exception.
import { estObjet, arr, norm, seasonOf } from './util';

/* ------------------------------------- équipement ------------------------------------- */

/** Appareils proposés, dans l'ordre d'affichage. */
export const EQUIPMENT = [
  'micro-ondes',
  'four',
  'plaques',
  'friteuse',
  'mixeur',
  'robot-cuiseur',
  'air-fryer',
];

/**
 * Appareil -> tag des recettes qui l'exigent. Seul le four est connu des données (tag « four » des recettes
 * écrites à la main et du catalogue) ; les autres appareils ne sont pas lus, faute d'information sûre.
 */
export const EQUIPMENT_TAG = { four: 'four' };

/** Liste d'appareils assainie (parmi EQUIPMENT, sans doublon), ou null si ce n'est pas une liste (non réglé). */
export function cleanEquipment(v) {
  if (!Array.isArray(v)) return null;
  return v.filter((x, i, a) => EQUIPMENT.includes(x) && a.indexOf(x) === i);
}

/**
 * Tags de recette refusés par l'équipement du foyer : ceux des appareils absents dont l'exigence est connue.
 * Équipement non réglé (null) : rien n'est refusé.
 */
export function forbiddenTagsFor(equipment) {
  const eq = cleanEquipment(equipment);
  if (!eq) return [];
  return Object.keys(EQUIPMENT_TAG)
    .filter((k) => !eq.includes(k))
    .map((k) => EQUIPMENT_TAG[k]);
}

/* -------------------------------- animaux et objectifs -------------------------------- */

export const PETS_MAX = 10;

/** { dogs, cats } entiers de 0 à PETS_MAX, ou null si ce n'est pas un objet. */
export function cleanPets(v) {
  if (!estObjet(v)) return null;
  const n = (x) => {
    const k = Math.round(Number(x));
    return Number.isFinite(k) ? Math.min(PETS_MAX, Math.max(0, k)) : 0;
  };
  return { dogs: n(v.dogs), cats: n(v.cats) };
}

/** Objectifs du foyer (questionnaire), dans l'ordre d'affichage. */
export const OBJECTIVES = [
  'equilibre-saison',
  'moins-cher',
  'charge-mentale',
  'moins-viande',
  // « Plus de protéines » : plats riches en protéines devant (planner.js, protObjectif)
  'plus-proteines',
  'sans-superflu',
  'decouvrir',
];

/** Objectifs assainis (parmi OBJECTIVES, sans doublon), ou null si ce n'est pas une liste. */
export function cleanObjectives(v) {
  if (!Array.isArray(v)) return null;
  return v.filter((x, i, a) => OBJECTIVES.includes(x) && a.indexOf(x) === i);
}

/* --------------------------------- résumé des réglages --------------------------------- */

// Allergènes proposés au profil (lib/menus/allergens.js, ALLERGEN_CHOICES) : comptés avec le régime.
const ALLERGENES = [
  'gluten',
  'lait',
  'oeuf',
  'poisson',
  'crustaces',
  'soja',
  'sesame',
  'fruits-a-coque',
  'celeri',
  'moutarde',
  'lupin',
  'sulfites',
  'miel',
];

/**
 * Nombre de réglages de chaque case de la barre « Foyer · Régime · Goûts · Équipement » :
 * foyer = personnes (adultes et enfants) ; régime = régimes, allergies et pesco-végétarien ;
 * goûts = cuisines, goûts et ingrédients écartés ; équipement = appareils cochés (0 si non réglé).
 */
export function settingsCounts(profile) {
  const p = estObjet(profile) ? profile : {};
  const int = (x) => Math.max(0, Math.round(Number(x) || 0));
  const excluded = arr(p.excludedIngredients).filter((x) => typeof x === 'string' && x);
  const allergies = excluded.filter((x) => ALLERGENES.includes(x)).length;
  const prefs = estObjet(p.prefs) ? p.prefs : {};
  return {
    foyer: int(p.adults) + int(p.children),
    regime: arr(p.diets).length + allergies + (p.pesco === true ? 1 : 0),
    gouts: arr(prefs.cuisines).length + arr(prefs.likes).length + (excluded.length - allergies),
    equipement: (cleanEquipment(p.equipment) || []).length,
  };
}

/* ------------------------------------ niveau de prix ------------------------------------ */

/** Seuils (euros par personne) du niveau de prix : jusqu'à 2,50 € = 1, jusqu'à 4,50 € = 2, au-delà = 3. */
export const PRICE_LEVELS = [2.5, 4.5];

/** Niveau de prix 1, 2 ou 3 d'un coût par personne, ou null si le coût est inconnu. */
export function priceLevel(perPerson) {
  const v = Number(perPerson);
  if (!Number.isFinite(v) || !(v > 0)) return null;
  if (v <= PRICE_LEVELS[0]) return 1;
  if (v <= PRICE_LEVELS[1]) return 2;
  return 3;
}

/* -------------------------------------- Nutri-Score -------------------------------------- */

const pts = (v, seuils) => {
  let n = 0;
  for (const s of seuils) if (v > s) n++;
  return n;
};
const ENERGIE = [335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350];
const SUCRES = [4.5, 9, 13.5, 18, 22.5, 27, 31, 36, 40, 45];
const SATURES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SODIUM = [90, 180, 270, 360, 450, 540, 630, 720, 810, 900];
const FIBRES = [0.9, 1.9, 2.8, 3.7, 4.7];
const PROTEINES = [1.6, 3.2, 4.8, 6.4, 8.0];

/**
 * Nutri-Score (méthode de calcul des aliments solides de 2017) d'après des valeurs pour 100 g :
 * per100 = { kj, satures, sucres, sel, fibres, proteines } (forme de ficheInfos.nutritionOf), vegShare = part
 * de fruits, légumes et légumineuses en % (0 si inconnue). -> { score, grade 'A'..'E' } ou null dès qu'une
 * valeur manque (rien n'est supposé).
 */
export function nutriScore(per100, vegShare) {
  if (!estObjet(per100)) return null;
  const need = ['kj', 'satures', 'sucres', 'sel', 'fibres', 'proteines'];
  for (const k of need) {
    const v = per100[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
  }
  const fl = Number(vegShare);
  const part = Number.isFinite(fl) && fl > 0 ? fl : 0;
  const N =
    pts(per100.kj, ENERGIE) +
    pts(per100.sucres, SUCRES) +
    pts(per100.satures, SATURES) +
    pts((per100.sel / 2.5) * 1000, SODIUM);
  const fruits = part > 80 ? 5 : part > 60 ? 2 : part > 40 ? 1 : 0;
  const fibres = pts(per100.fibres, FIBRES);
  const prot = pts(per100.proteines, PROTEINES);
  const score = N >= 11 && fruits < 5 ? N - fibres - fruits : N - fibres - fruits - prot;
  let grade = 'E';
  if (score <= -1) grade = 'A';
  else if (score <= 2) grade = 'B';
  else if (score <= 10) grade = 'C';
  else if (score <= 18) grade = 'D';
  return { score, grade };
}

/* --------------------------------- ingrédients d'une recette --------------------------------- */

/**
 * Clés des ingrédients principaux d'une recette (hors placard et lignes facultatives), dans l'ordre des
 * ingrédients principaux du catalogue (dp.main) puis des lignes, au plus `n`.
 */
export function mainIngredientKeys(recipe, ingredients, n = 3) {
  if (!estObjet(recipe)) return [];
  const ings = estObjet(ingredients) ? ingredients : {};
  const out = [];
  const add = (k) => {
    if (typeof k !== 'string' || !k || out.includes(k)) return;
    const ing = ings[k];
    if (ing && ing.pantry) return;
    out.push(k);
  };
  if (estObjet(recipe.dp)) add(recipe.dp.main);
  for (const l of arr(recipe.ingredients)) {
    if (out.length >= n) break;
    if (estObjet(l) && !l.optional) add(l.key);
  }
  return out.slice(0, Math.max(0, n));
}

/**
 * Ingrédient principal d'une étape : la première ligne (hors placard) dont le nom apparaît dans le texte de
 * l'étape. lines = [{ key }], nameOf(key) -> nom dans la langue de l'étape. -> clé ou null.
 */
export function stepIngredient(stepText, lines, nameOf, ingredients) {
  const txt = ` ${norm(stepText || '')} `;
  if (txt.trim() === '' || typeof nameOf !== 'function') return null;
  const ings = estObjet(ingredients) ? ingredients : {};
  let best = null;
  let bestAt = Infinity;
  for (const l of arr(lines)) {
    if (!estObjet(l) || !l.key) continue;
    const ing = ings[l.key];
    if (ing && ing.pantry) continue;
    let name = '';
    try {
      name = norm(nameOf(l.key) || '');
    } catch {
      name = '';
    }
    if (name.length < 3) continue;
    // nom entier, ou l'un de ses mots de plus de 3 lettres (« poulet » dans « Cuisses de poulet »)
    const cands = [name, ...name.split(' ').filter((w) => w.length > 3 && w !== name)];
    for (const c of cands) {
      const at = txt.indexOf(c);
      if (at >= 0 && at < bestAt) {
        best = l.key;
        bestAt = at;
      }
    }
  }
  return best;
}

/** Recette de saison pour le mois (0-11) : tag de la saison du mois. */
export function inSeason(recipe, month) {
  const saison = seasonOf(month);
  return !!saison && estObjet(recipe) && arr(recipe.tags).includes(saison);
}

/* ------------------------------------- fiche recette ------------------------------------- */

/**
 * Nutri-Score d'une fiche (ficheInfos) : valeurs pour 100 g du tableau nutritionnel, part de légumes
 * (vegPerPortion / poids d'une portion), 0 si inconnue. -> lettre 'A'..'E' ou null si impossible.
 */
export function recipeNutriGrade(fiche) {
  if (!estObjet(fiche) || !estObjet(fiche.nutrition) || !estObjet(fiche.nutrition.per100))
    return null;
  const veg = Number(fiche.vegPerPortion);
  const g = estObjet(fiche.per100) ? Number(fiche.per100.portionG) : NaN;
  const part = veg > 0 && g > 0 ? Math.min(100, (veg / g) * 100) : 0;
  const r = nutriScore(fiche.nutrition.per100, part);
  return r ? r.grade : null;
}

/**
 * Repas de la semaine qui sert cette recette : celui ouvert (mealKey) s'il la sert, sinon le premier repas
 * non libre et non reste qui la sert. -> repas ou null.
 */
export function weekMealOf(plan, recipeId, mealKey) {
  if (!estObjet(plan) || !recipeId) return null;
  const ok = (m) => estObjet(m) && m.recipeId === recipeId && !m.free && !m.leftoverOf;
  const meals = arr(plan.meals);
  if (mealKey) {
    const m = meals.find((x) => estObjet(x) && x.key === mealKey);
    if (ok(m)) return m;
  }
  return meals.find(ok) || null;
}

/* ------------------------------------- questionnaire ------------------------------------- */

/** Régimes proposés en cases à icône (tags de DIETS, et « pesco » = profile.pesco). */
export const DIET_CARDS = [
  'sans-lactose',
  'sans-gluten',
  'sans-porc',
  'vegan',
  'vegetarien',
  'pesco',
];

/** Ingrédients souvent écartés, proposés en puces (seuls ceux connus des données sont affichés). */
export const FREQUENT_EXCLUSIONS = [
  'champignon',
  'poivron',
  'oignon',
  'ail',
  'coriandre',
  'olives',
  'aubergine',
  'chou-fleur',
  'brocoli',
  'betterave',
  'fenouil',
  'chevre',
  'piment',
  'avocat',
  'agneau',
  'saumon',
];

/** Puces d'ingrédients fréquents présentes dans la table des ingrédients (hors placard). */
export function frequentExclusions(ingredients) {
  const ings = estObjet(ingredients) ? ingredients : {};
  return FREQUENT_EXCLUSIONS.filter((k) => estObjet(ings[k]));
}

/** Ajoute ou retire un élément d'une liste (copie, sans doublon). */
export function toggleInList(list, v) {
  const cur = arr(list).filter((x, i, a) => a.indexOf(x) === i);
  return cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
}

/** Objectifs après appui sur l'un d'eux (assainis, ordre d'affichage). */
export function toggleObjective(objectives, key) {
  if (!OBJECTIVES.includes(key)) return cleanObjectives(objectives) || [];
  const next = toggleInList(cleanObjectives(objectives) || [], key);
  return OBJECTIVES.filter((k) => next.includes(k));
}

/**
 * Étapes du questionnaire refait depuis les réglages, dans l'ordre. La première ouverture tient sur un seul
 * écran (Questionnaire.js) et demande les notifications au lancement de la génération
 * (services/menuReminders.js, askMenuReminderPermissionOnce) : plus d'étape « notifs ».
 */
export function questionnaireSteps() {
  return [
    'foyer',
    'regime',
    'exclure',
    'equipement',
    'gouts',
    'quotidien',
    'objectifs',
    'commercants',
  ];
}

/* ---------------------------------------- accueil ---------------------------------------- */

/**
 * Recettes dont la photo illustre le carrousel d'accueil : des plats (sinon n'importe quelle recette)
 * parmi celles qui ont une photo, réparties sur la liste. photoIds = ids avec photo, courseOf(id) -> type.
 */
export function introRecipeIds(photoIds, courseOf, n = 4) {
  const ids = arr(photoIds).filter((x) => typeof x === 'string' && x);
  const of = typeof courseOf === 'function' ? courseOf : () => null;
  const plats = ids.filter((id) => {
    try {
      return of(id) === 'plat';
    } catch {
      return false;
    }
  });
  const src = plats.length >= n ? plats : ids;
  const k = Math.min(Math.max(0, n), src.length);
  const out = [];
  for (let i = 0; i < k; i++) out.push(src[Math.floor((i * src.length) / k)]);
  return out;
}
