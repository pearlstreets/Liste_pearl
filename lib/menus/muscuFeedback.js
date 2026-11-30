// Retours de la séance Muscu : écran allumé, vibrations courtes, record battu en direct, écart avec la
// dernière fois. Tout est protégé : un binaire sans le module natif (mise à jour OTA sur un ancien build,
// web) ne plante jamais, la fonction devient simplement sans effet.
// - Écran allumé : expo-keep-awake (dépendance d'expo, présente dans les binaires publiés), chargé à la
//   demande dans un try/catch, comme services/cookAlerts.js.
// - Vibrations : Vibration de React Native, seulement app au premier plan, au plus une toutes les 250 ms.
//   Sur iOS la durée n'est pas réglable (environ 0,4 s) : pas de petite vibration à chaque série, seul le
//   record vibre.
import { AppState, Platform, Vibration } from 'react-native';
import { oneRm } from './muscuTraining';

/* -------------------------------------------- écran allumé -------------------------------------------- */

let keepAwake; // undefined = pas encore essayé, null = indisponible
function awakeModule() {
  if (keepAwake !== undefined) return keepAwake;
  keepAwake = null;
  try {
    const m = require('expo-keep-awake');
    if (m && typeof m.activateKeepAwakeAsync === 'function') keepAwake = m;
  } catch {
    keepAwake = null;
  }
  return keepAwake;
}

/** Garde l'écran allumé (on) ou le libère, pour une étiquette donnée. Ne lève jamais. */
export function keepScreenAwake(on, tag = 'muscu') {
  const m = awakeModule();
  if (!m) return;
  try {
    if (on) Promise.resolve(m.activateKeepAwakeAsync(tag)).catch(() => {});
    else Promise.resolve(m.deactivateKeepAwake(tag)).catch(() => {});
  } catch {}
}

/* --------------------------------------------- vibrations --------------------------------------------- */

const GAP_MS = 250;
let lastBuzz = 0;

function buzz(pattern, now = Date.now()) {
  if (Platform.OS === 'web') return false;
  if (now - lastBuzz < GAP_MS) return false;
  try {
    if (AppState.currentState && AppState.currentState !== 'active') return false;
    lastBuzz = now;
    Vibration.vibrate(pattern);
    return true;
  } catch {
    return false;
  }
}

/** Petite vibration à la validation d'une série (Android seulement, voir plus haut). */
export function tapSet() {
  if (Platform.OS !== 'android') return false;
  return buzz(15);
}

/** Vibration plus longue pour un record battu. */
export function buzzRecord() {
  return buzz(Platform.OS === 'android' ? [0, 60, 80, 140] : 400);
}

/** Pour les tests : remet à zéro le plafond de fréquence. */
export function _resetFeedback() {
  lastBuzz = 0;
  keepAwake = undefined;
}

/* ------------------------------------------ record en direct ------------------------------------------ */

/**
 * La série (kg, reps) bat-elle le record de l'exercice ? prev : record des séances d'avant (records(), ou
 * undefined), earlier : séries déjà faites de cet exercice pendant la séance. Même règle que newRecords :
 * 1RM estimé plus haut, ou, sans charge des deux côtés (poids du corps, exercice chronométré), plus de
 * répétitions (ou de secondes). Jamais de record la première fois (pas de référence) ni sans répétitions.
 */
export function beatsRecord(prev, earlier, kg, reps, isSec = false) {
  if (!prev || !(reps > 0)) return false;
  const rmOf = (k, r) => (isSec ? 0 : oneRm(k || 0, r));
  let bestRm = prev.oneRm || 0;
  let bestReps = bestRm === 0 ? prev.reps || 0 : 0;
  for (const st of earlier || []) {
    if (!st || !(st.reps > 0)) continue;
    const rm = rmOf(st.kg, st.reps);
    if (rm > bestRm) {
      bestRm = rm;
      bestReps = 0;
    } else if (rm === 0 && bestRm === 0 && st.reps > bestReps) bestReps = st.reps;
  }
  const rm = rmOf(kg, reps);
  if (rm > bestRm) return true;
  return rm === 0 && bestRm === 0 && reps > bestReps;
}

/* ------------------------------------------- dernière fois ------------------------------------------- */

/** Meilleure série de la dernière fois (charge la plus haute, puis plus de répétitions), ou null. */
export function topSet(sets) {
  let b = null;
  for (const st of sets || []) {
    if (!st) continue;
    const k = st.kg || 0;
    const bk = b ? b.kg || 0 : -1;
    if (!b || k > bk || (k === bk && (st.reps || 0) > (b.reps || 0))) b = st;
  }
  return b;
}

/** Écart de la série prévue avec la meilleure de la dernière fois : { kg, reps } (différences). */
export function prevDelta(top, kg, reps) {
  if (!top) return null;
  return {
    kg: Math.round(((kg || 0) - (top.kg || 0)) * 100) / 100,
    reps: (reps || 0) - (top.reps || 0),
  };
}
