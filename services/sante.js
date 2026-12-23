// Santé connectée : Apple Santé (iOS, @kingstinct/react-native-healthkit) et Health Connect (Android,
// react-native-health-connect). Lecture : pas, sommeil, poids, calories actives, fréquence cardiaque au
// repos, séances de la montre, masse grasse, distance marche et course, eau bue.
// Écriture : iOS seulement, éteinte par défaut, les séances Muscu terminées et rien d'autre (section « Écriture »).
// Health Connect ne demande ni les pas ni la fréquence cardiaque au repos : Google Play a refusé la version 30
// (15/12/2026, règle du minimum de données) faute de les voir dans une fonction de l'app. iOS les garde.
// Les modules natifs sont chargés par require dans un try/catch : sur un ancien binaire (mise à jour OTA)
// ou en cas de refus, chaque fonction répond « non disponible » (valeurs nulles) sans jamais lever d'exception.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { versionAuMoins } from '../lib/pkce';

export const CLE_ACTIF = 'MENUS_SANTE_ACTIF';
export const CLE_JOURS = 'MENUS_SANTE_JOURS';
// Choix « enregistrer mes séances » ('1' ou absent) : propre à ce téléphone, hors MENUS_KEYS, jamais synchronisé.
export const CLE_ECRIRE = 'MENUS_SANTE_ECRIRE';
export const JOURS_SYNC = 14; // jours relus à chaque synchronisation
export const JOURS_MAX = 60; // jours gardés sur l'appareil
export const DELAI_SYNC_MS = 60 * 1000;

const PAS_MAX = 100000;
const KCAL_MAX = 5000;
const SOMMEIL_MAX_H = 16;
const POIDS_MIN = 20;
const POIDS_MAX = 400;
const FC_MIN = 25;
const FC_MAX = 220;
const GRAS_MIN = 2;
const GRAS_MAX = 75;
const DISTANCE_MAX_KM = 200;
const EAU_MAX_ML = 10000;
const SEANCE_MAX_MIN = 24 * 60;
const SEANCES_MAX = 20;

// Séances écrites par Pearl List : reconnues à leur source.
const SOURCE_APP = 'com.pearlstreets.list';
// Premier binaire dont la fenêtre d'autorisation annonce l'écriture (NSHealthUpdateUsageDescription, app.json).
const VERSION_ECRITURE = '1.0.23';
const HK_AUTORISE = 2; // HKAuthorizationStatus.sharingAuthorized
const HK_MUSCULATION = 50; // HKWorkoutActivityType.traditionalStrengthTraining
const DUREE_MIN_ECRITURE_MS = 60 * 1000;

// Types lus. Seul `seances` peut aussi être écrit.
const HK = {
  pas: 'HKQuantityTypeIdentifierStepCount',
  kcal: 'HKQuantityTypeIdentifierActiveEnergyBurned',
  poids: 'HKQuantityTypeIdentifierBodyMass',
  sommeil: 'HKCategoryTypeIdentifierSleepAnalysis',
  fcRepos: 'HKQuantityTypeIdentifierRestingHeartRate',
  gras: 'HKQuantityTypeIdentifierBodyFatPercentage',
  distance: 'HKQuantityTypeIdentifierDistanceWalkingRunning',
  eau: 'HKQuantityTypeIdentifierDietaryWater',
  seances: 'HKWorkoutTypeIdentifier',
};
// HKCategoryValueSleepAnalysis : 0 au lit, 1 endormi, 2 éveillé, 3 cœur, 4 profond, 5 paradoxal.
const HK_ENDORMI = new Set([1, 3, 4, 5]);
// SleepStageType (Health Connect) : 2 endormi, 4 léger, 5 profond, 6 paradoxal.
const HC_ENDORMI = new Set([2, 4, 5, 6]);
const HC_PERMISSIONS = [
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'Weight' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'read', recordType: 'BodyFat' },
  { accessType: 'read', recordType: 'Distance' },
  { accessType: 'read', recordType: 'Hydration' },
];

const VIDE = () => ({
  pas: null,
  sommeilH: null,
  poidsKg: null,
  kcalActives: null,
  fcRepos: null,
  seances: null,
  masseGrasse: null,
  distanceKm: null,
  eauMl: null,
});

/* ------------------------------------------ chargement tolérant ------------------------------------------ */

let cache = null; // { os, hk, hc } chargé une fois

function plateforme() {
  try {
    return require('react-native').Platform.OS;
  } catch {
    return null;
  }
}

function versionAndroid() {
  try {
    const v = Number(require('react-native').Platform.Version);
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

function charger() {
  const os = plateforme();
  if (cache && cache.os === os) return cache;
  const c = { os, hk: null, hc: null };
  try {
    if (os === 'ios') {
      const m = require('@kingstinct/react-native-healthkit');
      c.hk = m && (m.requestAuthorization || (m.default && m.default.requestAuthorization)) ? m : null;
    } else if (os === 'android' && versionAndroid() >= 26) {
      // Health Connect demande Android 8 (API 26) : sur Android 7 (API 24 et 25), module jamais chargé.
      const m = require('react-native-health-connect');
      c.hc = m && typeof m.requestPermission === 'function' ? m : null;
    }
  } catch {
    c.hk = null;
    c.hc = null;
  }
  cache = c;
  return c;
}

/** Vrai quand le module natif de la plateforme est présent dans ce binaire (sans interroger le système). */
export const moduleNatifPresent = () => {
  const c = charger();
  return !!(c.hk || c.hc);
};

/** Nom de la source pour les textes : 'apple' (Apple Santé), 'android' (Health Connect) ou null. */
export const sourceSante = () => {
  const c = charger();
  return c.hk ? 'apple' : c.hc ? 'android' : null;
};

export function _reinitialiser() {
  cache = null;
  enCours = null;
  derniereSync = 0;
  ecouteurs.clear();
}

/* ------------------------------------------ dates ------------------------------------------ */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
function bornes(dateKey) {
  const m = typeof dateKey === 'string' ? DATE_RE.exec(dateKey) : null;
  if (!m) return null;
  const [a, mo, j] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const debut = new Date(a, mo - 1, j, 0, 0, 0, 0);
  if (debut.getFullYear() !== a || debut.getMonth() !== mo - 1 || debut.getDate() !== j) return null;
  const fin = new Date(a, mo - 1, j + 1, 0, 0, 0, 0);
  // La nuit d'un jour : de la veille 18 h à 18 h ce jour-là (réveil dans la journée).
  const nuitDebut = new Date(a, mo - 1, j - 1, 18, 0, 0, 0);
  const nuitFin = new Date(a, mo - 1, j, 18, 0, 0, 0);
  return { debut, fin, nuitDebut, nuitFin };
}
const cleDe = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Clés de date de `debut` à `fin` incluses (au plus JOURS_MAX, les plus récentes). */
export function datesEntre(debut, fin) {
  const a = bornes(debut);
  const b = bornes(fin);
  if (!a || !b || a.debut > b.debut) return [];
  const out = [];
  for (let d = new Date(a.debut); d <= b.debut && out.length < 400; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    out.push(cleDe(d));
  }
  return out.slice(-JOURS_MAX);
}

/* ------------------------------------------ nettoyage des valeurs ------------------------------------------ */

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const pasOk = (v) => (num(v) !== null && v > 0 ? Math.min(PAS_MAX, Math.round(v)) : null);
const kcalOk = (v) => (num(v) !== null && v > 0 ? Math.min(KCAL_MAX, Math.round(v)) : null);
const poidsOk = (v) =>
  num(v) !== null && v >= POIDS_MIN && v <= POIDS_MAX ? Math.round(v * 10) / 10 : null;
const sommeilOk = (h) =>
  num(h) !== null && h > 0 ? Math.min(SOMMEIL_MAX_H, Math.round(h * 10) / 10) : null;

const fcOk = (v) => (num(v) !== null && v >= FC_MIN && v <= FC_MAX ? Math.round(v) : null);
// Apple Santé rend la masse grasse en fraction (0,22) ; Health Connect en pourcentage (22).
const grasOk = (v) => {
  if (num(v) === null || v <= 0) return null;
  const p = v <= 1 ? v * 100 : v;
  return p >= GRAS_MIN && p <= GRAS_MAX ? Math.round(p * 10) / 10 : null;
};
const distanceOk = (km) =>
  num(km) !== null && km >= 0.01 ? Math.min(DISTANCE_MAX_KM, Math.round(km * 100) / 100) : null;
const eauOk = (ml) => (num(ml) !== null && ml >= 1 ? Math.min(EAU_MAX_ML, Math.round(ml)) : null);
/** Résumé des séances d'un jour : { nombre, minutes, kcal } valide, sinon null. */
export const seancesOk = (x) => {
  if (!x || typeof x !== 'object') return null;
  const nombre = num(x.nombre) !== null && x.nombre >= 1 ? Math.min(SEANCES_MAX, Math.round(x.nombre)) : 0;
  const minutes = num(x.minutes) !== null && x.minutes > 0 ? Math.min(SEANCE_MAX_MIN, Math.round(x.minutes)) : 0;
  if (!nombre || !minutes) return null;
  return { nombre, minutes, kcal: kcalOk(x.kcal) || 0 };
};

/** Durée (heures) de l'union d'intervalles [début ms, fin ms] : deux sources qui se recouvrent comptent une fois. */
export function dureeUnionHeures(intervalles) {
  const l = (Array.isArray(intervalles) ? intervalles : [])
    .filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[1] > x[0])
    .sort((p, q) => p[0] - q[0]);
  let total = 0;
  let cur = null;
  for (const [d, f] of l) {
    if (!cur) cur = [d, f];
    else if (d <= cur[1]) cur[1] = Math.max(cur[1], f);
    else {
      total += cur[1] - cur[0];
      cur = [d, f];
    }
  }
  if (cur) total += cur[1] - cur[0];
  return total / 3600000;
}

const ms = (v) => (v instanceof Date ? v.getTime() : Date.parse(v));

/**
 * Séances d'un même jour [{ debut ms, fin ms, kcal? }] -> { nombre, minutes, kcal } ou null.
 * Deux séances qui se recouvrent (la même course enregistrée par la montre et par Strava, par exemple) ne
 * comptent qu'une fois : minutes = union des intervalles, kcal = la plus grande valeur du groupe.
 */
export function regrouperSeances(seances) {
  const l = (Array.isArray(seances) ? seances : [])
    .filter((x) => x && Number.isFinite(x.debut) && Number.isFinite(x.fin) && x.fin > x.debut)
    .sort((p, q) => p.debut - q.debut);
  const groupes = [];
  for (const x of l) {
    const k = num(x.kcal) !== null && x.kcal > 0 ? x.kcal : 0;
    const g = groupes[groupes.length - 1];
    if (g && x.debut < g.fin) {
      g.fin = Math.max(g.fin, x.fin);
      g.kcal = Math.max(g.kcal, k);
    } else groupes.push({ debut: x.debut, fin: x.fin, kcal: k });
  }
  if (!groupes.length) return null;
  return seancesOk({
    nombre: groupes.length,
    minutes: groupes.reduce((n, g) => n + (g.fin - g.debut), 0) / 60000,
    kcal: groupes.reduce((n, g) => n + g.kcal, 0),
  });
}

/**
 * Séances rangées par jour de début : { 'YYYY-MM-DD': { nombre, minutes, kcal } }. Une séance commencée la
 * veille au soir reste sur la veille, même si la lecture du jour la renvoie aussi.
 */
export function seancesParJour(seances) {
  const parJour = {};
  for (const x of Array.isArray(seances) ? seances : []) {
    if (!x || !Number.isFinite(x.debut)) continue;
    const d = cleDe(new Date(x.debut));
    (parJour[d] = parJour[d] || []).push(x);
  }
  const out = {};
  for (const d of Object.keys(parJour)) {
    const r = regrouperSeances(parJour[d]);
    if (r) out[d] = r;
  }
  return out;
}

/* ------------------------------------------ iOS : Apple Santé ------------------------------------------ */

const hkFn = (hk, nom) =>
  typeof hk[nom] === 'function' ? hk[nom] : hk.default && typeof hk.default[nom] === 'function' ? hk.default[nom] : null;

async function hkDisponible(hk) {
  const asyncFn = hkFn(hk, 'isHealthDataAvailableAsync');
  if (asyncFn) return !!(await asyncFn());
  const fn = hkFn(hk, 'isHealthDataAvailable');
  return fn ? !!(await fn()) : false;
}

/** Séance écrite par Pearl List (une source absente compte comme une autre app). */
const estSeanceApp = (w) => w?.sourceRevision?.source?.bundleIdentifier === SOURCE_APP;

async function hkLireJour(hk, b, dateKey) {
  const r = VIDE();
  const filtre = { date: { startDate: b.debut, endDate: b.fin } };
  const stats = hkFn(hk, 'queryStatisticsForQuantity');
  const echantillons = hkFn(hk, 'queryQuantitySamples');
  const categories = hkFn(hk, 'queryCategorySamples');
  // Lecture en échec (téléphone verrouillé, accès momentané refusé) : champ noté, l'ancienne valeur est gardée.
  const echecs = new Set();
  const essayer = async (f, ...cles) => {
    try {
      await f();
    } catch {
      cles.forEach((c) => echecs.add(c));
    }
  };
  await Promise.all([
    essayer(async () => {
      if (!stats) return;
      const x = await stats(HK.pas, ['cumulativeSum'], { filter: filtre, unit: 'count' });
      r.pas = pasOk(x && x.sumQuantity && x.sumQuantity.quantity);
    }, 'pas'),
    essayer(async () => {
      if (!stats) return;
      const x = await stats(HK.kcal, ['cumulativeSum'], { filter: filtre, unit: 'kcal' });
      r.kcalActives = kcalOk(x && x.sumQuantity && x.sumQuantity.quantity);
    }, 'kcalActives'),
    essayer(async () => {
      if (!echantillons) return;
      const l = await echantillons(HK.poids, { filter: filtre, limit: 1, ascending: false, unit: 'kg' });
      r.poidsKg = poidsOk(l && l[0] && l[0].quantity);
    }, 'poidsKg'),
    essayer(async () => {
      if (!categories) return;
      const l = await categories(HK.sommeil, {
        filter: { date: { startDate: b.nuitDebut, endDate: b.nuitFin } },
        limit: 0,
      });
      const iv = (Array.isArray(l) ? l : [])
        .filter((x) => x && HK_ENDORMI.has(Number(x.value)))
        .map((x) => [ms(x.startDate), ms(x.endDate)]);
      r.sommeilH = sommeilOk(dureeUnionHeures(iv));
    }, 'sommeilH'),
    essayer(async () => {
      if (!stats) return;
      const x = await stats(HK.fcRepos, ['discreteAverage'], { filter: filtre, unit: 'count/min' });
      r.fcRepos = fcOk(x && x.averageQuantity && x.averageQuantity.quantity);
    }, 'fcRepos'),
    essayer(async () => {
      if (!echantillons) return;
      const l = await echantillons(HK.gras, { filter: filtre, limit: 1, ascending: false, unit: '%' });
      r.masseGrasse = grasOk(l && l[0] && l[0].quantity);
    }, 'masseGrasse'),
    essayer(async () => {
      if (!stats) return;
      const x = await stats(HK.distance, ['cumulativeSum'], { filter: filtre, unit: 'km' });
      r.distanceKm = distanceOk(x && x.sumQuantity && x.sumQuantity.quantity);
    }, 'distanceKm'),
    essayer(async () => {
      if (!stats) return;
      const x = await stats(HK.eau, ['cumulativeSum'], { filter: filtre, unit: 'mL' });
      r.eauMl = eauOk(x && x.sumQuantity && x.sumQuantity.quantity);
    }, 'eauMl'),
    essayer(async () => {
      const seances = hkFn(hk, 'queryWorkoutSamples');
      if (!seances) return;
      const l = await seances({ filter: filtre, limit: 0 });
      // Nos propres séances sont déjà au journal Muscu : relues, elles passeraient pour celles de la montre.
      const autres = (Array.isArray(l) ? l : []).filter((w) => !estSeanceApp(w));
      const lues = autres.map((w) => {
        const debut = ms(w && w.startDate);
        const duree = w && w.duration ? num(w.duration.quantity) : null; // secondes
        const fin = duree !== null && duree > 0 ? debut + duree * 1000 : ms(w && w.endDate);
        return {
          debut,
          fin,
          kcal: w && w.totalEnergyBurned ? num(w.totalEnergyBurned.quantity) : null,
          type: w ? w.workoutActivityType : null,
        };
      });
      r.seances = seancesParJour(lues)[dateKey] || null;
    }, 'seances'),
  ]);
  return { valeurs: r, echecs };
}

/* ------------------------------------------ Android : Health Connect ------------------------------------------ */

async function hcPret(hc) {
  const statut = await hc.getSdkStatus();
  const ok = hc.SdkAvailabilityStatus ? hc.SdkAvailabilityStatus.SDK_AVAILABLE : 3;
  if (statut !== ok) return false;
  return !!(await hc.initialize());
}

const entre = (a, b) => ({
  operator: 'between',
  startTime: a.toISOString(),
  endTime: b.toISOString(),
});

async function hcLireJour(hc, b, dateKey) {
  const r = VIDE();
  // Lecture en échec (téléphone verrouillé, accès momentané refusé) : champ noté, l'ancienne valeur est gardée.
  const echecs = new Set();
  const essayer = async (f, ...cles) => {
    try {
      await f();
    } catch {
      cles.forEach((c) => echecs.add(c));
    }
  };
  await Promise.all([
    essayer(async () => {
      const x = await hc.aggregateRecord({
        recordType: 'ActiveCaloriesBurned',
        timeRangeFilter: entre(b.debut, b.fin),
      });
      r.kcalActives = kcalOk(x && x.ACTIVE_CALORIES_TOTAL && x.ACTIVE_CALORIES_TOTAL.inKilocalories);
    }, 'kcalActives'),
    essayer(async () => {
      const x = await hc.readRecords('Weight', { timeRangeFilter: entre(b.debut, b.fin) });
      const l = (x && Array.isArray(x.records) ? x.records : []).filter((w) => w && w.weight);
      l.sort((p, q) => ms(q.time) - ms(p.time));
      r.poidsKg = poidsOk(l[0] && l[0].weight.inKilograms);
    }, 'poidsKg'),
    essayer(async () => {
      const x = await hc.readRecords('SleepSession', { timeRangeFilter: entre(b.nuitDebut, b.nuitFin) });
      const iv = [];
      for (const sess of x && Array.isArray(x.records) ? x.records : []) {
        if (Array.isArray(sess.stages) && sess.stages.length) {
          for (const st of sess.stages) {
            if (HC_ENDORMI.has(Number(st.stage))) iv.push([ms(st.startTime), ms(st.endTime)]);
          }
        } else iv.push([ms(sess.startTime), ms(sess.endTime)]);
      }
      r.sommeilH = sommeilOk(dureeUnionHeures(iv));
    }, 'sommeilH'),
    essayer(async () => {
      const x = await hc.readRecords('BodyFat', { timeRangeFilter: entre(b.debut, b.fin) });
      const l = (x && Array.isArray(x.records) ? x.records : []).filter((w) => w && num(w.percentage) !== null);
      l.sort((p, q) => ms(q.time) - ms(p.time));
      r.masseGrasse = grasOk(l[0] && l[0].percentage);
    }, 'masseGrasse'),
    essayer(async () => {
      const x = await hc.aggregateRecord({ recordType: 'Distance', timeRangeFilter: entre(b.debut, b.fin) });
      r.distanceKm = distanceOk(x && x.DISTANCE && x.DISTANCE.inKilometers);
    }, 'distanceKm'),
    essayer(async () => {
      const x = await hc.aggregateRecord({ recordType: 'Hydration', timeRangeFilter: entre(b.debut, b.fin) });
      r.eauMl = eauOk(x && x.VOLUME_TOTAL && x.VOLUME_TOTAL.inMilliliters);
    }, 'eauMl'),
    essayer(async () => {
      const x = await hc.readRecords('ExerciseSession', { timeRangeFilter: entre(b.debut, b.fin) });
      const l = (x && Array.isArray(x.records) ? x.records : []).slice(0, SEANCES_MAX);
      // Health Connect ne rattache pas de calories à la séance : celles dépensées pendant la séance.
      const lues = await Promise.all(
        l.map(async (sess) => {
          const debut = ms(sess.startTime);
          const fin = ms(sess.endTime);
          let kcal = null;
          try {
            const k = await hc.aggregateRecord({
              recordType: 'ActiveCaloriesBurned',
              timeRangeFilter: entre(new Date(debut), new Date(fin)),
            });
            kcal = k && k.ACTIVE_CALORIES_TOTAL ? num(k.ACTIVE_CALORIES_TOTAL.inKilocalories) : null;
          } catch {
            /* séance sans calories */
          }
          return { debut, fin, kcal, type: sess.exerciseType };
        })
      );
      r.seances = seancesParJour(lues)[dateKey] || null;
    }, 'seances'),
  ]);
  return { valeurs: r, echecs };
}

/* ------------------------------------------ API publique ------------------------------------------ */

/** Vrai quand la santé du téléphone peut être lue (module présent ET service du système disponible). */
export async function estDisponible() {
  try {
    const c = charger();
    if (c.hk) return await hkDisponible(c.hk);
    if (c.hc) return await hcPret(c.hc);
  } catch {
    /* non disponible */
  }
  return false;
}

/**
 * Demande l'accès en lecture. -> { ok, raison } ; raison : null | 'indisponible' | 'refus'.
 * iOS ne dit pas si la lecture a été refusée : ok = la demande a abouti, une lecture sans donnée reste vide.
 */
export async function demanderAcces() {
  try {
    const c = charger();
    if (!(await estDisponible())) return { ok: false, raison: 'indisponible' };
    if (c.hk) {
      const fn = hkFn(c.hk, 'requestAuthorization');
      const ok = await fn({
        toRead: [HK.pas, HK.kcal, HK.poids, HK.sommeil, HK.fcRepos, HK.seances, HK.gras, HK.distance, HK.eau],
      });
      if (!ok) return { ok: false, raison: 'refus' };
    } else {
      const accordes = await c.hc.requestPermission(HC_PERMISSIONS);
      const l = Array.isArray(accordes) ? accordes : [];
      if (!l.some((p) => p && p.accessType === 'read')) return { ok: false, raison: 'refus' };
    }
    await AsyncStorage.setItem(CLE_ACTIF, '1').catch(() => {});
    return { ok: true, raison: null };
  } catch {
    return { ok: false, raison: 'refus' };
  }
}

/** L'utilisateur a connecté la santé (le choix est gardé sur l'appareil). */
export async function estConnecte() {
  try {
    return (await AsyncStorage.getItem(CLE_ACTIF)) === '1' && moduleNatifPresent();
  } catch {
    return false;
  }
}

/**
 * Vrai quand des jours ont bien été interrogés (lu, sans échec) et qu'aucun n'a rendu la moindre valeur.
 * lus : { 'YYYY-MM-DD': { valeurs, lu, echecs } } (lireJourDetail).
 */
export function lecturesVides(lus) {
  const l = Object.values(lus || {}).filter((x) => x && x.lu);
  return (
    l.length > 0 &&
    l.every(
      (x) =>
        !(x.echecs && x.echecs.size) &&
        Object.values(x.valeurs || {}).every((v) => v === null || v === undefined)
    )
  );
}

/**
 * Santé connectée mais rien de lu sur les `jours` derniers jours : iOS ne dit pas si l'accès a été refusé,
 * l'écran peut alors inviter à vérifier Réglages > Santé (Linking.openSettings). false quand la santé n'est
 * pas connectée, qu'une valeur a été lue ou que la lecture n'a pas pu se faire. Ne lève jamais.
 */
export async function connecteSansDonnee(now = new Date(), jours = 7) {
  try {
    if (!(await estConnecte())) return false;
    const fin = cleDe(now);
    const debut = cleDe(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (jours - 1)));
    const lus = {};
    for (const d of datesEntre(debut, fin)) lus[d] = await lireJourDetail(d);
    return lecturesVides(lus);
  } catch {
    return false;
  }
}

/** Arrête les lectures et efface les valeurs gardées. L'accès se retire dans les réglages du téléphone. */
export async function deconnecter() {
  try {
    await AsyncStorage.multiRemove([CLE_ACTIF, CLE_JOURS]);
  } catch {
    /* rien */
  }
  derniereSync = 0;
  prevenir({});
}

/**
 * { pas, sommeilH, poidsKg, kcalActives, fcRepos, seances: { nombre, minutes, kcal }, masseGrasse (%),
 * distanceKm, eauMl } d'un jour (YYYY-MM-DD) ; null pour tout ce qui manque.
 */
export async function lireJour(dateKey) {
  return (await lireJourDetail(dateKey)).valeurs;
}

/**
 * Comme lireJour, avec ce qui n'a pas pu être lu : { valeurs, lu, echecs }. lu = false quand rien n'a été
 * interrogé (service indisponible, erreur) ; echecs = champs dont la lecture a échoué (valeur inconnue, pas vide).
 */
async function lireJourDetail(dateKey) {
  const rate = { valeurs: VIDE(), lu: false, echecs: new Set() };
  const b = bornes(dateKey);
  if (!b) return rate;
  try {
    const c = charger();
    let r = null;
    if (c.hk && (await hkDisponible(c.hk))) r = await hkLireJour(c.hk, b, dateKey);
    else if (c.hc && (await hcPret(c.hc))) r = await hcLireJour(c.hc, b, dateKey);
    if (r) return { valeurs: r.valeurs, lu: true, echecs: r.echecs };
  } catch {
    /* rien */
  }
  return rate;
}

/** { 'YYYY-MM-DD': lireJour } de `debut` à `fin` incluses (au plus 60 jours, les plus récents). */
export async function lirePeriode(debut, fin) {
  const out = {};
  for (const d of datesEntre(debut, fin)) out[d] = await lireJour(d);
  return out;
}

/**
 * Fusion d'une relecture avec les valeurs gardées : un jour non lu garde tout, un champ en échec garde son
 * ancienne valeur ; seul un champ lu avec succès remplace (null = confirmé vide). -> nouvel objet des jours.
 */
export function fusionnerLectures(avant, lus) {
  const fusion = { ...(avant || {}) };
  for (const d of Object.keys(lus || {})) {
    const x = lus[d];
    if (!x || !x.lu) continue;
    const ancien = fusion[d] || {};
    const v = { ...x.valeurs };
    for (const c of x.echecs || []) v[c] = ancien[c] === undefined ? null : ancien[c];
    if (Object.values(v).some((y) => y !== null)) fusion[d] = v;
    else delete fusion[d];
  }
  return fusion;
}

/** Dernière pesée connue sur 90 jours : { poidsKg, date } ou null. */
export async function dernierPoids(now = new Date()) {
  try {
    const c = charger();
    const fin = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const debut = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() - 90);
    if (c.hk) {
      if (!(await hkDisponible(c.hk))) return null;
      const f = hkFn(c.hk, 'queryQuantitySamples');
      const l = await f(HK.poids, {
        filter: { date: { startDate: debut, endDate: fin } },
        limit: 1,
        ascending: false,
        unit: 'kg',
      });
      const x = l && l[0];
      const kg = poidsOk(x && x.quantity);
      return kg ? { poidsKg: kg, date: cleDe(new Date(ms(x.endDate || x.startDate))) } : null;
    }
    if (c.hc) {
      if (!(await hcPret(c.hc))) return null;
      const x = await c.hc.readRecords('Weight', { timeRangeFilter: entre(debut, fin) });
      const l = (x && Array.isArray(x.records) ? x.records : []).filter((w) => w && w.weight);
      l.sort((p, q) => ms(q.time) - ms(p.time));
      const kg = poidsOk(l[0] && l[0].weight.inKilograms);
      return kg ? { poidsKg: kg, date: cleDe(new Date(ms(l[0].time))) } : null;
    }
  } catch {
    /* rien */
  }
  return null;
}

/* ------------------------------------------ Écriture des séances (iOS) ------------------------------------------ */

/**
 * Vrai quand ce binaire peut écrire les séances : iOS, module présent et version native 1.0.23 ou plus. La
 * version est celle du binaire, jamais celle de la configuration, qui peut venir d'une mise à jour OTA.
 */
export function ecriturePossible() {
  try {
    const { hk } = charger();
    if (!hk || !hkFn(hk, 'saveWorkoutSample')) return false;
    return versionAuMoins(require('expo-application').nativeApplicationVersion, VERSION_ECRITURE);
  } catch {
    return false;
  }
}

/** Écriture des séances accordée dans Apple Santé (iOS le dit pour l'écriture, pas pour la lecture). */
async function ecritureAutorisee() {
  try {
    if (!ecriturePossible()) return false;
    const { hk } = charger();
    if (!(await hkDisponible(hk))) return false;
    return Number(await hkFn(hk, 'authorizationStatusFor')(HK.seances)) === HK_AUTORISE;
  } catch {
    return false;
  }
}

/** { active, refus } ; refus = choix allumé, mais autorisation retirée depuis dans Apple Santé. */
export async function etatEcriture() {
  try {
    if (!ecriturePossible() || (await AsyncStorage.getItem(CLE_ECRIRE)) !== '1')
      return { active: false, refus: false };
    const active = await ecritureAutorisee();
    return { active, refus: !active };
  } catch {
    return { active: false, refus: false };
  }
}

export const ecritureActive = async () => (await etatEcriture()).active;

/**
 * Demande l'autorisation puis allume l'écriture. -> { ok, raison } ; raison : null | 'indisponible' | 'refus'.
 * requestAuthorization répond vrai même après un refus : seul le statut fait foi. La lecture reste un choix séparé.
 */
export async function activerEcriture() {
  try {
    if (!ecriturePossible()) return { ok: false, raison: 'indisponible' };
    const { hk } = charger();
    if (!(await hkDisponible(hk))) return { ok: false, raison: 'indisponible' };
    // La lecture des séances sert à ne pas doubler celle de la montre.
    await hkFn(hk, 'requestAuthorization')({ toShare: [HK.seances], toRead: [HK.seances] });
    if (!(await ecritureAutorisee())) return { ok: false, raison: 'refus' };
    await AsyncStorage.setItem(CLE_ECRIRE, '1');
    return { ok: true, raison: null };
  } catch {
    return { ok: false, raison: 'refus' };
  }
}

/** Éteint l'écriture. Les séances déjà envoyées restent dans Apple Santé. */
export async function arreterEcriture() {
  try {
    await AsyncStorage.removeItem(CLE_ECRIRE);
  } catch {
    /* rien */
  }
}

/** Une autre source (la montre, par exemple) couvre déjà au moins la moitié de la séance. */
async function dejaEnregistree(hk, debut, fin) {
  try {
    const l = await hkFn(hk, 'queryWorkoutSamples')({
      filter: { date: { startDate: new Date(debut), endDate: new Date(fin) } },
      limit: 0,
    });
    const communs = (Array.isArray(l) ? l : [])
      .filter((w) => w && !estSeanceApp(w))
      .map((w) => [Math.max(debut, ms(w.startDate)), Math.min(fin, ms(w.endDate))]);
    return dureeUnionHeures(communs) * 3600000 >= (fin - debut) / 2;
  } catch {
    return false; // lecture impossible : la séance est écrite quand même
  }
}

const idSante = (id) => `pearllist.${id}`;

/**
 * Ajoute une séance Muscu terminée à Apple Santé : type, début et fin, sans calories (le journal n'en a pas).
 * `oubliee` : séance laissée ouverte, dont la fin n'est qu'estimée, donc jamais envoyée. Ne lève jamais.
 * -> true si la séance a été écrite.
 */
export async function ecrireSeance(session, { oubliee = false } = {}) {
  try {
    if (oubliee || !session || !session.id) return false;
    const { startedAt: debut, endedAt: fin } = session;
    if (!Number.isFinite(debut) || !Number.isFinite(fin) || fin - debut < DUREE_MIN_ECRITURE_MS) return false;
    if (!(await ecritureActive())) return false;
    const { hk } = charger();
    if (await dejaEnregistree(hk, debut, fin)) return false;
    // Clés exactes d'Apple. Ne pas prendre « HKSyncIdentifier » du type généré par la bibliothèque : ce n'est pas la bonne.
    await hkFn(hk, 'saveWorkoutSample')(HK_MUSCULATION, [], new Date(debut), new Date(fin), undefined, {
      HKMetadataKeySyncIdentifier: idSante(session.id),
      HKMetadataKeySyncVersion: 1,
    });
    return true;
  } catch {
    return false;
  }
}

/** Retire d'Apple Santé une séance supprimée du journal, même interrupteur éteint. Ne lève jamais. */
export async function supprimerSeance(id) {
  try {
    if (!id || !(await ecritureAutorisee())) return;
    await hkFn(charger().hk, 'deleteObjects')(HK.seances, {
      metadata: { withMetadataKey: 'HKMetadataKeySyncIdentifier', value: idSante(id) },
    });
  } catch {
    /* la suppression du journal n'en dépend pas */
  }
}

/* ------------------------------------------ valeurs gardées sur l'appareil ------------------------------------------ */

const ecouteurs = new Set();
let enCours = null;
let derniereSync = 0;

function prevenir(v) {
  for (const f of [...ecouteurs]) {
    try {
      f(v);
    } catch {
      /* un abonné défaillant n'arrête pas les autres */
    }
  }
}

/** S'abonne aux valeurs mises à jour. Renvoie la fonction de désabonnement. */
export function ecouterSante(fn) {
  ecouteurs.add(fn);
  return () => ecouteurs.delete(fn);
}

/** Nettoie ce qui a été lu : { 'YYYY-MM-DD': lireJour } sans jour vide (anciennes valeurs gardées comprises). */
export function nettoyerJours(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const d of Object.keys(raw).filter((k) => DATE_RE.test(k)).sort().slice(-JOURS_MAX)) {
    const j = raw[d] || {};
    const v = {
      pas: pasOk(j.pas),
      sommeilH: sommeilOk(j.sommeilH),
      poidsKg: poidsOk(j.poidsKg),
      kcalActives: kcalOk(j.kcalActives),
      fcRepos: fcOk(j.fcRepos),
      seances: seancesOk(j.seances),
      masseGrasse: grasOk(j.masseGrasse),
      distanceKm: distanceOk(j.distanceKm),
      eauMl: eauOk(j.eauMl),
    };
    if (Object.values(v).some((x) => x !== null)) out[d] = v;
  }
  return out;
}

/** Valeurs gardées lors de la dernière lecture (rien si la santé n'est pas connectée). */
export async function lireCache() {
  try {
    if (!(await estConnecte())) return {};
    const t = await AsyncStorage.getItem(CLE_JOURS);
    return nettoyerJours(t ? JSON.parse(t) : {});
  } catch {
    return {};
  }
}

/**
 * Relit les derniers jours et garde le résultat. Au premier plan seulement (appelée quand l'app devient active) ;
 * une lecture à la fois, au plus une par minute. -> les valeurs gardées, {} si non connecté.
 */
export function synchroniser({ now = new Date(), force = false } = {}) {
  if (enCours) return enCours;
  if (!force && Date.now() - derniereSync < DELAI_SYNC_MS) return lireCache();
  enCours = (async () => {
    try {
      if (!(await estConnecte())) return {};
      const fin = cleDe(now);
      const debut = cleDe(new Date(now.getFullYear(), now.getMonth(), now.getDate() - (JOURS_SYNC - 1)));
      const lus = {};
      for (const d of datesEntre(debut, fin)) lus[d] = await lireJourDetail(d);
      const avant = await lireCache();
      const propre = nettoyerJours(fusionnerLectures(avant, lus));
      await AsyncStorage.setItem(CLE_JOURS, JSON.stringify(propre)).catch(() => {});
      derniereSync = Date.now();
      prevenir(propre);
      return propre;
    } catch {
      return {};
    } finally {
      enCours = null;
    }
  })();
  return enCours;
}
