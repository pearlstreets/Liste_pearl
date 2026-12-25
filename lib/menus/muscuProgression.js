// Progression d'un exercice de la section Muscu : réussite d'une séance, paliers de charge (double
// progression accélérée), variantes au poids du corps. Module pur : aucun React, aucun stockage, jamais
// d'exception. Il ne dépend que de la bibliothèque d'exercices (muscuTraining l'utilise pour suggestSets).
import { arr } from './util';
import { exerciseById } from './muscuExercises';
import { progresDuree } from './muscuDuree';

const r1 = (n) => Math.round(n * 10) / 10;

/** Séries réellement faites d'un exercice du journal (cochées, avec des répétitions). */
export const doneOf = (x) => arr(x && x.sets).filter((s) => s && s.done && s.reps > 0);

/**
 * Séries qui comptent pour juger la réussite : toutes les séries faites, sauf la dernière série dégressive
 * (charge plus légère, répétitions libres) quand l'exercice en avait une.
 */
export const workSets = (x) => {
  const sets = doneOf(x);
  return x && x.dropLast === true && sets.length > 2 ? sets.slice(0, -1) : sets;
};

/* --------------------------------------------- variantes --------------------------------------------- */

/** Chaînes de variantes du plus facile au plus dur (poids du corps). */
export const VARIANT_CHAINS = {
  pompes: ['pompes-genoux', 'pompes', 'pompes-declinees', 'pompes-archer'],
  dips: ['dips-banc', 'dips-banc-tendu', 'dips'],
  squat: ['squat-poids-corps', 'squat-bulgare-poids-corps', 'pistol-assiste'],
  gainage: ['gainage', 'gainage-dynamique'],
  tractions: ['tractions-elastique', 'tractions-negatives', 'tractions'],
  pike: ['pompes-pike', 'pompes-pike-surelevees'],
  mollets: ['mollets-poids-corps', 'mollets-une-jambe'],
};

/** { key, ids, index, total } de la chaîne d'un exercice, ou null (pas de variantes). */
export function chainOf(exId) {
  for (const [key, ids] of Object.entries(VARIANT_CHAINS)) {
    const index = ids.indexOf(exId);
    if (index >= 0) return { key, ids, index, total: ids.length };
  }
  return null;
}

/** Niveau « N sur M » d'un exercice à variantes : { n, m } ou null. */
export function variantLevel(exId) {
  const c = chainOf(exId);
  return c ? { n: c.index + 1, m: c.total } : null;
}

const doable = (id, owned) => {
  const ex = exerciseById(id);
  if (!ex) return false;
  if (!(owned instanceof Set)) return true;
  return owned.has(ex.equip) && arr(ex.needs).every((n) => owned.has(n));
};

/** Variante suivante faisable avec ce matériel (Set de codes, ou null = tout), sinon null. */
export function nextVariant(exId, owned = null) {
  const c = chainOf(exId);
  if (!c) return null;
  for (let i = c.index + 1; i < c.ids.length; i++) if (doable(c.ids[i], owned)) return c.ids[i];
  return null;
}

/** Première variante faisable de la chaîne (pour un débutant sans historique), sinon l'exercice lui-même. */
export function easiestVariant(exId, owned = null) {
  const c = chainOf(exId);
  if (!c) return exId;
  const at = c.ids.findIndex((id) => doable(id, owned));
  return at >= 0 && at <= c.index ? c.ids[at] : exId;
}

/* ------------------------------------------- performances ------------------------------------------- */

/**
 * Dernières fois qu'un exercice a été fait, de la plus récente à la plus ancienne :
 * [{ date, sets, repsMin, repsMax, effort }] (n au plus, séances commencées avant `beforeMs`).
 */
export function recentPerformances(log, exId, n = 3, beforeMs = Infinity) {
  const out = [];
  const l = arr(log);
  for (let i = l.length - 1; i >= 0 && out.length < n; i--) {
    const s = l[i];
    if (!s || !(s.startedAt < beforeMs)) continue;
    const x = arr(s.exercises).find((e) => e && e.exId === exId);
    const sets = workSets(x);
    if (sets.length)
      out.push({
        date: s.date,
        sets,
        repsMin: x.repsMin,
        repsMax: x.repsMax,
        effort: x.effort || null,
      });
  }
  return out;
}

const avgRpe = (sets) => {
  const v = sets.map((s) => s.rpe).filter((r) => r > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/**
 * Réussite d'une fois :
 *  - 'fail'    : au moins une série sous le bas de la fourchette (répétitions non atteintes) ;
 *  - 'topEasy' : toutes les séries au haut de la fourchette avec de la marge (deux répétitions de plus que le
 *                haut, effort ressenti « facile » ou RPE 7 au plus) ;
 *  - 'top'     : toutes les séries au haut, de justesse (ou effort « dur », RPE 9,5 et plus) ;
 *  - 'progress': dans la fourchette, pas encore au haut partout.
 * planned : { repsMin, repsMax, sets } ; null si rien n'a été fait.
 */
export function classify(perf, planned) {
  if (!perf || !arr(perf.sets).length) return null;
  const lo = Number(planned && planned.repsMin) || Number(perf.repsMin) || 1;
  const hi = Number(planned && planned.repsMax) || Number(perf.repsMax) || lo;
  const reps = perf.sets.map((s) => s.reps);
  if (reps.some((r) => r < lo)) return 'fail';
  const n = Number(planned && planned.sets) || perf.sets.length;
  const enough = perf.sets.length >= Math.min(n, Math.max(2, n - 1));
  if (!(enough && reps.every((r) => r >= hi))) return 'progress';
  const rpe = avgRpe(perf.sets);
  const hard = perf.effort === 'hard' || (rpe !== null && rpe >= 9.5);
  const easy = perf.effort === 'easy' || (rpe !== null && rpe <= 7);
  if (hard) return 'top';
  return Math.min(...reps) >= hi + 2 || easy ? 'topEasy' : 'top';
}

/* ------------------------------------------- paliers de charge ------------------------------------------- */

/**
 * Grand palier visé (kg) quand la marge est là : environ +5 à +10 % ou deux paliers de l'exercice. À arrondir
 * ensuite au matériel (snap 'down' : jamais plus lourd que prévu).
 */
export function bigStepTarget(topKg, inc) {
  const two = topKg + 2 * inc;
  return r1(two <= topKg * 1.15 ? two : Math.max(topKg * 1.1, topKg + inc));
}

/** Charge après deux échecs de suite : 10 % de moins (kg), à arrondir au matériel vers le bas. */
export const failLoadTarget = (topKg) => r1(topKg * 0.9);

/**
 * Prochaine charge et répétitions d'un exercice chargé d'après les dernières fois.
 * Entrée : { perfs (recentPerformances), planned, ex, fit (kg, 'up'|'down' -> kg réalisable), hold }.
 * Sortie : { kind, kg, reps(n) } où kind est 'first' | 'hold' | 'fail' | 'fail2' | 'big' | 'small' | 'reps'
 * ou 'top' (haut de fourchette sans charge plus lourde possible). hold : semaine allégée, charges gardées.
 */
export function decide({ perfs, planned, ex, fit, hold = false }) {
  const last = perfs[0];
  if (!last) return { kind: 'first' };
  const lo = planned.repsMin;
  const hi = planned.repsMax;
  const topKg = Math.max(...last.sets.map((s) => s.kg || 0));
  const cls = classify(last, planned);
  const prevCls = perfs[1]
    ? classify(perfs[1], { ...planned, repsMin: perfs[1].repsMin || lo, repsMax: perfs[1].repsMax || hi })
    : null;
  if (hold) return { kind: 'hold', kg: topKg, cls };
  if (cls === 'fail') {
    if (prevCls === 'fail' && topKg > 0 && ex.inc > 0) {
      const down = fit(failLoadTarget(topKg), 'down');
      if (down > 0 && down < topKg) return { kind: 'fail2', kg: down, cls };
    }
    return { kind: 'fail', kg: topKg, cls };
  }
  const topped = cls === 'top' || cls === 'topEasy';
  if (topped && ex.inc > 0) {
    const small = fit(r1(topKg + ex.inc), 'up');
    if (small > topKg + 1e-9) {
      if (cls === 'topEasy') {
        const big = fit(bigStepTarget(topKg, ex.inc), 'down');
        return { kind: 'big', kg: big > small ? big : small, cls };
      }
      return { kind: 'small', kg: small, cls };
    }
    return { kind: 'top', kg: topKg, cls };
  }
  return { kind: topped ? 'top' : 'reps', kg: topKg, cls };
}

/**
 * Étape suivante à afficher sur un exercice : { kind: 'level', n, m } (variantes), { kind: 'kg', kg } (palier
 * de charge réel), { kind: 'secs', n } (exercice tenu) ou { kind: 'reps' }.
 * topKg : meilleure charge de la dernière fois (0 si aucune) ; fit : arrondi au matériel.
 */
export function nextStep(exId, topKg = 0, fit = null) {
  const ex = exerciseById(exId);
  if (!ex) return null;
  const lv = variantLevel(exId);
  if (lv) return { kind: 'level', ...lv };
  if (ex.unit === 'sec') {
    if (!ex.reglage) return { kind: 'secs', n: 5 };
    // Durée fixe (30/30, tabata...) : rien à ajouter.
    const [, min, max] = ex.reglage;
    return min === max ? null : { kind: 'secs', n: progresDuree(min) };
  }
  if (ex.inc > 0 && !ex.bw && ex.equip !== 'elastique') {
    const base = topKg > 0 ? topKg : 0;
    let step = ex.inc;
    if (base > 0 && typeof fit === 'function') {
      const up = fit(r1(base + ex.inc), 'up');
      if (up > base + 1e-9) step = r1(up - base);
    }
    return { kind: 'kg', kg: step };
  }
  return { kind: 'reps' };
}
