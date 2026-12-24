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

const arr = (v) => (Array.isArray(v) ? v : []);
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const MOMENTS = ['matin', 'midi', 'soir'];
export const MAX_AFFICHES = 8;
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
export function listerFrigo(ctx, { filtres, have, limite = 12 } = {}) {
  const c = estObjet(ctx) ? ctx : {};
  const base = c.base || baseRecettes(c);
  const common = {
    ingredients: c.ingredients,
    filters: filtresRepas(filtres),
    basics: c.profile && Array.isArray(c.profile.pantry) ? c.profile.pantry : [],
    byMissing: true,
    maxMissing: MAX_MANQUANTS,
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
    const items = sansDoublon(
      listerFrigo(c, { filtres, have, limite: 12 }),
      (x) => x.recipe && x.recipe.id
    ).slice(0, 10);
    if (!items.length) return { ...out, cle: 'rep.frigoRien', vide: true };
    for (const it of items) {
      out.actions.push(voir(it.recipe));
      out.meta[it.recipe.id] = { manquants: it.missing.length };
    }
    return { ...out, cle: 'rep.frigo' };
  }

  const query = arr(i.motsCles).join(' ');
  const dansLaSemaine = new Set(arr(c.plan && c.plan.meals).map((x) => x && x.recipeId));
  const cherche = (q, n) =>
    sansDoublon(
      listerRecettes(c, { filtres, query: q, limite: n, graine: norm(i.brut) || 'demander' }),
      (r) => r && r.id
    );
  const trouver = (n) => {
    let l = cherche(query, n);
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

  const { l, relache } = trouver(MAX_AFFICHES);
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
  if (l.length < max) {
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
 * -> { cles:[clé], inconnus:[nom sans correspondance] }
 */
export function clesDepuisNoms(noms, { lexique, ingredients } = {}) {
  const cles = [];
  const inconnus = [];
  for (const nom of arr(noms).slice(0, 40)) {
    const brut = typeof nom === 'string' ? nom.trim() : '';
    if (!brut) continue;
    let trouves = [];
    try {
      trouves = arr(comprendre(brut, { domaine: 'recettes', lexique, ingredients }).ingredients);
    } catch {
      trouves = [];
    }
    if (!trouves.length) inconnus.push(brut);
    for (const k of trouves) if (!cles.includes(k)) cles.push(k);
  }
  return { cles, inconnus };
}

/** Réponse « avec ce que j'ai » pour des clés d'ingrédients (même moteur que la barre Demander). */
export function recettesAvecIngredients(cles, ctx = {}) {
  return repondreRecettes(
    { mode: 'frigo', ingredients: arr(cles), avecFrigo: false, filtres: {} },
    ctx
  );
}

export { dayIndexIn };
