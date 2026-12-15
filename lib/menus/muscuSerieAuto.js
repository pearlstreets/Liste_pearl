// Série lancée avec « Commencer la série » (écran de séance portrait), sans React : bouton principal, pas de
// l'horloge des répétitions (« un » au départ de l'aller, « deux » au départ du retour, rien après le dernier
// retour) et validation automatique à la dernière répétition. Même horloge que le compteur automatique
// (repClock, beatBetween de muscuTempo.js) : le tempo réglé de l'exercice fait la durée d'une répétition.
import { beatBetween, repClock } from './muscuTempo';

/**
 * Bouton principal du bas : 'echauffement', 'commencer' (série pas encore lancée) ou 'valider'.
 * sec : exercice en secondes (minuteur, jamais « Commencer ») ; auto : compteur automatique du réglage (il
 * part tout seul, comme avant) ; lancee : « Commencer la série » déjà touché pour cette série.
 */
export function boutonSerie({ inWarm, sec, auto, lancee, target }) {
  if (inWarm) return 'echauffement';
  if (sec || auto || lancee || !(target > 0)) return 'valider';
  return 'commencer';
}

/**
 * Un pas de l'horloge : { start, frac } (départ de la répétition en cours, position 0 à 1), now, tempo (ms),
 * count (répétitions déjà comptées), target. Rend { start, frac, count, beat, finie } : beat est le repère à
 * dire ('tac' = « un », 'tic' = « deux ») ou null ; jamais de « un » une fois la dernière répétition finie.
 */
export function pasSerie({ start, frac, now, tempo, count, target }) {
  const r = repClock(start, now, tempo);
  const beat = beatBetween(frac, r.done + r.phase);
  const finie = count + r.done >= target;
  return {
    start: r.start,
    frac: r.phase,
    count: Math.min(target, count + r.done),
    beat: beat && !(beat === 'tac' && finie) ? beat : null,
    finie,
  };
}

/** Série lancée et dernière répétition comptée : elle se valide seule (même chemin que « Valider »). */
export function doitValiderSeule({ lancee, clockOn, count, target }) {
  return !!(lancee && clockOn && target > 0 && count >= target);
}
