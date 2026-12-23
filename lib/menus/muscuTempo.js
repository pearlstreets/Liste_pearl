// Rythme des répétitions de la séance Muscu : durée d'une répétition en millisecondes, réglable par pas de
// 0,5 s entre 1,5 s et 6 s. Une seule horloge par répétition pilote le compteur, l'animation (une boucle
// complète = une répétition) et la voix. Valeur par défaut selon l'exercice, choix gardé par exercice sur
// l'appareil (meta.muscuTempo, comme muscuMusic et muscuVoice).
import { loadMeta, setMeta } from './storage';

export const TEMPO_MIN = 1500;
export const TEMPO_MAX = 6000;
export const TEMPO_STEP = 500;
export const TEMPO_DEFAULT = 3000;
export const TEMPO_FAST = 2000;
export const TEMPO_YOGA = 5000;

/** Durée valide la plus proche (pas de 0,5 s, bornée) ; null si la valeur n'est pas un nombre. */
export function clampTempo(ms) {
  const v = Number(ms);
  if (!Number.isFinite(v)) return null;
  const pas = Math.round(v / TEMPO_STEP) * TEMPO_STEP;
  return Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, pas));
}

/** Rythme par défaut : 2 s pour le cardio au poids du corps (burpees, corde, boxe, sauts), 5 s pour le yoga
 * (une respiration), 3 s sinon. */
export function defaultTempo(ex) {
  if (ex && ex.muscle === 'yoga') return TEMPO_YOGA;
  return ex && ex.muscle === 'cardio' ? TEMPO_FAST : TEMPO_DEFAULT;
}

/** Un pas plus rapide (dir > 0, répétition plus courte) ou plus lent (dir < 0). */
export function stepTempo(ms, dir) {
  const base = clampTempo(ms) || TEMPO_DEFAULT;
  return clampTempo(base + (dir > 0 ? -TEMPO_STEP : TEMPO_STEP));
}

/** Rythme gardé pour un exercice, sinon celui par défaut. */
export function tempoFor(saved, ex) {
  const v = ex && saved && saved[ex.id];
  return (v != null && clampTempo(v)) || defaultTempo(ex);
}

/** Nettoyage du réglage enregistré : { exId: ms } avec des durées valides. */
export function cleanTempos(v) {
  const out = {};
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
  for (const [k, ms] of Object.entries(v)) {
    const c = typeof ms === 'number' ? clampTempo(ms) : null;
    if (k && c) out[k] = c;
  }
  return out;
}

/** Rythmes gardés sur l'appareil : { exId: ms }. */
export async function loadTempos() {
  try {
    const m = (await loadMeta()) || {};
    return cleanTempos(m.muscuTempo);
  } catch {
    return {};
  }
}

/** Garde le rythme d'un exercice ; rend la table à jour. */
export async function saveTempo(exId, ms) {
  const c = clampTempo(ms);
  if (!exId || !c) return loadTempos();
  try {
    const cur = await loadTempos();
    const next = { ...cur, [exId]: c };
    await setMeta({ muscuTempo: next });
    return next;
  } catch {
    return {};
  }
}

/**
 * Horloge d'une répétition, sans dérive : à partir de l'instant de départ de la répétition en cours, rend
 * combien de répétitions sont finies, le départ de la répétition en cours et la position dans la boucle (0 à 1).
 */
export function repClock(start, now, repMs) {
  const d = Math.max(TEMPO_STEP, repMs || TEMPO_DEFAULT);
  const el = Math.max(0, now - start);
  const done = Math.floor(el / d);
  return { done, start: start + done * d, phase: (el - done * d) / d };
}

/**
 * Repères rythmiques franchis entre deux positions de l'horloge, en répétitions (0,5 = mi-boucle, 1 = fin de
 * boucle) : « tic » à chaque mi-répétition (descente), « tac » à chaque fin de répétition (montée). Rend le
 * dernier repère franchi, ou null : après une minuterie en retard, un seul son part, jamais une rafale.
 */
export function beatBetween(from, to) {
  if (!(to > from) || !Number.isFinite(from) || !Number.isFinite(to)) return null;
  const last = Math.floor(to * 2);
  if (last <= Math.floor(from * 2)) return null;
  return last % 2 ? 'tic' : 'tac';
}
