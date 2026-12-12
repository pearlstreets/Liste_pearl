// Santé connectée : Apple Santé (iOS, @kingstinct/react-native-healthkit) et Health Connect (Android,
// react-native-health-connect). Lecture seule : pas, sommeil, poids, calories actives.
// Les modules natifs sont chargés par require dans un try/catch : sur un ancien binaire (mise à jour OTA)
// ou en cas de refus, chaque fonction répond « non disponible » (valeurs nulles) sans jamais lever d'exception.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const CLE_ACTIF = 'MENUS_SANTE_ACTIF';
export const CLE_JOURS = 'MENUS_SANTE_JOURS';
export const JOURS_SYNC = 14; // jours relus à chaque synchronisation
export const JOURS_MAX = 60; // jours gardés sur l'appareil
export const DELAI_SYNC_MS = 60 * 1000;

const PAS_MAX = 100000;
const KCAL_MAX = 5000;
const SOMMEIL_MAX_H = 16;
const POIDS_MIN = 20;
const POIDS_MAX = 400;

// Types lus (aucune écriture n'est demandée).
const HK = {
  pas: 'HKQuantityTypeIdentifierStepCount',
  kcal: 'HKQuantityTypeIdentifierActiveEnergyBurned',
  poids: 'HKQuantityTypeIdentifierBodyMass',
  sommeil: 'HKCategoryTypeIdentifierSleepAnalysis',
};
// HKCategoryValueSleepAnalysis : 0 au lit, 1 endormi, 2 éveillé, 3 cœur, 4 profond, 5 paradoxal.
const HK_ENDORMI = new Set([1, 3, 4, 5]);
// SleepStageType (Health Connect) : 2 endormi, 4 léger, 5 profond, 6 paradoxal.
const HC_ENDORMI = new Set([2, 4, 5, 6]);
const HC_PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'Weight' },
  { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
];

const VIDE = () => ({ pas: null, sommeilH: null, poidsKg: null, kcalActives: null });

/* ------------------------------------------ chargement tolérant ------------------------------------------ */

let cache = null; // { os, hk, hc } chargé une fois

function plateforme() {
  try {
    return require('react-native').Platform.OS;
  } catch {
    return null;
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
    } else if (os === 'android') {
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

/* ------------------------------------------ iOS : Apple Santé ------------------------------------------ */

const hkFn = (hk, nom) =>
  typeof hk[nom] === 'function' ? hk[nom] : hk.default && typeof hk.default[nom] === 'function' ? hk.default[nom] : null;

async function hkDisponible(hk) {
  const asyncFn = hkFn(hk, 'isHealthDataAvailableAsync');
  if (asyncFn) return !!(await asyncFn());
  const fn = hkFn(hk, 'isHealthDataAvailable');
  return fn ? !!(await fn()) : false;
}

async function hkLireJour(hk, b) {
  const r = VIDE();
  const filtre = { date: { startDate: b.debut, endDate: b.fin } };
  const stats = hkFn(hk, 'queryStatisticsForQuantity');
  const echantillons = hkFn(hk, 'queryQuantitySamples');
  const categories = hkFn(hk, 'queryCategorySamples');
  const essayer = async (f) => {
    try {
      await f();
    } catch {
      /* valeur laissée à null */
    }
  };
  await Promise.all([
    essayer(async () => {
      if (!stats) return;
      const x = await stats(HK.pas, ['cumulativeSum'], { filter: filtre, unit: 'count' });
      r.pas = pasOk(x && x.sumQuantity && x.sumQuantity.quantity);
    }),
    essayer(async () => {
      if (!stats) return;
      const x = await stats(HK.kcal, ['cumulativeSum'], { filter: filtre, unit: 'kcal' });
      r.kcalActives = kcalOk(x && x.sumQuantity && x.sumQuantity.quantity);
    }),
    essayer(async () => {
      if (!echantillons) return;
      const l = await echantillons(HK.poids, { filter: filtre, limit: 1, ascending: false, unit: 'kg' });
      r.poidsKg = poidsOk(l && l[0] && l[0].quantity);
    }),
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
    }),
  ]);
  return r;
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

async function hcLireJour(hc, b) {
  const r = VIDE();
  const essayer = async (f) => {
    try {
      await f();
    } catch {
      /* valeur laissée à null */
    }
  };
  await Promise.all([
    essayer(async () => {
      const x = await hc.aggregateRecord({ recordType: 'Steps', timeRangeFilter: entre(b.debut, b.fin) });
      r.pas = pasOk(x && x.COUNT_TOTAL);
    }),
    essayer(async () => {
      const x = await hc.aggregateRecord({
        recordType: 'ActiveCaloriesBurned',
        timeRangeFilter: entre(b.debut, b.fin),
      });
      r.kcalActives = kcalOk(x && x.ACTIVE_CALORIES_TOTAL && x.ACTIVE_CALORIES_TOTAL.inKilocalories);
    }),
    essayer(async () => {
      const x = await hc.readRecords('Weight', { timeRangeFilter: entre(b.debut, b.fin) });
      const l = (x && Array.isArray(x.records) ? x.records : []).filter((w) => w && w.weight);
      l.sort((p, q) => ms(q.time) - ms(p.time));
      r.poidsKg = poidsOk(l[0] && l[0].weight.inKilograms);
    }),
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
    }),
  ]);
  return r;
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
      const ok = await fn({ toRead: [HK.pas, HK.kcal, HK.poids, HK.sommeil] });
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

/** { pas, sommeilH, poidsKg, kcalActives } d'un jour (YYYY-MM-DD) ; null pour tout ce qui manque. */
export async function lireJour(dateKey) {
  const b = bornes(dateKey);
  if (!b) return VIDE();
  try {
    const c = charger();
    if (c.hk) return (await hkDisponible(c.hk)) ? await hkLireJour(c.hk, b) : VIDE();
    if (c.hc) return (await hcPret(c.hc)) ? await hcLireJour(c.hc, b) : VIDE();
  } catch {
    /* rien */
  }
  return VIDE();
}

/** { 'YYYY-MM-DD': lireJour } de `debut` à `fin` incluses (au plus 60 jours, les plus récents). */
export async function lirePeriode(debut, fin) {
  const out = {};
  for (const d of datesEntre(debut, fin)) out[d] = await lireJour(d);
  return out;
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

/** Nettoie ce qui a été lu : { 'YYYY-MM-DD': { pas, sommeilH, poidsKg, kcalActives } } sans jour vide. */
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
      const lus = await lirePeriode(debut, fin);
      const avant = await lireCache();
      const fusion = { ...avant };
      for (const d of Object.keys(lus)) {
        const v = lus[d];
        if (Object.values(v).some((x) => x !== null)) fusion[d] = v;
        else delete fusion[d];
      }
      const propre = nettoyerJours(fusion);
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
