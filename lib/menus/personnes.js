// Suivi et Muscu par personne du foyer. Module pur : aucun React, aucun stockage, jamais d'exception.
//
// La personne principale (« Moi », needs.js principalMember) garde ses clés d'avant (MENUS_SUIVI,
// MENUS_MUSCU, MENUS_MUSCU_PROGRAM, MENUS_MUSCU_LOG, MENUS_MUSCU_ACTIVE) : aucune migration, rien ne change
// pour elle. Les autres personnes suivies vivent ensemble sous une seule clé, MENUS_PERSONNES (sauvegardée
// sur le compte comme les autres), au format stocké versionné :
//   { v: 1, suivies: [id, ...], parId: { <id du membre>: { suivi?, muscu?, program?, log? } } }
// `suivies` : personnes (autres que la principale) que l'on suit, `parId` : leurs données, au même format
// que les clés de la personne principale. La séance en cours de chacune reste à part, sur l'appareil
// seulement (MENUS_PERSONNES_ACTIVE : { <id>: séance }), comme MENUS_MUSCU_ACTIVE. Une personne retirée du foyer garde ses données (jamais effacées
// d'elles-mêmes) ; elles redeviennent visibles si elle revient (même identifiant).
import { estObjet, arr } from './util';
import { cleanMuscu } from './muscu';
import { cleanProgram, cleanLog, cleanSession } from './muscuTraining';
import { principalMember, cleanMembers, isChildMember } from './needs';

export const PERSONNES_VERSION = 1;
// Autres personnes gardées au plus (la limite d'usage, 1 ou 2 personnes en tout, est donnée par l'abonnement).
export const SUIVIES_MAX = 4;
export const ID_MAX = 40;
// Séances du journal d'une autre personne envoyées sur le compte (comme celles de la personne principale).
export const JOURNAL_COMPTE = 120;

const INTERDITS = ['__proto__', 'constructor', 'prototype'];
export const idValide = (x) =>
  typeof x === 'string' && x.length > 0 && x.length <= ID_MAX && !INTERDITS.includes(x);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Séances en cours des autres personnes { <id>: séance }, jamais sur le compte. */
export function cleanActives(v) {
  const out = {};
  if (estObjet(v))
    for (const [id, x] of Object.entries(v)) {
      if (!idValide(id)) continue;
      const c = cleanSession(x);
      if (c) out[id] = c;
    }
  return out;
}

export const defaultPersonnes = () => ({ v: PERSONNES_VERSION, suivies: [], parId: {} });

// Suivi { v, jours, mesures, photos } : lecture tolérante (les règles fines sont celles de suivi.js, appliquées
// à chaque écriture), les autres champs éventuels sont gardés tels quels.
export const cleanSuiviLache = (v) => {
  const o = estObjet(v) ? v : {};
  const jours = {};
  if (estObjet(o.jours))
    for (const [k, x] of Object.entries(o.jours)) if (DATE_RE.test(k) && estObjet(x)) jours[k] = x;
  return {
    ...o,
    v: Number.isInteger(o.v) && o.v > 0 ? o.v : 1,
    jours,
    mesures: arr(o.mesures).filter(estObjet),
    photos: arr(o.photos).filter((x) => estObjet(x) || typeof x === 'string'),
  };
};

/** Données d'une personne : seuls les champs connus et lisibles sont gardés. */
export function cleanFichePersonne(f) {
  const o = estObjet(f) ? f : {};
  const out = {};
  try {
    if (estObjet(o.suivi)) out.suivi = cleanSuiviLache(o.suivi);
    if (estObjet(o.muscu)) out.muscu = cleanMuscu(o.muscu);
    const pr = cleanProgram(o.program);
    if (pr) out.program = pr;
    const lg = cleanLog(o.log);
    if (lg.length) out.log = lg;
  } catch {
    // une donnée illisible n'empêche pas de lire les autres
  }
  return out;
}

/** Valeur stockée (enveloppe déjà retirée) -> { v, suivies, parId }. Jamais d'exception. */
export function cleanPersonnes(v) {
  const o = estObjet(v) ? v : {};
  const parId = {};
  if (estObjet(o.parId))
    for (const [id, f] of Object.entries(o.parId)) {
      if (!idValide(id)) continue;
      const c = cleanFichePersonne(f);
      if (Object.keys(c).length) parId[id] = c;
    }
  const suivies = arr(o.suivies)
    .filter(idValide)
    .filter((x, i, a) => a.indexOf(x) === i)
    .slice(0, SUIVIES_MAX);
  return { v: PERSONNES_VERSION, suivies, parId };
}

/* ------------------------------ journal des séances ------------------------------ */

/**
 * Journal tel qu'il part sur le compte : les `max` dernières séances, sans les réglages recopiés du
 * programme (repos, répétitions visées), recalculés à la lecture.
 */
export const journalAllege = (list, max = JOURNAL_COMPTE) =>
  (max > 0 ? cleanLog(list).slice(-max) : []).map((x) => ({
    id: x.id,
    dayId: x.dayId,
    split: x.split,
    name: x.name,
    where: x.where,
    startedAt: x.startedAt,
    endedAt: x.endedAt,
    exercises: x.exercises.map((e) => ({ exId: e.exId, sets: e.sets })),
  }));

/**
 * Journal reçu du compte réuni au journal local : une séance déjà sur l'appareil garde sa version
 * complète ; les séances plus anciennes que la fenêtre envoyée restent (le compte n'en garde qu'une partie).
 */
export function journalRecu(local, recu) {
  const loc = cleanLog(local);
  const rec = cleanLog(recu);
  if (!rec.length) return loc;
  const parId = new Map(loc.map((x) => [x.id, x]));
  const debut = rec[0].startedAt;
  const anciennes = loc.filter((x) => x.startedAt < debut && !rec.some((r) => r.id === x.id));
  return cleanLog([...anciennes, ...rec.map((x) => parId.get(x.id) || x)]);
}

/* ------------------------------ compte : envoi et réception ------------------------------ */

/**
 * Données telles qu'elles partent sur le compte : suivi sans ses photos (fichiers de l'appareil), journal
 * allégé (`maxLog` séances).
 */
export function personnesPourCompte(v, maxLog = JOURNAL_COMPTE) {
  const b = cleanPersonnes(v);
  const parId = {};
  for (const [id, f] of Object.entries(b.parId)) {
    const o = {};
    if (f.suivi) {
      const { photos: _p, ...reste } = f.suivi;
      o.suivi = reste;
    }
    if (f.muscu) o.muscu = f.muscu;
    if (f.program) o.program = f.program;
    if (f.log) {
      const l = journalAllege(f.log, maxLog);
      if (l.length) o.log = l;
    }
    if (Object.keys(o).length) parId[id] = o;
  }
  return { v: PERSONNES_VERSION, suivies: b.suivies, parId };
}

/**
 * Données reçues du compte réunies aux données locales : photos du suivi de l'appareil gardées, séances locales plus anciennes gardées. Une personne absente du compte (remise
 * à zéro ailleurs) disparaît ici aussi.
 */
export function personnesRecues(local, recu) {
  const loc = cleanPersonnes(local);
  const rec = cleanPersonnes(recu);
  const parId = {};
  for (const [id, f] of Object.entries(rec.parId)) {
    const l = loc.parId[id] || {};
    const o = { ...f };
    if (f.suivi || (l.suivi && l.suivi.photos && l.suivi.photos.length)) {
      const base = f.suivi || { ...l.suivi, jours: {}, mesures: [] };
      o.suivi = cleanSuiviLache({ ...base, photos: l.suivi ? l.suivi.photos : [] });
    }
    const lg = journalRecu(l.log, f.log);
    if (lg.length) o.log = lg;
    else delete o.log;
    parId[id] = o;
  }
  return { v: PERSONNES_VERSION, suivies: rec.suivies, parId };
}

/* ------------------------------ qui est suivi ------------------------------ */

/** Prénom de la personne (vide si elle n'en a pas). */
export const prenomDe = (m) => (m && typeof m.name === 'string' ? m.name.trim() : '');

/**
 * Personnes suivies, dans l'ordre : la personne principale d'abord (même sans fiche dans le foyer : « Moi »),
 * puis les autres. `limite` : nombre de personnes suivies permis (1 gratuit, 2 Pearl One) ; au-delà, la
 * personne reste visible mais en lecture seule (ses données ne sont jamais effacées).
 * -> { suivis: [{ id (null = principale), membre, principale, lecture }], candidats: [membres adultes
 *    pas encore suivis], peutAjouter, limiteAtteinte, principal }
 */
export function etatPersonnes(members, bundle, limite = 1) {
  const liste = cleanMembers(members);
  const principal = principalMember(liste);
  const b = cleanPersonnes(bundle);
  const lim = Number.isInteger(limite) && limite > 0 ? limite : 1;
  const autres = b.suivies
    .map((id) => liste.find((m) => m.id === id))
    .filter((m) => m && (!principal || m.id !== principal.id));
  const suivis = [
    { id: null, membre: principal, principale: true },
    ...autres.map((m) => ({ id: m.id, membre: m, principale: false })),
  ].map((x, i) => ({ ...x, lecture: i >= lim }));
  const ids = new Set(suivis.map((x) => x.membre && x.membre.id).filter(Boolean));
  const candidats = liste.filter((m) => !ids.has(m.id) && !isChildMember(m));
  return {
    principal,
    suivis,
    candidats,
    limiteAtteinte: suivis.length >= lim,
    peutAjouter: suivis.length < lim,
  };
}

/**
 * Personnes passées en lecture seule (fin de l'abonnement) à signaler une fois. `vus` : identifiants déjà
 * signalés. -> { aSignaler: [{ id, prenom }], vus: identifiants à garder } ; une personne redevenue
 * modifiable sort de `vus` (elle sera signalée de nouveau si l'abonnement s'arrête encore).
 */
export function lecturesASignaler(etat, vus) {
  const enLecture = ((etat && etat.suivis) || []).filter((x) => x && x.id && x.lecture);
  const ids = new Set(enLecture.map((x) => x.id));
  const deja = arr(vus).filter((id) => idValide(id) && ids.has(id));
  return {
    aSignaler: enLecture
      .filter((x) => !deja.includes(x.id))
      .map((x) => ({ id: x.id, prenom: prenomDe(x.membre) })),
    vus: deja,
  };
}

/** Entrée du suivi d'une personne (`id` null = principale), ou la principale si l'id n'est plus suivi. */
export function entreePersonne(etat, id) {
  const l = (etat && etat.suivis) || [];
  return l.find((x) => x.id === (id || null)) || l[0] || null;
}

/** Identifiant utilisable pour le stockage : null pour la personne principale. */
export const idStockage = (etat, id) => {
  const e = entreePersonne(etat, id);
  return e ? e.id : null;
};

/** Nouvel identifiant de membre (même forme que celui du formulaire du foyer). */
export const nouvelIdMembre = () =>
  `p${Date.now().toString(36)}${Math.floor(Math.random() * 1000)}`;
