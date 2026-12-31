// Barre « Demander » côté recettes : exécute une intention (lib/menus/demander.js) sur le catalogue et la semaine.
// Rien n'est inventé : toutes les recettes viennent du catalogue (cases générées + recettes écrites à la main +
// recettes personnelles), filtrées par le profil du foyer comme l'écran Découvrir. Aucune écriture : le résultat
// est une liste d'actions que l'écran fait valider avant de toucher à la semaine.
import { searchRecipes, recipesByPantry } from './search';
import { searchCatalog, pantryCatalog, resultRecipes } from './searchIndex';
import { eligibleCatalog, catalogActive } from './pool';
import { eligibleRecipes } from './planner';
import { addDaysISO, parseISO, dayIndexIn } from './weeks';
import { norm } from './util';
import { comprendre } from './demander';
import { filtresExacts, estViande } from './ingredientsExacts';

const arr = (v) => (Array.isArray(v) ? v : []);
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const MOMENTS = ['matin', 'midi', 'soir'];
export const MAX_AFFICHES = 8;
/** Places gardées aux suggestions proches quand deux ingrédients sont cités. */
const SUGGESTIONS = 6;
export const MAX_MANQUANTS = 5;

/** Recettes admises par le foyer, comme l'onglet Idées de Découvrir : { legacy, allowed }. Ne lève jamais. */
export function baseRecettes(entree) {
  const { catalog, recipes, myRecipes, ingredients, profile } = estObjet(entree) ? entree : {};
  const mine = arr(myRecipes);
  try {
    if (catalogActive(catalog)) {
      const el = eligibleCatalog(catalog, ingredients, profile);
      return {
        legacy: [...el.legacyAll, ...mine.filter((r) => !el.legacyAllIds.has(r.id))],
        allowed: el.gen.all,
      };
    }
    const all = eligibleRecipes({ recipes, ingredients, profile }).all;
    const vus = new Set(all.map((r) => r.id));
    return { legacy: [...all, ...mine.filter((r) => !vus.has(r.id))], allowed: null };
  } catch {
    return { legacy: arr(recipes).concat(mine), allowed: null };
  }
}

/** Une demande de repas ne propose ni cocktail ni autre boisson, sauf mots-clés, groupe ou type de plat demandés. */
function filtresRepas(filtres, query = '') {
  const f = estObjet(filtres) ? filtres : {};
  return { sansBoissons: !String(query || '').trim() && !f.group && !f.course, ...f };
}

/** Recettes correspondant à des filtres et des mots-clés (au plus `limite`). Ne lève jamais. */
export function listerRecettes(ctx, { filtres, query = '', limite = 12, graine } = {}) {
  const c = estObjet(ctx) ? ctx : {};
  const base = c.base || baseRecettes(c);
  const texts = c.texts || {};
  const opts = {
    query,
    filters: filtresRepas(filtres, query),
    diets: c.profile && c.profile.diets,
    titleOf: (r) => (texts.recipeTitle ? texts.recipeTitle(r.id) : r.id),
    ingredientNameOf: (k) => (texts.ingredientName ? texts.ingredientName(k) : String(k)),
    limit: limite,
  };
  if (c.catalog && catalogActive(c.catalog)) {
    try {
      const r = searchCatalog({
        ...opts,
        catalog: c.catalog,
        lang: c.lang || 'fr',
        legacyList: base.legacy,
        allowedRows: base.allowed,
        shuffleSeed: graine || 'demander',
        diversify: true,
      });
      return resultRecipes(r, c.catalog).slice(0, limite);
    } catch {
      /* repli : recettes écrites à la main seules */
    }
  }
  try {
    return searchRecipes(base.legacy || c.recipes || [], opts).slice(0, limite);
  } catch {
    return [];
  }
}

/** « Avec ce que j'ai » : recettes réalisables, le moins d'ingrédients manquants d'abord. -> [{recipe, missing}] */
export function listerFrigo(
  ctx,
  { filtres, have, limite = 12, maxManquants = MAX_MANQUANTS } = {}
) {
  const c = estObjet(ctx) ? ctx : {};
  const base = c.base || baseRecettes(c);
  const common = {
    ingredients: c.ingredients,
    filters: filtresRepas(filtres),
    diets: c.profile && c.profile.diets,
    basics: c.profile && Array.isArray(c.profile.pantry) ? c.profile.pantry : [],
    byMissing: true,
    maxMissing: maxManquants,
    limit: limite,
  };
  if (c.catalog && catalogActive(c.catalog)) {
    try {
      return pantryCatalog({
        ...common,
        catalog: c.catalog,
        legacyList: base.legacy,
        allowedRows: base.allowed,
        have,
      }).items.map((x) => ({ recipe: x.recipe, missing: arr(x.missing) }));
    } catch {
      /* repli ci-dessous */
    }
  }
  try {
    return recipesByPantry(base.legacy || c.recipes || [], have, common).map((x) => ({
      recipe: x.recipe,
      missing: arr(x.missing),
    }));
  } catch {
    return [];
  }
}

/**
 * Ingrédients cités (groupes de clés) : d'abord les recettes qui les contiennent TOUS, sans autre viande ni poisson
 * quand l'un d'eux est cité, le moins d'ingrédients manquants en premier. Il en reste de la place (longue liste, photo
 * d'un frigo plein) : complété par celles qui en utilisent une partie, avec la même règle sur les viandes.
 */
export function listerExact(
  ctx,
  { filtres, have, groupes, limite = 10, placard = false } = {}
) {
  const c = estObjet(ctx) ? { ...ctx } : {};
  c.base = c.base || baseRecettes(c);
  // Un ingrédient cité reste compté même s'il est toujours au placard (« pâtes et riz »).
  const cites = new Set(arr(groupes).flat());
  if (c.profile && Array.isArray(c.profile.pantry))
    c.profile = { ...c.profile, pantry: c.profile.pantry.filter((k) => !cites.has(k)) };
  const exact = filtresExacts(groupes, c.ingredients, { placard });
  const unique = (l) => sansDoublon(l, (x) => x.recipe && x.recipe.id);
  const tous = exact.requiredIngredients.length
    ? unique(
        listerFrigo(c, {
          filtres: { ...filtres, ...exact },
          have,
          limite: limite + 2,
          maxManquants: Infinity,
        })
      )
    : [];
  // Deux ingrédients : les recettes qui contiennent les deux d'abord, puis des suggestions qui s'en approchent.
  if (exact.requiredIngredients.length === 2) {
    const tete = varies(tous).slice(0, Math.max(1, limite - SUGGESTIONS));
    const proches = listerProches(c, { filtres, have, groupes, limite, placard });
    return unique([...tete, ...proches.slice(0, limite - tete.length), ...tous]).slice(0, limite);
  }
  if (tous.length >= limite || (tous.length && exact.requiredIngredients.length < 2))
    return tous.slice(0, limite);
  // Une viande citée doit y être ; à défaut seulement, une partie des autres ingrédients.
  const viandes = exact.requiredIngredients.filter((g) =>
    g.some((k) => estViande(k, c.ingredients))
  );
  const partiel = (requis) =>
    listerFrigo(c, {
      filtres: {
        ...filtres,
        excludedIngredients: exact.excludedIngredients,
        requiredIngredients: requis,
      },
      have,
      limite: limite + 2,
    });
  let reste = viandes.length ? partiel([[...new Set(viandes.flat())]]) : [];
  if (tous.length + reste.length < limite) reste = [...reste, ...partiel([])];
  return unique([...tous, ...reste]).slice(0, limite);
}

/** Une recette par liste d'ingrédients manquants d'abord (pas cinq fois le même plat avec une autre forme de pâtes). */
function varies(liste) {
  const vus = new Set();
  const premiers = [];
  const suite = [];
  for (const x of liste) {
    const cle = [...x.missing].sort().join('+');
    (vus.has(cle) ? suite : premiers).push(x);
    vus.add(cle);
  }
  return [...premiers, ...suite];
}

/**
 * Suggestions après les recettes exactes : celles qui utilisent un seul des ingrédients cités, sans autre viande, le
 * moins d'ingrédients manquants d'abord et chaque ingrédient à son tour (steak haché : les burgers en tête).
 * -> [{recipe, missing}]
 */
export function listerProches(
  ctx,
  { filtres, have, groupes, limite = 10, placard = false } = {}
) {
  const c = estObjet(ctx) ? { ...ctx } : {};
  // Un ingrédient cité reste compté même s'il est toujours au placard.
  const cites = new Set(arr(groupes).flat());
  if (c.profile && Array.isArray(c.profile.pantry))
    c.profile = { ...c.profile, pantry: c.profile.pantry.filter((k) => !cites.has(k)) };
  const exact = filtresExacts(groupes, c.ingredients, { placard });
  const requis = exact.requiredIngredients;
  if (requis.length < 2) return [];
  // Aucune viande citée (« pâtes pesto ») : aucune dans les suggestions non plus.
  const sansViande = exact.excludedIngredients.length
    ? exact.excludedIngredients
    : [...Object.keys(c.ingredients || {}), 'crevette'].filter(
        (k) => estViande(k, c.ingredients) && !cites.has(k)
      );
  const listes = [];
  for (const g of requis) {
    const autres = requis.flat().filter((k) => !g.includes(k));
    const l = varies(
      listerFrigo(c, {
        filtres: {
          ...filtres,
          requiredIngredients: [g],
          excludedIngredients: [
            ...new Set([
              ...arr(filtres && filtres.excludedIngredients),
              ...sansViande,
              ...autres,
            ]),
          ],
        },
        have,
        limite: Math.max(60, limite * 3),
        maxManquants: Infinity,
      })
    );
    const burger = (x) =>
      arr(x.recipe && x.recipe.ingredients).some((k) => k && k.key === 'pain-burger');
    if (g.includes('boeuf-hache'))
      listes.unshift(
        l.filter(burger),
        l.filter((x) => !burger(x))
      );
    else listes.push(l);
  }
  // Un plat de chaque liste à tour de rôle : burger, plat de pâtes, autre plat de steak haché...
  if (listes.length > 2) listes.splice(1, 0, listes.pop());
  const out = [];
  for (let k = 0; out.length < limite && listes.some((l) => k < l.length); k++)
    for (const l of listes) if (k < l.length) out.push(l[k]);
  return sansDoublon(out, (x) => x.recipe && x.recipe.id).slice(0, limite);
}

/* ---------------------------------------------------- semaine ---------------------------------------------------- */

/** 'AAAA-MM-JJ' du jour `d` (0 = lundi) de la semaine du plan, ou null. */
export const dateDuJour = (plan, d) =>
  plan && plan.weekStart && Number.isInteger(d) && d >= 0 && d <= 6
    ? addDaysISO(plan.weekStart, d)
    : null;

/** Rang (0-6) d'une date dans la semaine du plan, ou -1. */
export function jourDeDate(plan, iso) {
  if (!plan || !plan.weekStart) return -1;
  const a = parseISO(plan.weekStart);
  const b = parseISO(iso);
  if (!a || !b) return -1;
  const d = Math.round((b.getTime() - a.getTime()) / 86400000);
  return d >= 0 && d <= 6 ? d : -1;
}

const MOMENT_RANG = { matin: 0, midi: 1, soir: 2 };

/** Repas du plan modifiables : [{key, day, slot, recipeId, locked}] triés par jour puis moment. */
export function repasDuPlan(plan) {
  return arr(plan && plan.meals)
    .filter(
      (x) =>
        estObjet(x) &&
        Number.isInteger(x.day) &&
        x.day >= 0 &&
        x.day <= 6 &&
        MOMENTS.includes(x.slot) &&
        /^[0-6]-(matin|midi|soir)$/.test(String(x.key))
    )
    .sort((a, b) => a.day - b.day || MOMENT_RANG[a.slot] - MOMENT_RANG[b.slot]);
}

/**
 * Repas visés par une intention : { cibles:[meal], raison } ; raison 'verrouille' | 'aucun' | null.
 * remplacer : le repas désigné (jour + moment ; moment par défaut le soir ; jour par défaut le prochain).
 * ajouter : les `quantite` prochains repas du moment demandé (le soir par défaut), ou celui du jour demandé.
 */
export function reperesRepas(plan, intention, { aujourdhui = 0 } = {}) {
  const repas = repasDuPlan(plan);
  const cible = (intention && intention.cible) || {};
  const moment = MOMENTS.includes(cible.moment) ? cible.moment : null;
  const jour = Number.isInteger(cible.jour) ? cible.jour : null;
  const depuis =
    Number.isInteger(aujourdhui) && aujourdhui >= 0 && aujourdhui <= 6 ? aujourdhui : 0;
  const libres = (l) => l.filter((x) => !x.free && !x.locked && !x.leftoverOf);
  if (intention && intention.mode === 'remplacer') {
    const slot = moment || 'soir';
    let l = repas.filter((x) => x.slot === slot && (jour === null || x.day === jour));
    if (jour === null) l = l.filter((x) => x.day >= depuis).concat(l.filter((x) => x.day < depuis));
    const trouve = l[0];
    if (!trouve) return { cibles: [], raison: 'aucun' };
    if (trouve.locked) return { cibles: [], raison: 'verrouille' };
    return { cibles: [trouve], raison: null };
  }
  const slot = moment || 'soir';
  const n = Math.max(1, Math.min(7, Number(intention && intention.quantite) || 1));
  let l = libres(repas.filter((x) => x.slot === slot && (jour === null || x.day === jour)));
  if (jour === null) l = l.filter((x) => x.day >= depuis).concat(l.filter((x) => x.day < depuis));
  return { cibles: l.slice(0, jour === null ? n : 1), raison: l.length ? null : 'aucun' };
}

/* ----------------------------------------------------- réponse ----------------------------------------------------- */

const sansDoublon = (l, cle) => {
  const vus = new Set();
  return l.filter((x) => {
    const k = cle(x);
    if (!k || vus.has(k)) return false;
    vus.add(k);
    return true;
  });
};

/** Groupes d'ingrédients cités par une intention (à défaut, un groupe par clé). */
const groupesDe = (i) =>
  arr(i && i.groupesIng).length ? i.groupesIng : arr(i && i.ingredients).map((k) => [k]);

/** Ingrédients exigés dans une recherche : au moins deux cités, ou la viande hachée seule ; jamais un titre de plat. */
function ingredientsExiges(i) {
  if (i.negation || i.titre || !arr(i.ingredients).length) return false;
  const g = groupesDe(i);
  return g.length >= 2 || (g.length === 1 && g[0].join() === 'boeuf-hache');
}

/**
 * Réponse locale à une intention « recettes ».
 * ctx : { catalog, recipes, myRecipes, ingredients, profile, texts, lang, fridge, plan, aujourdhui }
 * -> { cle, params, actions:[{type, ...}], meta:{ [recetteId]: {manquants} }, vide }
 * Les jours des actions sont des dates 'AAAA-MM-JJ' (même contrat que le serveur).
 */
export function repondreRecettes(intention, ctx = {}) {
  const i = estObjet(intention) ? intention : {};
  const c = estObjet(ctx) ? { ...ctx } : {};
  c.base = c.base || baseRecettes(c);
  const filtres = estObjet(i.filtres) ? i.filtres : {};
  const voir = (r) => ({ type: 'voir_recette', recetteId: r.id });
  const out = { cle: 'rep.recettes', params: {}, actions: [], meta: {}, vide: false };

  if (i.mode === 'frigo') {
    const fridge = arr(c.fridge);
    const cites = arr(i.ingredients);
    const have = cites.length
      ? i.avecFrigo
        ? [...new Set([...fridge, ...cites])]
        : cites
      : fridge;
    if (!have.length) return { ...out, cle: 'rep.frigoVide', vide: true };
    const items = cites.length && !i.negation
      ? listerExact(c, { filtres, have, groupes: groupesDe(i), limite: 12, placard: !i.photo })
      : sansDoublon(
          listerFrigo(c, { filtres, have, limite: 12 }),
          (x) => x.recipe && x.recipe.id
        ).slice(0, 10);
    if (!items.length) return { ...out, cle: 'rep.frigoRien', vide: true };
    for (const it of items) {
      out.actions.push(voir(it.recipe));
      out.meta[it.recipe.id] = {
        manquants: it.missing.length,
        manque: it.missing,
        presents: [...new Set(arr(it.recipe.ingredients).map((x) => x && x.key))].filter((k) => k && have.includes(k)),
      };
    }
    return { ...out, cle: 'rep.frigo' };
  }

  const query = arr(i.motsCles).join(' ');
  const exact =
    ingredientsExiges(i)
      ? filtresExacts(groupesDe(i), c.ingredients, { placard: true })
      : null;
  const dansLaSemaine = new Set(arr(c.plan && c.plan.meals).map((x) => x && x.recipeId));
  const cherche = (q, n) =>
    sansDoublon(
      listerRecettes(c, { filtres, query: q, limite: n, graine: norm(i.brut) || 'demander' }),
      (r) => r && r.id
    );
  const trouver = (n) => {
    // Ingrédients cités (« rapide avec pâtes et steak haché ») : tous présents, sans autre viande, sinon mots-clés seuls.
    const exiges = (q) =>
      listerRecettes(c, {
        filtres: { ...filtres, ...exact },
        query: q,
        limite: n,
        graine: norm(i.brut) || 'demander',
      });
    // « Steak haché » seul : les recettes dont le titre le dit d'abord, puis les autres qui en contiennent.
    let l = exact
      ? sansDoublon(
          [
            ...(exact.requiredIngredients.length === 1 && query ? exiges(query) : []),
            ...exiges(arr(i.restants).join(' ')),
          ],
          (r) => r && r.id
        ).slice(0, n)
      : [];
    if (!l.length) l = cherche(query, n);
    let relache = false;
    if (!l.length && query) {
      l = cherche('', n);
      relache = l.length > 0;
    }
    return { l, relache };
  };

  if (i.mode === 'remplacer' || i.mode === 'ajouter') {
    if (!c.plan || !arr(c.plan.meals).length) {
      const { l } = trouver(MAX_AFFICHES);
      if (!l.length) return { ...out, cle: 'rep.sansSemaine', vide: true };
      return { ...out, cle: 'rep.sansSemaine', actions: l.map(voir) };
    }
    const cibles = reperesRepas(c.plan, i, { aujourdhui: c.aujourdhui });
    if (!cibles.cibles.length)
      return {
        ...out,
        cle: cibles.raison === 'verrouille' ? 'rep.verrouille' : 'rep.aucunRepas',
        vide: true,
      };
    if (i.mode === 'remplacer') {
      const cible = cibles.cibles[0];
      const { l, relache } = trouver(MAX_AFFICHES);
      const liste = l.filter((r) => r.id !== cible.recipeId).slice(0, 5);
      if (!liste.length) return { ...out, cle: 'rep.aucune', vide: true };
      return {
        ...out,
        cle: relache ? 'rep.relache' : 'rep.remplacer',
        actions: liste.map((r) => ({
          type: 'remplacer_repas',
          jour: dateDuJour(c.plan, cible.day),
          moment: cible.slot,
          recetteId: r.id,
        })),
      };
    }
    // ajouter : une recette différente par repas visé, hors celles déjà au menu
    const { l, relache } = trouver(MAX_AFFICHES + 14);
    const neuves = l.filter((r) => !dansLaSemaine.has(r.id));
    const choisies = (neuves.length >= cibles.cibles.length ? neuves : l).slice(
      0,
      cibles.cibles.length
    );
    if (!choisies.length) return { ...out, cle: 'rep.aucune', vide: true };
    return {
      ...out,
      cle: relache ? 'rep.relache' : 'rep.ajouter',
      actions: choisies.map((r, k) => ({
        type: 'ajouter_recette',
        recetteId: r.id,
        jour: dateDuJour(c.plan, cibles.cibles[k].day),
        moment: cibles.cibles[k].slot,
      })),
    };
  }

  const { l: trouvees, relache } = trouver(MAX_AFFICHES);
  // « rapide avec pâtes et steak haché » : même suite de suggestions proches que sans filtre.
  const l =
    exact && exact.requiredIngredients.length === 2 && !arr(i.restants).length
      ? sansDoublon(
          [
            ...trouvees,
            ...listerProches(c, {
              filtres,
              have: arr(i.ingredients),
              groupes: groupesDe(i),
              limite: SUGGESTIONS,
              placard: true,
            }).map((x) => x.recipe),
          ],
          (r) => r && r.id
        )
      : trouvees;
  if (!l.length) return { ...out, cle: 'rep.aucune', vide: true };
  return { ...out, cle: relache ? 'rep.relache' : 'rep.recettes', actions: l.map(voir) };
}

/**
 * Candidats envoyés à l'IA : recettes du catalogue pré-filtrées par le moteur local (filtres compris dans la phrase,
 * sans les mots-clés), compactes : [{id, titre, tags, kcal, minutes}] (au plus `n`, 80 maximum).
 */
export function candidatsRecettes(intention, ctx = {}, n = 80) {
  const i = estObjet(intention) ? intention : {};
  const c = estObjet(ctx) ? { ...ctx } : {};
  c.base = c.base || baseRecettes(c);
  const max = Math.max(1, Math.min(80, n | 0));
  let l = [];
  if (i.mode === 'frigo') {
    const have = arr(i.ingredients).length ? arr(i.ingredients) : arr(c.fridge);
    if (have.length)
      l = listerFrigo(c, { filtres: i.filtres, have, limite: max }).map((x) => x.recipe);
  }
  // Ingrédients cités : l'IA ne choisit que parmi les recettes qui les contiennent, sans autre viande.
  if (i.mode === 'chercher' && ingredientsExiges(i))
    l = listerRecettes(c, {
      filtres: { ...i.filtres, ...filtresExacts(groupesDe(i), c.ingredients, { placard: true }) },
      query: '',
      limite: max,
      graine: norm(i.brut) || 'demander',
    });
  if (l.length < max && !(i.mode === 'chercher' && l.length)) {
    const plus = listerRecettes(c, {
      // mots-clés donnés (« un cocktail ») : les boissons restent candidates
      filtres: arr(i.motsCles).length ? { ...i.filtres, sansBoissons: false } : i.filtres,
      query: '',
      limite: max,
      graine: norm(i.brut) || 'demander',
    });
    l = sansDoublon([...l, ...plus], (r) => r && r.id);
  }
  const texts = c.texts || {};
  return l.slice(0, max).map((r) => {
    let titre = r.id;
    try {
      titre = texts.recipeTitle ? texts.recipeTitle(r.id) : r.id;
    } catch {
      titre = r.id;
    }
    return {
      id: r.id,
      titre: String(titre || r.id).slice(0, 80),
      tags: arr(r.tags).slice(0, 8).map(String),
      kcal: Number.isFinite(Number(r.kcal)) ? Math.round(Number(r.kcal)) : 0,
      minutes: Number.isFinite(Number(r.timeMin)) ? Math.round(Number(r.timeMin)) : 0,
    };
  });
}

/**
 * Noms d'ingrédients écrits (reconnus sur une photo, modifiés à la main) -> clés du catalogue d'ingrédients.
 * ingredients : [{ key, name }] dans la langue ; lexique : construireLexique(t). Ne lève jamais.
 * -> { cles:[clé], groupes:[[clés possibles d'un nom]], inconnus:[nom sans correspondance] }
 */
export function clesDepuisNoms(noms, { lexique, ingredients } = {}) {
  const cles = [];
  const groupes = [];
  const inconnus = [];
  for (const nom of arr(noms).slice(0, 40)) {
    const brut = typeof nom === 'string' ? nom.trim() : '';
    if (!brut) continue;
    let trouves = [];
    try {
      const i = comprendre(brut, { domaine: 'recettes', lexique, ingredients });
      trouves = arr(i.ingredients);
      for (const g of arr(i.groupesIng))
        if (!groupes.some((x) => x.join() === g.join())) groupes.push(g);
    } catch {
      trouves = [];
    }
    if (!trouves.length) inconnus.push(brut);
    for (const k of trouves) if (!cles.includes(k)) cles.push(k);
  }
  return { cles, groupes, inconnus };
}

/** Réponse « avec ce que j'ai » pour des clés d'ingrédients (même moteur que la barre Demander). */
export function recettesAvecIngredients(cles, ctx = {}, groupes = null) {
  return repondreRecettes(
    {
      mode: 'frigo',
      ingredients: arr(cles),
      groupesIng: arr(groupes),
      avecFrigo: false,
      photo: true,
      filtres: {},
    },
    ctx
  );
}

export { dayIndexIn };
