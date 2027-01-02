// Suivi au quotidien (écran « Aujourd'hui » et tableau de suivi). Clé AsyncStorage à part : MENUS_SUIVI.
// Format stocké (sans enveloppe) :
//   { v: 1,
//     jours: { 'AAAA-MM-JJ': { poids?, eau? (verres de 25 cl), sommeilH?, humeur? (1 à 5),
//              repas: [{ id, titre, kcal, prot, gluc, lip, source: 'menu'|'libre', mange: true }],
//              seance?: { faite, minutes }, pas? } },
//     mesures: [{ date, tourTaille?, tourBras?, tourCuisse?, tourPoitrine?, tourHanches? }],
//     photos: [{ date, uri, vue: 'face'|'profil'|'dos' }] }
// Lecture tolérante (valeur par défaut, jamais d'exception), écritures sérialisées en file.
// Une autre personne du foyer suivie (lib/menus/personnes.js) a son propre suivi, au même format, rangé avec
// ses données Muscu sous MENUS_PERSONNES : chaque fonction de stockage ci-dessous prend alors son identifiant
// (`personneId`) ; sans lui, c'est la personne principale, dont les données gardent la clé MENUS_SUIVI.
// Pesées et verres d'eau : une seule source, ce suivi. « Aujourd'hui » et Muscu y écrivent tous les deux ;
// Muscu le relit par-dessus sa fiche (ficheMuscuAvecSuivi). Les pesées et l'eau des anciennes versions,
// restées dans la fiche Muscu (MENUS_MUSCU), et les séances (journal Muscu, MENUS_MUSCU_LOG) sont LUES
// pour ne rien ressaisir.
// Les fonctions d'agrégation plus bas sont pures (testées dans __tests__/menus-suivi.test.js).
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  muscuComplete,
  muscuNeeds,
  trainingWeekdays,
  currentWeight,
  waterGoalL,
  verresEau,
} from './muscu';
import { SKIP } from './muscuMoves';
import { kcalAvecActives } from './santeRegles';
import { activeMembers, facteurRepas, principalMember, recipePortionScale } from './needs';
import { parseMealKey } from './util';
import { loadSuiviPersonne, modifierSuiviPersonne } from './storage';

export const SUIVI_KEY = 'MENUS_SUIVI';
export const SUIVI_VERSION = 1;
// Événement DeviceEventEmitter : ouvrir un segment de Menus ({ tab: 'week' | 'shop' | 'today' }) depuis un écran enfant.
export const OUVRIR_SEGMENT = 'MENUS_OUVRIR_SEGMENT';
export const VUES = ['face', 'profil', 'dos'];
export const MESURES = ['tourTaille', 'tourBras', 'tourCuisse', 'tourPoitrine', 'tourHanches'];
export const SOMMEIL_DEFAUT = 7.5;
export const REPAS_MAX = 30;
export const PHOTOS_MAX = 600; // les plus anciennes (les « avant ») partent en dernier recours seulement
export const MESURES_MAX = 400;
export const JOURS_MAX = 800; // un peu plus de deux ans d'historique

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const r1 = (n) => Math.round(n * 10) / 10;
const nombre = (v, min, max) => {
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};
const p2 = (n) => String(n).padStart(2, '0');

/* ------------------------------------------ dates ------------------------------------------ */

export const dateDe = (d = new Date()) =>
  `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const estDate = (s) => typeof s === 'string' && DATE_RE.test(s) && !!parseDate(s);

function parseDate(s) {
  const m = DATE_RE.exec(String(s || '')) && String(s).split('-').map(Number);
  if (!m) return null;
  const d = new Date(m[0], m[1] - 1, m[2]);
  return d.getMonth() === m[1] - 1 ? d : null;
}

/** 'AAAA-MM-JJ' décalée de n jours (null si la date est invalide). */
export function decaler(date, n) {
  const d = parseDate(date);
  if (!d) return null;
  d.setDate(d.getDate() + n);
  return dateDe(d);
}

const numJour = (s) => Math.round(Date.parse(`${s}T12:00:00Z`) / 86400000);
/** Écart en jours de a à b (b - a). */
export const ecartJours = (a, b) => numJour(b) - numJour(a);

/** Date du repas d'un plan : lundi de la semaine + rang du jour (0 = lundi). */
export function dateDuRepas(weekStart, day) {
  if (!estDate(weekStart) || !Number.isInteger(day) || day < 0 || day > 6) return null;
  return decaler(weekStart, day);
}

/* ------------------------------------------ nettoyage ------------------------------------------ */

export function defaultSuivi() {
  return { v: SUIVI_VERSION, jours: {}, mesures: [], photos: [] };
}

function cleanRepas(x) {
  if (!estObjet(x)) return null;
  const id = typeof x.id === 'string' && x.id ? x.id.slice(0, 80) : null;
  if (!id) return null;
  return {
    id,
    titre: typeof x.titre === 'string' ? x.titre.slice(0, 120) : '',
    kcal: Math.round(nombre(x.kcal, 0, 5000) || 0),
    prot: r1(nombre(x.prot, 0, 400) || 0),
    gluc: r1(nombre(x.gluc, 0, 800) || 0),
    lip: r1(nombre(x.lip, 0, 400) || 0),
    source: x.source === 'menu' ? 'menu' : 'libre',
    mange: x.mange !== false,
    ...(typeof x.recetteId === 'string' && x.recetteId
      ? { recetteId: x.recetteId.slice(0, 80) }
      : {}),
  };
}

export function cleanJour(j) {
  if (!estObjet(j)) return null;
  const out = {};
  const poids = nombre(j.poids, 20, 400);
  if (poids !== undefined) out.poids = r1(poids);
  const eau = nombre(j.eau, 0, 40);
  if (eau !== undefined) out.eau = Math.round(eau);
  const som = nombre(j.sommeilH, 0, 24);
  if (som !== undefined) out.sommeilH = Math.round(som * 2) / 2;
  const hum = nombre(j.humeur, 1, 5);
  if (hum !== undefined) out.humeur = Math.round(hum);
  const vus = new Set();
  out.repas = arr(j.repas)
    .map(cleanRepas)
    .filter((r) => r && !vus.has(r.id) && vus.add(r.id))
    .slice(0, REPAS_MAX);
  if (estObjet(j.seance)) {
    out.seance = {
      faite: !!j.seance.faite,
      minutes: Math.round(nombre(j.seance.minutes, 0, 600) || 0),
    };
  }
  const pas = nombre(j.pas, 0, 200000);
  if (pas !== undefined) out.pas = Math.round(pas);
  return out;
}

const jourVide = (j) =>
  !j ||
  (j.poids === undefined &&
    j.eau === undefined &&
    j.sommeilH === undefined &&
    j.humeur === undefined &&
    !j.repas.length &&
    !j.seance &&
    j.pas === undefined);

function cleanMesure(x) {
  if (!estObjet(x) || !estDate(x.date)) return null;
  const out = { date: x.date };
  let une = false;
  for (const k of MESURES) {
    const n = nombre(x[k], 5, 300);
    if (n !== undefined) {
      out[k] = r1(n);
      une = true;
    }
  }
  return une ? out : null;
}

function cleanPhoto(x) {
  if (!estObjet(x) || !estDate(x.date) || typeof x.uri !== 'string' || !x.uri) return null;
  if (x.uri.length > 600 || /^data:/i.test(x.uri)) return null; // jamais de base64 stocké
  return { date: x.date, uri: x.uri, vue: VUES.includes(x.vue) ? x.vue : 'face' };
}

/** Valeur lue (objet, chaîne JSON, ou enveloppe { v, data }) -> suivi propre. Jamais d'exception. */
export function cleanSuivi(raw) {
  let v = raw;
  try {
    if (typeof v === 'string') v = JSON.parse(v);
  } catch {
    return defaultSuivi();
  }
  // Tolère une enveloppe { v, data } (synchro ou ancienne écriture).
  if (estObjet(v) && estObjet(v.data) && !estObjet(v.jours)) v = v.data;
  if (!estObjet(v)) return defaultSuivi();
  const jours = {};
  if (estObjet(v.jours)) {
    const dates = Object.keys(v.jours).filter(estDate).sort().slice(-JOURS_MAX);
    for (const d of dates) {
      const j = cleanJour(v.jours[d]);
      if (!jourVide(j)) jours[d] = j;
    }
  }
  // Une mesure par date (la dernière l'emporte), triées.
  const parDate = new Map();
  for (const m of arr(v.mesures).map(cleanMesure)) if (m) parDate.set(m.date, m);
  const mesures = [...parDate.values()]
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-MESURES_MAX);
  const vuesPhotos = new Set();
  const photos = arr(v.photos)
    .map(cleanPhoto)
    .filter((p) => {
      if (!p) return false;
      const k = `${p.date}|${p.vue}|${p.uri}`;
      if (vuesPhotos.has(k)) return false;
      vuesPhotos.add(k);
      return true;
    })
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(-PHOTOS_MAX);
  const out = { v: SUIVI_VERSION, jours, mesures, photos };
  const effaces = cleanEffaces(v.effaces);
  if (effaces) out.effaces = effaces;
  const retires = cleanRetires(v.retires);
  if (retires) out.retires = retires;
  return out;
}

// Journées effacées par « Réinitialiser » : { date: horodatage }, pour qu'une fusion avec le compte ne les
// ramène pas (unirSuivi, lib/menus/sync.js). null quand il n'y en a pas.
function cleanEffaces(v) {
  if (!estObjet(v)) return null;
  const l = Object.entries(v)
    .filter(([d, t]) => estDate(d) && Number.isSafeInteger(t) && t > 0)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .slice(-JOURS_MAX);
  return l.length ? Object.fromEntries(l) : null;
}

// Ce qui a été retiré jour par jour (id de repas, « #poids »...) : { date: [clés] }, pour que la fusion
// avec le compte ne le ramène pas (unirSuivi). null quand il n'y a rien.
const RETIRES_MAX = 30;
const RETIRES_JOURS = 60;
function cleanRetires(v) {
  if (!estObjet(v)) return null;
  const l = Object.entries(v)
    .map(([d, cles]) => [d, [...new Set(arr(cles).filter((x) => typeof x === 'string' && x))]])
    .filter(([d, cles]) => estDate(d) && cles.length)
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .slice(-RETIRES_JOURS)
    .map(([d, cles]) => [d, cles.slice(-RETIRES_MAX)]);
  return l.length ? Object.fromEntries(l) : null;
}

// Après un changement : `retire` note la clé (seulement si la valeur était là, `present`), sinon la marque
// est ôtée (saisie ou remise).
function marquer(s, date, cle, retire, present) {
  if (!estDate(date) || (retire && !present)) return s;
  const reste = arr(s.retires && s.retires[date]).filter((x) => x !== cle);
  return cleanSuivi({ ...s, retires: { ...s.retires, [date]: retire ? [...reste, cle] : reste } });
}
const avait = (s, date, champ) => {
  const j = cleanSuivi(s).jours[date];
  return !!j && j[champ] !== undefined;
};

/** Efface les journées de `debut` à `fin` (dates comprises). Mesures et photos ne changent pas. */
export function effacerJours(s, debut, fin, maintenant = Date.now()) {
  const c = cleanSuivi(s);
  const jours = {};
  const effaces = { ...c.effaces };
  for (const [d, j] of Object.entries(c.jours)) {
    if (d >= debut && d <= fin) effaces[d] = maintenant;
    else jours[d] = j;
  }
  return cleanSuivi({ ...c, jours, effaces });
}

/* ------------------------------------------ modifications (pures) ------------------------------------------ */

const jourDe = (s, date) => (s.jours[date] ? s.jours[date] : { repas: [] });

function avecJour(s, date, fn) {
  const c = cleanSuivi(s);
  if (!estDate(date)) return c;
  const j = fn({ ...jourDe(c, date), repas: [...jourDe(c, date).repas] });
  const propre = cleanJour(j);
  const jours = { ...c.jours };
  if (jourVide(propre)) delete jours[date];
  else jours[date] = propre;
  return cleanSuivi({ ...c, jours });
}

export const setPoids = (s, date, kg) =>
  marquer(
    avecJour(s, date, (j) => ({ ...j, poids: kg === null ? undefined : kg })),
    date,
    '#poids',
    kg === null,
    avait(s, date, 'poids')
  );

/** Eau : base = valeur affichée (par exemple celle de Muscu) quand le jour n'a encore rien ici. */
export const addEau = (s, date, delta, base = 0) =>
  avecJour(s, date, (j) => {
    const cur = j.eau !== undefined ? j.eau : Math.max(0, Math.round(Number(base) || 0));
    return { ...j, eau: Math.max(0, Math.min(40, cur + Math.round(Number(delta) || 0))) };
  });

export const setSommeil = (s, date, h) =>
  avecJour(s, date, (j) => ({ ...j, sommeilH: Math.max(0, Math.min(24, Number(h) || 0)) }));

export const setHumeur = (s, date, n) =>
  marquer(
    avecJour(s, date, (j) => ({ ...j, humeur: n === null ? undefined : n })),
    date,
    '#humeur',
    n === null,
    avait(s, date, 'humeur')
  );

export const setPas = (s, date, n) => avecJour(s, date, (j) => ({ ...j, pas: n }));

export const setSeance = (s, date, seance) =>
  marquer(
    avecJour(s, date, (j) => ({
      ...j,
      seance: seance ? { faite: !!seance.faite, minutes: seance.minutes || 0 } : undefined,
    })),
    date,
    '#seance',
    !seance,
    avait(s, date, 'seance')
  );

/** Ajoute (ou remplace, même id) un repas mangé. */
export const ajouterRepas = (s, date, repas) =>
  marquer(
    avecJour(s, date, (j) => ({
      ...j,
      repas: [...j.repas.filter((r) => !repas || r.id !== repas.id), { ...repas, mange: true }],
    })),
    date,
    repas && repas.id,
    false
  );

export const retirerRepas = (s, date, id) => {
  const jour = cleanSuivi(s).jours[date];
  return marquer(
    avecJour(s, date, (j) => ({ ...j, repas: j.repas.filter((r) => r.id !== id) })),
    date,
    id,
    true,
    !!jour && jour.repas.some((r) => r.id === id)
  );
};

/**
 * Repas coché ce jour-là. recetteId (facultatif) : une coche posée sur une autre recette du même créneau
 * (semaine recomposée depuis) ne compte pas.
 */
export const repasMange = (s, date, id, recetteId) =>
  !!(
    s &&
    s.jours &&
    s.jours[date] &&
    arr(s.jours[date].repas).some(
      (r) =>
        r.id === id && r.mange && !(recetteId && r.recetteId && String(recetteId) !== r.recetteId)
    )
  );

/** Bascule « Mangé » : ajouté (ou remplacé si la recette a changé) s'il n'y est pas, retiré sinon. */
export const basculerRepas = (s, date, repas) =>
  repasMange(s, date, repas.id, repas.recetteId)
    ? retirerRepas(s, date, repas.id)
    : ajouterRepas(s, date, repas);

/** Ajoute ou remplace la mesure d'une date. Valeurs vides ignorées. */
export function ajouterMesure(s, mesure) {
  const c = cleanSuivi(s);
  const m = cleanMesure(mesure);
  if (!m) return c;
  return cleanSuivi({ ...c, mesures: [...c.mesures.filter((x) => x.date !== m.date), m] });
}

export function ajouterPhoto(s, photo) {
  const c = cleanSuivi(s);
  const p = cleanPhoto(photo);
  if (!p) return c;
  // Une photo par date et par vue : la nouvelle remplace l'ancienne.
  return cleanSuivi({
    ...c,
    photos: [...c.photos.filter((x) => !(x.date === p.date && x.vue === p.vue)), p],
  });
}

export function retirerPhoto(s, date, vue) {
  const c = cleanSuivi(s);
  return cleanSuivi({ ...c, photos: c.photos.filter((x) => !(x.date === date && x.vue === vue)) });
}

/* ------------------------------------------ repas ------------------------------------------ */

/**
 * Glucides et lipides estimés quand la recette ne donne que kcal et protéines : l'énergie restante est
 * partagée à 55 % en glucides (4 kcal/g) et 45 % en lipides (9 kcal/g). Estimation indicative.
 */
export function estimerMacros(kcal, prot) {
  const k = Math.max(0, Number(kcal) || 0);
  const p = Math.max(0, Number(prot) || 0);
  const reste = Math.max(0, k - p * 4);
  return { gluc: r1((reste * 0.55) / 4), lip: r1((reste * 0.45) / 9) };
}

/**
 * Kcal et protéines d'un repas du plan pour une personne, comme Ma semaine (dayTotals, sides.js) : (portion servie +
 * accompagnement) x sa part. pour = { profile, personneId } (sans identifiant : personne principale). Sans personne
 * renseignée dans le profil : valeurs de la recette.
 */
export function apportsRepas(meal, recipe, side, pour) {
  const profile = pour && pour.profile;
  const personnes = activeMembers(profile);
  let echelle = 1;
  let part = 1;
  if (personnes.length) {
    echelle = recipePortionScale(profile, recipe);
    const id = pour.personneId;
    const qui = id ? personnes.find((x) => x.id === id) : principalMember(personnes);
    const cle = parseMealKey(meal && meal.key);
    if (qui && cle) part = facteurRepas(profile, qui, cle.day, cle.slot);
  }
  const total = (k) => ((Number(recipe && recipe[k]) || 0) * echelle + (Number(side && side[k]) || 0)) * part;
  return { kcal: total('kcal'), prot: total('protein') };
}

/** Entrée « Mangé » d'un repas du plan (id stable par créneau : menu:<clé du repas>). `pour` : voir apportsRepas. */
export function repasDuPlan(meal, recipe, titre, side, pour) {
  const { kcal, prot } = apportsRepas(meal, recipe, side, pour);
  return {
    id: `menu:${meal && meal.key ? meal.key : 'repas'}`,
    titre: titre || '',
    kcal: Math.round(kcal),
    prot: r1(prot),
    ...estimerMacros(kcal, prot),
    source: 'menu',
    mange: true,
    ...(recipe && recipe.id ? { recetteId: String(recipe.id) } : {}),
  };
}

/** Repas libre : recette choisie ou saisie rapide de kcal (id unique). */
export function repasLibre({ titre, kcal, prot, recetteId, now = Date.now() } = {}) {
  const k = Math.round(Number(kcal) || 0);
  const p = Number(prot) || 0;
  return {
    id: `libre:${now.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`,
    titre: titre || '',
    kcal: k,
    prot: r1(p),
    ...estimerMacros(k, p),
    source: 'libre',
    mange: true,
    ...(recetteId ? { recetteId: String(recetteId) } : {}),
  };
}

/* ------------------------------------------ jour effectif ------------------------------------------ */

/**
 * Données d'une journée, Muscu compris : poids (suivi, sinon pesée Muscu du jour), eau (suivi, sinon Muscu),
 * séance (suivi, sinon séance terminée du journal Muscu ce jour-là).
 * ext = { muscu: fiche Muscu (weights [{date,kg}], water {date:n}), log: séances [{date, startedAt, endedAt}] }
 */
export function jourEffectif(s, date, ext = {}) {
  const j = s && s.jours && s.jours[date] ? s.jours[date] : { repas: [] };
  const mu = estObjet(ext.muscu) ? ext.muscu : {};
  // Santé connectée (Apple Santé, Health Connect) : passe après tout ce que la personne a saisi.
  const sante = estObjet(ext.sante) && estObjet(ext.sante[date]) ? ext.sante[date] : {};
  const pesee = arr(mu.weights).find((w) => w && w.date === date && Number(w.kg) > 0);
  const eauMuscu =
    estObjet(mu.water) && Number(mu.water[date]) > 0 ? Math.round(Number(mu.water[date])) : 0;
  const seancesLog = arr(ext.log).filter(
    (x) => x && x.date === date && Number(x.endedAt) > Number(x.startedAt)
  );
  const minutesLog = seancesLog.reduce(
    (n, x) => n + Math.max(1, Math.round((x.endedAt - x.startedAt) / 60000)),
    0
  );
  // Eau bue notée dans Apple Santé / Health Connect (ml -> verres de 25 cl). Reprise seulement quand rien
  // n'a été noté ce jour-là (ni ici ni dans Muscu) : jamais ajoutée par-dessus une saisie, donc jamais comptée
  // deux fois. Dès qu'un verre est ajouté ou retiré, la valeur affichée devient la saisie du jour (addEau).
  const eauSante = Number(sante.eauMl) > 0 ? Math.min(40, Math.round(Number(sante.eauMl) / 250)) : 0;
  const montre = estObjet(sante.seances) && Number(sante.seances.minutes) > 0 ? sante.seances : null;
  let seance = { faite: false, minutes: 0, source: null };
  if (j.seance) seance = { ...j.seance, source: 'suivi' };
  else if (seancesLog.length) seance = { faite: true, minutes: minutesLog, source: 'muscu' };
  return {
    date,
    poids:
      j.poids !== undefined ? j.poids : pesee ? Number(pesee.kg) : sante.poidsKg ? sante.poidsKg : undefined,
    poidsSource:
      j.poids !== undefined ? 'suivi' : pesee ? 'muscu' : sante.poidsKg ? 'sante' : null,
    eau: j.eau !== undefined ? j.eau : eauMuscu > 0 ? eauMuscu : eauSante,
    eauSource: j.eau !== undefined ? 'suivi' : eauMuscu > 0 ? 'muscu' : eauSante > 0 ? 'sante' : null,
    sommeilH: j.sommeilH !== undefined ? j.sommeilH : sante.sommeilH ? sante.sommeilH : undefined,
    humeur: j.humeur,
    repas: arr(j.repas).filter((r) => r.mange),
    seance,
    pas: j.pas !== undefined ? j.pas : sante.pas ? sante.pas : undefined,
    kcalActives: sante.kcalActives || 0,
    // Lu seulement dans la santé connectée (rien à saisir). Séances de la montre à part des séances Muscu.
    fcRepos: Number(sante.fcRepos) > 0 ? Number(sante.fcRepos) : undefined,
    masseGrasse: Number(sante.masseGrasse) > 0 ? Number(sante.masseGrasse) : undefined,
    distanceKm: Number(sante.distanceKm) > 0 ? Number(sante.distanceKm) : undefined,
    seancesMontre: montre
      ? {
          nombre: Number(montre.nombre) || 1,
          minutes: Math.round(Number(montre.minutes)),
          kcal: Number(montre.kcal) || 0,
        }
      : undefined,
  };
}

/** Dernier poids connu jusqu'à `date` comprise (suivi et Muscu), sinon `defaut`. */
export function dernierPoids(s, date, ext = {}, defaut) {
  const pts = pointsPoids(s, ext).filter((p) => p.date <= date);
  return pts.length ? pts[pts.length - 1].kg : defaut;
}

/** Toutes les pesées triées [{ date, kg }] : suivi d'abord, sinon Muscu, une par date. */
export function pointsPoids(s, ext = {}) {
  const map = new Map();
  for (const [d, v] of Object.entries(estObjet(ext.sante) ? ext.sante : {}))
    if (estDate(d) && v && Number(v.poidsKg) > 0) map.set(d, Number(v.poidsKg));
  for (const w of arr(ext.muscu && ext.muscu.weights))
    if (w && estDate(w.date) && Number(w.kg) > 0) map.set(w.date, Number(w.kg));
  for (const [d, j] of Object.entries((s && s.jours) || {}))
    if (j && j.poids !== undefined) map.set(d, j.poids);
  return [...map.entries()]
    .map(([date, kg]) => ({ date, kg }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/* ------------------------------------ pesées et eau communes avec Muscu ------------------------------------ */

/**
 * Fiche Muscu vue avec le suivi : les pesées et verres d'eau du suivi (saisis dans « Aujourd'hui » ou dans
 * Muscu) s'ajoutent à ceux restés dans la fiche ; pour une même date, le suivi l'emporte. La fiche stockée
 * n'est jamais modifiée : rend la même fiche si le suivi n'apporte rien.
 */
export function ficheMuscuAvecSuivi(fiche, s) {
  if (!estObjet(fiche)) return fiche;
  const jours = s && estObjet(s.jours) ? s.jours : {};
  const parDate = new Map();
  for (const w of arr(fiche.weights))
    if (w && estDate(w.date) && Number(w.kg) > 0) parDate.set(w.date, Number(w.kg));
  const water = estObjet(fiche.water) ? { ...fiche.water } : {};
  let change = false;
  for (const d of Object.keys(jours)) {
    const j = jours[d];
    if (!estDate(d) || !estObjet(j)) continue;
    const kg = nombre(j.poids, 30, 300);
    if (kg !== undefined) {
      parDate.set(d, r1(kg));
      change = true;
    }
    const eau = nombre(j.eau, 0, 40);
    if (eau !== undefined) {
      if (Math.round(eau) > 0) water[d] = Math.round(eau);
      else delete water[d];
      change = true;
    }
  }
  if (!change) return fiche;
  const weights = [...parDate.entries()]
    .map(([date, kg]) => ({ date, kg }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { ...fiche, weights, water };
}

/** Poids tapé au clavier ('72,5', '72.5') -> kg arrondi au dixième, ou null hors de 20 à 400 kg. */
export function lirePoidsSaisi(txt) {
  const n = nombre(typeof txt === 'string' ? txt.trim() : txt, 20, 400);
  return n === undefined ? null : r1(n);
}

/**
 * Pesée à enregistrer après un rendu : seulement un brouillon saisi sur le jour affiché.
 * Jour changé depuis le rendu précédent (dateBrouillon différente) ou brouillon vide : rien en attente,
 * pour qu'une valeur ajustée sur un jour ne soit jamais écrite sur un autre.
 */
export function peseeEnAttente(dateBrouillon, date, kg) {
  if (kg === null || kg === undefined || !date || dateBrouillon !== date) return null;
  return { date, kg };
}

/** Appui long sur - ou + : délai avant la n-ième répétition (de plus en plus court, 40 ms au plus vite). */
export const delaiRepetition = (n) =>
  Math.max(40, Math.round(320 * Math.pow(0.82, Math.max(0, Number(n) || 0))));

/* ------------------------------------------ repas en un geste ------------------------------------------ */

/** « Tout le plan du jour mangé » : chaque repas du plan (entrées repasDuPlan) pas encore coché est coché. */
export function toutLePlanMange(s, date, repasPlan) {
  let next = cleanSuivi(s);
  for (const r of arr(repasPlan)) {
    if (!estObjet(r) || !r.id || repasMange(next, date, r.id, r.recetteId)) continue;
    next = ajouterRepas(next, date, r);
  }
  return next;
}

/** Repas libres mangés la veille de `date`. */
export const libresDeLaVeille = (s, date) => {
  const veille = decaler(date, -1);
  const j = veille && s && s.jours ? s.jours[veille] : null;
  return arr(j && j.repas).filter((r) => r && r.source === 'libre' && r.mange !== false);
};

/**
 * « Comme hier » : les repas libres de la veille recopiés sur `date` (nouveaux identifiants). Un repas déjà
 * présent ce jour-là (même titre, mêmes kcal) n'est pas recopié une seconde fois.
 */
export function commeHier(s, date, now = Date.now()) {
  let next = cleanSuivi(s);
  const hier = libresDeLaVeille(next, date);
  hier.forEach((r, i) => {
    const deja = arr(next.jours[date] && next.jours[date].repas).some(
      (x) => x.source === 'libre' && x.titre === r.titre && x.kcal === r.kcal
    );
    if (deja) return;
    next = ajouterRepas(next, date, {
      ...r,
      id: `libre:${now.toString(36)}${i.toString(36)}h`,
      source: 'libre',
    });
  });
  return next;
}

/* ------------------------------------------ export CSV ------------------------------------------ */

const champCsv = (v) => {
  if (v === undefined || v === null) return '';
  const t = String(v);
  return /[",;\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const ligneCsv = (cols) => cols.map(champCsv).join(',');
const dateLocale = (ms) => {
  const d = new Date(ms);
  return Number.isFinite(d.getTime()) ? dateDe(d) : '';
};

/**
 * Séances et suivi en texte CSV (virgules, point décimal). `l` : libellés traduits { seances, suivi, date,
 * seance, duree, series, volume, poids, eau, sommeil, humeur, kcal, faite }. ext = { muscu, log }.
 */
export function exporterCsv(s, ext = {}, l = {}) {
  const lib = (k) => (typeof l[k] === 'string' && l[k] ? l[k] : k);
  const out = [
    lib('seances'),
    ligneCsv([lib('date'), lib('seance'), lib('duree'), lib('series'), lib('volume')]),
  ];
  const log = arr(ext.log)
    .filter((x) => x && Number(x.endedAt) > Number(x.startedAt))
    .sort((a, b) => a.startedAt - b.startedAt);
  for (const x of log) {
    let series = 0;
    let volume = 0;
    for (const e of arr(x.exercises))
      for (const st of arr(e && e.sets)) {
        if (!st || !st.done) continue;
        series++;
        volume += (Number(st.reps) || 0) * (Number(st.kg) || 0);
      }
    out.push(
      ligneCsv([
        x.date || dateLocale(x.startedAt),
        x.name || x.split || x.dayId || '',
        Math.max(1, Math.round((x.endedAt - x.startedAt) / 60000)),
        series,
        Math.round(volume),
      ])
    );
  }
  out.push('');
  out.push(lib('suivi'));
  out.push(
    ligneCsv([
      lib('date'),
      lib('poids'),
      lib('eau'),
      lib('sommeil'),
      lib('humeur'),
      lib('kcal'),
      lib('faite'),
    ])
  );
  const c = cleanSuivi(s);
  const mu = estObjet(ext.muscu) ? ext.muscu : {};
  const dates = new Set(Object.keys(c.jours));
  for (const w of arr(mu.weights)) if (w && estDate(w.date)) dates.add(w.date);
  if (estObjet(mu.water)) for (const d of Object.keys(mu.water)) if (estDate(d)) dates.add(d);
  for (const x of log) if (estDate(x.date)) dates.add(x.date);
  for (const d of [...dates].sort()) {
    const j = jourEffectif(c, d, { muscu: mu, log });
    out.push(
      ligneCsv([
        d,
        j.poids !== undefined ? j.poids : '',
        j.eau || '',
        j.sommeilH !== undefined ? j.sommeilH : '',
        j.humeur !== undefined ? j.humeur : '',
        totauxJour(j).kcal || '',
        j.seance.faite ? j.seance.minutes || 1 : '',
      ])
    );
  }
  return out.join('\n');
}

/** Totaux mangés d'un jour : { kcal, prot, gluc, lip, n }. */
export function totauxJour(jour) {
  const t = { kcal: 0, prot: 0, gluc: 0, lip: 0, n: 0 };
  for (const r of arr(jour && jour.repas)) {
    if (!r || r.mange === false) continue;
    t.kcal += Number(r.kcal) || 0;
    t.prot += Number(r.prot) || 0;
    t.gluc += Number(r.gluc) || 0;
    t.lip += Number(r.lip) || 0;
    t.n++;
  }
  return { kcal: Math.round(t.kcal), prot: r1(t.prot), gluc: r1(t.gluc), lip: r1(t.lip), n: t.n };
}

/**
 * Objectifs du jour. besoins = muscuNeeds(fiche) ou null ; entrainement = jour de séance prévu.
 * Sans besoins personnels, aucun objectif de calories : les kcal du menu prévu n'en sont pas un.
 * eauL : objectif d'eau de la fiche en litres (eauViseeLe) ; sans lui, 35 ml par kilo, sinon 2 L.
 * -> { kcal, prot, gluc, lip, eauVerres } (0 = inconnu)
 */
export function objectifsJour(besoins, entrainement, poidsKg, kcalActives = 0, eauL = null) {
  const b = estObjet(besoins) ? (entrainement ? besoins.train : besoins.rest) || besoins : null;
  // Jour de séance : le besoin « train » contient déjà la dépense de la séance, la montre la mesure aussi.
  const surplusSeance =
    entrainement && estObjet(besoins) && estObjet(besoins.train) && estObjet(besoins.rest)
      ? (Number(besoins.train.kcal) || 0) - (Number(besoins.rest.kcal) || 0)
      : 0;
  const litres =
    Number(eauL) > 0 ? Number(eauL) : Number(poidsKg) > 0 ? r1((Number(poidsKg) * 35) / 1000) : 2;
  return {
    kcal: kcalAvecActives(b ? b.kcal : 0, kcalActives, surplusSeance),
    prot: b ? Math.round(Number(b.protein) || 0) : 0,
    gluc: b ? Math.round(Number(b.carbs) || 0) : 0,
    lip: b ? Math.round(Number(b.fat) || 0) : 0,
    eauVerres: verresEau(litres),
  };
}

/** Nombre de repas prévus du plan (repasPrevus) cochés « Mangé » ce jour-là. */
export const repasPrevusManges = (s, date, prevus) =>
  arr(prevus).filter((x) => repasMange(s, date, `menu:${x.key}`, x.recipeId)).length;

/** Sans objectif personnel : « 0 kcal · 0 sur 2 repas » (kcal mangées, repas prévus mangés). */
export const texteKcalSansObjectif = (t, kcal, manges, prevus) =>
  t('suivi.kcalSeul', { mange: kcal, defaultValue: '{{mange}} kcal' }) +
  (prevus > 0
    ? ` · ${t('suivi.repasSur', { x: manges, count: prevus, defaultValue: '{{x}} / {{count}}' })}`
    : '');

/**
 * Ce qui a été accompli : [{ cle, ok }] pour seance, repas, eau, pesee.
 * Jour de repos : la coche compte comme faite (séance faite quand même : elle s'affiche « Séance faite »). Sans repas prévus : au moins un repas suivi.
 * Jour réussi : au moins 3 coches sur 4, dont les repas et l'eau (jamais la pesée et la séance seules).
 */
export function accomplissements(jour, objectifs, { prevus = 0, entrainement = false } = {}) {
  const manges = arr(jour && jour.repas).filter((r) => r && r.mange !== false);
  const menuManges = manges.filter((r) => r.source === 'menu').length;
  const items = [
    {
      cle: 'seance',
      ok: entrainement ? !!(jour && jour.seance && jour.seance.faite) : true,
      repos: !entrainement && !(jour && jour.seance && jour.seance.faite),
    },
    {
      cle: 'repas',
      ok: prevus > 0 ? menuManges >= prevus || manges.length >= prevus : manges.length > 0,
      x: prevus > 0 ? Math.min(menuManges, prevus) : manges.length,
      y: prevus,
    },
    {
      cle: 'eau',
      ok: !!(objectifs && objectifs.eauVerres > 0 && jour && jour.eau >= objectifs.eauVerres),
    },
    { cle: 'pesee', ok: !!(jour && jour.poids !== undefined) },
  ];
  const n = items.filter((x) => x.ok).length;
  const ok = (cle) => items.some((x) => x.cle === cle && x.ok);
  return { items, n, reussi: n >= 3 && ok('repas') && ok('eau') };
}

/**
 * Série de jours réussis jusqu'à `today` : estReussi(date) -> bool. Aujourd'hui pas encore réussi ne
 * casse pas la série (elle compte jusqu'à hier). max : borne de recherche.
 */
export function serieJours(estReussi, today, max = 400) {
  if (!estDate(today) || typeof estReussi !== 'function') return 0;
  let d = estReussi(today) ? today : decaler(today, -1);
  let n = 0;
  while (d && n < max && estReussi(d)) {
    n++;
    d = decaler(d, -1);
  }
  return n;
}

/* ------------------------------------------ contexte d'une journée ------------------------------------------ */

/** Rang du jour dans la semaine (0 = lundi). */
export const rangSemaine = (date) => {
  const d = parseDate(date);
  return d ? (d.getDay() + 6) % 7 : -1;
};

/** Repas prévus du plan à cette date (recette choisie, pas les repas libres), dans l'ordre du plan. */
export function repasPrevus(plan, date) {
  if (!plan || !estDate(plan.weekStart)) return [];
  return arr(plan.meals).filter(
    (m) => estObjet(m) && !m.free && m.recipeId && dateDuRepas(plan.weekStart, m.day) === date
  );
}

// Calculs de la fiche Muscu gardés par fiche (un tableau sur un an appelle contexteJour 365 fois).
const ficheCache = new WeakMap();
const eauCache = new WeakMap();
// Sans poids connu : la carte Eau reste visible, sinon la journée ne pourrait jamais être réussie.
const EAU_SANS_POIDS_L = 2;
function infosFiche(fiche) {
  if (!estObjet(fiche)) return { complete: false, besoins: null, poids: undefined, jours: [] };
  let x = ficheCache.get(fiche);
  if (!x) {
    try {
      const complete = muscuComplete(fiche);
      x = complete
        ? {
            complete,
            besoins: muscuNeeds(fiche),
            poids: currentWeight(fiche),
            jours: trainingWeekdays(fiche),
          }
        : {
            complete,
            besoins: null,
            poids: undefined,
            // Démarrage Muscu fait sans les mesures : les jours de séance sont connus quand même.
            jours: fiche.trainDays != null ? trainingWeekdays(fiche) : [],
          };
    } catch {
      x = { complete: false, besoins: null, poids: undefined, jours: [] };
    }
    ficheCache.set(fiche, x);
  }
  return x;
}

/** Jour de séance prévu par la fiche Muscu (démarrage Muscu pas fait : aucun). */
export function entrainementLe(fiche, date) {
  return infosFiche(fiche).jours.includes(rangSemaine(date));
}

/**
 * Objectif d'eau du jour en litres (2 L sans poids connu, null sans fiche) : règle unique de la carte Eau de Muscu et du suivi.
 * Jour de séance : séance faite ce jour-là, sinon séance déplacée, passée, ou jour prévu par la fiche.
 */
export function eauViseeLe(fiche, log, date) {
  if (!estObjet(fiche)) return null;
  const move = estObjet(fiche.moves) ? fiche.moves[date] : null;
  const seance =
    arr(log).some((x) => x && x.date === date) ||
    (move ? move !== 'rest' && move !== SKIP : entrainementLe(fiche, date));
  let x = eauCache.get(fiche);
  if (!x) {
    x = {
      repos: waterGoalL(fiche, false) || EAU_SANS_POIDS_L,
      seance: waterGoalL(fiche, true) || EAU_SANS_POIDS_L,
    };
    eauCache.set(fiche, x);
  }
  return seance ? x.seance : x.repos;
}

/**
 * Tout ce qu'il faut pour une journée : { jour, objectifs, entrainement, prevus, acc, eauVisee }.
 * eauVisee : objectif d'eau de la fiche (null sans fiche ; objectifs.eauVerres a alors un repli).
 * o = { muscu, log, plan, sante }.
 */
export function contexteJour(s, date, o = {}) {
  const fiche = o.muscu || null;
  const jour = jourEffectif(s, date, { muscu: fiche, log: o.log, sante: o.sante });
  const entrainement = entrainementLe(fiche, date);
  const prevus = repasPrevus(o.plan, date);
  const { besoins, poids } = infosFiche(fiche);
  const eauVisee = eauViseeLe(fiche, o.log, date);
  const objectifs = objectifsJour(
    besoins,
    entrainement,
    jour.poids || poids,
    jour.kcalActives,
    eauVisee
  );
  const acc = accomplissements(jour, objectifs, { prevus: prevus.length, entrainement });
  return { jour, objectifs, entrainement, prevus, acc, eauVisee };
}

/* ------------------------------------------ tableau de suivi ------------------------------------------ */

/**
 * Tendance lissée : moyenne mobile des pesées des 7 derniers jours (jour compris).
 * points [{ date, kg }] triés -> [{ date, kg, lisse }].
 */
export function tendancePoids(points, fenetre = 7) {
  const pts = arr(points).filter((p) => p && estDate(p.date) && Number(p.kg) > 0);
  return pts.map((p) => {
    const l = pts.filter((q) => q.date <= p.date && ecartJours(q.date, p.date) < fenetre);
    return {
      date: p.date,
      kg: p.kg,
      lisse: r1(l.reduce((n, q) => n + Number(q.kg), 0) / l.length),
    };
  });
}

/**
 * Tranches d'une vue : jour (24 h = 1 tranche, aujourd'hui), semaine (7 jours), mois (30 jours),
 * annee (12 mois). -> [{ cle, debut, fin }] du plus ancien au plus récent.
 */
export function tranches(vue, today) {
  if (!estDate(today)) return [];
  if (vue === 'jour') return [{ cle: today, debut: today, fin: today }];
  if (vue === 'semaine' || vue === 'mois') {
    const n = vue === 'semaine' ? 7 : 30;
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      const d = decaler(today, -i);
      out.push({ cle: d, debut: d, fin: d });
    }
    return out;
  }
  if (vue === 'annee') {
    const [y, m] = today.split('-').map(Number);
    const out = [];
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(y, m - 1 - i, 1);
      const debut = dateDe(dt);
      const fin = dateDe(new Date(dt.getFullYear(), dt.getMonth() + 1, 0));
      out.push({ cle: debut.slice(0, 7), debut, fin: fin > today ? today : fin });
    }
    return out;
  }
  return [];
}

const moyenne = (l) => (l.length ? l.reduce((n, x) => n + x, 0) / l.length : null);

/**
 * Agrège les jours d'une tranche. jourDe(date) -> jour effectif (avec kcal mangées via totauxJour),
 * objectifDe(date) -> kcal visées. Moyennes sur les jours renseignés seulement ; séances = total.
 * -> { poids, kcal, kcalObjectif, seances, minutes, eau, sommeil, humeur, jours (renseignés),
 *      fcRepos, masseGrasse, distance (moyennes), seancesMontre, minutesMontre (totaux) }
 */
export function agregerTranche(t, jourDe, objectifDe = () => 0) {
  const poids = [];
  const kcal = [];
  const obj = [];
  const eau = [];
  const som = [];
  const hum = [];
  const fc = [];
  const gras = [];
  const dist = [];
  let seancesMontre = 0;
  let minutesMontre = 0;
  let seances = 0;
  let minutes = 0;
  let jours = 0;
  for (let d = t.debut; d && d <= t.fin; d = decaler(d, 1)) {
    const j = jourDe(d);
    if (!j) continue;
    let renseigne = false;
    if (j.poids !== undefined) {
      poids.push(j.poids);
      renseigne = true;
    }
    const tot = totauxJour(j);
    if (tot.n > 0) {
      kcal.push(tot.kcal);
      const o = Number(objectifDe(d)) || 0;
      if (o > 0) obj.push(o);
      renseigne = true;
    }
    if (j.eau > 0) {
      eau.push(j.eau);
      renseigne = true;
    }
    if (j.sommeilH !== undefined) {
      som.push(j.sommeilH);
      renseigne = true;
    }
    if (j.humeur !== undefined) {
      hum.push(j.humeur);
      renseigne = true;
    }
    if (j.seance && j.seance.faite) {
      seances++;
      minutes += Number(j.seance.minutes) || 0;
      renseigne = true;
    }
    if (renseigne) jours++;
    if (j.fcRepos !== undefined) fc.push(j.fcRepos);
    if (j.masseGrasse !== undefined) gras.push(j.masseGrasse);
    if (j.distanceKm !== undefined) dist.push(j.distanceKm);
    if (j.seancesMontre) {
      seancesMontre += Number(j.seancesMontre.nombre) || 0;
      minutesMontre += Number(j.seancesMontre.minutes) || 0;
    }
  }
  const rnd = (x, f = r1) => (x === null ? null : f(x));
  return {
    poids: rnd(moyenne(poids)),
    kcal: rnd(moyenne(kcal), Math.round),
    kcalObjectif: rnd(moyenne(obj), Math.round),
    seances,
    minutes,
    eau: rnd(moyenne(eau)),
    sommeil: rnd(moyenne(som)),
    humeur: rnd(moyenne(hum)),
    jours,
    fcRepos: rnd(moyenne(fc), Math.round),
    masseGrasse: rnd(moyenne(gras)),
    distance: rnd(moyenne(dist)),
    seancesMontre,
    minutesMontre,
  };
}

/** Série complète d'une vue : [{ ...tranche, ...agrégats }]. */
export function serieVue(vue, today, jourDe, objectifDe) {
  return tranches(vue, today).map((t) => ({ ...t, ...agregerTranche(t, jourDe, objectifDe) }));
}

/** Mesures et poids côte à côte : { avant, apres, ecarts: { champ: apres - avant } }. */
export function comparer(avant, apres) {
  const a = estObjet(avant) ? avant : {};
  const b = estObjet(apres) ? apres : {};
  const ecarts = {};
  for (const k of [...MESURES, 'poids']) {
    if (Number.isFinite(a[k]) && Number.isFinite(b[k])) ecarts[k] = r1(b[k] - a[k]);
  }
  return { avant: a, apres: b, ecarts };
}

/** Mesure la plus proche avant ou à `date` (sinon la première après). */
export function mesureVers(s, date) {
  const l = arr(s && s.mesures);
  if (!l.length) return null;
  const avant = l.filter((m) => m.date <= date);
  return avant.length ? avant[avant.length - 1] : l[0];
}

/** Dates qui ont une photo ou une mesure (pour choisir Avant et Après), triées. */
export function datesAvantApres(s) {
  const set = new Set();
  for (const p of arr(s && s.photos)) set.add(p.date);
  for (const m of arr(s && s.mesures)) set.add(m.date);
  return [...set].sort();
}

/**
 * Dates affichées dans « Avant / après » : « après » est toujours plus récent que « avant », jamais la même date.
 * Une seule date (premier jour) : elle sert d'« avant » et « après » reste vide (null).
 */
export function choisirAvantApres(dates, avant, apres) {
  const l = arr(dates);
  if (l.length < 2) return { avant: l[0] || null, apres: null };
  const derniere = l[l.length - 1];
  const a = l.includes(avant) && avant < derniere ? avant : l[0];
  return { avant: a, apres: l.includes(apres) && apres > a ? apres : derniere };
}

/* ------------------------------------------ stockage ------------------------------------------ */

// Mémoire, par personne ('' = personne principale) : dernière valeur connue et écouteurs.
const caches = new Map();
let file = Promise.resolve();
// Valeur illisible déjà copiée de côté : une seule copie, pas une par lecture.
let brutSauve = null;
const ecouteurs = new Map();
const cle = (personneId) => (typeof personneId === 'string' && personneId ? personneId : '');

/** Dernière valeur connue (null avant la première lecture). */
export const suiviEnMemoire = (personneId) => caches.get(cle(personneId)) || null;

/** fn(suivi) après chaque écriture ou relecture. Rend la fonction de désabonnement. */
export function ecouterSuivi(fn, personneId) {
  const k = cle(personneId);
  if (!ecouteurs.has(k)) ecouteurs.set(k, new Set());
  ecouteurs.get(k).add(fn);
  return () => {
    const l = ecouteurs.get(k);
    if (l) l.delete(fn);
  };
}
function prevenir(v, personneId) {
  const l = ecouteurs.get(cle(personneId));
  if (!l) return;
  for (const fn of [...l]) {
    try {
      fn(v);
    } catch {
      /* un écouteur en erreur n'arrête pas les autres */
    }
  }
}

async function lireBrut() {
  const cache = caches.get('');
  let raw = null;
  try {
    raw = await AsyncStorage.getItem(SUIVI_KEY);
  } catch {
    return { ok: false, value: cache || defaultSuivi() };
  }
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: defaultSuivi() };
  try {
    const parsed = JSON.parse(raw);
    if (estObjet(parsed) && Number.isInteger(parsed.v) && parsed.v > SUIVI_VERSION)
      return { ok: false, value: cleanSuivi(parsed), why: 'future' };
    return { ok: true, value: cleanSuivi(parsed) };
  } catch {
    // Illisible : copie de secours avant toute écriture, jamais perdue. Copie impossible : rien n'est écrit.
    if (brutSauve !== raw) {
      try {
        await AsyncStorage.setItem(`${SUIVI_KEY}_BAK_${Date.now()}`, raw);
        brutSauve = raw;
      } catch {
        return { ok: false, value: defaultSuivi(), why: 'corrupt' };
      }
    }
    return { ok: true, value: defaultSuivi() };
  }
}

/** Lecture tolérante (relit le stockage, par exemple après une synchro). */
export function lireSuivi(personneId) {
  const k = cle(personneId);
  if (k) {
    // Autre personne : MENUS_PERSONNES (lecture tolérante faite par le stockage).
    return loadSuiviPersonne(k)
      .catch(() => null)
      .then((raw) => {
        const v = cleanSuivi(raw);
        caches.set(k, v);
        prevenir(v, k);
        return v;
      });
  }
  const p = file.then(async () => {
    const r = await lireBrut();
    caches.set('', r.value);
    prevenir(r.value);
    return r.value;
  });
  file = p.catch(() => {});
  return p;
}

/**
 * Modifie le suivi : fn(suivi) -> nouveau suivi. Écritures en file (aucune course). Rend la valeur
 * écrite (ou celle d'avant si l'écriture échoue ; rien n'est écrit sur une donnée d'une version plus récente).
 */
export function modifierSuivi(fn, personneId) {
  const k = cle(personneId);
  if (k) {
    return modifierSuiviPersonne(k, (cur) => cleanSuivi(fn(cleanSuivi(cur))))
      .catch(() => ({ ok: false, value: null }))
      .then((r) => {
        if (!r || !r.ok) return caches.get(k) || cleanSuivi(r && r.value);
        const next = cleanSuivi(r.value);
        caches.set(k, next);
        prevenir(next, k);
        return next;
      });
  }
  const p = file.then(async () => {
    const r = await lireBrut();
    if (!r.ok) return r.value;
    let next;
    try {
      next = cleanSuivi(fn(r.value));
    } catch {
      return r.value;
    }
    try {
      await AsyncStorage.setItem(SUIVI_KEY, JSON.stringify(next));
    } catch {
      return r.value;
    }
    caches.set('', next);
    prevenir(next);
    return next;
  });
  file = p.catch(() => {});
  return p;
}

/**
 * Bascule « Mangé » d'un repas du plan (même fonction pour l'écran Aujourd'hui et la carte du repas). `profile` :
 * foyer, pour les kcal de la portion de la personne.
 */
export const basculerRepasPlan = (date, meal, recipe, titre, side, personneId, profile) =>
  modifierSuivi(
    (s) =>
      basculerRepas(s, date, repasDuPlan(meal, recipe, titre, side, { profile, personneId })),
    personneId
  );

/**
 * « Mangé » posé à la fin du mode cuisine : ajouté seulement s'il n'est pas déjà coché pour ce plat (jamais
 * retiré, contrairement à la bascule de la carte).
 */
export const marquerRepasPlan = (date, meal, recipe, titre, side, personneId, profile) =>
  modifierSuivi(
    (s) =>
      repasMange(s, date, `menu:${meal && meal.key}`, recipe && recipe.id)
        ? s
        : ajouterRepas(
            s,
            date,
            repasDuPlan(meal, recipe, titre, side, { profile, personneId })
          ),
    personneId
  );

/** Réservé aux tests : remet la mémoire à zéro. */
export function _reinitialiserSuivi() {
  caches.clear();
  file = Promise.resolve();
  brutSauve = null;
  ecouteurs.clear();
}
