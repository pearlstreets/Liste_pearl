// Section Muscu : besoins, poids idéal, journée type et aliments en grammes pour un objectif sportif
// (prise de masse, sèche, recomposition, maintien). Module pur : aucun React, aucun stockage, jamais
// d'exception. Estimation indicative, pas un avis médical.
//
// Fiche (stockée à part, clé MENUS_MUSCU) : { sex 'f'|'m', age, heightCm, weightKg, bodyFat (% facultatif),
// job 'assis'|'debout'|'physique', trainDays 0-7, trainMin 30-150, trainHour 5-23, wakeHour 4-12,
// goal 'masse'|'seche'|'recompo'|'maintien', pace 'doux'|'standard'|'rapide', meals 3-6,
// level 'debutant'|'intermediaire'|'avance', place 'salle'|'maison'|'poids-corps',
// weights [{ date 'AAAA-MM-JJ', kg }] }.
import NUTRIENTS from '../../data/menus/nutrients.json';
import { estObjet, arr } from './util';
import { cleanHome, defaultHome, DEFAULT_WEEKDAYS, bestTrainingHours } from './muscuSetup';
import { cleanCustomExercises } from './muscuExercises';
import { cleanOverride } from './muscuProgramme';
import { CASHER, estCasher } from './casher';
import { uneParPlat } from './variantes';
import { GOAL_TO_MUSCU, MUSCU_TO_GOAL, memberWithMoi, cleanMember } from './needs';

export const SEXES = ['f', 'm'];
export const JOBS = ['assis', 'debout', 'physique'];
export const GOALS = ['masse', 'seche', 'recompo', 'maintien'];
export const PACES = ['doux', 'standard', 'rapide'];
export const TRAIN_MINUTES = [45, 60, 75, 90, 120];
export const MEALS_CHOICES = [3, 4, 5, 6];
export const LEVELS = ['debutant', 'intermediaire', 'avance'];
/** Ce que la personne veut faire : musculation, yoga, ou les deux dans la semaine. */
export const ACTIVITES = ['muscu', 'yoga', 'deux'];
/**
 * Champs de la fiche à écrire quand l'activité change. Passage au yoga avec l'objectif de départ jamais choisi :
 * maintien (pas de calories pour prendre du muscle). Tout autre objectif, choisi ou venu des Menus, ne bouge pas.
 */
export function champsActivite(fiche, activite) {
  const f = estObjet(fiche) ? fiche : {};
  const depart = !f.goalChosen && !muscuComplete(f) && (f.goal || 'masse') === 'masse';
  return activite === 'yoga' && f.activite !== 'yoga' && depart ? { activite, goal: 'maintien' } : { activite };
}
export const PLACES = ['salle', 'maison', 'mixte'];
export const FOCUS = [
  'pectoraux',
  'dos',
  'epaules',
  'biceps',
  'triceps',
  'abdos',
  'quadriceps',
  'ischios',
  'fessiers',
  'mollets',
  'avant-bras',
  'trapezes',
  'lombaires',
  'adducteurs',
  'obliques',
];
export const WEIGHTS_MAX = 120;

const KCAL_PER_KG = 7700; // énergie d'un kilo de masse corporelle (repère courant)

const entre = (v, min, max) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};
const parmi = (v, liste, def) => (liste.includes(v) ? v : def);
const r5 = (n) => Math.round(n / 5) * 5;
const r10 = (n) => Math.round(n / 10) * 10;
const r1 = (n) => Math.round(n * 10) / 10;

export function defaultMuscu() {
  return {
    sex: null,
    animPerso: null, // personnage des animations ('f' ou 'm') ; null : celui du sexe de la fiche
    age: null,
    heightCm: null,
    weightKg: null,
    bodyFat: null,
    job: 'assis',
    trainDays: 4,
    trainMin: 60,
    trainHour: 18,
    wakeHour: 7,
    goal: 'masse',
    goalChosen: false, // objectif choisi (démarrage, réglages, menus) : transmis aux menus même sans mesures
    pace: 'standard',
    meals: 4,
    level: 'debutant',
    place: 'salle',
    activite: 'muscu', // ACTIVITES : muscu, yoga ou les deux (anciennes fiches : muscu)
    home: defaultHome(),
    gymDays: 2, // en « mixte » : séances en salle par semaine
    focus: [], // muscles prioritaires ; vide = tout le corps
    sleepHour: 23,
    rhythmSet: false, // vrai dès que réveil, coucher ou travail ont été touchés
    workStart: null,
    workEnd: null,
    trainWeekdays: null, // jours d'entraînement (0 = lundi) ; null = répartis selon trainDays
    weights: [],
    // Additifs (anciennes fiches : valeurs par défaut) :
    moves: {}, // séances déplacées { 'AAAA-MM-JJ': dayId | 'rest' } (lib/menus/muscuMoves.js)
    water: {}, // verres de 25 cl bus { 'AAAA-MM-JJ': n }, 30 jours au plus
    kcalOffset: 0, // ajustement calorique appliqué (-400..+400 kcal par jour), sur les glucides
    kcalOffsetDate: null, // date d'application 'AAAA-MM-JJ'
    kcalUndo: null, // { offset, date } d'avant la dernière application (« Annuler »)
    customEx: [], // exercices créés par la personne (lib/menus/muscuExercises.js, cleanCustomExercises)
    repos: { poly: null, iso: null }, // repos par défaut (s) ; null = selon l'exercice
    // consignes passagères de la barre « Demander » (lib/menus/muscuProgramme.js, cleanOverride)
    override: { muscles: [], until: null, equip: [], equipDate: null },
    // reprise après une absence (lib/menus/reprise.js) : épisode (date de la dernière séance avant
    // l'absence), carte vue, charges gardées (« Garder mes charges »)
    reprise: { cle: null, vu: false, garder: false },
  };
}

/** Réglage de reprise assaini : { cle, vu, garder }. */
function cleanReprise(v) {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const cle = typeof o.cle === 'string' && DATE_RE.test(o.cle) ? o.cle : null;
  return { cle, vu: !!cle && o.vu === true, garder: !!cle && o.garder === true };
}

/** Repos par défaut assaini : secondes (15 à 600) ou null (automatique). */
function cleanRepos(v) {
  const one = (x) => {
    const n = entre(x, 15, 600);
    return n === null ? null : Math.round(n / 5) * 5;
  };
  return estObjet(v) ? { poly: one(v.poly), iso: one(v.iso) } : { poly: null, iso: null };
}

export const KCAL_OFFSET_MAX = 400;
export const WATER_GLASS_L = 0.25;
// 13 semaines gardées (MOVES_KEEP_DAYS) : un déplacement écrit deux jours.
const MOVES_MAX = 200;
const WATER_DAYS = 30;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Fiche assainie (valeurs inconnues = défaut, mesures hors bornes = null). */
export function cleanMuscu(v) {
  const d = defaultMuscu();
  if (!estObjet(v)) return d;
  const age = entre(v.age, 14, 100);
  const h = entre(v.heightCm, 120, 230);
  const w = entre(v.weightKg, 30, 300);
  const bf = entre(v.bodyFat, 3, 60);
  const days = entre(v.trainDays, 0, 7);
  const th = entre(v.trainHour, 5, 23);
  const wk = entre(v.wakeHour, 4, 12);
  const meals = entre(v.meals, 3, 6);
  const tm = entre(v.trainMin, 20, 240);
  const weights = arr(v.weights)
    .filter((x) => estObjet(x) && typeof x.date === 'string' && DATE_RE.test(x.date))
    .map((x) => ({ date: x.date, kg: entre(x.kg, 30, 300) }))
    .filter((x) => x.kg !== null)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    // une seule pesée par jour : la dernière saisie
    .filter((x, i, a) => i === a.length - 1 || a[i + 1].date !== x.date)
    .slice(-WEIGHTS_MAX)
    .map((x) => ({ date: x.date, kg: r1(x.kg) }));
  const out = {
    sex: parmi(v.sex, SEXES, null),
    animPerso: parmi(v.animPerso, SEXES, null),
    age: age === null ? null : Math.floor(age),
    heightCm: h === null ? null : Math.round(h),
    weightKg: w === null ? null : r1(w),
    bodyFat: bf === null ? null : r1(bf),
    job: parmi(v.job, JOBS, d.job),
    trainDays: days === null ? d.trainDays : Math.round(days),
    trainMin: tm === null ? d.trainMin : Math.round(tm),
    trainHour: th === null ? d.trainHour : Math.round(th),
    wakeHour: wk === null ? d.wakeHour : Math.round(wk),
    goal: parmi(v.goal, GOALS, d.goal),
    goalChosen: v.goalChosen === true,
    pace: parmi(v.pace, PACES, d.pace),
    meals: meals === null ? d.meals : Math.round(meals),
    level: parmi(v.level, LEVELS, d.level),
    place: v.place === 'poids-corps' ? 'maison' : parmi(v.place, PLACES, d.place),
    activite: parmi(v.activite, ACTIVITES, d.activite),
    home: cleanHome(v.home),
    gymDays: Math.round(entre(v.gymDays, 0, 7) ?? d.gymDays),
    focus: arr(v.focus).filter((x, i, a) => FOCUS.includes(x) && a.indexOf(x) === i),
    sleepHour: Math.round(entre(v.sleepHour, 0, 23) ?? d.sleepHour),
    rhythmSet: v.rhythmSet === true,
    workStart: entre(v.workStart, 0, 23) === null ? null : Math.round(entre(v.workStart, 0, 23)),
    workEnd: entre(v.workEnd, 0, 23) === null ? null : Math.round(entre(v.workEnd, 0, 23)),
    trainWeekdays: weekdaysOf(v),
    weights,
    moves: cleanMoves(v.moves),
    water: cleanWater(v.water),
    kcalOffset: cleanOffset(v.kcalOffset),
    kcalOffsetDate:
      typeof v.kcalOffsetDate === 'string' && DATE_RE.test(v.kcalOffsetDate)
        ? v.kcalOffsetDate
        : null,
    kcalUndo:
      estObjet(v.kcalUndo) && cleanOffset(v.kcalUndo.offset) === v.kcalUndo.offset
        ? {
            offset: v.kcalUndo.offset,
            date:
              typeof v.kcalUndo.date === 'string' && DATE_RE.test(v.kcalUndo.date)
                ? v.kcalUndo.date
                : null,
          }
        : null,
    customEx: cleanCustomExercises(v.customEx),
    repos: cleanRepos(v.repos),
    override: cleanOverride(v.override),
    reprise: cleanReprise(v.reprise),
  };
  // Jours choisis : le nombre de séances par semaine les suit.
  if (out.trainWeekdays) out.trainDays = out.trainWeekdays.length;
  return out;
}

/** Ajustement calorique borné (-400..+400, à 10 kcal près ; illisible = 0). */
function cleanOffset(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-KCAL_OFFSET_MAX, Math.min(KCAL_OFFSET_MAX, r10(n))) || 0;
}

/** Garde les `max` dates les plus récentes d'un objet { 'AAAA-MM-JJ': valeur } (valeurs déjà validées). */
function lastDates(entries, max) {
  const out = {};
  entries
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .slice(-max)
    .forEach(([k, x]) => {
      out[k] = x;
    });
  return out;
}

function cleanMoves(v) {
  if (!estObjet(v)) return {};
  return lastDates(
    Object.entries(v).filter(
      ([k, x]) => DATE_RE.test(k) && typeof x === 'string' && x.length > 0 && x.length <= 20
    ),
    MOVES_MAX
  );
}

function cleanWater(v) {
  if (!estObjet(v)) return {};
  return lastDates(
    Object.entries(v)
      .filter(([k, x]) => DATE_RE.test(k) && Number.isFinite(Number(x)))
      .map(([k, x]) => [k, Math.max(0, Math.min(40, Math.round(Number(x))))])
      .filter(([, x]) => x > 0),
    WATER_DAYS
  );
}

/** Verres bus un jour donné. */
export const waterOf = (v, date) =>
  v && estObjet(v.water) && v.water[date] > 0 ? v.water[date] : 0;

/** Fiche neuve avec `delta` verres de plus (ou de moins) le jour donné, jamais sous 0. */
export function addWater(v, date, delta) {
  const m = cleanMuscu(v);
  const n = Math.max(0, Math.min(40, waterOf(m, date) + Math.round(Number(delta) || 0)));
  const water = { ...m.water };
  if (n > 0) water[date] = n;
  else delete water[date];
  return cleanMuscu({ ...m, water });
}

/**
 * Objectif d'eau du jour en litres : 35 ml/kg, plus 0,5 L par heure de séance un jour d'entraînement
 * (la moyenne sur la semaine est `muscuNeeds().waterL`). null si le poids est inconnu.
 */
export function waterGoalL(v, training) {
  const m = cleanMuscu(v);
  const w = currentWeight(m);
  if (!(w > 0)) return null;
  return r1((w * 35 + (training ? (m.trainMin / 60) * 500 : 0)) / 1000);
}

/** Objectif d'eau en verres de 25 cl, arrondi au verre du dessus (partagé par Muscu et le suivi du jour). */
export const verresEau = (litres) =>
  Number(litres) > 0 ? Math.max(1, Math.ceil(Number(litres) / WATER_GLASS_L - 1e-9)) : 0;

// Jours d'entraînement choisis (0 = lundi, triés, sans doublon) ou null (répartis selon trainDays).
function weekdaysOf(v) {
  if (!Array.isArray(v.trainWeekdays)) return null;
  return v.trainWeekdays
    .map(Number)
    .filter((x, i, a) => Number.isInteger(x) && x >= 0 && x <= 6 && a.indexOf(x) === i)
    .sort((a, b) => a - b);
}

/** Jours d'entraînement de la semaine (0 = lundi) : ceux choisis, sinon répartis selon le nombre de séances. */
export function trainingWeekdays(v) {
  const m = cleanMuscu(v);
  return m.trainWeekdays || DEFAULT_WEEKDAYS[m.trainDays] || [];
}

/** Sexe, âge, taille et poids renseignés : les calculs sont possibles. */
export const muscuComplete = (v) => {
  const m = cleanMuscu(v);
  return !!m.sex && m.age !== null && m.heightCm !== null && m.weightKg !== null;
};

/** Poids actuel : dernière pesée du suivi si elle existe, sinon le poids de la fiche. */
export function currentWeight(v) {
  const m = cleanMuscu(v);
  const last = m.weights[m.weights.length - 1];
  return last ? last.kg : m.weightKg;
}

/* --------------------------------------------- corps --------------------------------------------- */

export function bmiCategory(bmi) {
  if (!(bmi > 0)) return null;
  if (bmi < 18.5) return 'maigreur';
  if (bmi < 25) return 'normal';
  if (bmi < 30) return 'surpoids';
  return 'obesite';
}

/**
 * Composition et poids idéal : IMC, fourchette santé (IMC 18,5 à 24,9), poids idéal (moyenne de Lorentz
 * et Devine), masse grasse (donnée, sinon estimée par Deurenberg depuis l'IMC), masse maigre, FFMI.
 */
export function bodyStats(v) {
  const m = cleanMuscu(v);
  if (!muscuComplete(m)) return null;
  const w = currentWeight(m);
  const hM = m.heightCm / 100;
  const bmi = w / (hM * hM);
  const male = m.sex === 'm';
  const lorentz = m.heightCm - 100 - (m.heightCm - 150) / (male ? 4 : 2.5);
  const inches = m.heightCm / 2.54 - 60;
  const devine = (male ? 50 : 45.5) + 2.3 * inches;
  const ideal = (lorentz + devine) / 2;
  const estimated = m.bodyFat === null;
  const bf = estimated
    ? Math.min(55, Math.max(4, 1.2 * bmi + 0.23 * m.age - 10.8 * (male ? 1 : 0) - 5.4))
    : m.bodyFat;
  const lean = w * (1 - bf / 100);
  const ffmi = lean / (hM * hM);
  return {
    weight: r1(w),
    bmi: r1(bmi),
    bmiCategory: bmiCategory(bmi),
    healthyMin: r1(18.5 * hM * hM),
    healthyMax: r1(24.9 * hM * hM),
    ideal: r1(ideal),
    bodyFat: r1(bf),
    bodyFatEstimated: estimated,
    leanKg: r1(lean),
    fatKg: r1(w - lean),
    ffmi: r1(ffmi),
  };
}

/* ------------------------------------------- besoins ------------------------------------------- */

const JOB_FACTOR = { assis: 1.2, debout: 1.35, physique: 1.5 };
// Effort moyen d'une séance (MET), repos déduit plus bas : musculation soutenue 5, yoga 3.
const MET_TRAINING = { muscu: 5, yoga: 3 };
/** Durée d'une séance de yoga composée par l'app, en minutes (au plus la durée choisie). */
export const YOGA_MIN = { debutant: 20, intermediaire: 25, avance: 30 };
// Variation des calories par objectif et par rythme (part de la maintenance).
const GOAL_DELTA = {
  masse: { doux: 0.06, standard: 0.1, rapide: 0.15 },
  seche: { doux: -0.12, standard: -0.18, rapide: -0.25 },
  recompo: { doux: -0.03, standard: -0.05, rapide: -0.08 },
  maintien: { doux: 0, standard: 0, rapide: 0 },
};
// Protéines en g par kg (poids de référence, voir refWeight).
const PROTEIN_KG = { masse: 1.8, seche: 2.2, recompo: 2.0, maintien: 1.6 };
const FAT_SHARE = { masse: 0.25, seche: 0.25, recompo: 0.27, maintien: 0.3 };
const FLOOR = { f: 1300, m: 1600 };
// Cible de masse grasse « sèche » atteignable et durable.
const LEAN_BF = { f: 21, m: 12 };

/**
 * Poids cible selon l'objectif : sèche = masse maigre gardée à la masse grasse cible (sans descendre sous le
 * bas de la fourchette santé) ; masse = +0,5 à 1 % du poids par mois sur 6 mois, sans dépasser l'IMC 27 ;
 * recompo et maintien = poids actuel (le corps change, pas la balance).
 */
export function targetWeight(v) {
  const m = cleanMuscu(v);
  const b = bodyStats(m);
  if (!b) return null;
  if (m.goal === 'seche') {
    const target = Math.max(b.healthyMin, b.leanKg / (1 - LEAN_BF[m.sex] / 100));
    return r1(Math.min(b.weight, target));
  }
  if (m.goal === 'masse') {
    const perMonth = { doux: 0.005, standard: 0.0075, rapide: 0.01 }[m.pace];
    const cap = (27 * m.heightCm * m.heightCm) / 10000;
    return r1(Math.max(b.weight, Math.min(cap, b.weight * (1 + perMonth * 6))));
  }
  return b.weight;
}

/**
 * Besoins par jour : { bmr, maintenance, kcal, trainKcal, restKcal, protein, carbs, fat, fiber, waterL,
 * weeklyKg, weeks, target, sessionKcal, formula }.
 *  - métabolisme de base : Katch-McArdle si la masse grasse est donnée, sinon Mifflin-St Jeor ;
 *  - maintenance = base x métier + dépense des séances (MET selon l'activité, moyenne sur la semaine) ;
 *  - objectif : variation selon le rythme, jamais sous 1300 kcal (femme) ou 1600 (homme) ;
 *  - jour d'entraînement +8 %, jour de repos ajusté pour garder la même moyenne sur la semaine (jamais
 *    sous le métabolisme de base si la moyenne le permet)
 *    (la différence passe par les glucides) ;
 *  - protéines 1,6 à 2,2 g/kg, lipides 25 à 30 % (jamais sous 0,8 g/kg), glucides le reste.
 */
export function muscuNeeds(v) {
  const m = cleanMuscu(v);
  const b = bodyStats(m);
  if (!b) return null;
  const w = b.weight;
  const katch = m.bodyFat !== null;
  const bmr = katch
    ? 370 + 21.6 * b.leanKg
    : 10 * w + 6.25 * m.heightCm - 5 * m.age + (m.sex === 'm' ? 5 : -161);
  // Part des séances de yoga (les deux : une séance sur deux, la première en musculation).
  const nYoga = m.activite === 'yoga' ? m.trainDays : m.activite === 'deux' ? Math.floor(m.trainDays / 2) : 0;
  const partYoga = m.trainDays > 0 ? nYoga / m.trainDays : 0;
  const sessionKcal =
    (w / 60) *
    ((1 - partYoga) * (MET_TRAINING.muscu - 1) * m.trainMin +
      partYoga * (MET_TRAINING.yoga - 1) * Math.min(m.trainMin, YOGA_MIN[m.level]));
  const maintenance = bmr * JOB_FACTOR[m.job] + (sessionKcal * m.trainDays) / 7;
  let kcal = maintenance * (1 + GOAL_DELTA[m.goal][m.pace]);
  kcal = Math.max(kcal, FLOOR[m.sex]);
  if (m.goal !== 'masse') kcal = Math.min(kcal, maintenance);
  kcal = r10(kcal);

  // Poids de référence des protéines : en surpoids, le haut de la fourchette santé (pas le poids total).
  const refWeight = b.bmi > 27 ? Math.max(b.healthyMax, b.leanKg * 1.15) : w;
  const protein = Math.round(refWeight * PROTEIN_KG[m.goal]);
  // Ajustement appliqué (conseil des pesées) : ajouté aux calories, porté par les glucides seuls (les
  // lipides restent ceux d'avant), jamais sous le plancher. Le rythme prévu reste celui de l'objectif.
  const floorK = FLOOR[m.sex];
  const withOffset = (k) =>
    m.kcalOffset ? Math.max(Math.min(k, floorK), r10(k + m.kcalOffset)) : k;
  const macrosFor = (k0) => {
    const k = withOffset(k0);
    const fat = Math.round(Math.max(0.8 * w, (k0 * FAT_SHARE[m.goal]) / 9));
    const carbs = Math.max(0, Math.round((k - protein * 4 - fat * 9) / 4));
    return { kcal: k, protein, carbs, fat };
  };
  const days = m.trainDays;
  let trainK = kcal;
  let restK = kcal;
  if (days > 0 && days < 7) {
    trainK = r10(kcal * 1.08);
    restK = r10((kcal * 7 - trainK * days) / (7 - days));
    // Jour de repos jamais sous le métabolisme de base (ni au-dessus de la moyenne) : l'écart repasse sur
    // les jours d'entraînement, même moyenne sur la semaine.
    const floorRest = Math.min(kcal, r10(bmr) + 10);
    if (restK < floorRest) {
      restK = floorRest;
      trainK = r10((kcal * 7 - restK * (7 - days)) / days);
    }
  }
  const target = targetWeight(m);
  const dailyDelta = kcal - maintenance;
  const weeklyKg = r1((dailyDelta * 7) / KCAL_PER_KG);
  const gap = target - w;
  const weeks =
    Math.abs(gap) >= 0.3 && Math.sign(gap) === Math.sign(weeklyKg) && weeklyKg !== 0
      ? Math.ceil(Math.abs(gap / ((dailyDelta * 7) / KCAL_PER_KG)))
      : null;
  return {
    ...macrosFor(kcal),
    bmr: r10(bmr),
    maintenance: r10(maintenance),
    sessionKcal: r10(sessionKcal),
    train: macrosFor(trainK),
    rest: macrosFor(restK),
    fiber: Math.round((kcal / 1000) * 14),
    waterL: r1((w * 35 + (m.trainMin / 60) * 500 * (days / 7)) / 1000),
    weeklyKg,
    weeks,
    target,
    formula: katch ? 'katch' : 'mifflin',
    kcalOffset: m.kcalOffset,
  };
}

/* --------------------------------------------- journée --------------------------------------------- */

// Part des calories, des glucides et des lipides de chaque type de repas (normalisée ensuite).
const KIND = {
  petitdej: { k: 0.25, c: 1, f: 1 },
  collation: { k: 0.1, c: 0.9, f: 1.1 },
  dejeuner: { k: 0.3, c: 1, f: 1 },
  diner: { k: 0.27, c: 0.9, f: 1.1 },
  coucher: { k: 0.08, c: 0.5, f: 1.3 },
  pre: { k: 0.12, c: 1.5, f: 0.5 },
  post: { k: 0.2, c: 1.4, f: 0.5 },
};

const pad = (n) => String(n).padStart(2, '0');
/** Heure en minutes depuis minuit -> « 7h30 » (minutes au quart d'heure). */
// Langue des heures affichées (réglée par l'écran Muscu) : « 7h30 » en français, sinon l'usage de la
// langue (« 7:30 AM », « 07:30 »…).
let HOUR_LANG = 'fr';
export function setHourLang(lang) {
  HOUR_LANG = typeof lang === 'string' && lang ? lang : 'fr';
}
const localTime = (h, mm) => {
  try {
    return new Date(2000, 0, 1, h, mm).toLocaleTimeString(HOUR_LANG, {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return `${h}:${pad(mm)}`;
  }
};

export function hourLabel(min) {
  const q = Math.round(min / 15) * 15;
  const h = Math.floor(q / 60) % 24;
  const mm = q % 60;
  if (!/^fr/.test(HOUR_LANG)) return localTime(h, mm);
  return mm ? `${h}h${pad(mm)}` : `${h}h`;
}

/** Heure à la minute près, minutes toujours écrites (« 7h00 » en français). Au-delà de 24 h, on repart de 0. */
export function clockLabel(min) {
  const q = ((Math.round(min) % 1440) + 1440) % 1440;
  const h = Math.floor(q / 60);
  const mm = q % 60;
  if (!/^fr/.test(HOUR_LANG)) return localTime(h, mm);
  return `${h}h${pad(mm)}`;
}

/**
 * Repas de la journée (sans grammes) : [{ kind, at (minutes), share }]. Jour d'entraînement : un repas
 * « avant la séance » 1 h 30 avant et « après la séance » dans l'heure qui suit, à la place du repas le plus
 * proche quand il tombe trop près (moins de 2 h). sessionMin : durée réelle de la séance prévue (sinon la
 * durée choisie dans les réglages).
 */
export function daySchedule(v, training, sessionMin) {
  const m = cleanMuscu(v);
  const dur = Number(sessionMin) > 0 ? Number(sessionMin) : m.trainMin;
  const wake = m.wakeHour * 60;
  const base = [
    { kind: 'petitdej', at: wake + 30 },
    { kind: 'dejeuner', at: Math.max(wake + 4 * 60, 12 * 60 + 30) },
    { kind: 'diner', at: Math.max(wake + 11 * 60, 19 * 60 + 30) },
  ];
  // Coucher : dîner au plus tard 2 h 30 avant, collation du soir 1 h avant.
  let sleep = m.sleepHour * 60;
  if (sleep <= wake) sleep += 24 * 60;
  base[2].at = Math.max(base[1].at + 4 * 60, Math.min(base[2].at, sleep - 150));
  if (m.meals >= 4) base.push({ kind: 'collation', at: 16 * 60 + 30 });
  if (m.meals >= 5)
    base.push({ kind: 'collation', at: Math.round((wake + 30 + 12 * 60 + 30) / 2) });
  if (m.meals >= 6) base.push({ kind: 'coucher', at: Math.max(base[2].at + 90, sleep - 60) });
  let meals = base.sort((a, b) => a.at - b.at);
  if (training && m.trainDays > 0) {
    const start = m.trainHour * 60;
    const end = start + dur;
    const pre = { kind: 'pre', at: Math.max(wake + 15, start - 90) };
    const post = { kind: 'post', at: end + 30 };
    // Repas principal dans l'heure après la séance : il devient le repas d'après séance (même heure).
    const mainAfter = meals.find(
      (x) => ['petitdej', 'dejeuner', 'diner'].includes(x.kind) && x.at >= end && x.at - end <= 60
    );
    if (mainAfter) {
      mainAfter.post = true;
    } else {
      meals = meals.filter((x) => !(x.kind === 'collation' && Math.abs(x.at - post.at) < 120));
      meals.push(post);
    }
    // Repas principal 1 h 30 à 3 h avant : il sert de repas d'avant séance ; sinon une collation dédiée.
    const mainBefore = meals.find(
      (x) =>
        ['petitdej', 'dejeuner', 'diner'].includes(x.kind) &&
        x.at <= start - 60 &&
        start - x.at <= 180
    );
    if (mainBefore) {
      mainBefore.pre = true;
    } else {
      meals = meals.filter(
        (x) => !((x.kind === 'collation' || x.kind === 'coucher') && Math.abs(x.at - pre.at) < 120)
      );
      // Pas de collation pendant la séance ni collée à un repas principal (moins de 45 min).
      if (!meals.some((x) => Math.abs(x.at - pre.at) < 45)) meals.push(pre);
    }
    // Aucun repas pendant la séance.
    meals = meals.filter((x) => x.kind === 'post' || x.at <= start - 30 || x.at >= end);
    meals.sort((a, b) => a.at - b.at);
  }
  const tot = meals.reduce((s, x) => s + KIND[x.kind].k + (x.post ? 0.04 : 0), 0);
  return meals.map((x) => ({
    kind: x.kind,
    at: x.at,
    pre: !!x.pre,
    post: !!x.post,
    share: (KIND[x.kind].k + (x.post ? 0.04 : 0)) / tot,
  }));
}

/* --------------------------------------------- aliments --------------------------------------------- */

const VAL = (NUTRIENTS && NUTRIENTS.valeurs) || {};
const PIECE = (NUTRIENTS && NUTRIENTS._poidsPiece) || {};
/** Valeurs pour 100 g : { kcal, p, c, f } (champs Ciqual : kj, kcal, lipides, …, glucides, …, protéines). */
export function food(key) {
  const v = VAL[key];
  if (!Array.isArray(v)) return null;
  return {
    kcal: Number(v[1]) || 0,
    f: Number(v[2]) || 0,
    c: Number(v[4]) || 0,
    p: Number(v[7]) || 0,
  };
}
// Aliments pesés crus (le poids cuit est environ 2,5 fois plus lourd pour le riz et les pâtes).
export const RAW_WEIGHED = new Set([
  'riz-basmati',
  'riz',
  'pates',
  'quinoa',
  'semoule',
  'lentilles',
  'flocons-avoine',
]);

// Sources par rôle et par régime. Les premières sont proposées, les suivantes en équivalences.
const PROT = {
  omni: [
    'poulet-filet',
    'dinde-escalope',
    'saumon',
    'boeuf-hache',
    'cabillaud',
    'thon-conserve',
    'tofu',
  ],
  vegetarien: ['oeuf', 'tofu', 'lentilles', 'fromage-blanc'],
  vegan: ['tofu', 'lentilles', 'pois-chiches'],
};
const CARB_MAIN = ['riz-basmati', 'patate-douce', 'pates', 'quinoa', 'pomme-de-terre', 'semoule'];
const VEG = ['brocoli', 'haricot-vert', 'courgette', 'epinard'];
const FAT_MAIN = ['huile-olive', 'avocat'];

const regimeOf = (diets) => {
  const d = arr(diets);
  if (d.includes('vegan')) return 'vegan';
  if (d.includes('vegetarien')) return 'vegetarien';
  return 'omni';
};

/**
 * Composition d'un repas pour un rôle donné : liste d'éléments { key, role, fixed? (grammes imposés) }.
 * `i` fait tourner les sources d'un repas à l'autre pour varier la journée.
 */
function template(kind, regime, i, excluded) {
  const ok = (k) => !excluded.has(k) && food(k);
  const pick = (list, n = 0) => {
    const l = list.filter(ok);
    return l.length ? l[(n + l.length) % l.length] : null;
  };
  const prot = PROT[regime].filter(ok);
  const vegan = regime === 'vegan';
  const dairy = vegan ? null : pick(['fromage-blanc', 'yaourt-grec']);
  const items = [];
  const add = (key, role, fixed) => key && items.push({ key, role, fixed });
  if (kind === 'petitdej') {
    add(vegan ? pick(['tofu']) : pick(['oeuf']), 'p', null);
    add(dairy, 'p2', null);
    add(pick(['flocons-avoine', 'pain-campagne']), 'c', null);
    add(pick(['banane', 'pomme']), 'fruit', 120);
    add(pick(['beurre-cacahuete', 'amande', 'noix']), 'f', null);
  } else if (kind === 'collation' || kind === 'coucher') {
    add(dairy || pick(['tofu']), 'p', null);
    if (kind === 'collation') add(pick(['pomme', 'banane']), 'fruit', 130);
    add(pick(['amande', 'noix', 'noix-de-cajou']), 'f', null);
    add(pick(['flocons-avoine', 'galette-riz']), 'c', null);
  } else if (kind === 'pre') {
    add(dairy || pick(['tofu']), 'p', null);
    add(pick(['galette-riz', 'pain-campagne', 'flocons-avoine']), 'c', null);
    add(pick(['banane']), 'fruit', 120);
    add(pick(['miel']), 'sweet', 15);
  } else if (kind === 'post') {
    add(prot.length ? prot[i % prot.length] : null, 'p', null);
    add(pick(['riz-basmati', 'semoule', 'pates']), 'c', null);
    add(pick(['banane', 'pomme']), 'fruit', 120);
  } else {
    // dejeuner, diner
    add(prot.length ? prot[i % prot.length] : null, 'p', null);
    add(pick(CARB_MAIN, i), 'c', null);
    add(pick(['pain-campagne']), 'c2', null); // complément si le féculent atteint sa portion maximale
    add(pick(VEG, i), 'veg', 200);
    add(pick(FAT_MAIN, kind === 'diner' ? 1 : 0), 'f', null);
  }
  return items;
}

const MAX_G = {
  'huile-olive': 30,
  avocat: 150,
  oeuf: 300,
  miel: 30,
  'beurre-cacahuete': 40,
  'patate-douce': 350,
  'pomme-de-terre': 400,
  'galette-riz': 40,
  'pain-campagne': 150,
};
const MIN_G = { oeuf: 60 };
// Ordre des retraits quand un repas dépasse sa cible : [rôle, part gardée au moins].
const TRIM = [
  ['c2', 0],
  ['c', 0],
  ['sweet', 0],
  ['f', 0],
  ['fruit', 0.5],
  ['p2', 0],
  ['p', 0.5],
];

/**
 * Grammes de chaque aliment pour atteindre la cible du repas { kcal, protein, carbs, fat } : légumes et
 * fruits fixes, puis la source de protéines (85 % de la cible à elle seule, le complément laitier en couvre
 * un tiers), puis les glucides,
 * puis les lipides ; deux passes pour tenir compte des apports croisés. Œufs arrondis à la pièce.
 */
export function solveMeal(items, target) {
  const g = items.map((x) => (x.fixed ? x.fixed : 0));
  const sum = (key, roles) =>
    items.reduce((s, x, i) => {
      const f = food(x.key);
      return s + (f && (!roles || roles.includes(x.role)) ? (f[key] * g[i]) / 100 : 0);
    }, 0);
  const setFor = (role, nutrient, need, share = 1, roles) => {
    const i = items.findIndex((x) => x.role === role);
    if (i < 0) return;
    const f = food(items[i].key);
    if (!f || !(f[nutrient] > 0)) return;
    const cur = (f[nutrient] * g[i]) / 100;
    const want = Math.max(0, cur + (need - sum(nutrient, roles)) * share);
    g[i] = Math.min(MAX_G[items[i].key] || 400, (want * 100) / f[nutrient]);
  };
  for (let pass = 0; pass < 3; pass++) {
    // Protéines complètes : la source principale (et le laitier) couvrent 85 % de la cible à eux seuls,
    // les protéines des féculents et des légumes viennent en plus.
    const PR = ['p', 'p2'];
    if (items.some((x) => x.role === 'p2')) setFor('p2', 'p', target.protein * 0.85, 0.35, PR);
    setFor('p', 'p', target.protein * 0.85, 1, PR);
    setFor('c', 'c', target.carbs);
    setFor('c2', 'c', target.carbs);
    setFor('f', 'f', target.fat);
  }
  // Dernier réglage : calories en trop (protéines en plus, œufs, fruits imposés) retirées du complément
  // de féculent, du féculent, du sucre, des lipides, puis de la moitié du fruit, du laitier et de la moitié
  // de la source de protéines au plus : le repas ne dépasse plus sa cible.
  const kcalOf = () => sum('kcal');
  const trim = (skip) => {
    for (const [role, keep] of TRIM) {
      const over = kcalOf() - target.kcal;
      if (over <= 0) break;
      const i = items.findIndex((x) => x.role === role);
      if (i < 0 || skip.includes(role)) continue;
      const f = food(items[i].key);
      if (f && f.kcal > 0) g[i] = Math.max(g[i] * keep, g[i] - (over * 100) / f.kcal);
    }
  };
  trim([]);
  // Féculent principal réduit à une portion dérisoire (riz 5 g, patate douce 45 g) : remonté à une vraie
  // portion (le reste du repas est réduit d'autant) s'il en restait au moins le quart, sinon retiré.
  let refill = false;
  items.forEach((x, i) => {
    const min = RAW_WEIGHED.has(x.key) ? 40 : 100;
    if (!CARB_MAIN.includes(x.key) || g[i] <= 0 || g[i] >= min) return;
    g[i] = g[i] >= min / 4 ? min : 0;
    refill = refill || g[i] > 0;
  });
  if (refill) trim(['c', 'c2']);
  const out = items.map((x, i) => {
    let grams = g[i];
    let pieces = null;
    if (x.key === 'oeuf') {
      pieces = Math.max(1, Math.min(5, Math.round(grams / (PIECE.oeuf || 60))));
      grams = pieces * (PIECE.oeuf || 60);
    } else {
      grams = Math.max(MIN_G[x.key] || 0, r5(grams));
    }
    return { key: x.key, role: x.role, grams, pieces, raw: RAW_WEIGHED.has(x.key) };
  });
  // Moins de 5 g d'un aliment : pas la peine de le sortir.
  const kept = out.filter((x) => x.grams >= 5);
  const tot = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const x of kept) {
    const f = food(x.key);
    tot.kcal += (f.kcal * x.grams) / 100;
    tot.protein += (f.p * x.grams) / 100;
    tot.carbs += (f.c * x.grams) / 100;
    tot.fat += (f.f * x.grams) / 100;
  }
  return {
    foods: kept,
    total: {
      kcal: Math.round(tot.kcal),
      protein: Math.round(tot.protein),
      carbs: Math.round(tot.carbs),
      fat: Math.round(tot.fat),
    },
  };
}

/** Équivalences d'une source de protéines : mêmes grammes de protéines avec d'autres aliments du régime. */
// Remplaçants d'un repas léger (petit-déjeuner, collation, avant la séance) : pas de viande ni de poisson.
// (Le yaourt à la grecque, 3 g de protéines pour 100 g, n'en est pas une source : jamais proposé.)
const PROT_LIGHT = {
  omni: ['oeuf', 'fromage-blanc', 'tofu'],
  vegetarien: ['oeuf', 'fromage-blanc', 'tofu'],
  vegan: ['tofu', 'lentilles', 'pois-chiches'],
};
/** opts.light : repas léger ; opts.skip : aliments déjà dans le repas (jamais proposés). */
export function proteinSwaps(key, grams, diets, excluded = [], opts = {}) {
  const f = food(key);
  if (!f || !(f.p > 0)) return [];
  const need = (f.p * grams) / 100;
  const ex = new Set([...arr(excluded), ...arr(opts && opts.skip)]);
  return (
    ((opts && opts.light ? PROT_LIGHT : PROT)[regimeOf(diets)] || [])
      .filter((k) => k !== key && !ex.has(k) && food(k) && food(k).p > 0)
      .map((k) => ({ key: k, grams: r5((need * 100) / food(k).p), raw: RAW_WEIGHED.has(k) }))
      // Portion qui reste un repas (300 g au plus).
      .filter((x) => x.grams > 0 && x.grams <= 300)
      .slice(0, 3)
  );
}

/**
 * Journée type complète : [{ kind, at, pre, post, target:{kcal,protein,carbs,fat}, foods, total }].
 * Protéines réparties à parts presque égales (au moins 20 g par repas principal), glucides avancés
 * autour de la séance, lipides réduits avant et après.
 */
export function dayPlan(v, opts = {}) {
  const m = cleanMuscu(v);
  const needs = muscuNeeds(m);
  if (!needs) return [];
  const training = !!opts.training && m.trainDays > 0;
  const day = training ? needs.train : m.trainDays >= 7 ? needs.train : needs.rest;
  const sched = daySchedule(m, training, opts.sessionMin);
  const regime = regimeOf(opts.diets);
  const excluded = new Set(arr(opts.excluded));
  const wC = sched.map((x) => x.share * KIND[x.kind].c * (x.pre || x.post ? 1.3 : 1));
  const wF = sched.map((x) => x.share * KIND[x.kind].f * (x.pre || x.post ? 0.7 : 1));
  const wP = sched.map((x) => (KIND[x.kind].k >= 0.2 || x.kind === 'post' ? 1.5 : 0.6));
  const norm = (w) => {
    const t = w.reduce((s, x) => s + x, 0) || 1;
    return w.map((x) => x / t);
  };
  const nC = norm(wC);
  const nF = norm(wF);
  const nP = norm(wP);
  let mainIdx = 0;
  return sched.map((x, i) => {
    const target = {
      protein: Math.round(day.protein * nP[i]),
      carbs: Math.round(day.carbs * nC[i]),
      fat: Math.round(day.fat * nF[i]),
    };
    target.kcal = Math.round(target.protein * 4 + target.carbs * 4 + target.fat * 9);
    const rot = ['dejeuner', 'diner', 'post'].includes(x.kind) ? mainIdx++ : 0;
    const items = template(x.kind, regime, rot + (opts.seed || 0), excluded);
    const solved = solveMeal(items, target);
    return { ...x, target, ...solved };
  });
}

/* -------------------------------------------- recettes -------------------------------------------- */

/**
 * Recettes du catalogue pour un repas : plats (ou petits-déjeuners) compatibles avec le régime et les
 * exclusions, classés par densité en protéines et par écart à la cible une fois la portion ajustée.
 * -> [{ recipe, factor (portions, pas de 0,25), kcal, protein }]
 */
export function recipesForMeal(recipes, target, opts = {}) {
  const course = opts.course || 'plat';
  const diets = arr(opts.diets);
  const excluded = new Set(arr(opts.excluded));
  const n = opts.limit || 4;
  const skip = new Set(arr(opts.skip));
  const scored = [];
  for (const r of uneParPlat(recipes, diets)) {
    if (!estObjet(r) || r.course !== course || skip.has(r.id)) continue;
    const kcal = Number(r.kcal) || 0;
    const prot = Number(r.protein) || 0;
    if (kcal < 150 || prot <= 0) continue;
    const tags = arr(r.tags);
    if (diets.some((d) => (d === CASHER ? !estCasher(r) : !tags.includes(d)))) continue;
    if (arr(r.ingredients).some((x) => estObjet(x) && excluded.has(x.key))) continue;
    const factor = Math.min(2.5, Math.max(0.75, Math.round((target.kcal / kcal) * 4) / 4));
    const p = prot * factor;
    const density = (prot * 4) / kcal; // part des calories venant des protéines
    const gap = Math.abs(p - target.protein) / Math.max(10, target.protein);
    const score = density * 2 - gap - Math.abs(kcal * factor - target.kcal) / target.kcal;
    scored.push({
      recipe: r,
      factor,
      kcal: Math.round(kcal * factor),
      protein: Math.round(p),
      score,
    });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, n).map(({ score: _score, ...rest }) => rest);
}

/* -------------------------------------------- suivi -------------------------------------------- */

const dayNum = (s) => Math.round(Date.parse(`${s}T12:00:00Z`) / 86400000);

/**
 * Tendance du poids : { first, last, change, weeks, perWeek, advice, kcalAdjust } sur les pesées des
 * 30 derniers jours (au moins 2 pesées à 7 jours d'écart), sinon null. Conseil d'après un rythme lissé : comparer au
 * rythme prévu et ajuster de 100 à 200 kcal par jour.
 * Lissage : moyenne mobile des pesées des 7 jours (eau, contenu digestif). `confidence` : au moins 4 pesées
 * sur les 14 derniers jours (jusqu'à `today` si donné, sinon jusqu'à la dernière pesée) ; sans elle, le
 * conseil n'est ni affiché ni applicable.
 */
export function weightTrend(v, today) {
  const m = cleanMuscu(v);
  const ws = m.weights;
  if (ws.length < 2) return null;
  const lastD = dayNum(ws[ws.length - 1].date);
  const recent = ws.filter((x) => lastD - dayNum(x.date) <= 30);
  if (recent.length < 2) return null;
  const span = lastD - dayNum(recent[0].date);
  if (span < 7) return null;
  // Moyenne mobile sur 7 jours (pesées du jour et des 6 jours d'avant), au début et à la fin de la période.
  const smooth = (x) => {
    const d = dayNum(x.date);
    const l = ws.filter((y) => dayNum(y.date) <= d && d - dayNum(y.date) < 7);
    return l.reduce((n, y) => n + y.kg, 0) / l.length;
  };
  const a = smooth(recent[0]);
  const b = smooth(recent[recent.length - 1]);
  const pace = ((b - a) / span) * 7;
  const endD = typeof today === 'string' && DATE_RE.test(today) ? dayNum(today) : lastD;
  const confidence =
    ws.filter((x) => endD - dayNum(x.date) < 14 && endD - dayNum(x.date) >= 0).length >= 4;
  // Chiffres affichés : pesées réelles (première et dernière de la période), comme la carte du poids.
  const p0 = recent[0].kg;
  const p1 = recent[recent.length - 1].kg;
  const perWeek = r1(((p1 - p0) / span) * 7) || 0;
  const needs = muscuNeeds(m);
  const plan = needs ? needs.weeklyKg : 0;
  let advice = 'ok';
  let kcalAdjust = 0;
  if (m.goal === 'masse') {
    if (pace < plan / 2) {
      advice = 'plus';
      kcalAdjust = 150;
    } else if (pace > plan * 1.6 + 0.1) {
      advice = 'moins';
      kcalAdjust = -150;
    }
  } else if (m.goal === 'seche') {
    if (pace > plan / 2) {
      advice = 'moins';
      kcalAdjust = -150;
    } else if (pace < plan * 1.6 - 0.1) {
      advice = 'plus';
      kcalAdjust = 150;
    }
  } else if (Math.abs(pace) > 0.3) {
    advice = pace > 0 ? 'moins' : 'plus';
    kcalAdjust = pace > 0 ? -100 : 100;
  }
  return {
    first: r1(p0),
    last: r1(p1),
    change: r1(p1 - p0),
    days: span,
    perWeek,
    plan,
    advice,
    kcalAdjust,
    pace: r1(pace),
    confidence,
  };
}

const APPLY_EVERY_DAYS = 14;

/**
 * Ajustement calorique applicable maintenant : { kcal (variation), next (nouvel ajustement) } ou null
 * (pesées insuffisantes, rien à changer, déjà appliqué il y a moins de 14 jours, ou borne atteinte).
 */
export function kcalApplicable(v, today) {
  const m = cleanMuscu(v);
  if (typeof today !== 'string' || !DATE_RE.test(today)) return null;
  const tr = weightTrend(m, today);
  if (!tr || !tr.confidence || !tr.kcalAdjust) return null;
  if (m.kcalOffsetDate && dayNum(today) - dayNum(m.kcalOffsetDate) < APPLY_EVERY_DAYS) return null;
  const next = cleanOffset(m.kcalOffset + tr.kcalAdjust);
  if (next === m.kcalOffset) return null;
  return { kcal: next - m.kcalOffset, next };
}

/** Applique le conseil : fiche neuve (l'état d'avant est gardé pour « Annuler »), ou la même si rien à faire. */
export function applyKcalAdvice(v, today) {
  const m = cleanMuscu(v);
  const x = kcalApplicable(m, today);
  if (!x) return m;
  return cleanMuscu({
    ...m,
    kcalOffset: x.next,
    kcalOffsetDate: today,
    kcalUndo: { offset: m.kcalOffset, date: m.kcalOffsetDate },
  });
}

/** « Annuler » possible : une application gardée, faite il y a moins de 14 jours. */
export function kcalUndoable(v, today) {
  const m = cleanMuscu(v);
  if (!m.kcalUndo || !m.kcalOffsetDate) return false;
  if (typeof today !== 'string' || !DATE_RE.test(today)) return false;
  const d = dayNum(today) - dayNum(m.kcalOffsetDate);
  return d >= 0 && d < APPLY_EVERY_DAYS;
}

/** Annule la dernière application : ajustement et date d'avant restaurés. */
export function undoKcalAdvice(v) {
  const m = cleanMuscu(v);
  if (!m.kcalUndo) return m;
  return cleanMuscu({
    ...m,
    kcalOffset: m.kcalUndo.offset,
    kcalOffsetDate: m.kcalUndo.date,
    kcalUndo: null,
  });
}

/** Ajoute ou remplace la pesée du jour (date 'AAAA-MM-JJ'). Fiche neuve. */
export function addWeight(v, date, kg) {
  const m = cleanMuscu(v);
  return cleanMuscu({
    ...m,
    weights: [...m.weights.filter((x) => x.date !== date), { date, kg }],
  });
}

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/* ------------------------------------------ moment de la séance ------------------------------------------ */

const MAIN_MEALS = ['petitdej', 'dejeuner', 'diner'];

/**
 * Meilleurs moments pour la séance, calés sur les repas de la journée : [{ hour, score, why, meal, gapMin }]
 * (3 au plus, à 2 h l'un de l'autre au moins, raisons variées). Repères : séance 1 h 30 à 3 h 30 après un
 * repas principal (digestion faite, énergie disponible) ; un repas dans l'heure et demie qui suit la fin
 * (repas de récupération) ; moins d'une heure après un repas = estomac plein ; plus de 5 h sans manger =
 * prévoir une collation. why : 'avantRepas' (meal = repas qui suit), 'apresRepas' (meal = repas d'avant),
 * sinon 'pic', 'matin', 'soir' ou 'apresTravail'.
 */
export function trainingSlots(v) {
  const m = cleanMuscu(v);
  const cands = bestTrainingHours({ ...m, all: true });
  // Repas principaux d'un jour sans séance (les heures de repas habituelles).
  const meals = daySchedule({ ...m, trainDays: 0 }, false).filter((x) =>
    MAIN_MEALS.includes(x.kind)
  );
  const wake = m.wakeHour * 60;
  const scored = cands.map((c) => {
    let start = c.hour * 60;
    if (start < wake) start += 24 * 60;
    const end = start + m.trainMin;
    const before = [...meals].reverse().find((x) => x.at <= start);
    const after = meals.find((x) => x.at >= end);
    const gap = before ? start - before.at : null;
    const wait = after ? after.at - end : null;
    let score = c.score;
    if (gap !== null && gap >= 90 && gap <= 210) score += 12;
    if (gap !== null && gap < 60) score -= 25;
    if (gap === null || gap > 300) score -= 8;
    if (wait !== null && wait <= 90) score += 10;
    let why = c.why;
    let meal = null;
    let gapMin = null;
    if (wait !== null && wait <= 90) {
      why = 'avantRepas';
      meal = after.kind;
      gapMin = wait;
    } else if (gap !== null && gap >= 90 && gap <= 210) {
      why = 'apresRepas';
      meal = before.kind;
      gapMin = gap;
    }
    if (c.why === 'apresTravail' && why !== 'avantRepas') why = 'apresTravail';
    return { hour: c.hour, score: Math.round(score), why, meal, gapMin };
  });
  scored.sort((a, b) => b.score - a.score);
  // Trois propositions bien distinctes : 2 h d'écart au moins, une raison différente si possible.
  const out = [];
  for (const x of scored) {
    if (out.length >= 3) break;
    const near = out.some((y) => Math.abs(y.hour - x.hour) < 2);
    const same = out.some((y) => y.why === x.why && y.meal === x.meal);
    if (!near && !same) out.push(x);
  }
  for (const x of scored) {
    if (out.length >= 3) break;
    if (!out.includes(x) && !out.some((y) => Math.abs(y.hour - x.hour) < 2)) out.push(x);
  }
  return out;
}

/**
 * Journée idéale d'un jour d'entraînement : [{ at (minutes), kind, end? }] dans l'ordre. kind : 'reveil',
 * les repas de daySchedule (petitdej, collation, dejeuner, pre, post, diner, coucher = collation du soir),
 * 'echauffement', 'seance' (end = fin), 'douche' (juste après la séance), 'etirements' (le soir), 'dodo'.
 */
export function idealDay(v, opts = {}) {
  const m = cleanMuscu(v);
  // Jour de repos (opts.training === false) : réveil, repas et coucher, sans séance.
  const training =
    opts.training === undefined ? m.trainDays > 0 : !!opts.training && m.trainDays > 0;
  if (!training) {
    const wake0 = m.wakeHour * 60;
    let sleep0 = m.sleepHour * 60;
    if (sleep0 <= wake0) sleep0 += 24 * 60;
    const out = [{ at: wake0, kind: 'reveil' }];
    for (const x of daySchedule(m, false)) out.push({ at: x.at, kind: x.kind });
    out.push({ at: sleep0, kind: 'dodo' });
    return out.sort((a, b) => a.at - b.at);
  }
  const wake = m.wakeHour * 60;
  let sleep = m.sleepHour * 60;
  if (sleep <= wake) sleep += 24 * 60;
  let start = m.trainHour * 60;
  if (start < wake) start += 24 * 60;
  const end = start + (Number(opts.sessionMin) > 0 ? Number(opts.sessionMin) : m.trainMin);
  const items = [{ at: wake, kind: 'reveil' }];
  for (const x of daySchedule(m, m.trainDays > 0, opts.sessionMin)) {
    if (x.at > start - 10 && x.at < end) continue; // jamais un repas pendant la séance
    items.push({ at: x.at, kind: x.kind, post: x.post, pre: x.pre });
  }
  items.push({ at: start - 10, kind: 'echauffement' });
  items.push({ at: start, kind: 'seance', end });
  items.push({ at: end + 5, kind: 'douche' });
  if (sleep - 45 > end + 60) items.push({ at: sleep - 45, kind: 'etirements' });
  // Séance trop tard pour l'heure du coucher (les réglages le signalent) : le coucher reste le dernier
  // moment de la journée, après la douche et le repas qui suivent la séance.
  const last = items.reduce((mx, x) => Math.max(mx, x.at), 0);
  items.push({ at: Math.max(sleep, last + 15), kind: 'dodo' });
  return items.sort((a, b) => a.at - b.at);
}

/**
 * Séance trop proche du coucher (fin de séance moins d'une heure avant, ou après) : { end, sleep } en
 * minutes, sinon null.
 */
export function lateTraining(v) {
  const m = cleanMuscu(v);
  if (!(m.trainDays > 0)) return null;
  const wake = m.wakeHour * 60;
  let sleep = m.sleepHour * 60;
  if (sleep <= wake) sleep += 24 * 60;
  let start = m.trainHour * 60;
  if (start < wake) start += 24 * 60;
  const end = start + m.trainMin;
  return end + 60 > sleep ? { end, sleep } : null;
}

/**
 * Séance pendant les heures de travail (si données) : { start, end, workStart, workEnd } en minutes,
 * sinon null.
 */
export function trainingDuringWork(v) {
  const m = cleanMuscu(v);
  if (!(m.trainDays > 0) || m.workStart === null || m.workEnd === null) return null;
  if (!(m.workEnd > m.workStart)) return null;
  const start = m.trainHour * 60;
  const end = start + m.trainMin;
  const ws = m.workStart * 60;
  const we = m.workEnd * 60;
  return start < we && end > ws ? { start, end, workStart: ws, workEnd: we } : null;
}

/* ------------------------------------------ fiche « Moi » ------------------------------------------ */
// Une seule fiche pour la personne principale : le membre principal du foyer (menus) et la fiche Muscu
// partagent le sexe, l'âge, la taille, le poids actuel (dernière pesée) et l'objectif (GOAL_TO_MUSCU).

const CHAMPS_MOI = ['sex', 'age', 'heightCm', 'weightKg', 'goal'];

/**
 * Champs « Moi » d'une fiche Muscu, au vocabulaire des menus : { sex, age, heightCm, weightKg (dernière
 * pesée), goal 'perdre'|'maintenir'|'muscler'|'prendre' }. L'objectif est donné dès qu'il a été choisi
 * (goalChosen, même sans les mesures) ou pour une fiche remplie ; sinon c'est celui par défaut, jamais choisi.
 * Calories et protéines ne passent pas par ici : muscuNeeds / sportFromMuscu les gardent aux fiches remplies.
 */
export function moiFromMuscu(v) {
  const m = cleanMuscu(v);
  return {
    sex: m.sex,
    age: m.age,
    heightCm: m.heightCm,
    weightKg: currentWeight(m),
    goal: m.goalChosen || muscuComplete(m) ? MUSCU_TO_GOAL[m.goal] || null : null,
  };
}

/**
 * Fiche Muscu neuve avec les champs « Moi » donnés (vocabulaire des menus ; absent, null ou hors des
 * bornes de la Muscu = inchangé). Un nouveau poids devient la pesée du jour (`today` 'AAAA-MM-JJ') quand
 * des pesées existent déjà, pour que la dernière pesée reste le poids actuel.
 */
export function muscuWithMoi(v, moi, today) {
  const m = cleanMuscu(v);
  if (!estObjet(moi)) return m;
  const next = { ...m };
  if (SEXES.includes(moi.sex)) next.sex = moi.sex;
  const age = entre(moi.age, 14, 100);
  if (age !== null) next.age = Math.floor(age);
  const h = entre(moi.heightCm, 120, 230);
  if (h !== null) next.heightCm = Math.round(h);
  if (GOAL_TO_MUSCU[moi.goal]) {
    next.goal = GOAL_TO_MUSCU[moi.goal];
    // Objectif venu des menus : choisi par la personne (une fiche remplie le transmet déjà).
    if (!muscuComplete(m)) next.goalChosen = true;
  }
  const w = entre(moi.weightKg, 30, 300);
  if (w !== null && r1(w) !== currentWeight(m)) {
    next.weightKg = r1(w);
    if (m.weights.length && typeof today === 'string' && DATE_RE.test(today))
      return addWeight(next, today, r1(w));
  }
  return cleanMuscu(next);
}

const vide = (x) => x === null || x === undefined;
const memeFiche = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Accorde le membre principal du foyer et la fiche Muscu (migration douce, puis à chaque lecture) :
 * un champ vide d'un côté prend la valeur de l'autre ; deux valeurs différentes : la plus récente gagne
 * (`stampMember`, `stampMuscu` : dernières écritures en ms, 0 = inconnue). Le poids de la Muscu gagne
 * toujours quand elle a des pesées (la dernière pesée est le poids actuel).
 * -> { member, muscu, memberChanged, muscuChanged } (valeurs neuves), ou null sans membre.
 */
export function reconcileMoi({ member, muscu, stampMember = 0, stampMuscu = 0, today } = {}) {
  const mb = cleanMember(member);
  if (!mb) return null;
  const mu = cleanMuscu(muscu);
  const a = mb;
  const b = moiFromMuscu(mu);
  const muscuPlusRecente = (Number(stampMuscu) || 0) > (Number(stampMember) || 0);
  // Avec des pesées, la dernière pesée est le poids actuel : l'horodatage du foyer change aussi pour les
  // préférences ou une autre personne, il ne dit pas que le poids du membre est plus récent. (Un poids
  // saisi dans les menus devient lui-même une pesée, foyerVersMuscuNow, storage.js.)
  const avecPesees = mu.weights.length > 0;
  const moi = {};
  for (const k of CHAMPS_MOI) {
    if (vide(a[k])) moi[k] = b[k];
    else if (vide(b[k])) moi[k] = a[k];
    else if (a[k] === b[k]) moi[k] = a[k];
    else if (k === 'weightKg') moi[k] = muscuPlusRecente || avecPesees ? b[k] : a[k];
    else moi[k] = muscuPlusRecente ? b[k] : a[k];
  }
  const nextMember = memberWithMoi(mb, moi);
  const nextMuscu = muscuWithMoi(mu, moi, today);
  return {
    member: nextMember,
    muscu: nextMuscu,
    memberChanged: !memeFiche(nextMember, mb),
    muscuChanged: !memeFiche(nextMuscu, mu),
  };
}

/**
 * Besoins sportifs de la personne principale pour les menus (lus par needsOf, needs.js) : { memberId,
 * weekdays (jours d'entraînement, 0 = lundi, null sans programme), train, rest, avg }, ou null si la
 * fiche ne permet pas le calcul.
 */
export function sportFromMuscu(v, program, memberId) {
  if (typeof memberId !== 'string' || !memberId) return null;
  const n = muscuNeeds(v);
  if (!n) return null;
  const macros = (x) => ({ kcal: x.kcal, protein: x.protein, carbs: x.carbs, fat: x.fat });
  const aProgramme = estObjet(program) && Array.isArray(program.days) && program.days.length > 0;
  return {
    memberId,
    weekdays: aProgramme ? trainingWeekdays(v) : null,
    train: macros(n.train),
    rest: macros(n.rest),
    avg: macros(n),
  };
}
