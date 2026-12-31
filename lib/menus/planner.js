// Générateur de plan de repas de la semaine. Pur, déterministe à graine égale,
// ne lève jamais d'exception (catalogue vide ou impossible -> repas libres + avertissements).
import {
  estObjet,
  estNombre,
  arr,
  round2,
  convertFam,
  toBase,
  createRng,
  indexRecipes,
  mealKey,
  parseMealKey,
  seasonOf,
  hashSeed,
} from './util';
import {
  personsFor,
  headsFor,
  normalizeProfile,
  enabledSlots,
  prefsActive,
  validHeads,
  TREAT_CHOICES,
  LIKE_VEG,
} from './profile';
import {
  mealTarget,
  cleanEaters,
  isChildMember,
  ADULT_AGE,
  portionTarget,
  recipePortionScale,
  SCALE_MAX,
  membersAt,
} from './needs';
import { healthOf, cuisineOf, isFried } from './healthy';
import { packInfo, packPrice, consumedCost, estimateRecipeCost } from './pricing';
import { recipeNeeds, buildShoppingList } from './shopping';
import { supposeChezSoi } from './placard';
import {
  dishProfile,
  varietyPenalty,
  mealTraits,
  garnishOf,
  balancePenalty,
  isTreat,
  BASE_CAP,
} from './variety';
import { nowMs } from './catalog';
import { testeurFrigo } from './dejaChezVous';
import { creerScoreurPerso, lireStock } from './goutsModele';
import { cleanEquipment } from './parcours';
import { uneParPlat } from './variantes';
import {
  prepareElig,
  eligSig,
  rejectWith,
  mainKeyOf,
  catalogActive,
  eligibleCatalog,
  buildPool,
  completionEntries,
  ingInfo,
  cheapest,
  POOL_PLAN,
  POOL_SWAP,
  COMPLETION_MAX,
} from './pool';

const MAX_LEFTOVERS = 3;
const SHORTLIST = 20;
const REPAIR_PASSES = 8;
const REPAIR_MS = 350; // echeance de repairBudget avec le catalogue genere
const REPAIR_CHEAP = 60; // plats generes gardes par la colonne cout avant le calcul exact
// Budget non tenu apres la reparation : plats les moins chers essayes, departs "au moins cher" (poids du cout
// consomme face au cout des paquets achetes) et passes de la recherche du plan le moins cher.
const CHEAP_CANDS = 60;
const CHEAP_STARTS = [0, 0.3, 0.3, 1, 0.3, 0.6];
const CHEAP_PASSES = 30;
// Variete : un plat parait au plus deux fois dans la semaine (restes compris), jamais deux fois le meme jour
// (hors reste). Ces regles cedent seulement quand le budget n'est pas tenable sans elles, au-dela d'un petit
// depassement accepte (OVER_OK : 5 % du budget, 2 euros au moins).
const MAX_SAME = 2;
// Poids du manque de protéines (part de la cible du repas) quand un objectif perdre ou prendre en demande.
const PROTEIN_GOAL_W = 60;
// Poids de l'equilibre de la semaine (balancePenalty) dans les recherches de cout : euros par point. Deux fois la
// meme base le meme jour (160 points) vaut 0,64 EUR : a cout proche, le plan varie l'emporte.
const BALANCE_EUR = 0.004;
// Reparation du budget (hors recherche du minimum) : un plat deja au plan doit faire gagner 2 EUR de plus.
const REPEAT_EUR = 2;
const overOk = (budget) => Math.max(2, budget * 0.05);
// Frigo d'abord : points par aliment déjà là utilisé (au plus FRIGO_MAX comptés), plus un aliment principal
// (protéine ou base) ; anti-gaspi : un aliment à finir sous 3 jours compte beaucoup plus (au plus 2).
const FRIGO_PTS = 14;
const FRIGO_PRINCIPAL = 8;
const FRIGO_MAX = 4;
const FRIGO_URGENT = [40, 34, 30, 26]; // à finir aujourd'hui, demain, dans 2 jours, dans 3 jours
const FRIGO_URGENT_MAX = 2;
const ADORES_MAX = 60; // plats ajoutés à la liste courte pour les aliments adorés, tous aliments réunis
const FRIGO_PEU = 2.5; // prefs.courses 'peu' (« surtout avec ce que j'ai ») : tous ces points multipliés
// Objectifs du foyer (parcours.js OBJECTIVES) : effets sur le score.
const OBJ_MOINS_CHER = 1.5; // poids du coût multiplié
const OBJ_VIANDE = 8; // malus d'un plat de viande, bonus d'un plat végétarien (moins de viande)
// Objectif « Plus de protéines » : points par gramme de protéines par portion au-delà de OBJ_PROT_BASE
// (plafonnés à OBJ_PROT_MAX), malus d'un plat pauvre en protéines.
const OBJ_PROT_BASE = 15;
const OBJ_PROT_W = 0.35;
const OBJ_PROT_MAX = 8;
const OBJ_PROT_PAUVRE = 10; // grammes par portion sous lesquels le plat est peu protéiné
export const OBJ_PROT_MALUS = 4;
const VIANDES = new Set(['volaille', 'porc', 'agneau', 'boeuf']);
// Équipement absent (parcours.js EQUIPMENT) : malus quand l'exigence se devine seulement.
const SANS_PLAQUES = 40;
const SANS_MIXEUR = 15;
const SANS_FRITEUSE = 10;
const MIXE_RE =
  /(veloute|soupe|potage|smoothie|houmous|hummus|gaspacho|gazpacho|pesto|puree|coulis|tapenade|milkshake)/;

/* ------------------------------ éligibilité ------------------------------ */

// Pourquoi une recette est refusée : 'invalid' | 'custom' | 'diet' | 'excluded' | 'time' | null.
// 'custom' : recette personnelle, ses ingrédients ne sont pas vérifiés. Avec une allergie ou un
// régime au profil, elle n'entre jamais seule dans un plan ; seul un ajout à la main la place.
export function rejectReason(recipe, ingredients, profile) {
  return rejectWith(recipe, ingredients, prepareElig(profile));
}

/** eligibleRecipes({recipes, ingredients, profile}) -> { all:[recette], mains:[recette], rejected:{invalid,diet,excluded,time} } */
export function eligibleRecipes({ recipes, ingredients, profile } = {}) {
  const idx = indexRecipes(recipes);
  const ings = estObjet(ingredients) ? ingredients : {};
  const rejected = { invalid: 0, diet: 0, excluded: 0, time: 0 };
  const all = [];
  const prep = prepareElig(profile);
  for (const r of [...idx.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    const why = rejectWith(r, ings, prep);
    if (why) rejected[why] = (rejected[why] || 0) + 1;
    else all.push(r);
  }
  let mains = all.filter((r) => !r.course || r.course === 'plat');
  if (mains.length === 0)
    mains = all.filter(
      (r) => r.course !== 'dessert' && r.course !== 'petit-dejeuner' && r.course !== 'boisson'
    );
  return { all, mains: uneParPlat(mains, prep.diets), rejected };
}

/* -------------------------------- contexte -------------------------------- */

// Convives choisis par repas (meal.eaters, meal.heads) lus dans un plan, une liste de repas ou une table
// { cle: { eaters, heads } } : Map cle -> { eaters? | heads? }, valeurs inconnues ignorees. La premiere source gagne.
function guestSpecs(p, sources) {
  const out = new Map();
  for (const src of sources) {
    let list = [];
    if (Array.isArray(src)) list = src;
    else if (estObjet(src))
      list = Array.isArray(src.meals)
        ? src.meals
        : Object.entries(src).map(([k, v]) => (estObjet(v) ? { ...v, key: k } : null));
    for (const m of list) {
      if (!estObjet(m) || typeof m.key !== 'string' || out.has(m.key) || !parseMealKey(m.key))
        continue;
      const eaters = p.members ? cleanEaters(p, m.eaters) : null;
      const heads = p.members ? null : validHeads(m.heads);
      if (eaters) out.set(m.key, { eaters });
      else if (heads) out.set(m.key, { heads });
    }
  }
  return out;
}

// Recettes du petit-déjeuner (course « petit-dejeuner ») admises par le profil : seules proposées le matin.
function breakfastsOf(list) {
  return arr(list).filter((r) => estObjet(r) && r.course === 'petit-dejeuner');
}

// Repères d'équilibre gardés d'un menu à l'autre, par fiche de recette (ils ne dépendent que d'elle).
const REPERES = new WeakMap();

// Ce que le score relit pour chaque plat essayé (temps, étiquettes, saison, protéines), lu une fois par menu.
const SAISONS = ['hiver', 'printemps', 'ete', 'automne'];
function noteDe(ctx, r) {
  let n = ctx.notes.get(r.id);
  if (!n) {
    const tags = arr(r.tags);
    const seas = ctx.season ? tags.filter((t) => SAISONS.includes(t)) : [];
    n = {
      temps: estNombre(Number(r.timeMin)) ? Number(r.timeMin) : 30,
      enfants: tags.includes('enfants'),
      eco: tags.includes('economique'),
      rapide: tags.includes('rapide'),
      saison: seas.length ? (seas.includes(ctx.season) ? 3 : -6) : 0,
      prot: (Number(r.protein) || 0) * 0.04,
      main: ctx.mainKeyFor(r),
      profil: ctx.profileOf(r),
      reperes: ctx.traitsOf(r),
    };
    ctx.notes.set(r.id, n);
  }
  return n;
}

function makeCtx({ recipes, ingredients, profile, clock, repairMs, eaters, plan, locked }) {
  const prep = prepareElig(profile);
  const p = prep.p;
  const specs = guestSpecs(p, [eaters, plan, locked]);
  const idx = indexRecipes(recipes);
  const ings = estObjet(ingredients) ? ingredients : {};
  const mainKeys = new Map();
  const profiles = new Map();
  const profileOf = (r) => {
    if (!profiles.has(r.id)) profiles.set(r.id, dishProfile(r, ings));
    return profiles.get(r.id);
  };
  const mainKeyFor = (r) => {
    if (mainKeys.has(r.id)) return mainKeys.get(r.id);
    const k = r.generated && r.dp ? r.dp.main || null : mainKeyOf(r, ings);
    mainKeys.set(r.id, k);
    return k;
  };
  // Repères d'équilibre de la semaine (base féculente, protéine, cuisine), une fois par recette.
  const traits = new Map();
  const traitsOf = (r) => {
    let t = traits.get(r.id);
    if (!t) {
      t = REPERES.get(r);
      if (t) {
        traits.set(r.id, t);
        return t;
      }
      t = mealTraits(r);
      const g = garnishOf(r);
      t.garnish = g.garnish;
      t.sauce = g.sauce;
      t.cuisine = cuisineOf(r);
      t.treat = isTreat(r, isFried(r));
      REPERES.set(r, t);
      traits.set(r.id, t);
    }
    return t;
  };
  // Préférences facultatives et cible par portion (personnes renseignées) : null si rien n'est réglé.
  const prefs = prefsActive(p.prefs) ? p.prefs : null;
  const targets = new Map();
  const targetAt = p.members
    ? (day, slot) => {
        const k = `${day}-${slot}`;
        if (!targets.has(k)) targets.set(k, mealTarget(p, day, slot, specs.get(k)));
        return targets.get(k);
      }
    : null;
  // Repas plaisir (prefs.treats) : nombre choisi ; sans choix, au plus 1 quand une semaine équilibrée ou un
  // objectif « perdre » est actif (les autres repas compensent alors) ; sinon null, rien ne change.
  const perdre = arr(p.members).some(
    (m) => m.goal === 'perdre' && (m.age !== null ? m.age >= ADULT_AGE : !isChildMember(m))
  );
  const compensate = !!((prefs && prefs.balanced) || perdre);
  // Objectif qui demande des protéines (perdre, muscler, prendre) : le score rapproche aussi le plat de la cible de protéines.
  // L'objectif du foyer « Plus de protéines » (profile.objectives) compte de même.
  const proteinGoal =
    arr(p.objectives).includes('plus-proteines') ||
    arr(p.members).some(
      (m) =>
        (m.goal === 'perdre' || m.goal === 'muscler' || m.goal === 'prendre') &&
        (m.age !== null ? m.age >= ADULT_AGE : !isChildMember(m))
    );
  const explicitTreats = p.prefs && TREAT_CHOICES.includes(p.prefs.treats) ? p.prefs.treats : null;
  const treatCap = explicitTreats !== null ? explicitTreats : compensate ? 1 : null;
  // Recette personnelle posée à la main : gardée même si le profil l'écarte des plans automatiques.
  const manualOk = (id) => {
    const r = idx.get(id);
    // recette personnelle ou recette du catalogue choisie à la main (calendrier, « Ajouter à ma semaine »)
    return !!(r && arr(r.ingredients).some((i) => estObjet(i) && i.key));
  };
  // Frigo (clés d'ingrédients déjà là, hors placard) : les plats qui les utilisent passent devant. Liste de clés
  // ou d'objets { key, qty?, expires? } (plus profile.fridgeDetails) ; un aliment périmé est écarté.
  const raw = estObjet(profile) ? profile : {};
  const perso = estObjet(raw.perso) ? raw.perso : null;
  const nowP = perso && estNombre(perso.now) ? perso.now : Date.now();
  const stock = lireStock(
    arr(raw.fridge),
    raw.fridgeDetails || (perso && perso.fridgeDetails),
    nowP
  );
  const pantrySet = new Set(arr(p.pantry));
  const fridgeKeys = stock.cles.filter((k) => !pantrySet.has(k));
  // à finir sous 3 jours : clé -> jours restants (0 à 3)
  const urgents = new Map();
  for (const k of fridgeKeys) {
    const j = stock.jours.get(k);
    if (j !== undefined && j <= 3) urgents.set(k, j);
  }
  // Budget du plan : le frigo couvre la quantité saisie, sinon l'équivalent d'UN repas (le premier plat qui
  // utilise l'aliment), jamais tous les repas du plan (stockDe, marginal, evaluate). Profil du générateur
  // seulement : l'éligibilité (prep) et les Courses gardent le profil enregistré.
  const qteFrigo = new Map();
  for (const k of fridgeKeys)
    if (stock.quantites && stock.quantites.has(k)) qteFrigo.set(k, stock.quantites.get(k));
  // Équipement : appareils absents (questionnaire répondu seulement).
  const eq = cleanEquipment(p.equipment);
  const equip = eq
    ? {
        four: !eq.includes('four'),
        plaques: !eq.includes('plaques'),
        mixeur: !eq.includes('mixeur'),
        friteuse: !eq.includes('friteuse') && !eq.includes('air-fryer'),
      }
    : null;
  const objectifs = new Set(arr(p.objectives));
  const scoreur = perso
    ? creerScoreurPerso(perso, {
        members: arr(p.members).map((m) => m && m.id),
        traitsOf: (r) => traitsOf(r),
      })
    : null;
  const common = {
    p,
    prep,
    pantryKeys: new Set(arr(p.pantry)),
    // testeur { has } : clé exacte, ou même aliment écrit autrement (ingrédient libre, pluriel, accents)
    fridge: fridgeKeys.length ? testeurDe(fridgeKeys) : null,
    urgents: urgents.size
      ? {
          t: testeurDe([...urgents.keys()]),
          un: [...urgents].map(([k, j]) => [testeurDe([k]), j]),
        }
      : null,
    // stock du frigo pour le budget : quantités saisies ; premiers = 1er besoin par aliment (par totals)
    stock: fridgeKeys.length ? { qte: qteFrigo } : null,
    premiers: new WeakMap(),
    perso: scoreur,
    equip,
    objectifs,
    fridgeMemo: new Map(),
    fourMemo: new Map(),
    persoMemo: new Map(),
    // résultats perso par mangeurs et créneau puis par recette (persoExclu, persoScore)
    persoTot: { maps: new Map(), e: undefined, s: undefined, m: null },
    persoEx: { maps: new Map(), e: undefined, s: undefined, m: null },
    idx,
    ings,
    profileOf,
    mainKeyFor,
    traitsOf,
    vegan: arr(p.diets).includes('vegan'),
    prefs,
    targetAt,
    treatCap,
    treatsChosen: explicitTreats !== null && explicitTreats > 0,
    compensate,
    proteinGoal,
    needs: new Map(),
    notes: new Map(), // reperes du score par recette (noteDe)
    packs: new Map(), // contenance et prix de paquet par fiche d'ingredient (fonctions pures)
    persons: new Map(), // convives par case (jour, creneau)
    specs, // convives choisis par repas (cle -> { eaters | heads })
    manualOk,
    season: seasonOf(p.month),
    recipesInput: recipes,
    now: typeof clock === 'function' ? clock : nowMs,
  };
  if (catalogActive(idx)) {
    // Catalogue genere : eligibilite par colonnes, liste courte pour le solveur.
    const cat = eligibleCatalog(idx, ings, prep);
    return {
      ...common,
      el: null,
      cat,
      breakfasts: breakfastsOf(cat.legacyAll),
      rejected: cat.rejected,
      mainCount: cat.mainCount,
      allowed: { has: (id) => cat.allows(id) },
      limitMs: estNombre(repairMs) ? repairMs : REPAIR_MS,
      // Audit a l'execution (4e couche de securite) : le repas choisi respecte le profil.
      auditOk: (r) => rejectWith(r, ings, prep) === null,
    };
  }
  const el = eligibleRecipes({ recipes, ingredients: ings, profile: p });
  for (const r of el.mains) mainKeys.set(r.id, mainKeyOf(r, ings));
  return {
    ...common,
    el,
    cat: null,
    breakfasts: breakfastsOf(el.all),
    rejected: el.rejected,
    mainCount: el.mains.length,
    allowed: new Set(el.all.map((r) => r.id)),
    limitMs: estNombre(repairMs) ? repairMs : 0,
  };
}

// Besoins hors placard d'une recette, gardés pour toute la génération : le solveur les relit à chaque case.
// fit a false : portions de la recette telles quelles (accompagnement choisi, comme buildShoppingList).
function needsOf(ctx, recipe, persons, fit = true) {
  let parPersonnes = ctx.needs.get(recipe.id);
  if (!parPersonnes) ctx.needs.set(recipe.id, (parPersonnes = new Map()));
  const cle = fit ? persons : `brut${persons}`;
  let liste = parPersonnes.get(cle);
  if (!liste) {
    // Portions ajustées aux besoins des personnes renseignées (comme la liste de courses, fitNeeds).
    if (ctx.portionT === undefined) ctx.portionT = ctx.p.members ? portionTarget(ctx.p) : null;
    const scale = fit && ctx.portionT ? recipePortionScale(ctx.p, recipe, ctx.portionT) : 1;
    // placard : même règle qu'isPantryKey (shopping.js) sans renormaliser le profil à chaque besoin
    const placard = ctx.pantryKeys || new Set(arr(ctx.p.pantry));
    // contenance et prix du paquet lus une fois par fiche d'ingrédient (ctx.packs), pas à chaque besoin
    const pack = ctx.packFn || (ctx.packFn = (ing) => packOf(ctx, ing).pk);
    liste = recipeNeeds(recipe, persons * scale, ctx.ings, { packInfo: pack }).filter(
      (n) => !supposeChezSoi(n.key, n.ing) && !placard.has(n.key)
    );
    for (const n of liste) {
      const pc = packOf(ctx, n.ing);
      n.pk = pc.pk;
      n.pe = pc.eur;
    }
    parPersonnes.set(cle, liste);
  }
  return liste;
}

// Accompagnements choisis d'un plan (sideId), restes compris : recette et convives, meme regle que sideMeals
// (shopping.js) pour que le budget et le total des Courses concordent. [{ r, persons }]
function sidesOf(ctx, meals) {
  const out = [];
  for (const m of meals) {
    if (!estObjet(m) || !m.recipeId || m.free || typeof m.sideId !== 'string' || !m.sideId)
      continue;
    const r = ctx.idx.get(m.sideId);
    if (!r) continue;
    const persons =
      estNombre(m.persons) && m.persons > 0 ? m.persons : personsFor(ctx.p, m.day, m.slot, m);
    out.push({ r, persons });
  }
  return out;
}

// Cout consomme (sans arrondi au paquet) d'une recette pour `persons` convives, hors placard. Garde sur la liste.
function consumedOf(ctx, recipe, persons) {
  const list = needsOf(ctx, recipe, persons);
  if (list.eur === undefined) {
    let eur = 0;
    for (const n of list) if (!n.free && !n.noQty) eur += consumedCost(n.ing, n.amt, n.fam).eur;
    list.eur = eur;
  }
  return list.eur;
}

// Testeur du frigo mémoïsé par clé (la reconnaissance des noms libres est appelée pour chaque besoin essayé).
function testeurMemo(t) {
  const memo = new Map();
  return {
    ...t,
    has: (k) => {
      let v = memo.get(k);
      if (v === undefined) {
        v = !!t.has(k);
        memo.set(k, v);
      }
      return v;
    },
  };
}

// Testeurs du frigo gardés d'un plan à l'autre par liste de clés (fonctions pures : même liste, mêmes réponses).
const testeursFrigo = new Map();
function testeurDe(cles) {
  const cle = cles.join('\u0001');
  let t = testeursFrigo.get(cle);
  if (!t) {
    t = testeurMemo(testeurFrigo(cles));
    if (testeursFrigo.size >= 64) testeursFrigo.delete(testeursFrigo.keys().next().value);
    testeursFrigo.set(cle, t);
  }
  return t;
}

// Quantité du frigo qui couvre un besoin, dans la famille du besoin : 0 = hors frigo, un nombre = quantité
// saisie convertie, null = quantité inconnue (le frigo couvre alors un repas : le premier qui l'utilise).
// Gardée sur le besoin (n.sk) : la liste des besoins est propre au contexte.
function stockDe(ctx, n) {
  if (n.sk !== undefined) return n.sk;
  let v = 0;
  if (ctx.stock && ctx.fridge && !n.free && !n.noQty && ctx.fridge.has(n.key)) {
    v = null;
    const q = ctx.stock.qte.get(n.key);
    if (q) {
      const b = toBase(q.qty, q.unit);
      const c = b.amt > 0 ? convertFam(b.amt, b.fam, n.fam, n.ing) : null;
      if (estNombre(c) && c > 0) v = c;
    }
  }
  n.sk = v;
  return v;
}

function addTotals(totals, ctx, recipe, persons) {
  for (const n of needsOf(ctx, recipe, persons)) {
    const t = totals.get(n.key) || 0;
    if (t === 0 && ctx.stock && stockDe(ctx, n) === null) {
      // quantité inconnue : ce premier repas fixe ce que le frigo couvre
      let pr = ctx.premiers.get(totals);
      if (!pr) ctx.premiers.set(totals, (pr = new Map()));
      pr.set(n.key, n.amt);
    }
    totals.set(n.key, t + n.amt);
  }
}

function marginal(totals, ctx, recipe, persons) {
  let cost = 0;
  let newKeys = 0;
  let reuse = 0;
  const stock = ctx.stock;
  for (const n of needsOf(ctx, recipe, persons)) {
    const t = totals.get(n.key) || 0;
    // Cas le plus courant : rien d'acheté pour cet ingrédient et pas de frigo, le prix ne dépend que du besoin.
    if (t === 0 && !stock) {
      if (n.c0 === undefined)
        n.c0 = n.pk
          ? Math.max(0, Math.ceil(n.amt / n.pk.amt - 1e-9)) * n.pe
          : n.amt > 0
            ? consumedCost(n.ing, n.amt, n.fam).eur
            : 0;
      cost += n.c0;
      if (n.amt > 1e-9) newKeys++;
      continue;
    }
    // déjà acheté moins ce que le frigo couvre (négatif : il en reste au frigo)
    let t0 = t;
    if (stock) {
      let s = stockDe(ctx, n);
      if (s === null) {
        const pr = t > 0 ? ctx.premiers.get(totals) : null;
        s = pr && pr.has(n.key) ? pr.get(n.key) : t === 0 ? n.amt : 0;
      }
      t0 = t - s;
    }
    const pk = n.pk; // contenance et prix du paquet : posés par needsOf
    if (t === 0 && t0 + n.amt > 1e-9) newKeys++;
    if (pk) {
      const before = Math.max(0, Math.ceil(t0 / pk.amt - 1e-9));
      const after = Math.max(0, Math.ceil((t0 + n.amt) / pk.amt - 1e-9));
      cost += Math.max(0, after - before) * n.pe;
      const rem = before * pk.amt - t0;
      if (t0 > 0 && rem > 0) reuse += Math.min(n.amt, rem) / pk.amt;
    } else {
      const a = t0 >= 0 ? n.amt : Math.max(0, t0 + n.amt);
      if (a > 0) cost += consumedCost(n.ing, a, n.fam).eur;
    }
  }
  return { cost, newKeys, reuse };
}

/* --------------------------------- solveur -------------------------------- */

function normalizeFixed(locked, ctx, warnings) {
  const fixed = new Map();
  const entries = [];
  if (Array.isArray(locked)) {
    for (const m of locked) {
      if (!estObjet(m) || m.locked === false) continue;
      const key = m.key || (estNombre(m.day) && m.slot ? mealKey(m.day, m.slot) : null);
      if (key) entries.push([key, m]);
    }
  } else if (estObjet(locked)) {
    for (const [k, v] of Object.entries(locked))
      entries.push([k, typeof v === 'string' ? { recipeId: v } : v]);
  }
  for (const [key, v] of entries) {
    if (!parseMealKey(key) || !estObjet(v)) continue;
    if (!ctx.p.slots[key]) continue;
    if (v.free) {
      fixed.set(key, { free: true, locked: true });
      continue;
    }
    if (!v.recipeId) continue;
    if (!ctx.idx.has(v.recipeId)) {
      warnings.push({ code: 'lock_invalid', key, recipeId: v.recipeId, reason: 'unknown' });
      continue;
    }
    const manual = !!v.manual && ctx.manualOk(v.recipeId);
    if (!ctx.allowed.has(v.recipeId) && !manual) {
      warnings.push({ code: 'lock_invalid', key, recipeId: v.recipeId, reason: 'rules' });
      continue;
    }
    fixed.set(key, {
      recipeId: v.recipeId,
      locked: true,
      leftoverOf: v.leftoverOf || null,
      ...(manual ? { manual: true } : {}),
      ...(manual && typeof v.okFor === 'string' ? { okFor: v.okFor } : {}),
      ...(v.batchOf ? { batchOf: v.batchOf } : {}),
    });
  }
  return fixed;
}

// Candidats d'un creneau avec le catalogue genere : liste courte + recettes hors liste partageant les
// ingredients deja achetes (decalage tire avec le rng du solveur, un tirage par creneau).
function candidatesFor(ctx, pool, poolObjs, totals, rng) {
  const cat = ctx.cat;
  if (pool.entries.length >= cat.M) return poolObjs; // la liste courte est tout le catalogue
  const off = rng();
  if (totals.size === 0) return poolObjs;
  const info = ingInfo(cat.core, ctx.ings);
  const top = [];
  for (const [key, amt] of totals) {
    const ix = info.idx.get(key);
    if (!ix) continue;
    const pk = packOf(ctx, ctx.ings[key]).pk;
    top.push([ix, pk ? amt / pk.amt : amt / 1000, key]);
  }
  if (top.length === 0) return poolObjs;
  top.sort((a, b) => b[1] - a[1] || (a[2] < b[2] ? -1 : 1));
  const extra = completionEntries(
    cat,
    pool,
    top.slice(0, 3).map((x) => x[0]),
    off,
    COMPLETION_MAX
  );
  if (extra.length === 0) return poolObjs;
  const objs = [];
  for (const en of extra) {
    const o = cat.objOfEntry(en);
    if (o) objs.push(o);
  }
  return poolObjs.concat(objs);
}

// Liste courte du solveur (catalogue genere) : objets tries par identifiant, plus ses marqueurs.
function makePool(ctx, fixed, opts) {
  const cat = ctx.cat;
  const forced = [];
  const info = ingInfo(cat.core, ctx.ings);
  const weekMains = [];
  for (const [, v] of fixed) {
    if (v.free || !v.recipeId || v.leftoverOf) continue;
    const en = cat.entryOf(v.recipeId);
    if (en >= 0) forced.push(en);
    const r = ctx.idx.get(v.recipeId);
    if (r) for (const k of ctx.profileOf(r).mains || []) weekMains.push(info.idx.get(k) || 0);
  }
  const pool = buildPool(cat, {
    seed: opts.poolSeed,
    K: opts.poolK || POOL_PLAN,
    forced,
    weekMains,
    profile: ctx.p,
  });
  // Frigo : les plats admis qui utilisent ce qui est déjà là entrent dans la liste courte (sinon le bonus
  // ne servirait qu'aux plats tirés par hasard). Même catalogue admis : régimes et allergies inchangés.
  if (ctx.fridge && ctx.fridge.size) {
    const ixs = [];
    // à finir bientôt d'abord : leurs plats entrent les premiers dans la liste courte
    const cles = ctx.urgents
      ? [...ctx.fridge.cles].sort(
          (x, y) => (ctx.urgents.t.has(y) ? 1 : 0) - (ctx.urgents.t.has(x) ? 1 : 0)
        )
      : ctx.fridge.cles;
    for (const k of cles) {
      const ix = info.idx.get(k);
      if (ix) ixs.push(ix);
    }
    if (ixs.length) {
      const off = (hashSeed(`frigo:${opts.poolSeed}`) >>> 0) / 4294967296;
      for (const en of completionEntries(cat, pool, ixs, off, COMPLETION_MAX)) {
        if (pool.flag[en]) continue;
        pool.flag[en] = 1;
        pool.entries.push(en);
      }
    }
  }
  // Aliments adorés : même principe, autant de plats pour chacun (l'un ne prend pas la place des autres).
  const adores = ((ctx.perso && ctx.perso.adores) || [])
    .map((k) => info.idx.get(k))
    .filter(Boolean);
  if (adores.length) {
    const max = Math.max(4, Math.floor(ADORES_MAX / adores.length));
    for (const ix of adores) {
      const off = (hashSeed(`adore:${ix}:${opts.poolSeed}`) >>> 0) / 4294967296;
      for (const en of completionEntries(cat, pool, [ix], off, max)) {
        pool.flag[en] = 1;
        pool.entries.push(en);
      }
    }
  }
  const objs = [];
  for (const en of pool.entries) {
    const o = cat.objOfEntry(en);
    if (o) objs.push(o);
  }
  // Tri par identifiant : tri natif des textes (même ordre), bien plus rapide qu'un comparateur sur téléphone.
  const parId = new Map();
  for (const o of objs) parId.set(o.id, o);
  if (parId.size === objs.length)
    return { pool, objs: [...parId.keys()].sort().map((id) => parId.get(id)) };
  objs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { pool, objs };
}

function solve(ctx, fixedIn, rng, opts = {}) {
  const { p, idx } = ctx;
  const slots = enabledSlots(p);
  const fixed = new Map();
  for (const [k, v] of fixedIn) {
    if (!p.slots[k]) continue;
    const permis =
      v.recipeId && (ctx.allowed.has(v.recipeId) || (v.manual && ctx.manualOk(v.recipeId)));
    if (!v.free && !permis) continue; // règle changée : on retire la fixation
    // jamais de reste le matin : le petit-déjeuner est toujours préparé
    fixed.set(k, isMatin(k) && v.leftoverOf ? { ...v, leftoverOf: null } : v);
  }
  const ban = opts.ban || {};
  const noLeftover = opts.noLeftover || new Set();
  const totals = new Map();
  const used = new Map();
  const appear = new Map(); // apparitions de chaque plat dans la semaine (restes compris)
  const mainUse = new Map();
  for (const [, v] of fixed)
    if (!v.free && v.recipeId) appear.set(v.recipeId, (appear.get(v.recipeId) || 0) + 1);
  for (const [k, v] of fixed) {
    if (v.free || !v.recipeId || v.leftoverOf) continue;
    const r = idx.get(v.recipeId);
    const s = parseMealKey(k);
    addTotals(totals, ctx, r, personsOfSlot(ctx, s.day, s.slot));
    used.set(v.recipeId, (used.get(v.recipeId) || 0) + 1);
  }
  // Plats déjà placés (repas verrouillés compris) pour la variété.
  const placed = [];
  for (const [k, v] of fixed) {
    if (v.free || !v.recipeId || !idx.get(v.recipeId) || isMatin(k)) continue; // matin : hors équilibre
    placed.push({
      profile: ctx.profileOf(idx.get(v.recipeId)),
      traits: ctx.traitsOf(idx.get(v.recipeId)),
      day: parseMealKey(k).day,
      leftover: !!v.leftoverOf,
      key: k,
    });
  }
  const meals = new Map();
  const pending = new Map();
  let leftovers = 0;
  let lastMain = null;
  const lastCookIndex = new Map(); // recipeId -> dernier rang de cuisine
  let cookRank = 0;
  const budgetOn = !!p.budget;
  // opts.cheap (nombre de 0 a 1) : depart "au moins cher" de la recherche du plan le moins cher. Seul le cout
  // compte (paquets achetes, melanges au cout consomme selon ce poids), parmi les plats les moins chers.
  const cheapW = estNombre(opts.cheap) ? opts.cheap : null;
  const strict = !!opts.strict;
  const cheap = cheapW !== null ? cheapShortlist(ctx, CHEAP_CANDS) : null;
  const made = ctx.cat && !cheap ? makePool(ctx, fixed, opts) : null;
  // Objectifs du foyer : moins cher (coût plus lourd), charge mentale (rapide en semaine, moins d'ingrédients,
  // restes), sans superflu (réemploi des paquets).
  const obj = ctx.objectifs || new Set();
  const costMul = obj.has('moins-cher') ? OBJ_MOINS_CHER : 1;
  const timeMul = obj.has('charge-mentale') ? 2 : 1;
  const keysMul = obj.has('sans-superflu') || obj.has('charge-mentale') ? 1.5 : 1;
  const leftBonus = obj.has('charge-mentale') ? 7 : 4;
  const persoOn = !!(ctx.perso || ctx.equip || obj.size);
  const adoresOn = !!(ctx.perso && ctx.perso.adores.length);
  const adoresVus = new Map(); // aliment adoré -> plats cuisinés de la semaine qui le contiennent

  for (const s of slots) {
    if (s.slot === 'matin') continue; // petit-déjeuner : choisi après les plats (solveBreakfasts)
    const key = s.key;
    const persons = personsOfSlot(ctx, s.day, s.slot);
    const spec = ctx.specs.get(key);
    const base = {
      key,
      day: s.day,
      slot: s.slot,
      recipeId: null,
      free: false,
      locked: false,
      leftoverOf: null,
      persons,
      ...(spec || {}),
    };
    const fx = fixed.get(key);
    let meal = null;
    let leftBlocked = false; // plat choisi cuisine sans reste : son reste casserait l'equilibre des bases

    if (fx && fx.free) {
      meal = { ...base, free: true, locked: !!fx.locked };
    } else if (fx) {
      const src = fx.leftoverOf ? meals.get(fx.leftoverOf) : null;
      if (src && src.recipeId === fx.recipeId && !src.leftoverOf && !src.free) {
        meal = { ...base, recipeId: fx.recipeId, locked: !!fx.locked, leftoverOf: fx.leftoverOf };
        leftovers++;
      } else {
        meal = {
          ...base,
          recipeId: fx.recipeId,
          locked: !!fx.locked,
          ...(fx.manual ? { manual: true } : {}),
          ...(fx.manual && fx.okFor ? { okFor: fx.okFor } : {}),
          ...(fx.batchOf ? { batchOf: fx.batchOf } : {}),
        };
        if (fx.leftoverOf) addTotals(totals, ctx, idx.get(fx.recipeId), persons);
      }
    } else if (pending.has(key) && !noLeftover.has(key)) {
      const src = meals.get(pending.get(key));
      if (src && src.recipeId && !src.free) {
        meal = { ...base, recipeId: src.recipeId, leftoverOf: src.key };
        leftovers++;
      }
    }

    if (!meal) {
      // Choix d'une recette.
      const next = s.slot === 'soir' && s.day < 6 ? `${s.day + 1}-midi` : null;
      const nextOk = !!(
        next &&
        p.slots[next] &&
        !fixed.has(next) &&
        !noLeftover.has(next) &&
        p.useLeftovers &&
        leftovers < MAX_LEFTOVERS
      );
      const nextPersons = nextOk ? personsOfSlot(ctx, s.day + 1, 'midi') : 0;
      const banned = ban[key];
      // depart "au moins cher" : les plats les moins chers seulement
      const cands =
        cheap || (made ? candidatesFor(ctx, made.pool, made.objs, totals, rng) : ctx.el.mains);
      const others = placed.filter((o) => o.key !== key);
      // Equilibre : un reste compte comme un repas de sa base et de sa proteine (plafond BASE_CAP, pates jamais
      // deux jours de suite, rotation des proteines). varietyPenalty et les repas plaisir gardent leur regle.
      const othersBal = others.map((o) => (o.leftover ? { ...o, leftover: false } : o));
      // plat de l'autre repas du jour : jamais le meme plat midi et soir (hors reste)
      const otherKey = `${s.day}-${s.slot === 'midi' ? 'soir' : 'midi'}`;
      const om = meals.get(otherKey) || fixed.get(otherKey);
      const dayBan = om && !om.free && om.recipeId ? om.recipeId : null;
      const refused = new Set();
      let best = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        best = null;
        let bestScore = -Infinity;
        for (const r of cands) {
          if (banned && banned.has(r.id)) continue;
          if (refused.has(r.id)) continue;
          if (persoOn && persoExclu(ctx, r, key)) continue;
          const withLeft = nextOk && r.leftoverOk && !leftBreaks(ctx.traitsOf(r), othersBal);
          const cp = persons + (withLeft ? nextPersons : 0);
          const m = marginal(totals, ctx, r, cp);
          const add = withLeft ? 2 : 1;
          if (cheap) {
            if (r.id === dayBan) continue;
            const u0 = used.get(r.id) || 0;
            // comme la reparation : au plus deux fois le meme plat (strict : restes compris)
            if (strict ? (appear.get(r.id) || 0) + add > MAX_SAME : u0 >= 2) continue;
            const eur = m.cost * (1 - cheapW) + (cheapW ? consumedOf(ctx, r, cp) * cheapW : 0);
            let sc0 = -eur * 10 + m.reuse * 1.5 - u0 * 2 - (withLeft ? 0 : 1) + rng() * 2;
            // goûts : départage seulement (le coût reste la règle de ce départ)
            if (persoOn) sc0 += persoScore(ctx, r, s.day, s.slot, key) * 0.05;
            if (sc0 > bestScore || (sc0 === bestScore && best && r.id < best.id)) {
              best = r;
              bestScore = sc0;
            }
            continue;
          }
          let sc = -m.cost * (budgetOn ? 3.2 : 1.6) * costMul;
          sc -= m.newKeys * 1.2 * keysMul;
          sc += m.reuse * 2.5 * keysMul;
          const u = used.get(r.id) || 0;
          sc -= u * 80; // plus qu'un repas de plus d'une base au plafond (50) : un plat recuisine est pire
          // regles de variete : enfreintes seulement si aucun autre plat n'est possible
          if (r.id === dayBan) sc -= 1e6;
          if ((appear.get(r.id) || 0) + add > MAX_SAME) sc -= 1e5;
          const li = lastCookIndex.get(r.id);
          if (li !== undefined && cookRank - li <= 3) sc -= 30;
          const nt = noteDe(ctx, r);
          sc -= varietyPenalty(nt.profil, s.day, others);
          sc -= balancePenalty(nt.reperes, s.day, othersBal, ctx.vegan);
          if (ctx.prefs || ctx.targetAt || ctx.treatCap !== null)
            sc += prefScore(ctx, r, s.day, s.slot, others);
          if (ctx.fridge) sc += fridgeScore(ctx, r);
          const mk = nt.main;
          if (mk) {
            sc -= (mainUse.get(mk) || 0) * 8;
            if (mk === lastMain) sc -= 12;
          }
          sc -= nt.temps * (s.day <= 4 ? (s.slot === 'midi' ? 0.12 : 0.08) * timeMul : 0.01);
          if (p.children > 0 && nt.enfants) sc += 3;
          if (budgetOn && nt.eco) sc += 2;
          if (s.day <= 4 && nt.rapide) sc += timeMul > 1 ? 4 : 1;
          if (withLeft) sc += leftBonus;
          if (persoOn) sc += persoScore(ctx, r, s.day, s.slot, key);
          if (adoresOn) sc += ctx.perso.lassitude(r, adoresVus);
          sc += nt.saison;
          sc += nt.prot;
          sc += rng() * 6;
          if (sc > bestScore || (sc === bestScore && best && r.id < best.id)) {
            best = r;
            bestScore = sc;
          }
        }
        if (!best || !ctx.auditOk || ctx.auditOk(best)) break;
        refused.add(best.id); // audit : le repas choisi ne respecte pas le profil, on prend le suivant
      }
      // quatre refus de suite : jamais de repas refuse par l'audit, le creneau reste libre
      if (best && ctx.auditOk && !ctx.auditOk(best)) best = null;
      if (best) {
        meal = { ...base, recipeId: best.id };
        leftBlocked = nextOk && best.leftoverOk && leftBreaks(ctx.traitsOf(best), othersBal);
      } else {
        meal = { ...base, free: true };
      }
    }

    if (meal.recipeId && !fixed.has(key) && idx.get(meal.recipeId))
      placed.push({
        profile: ctx.profileOf(idx.get(meal.recipeId)),
        traits: ctx.traitsOf(idx.get(meal.recipeId)),
        day: s.day,
        leftover: !!meal.leftoverOf,
        key,
      });
    if (meal.recipeId && !meal.leftoverOf && !fixed.has(key)) {
      const r = idx.get(meal.recipeId);
      const next = s.slot === 'soir' && s.day < 6 ? `${s.day + 1}-midi` : null;
      const nextOk = !!(
        next &&
        p.slots[next] &&
        !fixed.has(next) &&
        !noLeftover.has(next) &&
        p.useLeftovers &&
        leftovers < MAX_LEFTOVERS
      );
      const cp =
        persons +
        (nextOk && r.leftoverOk && !leftBlocked ? personsOfSlot(ctx, s.day + 1, 'midi') : 0);
      addTotals(totals, ctx, r, cp);
      used.set(r.id, (used.get(r.id) || 0) + 1);
    }
    if (meal.recipeId && !meal.leftoverOf) {
      const r = idx.get(meal.recipeId);
      lastCookIndex.set(r.id, cookRank++);
      const mk = ctx.mainKeyFor(r);
      if (mk) mainUse.set(mk, (mainUse.get(mk) || 0) + 1);
      if (adoresOn)
        for (const k of ctx.perso.adoresDe(r)) adoresVus.set(k, (adoresVus.get(k) || 0) + 1);
      lastMain = mk;
      const next = s.slot === 'soir' && s.day < 6 ? `${s.day + 1}-midi` : null;
      if (
        next &&
        p.slots[next] &&
        !fixed.has(next) &&
        !noLeftover.has(next) &&
        p.useLeftovers &&
        r.leftoverOk &&
        !leftBlocked &&
        leftovers < MAX_LEFTOVERS
      ) {
        pending.set(next, key);
      }
    }
    if (meal.recipeId && !fixed.has(key))
      appear.set(meal.recipeId, (appear.get(meal.recipeId) || 0) + 1);
    meals.set(key, meal);
  }
  solveBreakfasts(ctx, slots, fixed, meals, { totals, used, ban, rng, cheap: cheapW !== null });
  // Convives qui cuisinent : eux-mêmes + ceux qui mangent les restes.
  const list = slots.map((s) => meals.get(s.key));
  for (const m of list) {
    if (m.recipeId && !m.leftoverOf && !m.free) {
      let cp = m.persons;
      for (const d of list) if (d.leftoverOf === m.key) cp += d.persons;
      m.cookPersons = round2(cp);
    }
  }
  return list;
}

const isMatin = (k) => typeof k === 'string' && k.endsWith('-matin');

// Petit-déjeuner (créneaux matin) : recettes « petit-dejeuner » seulement (ctx.breakfasts), jamais de reste, hors
// équilibre et variété des plats du midi et du soir. Coût des courses partagé avec la semaine, pas deux fois de
// suite le même. Sans recette possible, le créneau reste libre.
function solveBreakfasts(ctx, slots, fixed, meals, o) {
  const { idx } = ctx;
  const budgetOn = !!ctx.p.budget || o.cheap;
  for (const s of slots) {
    if (s.slot !== 'matin') continue;
    const key = s.key;
    const persons = personsOfSlot(ctx, s.day, s.slot);
    const spec = ctx.specs.get(key);
    const base = {
      key,
      day: s.day,
      slot: s.slot,
      recipeId: null,
      free: false,
      locked: false,
      leftoverOf: null,
      persons,
      ...(spec || {}),
    };
    const fx = fixed.get(key);
    let meal;
    if (fx && fx.free) meal = { ...base, free: true, locked: !!fx.locked };
    else if (fx) {
      meal = {
        ...base,
        recipeId: fx.recipeId,
        locked: !!fx.locked,
        ...(fx.manual ? { manual: true } : {}),
        ...(fx.manual && fx.okFor ? { okFor: fx.okFor } : {}),
        ...(fx.batchOf ? { batchOf: fx.batchOf } : {}),
      };
    } else {
      const banned = o.ban && o.ban[key];
      const prev = meals.get(`${s.day - 1}-matin`);
      const prevId = prev && prev.recipeId ? prev.recipeId : null;
      let best = null;
      let bestScore = -Infinity;
      for (const r of ctx.breakfasts || []) {
        if (banned && banned.has(r.id)) continue;
        if (ctx.auditOk && !ctx.auditOk(r)) continue;
        if (ctx.perso && persoExclu(ctx, r, key)) continue;
        const m = marginal(o.totals, ctx, r, persons);
        let sc = -m.cost * (budgetOn ? 3.2 : 1.6) - m.newKeys * 1.2 + m.reuse * 2.5;
        sc -= (o.used.get(r.id) || 0) * 15;
        if (r.id === prevId) sc -= 30;
        if (ctx.fridge) sc += fridgeScore(ctx, r);
        if (ctx.perso) sc += ctx.perso.score(r, eatersOf(ctx, key), 'matin');
        if (ctx.season) {
          const seas = arr(r.tags).filter((t) =>
            ['hiver', 'printemps', 'ete', 'automne'].includes(t)
          );
          if (seas.length) sc += seas.includes(ctx.season) ? 3 : -6;
        }
        sc += o.rng() * 6;
        if (sc > bestScore || (sc === bestScore && best && r.id < best.id)) {
          best = r;
          bestScore = sc;
        }
      }
      meal = best ? { ...base, recipeId: best.id } : { ...base, free: true };
      if (best) {
        addTotals(o.totals, ctx, best, persons);
        o.used.set(best.id, (o.used.get(best.id) || 0) + 1);
      }
    }
    if (meal.recipeId && !idx.get(meal.recipeId)) meal = { ...base, free: true };
    meals.set(key, meal);
  }
}

// Un reste compte comme un repas de sa base : le reste du lendemain d'un plat de pates ferait des pates deux
// jours de suite ; une autre base ne garde son reste que sous son plafond de la semaine (BASE_CAP, restes
// compris). placedBal : plats deja places, restes compris (leftover a false).
function leftBreaks(tr, placedBal) {
  if (!tr || !tr.base) return false;
  if (tr.base === 'pates') return true;
  let n = 0;
  for (const o of placedBal) if (o.traits && o.traits.base === tr.base) n++;
  return n + 2 > (BASE_CAP[tr.base] || 2);
}

// Le plat cuisine vu par son propre reste (balancePenalty) : il compte dans la semaine, sans compter la veille.
function leftSelf(tr) {
  return { traits: tr, day: -99, leftover: false };
}

// Bonus des préférences facultatives (profile.prefs) et de la cible par portion des personnes renseignées.
// Jamais un filtre : un plat hors préférences reste possible.
// Repas plaisir déjà placés (hors restes) et plaisir la veille ou le lendemain.
function treatsAround(placed, day) {
  let n = 0;
  let near = false;
  for (const o of placed) {
    if (!o.traits || !o.traits.treat) continue;
    if (Math.abs(o.day - day) <= 1) near = true;
    if (!o.leftover) n++;
  }
  return { n, near };
}

// Goûts (prefs.likes) : protéine et base féculente aimées, puis au plus deux légumes aimés du plat.
function likeScore(ctx, r, likes) {
  const tr = ctx.traitsOf(r);
  let sc = 0;
  if (tr.protein && likes.includes(tr.protein)) sc += 25;
  if (tr.base && likes.includes(tr.base)) sc += 6;
  const vegs = likes.filter((v) => LIKE_VEG_SET.has(v));
  let veg = 0;
  for (const it of arr(r.ingredients)) {
    if (veg >= 2 || !vegs.length) break;
    const k = estObjet(it) && typeof it.key === 'string' ? it.key : '';
    if (k && vegs.some((v) => k === v || k.startsWith(`${v}-`))) veg++;
  }
  return sc + veg * 3;
}
const LIKE_VEG_SET = new Set(LIKE_VEG);

// Frigo d'abord : chaque aliment déjà là utilisé (au plus FRIGO_MAX) fait passer le plat devant, un aliment
// principal (protéine, base) davantage ; un aliment à finir sous 3 jours beaucoup plus (anti-gaspi). Régimes,
// allergies et budget restent des règles : seul le classement entre plats admis change.
function fridgeScore(ctx, r) {
  if (!ctx.fridge || !r) return 0;
  const memo = ctx.fridgeMemo;
  const hit = memo ? memo.get(r.id) : undefined;
  if (hit !== undefined) return hit;
  let n = 0;
  let principal = false;
  let urg = 0;
  let sc = 0;
  let tr = null;
  const vus = new Set();
  for (const it of arr(r.ingredients)) {
    if (!estObjet(it) || it.optional || typeof it.key !== 'string' || !it.key) continue;
    if (vus.has(it.key) || !ctx.fridge.has(it.key)) continue;
    vus.add(it.key);
    if (ctx.urgents && urg < FRIGO_URGENT_MAX && ctx.urgents.t.has(it.key)) {
      let j = 3;
      for (const [t, d] of ctx.urgents.un) if (d < j && t.has(it.key)) j = d;
      sc += FRIGO_URGENT[j] || FRIGO_URGENT[3];
      urg++;
    }
    if (n < FRIGO_MAX) {
      sc += FRIGO_PTS;
      n++;
      if (!principal) {
        if (!tr) tr = ctx.traitsOf(r);
        const mains = r.dp && Array.isArray(r.dp.mains) ? r.dp.mains : null;
        if ((mains && mains.includes(it.key)) || ctx.mainKeyFor(r) === it.key) principal = true;
        else if (tr && (tr.protein || tr.base)) {
          // protéine ou base du plat tirée de cet aliment
          try {
            const t1 = mealTraits({ ingredients: [it] });
            if ((t1.protein && t1.protein === tr.protein) || (t1.base && t1.base === tr.base))
              principal = true;
          } catch {
            /* repère indisponible : aliment compté sans plus */
          }
        }
        if (principal) sc += FRIGO_PRINCIPAL;
      }
    }
  }
  if (ctx.p.prefs && ctx.p.prefs.courses === 'peu') sc *= FRIGO_PEU;
  if (memo) memo.set(r.id, sc);
  return sc;
}

// Personnes qui mangent un repas (ids) : convives choisis, sinon tout le foyer (null).
function eatersOf(ctx, key) {
  const sp = ctx.specs.get(key);
  return sp && Array.isArray(sp.eaters) ? sp.eaters : null;
}

// Plat écarté par les goûts (refus définitif, ingrédient « jamais » d'une personne qui mange) ou par
// l'équipement (four absent : étape au four même sans le tag).
function persoExcluCalc(ctx, r, key) {
  if (!r) return false;
  if (ctx.equip && ctx.equip.four) {
    let four = ctx.fourMemo.get(r.id);
    if (four === undefined) {
      const kinds = estObjet(r.stepKinds) ? Object.values(r.stepKinds) : [];
      four = kinds.includes('four') || Number(r.ovenTempC) > 0 || arr(r.tags).includes('four');
      ctx.fourMemo.set(r.id, four);
    }
    if (four) return true;
  }
  return !!(ctx.perso && ctx.perso.exclu(r, key ? eatersOf(ctx, key) : null));
}

// Mémo par mangeurs (même tableau = même mémo, null = tout le foyer) et créneau, puis par recette : la
// dernière table servie est gardée (le solveur essaie tous les plats d'un même créneau à la suite).
function memoPerso(store, eaters, slot) {
  if (store.m && store.e === eaters && store.s === slot) return store.m;
  let parSlot = store.maps.get(eaters);
  if (!parSlot) store.maps.set(eaters, (parSlot = new Map()));
  let m = parSlot.get(slot);
  if (!m) parSlot.set(slot, (m = new Map()));
  store.e = eaters;
  store.s = slot;
  store.m = m;
  return m;
}

function persoExclu(ctx, r, key) {
  if (!r) return false;
  const memo = memoPerso(ctx.persoEx, key ? eatersOf(ctx, key) : null, '');
  let v = memo.get(r.id);
  if (v === undefined) {
    v = persoExcluCalc(ctx, r, key);
    memo.set(r.id, v);
  }
  return v;
}

function persoScore(ctx, r, day, slot, key) {
  const memo = memoPerso(ctx.persoTot, key ? eatersOf(ctx, key) : null, slot || '');
  let v = memo.get(r.id);
  if (v === undefined) {
    v = persoScoreCalc(ctx, r, slot, key);
    memo.set(r.id, v);
  }
  return v;
}

// Points de personnalisation d'un plat pour un repas : goûts (goutsModele.js), objectifs du foyer et
// équipement deviné. 0 quand rien n'est réglé.
function persoScoreCalc(ctx, r, slot, key) {
  let sc = 0;
  if (ctx.perso) sc += ctx.perso.score(r, key ? eatersOf(ctx, key) : null, slot);
  const memo = ctx.persoMemo;
  let fixe = memo ? memo.get(r.id) : undefined;
  if (fixe === undefined) {
    fixe = 0;
    const o = ctx.objectifs;
    const tags = arr(r.tags);
    if (o && o.size) {
      if (o.has('moins-viande')) {
        const pr = ctx.traitsOf(r).protein;
        if (pr && VIANDES.has(pr)) fixe -= OBJ_VIANDE;
        else if (tags.includes('vegetarien') || tags.includes('vegan')) fixe += OBJ_VIANDE * 0.75;
      }
      if (o.has('moins-cher') && tags.includes('economique')) fixe += 3;
      if (o.has('equilibre-saison') && ctx.season) {
        const seas = tags.filter((t) => ['hiver', 'printemps', 'ete', 'automne'].includes(t));
        if (seas.length) fixe += seas.includes(ctx.season) ? 3 : -4;
      }
      if (o.has('charge-mentale') && (Number(r.difficulty) || 1) >= 3) fixe -= 4;
      if (o.has('plus-proteines')) fixe += protObjectif(r);
      if (o.has('decouvrir') && ctx.perso) {
        // jamais noté ni cuisiné : un peu devant (score perso nul = plat inconnu du foyer)
        if (ctx.perso.score(r, null, null) === 0) fixe += 5;
      }
    }
    const eq = ctx.equip;
    if (eq) {
      if (eq.plaques) {
        const kinds = estObjet(r.stepKinds) ? Object.values(r.stepKinds) : [];
        if (kinds.includes('feu')) fixe -= SANS_PLAQUES;
      }
      if (eq.mixeur && (MIXE_RE.test(String(r.id)) || r.sub === 'soupes' || r.family === 'soupe'))
        fixe -= SANS_MIXEUR;
      if (eq.friteuse && isFried(r)) fixe -= SANS_FRITEUSE;
    }
    if (memo) memo.set(r.id, fixe);
  }
  return sc + fixe;
}

/** Points de l'objectif « Plus de protéines » pour un plat (protéines par portion, r.protein en g). */
export function protObjectif(r) {
  const g = Number(r && r.protein);
  if (!Number.isFinite(g) || g <= 0) return 0;
  if (g < OBJ_PROT_PAUVRE) return -OBJ_PROT_MALUS;
  return Math.min(OBJ_PROT_MAX, Math.max(0, (g - OBJ_PROT_BASE) * OBJ_PROT_W));
}

function prefScore(ctx, r, day, slot, placed) {
  let sc = 0;
  const pf = ctx.prefs;
  const tg = ctx.targetAt ? ctx.targetAt(day, slot) : null;
  const kcal = Number(r.kcal) || 0;
  // repas plaisir : jusqu'au nombre choisi, de préférence vendredi soir et le week-end, jamais deux de suite
  let treatOk = false;
  if (ctx.treatCap !== null) {
    const t = treatsAround(placed || [], day);
    if (ctx.traitsOf(r).treat) {
      if (t.n >= ctx.treatCap) sc -= 40;
      else {
        treatOk = true;
        if (t.near) sc -= 30;
        else if (ctx.treatsChosen) sc += (day === 4 && slot === 'soir') || day >= 5 ? 18 : -20;
      }
    } else if (t.n > 0 && ctx.compensate) {
      // un plaisir dans la semaine : les autres repas compensent (plus légers, plus de légumes)
      sc += Math.min(healthOf(r, ctx.ings).veg, 250) * 0.02 - Math.max(0, kcal - 600) * 0.02;
    }
  }
  if (pf) {
    if (pf.balanced) {
      const h = healthOf(r, ctx.ings);
      if (h.balanced) sc += 10;
      sc += Math.min(h.veg, 250) * 0.03;
      if (h.fried && !treatOk) sc -= 10;
      // sans cible des personnes : repère d'un plat équilibré (400 à 750 kcal par portion)
      if (!tg && !treatOk && kcal > 0 && (kcal < 400 || kcal > 750)) sc -= 5;
    }
    if (pf.quick > 0 && day <= 4) {
      const tm = estNombre(Number(r.timeMin)) ? Number(r.timeMin) : 30;
      sc += tm <= pf.quick ? 10 : -Math.min(12, (tm - pf.quick) * 0.3);
    }
    if (pf.cuisines.length) {
      const c = ctx.traitsOf(r).cuisine;
      if (c && pf.cuisines.includes(c)) sc += 9;
    }
    if (pf.likes && pf.likes.length) sc += likeScore(ctx, r, pf.likes);
  }
  if (tg) {
    // un repas plaisir permis n'est pas rapproché de la cible (la semaine compense)
    if (kcal > 0 && !treatOk) sc -= Math.min(1, Math.abs(kcal - tg.kcal) / tg.kcal) * 22;
    // protéines servies : portion ajustée aux besoins (recipePortionScale), comme la liste de courses ; un objectif
    // perdre ou prendre pèse plus (sinon les kcal atteintes cachent un repas pauvre en protéines)
    if (ctx.portionT === undefined) ctx.portionT = ctx.p.members ? portionTarget(ctx.p) : null;
    const pr = (Number(r.protein) || 0) * recipePortionScale(ctx.p, r, ctx.portionT);
    const miss = tg.protein > 0 ? Math.max(0, Math.min(1, (tg.protein - pr) / tg.protein)) : 0;
    sc -= miss * (ctx.proteinGoal ? PROTEIN_GOAL_W : 12);
  }
  return sc;
}

/* ------------------------- budget : réparation / bilan ------------------------- */

function evaluate(ctx, meals) {
  const sh = buildShoppingList({
    plan: { meals },
    recipes: ctx.idx,
    ingredients: ctx.ings,
    profile: ctx.p,
    fitNeeds: true,
  });
  if (!ctx.stock) return sh;
  // Frigo : la part couverte (quantité saisie, sinon un repas) sort du budget ; les lignes restent entières
  // (les Courses les rangent dans « Déjà chez vous »).
  let eur = 0;
  let cons = 0;
  try {
    for (const cur of besoinsDuPlan(ctx, meals).values()) {
      const c = couvertDe(cur);
      if (!(c > 0) || cur.free || cur.noQty || !(cur.amt > 1e-9)) continue;
      const reste = cur.amt - c;
      eur += prixBesoin(ctx, cur, cur.amt) - (reste > 1e-9 ? prixBesoin(ctx, cur, reste) : 0);
      const cAvant = consumedCost(cur.ing, cur.amt, cur.fam).eur;
      cons += cAvant - (reste > 1e-9 ? consumedCost(cur.ing, reste, cur.fam).eur : 0);
    }
  } catch {
    return sh; // estimation indisponible : budget sans le frigo, jamais d'erreur
  }
  const totalEur = round2(Math.max(0, sh.totalEur - eur));
  const consumedEur = round2(Math.min(totalEur, Math.max(0, sh.consumedEur - cons)));
  return {
    ...sh,
    totalEur,
    consumedEur,
    wasteEur: round2(Math.max(0, totalEur - consumedEur)),
    fridgeEur: round2(sh.totalEur - totalEur),
  };
}

// Plats les moins chers (`size`, SHORTLIST par defaut, CHEAP_CANDS au plus) pour la reparation du budget. Catalogue genere : les plats ecrits a la main
// sont estimes exactement ; parmi les generes, la colonne cout garde les 60 moins chers (3 par ingredient principal)
// avant le calcul exact.
function cheapShortlist(ctx, size = SHORTLIST) {
  // Memoise par contexte d'eligibilite et placard : le calcul exact des 474 recettes ecrites a la main n'est fait
  // qu'une fois tant que le profil ne change pas.
  const pantryKey = ctx.cat ? arr(ctx.p.pantry).slice().sort().join(',') : null;
  // goûts et équipement : plats écartés retirés de la liste gardée (la mémoire reste celle du profil)
  const garder = (list) =>
    ctx.perso || (ctx.equip && ctx.equip.four)
      ? list.filter((r) => !persoExclu(ctx, r, null)).slice(0, size)
      : list.slice(0, size);
  if (ctx.cat && ctx.cat.__cheap && ctx.cat.__cheap.key === pantryKey)
    return garder(ctx.cat.__cheap.list);
  if (!ctx.cat && ctx.cheapList) return garder(ctx.cheapList);
  const cost = (r) =>
    estimateRecipeCost(r, ctx.ings, r.servings || 4, { pantry: ctx.p.pantry }).perPerson;
  let list;
  if (ctx.cat) {
    const cat = ctx.cat;
    const skip = new Uint8Array(cat.M);
    for (let i = 0; i < cat.L; i++) skip[i] = 1;
    list = [...cat.legacyMains];
    for (const en of cheapest(cat, REPAIR_CHEAP, { perMain: 3, skip })) {
      const o = cat.objOfEntry(en);
      if (o) list.push(o);
    }
  } else {
    list = [...ctx.el.mains];
  }
  const ranked = list
    .map((r) => ({ r, c: cost(r) }))
    .sort((a, b) => a.c - b.c || (a.r.id < b.r.id ? -1 : 1))
    .slice(0, CHEAP_CANDS)
    .map((x) => x.r);
  if (ctx.cat) ctx.cat.__cheap = { key: pantryKey, list: ranked };
  else ctx.cheapList = ranked;
  return garder(ranked);
}

// Convives d'une case, calcules une fois par contexte (personsFor renormalise le profil a chaque appel).
function personsOfSlot(ctx, day, slot) {
  const k = `${day}-${slot}`;
  let n = ctx.persons.get(k);
  if (n === undefined) {
    n = personsFor(ctx.p, day, slot, ctx.specs.get(k));
    ctx.persons.set(k, n);
  }
  return n;
}

// Total estime d'un plan : meme resultat que evaluate(ctx, meals).totalEur (liste de courses), sans construire les
// lignes ni l'empreinte. Sert aux essais de la reparation du budget (des centaines d'evaluations).
function fastTotal(ctx, meals) {
  let total = 0;
  for (const cur of besoinsDuPlan(ctx, meals).values()) {
    if (!(cur.amt > 1e-9) && !cur.noQty) continue;
    if (cur.free || cur.noQty) continue;
    const c = ctx.stock ? couvertDe(cur) : 0;
    const amt = c > 0 ? cur.amt - c : cur.amt;
    if (!(amt > 1e-9)) continue; // tout est déjà au frigo
    total += prixBesoin(ctx, cur, amt);
  }
  return round2(total);
}

// Besoins agrégés d'un plan par ingrédient (comme buildShoppingList) : { ing, fam, amt, free, noQty, sk, prem }
// (sk = stock du frigo du 1er besoin, prem = quantité du 1er repas qui l'utilise).
function besoinsDuPlan(ctx, meals) {
  const need = new Map();
  const toBuy = [];
  for (const m of meals) {
    if (!estObjet(m) || !m.recipeId || m.free || m.leftoverOf || m.batchOf) continue;
    const persons =
      estNombre(m.cookPersons) && m.cookPersons > 0
        ? m.cookPersons
        : estNombre(m.persons) && m.persons > 0
          ? m.persons
          : personsOfSlot(ctx, m.day, m.slot);
    const r = ctx.idx.get(m.recipeId);
    if (r) toBuy.push({ r, persons, fit: true });
  }
  // accompagnements choisis : achetes aux portions des convives du repas, sans ajustement (comme les Courses)
  for (const sd of sidesOf(ctx, meals)) toBuy.push({ r: sd.r, persons: sd.persons, fit: false });
  for (const { r, persons, fit } of toBuy) {
    for (const n of needsOf(ctx, r, persons, fit)) {
      const first = need.get(n.key);
      const split = n.free && first && !first.noQty && !n.noQty && first.fam !== n.fam;
      const mapKey = split ? `${n.key}|${n.fam}` : n.key;
      let cur = need.get(mapKey);
      if (!cur) {
        cur = { ing: n.ing, fam: n.fam, amt: 0, free: !!n.free, noQty: !!n.noQty };
        if (ctx.stock) {
          cur.sk = stockDe(ctx, n);
          cur.prem = n.amt;
        }
      }
      if (cur.noQty && !n.noQty) {
        cur.noQty = false;
        cur.fam = n.fam;
      }
      cur.amt += n.fam === cur.fam ? n.amt : (convertFam(n.amt, n.fam, cur.fam, n.ing) ?? n.amt);
      need.set(mapKey, cur);
    }
  }
  return need;
}

// Part d'un besoin agrégé couverte par le frigo (0 hors frigo).
function couvertDe(cur) {
  if (cur.sk === null) return estNombre(cur.prem) ? cur.prem : 0;
  return estNombre(cur.sk) ? cur.sk : 0;
}

// Prix estimé d'une quantité d'un besoin agrégé (paquets entiers, sinon coût consommé), arrondi au centime.
function prixBesoin(ctx, cur, amt) {
  let pc = ctx.packs.get(cur.ing);
  if (pc === undefined) {
    const info = packInfo(cur.ing);
    pc = { pk: info, eur: info ? packPrice(cur.ing).eur : 0 };
    if (estObjet(cur.ing)) ctx.packs.set(cur.ing, pc);
  }
  const pk = pc.pk;
  const est = pk
    ? Math.max(1, Math.ceil(amt / pk.amt - 1e-9)) * pc.eur
    : consumedCost(cur.ing, amt, cur.fam).eur;
  return round2(est);
}

/** estimatePlanTotal({ plan, recipes, ingredients, profile }) -> total estime des courses (euros), comme buildShoppingList. */
export function estimatePlanTotal(args = {}) {
  try {
    const ctx = makeCtx(args);
    return fastTotal(ctx, arr(args.plan && args.plan.meals));
  } catch {
    return 0;
  }
}

// Contenance et prix du paquet d'une fiche, gardes par contexte (memes valeurs que fastTotal).
function packOf(ctx, ing) {
  let pc = ctx.packs.get(ing);
  if (pc === undefined) {
    const info = packInfo(ing);
    pc = { pk: info, eur: info ? packPrice(ing).eur : 0 };
    if (estObjet(ing)) ctx.packs.set(ing, pc);
  }
  return pc;
}

// Convives pour qui un repas cuisine (meme regle que fastTotal).
function cookPersonsOf(ctx, m) {
  if (estNombre(m.cookPersons) && m.cookPersons > 0) return m.cookPersons;
  if (estNombre(m.persons) && m.persons > 0) return m.persons;
  return personsOfSlot(ctx, m.day, m.slot);
}

// Cout d'un ingredient du plan pour une quantite totale (paquets entiers, sinon cout consomme), comme fastTotal.
function keyCost(e, amt) {
  if (!(amt > 1e-9)) return 0;
  if (e.pk) return round2(Math.max(1, Math.ceil(amt / e.pk.amt - 1e-9)) * e.eur);
  return round2(consumedCost(e.ing, amt, e.fam).eur);
}

// Quantites agregees d'un plan par ingredient (repas cuisines seulement, hors gratuits et sans quantite).
// Sert au calcul rapide de l'ecart de cout d'un echange : seuls les ingredients des deux plats sont recalcules.
function aggregate(ctx, meals) {
  const agg = new Map();
  for (const m of meals) {
    if (!estObjet(m) || !m.recipeId || m.free || m.leftoverOf || m.batchOf) continue;
    const r = ctx.idx.get(m.recipeId);
    if (r) aggAdd(ctx, agg, r, cookPersonsOf(ctx, m), 1);
  }
  // accompagnements (inchanges par un echange) : leurs paquets sont partages avec les plats
  for (const sd of sidesOf(ctx, meals)) aggAdd(ctx, agg, sd.r, sd.persons, 1, false);
  return agg;
}

function entryOf(ctx, agg, n) {
  let e = agg.get(n.key);
  if (!e) {
    const pc = packOf(ctx, n.ing);
    e = { ing: n.ing, fam: n.fam, amt: 0, pk: pc.pk, eur: pc.eur };
    agg.set(n.key, e);
  }
  return e;
}

const famAmt = (n, e) =>
  n.fam === e.fam ? n.amt : (convertFam(n.amt, n.fam, e.fam, n.ing) ?? n.amt);

function aggAdd(ctx, agg, recipe, persons, sign, fit = true) {
  for (const n of needsOf(ctx, recipe, persons, fit)) {
    if (n.free || n.noQty) continue;
    const e = entryOf(ctx, agg, n);
    e.amt += sign * famAmt(n, e);
  }
}

// Ecart de cout (euros) si le plat `from` est remplace par `to` pour chacun des repas de `persons` (convives).
function swapDelta(ctx, agg, from, to, persons) {
  const ch = new Map();
  for (const p of persons)
    for (let i = 0; i < 2; i++) {
      const sign = i === 0 ? -1 : 1;
      for (const n of needsOf(ctx, i === 0 ? from : to, p)) {
        if (n.free || n.noQty) continue;
        const e = entryOf(ctx, agg, n);
        ch.set(e, (ch.get(e) || 0) + sign * famAmt(n, e));
      }
    }
  let d = 0;
  for (const [e, da] of ch) if (da !== 0) d += keyCost(e, e.amt + da) - keyCost(e, e.amt);
  return d;
}

// Reparation du budget : echanges un par un du plat qui fait le plus baisser le total (plats les moins chers),
// jusqu'au budget ou sans progres. Les ecarts sont calcules sur les seuls ingredients touches ; chaque echange
// retenu est verifie par le total exact (fastTotal, celui de la liste de courses).
// o : { deadline, size (plats les moins chers essayes), wide (essayer aussi les plats deja au plan), passes,
//       target (total vise, budget du profil par defaut), strict (au plus MAX_SAME apparitions, restes compris ;
//       sinon au plus deux cuissons) }. Jamais le meme plat deux fois le meme jour (hors reste).
// Equilibre de la semaine : d'abord sans aucun echange qui ferait depasser le plafond d'une base (BASE_CAP,
// restes compris) ou servirait la meme base deux jours de suite (baseBreaks). Si le budget n'est pas tenu
// ainsi, la reparation reprend de la ou elle en est sans cette regle : le budget, demande de l'utilisateur,
// passe avant l'equilibre, qui ne pese plus alors que comme penalite (BALANCE_EUR) ; toujours au-dessus, le plan
// le moins cher des deux suites est rendu. Recherche du minimum (cible 0) : le cout seul, sans la regle, pour
// que le minimum annonce reste le vrai minimum.
function repairBudget(ctx, meals, repairable, o = {}) {
  const budget = ctx.p.budget;
  if (!budget || meals.length === 0) return meals;
  const target = estNombre(o.target) ? o.target : budget;
  if (fastTotal(ctx, meals) <= target) return meals;
  // Echeance commune aux deux etapes : au depassement, le meilleur plan atteint est rendu (over_budget de finish).
  const deadline = estNombre(o.deadline)
    ? o.deadline
    : ctx.limitMs > 0
      ? ctx.now() + ctx.limitMs
      : Infinity;
  // recherche du minimum : le cout seul
  if (!(target > 0)) return repairPass(ctx, meals, repairable, o, target, deadline, false);
  const late = () => deadline !== Infinity && ctx.now() > deadline;
  const kept = repairPass(ctx, meals, repairable, o, target, deadline, true);
  if (fastTotal(ctx, kept) <= target || late()) return kept;
  // suite sans la regle : les echanges equilibres deja faits sont gardes
  const then = repairPass(ctx, kept, repairable, o, target, deadline, false);
  const tThen = fastTotal(ctx, then);
  if (tThen <= target || late()) return then;
  // toujours au-dessus : la reparation d'avant (sans la regle des le depart) descend parfois plus bas
  const free = repairPass(ctx, meals, repairable, o, target, deadline, false);
  return fastTotal(ctx, free) < tThen ? free : then;
}

// Echange qui donnerait la base `base` aux repas `touched` : plafond de la semaine depasse (restes compris) ou
// meme base la veille ou le lendemain d'un repas touche. others : repas hors echange ([{ day, traits }]).
function baseBreaks(base, touched, others) {
  let n = touched.length;
  for (const y of others) {
    if (!y.traits || y.traits.base !== base) continue;
    n++;
    for (const x of touched) if (y.day === x.day + 1 || y.day === x.day - 1) return true;
  }
  return n > (BASE_CAP[base] || 2);
}

function repairPass(ctx, meals, repairable, o, target, deadline, keepBal) {
  let cur = fastTotal(ctx, meals);
  if (cur <= target) return meals;
  const late = () => deadline !== Infinity && ctx.now() > deadline;
  let ranked = cheapShortlist(ctx, o.size || SHORTLIST);
  if (o.wide) {
    // les plats deja au plan partagent ses paquets : les reprendre une fois de plus coute souvent le moins
    const seen = new Set(ranked.map((r) => r.id));
    for (const m of meals) {
      const r =
        m.recipeId && !m.free && !m.manual && !seen.has(m.recipeId)
          ? ctx.idx.get(m.recipeId)
          : null;
      if (r && ctx.allowed.has(r.id)) {
        seen.add(r.id);
        ranked = ranked.concat([r]);
      }
    }
  }
  const agg = aggregate(ctx, meals);
  const passes = o.passes || REPAIR_PASSES;
  for (let pass = 0; pass < passes && cur > target; pass++) {
    let best = null;
    const counts = new Map();
    for (const m of meals)
      if (m.recipeId && !m.free && (o.strict || !m.leftoverOf))
        counts.set(m.recipeId, (counts.get(m.recipeId) || 0) + 1);
    // plats de chaque jour, et restes de chaque repas (un echange change aussi ses restes)
    const byDay = new Map();
    const leftOf = new Map();
    for (const m of meals) {
      if (!m.recipeId || m.free) continue;
      if (!byDay.has(m.day)) byDay.set(m.day, []);
      byDay.get(m.day).push(m);
      if (m.leftoverOf) {
        if (!leftOf.has(m.leftoverOf)) leftOf.set(m.leftoverOf, []);
        leftOf.get(m.leftoverOf).push(m);
      }
    }
    // Mouvements : un repas change de plat ; en recherche elargie, aussi toutes les fois ou un plat est cuisine
    // (un plat cuisine deux fois garde ses paquets tant qu'une seule fois change).
    const moves = [];
    const groups = new Map();
    for (const m of meals) {
      if (!m.recipeId || m.free || m.leftoverOf || m.locked || m.batchOf) continue;
      if (m.slot === 'matin') continue; // petit-déjeuner : jamais échangé contre un plat
      if (repairable && !repairable.has(m.key)) continue;
      const from = ctx.idx.get(m.recipeId);
      if (!from) continue;
      const lefts = leftOf.get(m.key) || [];
      const mv = {
        from,
        keys: [m.key],
        persons: [cookPersonsOf(ctx, m)],
        deps: lefts.length > 0,
        touched: [m, ...lefts], // repas qui prennent le nouveau plat
      };
      moves.push(mv);
      const g = groups.get(from.id);
      if (!g)
        groups.set(from.id, {
          ...mv,
          keys: [...mv.keys],
          persons: [...mv.persons],
          touched: [...mv.touched],
        });
      else {
        g.keys.push(m.key);
        g.persons.push(mv.persons[0]);
        g.deps = g.deps || mv.deps;
        g.touched.push(...mv.touched);
      }
    }
    if (o.wide) for (const g of groups.values()) if (g.keys.length > 1) moves.push(g);
    // equilibre de la semaine : un echange qui le degrade doit gagner davantage (jamais une condition)
    const placedAll = [];
    for (const m of meals) {
      const r = m.recipeId && !m.free && m.slot !== 'matin' ? ctx.idx.get(m.recipeId) : null;
      if (r)
        placedAll.push({
          key: m.key,
          day: m.day,
          leftover: !!m.leftoverOf,
          traits: ctx.traitsOf(r),
        });
    }
    // un reste compte comme un repas de sa base et de sa proteine, comme a la construction du plan
    let balFor = null;
    let bal = null;
    const balanceOf = (r, touched, others) => {
      const tr = ctx.traitsOf(r);
      if (balFor !== others) {
        balFor = others;
        bal = others.map((y) => (y.leftover ? { ...y, leftover: false } : y));
      }
      let pen = 0;
      for (const x of touched) {
        if (x.leftoverOf) {
          const src = touched.find((y) => y.key === x.leftoverOf);
          pen += balancePenalty(tr, x.day, src ? bal.concat([leftSelf(tr)]) : bal, ctx.vegan);
        } else pen += balancePenalty(tr, x.day, bal, ctx.vegan);
      }
      return pen;
    };
    // preferences et cible des personnes : la difference de prefScore compte comme celle d'equilibre (en euros)
    const prefOn = !!(ctx.prefs || ctx.targetAt || ctx.treatCap !== null);
    const prefOf = (r, touched, others) => {
      let sc = 0;
      for (const x of touched) sc += prefScore(ctx, r, x.day, x.slot, others);
      return sc;
    };
    let stop = false;
    for (const mv of moves) {
      if (late()) {
        stop = true;
        break;
      }
      const n = o.strict ? mv.touched.length : mv.keys.length;
      const tk = new Set(mv.touched.map((x) => x.key));
      // plats deja servis les jours touches par l'echange (hors repas echanges)
      const dayIds = new Set();
      for (const x of mv.touched)
        for (const y of byDay.get(x.day) || []) if (!tk.has(y.key)) dayIds.add(y.recipeId);
      let others = null;
      let penFrom = 0;
      let prefFrom = 0;
      let treatsOut = -1; // repas plaisir hors echange (calcules une fois par mouvement)
      let touchedCook = 0;
      let dayFams = null; // familles des plats deja servis les jours touches (premiere etape)
      for (const c of ranked) {
        if (c.id === mv.from.id || (counts.get(c.id) || 0) + n > MAX_SAME) continue;
        if (dayIds.has(c.id)) continue;
        if (mv.deps && !c.leftoverOk) continue;
        if (mv.deps && ctx.traitsOf(c).base === 'pates') continue; // reste de pates : deux jours de suite
        const d = swapDelta(ctx, agg, mv.from, c, mv.persons);
        if (!(d < -0.05)) continue;
        if (!others && (target > 0 || prefOn || keepBal)) {
          others = placedAll.filter((y) => !tk.has(y.key));
          if (target > 0) penFrom = balanceOf(mv.from, mv.touched, others);
          if (prefOn) prefFrom = prefOf(mv.from, mv.touched, others);
        }
        // plafond de base et base deux jours de suite : refuses dans la premiere etape (repairBudget)
        // (ni plat deja au plan : recuisiner plutot que prendre des pates ferait une repetition)
        // ni deux plats de la meme famille le meme jour (comme a la construction du plan)
        if (keepBal) {
          if (counts.get(c.id)) continue;
          if (!dayFams) {
            dayFams = new Set();
            for (const id of dayIds) {
              const y = ctx.idx.get(id);
              const f = y && ctx.profileOf(y).family;
              if (f) dayFams.add(f);
            }
          }
          const fc = ctx.profileOf(c).family;
          if (fc && dayFams.has(fc)) continue;
          const bc = ctx.traitsOf(c).base;
          if (bc && bc !== ctx.traitsOf(mv.from).base && baseBreaks(bc, mv.touched, others))
            continue;
        }
        // plafond de repas plaisir : jamais un echange qui le depasse
        if (ctx.treatCap !== null && ctx.traitsOf(c).treat) {
          if (treatsOut < 0) {
            treatsOut = others.filter((y) => !y.leftover && y.traits && y.traits.treat).length;
            touchedCook = mv.touched.filter((x) => !x.leftoverOf).length;
          }
          if (treatsOut + touchedCook > ctx.treatCap) continue;
        }
        // recherche du minimum (cible 0) : le cout seul, pour ne jamais annoncer un minimum trop haut
        let adj = d;
        if (target > 0) {
          adj += (balanceOf(c, mv.touched, others) - penFrom) * BALANCE_EUR;
          if (counts.get(c.id)) adj += REPEAT_EUR; // plat deja au plan : recuisine seulement s'il gagne nettement
          if (prefOn) adj -= (prefOf(c, mv.touched, others) - prefFrom) * BALANCE_EUR;
        }
        if (!best || adj < best.adj) best = { d, adj, mv, c };
      }
    }
    if (!best) break;
    const keys = new Set(best.mv.keys);
    const trial = meals.map((x) =>
      keys.has(x.key) || keys.has(x.leftoverOf) ? { ...x, recipeId: best.c.id } : x
    );
    const t = fastTotal(ctx, trial);
    if (!(t < cur - 0.05)) break;
    meals = trial;
    cur = t;
    for (const p of best.mv.persons) {
      aggAdd(ctx, agg, best.mv.from, p, -1);
      aggAdd(ctx, agg, best.c, p, 1);
    }
    if (stop) break;
  }
  return meals;
}

// Plan le moins cher d'un profil, garde par catalogue, table d'ingredients et profil hors budget (et repas
// fixes) : il ne depend pas de la graine. La recherche reprend la ou l'echeance l'a arretee au plan suivant.
const lowMemo = new WeakMap();

function lowKey(ctx, fixed, strict) {
  const p = ctx.p;
  return JSON.stringify([
    strict ? 'strict' : 'souple',
    eligSig(ctx.prep),
    p.adults,
    p.children,
    p.kidsCantine,
    p.useLeftovers,
    p.month,
    [...p.pantry].sort(),
    // convives et portions par case : poids, activite ou age d'une personne changent portions et cout
    enabledSlots(p).map((s) => [s.key, personsOfSlot(ctx, s.day, s.slot)]),
    [...ctx.specs].sort((x, y) => (x[0] < y[0] ? -1 : 1)),
    p.prefs || null,
    p.members ? p.members.map((m) => [m && m.id, m && m.goal ? m.goal : null]) : null,
    [...fixed].sort((x, y) => (x[0] < y[0] ? -1 : 1)),
  ]);
}

function memoSlot(ctx) {
  const a = ctx.recipesInput;
  const b = ctx.ings;
  if (!a || typeof a !== 'object' || !b || typeof b !== 'object') return null;
  let byIngs = lowMemo.get(a);
  if (!byIngs) lowMemo.set(a, (byIngs = new WeakMap()));
  let m = byIngs.get(b);
  if (!m) byIngs.set(b, (m = new Map()));
  return m;
}

// Plan trouve hors recherche (reparation du plan d'une graine) : garde comme meilleur du profil s'il est moins cher,
// pour ne jamais annoncer ensuite un minimum plus haut qu'un plan deja trouve.
function rememberLow(ctx, fixed, meals, t, strict) {
  const memo = memoSlot(ctx);
  if (!memo || !estNombre(t)) return;
  const key = lowKey(ctx, fixed, strict);
  const st = memo.get(key) || { best: null, next: 0 };
  if (st.best && st.best.t <= t) return;
  st.best = { meals: meals.map((x) => ({ ...x })), t };
  memo.delete(key);
  memo.set(key, st);
  if (memo.size > 8) memo.delete(memo.keys().next().value);
}

// Recherche du plan le moins cher : departs "au moins cher" (CHEAP_STARTS, tirages differents), chacun descendu
// par la reparation elargie (cible 0). -> { meals, t } (le meilleur trouve) ou null si rien n'a pu etre essaye.
// maxStarts : nombre de departs essayes au plus par cet appel (recherche finie par morceaux en arriere-plan).
// strict : regles de variete completes (MAX_SAME apparitions, restes compris).
function cheapestPlan(ctx, fixed, deadline, maxStarts = Infinity, strict = true) {
  const memo = memoSlot(ctx);
  const key = memo ? lowKey(ctx, fixed, strict) : null;
  const st = (memo && memo.get(key)) || { best: null, next: 0 };
  const late = () => deadline !== Infinity && ctx.now() > deadline;
  const o = { deadline, size: CHEAP_CANDS, wide: true, passes: CHEAP_PASSES, target: 0, strict };
  let tries = 0;
  while (st.next < CHEAP_STARTS.length && !late() && tries < maxStarts) {
    tries++;
    const i = st.next;
    const start = solve(ctx, fixed, createRng(hashSeed(`budget${i}`)), {
      poolSeed: 'budget',
      poolK: POOL_PLAN,
      cheap: CHEAP_STARTS[i],
      strict,
    });
    const m = repairBudget(ctx, start, null, o);
    const t = fastTotal(ctx, m);
    if (!st.best || t < st.best.t) st.best = { meals: m.map((x) => ({ ...x })), t };
    // depart interrompu par l'echeance : repris en entier au prochain plan
    if (late()) break;
    st.next++;
  }
  if (memo && st.best) {
    memo.delete(key);
    memo.set(key, st);
    if (memo.size > 8) memo.delete(memo.keys().next().value);
  }
  return st.best
    ? {
        meals: st.best.meals.map((x) => ({ ...x })),
        t: st.best.t,
        done: st.next >= CHEAP_STARTS.length,
      }
    : null;
}

/**
 * Budget depasse par le plan de la graine : la reparation elargie le descend d'abord (variete du plan gardee) ;
 * si le budget n'est toujours pas tenu, le plan le moins cher du profil (cheapestPlan) est rendu s'il le tient.
 * Les deux etapes suivent d'abord les regles de variete strictes (un plat au plus deux fois, restes compris) :
 * un petit depassement (overOk) est prefere a la repetition. Au-dela, elles sont reprises en regles souples
 * (deux cuissons au plus), et le plan le moins cher est rendu.
 * -> { meals, minimum } (minimum null si le budget est tenu, sans plafond, ou si rien n'a pu etre cherche).
 */
function lowestCost(ctx, fixed, meals) {
  const budget = ctx.p.budget;
  if (!budget || meals.length === 0) return { meals, minimum: null };
  const t0 = fastTotal(ctx, meals);
  if (t0 <= budget) return { meals, minimum: null };
  const now = ctx.now();
  // echeances (part de REPAIR_MS) : regles strictes, puis regles souples ; une recherche interrompue est reprise
  // au plan suivant (memoire par profil) ou en arriere-plan (refineCheapest)
  const at = (f) => (ctx.limitMs > 0 ? now + ctx.limitMs * f : Infinity);
  const steps = { true: [at(0.6), at(1.1)], false: [at(1.3), at(1.5)] };
  const found = [];
  for (const strict of [true, false]) {
    const [repairEnd, searchEnd] = steps[strict];
    // le plan de la graine est toujours repare (meme resultat a graine egale, que le moins cher soit connu ou non)
    const m = repairBudget(ctx, meals, null, {
      deadline: repairEnd,
      size: CHEAP_CANDS,
      wide: true,
      passes: CHEAP_PASSES,
      strict,
    });
    const own = { meals: m, t: fastTotal(ctx, m) };
    if (own.t <= budget) return { meals: own.meals, minimum: null };
    rememberLow(ctx, fixed, own.meals, own.t, strict);
    const low = cheapestPlan(ctx, fixed, searchEnd, Infinity, strict);
    if (low && low.t <= budget) return { meals: low.meals, minimum: null };
    const best = low && low.t < own.t ? low : own;
    const done = !!(low && low.done);
    found.push({ best, searched: !!low });
    if (strict) {
      // petit depassement plutot que la repetition
      if (best.t <= budget + overOk(budget))
        return { meals: best.meals, minimum: done ? best.t : null };
      // recherche stricte pas finie : rien n'est encore annonce, ni les regles souples essayees
      if (!done) return { meals: best.meals, minimum: null };
    }
  }
  // budget hors d'atteinte : le plan strict est garde s'il ne coute guere plus que le plan souple
  const [st, so] = found;
  const pick = st.best.t <= so.best.t + overOk(budget) ? st : so;
  return { meals: pick.best.meals, minimum: pick.searched ? pick.best.t : null };
}

// Repas du plan pour le foyer actuel : convives recalcules par case, memes plats (rien n'est recompose).
function currentMeals(ctx, plan) {
  const meals = arr(plan && plan.meals)
    .filter((m) => estObjet(m) && parseMealKey(m.key))
    .map((m) =>
      estNombre(m.day) && m.slot ? { ...m, persons: personsOfSlot(ctx, m.day, m.slot) } : { ...m }
    );
  return recomputeCooking(meals);
}

// Etat memorise de la recherche du plan le moins cher pour ce profil et ces repas gardes (sans rien calculer).
function lowState(ctx, fixed, strict) {
  const memo = memoSlot(ctx);
  return memo ? memo.get(lowKey(ctx, fixed, strict)) || null : null;
}

const searchDone = (st) => !!st && st.next >= CHEAP_STARTS.length;

/**
 * Ou en est la recherche du moins cher, comme lowestCost : regles strictes d'abord, regles souples seulement si
 * le plan strict depasse le budget de plus d'un petit depassement.
 * -> { pending: true|false (regles strictes a poursuivre) } | { reachable } | { minimum }.
 */
function searchState(ctx, fixed, budget) {
  const st = lowState(ctx, fixed, true);
  if (!searchDone(st)) return { pending: true };
  if (st.best && st.best.t <= budget) return { reachable: true };
  if (st.best && st.best.t <= budget + overOk(budget)) return { minimum: st.best.t };
  const so = lowState(ctx, fixed, false);
  if (!searchDone(so)) return { pending: false };
  if (so.best && so.best.t <= budget) return { reachable: true };
  if (!st.best || !so.best) return { minimum: (st.best || so.best || { t: null }).t };
  return { minimum: st.best.t <= so.best.t + overOk(budget) ? st.best.t : so.best.t };
}

function statusCtx(a) {
  const ctx = makeCtx({ ...a, repairMs: 0 });
  const fixed = normalizeFixed(lockedFromPlan(a.plan), ctx, []);
  return { ctx, fixed };
}

/**
 * budgetStatus({ plan, recipes, ingredients, profile }) -> etat du budget du plan COURANT pour le budget et le foyer
 * ACTUELS (reglages changes apres la composition), sans recomposer les repas :
 * { target, estimated, over, unreachable, minimum, cheaper, searching }.
 * minimum = cout le plus bas connu (jamais plus haut qu'un plan deja trouve), donne seulement quand la recherche du
 * plan le moins cher de ce profil est finie et qu'il depasse le budget. searching = recherche pas encore finie
 * (refineCheapest la poursuit par morceaux) : rien n'est annonce d'ici la, pour ne jamais afficher une valeur pire.
 */
export function budgetStatus(args = {}) {
  const none = {
    target: null,
    estimated: 0,
    over: false,
    unreachable: false,
    minimum: null,
    cheaper: false,
    searching: false,
  };
  try {
    const a = estObjet(args) ? args : {};
    if (!estObjet(a.plan)) return none;
    const { ctx, fixed } = statusCtx(a);
    const estimated = fastTotal(ctx, currentMeals(ctx, a.plan));
    const target = ctx.p.budget || null;
    if (!target || estimated <= target) return { ...none, target, estimated };
    // sans memoire de recherche (donnees non memorisables) : depassement seul, aucune recherche relancee en boucle
    if (!memoSlot(ctx)) return { ...none, target, estimated, over: true };
    const ss = searchState(ctx, fixed, target);
    // budget atteignable avec le catalogue : depasse seulement, "Tout recomposer" le tient
    if (ss.reachable) return { ...none, target, estimated, over: true };
    if (ss.pending !== undefined)
      return { ...none, target, estimated, over: true, searching: true };
    if (!estNombre(ss.minimum)) return { ...none, target, estimated, over: true };
    const minimum = round2(Math.min(estimated, ss.minimum));
    // cheaper : le plan affiche coute plus que le moins cher trouve ("Tout recomposer" le donne)
    return {
      ...none,
      target,
      estimated,
      over: true,
      unreachable: minimum > target,
      minimum,
      cheaper: minimum < estimated - 0.01,
    };
  } catch {
    return none;
  }
}

/**
 * refineCheapest({ plan, recipes, ingredients, profile }) -> true quand la recherche du plan le moins cher du profil
 * est finie. Chaque appel essaie UN depart de plus (quelques dizaines de ms) : a appeler en arriere-plan tant que
 * budgetStatus rend searching. Le meilleur plan trouve est memorise par profil et repris par generatePlan.
 */
export function refineCheapest(args = {}) {
  try {
    const a = estObjet(args) ? args : {};
    if (!estObjet(a.plan)) return true;
    const { ctx, fixed } = statusCtx(a);
    if (!ctx.p.budget) return true;
    const ss = searchState(ctx, fixed, ctx.p.budget);
    if (ss.pending === undefined) return true;
    cheapestPlan(ctx, fixed, Infinity, 1, ss.pending);
    return searchState(ctx, fixed, ctx.p.budget).pending === undefined;
  } catch {
    return true;
  }
}

/**
 * Recalcule les liens de restes et les convives qui cuisinent. Un reste dont la source a changé
 * (autre recette, repas libre, source absente ou elle-même un reste) redevient un repas à cuisiner ;
 * cookPersons = convives du repas + convives de ses restes valides (uniquement pour un repas cuisiné).
 */
export function recomputeCooking(mealsIn) {
  const list = arr(mealsIn).map((m) => (estObjet(m) ? { ...m } : m));
  const byKey = new Map();
  for (const m of list) if (estObjet(m)) byKey.set(m.key, m);
  for (const m of list) {
    if (!estObjet(m) || !m.leftoverOf) continue;
    const src = byKey.get(m.leftoverOf);
    if (
      !src ||
      src.free ||
      !src.recipeId ||
      src.leftoverOf ||
      src.recipeId !== m.recipeId ||
      m.free
    )
      m.leftoverOf = null;
  }
  for (const m of list) {
    if (!estObjet(m)) continue;
    delete m.cookPersons;
    if (!m.recipeId || m.leftoverOf || m.free) continue;
    let cp = Number(m.persons) || 0;
    for (const d of list) if (estObjet(d) && d.leftoverOf === m.key) cp += Number(d.persons) || 0;
    m.cookPersons = round2(cp);
  }
  return list;
}

/** Convives choisis d'un repas, assainis : { eaters } (ids de profile.members) ou { heads } (sans personnes), ou null. */
export function guestsOf(profile, meal) {
  const p = normalizeProfile(profile);
  const m = estObjet(meal) ? meal : {};
  const eaters = p.members ? cleanEaters(p, m.eaters) : null;
  if (eaters) return { eaters };
  const heads = p.members ? null : validHeads(m.heads);
  return heads ? { heads } : null;
}

/**
 * Nombre de personnes à ce repas, source unique de la carte (« SOIR · 3 PERSONNES ») et de « Pour qui ? » :
 * convives choisis (personnes cochées ou nombre), sinon le foyer présent à ce moment (cantine comprise).
 */
export function personnesAuRepas(profile, meal) {
  try {
    const m = estObjet(meal) ? meal : {};
    const g = guestsOf(profile, m);
    if (g && g.heads) return g.heads;
    return headsFor(profile, m.day, m.slot, g && g.eaters ? m : undefined).heads;
  } catch {
    return 1;
  }
}

/**
 * Qui mange ce repas : setMealGuests({ plan, profile, mealKey, eaters?, heads? }) -> plan. `eaters` (ids de
 * profile.members, au moins une personne connue : sinon refusé, plan inchangé) ou, sans personnes détaillées,
 * `heads` (nombre de personnes, 1 à 24). Tout le foyer (ou le nombre du foyer) = champ retiré, comme avant.
 * Les portions (persons, cookPersons) sont recalculées ; la liste de courses suit (shopping.js lit persons).
 * Le budget estimé est recalculé quand args.recipes (et args.ingredients) sont donnés.
 */
export function setMealGuests(args = {}) {
  try {
    const { plan, profile, mealKey: key } = args;
    if (!estObjet(plan) || !arr(plan.meals).some((m) => estObjet(m) && m.key === key)) return plan;
    const p = normalizeProfile(profile);
    let spec = null;
    if (p.members) {
      if (args.eaters === undefined || args.eaters === null) spec = null;
      else {
        const ids = cleanEaters(p, args.eaters);
        if (!ids) return plan; // aucune personne connue : refusé
        // les présents habituels (cantine, repas pris) : rien à garder ; tout autre choix l'est
        const mk = parseMealKey(key);
        const presents = membersAt(p, mk && mk.day, mk && mk.slot).map((m) => m.id);
        const pareil = ids.length === presents.length && ids.every((id) => presents.includes(id));
        spec = pareil ? null : { eaters: ids };
      }
    } else if (args.heads !== undefined && args.heads !== null) {
      const h = validHeads(args.heads);
      if (!h) return plan;
      spec = h === headsFor(p, null, null).heads ? null : { heads: h };
    }
    const meals = plan.meals.map((m) => {
      if (!estObjet(m) || m.key !== key) return m;
      const next = { ...m };
      delete next.eaters;
      delete next.heads;
      if (spec) Object.assign(next, spec);
      next.persons = personsFor(p, m.day, m.slot, spec);
      return next;
    });
    const done = recomputeCooking(meals);
    const out = { ...plan, meals: done };
    // budget estimé : recalculé quand les recettes et ingrédients sont donnés (sinon gardé tel quel)
    if (estObjet(args.recipes) && estObjet(plan.budget)) {
      try {
        const ctx = makeCtx({ ...args, plan: { meals: done }, repairMs: 0 });
        const sh = evaluate(ctx, done);
        const target = Number(plan.budget.target) || 0;
        const gap = target ? round2(sh.totalEur - target) : 0;
        out.budget = {
          ...plan.budget,
          estimated: sh.totalEur,
          consumed: sh.consumedEur,
          waste: sh.wasteEur,
          gap,
          within: target ? gap <= 0 : null,
        };
        out.fingerprint = sh.fingerprint;
      } catch {
        /* budget gardé */
      }
    }
    return out;
  } catch {
    return args && args.plan;
  }
}

/**
 * Le planificateur reconstruit les repas : les convives choisis (eaters, heads) du plan précédent sont reportés
 * sur le repas de même clé (même avec une autre recette), puis portions et cookPersons recalculés. Plan suivant
 * rendu tel quel si rien n'est à reporter. À appeler comme carrySides(cur, next).
 */
export function carryGuests(prev, next, profile) {
  try {
    if (!estObjet(next) || !Array.isArray(next.meals) || !estObjet(prev)) return next;
    const p = normalizeProfile(profile);
    const before = guestSpecs(p, [prev]);
    if (before.size === 0) return next;
    let changed = false;
    const meals = next.meals.map((m) => {
      if (!estObjet(m) || typeof m.key !== 'string') return m;
      const spec = before.get(m.key);
      if (!spec) return m;
      const have = guestsOf(p, m);
      if (have && JSON.stringify(have) === JSON.stringify(spec)) return m;
      changed = true;
      const o = { ...m, ...spec };
      o.persons = personsFor(p, m.day, m.slot, spec);
      return o;
    });
    return changed ? { ...next, meals: recomputeCooking(meals) } : next;
  } catch {
    return next;
  }
}

function finish(ctx, meals, warnings, meta) {
  meals = recomputeCooking(meals);
  const p = ctx.p;
  const sh = evaluate(ctx, meals);
  const out = [...warnings];
  const cookCount = meals.filter((m) => m.recipeId && !m.leftoverOf).length;
  if (meals.length === 0) out.push({ code: 'no_slots' });
  if (ctx.idx.size === 0) out.push({ code: 'no_recipes' });
  else if (ctx.mainCount === 0) out.push({ code: 'no_eligible', rejected: ctx.rejected });
  else {
    // plats du midi et du soir seulement (le petit-déjeuner a ses propres recettes)
    const needed = meals.filter((m) => m.recipeId && !m.leftoverOf && m.slot !== 'matin').length;
    if (ctx.mainCount < needed) out.push({ code: 'few_recipes', available: ctx.mainCount, needed });
  }
  const target = p.budget;
  const gap = target ? round2(sh.totalEur - target) : 0;
  if (target && gap > 0)
    out.push({ code: 'over_budget', budget: target, estimated: sh.totalEur, gap });
  // Budget hors d'atteinte : meme le plan le moins cher trouve le depasse (minimum = son total estime).
  const minimum =
    target && gap > 0 && estNombre(meta.minimum) && meta.minimum > target
      ? round2(Math.min(meta.minimum, sh.totalEur))
      : null;
  if (minimum !== null) out.push({ code: 'budget_unreachable', budget: target, minimum });
  const distinct = new Set(sh.lines.map((l) => l.key)).size;
  return {
    version: 1,
    seed: meta.seed,
    weekStart: meta.weekStart || null,
    swaps: meta.swaps || 0,
    meals: meals.map((m) => ({ ...m })),
    warnings: out,
    budget: {
      target: target || null,
      estimated: sh.totalEur,
      consumed: sh.consumedEur,
      waste: sh.wasteEur,
      gap: target ? gap : 0,
      within: target ? gap <= 0 : null,
      unreachable: target ? minimum !== null : null,
      minimum,
    },
    stats: {
      cookCount,
      leftoverCount: meals.filter((m) => m.leftoverOf).length,
      freeCount: meals.filter((m) => m.free).length,
      distinctIngredients: distinct,
      distinctRecipes: new Set(meals.filter((m) => m.recipeId).map((m) => m.recipeId)).size,
    },
    fingerprint: sh.fingerprint,
  };
}

/* --------------------------------- API publique --------------------------------- */

/**
 * generatePlan({ recipes, ingredients, profile, seed, locked, weekStart }) -> plan
 * plan = { version, seed, weekStart, swaps, meals:[{ key, day, slot, recipeId, free, locked, leftoverOf, persons, cookPersons? }],
 *          warnings:[{code,...}], budget:{target,estimated,consumed,waste,gap,within,unreachable,minimum}, stats, fingerprint }
 * locked : { "2-soir": "recipe-id" | { recipeId } | { free:true } } ou tableau de repas verrouillés.
 * Budget : tenu des qu'il est atteignable avec le catalogue. Sinon unreachable = true, minimum = total du plan le
 * moins cher trouve (le plan rendu), et l'avertissement { code:'budget_unreachable', budget, minimum } s'ajoute a
 * over_budget.
 */
export function generatePlan(args = {}) {
  try {
    const a = estObjet(args) ? args : {};
    const ctx = makeCtx(a);
    const warnings = [];
    const seed = a.seed === undefined || a.seed === null ? 1 : a.seed;
    const fixed = normalizeFixed(a.locked, ctx, warnings);
    const rng = createRng(seed);
    let meals = solve(ctx, fixed, rng, {
      poolSeed: seed,
      poolK: a.poolK > 0 ? a.poolK : POOL_PLAN, // poolK : banc de qualite (reference = tout le catalogue)
    });
    // budget depasse : reparation, puis plan le moins cher (budget tenu des qu'il est atteignable)
    const low = lowestCost(ctx, fixed, meals);
    return finish(ctx, low.meals, warnings, {
      seed,
      weekStart: a.weekStart,
      minimum: low.minimum,
    });
  } catch (e) {
    return {
      version: 1,
      seed: args && args.seed !== undefined ? args.seed : 1,
      weekStart: null,
      swaps: 0,
      meals: [],
      warnings: [{ code: 'error', message: String(e && e.message) }],
      budget: {
        target: null,
        estimated: 0,
        consumed: 0,
        waste: 0,
        gap: 0,
        within: null,
        unreachable: null,
        minimum: null,
      },
      stats: {
        cookCount: 0,
        leftoverCount: 0,
        freeCount: 0,
        distinctIngredients: 0,
        distinctRecipes: 0,
      },
      fingerprint: 'mp0',
    };
  }
}

function fixedFromPlan(plan, ctx, dropKeys, replace) {
  const fixed = new Map();
  for (const m of arr(plan && plan.meals)) {
    if (!estObjet(m) || !parseMealKey(m.key) || dropKeys.has(m.key)) continue;
    if (replace[m.key]) continue;
    if (m.free) fixed.set(m.key, { free: true, locked: !!m.locked });
    else if (m.recipeId)
      fixed.set(m.key, {
        recipeId: m.recipeId,
        locked: !!m.locked,
        leftoverOf: m.leftoverOf || null,
        ...(m.manual ? { manual: true } : {}),
        ...(m.manual && typeof m.okFor === 'string' ? { okFor: m.okFor } : {}),
        ...(m.batchOf ? { batchOf: m.batchOf } : {}),
      });
  }
  for (const [k, v] of Object.entries(replace)) fixed.set(k, v);
  return fixed;
}

function mutate(args, buildReplace) {
  try {
    const { plan, mealKey: key } = args || {};
    if (!estObjet(plan) || !arr(plan.meals).some((m) => m && m.key === key)) return plan;
    const ctx = makeCtx(args);
    const meal = plan.meals.find((m) => m.key === key);
    const swaps = (plan.swaps || 0) + 1;
    const seed =
      args.seed !== undefined && args.seed !== null ? args.seed : `${plan.seed}:${key}:${swaps}`;
    const rng = createRng(hashSeed(seed));
    const r = buildReplace(ctx, meal);
    if (!r) return plan;
    // Les restes qui dépendaient de ce repas sont recalculés.
    const drop = new Set(plan.meals.filter((m) => m.leftoverOf === key).map((m) => m.key));
    if (!r.replace || !r.replace[key]) drop.add(key);
    const fixed = fixedFromPlan(plan, ctx, drop, r.replace || {});
    const meals = solve(ctx, fixed, rng, {
      ban: r.ban,
      noLeftover: r.noLeftover,
      poolSeed: seed,
      poolK: POOL_SWAP,
    });
    // minimum du plan d'origine garde : un echange ne change pas le cout du plan le moins cher
    const b = estObjet(plan.budget) ? plan.budget : {};
    return finish(ctx, meals, [], {
      seed: plan.seed,
      weekStart: plan.weekStart,
      swaps,
      minimum: b.unreachable ? b.minimum : null,
    });
  } catch {
    return args && args.plan;
  }
}

/** swapMeal({ plan, mealKey, recipeId?, recipes, ingredients, profile, seed? }) -> nouveau plan (le repas change, les autres restent). */
export function swapMeal(args = {}) {
  return mutate(args, (ctx, meal) => {
    if (args.recipeId) {
      if (args.manual && ctx.manualOk(args.recipeId)) {
        // okFor : restrictions du profil pour lesquelles ce choix a ete confirme (unsuitableMeals)
        const okFor = typeof args.okFor === 'string' ? { okFor: args.okFor } : {};
        return {
          replace: {
            [meal.key]: { recipeId: args.recipeId, locked: true, manual: true, ...okFor },
          },
        };
      }
      if (!ctx.allowed.has(args.recipeId)) return null;
      return { replace: { [meal.key]: { recipeId: args.recipeId, locked: !!meal.locked } } };
    }
    const ban = new Set(meal.recipeId ? [meal.recipeId] : []);
    return { ban: { [meal.key]: ban }, noLeftover: new Set([meal.key]) };
  });
}

/**
 * slotIdeas({ plan, mealKey, recipes, ingredients, profile, n = 3, rng?, seed? }) -> recettes proposées pour
 * « Changer » ce repas, hors celles déjà au menu. Mêmes règles que la génération pour ce créneau, vu le reste de
 * la semaine : temps rapide en semaine (prefs.quick), nombre de repas plaisir (jamais deux de suite), base
 * féculente au plafond ou la veille ou le lendemain, même garniture ou même sauce la veille, le jour même ou le
 * lendemain, plat trop léger pour la cible des personnes (portion à plus que doubler). Les idées qui respectent ces règles passent d'abord,
 * classées par le score de la génération (préférences, cible des personnes, équilibre, variété), puis par bases
 * différentes entre elles. Régime et allergies : seules les recettes admises par le profil sont proposées.
 */
export function slotIdeas(args = {}) {
  try {
    const a = estObjet(args) ? args : {};
    const n = Math.max(0, Math.floor(estNombre(a.n) ? a.n : 3));
    const s = parseMealKey(a.mealKey);
    if (!n || !s) return [];
    const rng = typeof a.rng === 'function' ? a.rng : Math.random;
    const plan = estObjet(a.plan) ? a.plan : { meals: [] };
    const meals = arr(plan.meals).filter(estObjet);
    const ctx = makeCtx({ ...a, plan });
    // le repas changé et ses restes ne comptent pas dans la semaine
    const drop = new Set([a.mealKey]);
    for (const m of meals) if (m.leftoverOf === a.mealKey) drop.add(m.key);
    const used = new Set(meals.map((m) => m.recipeId).filter(Boolean));
    const placed = [];
    const mainUse = new Map();
    for (const m of meals) {
      const k = parseMealKey(m.key);
      const r = m.recipeId && !m.free && !drop.has(m.key) ? ctx.idx.get(m.recipeId) : null;
      if (!k || !r || k.slot === 'matin') continue; // petit-déjeuner : hors équilibre des plats
      placed.push({
        profile: ctx.profileOf(r),
        traits: ctx.traitsOf(r),
        day: k.day,
        leftover: !!m.leftoverOf,
        key: m.key,
      });
      const mk = !m.leftoverOf && ctx.mainKeyFor(r);
      if (mk) mainUse.set(mk, (mainUse.get(mk) || 0) + 1);
    }
    if (s.slot === 'matin') {
      // petit-déjeuner : recettes « petit-dejeuner » seulement, hors celles déjà au menu
      const list = [];
      for (const r of ctx.breakfasts || []) {
        if (!r || used.has(r.id) || (ctx.auditOk && !ctx.auditOk(r))) continue;
        if (ctx.perso && persoExclu(ctx, r, a.mealKey)) continue;
        let sc = rng() * 6;
        if (ctx.fridge) sc += fridgeScore(ctx, r);
        if (ctx.perso) sc += ctx.perso.score(r, eatersOf(ctx, a.mealKey), 'matin');
        if (ctx.season) {
          const seas = arr(r.tags).filter((t) =>
            ['hiver', 'printemps', 'ete', 'automne'].includes(t)
          );
          if (seas.length) sc += seas.includes(ctx.season) ? 3 : -6;
        }
        list.push({ r, sc });
      }
      list.sort((x, y) => y.sc - x.sc || (x.r.id < y.r.id ? -1 : 1));
      return list.slice(0, n).map((c) => c.r);
    }
    let cands;
    if (ctx.cat) {
      const fixed = fixedFromPlan(plan, ctx, drop, {});
      const seed = a.seed !== undefined && a.seed !== null ? a.seed : `${plan.seed}:${a.mealKey}`;
      cands = makePool(ctx, fixed, { poolSeed: seed, poolK: POOL_SWAP }).objs;
    } else cands = ctx.el.mains;
    const pf = ctx.prefs;
    const treats = treatsAround(placed, s.day);
    // cible d'une portion (personnes renseignées) : un plat trop léger demanderait plus que le double de sa portion
    const pt = ctx.targetAt ? portionTarget(ctx.p) : null;
    const scored = [];
    for (const r of cands) {
      if (!r || used.has(r.id)) continue;
      if (ctx.auditOk && !ctx.auditOk(r)) continue;
      if (persoExclu(ctx, r, a.mealKey)) continue;
      const tr = ctx.traitsOf(r);
      let v = 0; // règles de la génération enfreintes pour ce créneau
      const tm = estNombre(Number(r.timeMin)) ? Number(r.timeMin) : 30;
      if (pf && pf.quick > 0 && s.day <= 4 && tm > pf.quick) v++;
      if (ctx.treatCap !== null && tr.treat && (treats.n >= ctx.treatCap || treats.near)) v++;
      if (tr.base) {
        let week = 0;
        let near = false;
        for (const o of placed) {
          if (!o.traits || o.traits.base !== tr.base) continue;
          if (Math.abs(o.day - s.day) <= 1) near = true;
          if (!o.leftover) week++;
        }
        if (near || week >= (BASE_CAP[tr.base] || 2)) v++;
      }
      // même garniture ou même sauce qu'un autre plat le même jour, la veille ou le lendemain
      if (
        (tr.garnish || tr.sauce) &&
        placed.some(
          (o) =>
            o.traits &&
            o.traits !== tr &&
            Math.abs(o.day - s.day) <= 1 &&
            ((tr.garnish && o.traits.garnish === tr.garnish) ||
              (tr.sauce && o.traits.sauce === tr.sauce))
        )
      )
        v++;
      const kc = Number(r.kcal) || 0;
      if (pt && pt.kcal > 0 && kc > 0 && pt.kcal / kc > SCALE_MAX) v++;
      let sc =
        -balancePenalty(tr, s.day, placed, ctx.vegan) -
        varietyPenalty(ctx.profileOf(r), s.day, placed);
      if (ctx.prefs || ctx.targetAt || ctx.treatCap !== null)
        sc += prefScore(ctx, r, s.day, s.slot, placed);
      const mk = ctx.mainKeyFor(r);
      if (mk) sc -= (mainUse.get(mk) || 0) * 8;
      // ce qui est déjà chez vous passe devant, comme à la génération
      if (ctx.fridge) sc += fridgeScore(ctx, r);
      // goûts, objectifs et équipement, comme à la génération
      sc += persoScore(ctx, r, s.day, s.slot, a.mealKey);
      if (ctx.season) {
        const seas = arr(r.tags).filter((t) =>
          ['hiver', 'printemps', 'ete', 'automne'].includes(t)
        );
        if (seas.length) sc += seas.includes(ctx.season) ? 3 : -6;
      }
      sc += rng() * 6;
      scored.push({ r, v, sc, g: tr.base || `id:${r.id}`, mk });
    }
    scored.sort((x, y) => x.v - y.v || y.sc - x.sc || (x.r.id < y.r.id ? -1 : 1));
    const out = [];
    const bases = new Set();
    const mains = new Set();
    const take = (list, distinct) => {
      for (const c of list) {
        if (out.length >= n) return;
        if (out.includes(c)) continue;
        if (distinct && (bases.has(c.g) || (c.mk && mains.has(c.mk)))) continue;
        out.push(c);
        bases.add(c.g);
        if (c.mk) mains.add(c.mk);
      }
    };
    const ok = scored.filter((c) => c.v === 0);
    const rest = scored.filter((c) => c.v > 0);
    take(ok, true);
    take(ok, false);
    take(rest, true);
    take(rest, false);
    return out.map((c) => c.r);
  } catch {
    return [];
  }
}

/** setFree({ plan, mealKey, free = true, recipes, ingredients, profile }) -> repas libre (restaurant, invités...) ou retour à une recette. */
export function setFree(args = {}) {
  const free = args.free !== false;
  return mutate(args, (ctx, meal) => {
    if (free) return { replace: { [meal.key]: { free: true, locked: true } } };
    return { noLeftover: new Set([meal.key]) };
  });
}

/**
 * replaceMeals({ plan, keys, recipes, ingredients, profile, seed? }) -> nouveau plan : les repas `keys` (et leurs
 * restes) recoivent un autre plat admis par le profil ; tous les autres repas restent tels quels (gardes ou non).
 * Sert a remplacer les repas qui ne conviennent plus (unsuitableMeals). Aucun repas a remplacer : plan inchange.
 */
export function replaceMeals(args = {}) {
  try {
    const { plan } = args;
    const want = new Set(arr(args.keys).filter((k) => typeof k === 'string'));
    if (!estObjet(plan) || !Array.isArray(plan.meals)) return plan;
    const targets = plan.meals.filter((m) => estObjet(m) && want.has(m.key) && !m.free);
    if (targets.length === 0) return plan;
    const ctx = makeCtx(args);
    const swaps = (plan.swaps || 0) + 1;
    const seed =
      args.seed !== undefined && args.seed !== null ? args.seed : `${plan.seed}:remplacer:${swaps}`;
    const rng = createRng(hashSeed(seed));
    const drop = new Set(targets.map((m) => m.key));
    for (const m of plan.meals) if (estObjet(m) && drop.has(m.leftoverOf)) drop.add(m.key);
    const ban = {};
    const old = new Set(targets.map((m) => m.recipeId).filter(Boolean));
    for (const k of drop) ban[k] = old;
    const fixed = fixedFromPlan(plan, ctx, drop, {});
    const meals = solve(ctx, fixed, rng, { ban, poolSeed: seed, poolK: POOL_SWAP });
    const b = estObjet(plan.budget) ? plan.budget : {};
    return finish(ctx, meals, [], {
      seed: plan.seed,
      weekStart: plan.weekStart,
      swaps,
      minimum: b.unreachable ? b.minimum : null,
    });
  } catch {
    return args && args.plan;
  }
}

/** lockMeal({ plan, mealKey, locked = true }) / lockMeal(plan, mealKey, locked) -> plan avec le repas (dé)verrouillé. */
export function lockMeal(planOrArgs, key, locked) {
  const a =
    estObjet(planOrArgs) && planOrArgs.mealKey !== undefined
      ? planOrArgs
      : { plan: planOrArgs, mealKey: key, locked };
  const plan = a.plan;
  if (!estObjet(plan) || !Array.isArray(plan.meals)) return plan;
  const want = a.locked !== false;
  return {
    ...plan,
    meals: recomputeCooking(
      plan.meals.map((m) => (m && m.key === a.mealKey ? { ...m, locked: want } : m))
    ),
  };
}

/** Repas verrouillés d'un plan, au format attendu par generatePlan({ locked }). */
export function lockedFromPlan(plan) {
  const out = {};
  for (const m of arr(plan && plan.meals)) {
    if (!estObjet(m) || !m.locked || !parseMealKey(m.key)) continue;
    out[m.key] = m.free
      ? { free: true }
      : m.recipeId
        ? {
            recipeId: m.recipeId,
            leftoverOf: m.leftoverOf || null,
            ...(m.manual ? { manual: true } : {}),
            ...(m.manual && typeof m.okFor === 'string' ? { okFor: m.okFor } : {}),
            ...(m.batchOf ? { batchOf: m.batchOf } : {}),
            ...(Array.isArray(m.eaters) ? { eaters: m.eaters } : {}),
            ...(m.heads ? { heads: m.heads } : {}),
          }
        : null;
    if (!out[m.key]) delete out[m.key];
  }
  return out;
}

/** Plan -> 7 jours { day, matin, midi, soir } (repas absents = null), pratique pour l'affichage. */
export function mealsByDay(plan) {
  const days = [];
  for (let d = 0; d < 7; d++) days.push({ day: d, matin: null, midi: null, soir: null });
  for (const m of arr(plan && plan.meals)) {
    if (
      estObjet(m) &&
      estNombre(m.day) &&
      days[m.day] &&
      (m.slot === 'matin' || m.slot === 'midi' || m.slot === 'soir')
    )
      days[m.day][m.slot] = m;
  }
  return days;
}
