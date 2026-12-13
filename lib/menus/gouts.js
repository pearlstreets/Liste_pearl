// Goûts du foyer : API de personnalisation des menus (notes privées, refus, préférences d'ingrédients,
// duels « lequel vous tente ? », raisons d'un repas, semaine type). Les écrans l'importent directement ;
// MenusContext y branche le contexte courant (profil, frigo, favoris, historique) et relit les goûts pour
// le générateur. Mémoire tenue à jour tout de suite (l'écran n'attend jamais le disque), écriture sérialisée
// ensuite (storage.js). Jamais d'exception : une erreur de stockage laisse les goûts d'avant.
import { arr, estObjet, estNombre, seasonOf } from './util';
import { loadGouts, updateGouts } from './storage';
import {
  cleanGouts,
  goutsVides,
  avecNote,
  avecRefus,
  sansRefus,
  avecPreference,
  avecDuel,
  avecPaireVue,
  avecRecurrent,
  sansRecurrent,
  refusDefinitifs,
  lireStock,
  traitCles,
  NOTES,
  NIVEAUX,
} from './goutsModele';
import { mealTraits } from './variety';
import { cuisineOf } from './healthy';
import { testeurFrigo } from './dejaChezVous';
import { estimateRecipeCost } from './pricing';
import { rejectReason } from './planner';

export {
  NOTES,
  NIVEAUX,
  FOYER,
  REFUS_JOURS,
  cleanGouts,
  goutsVides,
  recentsDepuisHistorique,
  lireStock,
} from './goutsModele';

/* ---------------------------------- mémoire ---------------------------------- */

let cache = goutsVides();
let charge = false;
let chargement = null;
let generation = 0; // change à chaque oubli (déconnexion) : une écriture d'avant ne touche plus la mémoire
const ecouteurs = new Set();

function publier() {
  for (const fn of [...ecouteurs]) {
    try {
      fn(cache);
    } catch {
      /* écouteur fautif ignoré */
    }
  }
}

/** Charge les goûts enregistrés (une fois ; `force` relit le disque). Rend les goûts. */
export function chargerGouts({ force = false } = {}) {
  if (charge && !force) return Promise.resolve(cache);
  if (chargement && !force) return chargement;
  const gen = generation;
  chargement = loadGouts()
    .then((v) => {
      if (gen !== generation) return cache;
      cache = cleanGouts(v);
      charge = true;
      publier();
      return cache;
    })
    .catch(() => cache)
    .finally(() => {
      chargement = null;
    });
  return chargement;
}

/** fn(gouts) à chaque changement des goûts. Rend le désabonnement. */
export function ecouterGouts(fn) {
  if (typeof fn !== 'function') return () => {};
  ecouteurs.add(fn);
  return () => ecouteurs.delete(fn);
}

/** Oublie les goûts en mémoire (déconnexion, réinitialisation) : rien n'est écrit. */
export function oublierGouts() {
  generation++;
  cache = goutsVides();
  charge = false;
  publier();
}

/** Goûts courants (lecture immédiate, sans attendre le disque ; `await lireGouts()` marche aussi). */
export function lireGouts() {
  if (!charge) chargerGouts().catch(() => null);
  return cache;
}

// Modification : mémoire tout de suite, puis écriture du même changement sur la valeur relue du disque
// (aucune perte si deux écrans écrivent en même temps). Rend une promesse des goûts enregistrés.
function modifier(fn) {
  const gen = generation;
  try {
    cache = cleanGouts(fn(cache));
  } catch {
    return Promise.resolve(cache);
  }
  publier();
  const ecrire = () =>
    updateGouts((cur) => fn(cleanGouts(cur)))
      .then((r) => {
        if (gen !== generation) return cache;
        if (r && r.ok && r.value) {
          cache = cleanGouts(r.value);
          charge = true;
          publier();
        }
        return cache;
      })
      .catch(() => cache);
  // jamais d'écriture avant la lecture : la valeur relue du disque sert de base
  return charge ? ecrire() : chargerGouts().then(ecrire, ecrire);
}

/* ------------------------------ contexte courant ------------------------------ */
// Posé par MenusContext : { profile, fridge, fridgeDetails, favorites, cooked, history, ingredients,
// recipes (liste des recettes écrites à la main), recipeIndex (Map ou index { get }), plan }.
let contexte = {};

/** Contexte courant des menus (MenusContext) : sert de valeur par défaut aux fonctions ci-dessous. */
export function definirContexteGouts(ctx) {
  contexte = estObjet(ctx) ? ctx : {};
}

const ctxDe = (ctx) => (estObjet(ctx) ? { ...contexte, ...ctx } : contexte);

function recetteDe(id, ctx) {
  if (estObjet(id)) return id;
  const c = ctxDe(ctx);
  try {
    const idx = c.recipeIndex;
    if (idx && typeof idx.get === 'function') {
      const r = idx.get(id);
      if (r) return r;
    }
  } catch {
    /* index indisponible */
  }
  return arr(c.recipes).find((r) => estObjet(r) && r.id === id) || null;
}

function traitsDe(r) {
  if (!estObjet(r)) return null;
  try {
    const t = mealTraits(r);
    return { protein: t.protein, base: t.base, cuisine: cuisineOf(r) };
  } catch {
    return null;
  }
}

/* ---------------------------------- API ---------------------------------- */

/**
 * Note privée : noterRecette(id, 'aime' | 'bof' | 'pasAime' | null, personId?). null efface la note.
 * `personId` : note d'une personne du foyer (sinon note du foyer). Rend une promesse des goûts.
 */
export function noterRecette(id, note, personId = null) {
  const pid = estObjet(personId) ? personId.personId : personId;
  const traits = pid ? null : traitsDe(recetteDe(id));
  const now = Date.now();
  const rid = estObjet(id) ? id.id : id;
  return modifier((g) => avecNote(g, rid, note, { personId: pid || null, now, traits }));
}

/**
 * Refus : refuserRecette(id, { definitif = false, slot? }). Doux : pénalité qui s'efface en 6 semaines ;
 * définitif : jamais plus proposée (listeRefusDefinitifs, effacerRefus).
 */
export function refuserRecette(id, opts = {}) {
  const o = estObjet(opts) ? opts : {};
  const rid = estObjet(id) ? id.id : id;
  const now = Date.now();
  return modifier((g) =>
    avecRefus(g, rid, { definitif: o.definitif === true, slot: o.slot || null, now })
  );
}

/** Efface un refus (doux ou définitif). */
export function effacerRefus(id) {
  return modifier((g) => sansRefus(g, estObjet(id) ? id.id : id));
}

/**
 * Remet le refus d'une recette tel qu'il était (`avant` = entrée lue avant le refus, null = aucun refus) :
 * sert au bouton « Annuler » après un « Changer ».
 */
export function annulerRefus(id, avant = null) {
  const rid = estObjet(id) ? id.id : id;
  return modifier((g) =>
    estObjet(avant) && typeof rid === 'string' && rid
      ? { ...g, refus: { ...g.refus, [rid]: avant } }
      : sansRefus(g, rid)
  );
}

/** Recettes refusées définitivement, la plus récente d'abord : [{ id, u }]. */
export function listeRefusDefinitifs() {
  return refusDefinitifs(lireGouts());
}

/** Préférence d'ingrédient : preferenceIngredient(personId | null, ingrédient, 'adore'|'neutre'|'evite'|'jamais'). */
export function preferenceIngredient(personId, ingredient, niveau) {
  return modifier((g) => avecPreference(g, personId, ingredient, niveau));
}

/** Duel : le gagnant prend un peu, le perdant perd un peu (signaux faibles, repères compris). */
export function enregistrerDuel(gagnantId, perdantId) {
  const a = recetteDe(gagnantId);
  const b = recetteDe(perdantId);
  const g1 = estObjet(gagnantId) ? gagnantId.id : gagnantId;
  const p1 = estObjet(perdantId) ? perdantId.id : perdantId;
  const now = Date.now();
  return modifier((g) => avecDuel(g, g1, p1, { now, traitsG: traitsDe(a), traitsP: traitsDe(b) }));
}

/** Duel passé sans choix : la paire ne revient pas tout de suite. */
export function passerDuel(aId, bId) {
  return modifier((g) =>
    avecPaireVue(g, estObjet(aId) ? aId.id : aId, estObjet(bId) ? bId.id : bId)
  );
}

/** Semaine type : pose (ou efface avec null) les convives et/ou le verrou d'un moment (« 1-soir »). */
export function definirRecurrent(key, { convives, verrou } = {}) {
  return modifier((g) => avecRecurrent(g, key, { convives, verrou }));
}

/** Efface la semaine type d'un moment, ou toute (key null). type : 'convives' | 'verrous' | null. */
export function effacerRecurrent(key = null, type = null) {
  return modifier((g) => sansRecurrent(g, key, type));
}

/* ------------------------------------ duels ------------------------------------ */

/**
 * Choix pur d'une paire de duel parmi `recettes` : plats ni notés, ni refusés, paire jamais vue, de
 * préférence de protéines ou de cuisines différentes (pour apprendre le plus). null s'il en manque.
 */
export function choisirDuel(recettes, gouts, { rng = Math.random, exclure } = {}) {
  const g = cleanGouts(gouts);
  const ex = new Set(arr(exclure));
  const vus = new Set(g.vus);
  const libres = [];
  for (const r of arr(recettes)) {
    if (!estObjet(r) || typeof r.id !== 'string' || !r.id || ex.has(r.id)) continue;
    if (g.notes[r.id] || g.refus[r.id]) continue;
    if (r.course && r.course !== 'plat') continue;
    libres.push(r);
  }
  if (libres.length < 2) return null;
  const n = libres.length;
  const tirage = () => Math.floor(Math.min(0.999999, Math.max(0, Number(rng()) || 0)) * n);
  let repli = null;
  for (let essai = 0; essai < 40; essai++) {
    // deux plats toujours différents ; le décalage `essai` fait varier les paires même avec un hasard fixe
    const ia = (tirage() + essai) % n;
    const ib = (ia + 1 + ((tirage() + essai * 3) % (n - 1))) % n;
    const a = libres[ia];
    const b = libres[ib];
    const paire = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (vus.has(paire)) continue;
    const ta = traitsDe(a) || {};
    const tb = traitsDe(b) || {};
    if (ta.protein !== tb.protein || ta.cuisine !== tb.cuisine) return { a, b };
    if (!repli) repli = { a, b };
  }
  return repli;
}

/**
 * Prochain duel : { a, b } (recettes) ou null. ctx (facultatif, sinon le contexte courant) :
 * { recipes | recettes (liste), profile, ingredients, exclure, rng }. Seules les recettes admises par le
 * profil (régimes, allergies, exclusions) sont proposées.
 */
export function duelSuivant(ctx) {
  try {
    const c = ctxDe(ctx);
    const liste = arr(c.recettes).length ? arr(c.recettes) : arr(c.recipes);
    const admises = c.profile
      ? liste.filter((r) => {
          try {
            return rejectReason(r, c.ingredients || {}, c.profile) === null;
          } catch {
            return false;
          }
        })
      : liste;
    return choisirDuel(admises, lireGouts(), {
      rng: typeof c.rng === 'function' ? c.rng : Math.random,
      exclure: c.exclure,
    });
  } catch {
    return null;
  }
}

/* ------------------------------ raisons d'un repas ------------------------------ */

// Textes : clé i18n (menus.raisons.<type>) et texte français de secours. `count` (rapide) : t(key, { count })
// choisit la forme plurielle ; `n` (frigo) : nombre d'aliments déjà là utilisés, pour information.
const TEXTES = {
  frigo: ['menus.raisons.frigo', 'Utilise ce que vous avez'],
  frigoUrgent: ['menus.raisons.frigoUrgent', 'Anti-gaspi : à finir bientôt'],
  aime: ['menus.raisons.aime', 'Vous aimez ce plat'],
  aimeTraits: ['menus.raisons.aimeTraits', 'Dans vos goûts'],
  favori: ['menus.raisons.favori', 'Dans vos favoris'],
  budget: ['menus.raisons.budget', 'Petit prix'],
  saison: ['menus.raisons.saison', 'De saison'],
  rapide: ['menus.raisons.rapide', 'Prêt en {{count}} min'],
  proteines: ['menus.raisons.proteines', 'Riche en protéines'],
  nouveau: ['menus.raisons.nouveau', 'À découvrir'],
  restes: ['menus.raisons.restes', 'Fait aussi le repas suivant'],
};
const raison = (type, variante, extra) => {
  const [key, label] = TEXTES[variante || type];
  return { type, key, label, ...(extra || {}) };
};

/**
 * Pourquoi ce repas a été choisi : 1 ou 2 raisons [{ type, key, label, count? }] (type parmi frigo, aime,
 * favori, budget, saison, rapide, proteines, nouveau, restes ; key = clé de traduction, label = texte
 * français de secours, count = minutes à insérer, n = aliments du frigo utilisés). ctx (facultatif, complété par le contexte courant) :
 * { meal, plan, profile, fridge, fridgeDetails, favorites, cooked, history, ingredients, gouts, now, max }.
 */
export function raisonsRepas(recipe, ctx) {
  try {
    const c = ctxDe(ctx);
    const r = estObjet(recipe) ? recipe : recetteDe(recipe, c);
    if (!estObjet(r) || !r.id) return [];
    const g = c.gouts ? cleanGouts(c.gouts) : lireGouts();
    const now = estNombre(c.now) ? c.now : Date.now();
    const p = estObjet(c.profile) ? c.profile : {};
    const meal = estObjet(c.meal) ? c.meal : null;
    const max = c.max > 0 ? Math.floor(c.max) : 2;
    const tags = arr(r.tags);
    const cand = []; // [priorité, raison]

    // frigo : aliments déjà là utilisés (urgents d'abord)
    const stock = lireStock(arr(c.fridge).length ? c.fridge : arr(p.fridge), c.fridgeDetails, now);
    if (stock.cles.length) {
      const t = testeurFrigo(stock.cles);
      const urgents = [...stock.jours].filter(([, j]) => j <= 3).map(([k]) => k);
      const tu = urgents.length ? testeurFrigo(urgents) : null;
      let n = 0;
      let urgent = false;
      for (const it of arr(r.ingredients)) {
        if (!estObjet(it) || it.optional || typeof it.key !== 'string') continue;
        if (!t.has(it.key)) continue;
        n++;
        if (tu && tu.has(it.key)) urgent = true;
      }
      if (urgent) cand.push([100, raison('frigo', 'frigoUrgent', { n })]);
      else if (n) cand.push([60 + n * 5, raison('frigo', null, { n })]);
    }
    // goûts : note, duels, repères aimés
    const note = g.notes[r.id];
    if (note && note.n === 'aime') cand.push([90, raison('aime')]);
    else {
      const d = g.duels[r.id];
      let t = 0;
      const tr = traitsDe(r);
      for (const k of traitCles(tr)) t += g.traits[k] || 0;
      if ((d && d.g - d.p >= 2) || t >= 3) cand.push([50, raison('aime', 'aimeTraits')]);
    }
    if (arr(c.favorites).includes(r.id)) cand.push([85, raison('favori')]);
    // restes : ce plat fait aussi le repas suivant
    if (meal && c.plan && arr(c.plan.meals).some((m) => estObjet(m) && m.leftoverOf === meal.key))
      cand.push([55, raison('restes')]);
    // budget : petit prix par personne, ou plat économique quand un budget ou « moins cher » est choisi
    const objectifs = arr(p.objectives);
    const veutBudget = !!p.budget || objectifs.includes('moins-cher');
    let parPers = null;
    try {
      parPers = estimateRecipeCost(r, c.ingredients || {}, r.servings || 4, {
        pantry: arr(p.pantry),
      }).perPerson;
    } catch {
      parPers = null;
    }
    if (estNombre(parPers) && parPers > 0 && parPers <= 2.5)
      cand.push([veutBudget ? 70 : 40, raison('budget')]);
    else if (veutBudget && tags.includes('economique')) cand.push([45, raison('budget')]);
    // rapide
    const tm = Number(r.timeMin);
    const semaine = meal ? meal.day <= 4 : true;
    if (Number.isFinite(tm) && tm > 0 && (tm <= 20 || (semaine && tm <= 30)))
      cand.push([tm <= 20 ? 48 : 35, raison('rapide', null, { count: Math.round(tm) })]);
    // protéines : objectif qui en demande, ou plat très protéiné
    const prot = Number(r.protein) || 0;
    const veutProt =
      objectifs.includes('plus-proteines') ||
      arr(p.members).some((m) => estObjet(m) && ['perdre', 'muscler', 'prendre'].includes(m.goal));
    if (prot >= (veutProt ? 28 : 38)) cand.push([veutProt ? 65 : 30, raison('proteines')]);
    // saison
    const mois = estNombre(p.month) ? p.month : new Date(now).getMonth();
    const saison = seasonOf(mois);
    if (saison && tags.includes(saison))
      cand.push([objectifs.includes('equilibre-saison') ? 52 : 32, raison('saison')]);
    // nouveau : jamais cuisiné ni vu ces dernières semaines
    const cooked = estObjet(c.cooked) ? c.cooked : {};
    const vu = arr(c.history).some(
      (h) => estObjet(h) && arr(h.meals).some((m) => estObjet(m) && m.recipeId === r.id)
    );
    if (!cooked[r.id] && !vu && !note)
      cand.push([objectifs.includes('decouvrir') ? 58 : 20, raison('nouveau')]);

    cand.sort((a, b) => b[0] - a[0]);
    const out = [];
    for (const [, x] of cand) {
      if (out.length >= max) break;
      if (!out.some((o) => o.type === x.type)) out.push(x);
    }
    return out;
  } catch {
    return [];
  }
}
