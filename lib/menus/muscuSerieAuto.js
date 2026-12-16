// Séance lancée avec « Commencer » sur la vidéo (portrait et plein écran), sans React : boutons, pas de
// l'horloge des répétitions (« un » au départ de l'aller, « deux » au départ du retour, rien après le dernier
// retour) et validation automatique à la dernière répétition. Même horloge que le compteur automatique
// (repClock, beatBetween de muscuTempo.js) : le tempo réglé de l'exercice fait la durée d'une répétition.
import { beatBetween, repClock } from './muscuTempo';

/**
 * Bouton principal du bas : 'echauffement' ou 'valider' (validation manuelle, pour finir une série plus tôt).
 * Le départ est sur la vidéo (boutonVideo, demande du 16/12) : plus jamais « Commencer la série » en bas.
 */
// eslint-disable-next-line no-unused-vars
export function boutonSerie({ inWarm, sec, auto, lancee, target }) {
  return inWarm ? 'echauffement' : 'valider';
}

/**
 * Bouton rond en bas à gauche de la vidéo (portrait et plein écran, demande du 16/12) : 'commencer' tant que
 * la séance n'est pas lancée, puis 'pause' ou 'reprendre'. enCours : série déjà partie seule (compteur
 * automatique du réglage) : 'pause' ou 'reprendre' aussi, comme les autres boutons « Pause ».
 */
export function boutonVideo({ enchainement, paused, enCours }) {
  if (!enchainement && !enCours) return 'commencer';
  return paused ? 'reprendre' : 'pause';
}

/**
 * Séance lancée (« Commencer » touché une fois) : la série à faire part seule (fin du repos, série ou exercice
 * suivant, échauffement, exercice en secondes). Jamais en pause, au repos, pendant un enregistrement, lecteur
 * plein écran ouvert (c'est lui qui déroule), séance finie ou série déjà lancée.
 */
export function doitLancerSeule({ enchainement, paused, rest, ended, hasCursor, busy, lancee, player }) {
  return !!(enchainement && hasCursor && !paused && !rest && !ended && !busy && !lancee && !player);
}

/**
 * Pause pendant un repos : le temps restant est gelé (gel, en ms) ; à la reprise la fin repart de maintenant
 * avec ce temps restant. rest : { end, total, … } ou null ; pause : nouvel état ; now : heure.
 */
export function gelerRepos(rest, pause, now) {
  if (!rest) return rest;
  if (pause) {
    if (rest.gel != null || !(rest.end > now)) return rest;
    return { ...rest, gel: rest.end - now };
  }
  if (rest.gel == null) return rest;
  const { gel, ...r } = rest;
  return { ...r, end: now + gel };
}

/**
 * Un pas de l'horloge : { start, frac } (départ de la répétition en cours, position 0 à 1), now, tempo (ms),
 * count (répétitions déjà comptées), target. Rend { start, frac, count, beat, finie, bipFin } : beat est le bip à
 * jouer ('tac' = aigu, départ de l'aller ; 'tic' = grave, départ du retour) ou null ; jamais de bip aigu une fois
 * la dernière répétition finie. bipFin : la dernière répétition se termine à ce pas (triple bip, une seule fois).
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
    bipFin: finie && count < target,
  };
}

/** Série lancée et dernière répétition comptée : elle se valide seule (même chemin que « Valider »). */
export function doitValiderSeule({ lancee, clockOn, count, target }) {
  return !!(lancee && clockOn && target > 0 && count >= target);
}
