// Accueil de l'onglet Menus : fonctions pures (nombre de repas, sélections de recettes, promotions repérées,
// modes de retrait ou de livraison d'une boutique, prénom du compte). Testées dans __tests__/menus-accueil.test.js.

const estObjet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const SLOT_RANK = { matin: 0, midi: 1, soir: 2 };
const ordre = (a, b) => a.day - b.day || (SLOT_RANK[a.slot] || 0) - (SLOT_RANK[b.slot] || 0);
const estRecette = (x) => estObjet(x) && !!x.recipeId && !x.free;

/** Nombre de repas prévus dans la semaine : ceux du plan, sinon les créneaux cochés du profil. */
export function nombreDeRepas(profile, plan) {
  if (plan && Array.isArray(plan.meals) && plan.meals.length) return plan.meals.length;
  const slots = profile && estObjet(profile.slots) ? profile.slots : null;
  if (!slots) return 0;
  return Object.values(slots).filter((v) => v === true).length;
}

/** Nombre de repas avec un plat (mêmes repas que le stepper « N recettes » de Ma semaine). */
export function nombreRecettes(plan) {
  return plan && Array.isArray(plan.meals) ? plan.meals.filter(estRecette).length : 0;
}

/**
 * Ajuste le plan pour qu'il ait `n` repas avec un plat, avec les mêmes gestes que le stepper de Ma semaine :
 * trop de plats, le dernier repas non verrouillé devient libre ; pas assez, le premier repas libre reçoit un plat.
 * libre(plan, mealKey, free) -> nouveau plan. Rien de possible : le plan est rendu tel quel.
 */
export function ajusterRecettes(plan, n, libre) {
  if (!plan || !Array.isArray(plan.meals) || typeof libre !== 'function') return plan;
  const cible = Math.max(0, Math.floor(Number(n) || 0));
  let cur = plan;
  for (let i = 0; i < plan.meals.length * 2 + 2; i++) {
    const meals = (cur && Array.isArray(cur.meals) ? cur.meals : []).filter(estObjet);
    const recettes = meals.filter(estRecette).sort(ordre);
    const ouverts = meals.filter((x) => !estRecette(x)).sort(ordre);
    let key = null;
    let free = true;
    if (recettes.length > cible) {
      const dernier = [...recettes].reverse().find((x) => !x.locked);
      key = dernier ? dernier.key : null;
    } else if (recettes.length < cible && ouverts.length) {
      key = ouverts[0].key;
      free = false;
    }
    if (!key) break;
    let next;
    try {
      next = libre(cur, key, free);
    } catch {
      break;
    }
    if (!next || nombreRecettes(next) === recettes.length) break;
    cur = next;
  }
  return cur;
}

// Groupes proposés en bannières sur l'accueil, dans cet ordre.
export const GROUPES_ACCUEIL = ['petit-dejeuner', 'desserts', 'soupes', 'salades'];

/**
 * Bannières de sélections : [{ group, recipeId }] pour au plus `max` groupes visibles qui ont au moins une
 * recette avec photo. photoIds = ids des recettes à photo, groupeDe(id) -> groupe ou null.
 * `jour` fait tourner la photo d'un jour à l'autre (même photo toute la journée).
 */
export function selectionsAccueil({
  groupes,
  visibles,
  photoIds,
  groupeDe,
  max = 3,
  jour = 0,
} = {}) {
  const ordreG = Array.isArray(groupes) ? groupes : GROUPES_ACCUEIL;
  const ok = Array.isArray(visibles) ? new Set(visibles) : null;
  const ids = (Array.isArray(photoIds) ? photoIds : []).filter((x) => typeof x === 'string' && x);
  const of = typeof groupeDe === 'function' ? groupeDe : () => null;
  const parGroupe = new Map();
  for (const id of ids) {
    let g = null;
    try {
      g = of(id);
    } catch {
      g = null;
    }
    if (!g || !ordreG.includes(g) || (ok && !ok.has(g))) continue;
    if (!parGroupe.has(g)) parGroupe.set(g, []);
    parGroupe.get(g).push(id);
  }
  const out = [];
  for (const g of ordreG) {
    const c = parGroupe.get(g);
    if (!c || !c.length) continue;
    const j = Math.abs(Math.floor(Number(jour) || 0)) % c.length;
    out.push({ group: g, recipeId: c[j] });
    if (out.length >= max) break;
  }
  return out;
}

/** Produits retenus pour les courses (chooseProducts) vendus à un vrai prix promo, plus bas que le prix normal. */
export function promosReperees(chosen) {
  let n = 0;
  for (const c of Object.values(chosen || {})) {
    if (!c || !c.offer || !(c.qty > 0)) continue;
    const p = c.offer.product || {};
    const base = Number(p.basePrice);
    if (p.promo && base > Number(c.offer.price)) n += 1;
  }
  return n;
}

/**
 * Logo et modes réels d'une boutique d'après /users/company/<id>/details : { logo, mode } avec mode
 * 'both' (retrait et livraison), 'pickup', 'delivery' ou null quand la boutique n'a rien indiqué.
 */
export function modesBoutique(res) {
  const d = estObjet(res) ? (estObjet(res.data) ? res.data : res) : null;
  if (!d) return { logo: '', mode: null };
  const types = estObjet(d.serviceTypes) ? d.serviceTypes : {};
  const retrait = types.clickAndCollect === true;
  const livraison = types.delivery === true;
  const logo = typeof d.profilePhoto === 'string' ? d.profilePhoto.trim() : '';
  const mode = retrait && livraison ? 'both' : retrait ? 'pickup' : livraison ? 'delivery' : null;
  return { logo, mode };
}

/** Code postal saisi : chiffres et lettres seulement (4 à 10), sinon ''. */
export function codePostalPropre(v) {
  const c = String(v || '')
    .replace(/\s+/g, '')
    .toUpperCase();
  return /^[0-9A-Z-]{4,10}$/.test(c) ? c : '';
}

/** Prénom du compte enregistré sur l'appareil (KEY_PROFILE), sinon ''. */
export function prenomDuCompte(profil) {
  if (!estObjet(profil)) return '';
  const p = String(profil.prenom || profil.firstName || '').trim();
  return p.length > 40 ? '' : p;
}
