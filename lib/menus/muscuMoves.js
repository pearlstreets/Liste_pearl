// Section Muscu : séances manquées replanifiées. Module pur (aucun React, aucun stockage, jamais d'exception).
//
// La fiche garde `moves` : { 'AAAA-MM-JJ': dayId | 'rest' | 'skip' }. Un dayId place cette journée du
// programme ce jour-là, 'rest' y retire la séance déplacée ailleurs, 'skip' la séance passée (« Passer »,
// annulable ; les anciennes fiches gardaient 'rest' pour les deux). Sans `moves`, le plan de la semaine
// est exactement celui de weekPlan (muscuTraining.js), dont la forme de sortie { jour: journée } est gardée.
import { weekPlan, dateKey, cleanProgram } from './muscuTraining';
import { estObjet } from './util';

const DAY_MS = 86400000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Durée de conservation d'un déplacement (jours) : les 12 semaines passées que l'accueil laisse revoir. */
export const MOVES_KEEP_DAYS = 91;
/** Valeur d'un jour dont la séance a été passée (annulable). */
export const SKIP = 'skip';

const dayNum = (s) => Math.round(Date.parse(`${s}T12:00:00Z`) / DAY_MS);
const isDoneIn = (done, i) => (done instanceof Set ? done.has(i) : !!(done && done[i]));

/** Dates 'AAAA-MM-JJ' des 7 jours de la semaine (lundi = 0) d'après le lundi à midi (ms). */
export function weekDates(mondayMs) {
  return Array.from({ length: 7 }, (_, i) => dateKey(mondayMs + i * DAY_MS));
}

/**
 * Plan de la semaine avec les déplacements : { [jour]: journée }. Un dayId inconnu (programme refait)
 * est ignoré : le jour garde la séance du plan de base.
 */
export function movedWeekPlan(program, log, weekdays, todayIdx, done, moves, mondayMs) {
  const base = weekPlan(
    program,
    log,
    weekdays,
    todayIdx,
    done,
    Number.isFinite(mondayMs) ? dateKey(mondayMs) : undefined
  );
  if (!estObjet(moves) || !Object.keys(moves).length) return base;
  const p = cleanProgram(program);
  if (!p || !p.days.length) return base;
  const out = { ...base };
  weekDates(mondayMs).forEach((date, i) => {
    const mv = moves[date];
    if (!mv) return;
    if (mv === 'rest' || mv === SKIP) {
      delete out[i];
      return;
    }
    const day = p.days.find((d) => d.id === mv);
    if (day) out[i] = day;
  });
  return out;
}

/**
 * Plan de la semaine sans les jours passés d'avant la toute première séance du journal : un programme créé le
 * samedi n'a pas « manqué » les séances du lundi au vendredi. Même règle que les semaines passées (muscuSemaines).
 */
export function planDepuisDebut(plan, dates, log, todayIdx) {
  const premiere = (Array.isArray(log) ? log : []).reduce(
    (m, x) => (x && typeof x.date === 'string' && (!m || x.date < m) ? x.date : m),
    ''
  );
  const out = { ...plan };
  for (let i = 0; i < Math.min(7, todayIdx); i++) {
    if (!premiere || dates[i] < premiere) delete out[i];
  }
  return out;
}

/** Jours passés de la semaine avec une séance prévue et pas faite (index triés). */
export function missedDays(plan, done, todayIdx) {
  const out = [];
  for (let i = 0; i < Math.min(7, todayIdx); i++) {
    if (plan && plan[i] && !isDoneIn(done, i)) out.push(i);
  }
  return out;
}

/** Prochain jour libre après aujourd'hui dans la semaine (ni séance prévue, ni faite), sinon -1. */
export function nextFreeDay(plan, done, todayIdx) {
  for (let i = todayIdx + 1; i < 7; i++) {
    if (!(plan && plan[i]) && !isDoneIn(done, i)) return i;
  }
  return -1;
}

/** Déplacements sans ceux de plus de MOVES_KEEP_DAYS jours avant `today`. */
export function pruneMoves(moves, today) {
  const out = {};
  if (!estObjet(moves)) return out;
  const t = DATE_RE.test(String(today)) ? dayNum(today) : null;
  for (const [k, v] of Object.entries(moves)) {
    if (!DATE_RE.test(k) || typeof v !== 'string') continue;
    if (t !== null && t - dayNum(k) > MOVES_KEEP_DAYS) continue;
    out[k] = v;
  }
  return out;
}

/** « Passer » : la séance prévue ce jour-là est retirée. Rend de nouveaux déplacements. */
export function skipDay(moves, date, today) {
  return { ...pruneMoves(moves, today), [date]: SKIP };
}

/** Annule « Passer » : la séance prévue revient ce jour-là (rien d'autre ne change). */
export function unskipDay(moves, date, today) {
  const out = pruneMoves(moves, today);
  if (out[date] === SKIP) delete out[date];
  return out;
}

/** Déplace la journée `dayId` du jour `from` au jour `to` (aujourd'hui ou un jour libre). */
export function moveDay(moves, from, to, dayId, today) {
  const out = pruneMoves(moves, today);
  if (from !== to) out[from] = 'rest';
  out[to] = dayId;
  return out;
}

/**
 * Déplacement de la semaine qui touche le jour `idx` : { from, to } (index des jours) ou null. Sur le jour
 * d'origine ('rest'), le jour suivant qui reçoit sa journée ; sur le jour qui reçoit, le dernier jour
 * d'origine avant lui dont c'était la journée. `base` : plan de la semaine sans déplacements.
 */
export function movePairAt(moves, base, dates, idx) {
  if (!estObjet(moves) || !base || !Array.isArray(dates)) return null;
  const mv = moves[dates[idx]];
  if (!mv || mv === SKIP) return null;
  if (mv === 'rest') {
    const id = base[idx] && base[idx].id;
    if (!id) return null;
    for (let j = idx + 1; j < dates.length; j++)
      if (moves[dates[j]] === id) return { from: idx, to: j };
    return null;
  }
  for (let j = idx - 1; j >= 0; j--) {
    if (moves[dates[j]] === 'rest' && base[j] && base[j].id === mv) return { from: j, to: idx };
  }
  return null;
}

/** Annule un déplacement : la séance revient au jour `from`, le jour `to` retrouve son plan de base. */
export function unmoveDay(moves, from, to, today) {
  const out = pruneMoves(moves, today);
  if (out[from] === 'rest') delete out[from];
  if (out[to] && out[to] !== 'rest' && out[to] !== SKIP) delete out[to];
  return out;
}
