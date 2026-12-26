// Goûts du foyer (personnalisation des menus) : forme stockée, nettoyage tolérant, modifications pures et
// signaux de classement lus par le générateur (planner.js). Aucune dépendance au stockage : tout ici est pur,
// déterministe et testable. Jamais d'exception sur une donnée ancienne, partielle ou invalide.
//
// Forme (MENUS_GOUTS, version GOUTS_VERSION) :
// {
//   v: 1,
//   notes:   { <recette>: { n?: 'aime'|'bof'|'pasAime', u, p?: { <personne>: { n, u } } } },
//   refus:   { <recette>: { u, c, def?: true, slots?: ['midi'|'soir'|'matin'] } },
//   ingredients: { <'_' = foyer | personne>: { <ingrédient>: 'adore'|'evite'|'jamais' } },
//   duels:   { <recette>: { g, p, u } },
//   traits:  { <'p:volaille' | 'c:italienne' | 'b:pates'>: nombre (-TRAIT_MAX à TRAIT_MAX) },
//   vus:     ['<a>|<b>', ...] paires de duel déjà proposées (les plus récentes à la fin),
//   semaine: { convives: { '<jour>-<créneau>': { eaters } | { heads } },
//              verrous:  { '<jour>-<créneau>': { recipeId, manual?, okFor? } | { free: true } } },
// }
import { arr, estObjet, estNombre, parseMealKey } from './util';
import { testeurFrigo } from './dejaChezVous';

export const GOUTS_VERSION = 1;
export const NOTES = ['aime', 'bof', 'pasAime'];
export const NIVEAUX = ['adore', 'neutre', 'evite', 'jamais'];
/** Clé des préférences d'ingrédients de tout le foyer (sans personne). */
export const FOYER = '_';
/** Durée d'un refus doux : sa pénalité décroît jusqu'à zéro en REFUS_JOURS jours. */
export const REFUS_JOURS = 42;
export const TRAIT_MAX = 10;
const JOUR_MS = 86400000;
const NOTES_MAX = 3000;
const REFUS_MAX = 2000;
const DUELS_MAX = 2000;
const VUS_MAX = 300;
const ING_MAX = 300;
const INTERDITES = new Set(['__proto__', 'constructor', 'prototype']);
const SLOTS = ['matin', 'midi', 'soir'];

const idOk = (id) => typeof id === 'string' && !!id && id.length <= 200 && !INTERDITES.has(id);
const tempsOk = (u) => (estNombre(u) && u > 0 ? Math.floor(u) : 0);
const entier = (x, max = 1e6) => {
  const n = Math.floor(Number(x));
  return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0;
};

export function goutsVides() {
  return {
    v: GOUTS_VERSION,
    notes: {},
    refus: {},
    ingredients: {},
    duels: {},
    traits: {},
    vus: [],
    semaine: { convives: {}, verrous: {} },
  };
}

// Garde les `max` entrées les plus récentes (champ u) d'une table.
function plafonner(table, max) {
  const cles = Object.keys(table);
  if (cles.length <= max) return table;
  cles.sort((a, b) => (table[b].u || 0) - (table[a].u || 0));
  const out = {};
  for (const k of cles.slice(0, max)) out[k] = table[k];
  return out;
}

function cleanNote(e) {
  if (typeof e === 'string') return NOTES.includes(e) ? { n: e, u: 0 } : null; // ancienne forme courte
  if (!estObjet(e)) return null;
  const out = {};
  if (NOTES.includes(e.n)) out.n = e.n;
  out.u = tempsOk(e.u);
  if (estObjet(e.p)) {
    const p = {};
    for (const [pid, x] of Object.entries(e.p)) {
      if (!idOk(pid)) continue;
      const n = typeof x === 'string' ? x : estObjet(x) ? x.n : null;
      if (NOTES.includes(n)) p[pid] = { n, u: estObjet(x) ? tempsOk(x.u) : 0 };
    }
    if (Object.keys(p).length) out.p = p;
  }
  return out.n || out.p ? out : null;
}

function cleanRefus(e) {
  if (!estObjet(e)) return null;
  const out = { u: tempsOk(e.u), c: Math.max(1, entier(e.c, 99)) };
  if (e.def === true) out.def = true;
  const slots = arr(e.slots).filter((s, i, a) => SLOTS.includes(s) && a.indexOf(s) === i);
  if (slots.length) out.slots = slots;
  return out;
}

function cleanSpec(s) {
  if (!estObjet(s)) return null;
  if (Array.isArray(s.eaters)) {
    const ids = s.eaters.filter((x, i, a) => idOk(x) && a.indexOf(x) === i).slice(0, 40);
    return ids.length ? { eaters: ids } : null;
  }
  const h = Math.round(Number(s.heads));
  return Number.isFinite(h) && h >= 1 && h <= 24 ? { heads: h } : null;
}

function cleanVerrou(s) {
  if (!estObjet(s)) return null;
  if (s.free === true) return { free: true };
  if (!idOk(s.recipeId)) return null;
  const out = { recipeId: s.recipeId };
  if (s.manual === true) out.manual = true;
  if (s.manual === true && typeof s.okFor === 'string') out.okFor = s.okFor.slice(0, 400);
  return out;
}

const cleMoment = (k) => typeof k === 'string' && !!parseMealKey(k);

/** Goûts assainis : toute donnée inconnue ou invalide est ignorée, jamais d'exception. */
export function cleanGouts(v) {
  const out = goutsVides();
  if (!estObjet(v)) return out;
  try {
    if (estObjet(v.notes))
      for (const [id, e] of Object.entries(v.notes)) {
        const c = idOk(id) ? cleanNote(e) : null;
        if (c) out.notes[id] = c;
      }
    out.notes = plafonner(out.notes, NOTES_MAX);
    if (estObjet(v.refus))
      for (const [id, e] of Object.entries(v.refus)) {
        const c = idOk(id) ? cleanRefus(e) : null;
        if (c) out.refus[id] = c;
      }
    out.refus = plafonner(out.refus, REFUS_MAX);
    if (estObjet(v.ingredients))
      for (const [qui, table] of Object.entries(v.ingredients)) {
        if (!idOk(qui) || !estObjet(table)) continue;
        const t = {};
        let n = 0;
        for (const [ing, niv] of Object.entries(table)) {
          if (n >= ING_MAX) break;
          if (!idOk(ing) || !NIVEAUX.includes(niv) || niv === 'neutre') continue;
          t[ing] = niv;
          n++;
        }
        if (n) out.ingredients[qui] = t;
      }
    if (estObjet(v.duels))
      for (const [id, e] of Object.entries(v.duels)) {
        if (!idOk(id) || !estObjet(e)) continue;
        const g = entier(e.g, 999);
        const p = entier(e.p, 999);
        if (g || p) out.duels[id] = { g, p, u: tempsOk(e.u) };
      }
    out.duels = plafonner(out.duels, DUELS_MAX);
    if (estObjet(v.traits))
      for (const [k, x] of Object.entries(v.traits)) {
        const n = Number(x);
        if (!idOk(k) || !/^[pcb]:/.test(k) || !Number.isFinite(n) || n === 0) continue;
        out.traits[k] = Math.max(-TRAIT_MAX, Math.min(TRAIT_MAX, Math.round(n * 10) / 10));
      }
    out.vus = arr(v.vus)
      .filter((x) => typeof x === 'string' && x.includes('|') && x.length <= 400)
      .slice(-VUS_MAX);
    const sem = estObjet(v.semaine) ? v.semaine : {};
    if (estObjet(sem.convives))
      for (const [k, s] of Object.entries(sem.convives)) {
        const c = cleMoment(k) ? cleanSpec(s) : null;
        if (c) out.semaine.convives[k] = c;
      }
    if (estObjet(sem.verrous))
      for (const [k, s] of Object.entries(sem.verrous)) {
        const c = cleMoment(k) ? cleanVerrou(s) : null;
        if (c) out.semaine.verrous[k] = c;
      }
  } catch {
    return goutsVides();
  }
  return out;
}

/* ------------------------------ modifications pures ------------------------------ */
// Chaque fonction rend de nouveaux goûts (l'entrée n'est jamais modifiée). Entrée invalide : goûts inchangés.

// Repères d'un plat pour les signaux faibles (protéine, cuisine, base féculente).
const traitCles = (t) =>
  estObjet(t)
    ? [
        t.protein && `p:${t.protein}`,
        t.cuisine && `c:${t.cuisine}`,
        t.base && `b:${t.base}`,
      ].filter(Boolean)
    : [];

function ajouterTraits(traits, t, delta) {
  const out = { ...traits };
  for (const k of traitCles(t)) {
    const n = Math.max(-TRAIT_MAX, Math.min(TRAIT_MAX, (out[k] || 0) + delta));
    if (n === 0) delete out[k];
    else out[k] = Math.round(n * 10) / 10;
  }
  return out;
}

/**
 * Note privée d'une recette : 'aime' | 'bof' | 'pasAime', ou null pour l'effacer. `personId` : note d'une
 * personne du foyer (un enfant qui n'aime pas), sinon note du foyer. `traits` (facultatif) : repères du plat,
 * qui apprennent un peu les goûts (protéine, cuisine, base).
 */
export function avecNote(
  gouts,
  id,
  note,
  { personId = null, now = Date.now(), traits = null } = {}
) {
  const g = cleanGouts(gouts);
  if (!idOk(id)) return g;
  const n = NOTES.includes(note) ? note : null;
  const cur = g.notes[id] ? { ...g.notes[id] } : { u: 0 };
  const avant = personId ? null : cur.n || null;
  if (personId) {
    if (!idOk(personId)) return g;
    const p = { ...(cur.p || {}) };
    if (n) p[personId] = { n, u: now };
    else delete p[personId];
    if (Object.keys(p).length) cur.p = p;
    else delete cur.p;
  } else if (n) cur.n = n;
  else delete cur.n;
  cur.u = now;
  const notes = { ...g.notes };
  if (cur.n || cur.p) notes[id] = cur;
  else delete notes[id];
  let tr = g.traits;
  if (!personId && traits) {
    const poids = (x) => (x === 'aime' ? 1 : x === 'pasAime' ? -1 : 0);
    const delta = poids(n) - poids(avant);
    if (delta) tr = ajouterTraits(tr, traits, delta);
  }
  return { ...g, notes: plafonner(notes, NOTES_MAX), traits: tr };
}

/**
 * Refus d'une recette. Doux (par défaut) : pénalité qui décroît sur REFUS_JOURS jours, plus forte s'il se
 * répète et dans le même créneau (`slot`). `definitif` : jamais plus proposée (liste gérable).
 */
export function avecRefus(gouts, id, { definitif = false, slot = null, now = Date.now() } = {}) {
  const g = cleanGouts(gouts);
  if (!idOk(id)) return g;
  const cur = g.refus[id];
  const encore = cur && !cur.def && now - cur.u < REFUS_JOURS * JOUR_MS;
  const e = { u: now, c: encore ? Math.min(99, cur.c + 1) : 1 };
  if (definitif || (cur && cur.def)) e.def = true;
  const slots = new Set(encore && cur.slots ? cur.slots : []);
  if (SLOTS.includes(slot)) slots.add(slot);
  if (slots.size) e.slots = [...slots];
  return { ...g, refus: plafonner({ ...g.refus, [id]: e }, REFUS_MAX) };
}

/** Efface le refus (doux ou définitif) d'une recette. */
export function sansRefus(gouts, id) {
  const g = cleanGouts(gouts);
  if (!g.refus[id]) return g;
  const refus = { ...g.refus };
  delete refus[id];
  return { ...g, refus };
}

/** Préférence d'ingrédient d'une personne (ou du foyer si personId vaut null) : adore | neutre | evite | jamais. */
export function avecPreference(gouts, personId, ingredient, niveau) {
  const g = cleanGouts(gouts);
  const qui = personId === null || personId === undefined || personId === '' ? FOYER : personId;
  if (!idOk(qui) || !idOk(ingredient) || !NIVEAUX.includes(niveau)) return g;
  const t = { ...(g.ingredients[qui] || {}) };
  if (niveau === 'neutre') delete t[ingredient];
  else t[ingredient] = niveau;
  const ingredients = { ...g.ingredients };
  if (Object.keys(t).length) ingredients[qui] = t;
  else delete ingredients[qui];
  return { ...g, ingredients };
}

const clePaire = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Résultat d'un duel « lequel vous tente le plus ? » : signaux faibles sur les deux plats et leurs repères. */
export function avecDuel(gouts, gagnantId, perdantId, { now = Date.now(), traitsG, traitsP } = {}) {
  const g = cleanGouts(gouts);
  if (!idOk(gagnantId) || !idOk(perdantId) || gagnantId === perdantId) return g;
  const duels = { ...g.duels };
  const a = duels[gagnantId] || { g: 0, p: 0 };
  const b = duels[perdantId] || { g: 0, p: 0 };
  duels[gagnantId] = { g: Math.min(999, a.g + 1), p: a.p, u: now };
  duels[perdantId] = { g: b.g, p: Math.min(999, b.p + 1), u: now };
  let traits = g.traits;
  if (traitsG) traits = ajouterTraits(traits, traitsG, 0.5);
  if (traitsP) traits = ajouterTraits(traits, traitsP, -0.5);
  const paire = clePaire(gagnantId, perdantId);
  const vus = [...g.vus.filter((x) => x !== paire), paire].slice(-VUS_MAX);
  return { ...g, duels: plafonner(duels, DUELS_MAX), traits, vus };
}

/** Paire de duel passée sans choix : notée vue (elle ne revient pas tout de suite), rien d'autre. */
export function avecPaireVue(gouts, aId, bId) {
  const g = cleanGouts(gouts);
  if (!idOk(aId) || !idOk(bId) || aId === bId) return g;
  const paire = clePaire(aId, bId);
  return { ...g, vus: [...g.vus.filter((x) => x !== paire), paire].slice(-VUS_MAX) };
}

/**
 * Préférence de la semaine type pour un moment (« mardi soir ») : `convives` ({ eaters } | { heads } | null)
 * et/ou `verrou` ({ recipeId } | { free: true } | null). null efface, undefined laisse tel quel.
 */
export function avecRecurrent(gouts, key, { convives, verrou } = {}) {
  const g = cleanGouts(gouts);
  if (!cleMoment(key)) return g;
  const sem = { convives: { ...g.semaine.convives }, verrous: { ...g.semaine.verrous } };
  if (convives !== undefined) {
    const c = cleanSpec(convives);
    if (c) sem.convives[key] = c;
    else delete sem.convives[key];
  }
  if (verrou !== undefined) {
    const c = cleanVerrou(verrou);
    if (c) sem.verrous[key] = c;
    else delete sem.verrous[key];
  }
  return { ...g, semaine: sem };
}

/** Efface les préférences de la semaine type : d'un moment (key), ou toutes (key null). type : 'convives' | 'verrous' | null (les deux). */
export function sansRecurrent(gouts, key = null, type = null) {
  const g = cleanGouts(gouts);
  const sem = { convives: { ...g.semaine.convives }, verrous: { ...g.semaine.verrous } };
  for (const t of ['convives', 'verrous']) {
    if (type && type !== t) continue;
    if (key === null || key === undefined) sem[t] = {};
    else delete sem[t][key];
  }
  return { ...g, semaine: sem };
}

/** Recettes refusées définitivement, la plus récente d'abord : [{ id, u }]. */
export function refusDefinitifs(gouts) {
  const g = cleanGouts(gouts);
  return Object.entries(g.refus)
    .filter(([, e]) => e.def)
    .map(([id, e]) => ({ id, u: e.u }))
    .sort((a, b) => b.u - a.u || (a.id < b.id ? -1 : 1));
}

/* ------------------------------ historique et stock ------------------------------ */

const isoMs = (iso) => {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const t = new Date(y, m - 1, d).getTime();
  return Number.isFinite(t) ? t : null;
};

/**
 * Recettes des semaines passées : { <recette>: semaines écoulées (1 = la semaine d'avant) }, sur `semaines`
 * semaines (3 par défaut). `weekStart` : lundi de la semaine composée (sinon, la date `now`). Les restes ne
 * comptent pas à part. Historique illisible : {}.
 */
export function recentsDepuisHistorique(
  history,
  weekStart,
  { now = Date.now(), semaines = 3 } = {}
) {
  const out = {};
  const ref = isoMs(weekStart) || now;
  for (const h of arr(history)) {
    if (!estObjet(h) || !Array.isArray(h.meals)) continue;
    const t = isoMs(h.weekStart) || (estNombre(h.savedAt) ? h.savedAt : null);
    if (t === null) continue;
    const sem = Math.round((ref - t) / (7 * JOUR_MS));
    if (sem < 1 || sem > semaines) continue;
    for (const m of h.meals) {
      if (!estObjet(m) || !idOk(m.recipeId) || m.free || m.leftoverOf) continue;
      if (!out[m.recipeId] || out[m.recipeId] > sem) out[m.recipeId] = sem;
    }
  }
  return out;
}

// Date de péremption lue dans plusieurs écritures possibles : 'AAAA-MM-JJ', ISO complet ou millisecondes.
function dateDe(x) {
  if (estNombre(x) && x > 0) return x;
  if (typeof x === 'string') {
    const t = isoMs(x);
    if (t !== null) return t;
    const p = Date.parse(x);
    return Number.isFinite(p) ? p : null;
  }
  return null;
}
const champ = (o, noms) => {
  for (const n of noms) if (o[n] !== undefined && o[n] !== null && o[n] !== '') return o[n];
  return undefined;
};
const NOMS_CLE = ['key', 'cle', 'id'];
const NOMS_QTE = ['qty', 'quantite', 'qte', 'amount'];
const NOMS_UNITE = ['unit', 'unite'];
const NOMS_DATE = ['expires', 'peremption', 'dlc', 'expiry', 'expiresAt', 'date'];

/** Détail d'un aliment du frigo assaini : { qty?, unit?, expires? ('AAAA-MM-JJ' ou ms) } ou null. */
export function cleanDetailStock(d) {
  if (!estObjet(d)) return null;
  const out = {};
  const q = Number(champ(d, NOMS_QTE));
  if (Number.isFinite(q) && q > 0) out.qty = Math.round(q * 1000) / 1000;
  const u = champ(d, NOMS_UNITE);
  if (typeof u === 'string' && u && u.length <= 20) out.unit = u;
  const e = champ(d, NOMS_DATE);
  if (dateDe(e) !== null) out.expires = typeof e === 'string' ? e.slice(0, 30) : e;
  return Object.keys(out).length ? out : null;
}

/**
 * Frigo lu pour le générateur : liste de clés (ancienne forme) ou d'objets { key, qty?, unit?, expires? },
 * plus une table facultative de détails { <clé>: { qty, unit, expires } }. Rend
 * { cles, sansQuantite, jours: Map(clé -> jours avant péremption), quantites: Map(clé -> { qty, unit? }) }.
 * Un aliment périmé (date passée) est
 * écarté : jamais proposé ni retiré du budget. Rien n'est modifié.
 */
export function lireStock(fridge, details, now = Date.now()) {
  const cles = [];
  const det = new Map();
  const table = estObjet(details) ? details : {};
  for (const it of arr(fridge)) {
    let k = null;
    let d = null;
    if (typeof it === 'string') k = it;
    else if (estObjet(it)) {
      const c = champ(it, NOMS_CLE);
      if (typeof c === 'string') k = c;
      d = cleanDetailStock(it);
    }
    if (!k || cles.includes(k) || INTERDITES.has(k)) continue;
    cles.push(k);
    const d2 = Object.prototype.hasOwnProperty.call(table, k) ? cleanDetailStock(table[k]) : null;
    const tout = d || d2 ? { ...(d2 || {}), ...(d || {}) } : null;
    if (tout) det.set(k, tout);
  }
  const debut = new Date(now);
  const aujourdhui = new Date(debut.getFullYear(), debut.getMonth(), debut.getDate()).getTime();
  const gardees = [];
  const sansQuantite = [];
  const jours = new Map();
  const quantites = new Map();
  for (const k of cles) {
    const d = det.get(k);
    const t = d && d.expires !== undefined ? dateDe(d.expires) : null;
    if (t !== null) {
      const j = Math.floor((t - aujourdhui) / JOUR_MS);
      if (j < 0) continue; // périmé : écarté
      jours.set(k, j);
    }
    gardees.push(k);
    if (!d || !d.qty) sansQuantite.push(k);
    else quantites.set(k, d.unit ? { qty: d.qty, unit: d.unit } : { qty: d.qty });
  }
  return { cles: gardees, sansQuantite, jours, quantites };
}

/* ------------------------------ signaux de classement ------------------------------ */

// Poids (points du score du générateur : un repas de plus de la même base vaut 50, le hasard 0 à 6).
export const POIDS = {
  favori: 14,
  aime: 18,
  bof: -8,
  pasAime: -45,
  personneAime: 6,
  personnePasAime: -22,
  personneMax: 50,
  cuisineeParFois: 2,
  cuisineeMax: 10,
  recent: [0, -24, -14, -6], // semaines écoulées 1, 2, 3
  cuisineeRecemment: -10, // cuisinée il y a moins de 10 jours
  refus: -40,
  refusMax: -60, // plafond même après plusieurs « Changer » du même plat
  refusAutreCreneau: 0.5,
  evite: -12,
  adore: 20,
  adoreFois: 3, // plats par semaine où un même aliment adoré rapporte
  ingMax: 2,
  duel: 3,
  duelMax: 9,
  traitMax: 8,
};

// Testeur d'ingrédients d'une préférence : même clé, même aliment écrit autrement ou clé plus précise
// (« porc » couvre « porc-echine »).
// Testeurs gardés d'une génération à l'autre par liste d'ingrédients (fonctions pures : même liste, mêmes
// réponses) : les noms des ingrédients ne sont reconnus qu'une fois, pas à chaque plan.
const testeursIng = new Map();
const TESTEURS_MAX = 64;
function testeurIng(liste) {
  if (!liste.length) return null;
  const cle = liste.join('\u0001');
  const deja = testeursIng.get(cle);
  if (deja) return deja;
  const t = testeurFrigo(liste);
  const memo = new Map();
  const test = (k) => {
    let v = memo.get(k);
    if (v === undefined) {
      v = t.has(k) || liste.some((x) => k.startsWith(`${x}-`));
      memo.set(k, v);
    }
    return v;
  };
  if (testeursIng.size >= TESTEURS_MAX) testeursIng.delete(testeursIng.keys().next().value);
  testeursIng.set(cle, test);
  return test;
}

function testeursDe(table) {
  const par = { adore: [], evite: [], jamais: [] };
  for (const [ing, niv] of Object.entries(estObjet(table) ? table : {}))
    if (par[niv]) par[niv].push(ing);
  return {
    adore: testeurIng(par.adore),
    evite: testeurIng(par.evite),
    jamais: testeurIng(par.jamais),
  };
}

/**
 * Scoreur de personnalisation pour le générateur. perso = { gouts, favorites, cooked, recents, now } (tout
 * facultatif). opts : { members: [ids du foyer], traitsOf(recette) }. Rend null quand rien n'est à
 * personnaliser (coût nul pour le générateur), sinon :
 *   exclu(r, eaters) : refus définitif, ou ingrédient « jamais » du foyer ou d'une personne qui mange ;
 *   score(r, eaters, slot) : points (favori, aimé, souvent cuisiné, récent, refus doux, évite/adore, duels).
 * `eaters` : ids des personnes qui mangent ce repas (null = tout le foyer).
 */
export function creerScoreurPerso(perso, opts = {}) {
  if (!estObjet(perso)) return null;
  const g = cleanGouts(perso.gouts);
  const now = estNombre(perso.now) ? perso.now : Date.now();
  const fav = new Set(arr(perso.favorites).filter(idOk));
  const cooked = estObjet(perso.cooked) ? perso.cooked : {};
  const recents = estObjet(perso.recents) ? perso.recents : {};
  const members = arr(opts.members).filter(idOk);
  const traitsOf = typeof opts.traitsOf === 'function' ? opts.traitsOf : null;
  const foyer = testeursDe(g.ingredients[FOYER]);
  const parPersonne = new Map();
  for (const id of members)
    if (g.ingredients[id]) parPersonne.set(id, testeursDe(g.ingredients[id]));
  const definitifs = new Set();
  for (const [id, e] of Object.entries(g.refus)) if (e.def) definitifs.add(id);
  const aTraits = Object.keys(g.traits).length > 0;
  const rien =
    !fav.size &&
    !Object.keys(cooked).length &&
    !Object.keys(recents).length &&
    !Object.keys(g.notes).length &&
    !Object.keys(g.refus).length &&
    !Object.keys(g.duels).length &&
    !aTraits &&
    !Object.keys(g.ingredients).length;
  if (rien) return null;
  const aJamais = !!foyer.jamais || [...parPersonne.values()].some((t) => !!t.jamais);
  const aIng = !!(foyer.adore || foyer.evite || foyer.jamais) || parPersonne.size > 0;

  // Ingrédients (hors facultatifs) d'une recette, une fois par recette.
  const clesDe = new Map();
  const cles = (r) => {
    let l = clesDe.get(r.id);
    if (!l) {
      l = [];
      for (const it of arr(r.ingredients))
        if (estObjet(it) && !it.optional && typeof it.key === 'string' && it.key) l.push(it.key);
      clesDe.set(r.id, l);
    }
    return l;
  };
  const touche = (r, test) => {
    if (!test) return 0;
    let n = 0;
    for (const k of cles(r)) if (test(k)) n++;
    return n;
  };
  const qui = (eaters) => (Array.isArray(eaters) && eaters.length ? eaters : members);

  // Mémos par liste de mangeurs (même tableau = même mémo) puis par recette : aucune clé texte à bâtir
  // pour chaque plat essayé (appelé des milliers de fois par plan).
  const memoExclu = new WeakMap();
  const memoDe = (store, ids, slot) => {
    let parSlot = store.get(ids);
    if (!parSlot) {
      parSlot = new Map();
      store.set(ids, parSlot);
    }
    let m = parSlot.get(slot);
    if (!m) {
      m = new Map();
      parSlot.set(slot, m);
    }
    return m;
  };
  const exclu = (r, eaters) => {
    if (!estObjet(r) || !r.id) return false;
    if (definitifs.has(r.id)) return true;
    if (!aJamais) return false;
    const ids = qui(eaters);
    const memo = memoDe(memoExclu, ids, '');
    const k = r.id;
    let v = memo.get(k);
    if (v === undefined) {
      v = touche(r, foyer.jamais) > 0;
      for (const id of ids) {
        if (v) break;
        const t = parPersonne.get(id);
        if (t && t.jamais && touche(r, t.jamais) > 0) v = true;
      }
      memo.set(k, v);
    }
    return v;
  };

  // Part du score qui ne dépend pas du créneau, gardée par mangeurs puis par recette : seul le refus doux
  // dépend du créneau. Les termes sont ensuite additionnés dans le même ordre (même résultat au bit près).
  const memoParts = new WeakMap();
  const parts = (r, ids) => {
    let parR = memoParts.get(ids);
    if (!parR) memoParts.set(ids, (parR = new Map()));
    let e = parR.get(r.id);
    if (e) return e;
    let sc = 0;
    const id = r.id;
    if (fav.has(id)) sc += POIDS.favori;
    const note = g.notes[id];
    if (note) {
      if (note.n) sc += POIDS[note.n] || 0;
      if (note.p) {
        let pp = 0;
        for (const pid of ids) {
          const x = note.p[pid];
          if (!x) continue;
          if (x.n === 'pasAime') pp += POIDS.personnePasAime;
          else if (x.n === 'aime') pp += POIDS.personneAime;
          else if (x.n === 'bof') pp += POIDS.personnePasAime / 4;
        }
        sc += Math.max(-POIDS.personneMax, Math.min(POIDS.personneMax / 2, pp));
      }
    }
    const c = cooked[id];
    if (estObjet(c)) {
      const n = Math.max(0, Math.floor(Number(c.count) || 0));
      sc += Math.min(POIDS.cuisineeMax, n * POIDS.cuisineeParFois);
      const last = Number(c.last) || 0;
      if (last > 0 && now - last < 10 * JOUR_MS) sc += POIDS.cuisineeRecemment;
    }
    const sem = recents[id];
    if (estNombre(sem) && POIDS.recent[sem] !== undefined) sc += POIDS.recent[sem];
    // refus doux : pénalité pleine (le créneau en garde la moitié plus bas)
    let rp = 0;
    let rs = null;
    const rf = g.refus[id];
    if (rf && !rf.def) {
      const age = (now - rf.u) / JOUR_MS;
      const reste = Math.max(0, 1 - age / REFUS_JOURS);
      if (reste > 0) {
        rp = Math.max(POIDS.refusMax, POIDS.refus * Math.min(rf.c, 3) * 0.75 - 10) * reste;
        rs = rf.slots && rf.slots.length ? rf.slots : null;
      }
    }
    let ev = 0;
    let ad = 0;
    if (aIng) {
      let nev = touche(r, foyer.evite);
      let nad = touche(r, foyer.adore);
      for (const pid of ids) {
        const t = parPersonne.get(pid);
        if (!t) continue;
        nev += touche(r, t.evite);
        nad += touche(r, t.adore);
      }
      ev = Math.min(nev, POIDS.ingMax * Math.max(1, ids.length)) * POIDS.evite;
      ad = Math.min(nad, POIDS.ingMax) * POIDS.adore;
    }
    let du = 0;
    const d = g.duels[id];
    if (d) du = Math.max(-POIDS.duelMax, Math.min(POIDS.duelMax, (d.g - d.p) * POIDS.duel));
    let tr = 0;
    if (aTraits && traitsOf) {
      let t = 0;
      try {
        for (const tk of traitCles(traitsOf(r))) t += g.traits[tk] || 0;
      } catch {
        t = 0;
      }
      tr = Math.max(-POIDS.traitMax, Math.min(POIDS.traitMax, t));
    }
    e = { sc, rp, rs, ev, ad, du, tr };
    parR.set(id, e);
    return e;
  };

  const memoScore = new WeakMap();
  const score = (r, eaters, slot) => {
    if (!estObjet(r) || !r.id) return 0;
    const ids = qui(eaters);
    const memo = memoDe(memoScore, ids, slot || '');
    const k = r.id;
    const hit = memo.get(k);
    if (hit !== undefined) return hit;
    const e = parts(r, ids);
    let sc = e.sc;
    if (e.rp) {
      let p = e.rp;
      // refusé dans un autre créneau seulement : moitié de la pénalité
      if (slot && e.rs && !e.rs.includes(slot)) p *= POIDS.refusAutreCreneau;
      sc += p;
    }
    if (aIng) {
      sc += e.ev;
      sc += e.ad;
    }
    if (e.du) sc += e.du;
    if (aTraits && traitsOf) sc += e.tr;
    memo.set(k, sc);
    return sc;
  };
  // Aliments adorés (foyer et personnes présentes), sans doublon : leurs plats entrent dans la liste courte.
  const adores = [
    ...new Set(
      [g.ingredients._, ...members.map((id) => g.ingredients[id])].flatMap((t) =>
        estObjet(t) ? Object.keys(t).filter((k) => t[k] === 'adore') : []
      )
    ),
  ].sort();
  // Lassitude : au-delà de adoreFois plats dans la semaine, un aliment adoré ne rapporte plus rien (les autres
  // aliments adorés passent devant). `vus` : Map aliment adoré -> nombre de plats déjà placés.
  // Même testeur que le score : « riz » adoré compte aussi le riz basmati.
  const testsAdores = adores.map((a) => [a, testeurIng([a])]);
  const memoAdores = new Map();
  // Un élément par ingrédient adoré de la recette : la liste des aliments adorés auxquels il se rattache.
  const lignesAdorees = (r) => {
    let l = memoAdores.get(r.id);
    if (!l) {
      l = [];
      if (testsAdores.length)
        for (const k of cles(r)) {
          const a = testsAdores.filter(([, test]) => test(k)).map(([x]) => x);
          if (a.length) l.push(a);
        }
      memoAdores.set(r.id, l);
    }
    return l;
  };
  const adoresDe = (r) => [...new Set(lignesAdorees(r).flat())];
  const lassitude = (r, vus) => {
    if (!vus.size) return 0;
    const l = lignesAdorees(r);
    const frais = l.filter((a) => a.some((k) => (vus.get(k) || 0) < POIDS.adoreFois)).length;
    return (Math.min(frais, POIDS.ingMax) - Math.min(l.length, POIDS.ingMax)) * POIDS.adore;
  };
  return { exclu, score, adores, adoresDe, lassitude, gouts: g };
}

export { traitCles };
