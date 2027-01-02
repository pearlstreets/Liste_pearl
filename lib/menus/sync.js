// Fusion des données de sauvegarde des menus. Aucune dépendance au réseau ni au stockage :
// tout ici est pur et testable. Format d'une clé : { u: horodatage en ms, v: valeur }.
import { estObjet, arr } from './util';
import { mergeMyRecipes } from './myRecipes';
import { listesValides, unirListes } from './listes';
import { carnetsValides, unirCarnets } from './carnets';
import { favorisValides, unirFavoris } from './favoris';
import { unirRegistreExclus } from './registreExclus';
import { cleanGouts } from './goutsModele';
import { unirEnvois } from './envois';
import { unirNotesExos } from './notesExos';

export {
  REGISTRE_EXCLUS_MAX,
  cleanRegistreExclus,
  unirRegistreExclus,
  noterRetraitsExclus,
} from './registreExclus';

// Liste unique des clés sauvegardées sur le compte, avec la forme attendue de leur valeur.
// Pour sauvegarder une nouvelle clé : l'ajouter ici, avec son entrée
// dans MENUS_KEY et SPEC de storage.js. `applied`, `sent` et `panierMenus` restent
// exclus : ils dépendent des listes et du panier de l'appareil.
export const SYNC_SHAPES = {
  profile: estObjet,
  plan: (v) => estObjet(v) && Array.isArray(v.meals),
  history: Array.isArray,
  favorites: Array.isArray,
  notes: estObjet,
  cooked: estObjet,
  fridge: Array.isArray,
  myRecipes: Array.isArray,
  // Recettes personnelles supprimées : { id: date de suppression }, pour qu'une fusion ne les ramène pas.
  myRecipesDeleted: estObjet,
  reminders: estObjet,
  familyShare: estObjet,
  batch: estObjet,
  // household : { members, prefs, mode 'simple'|'perso', membersDeleted { id: date } }.
  // Personnes du foyer (âge, taille, poids, objectif) : à part du profil, pour qu'une ancienne version
  // de l'app, qui réécrit le profil sans les connaître, ne puisse jamais les effacer.
  household: estObjet,
  // Fiche Muscu (la même personne que le membre principal du foyer : fiche « Moi »), programme et journal
  // des séances (allégé : les 120 dernières, sans les réglages recopiés du programme, storage.js ; les séances
  // plus anciennes déjà sur le compte y restent, dans la limite de taille de l'envoi : garderHistoriqueJournal).
  muscu: estObjet,
  muscuProgram: estObjet,
  muscuLog: Array.isArray,
  // Séances supprimées du journal : { id: date de suppression }, appliquées à chaque fusion pour qu'une
  // séance supprimée ne revienne jamais du compte ni d'un autre téléphone (elaguerSuppressionsJournal).
  // Clé à part : une ancienne version de l'app la garde telle quelle sur le compte sans la lire.
  muscuLogDeleted: estObjet,
  // Mêmes marques pour les journaux des autres personnes suivies : { <id de la personne>: { id: date } }.
  // Clé à part, comme muscuLogDeleted : une ancienne version, qui réécrit `personnes` sans les champs
  // qu'elle ne connaît pas, la garde telle quelle sur le compte.
  personnesLogDeleted: estObjet,
  // Suivi { v, jours: { 'AAAA-MM-JJ': {...} }, mesures: [...] } : les photos restent sur l'appareil.
  suivi: estObjet,
  // Suivi et Muscu des autres personnes suivies du foyer { v, suivies, parId: { <id>: { suivi, muscu,
  // program, log } } } (lib/menus/personnes.js) : sans photos, journaux allégés, jamais la séance en cours.
  personnes: estObjet,
  // Listes nommées de Ma Liste { v, listes: { <id>: { name, items } }, supprimees } (lib/menus/listes.js).
  listes: listesValides,
  // Carnets de recettes favorites { v, carnets: { <id>: { name, ids, u } }, supprimes } (lib/menus/carnets.js).
  carnets: carnetsValides,
  // Boutiques et produits favoris { v, boutiques, produits, retraits } (lib/menus/favoris.js).
  favoris: favorisValides,
  // Goûts du foyer { v, notes, refus, ingredients, duels, traits, vus, semaine } (lib/menus/goutsModele.js).
  gouts: estObjet,
  // Quantités et dates des aliments du frigo { <clé>: { qty?, unit?, expires? } }.
  fridgeDetails: estObjet,
  // Ce que les Menus ont déjà envoyé, par liste et par semaine (lib/menus/envois.js) : compteurs, jamais additionnés.
  envois: estObjet,
  // Ingrédients remplacés, qualités choisies (bio, halal...) et « Je le fais » : le plus récent gagne,
  // réunis seulement dans un vrai conflit ou pour des choix faits avant leur sauvegarde.
  substitutions: estObjet,
  qualites: estObjet,
  faitMaison: estObjet,
  // Notes personnelles des exercices (lib/menus/notesExos.js).
  notesExos: estObjet,
};
export const SYNC_KEYS = Object.keys(SYNC_SHAPES);

/** Horodatage d'une donnée locale antérieure à la sauvegarde : plus ancienne que tout. */
export const LEGACY_STAMP = 1;

const HISTORY_MAX = 26;
const INTERDITES = ['__proto__', 'constructor', 'prototype'];

const connue = (k) => Object.prototype.hasOwnProperty.call(SYNC_SHAPES, k);

// `u` entier sûr : au-delà, `u + 1` ne bouge plus et le serveur refuse tout l'envoi.
export const entreeValide = (e) =>
  estObjet(e) &&
  Number.isSafeInteger(e.u) &&
  e.u >= 0 &&
  Object.prototype.hasOwnProperty.call(e, 'v');

/** Valeur acceptable pour cette clé (null = effacement explicite). Une clé inconnue est gardée telle quelle. */
export const valeurValide = (k, v) => !connue(k) || SYNC_SHAPES[k](v);

const entreeUtile = (k, e) => entreeValide(e) && (e.v === null || valeurValide(k, e.v));

/** Réponse du serveur { version, data } ou null si elle est inexploitable (on n'écrit alors rien). */
export function lireEtatServeur(d) {
  if (!estObjet(d) || !Number.isInteger(d.version) || d.version < 0 || !estObjet(d.data))
    return null;
  return { version: d.version, data: d.data };
}

/**
 * Fusion clé par clé : le `u` le plus récent gagne, à égalité le serveur (tous les appareils
 * convergent). Une clé absente d'un côté n'est jamais effacée ; une entrée illisible est ignorée.
 * Rend { data: à envoyer, toApply: clés à écrire localement, toPush: clés que le serveur n'a pas }.
 */
export function mergeData(local, remote) {
  const l0 = estObjet(local) ? local : {};
  const r0 = estObjet(remote) ? remote : {};
  const res = { data: {}, toApply: [], toPush: [] };
  for (const k of new Set([...Object.keys(l0), ...Object.keys(r0)])) {
    if (INTERDITES.includes(k)) continue;
    const l = entreeUtile(k, l0[k]) ? l0[k] : null;
    const r = entreeUtile(k, r0[k]) ? r0[k] : null;
    if (l && (!r || l.u > r.u)) {
      res.data[k] = l;
      res.toPush.push(k);
    } else if (r) {
      res.data[k] = r;
      // Deux données antérieures à la sauvegarde ont le même `u` sans être la même donnée.
      const differente =
        !l || l.u !== r.u || (l.u === LEGACY_STAMP && JSON.stringify(l.v) !== JSON.stringify(r.v));
      if (connue(k) && differente) res.toApply.push(k);
    } else if (entreeValide(r0[k])) {
      res.data[k] = r0[k]; // illisible pour cette version de l'app : conservé sur le compte
    }
  }
  return res;
}

const sansDouble = (a) => a.filter((x, i) => a.indexOf(x) === i);
const clePlan = (p) => `${(p && p.weekStart) || ''}|${(p && p.fingerprint) || ''}`;

function unirHistorique(ancien, recent) {
  const parCle = new Map();
  for (const p of [...arr(ancien), ...arr(recent)]) if (estObjet(p)) parCle.set(clePlan(p), p);
  return [...parCle.values()]
    .sort((a, b) => (Number(a.savedAt) || 0) - (Number(b.savedAt) || 0))
    .slice(-HISTORY_MAX);
}

function unirCuisinees(a, b) {
  const out = { ...a };
  for (const [k, e] of Object.entries(b)) {
    const p = out[k];
    if (!estObjet(e)) continue;
    out[k] = estObjet(p)
      ? {
          count: Math.max(Number(p.count) || 0, Number(e.count) || 0),
          last: Math.max(Number(p.last) || 0, Number(e.last) || 0),
        }
      : e;
  }
  return out;
}

// Le reste du profil suit le plus récent ; une allergie ou un régime ne disparaît jamais d'une fusion.
// Ingrédients exclus : union, puis les retraits volontaires du registre (plus récents qu'une remise) sont appliqués.
const unirProfil = (ancien, recent) => {
  const registre = unirRegistreExclus(ancien.excludedRemoved, recent.excludedRemoved);
  const exclus = sansDouble([
    ...arr(ancien.excludedIngredients),
    ...arr(recent.excludedIngredients),
  ]).filter((k) => !(Number(registre[k]) > 0));
  const out = {
    ...recent,
    diets: sansDouble([...arr(ancien.diets), ...arr(recent.diets)]),
    excludedIngredients: exclus,
  };
  if (Object.keys(registre).length) out.excludedRemoved = registre;
  return out;
};

// Pour ces clés, une fusion de deux versions différentes additionne les deux côtés.
const UNIONS = {
  profile: unirProfil,
  favorites: (a, b) => sansDouble([...a, ...b]),
  fridge: (a, b) => sansDouble([...a, ...b]),
  notes: (a, b) => ({ ...a, ...b }),
  cooked: unirCuisinees,
  history: unirHistorique,
  myRecipes: mergeMyRecipes,
  myRecipesDeleted: unirSuppressions,
  // Consentement : dans un vrai conflit, le refus l'emporte, quelle que soit l'heure des appareils.
  familyShare: (a, b) => ({ enabled: a.enabled === true && b.enabled === true }),
  household: unirFoyer,
  muscuLog: unirJournal,
  muscuLogDeleted: unirSuppressionsJournal,
  personnesLogDeleted: unirSuppressionsPersonnes,
  suivi: unirSuivi,
  personnes: unirPersonnes,
  listes: unirListes,
  carnets: unirCarnets,
  favoris: unirFavoris,
  gouts: unirGouts,
  fridgeDetails: (a, b) => ({ ...a, ...b }),
  envois: unirEnvois,
  notesExos: unirNotesExos,
  substitutions: unirParRecette,
  qualites: unirParRecette,
  faitMaison: (a, b) => ({ ...a, ...b }),
};

// Sauvegardées depuis le 01/01/2027 : un téléphone déjà rattaché en a d'anciennes sans date, réunies à celles
// du compte la première fois (une fois dates posées, le plus récent gagne).
const REPRISES = ['substitutions', 'qualites', 'faitMaison', 'notesExos'];

// { <recette>: { <ingrédient>: choix } } : tous les choix, le plus récent gagne pour un même ingrédient.
function unirParRecette(a, b) {
  const out = { ...a };
  for (const [id, m] of Object.entries(b)) out[id] = { ...out[id], ...m };
  return out;
}

// Table { id: { u, ... } } : chaque entrée des deux versions, la plus récente (u) gagne, à égalité la récente.
function unirParDate(a, b) {
  const out = {};
  for (const src of [a, b])
    for (const [k, e] of Object.entries(estObjet(src) ? src : {})) {
      if (INTERDITES.includes(k) || !estObjet(e)) continue;
      const p = out[k];
      if (!p || !((Number(p.u) || 0) > (Number(e.u) || 0))) out[k] = e;
    }
  return out;
}

// Goûts : rien n'est perdu. Notes, refus et duels réunis (le plus récent gagne pour un même plat, notes de
// chaque personne aussi), préférences d'ingrédients et semaine type réunies (la version récente gagne pour
// un même ingrédient ou moment), paires de duel vues réunies. Le résultat est assaini (plafonds compris).
function unirGouts(ancien, recent) {
  const a = cleanGouts(ancien);
  const b = cleanGouts(recent);
  const notes = unirParDate(a.notes, b.notes);
  for (const id of Object.keys(notes)) {
    const na = a.notes[id];
    const nb = b.notes[id];
    if (!na || !nb) continue;
    // Le gagnant garde sa note globale ; s'il n'en a pas, celle de l'autre côté est reprise.
    const autre = notes[id] === na ? nb : na;
    const e = { ...notes[id] };
    if (!e.n && autre.n) e.n = autre.n;
    // Notes par personne : réunies dès qu'un des deux côtés en a (la plus récente gagne par personne).
    if (na.p || nb.p) e.p = unirParDate(na.p, nb.p);
    notes[id] = e;
  }
  const refus = unirParDate(a.refus, b.refus);
  for (const id of Object.keys(refus)) {
    const ra = a.refus[id];
    const rb = b.refus[id];
    if (!ra || !rb) continue;
    // Champ par champ : un refus définitif d'un côté le reste, compteur et date au plus haut, moments réunis.
    const e = {
      u: Math.max(Number(ra.u) || 0, Number(rb.u) || 0),
      c: Math.max(Number(ra.c) || 0, Number(rb.c) || 0, 1),
    };
    if (ra.def === true || rb.def === true) e.def = true;
    const slots = [...new Set([...(ra.slots || []), ...(rb.slots || [])])];
    if (slots.length) e.slots = slots;
    refus[id] = e;
  }
  const ingredients = { ...a.ingredients };
  for (const [qui, table] of Object.entries(b.ingredients))
    ingredients[qui] = { ...(ingredients[qui] || {}), ...table };
  const vus = [...a.vus.filter((x) => !b.vus.includes(x)), ...b.vus];
  return cleanGouts({
    v: Math.max(Number(a.v) || 1, Number(b.v) || 1),
    notes,
    refus,
    ingredients,
    duels: unirParDate(a.duels, b.duels),
    traits: { ...a.traits, ...b.traits },
    vus,
    semaine: {
      convives: { ...a.semaine.convives, ...b.semaine.convives },
      verrous: { ...a.semaine.verrous, ...b.semaine.verrous },
    },
  });
}

// Séances des deux versions, par identifiant (la plus récente gagne), dans l'ordre, `max` au plus.
// Journal principal : aucun plafond ici, la taille est bornée ensuite par garderHistoriqueJournal.
function unirJournal(a, b, max = Infinity) {
  const parId = new Map();
  for (const x of [...arr(a), ...arr(b)])
    if (estObjet(x) && typeof x.id === 'string') parId.set(x.id, x);
  const out = [...parId.values()].sort(
    (x, y) => (Number(x.startedAt) || 0) - (Number(y.startedAt) || 0)
  );
  return Number.isFinite(max) ? out.slice(-max) : out;
}

// Séances récentes toujours envoyées (comme avant : la fenêtre de journalPourCompte, storage.js).
const JOURNAL_FENETRE = 120;
// Taille visée pour tout l'envoi, sous la limite du serveur (512 Ko, services/menusSync.js) : marge
// pour l'enveloppe et les autres clés, pour ne jamais déclencher l'allègement du journal ni un refus 413.
const JOURNAL_BUDGET_OCTETS = 400 * 1024;

// Taille en octets UTF-8 du JSON d'une valeur (celle que mesure le serveur).
function octets(v) {
  let s;
  try {
    s = JSON.stringify(v);
  } catch {
    return Infinity;
  }
  if (typeof s !== 'string') return 0;
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      n += 4;
      i++;
    } else n += 3;
  }
  return n;
}

/**
 * Journal Muscu envoyé au compte : l'appareil n'envoie que ses séances récentes ; les séances plus anciennes
 * déjà sur le compte y restent (jamais effacées parce qu'elles sont hors de la fenêtre envoyée), tant que
 * l'envoi complet reste sous JOURNAL_BUDGET_OCTETS (les plus récentes d'abord). Les JOURNAL_FENETRE
 * dernières séances sont toujours gardées, comme avant. Les séances supprimées (muscuLogDeleted) sont
 * retirées ensuite par appliquerSuppressionsJournal, où qu'elles soient dans le journal.
 */
function garderHistoriqueJournal(res, r0) {
  const e = res.data.muscuLog;
  if (!res.toPush.includes('muscuLog') || !estObjet(e) || !Array.isArray(e.v) || !e.v.length)
    return res;
  const date = (x) => Number(x && x.startedAt) || 0;
  const valides = e.v.filter((x) => estObjet(x) && typeof x.id === 'string');
  if (!valides.length) return res;
  const r = entreeUtile('muscuLog', r0.muscuLog) ? r0.muscuLog : null;
  const recentes = valides.slice(-JOURNAL_FENETRE);
  const ids = new Set(valides.map((x) => x.id));
  const debut = Math.min(...valides.map(date));
  const anciennesCompte = r && Array.isArray(r.v)
    ? r.v.filter(
        (x) => estObjet(x) && typeof x.id === 'string' && !ids.has(x.id) && date(x) < debut
      )
    : [];
  const candidates = [...valides.slice(0, -JOURNAL_FENETRE), ...anciennesCompte].sort(
    (x, y) => date(y) - date(x)
  );
  if (!candidates.length && valides.length === e.v.length) return res;
  // Taille de l'envoi avec les seules séances récentes, puis chaque séance ancienne ajoutée (+ la virgule).
  let taille = octets({ ...res.data, muscuLog: { ...e, v: recentes } });
  const gardees = [];
  for (const x of candidates) {
    const t = octets(x) + 1;
    if (taille + t > JOURNAL_BUDGET_OCTETS) break;
    taille += t;
    gardees.push(x);
  }
  const v = [...gardees.reverse(), ...recentes];
  if (v.length === e.v.length && v.every((x, i) => x === e.v[i])) return res;
  res.data.muscuLog = { ...e, v };
  return res;
}

// Marques de suppression des séances gardées 400 jours (bien au-delà de la vie d'une séance dans le journal
// d'un téléphone actif), 1000 au plus (les plus récentes).
export const SUPPRESSIONS_JOURNAL_JOURS = 400;
export const SUPPRESSIONS_JOURNAL_MAX = 1000;

/**
 * Marques des séances { id: date en ms } : positive = supprimée à cette date, négative = rétablie à cette date
 * (séance de même id enregistrée de nouveau, un import CSV refait par exemple). La plus récente l'emporte.
 * Assainies : identifiants texte, dates valides,
 * plus récentes que SUPPRESSIONS_JOURNAL_JOURS, SUPPRESSIONS_JOURNAL_MAX au plus. Ne lève jamais.
 */
export function elaguerSuppressionsJournal(v, maintenant = Date.now()) {
  if (!estObjet(v)) return {};
  const limite = maintenant - SUPPRESSIONS_JOURNAL_JOURS * 86400000;
  const l = Object.entries(v).filter(
    ([id, t]) =>
      id.length > 0 &&
      id.length <= 80 &&
      !INTERDITES.includes(id) &&
      Number.isSafeInteger(t) &&
      t !== 0 &&
      Math.abs(t) >= limite
  );
  l.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  return Object.fromEntries(l.slice(0, SUPPRESSIONS_JOURNAL_MAX));
}

/** Deux tables de marques réunies (la date la plus récente pour un même identifiant), puis élaguées. */
export function unirSuppressionsJournal(a, b) {
  const out = elaguerSuppressionsJournal(a);
  for (const [id, t] of Object.entries(elaguerSuppressionsJournal(b)))
    if (!(id in out) || Math.abs(t) > Math.abs(out[id]) || (Math.abs(t) === Math.abs(out[id]) && t > 0))
      out[id] = t;
  return elaguerSuppressionsJournal(out);
}

// Marques des autres personnes suivies { <id>: { id de séance: date } } : celles de chaque personne élaguées
// comme celles du journal principal (elaguerSuppressionsJournal), personnes sans marque retirées. Ne lève jamais.
const PERSONNES_MARQUEES_MAX = 12;
export function elaguerSuppressionsPersonnes(v, maintenant = Date.now()) {
  if (!estObjet(v)) return {};
  const out = {};
  for (const [id, m] of Object.entries(v)) {
    if (!id || id.length > 40 || INTERDITES.includes(id)) continue;
    const e = elaguerSuppressionsJournal(m, maintenant);
    if (Object.keys(e).length) out[id] = e;
    if (Object.keys(out).length >= PERSONNES_MARQUEES_MAX) break;
  }
  return out;
}

/** Deux tables de marques par personne réunies, personne par personne (unirSuppressionsJournal). */
export function unirSuppressionsPersonnes(a, b) {
  const pa = elaguerSuppressionsPersonnes(a);
  const pb = elaguerSuppressionsPersonnes(b);
  const out = {};
  for (const id of new Set([...Object.keys(pa), ...Object.keys(pb)]))
    out[id] = unirSuppressionsJournal(pa[id], pb[id]);
  return elaguerSuppressionsPersonnes(out);
}

// Séance marquée supprimée (marque positive) dans `marques` { id: date }.
const estSupprimee = (marques) => (x) =>
  estObjet(x) && typeof x.id === 'string' && Number(marques[x.id]) > 0;

/** Journal sans ses séances supprimées, ou null s'il n'en contient aucune. */
export function retirerSeancesSupprimees(log, marques) {
  if (!Array.isArray(log) || !estObjet(marques)) return null;
  const sup = estSupprimee(marques);
  return log.some(sup) ? log.filter((x) => !sup(x)) : null;
}

/**
 * Autres personnes suivies { parId: { <id>: { log } } } sans les séances supprimées de chacune (marques par
 * personne), ou null si aucune n'en contient.
 */
export function retirerSeancesPersonnes(v, marques) {
  if (!estObjet(v) || !estObjet(v.parId) || !estObjet(marques)) return null;
  let parId = null;
  for (const [id, f] of Object.entries(v.parId)) {
    if (
      INTERDITES.includes(id) ||
      !estObjet(f) ||
      !Object.prototype.hasOwnProperty.call(marques, id)
    )
      continue;
    const log = retirerSeancesSupprimees(f.log, marques[id]);
    if (!log) continue;
    if (!parId) parId = { ...v.parId };
    parId[id] = { ...f, log };
  }
  return parId ? { ...v, parId } : null;
}

// Journaux et leurs marques : principal (muscuLog), autres personnes suivies (personnes).
const JOURNAUX_MARQUES = [
  {
    cle: 'muscuLog',
    marques: 'muscuLogDeleted',
    unir: unirSuppressionsJournal,
    retirer: retirerSeancesSupprimees,
  },
  {
    cle: 'personnes',
    marques: 'personnesLogDeleted',
    unir: unirSuppressionsPersonnes,
    retirer: retirerSeancesPersonnes,
  },
];

// Séances supprimées sur un appareil : retirées du journal fusionné (envoyé au compte, écrit ici), quel que
// soit leur âge. Le journal local qui en contient encore (téléphone qui ne savait pas) est réécrit.
function appliquerSuppressionsJournal(res, l0, r0) {
  for (const j of JOURNAUX_MARQUES) {
    let marques = {};
    for (const src of [l0, r0, res.data]) {
      const e = src[j.marques];
      if (entreeUtile(j.marques, e) && e.v) marques = j.unir(marques, e.v);
    }
    if (!Object.keys(marques).length) continue;
    const e = res.data[j.cle];
    if (!entreeUtile(j.cle, e) || e.v === null) continue;
    const v = j.retirer(e.v, marques);
    if (v) {
      remplacer(res, j.cle, { u: e.u + 1, v });
      continue;
    }
    const l = entreeUtile(j.cle, l0[j.cle]) ? l0[j.cle] : null;
    if (l && l.v !== null && j.retirer(l.v, marques)) ajouter(res.toApply, j.cle);
  }
  return res;
}

// Une même journée des deux côtés : champ par champ (la version récente `b` décide), repas réunis par id.
// Ce qui a été retiré d'un côté (`ra`, `rb` : suivi.retires, lib/menus/suivi.js) ne revient pas de
// l'ancienne version ; ce que la version récente porte est gardé. undefined : plus rien ce jour-là.
function unirJour(a, b, ra, rb) {
  const jour = { ...a, ...b };
  const retires = new Set([...ra, ...rb]);
  const recents = arr(b && b.repas).filter(estObjet);
  const ids = new Set(recents.map((r) => r.id));
  if ((a && a.repas) || (b && b.repas))
    jour.repas = [
      ...recents,
      ...arr(a && a.repas).filter((r) => estObjet(r) && !ids.has(r.id) && !retires.has(r.id)),
    ];
  for (const cle of rb)
    if (typeof cle === 'string' && cle[0] === '#' && !(b && b[cle.slice(1)] !== undefined))
      delete jour[cle.slice(1)];
  const vide = Object.entries(jour).every(([k, v]) => k === 'repas' && !arr(v).length);
  return vide ? undefined : jour;
}

// Suivi : journées réunies (un même jour : unirJour), mesures réunies sans double.
// Une mesure par date (format de lib/menus/suivi.js).
const cleMesure = (m) => (typeof m.date === 'string' ? `d:${m.date}` : JSON.stringify(m));
function unirSuivi(a, b) {
  const ja = estObjet(a.jours) ? a.jours : {};
  const jb = estObjet(b.jours) ? b.jours : {};
  const mesures = new Map();
  for (const m of [...arr(a.mesures), ...arr(b.mesures)])
    if (estObjet(m)) mesures.set(cleMesure(m), m);
  const ra = estObjet(a.retires) ? a.retires : {};
  const rb = estObjet(b.retires) ? b.retires : {};
  const jours = {};
  const retires = {};
  for (const d of new Set([...Object.keys(ja), ...Object.keys(jb), ...Object.keys(ra), ...Object.keys(rb)])) {
    if (INTERDITES.includes(d)) continue;
    const jour = unirJour(ja[d], jb[d], arr(ra[d]), arr(rb[d]));
    if (jour) jours[d] = jour;
    // La marque d'une saisie de nouveau présente disparaît.
    const presents = new Set(arr(jour && jour.repas).map((r) => r && r.id));
    const restent = [...new Set([...arr(ra[d]), ...arr(rb[d])])].filter(
      (x) =>
        typeof x === 'string' &&
        !presents.has(x) &&
        !(x[0] === '#' && jour && jour[x.slice(1)] !== undefined)
    );
    if (restent.length) retires[d] = restent;
  }
  const out = { ...a, ...b, jours, mesures: [...mesures.values()] };
  if (Object.keys(retires).length) out.retires = retires;
  else delete out.retires;
  // Journées effacées (« Réinitialiser ») : seule une version qui connaît le dernier effacement compte encore
  // pour ce jour-là, l'ancienne journée d'un autre appareil ne revient pas.
  const ea = estObjet(a.effaces) ? a.effaces : {};
  const eb = estObjet(b.effaces) ? b.effaces : {};
  const effaces = {};
  for (const d of new Set([...Object.keys(ea), ...Object.keys(eb)])) {
    if (INTERDITES.includes(d)) continue;
    const ta = Number(ea[d]) || 0;
    const tb = Number(eb[d]) || 0;
    const t = Math.max(ta, tb);
    effaces[d] = t;
    // Les deux connaissent le même effacement : la journée réunie ci-dessus est gardée.
    if (ta === tb) continue;
    const j = tb === t ? jb[d] : ja[d];
    if (j) out.jours[d] = j;
    else delete out.jours[d];
  }
  if (Object.keys(effaces).length) out.effaces = effaces;
  return out;
}

// Autres personnes suivies : celles des deux versions, par identifiant ; pour une même personne, suivi et
// journal réunis, fiche et programme de la version la plus récente.
function unirPersonnes(a, b) {
  const pa = estObjet(a.parId) ? a.parId : {};
  const pb = estObjet(b.parId) ? b.parId : {};
  const parId = {};
  for (const id of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
    if (INTERDITES.includes(id)) continue;
    const fa = estObjet(pa[id]) ? pa[id] : {};
    const fb = estObjet(pb[id]) ? pb[id] : {};
    const f = { ...fa, ...fb };
    if (estObjet(fa.suivi) && estObjet(fb.suivi)) f.suivi = unirSuivi(fa.suivi, fb.suivi);
    if (Array.isArray(fa.log) && Array.isArray(fb.log))
      f.log = unirJournal(fa.log, fb.log, JOURNAL_FENETRE);
    parId[id] = f;
  }
  const suivies = sansDouble([...arr(b.suivies), ...arr(a.suivies)]).slice(0, 4);
  return { ...a, ...b, v: Math.max(Number(a.v) || 1, Number(b.v) || 1), suivies, parId };
}

// Personnes des deux versions, par identifiant : la plus récente gagne, aucune n'est perdue.
function unirFoyer(a, b) {
  const recent = arr(b.members).filter(estObjet);
  const ids = new Set(recent.map((m) => m.id));
  const ajout = arr(a.members).filter((m) => estObjet(m) && !ids.has(m.id));
  // préférences des menus : celles de la version la plus récente, sinon celles de l'autre (jamais perdues)
  const prefs = estObjet(b.prefs) ? b.prefs : estObjet(a.prefs) ? a.prefs : null;
  const modeOk = (x) => x === 'simple' || x === 'perso';
  const mode = modeOk(b.mode) ? b.mode : modeOk(a.mode) ? a.mode : null;
  // Marques de suppression : réunies, puis appliquées APRÈS l'union (une personne retirée ne revient pas).
  const marques = unirSuppressions(
    estObjet(a.membersDeleted) ? a.membersDeleted : {},
    estObjet(b.membersDeleted) ? b.membersDeleted : {}
  );
  const gardees = [...recent, ...ajout].filter((m) => !(Number(marques[m.id]) > 0)).slice(0, 12);
  return {
    ...b,
    ...(prefs ? { prefs } : {}),
    ...(mode ? { mode } : {}),
    ...(Object.keys(marques).length ? { membersDeleted: marques } : {}),
    members: gardees,
  };
}

function unirSuppressions(a, b) {
  const out = { ...a };
  for (const [id, t] of Object.entries(b))
    if (Number.isFinite(t) && !(Number(out[id]) >= t)) out[id] = t;
  return out;
}

const ajouter = (liste, k) => {
  if (!liste.includes(k)) liste.push(k);
};

function remplacer(res, k, entree) {
  res.data[k] = entree;
  ajouter(res.toApply, k);
  ajouter(res.toPush, k);
}

// Réunit les deux versions de ces clés, sans en perdre aucune. Le plan écarté rejoint l'historique.
function reunir(res, l0, r0, cles) {
  for (const k of cles) {
    const l = entreeUtile(k, l0[k]) ? l0[k] : null;
    const r = entreeUtile(k, r0[k]) ? r0[k] : null;
    if (!l || !r) continue;
    if (l.v === null && r.v !== null) {
      res.data[k] = r;
      res.toPush = res.toPush.filter((x) => x !== k);
      if (l.u !== r.u) ajouter(res.toApply, k);
      continue;
    }
    if (l.v === null || r.v === null || !UNIONS[k]) continue;
    const [ancien, recent] = l.u > r.u ? [r, l] : [l, r];
    const union = UNIONS[k](ancien.v, recent.v);
    if (JSON.stringify(union) !== JSON.stringify(recent.v))
      remplacer(res, k, { u: Math.max(l.u, r.u) + 1, v: union });
  }
  // Une recette supprimée sur un appareil ne revient pas par l'union, sauf modifiée depuis.
  const rec = res.data.myRecipes;
  if (cles.includes('myRecipes') && rec && Array.isArray(rec.v)) {
    const sup = {};
    for (const src of [l0, r0, res.data]) {
      const e = src.myRecipesDeleted;
      if (entreeUtile('myRecipesDeleted', e) && e.v) Object.assign(sup, unirSuppressions(sup, e.v));
    }
    const garde = rec.v.filter(
      (r) => !(estObjet(r) && Number(sup[r.id]) >= (Number(r.updatedAt) || 0))
    );
    if (garde.length !== rec.v.length) remplacer(res, 'myRecipes', { u: rec.u + 1, v: garde });
  }
  const lp = entreeUtile('plan', l0.plan) ? l0.plan : null;
  const rp = entreeUtile('plan', r0.plan) ? r0.plan : null;
  if (cles.includes('plan') && lp && rp && lp.v && rp.v && clePlan(lp.v) !== clePlan(rp.v)) {
    const ecarte = lp.u > rp.u ? rp : lp;
    if (ecarte.v.meals.length > 0) {
      const h = res.data.history;
      const u = Math.max(h ? h.u : 0, lp.u, rp.u) + 1;
      const entree = { ...ecarte.v, savedAt: ecarte.u };
      remplacer(res, 'history', { u, v: unirHistorique(h && h.v, [entree]) });
    }
  }
  return res;
}

// Exercices personnels gardés au plus (CUSTOM_MAX de muscuExercises.js).
const EXOS_PERSO_MAX = 60;
// Sur la fiche du compte, l'absence de valeur est un choix (répartition automatique, aucun ajustement) :
// jamais complétée par la fiche faite en invité.
const FICHE_VIDE_VOULU = ['trainWeekdays', 'kcalOffsetDate', 'kcalUndo'];

// Fiche de sport du compte, complétée par l'invité : champs vides et exercices personnels. Rend la fiche du
// compte telle quelle s'il n'y a rien à ajouter.
function completerFiche(compte, invite) {
  const ajouts = {};
  for (const [k, v] of Object.entries(invite)) {
    if (INTERDITES.includes(k) || FICHE_VIDE_VOULU.includes(k)) continue;
    if (v !== null && v !== undefined && (compte[k] === null || compte[k] === undefined))
      ajouts[k] = v;
  }
  const exos = arr(compte.customEx);
  const ids = new Set(exos.filter(estObjet).map((x) => x.id));
  const nouveaux = arr(invite.customEx).filter((x) => estObjet(x) && !ids.has(x.id));
  if (nouveaux.length && exos.length < EXOS_PERSO_MAX)
    ajouts.customEx = [...exos, ...nouveaux].slice(0, EXOS_PERSO_MAX);
  return Object.keys(ajouts).length ? { ...compte, ...ajouts } : compte;
}

// Première connexion : le programme et la fiche de sport du compte priment sur ceux faits en invité, pourtant
// plus récents.
function garderSportDuCompte(res, l0, r0) {
  for (const k of ['muscuProgram', 'muscu']) {
    const l = entreeUtile(k, l0[k]) ? l0[k] : null;
    const r = entreeUtile(k, r0[k]) ? r0[k] : null;
    if (!l || !r || l.v === null || r.v === null) continue;
    const v = k === 'muscu' ? completerFiche(r.v, l.v) : r.v;
    if (v !== r.v) {
      remplacer(res, k, { u: Math.max(l.u, r.u) + 1, v });
      continue;
    }
    res.data[k] = r;
    res.toPush = res.toPush.filter((x) => x !== k);
    ajouter(res.toApply, k);
  }
  return res;
}

/**
 * Première fusion d'un appareil avec un compte : rien n'est perdu. Favoris, frigo, notes,
 * cuisinées, recettes personnelles et historique sont additionnés, comme les allergies et régimes
 * du profil ; un effacement local ne supprime rien du compte ; le plan écarté rejoint l'historique ;
 * le programme et la fiche de sport du compte sont gardés.
 */
export function mergeFirstLogin(local, remote) {
  const l0 = estObjet(local) ? local : {};
  const r0 = estObjet(remote) ? remote : {};
  const res = garderSportDuCompte(reunir(mergeData(l0, r0), l0, r0, SYNC_KEYS), l0, r0);
  return appliquerSuppressionsJournal(
    garderHistoriqueJournal(res, r0),
    l0,
    r0
  );
}

/**
 * Fusion courante, un appareil déjà rattaché au compte. Une clé modifiée ici alors que le compte a
 * changé depuis le dernier échange (`base` : dernier `u` connu du compte) est un vrai conflit entre
 * deux téléphones : les deux versions sont réunies, quelle que soit l'heure de chaque appareil.
 * Sans conflit, le plus récent gagne : un favori retiré ne revient pas.
 */
export function mergeSync(local, remote, { dirty, base } = {}) {
  const l0 = estObjet(local) ? local : {};
  const r0 = estObjet(remote) ? remote : {};
  const aEnvoyer = estObjet(dirty) ? dirty : {};
  const connus = estObjet(base) ? base : {};
  const conflits = SYNC_KEYS.filter(
    (k) =>
      entreeUtile(k, r0[k]) &&
      ((aEnvoyer[k] && r0[k].u !== connus[k]) ||
        (REPRISES.includes(k) && entreeUtile(k, l0[k]) && l0[k].u === LEGACY_STAMP)) &&
      JSON.stringify(entreeUtile(k, l0[k]) ? l0[k] : null) !== JSON.stringify(r0[k])
  );
  return appliquerSuppressionsJournal(
    garderHistoriqueJournal(reunir(mergeData(l0, r0), l0, r0, conflits), r0),
    l0,
    r0
  );
}
