// Règles de l'écran de séance Muscu, sans React ni module natif (testées seules) : bouton « Valider »,
// échauffements faits gardés hors de l'écran, son seulement pendant la série.

/** Second appui sur « Valider » juste après une série validée : ignoré pendant ce délai (ms). */
export const DOUBLE_APPUI_MS = 800;

/**
 * Effet d'un appui sur « Valider » : 'rien' (aucune série à faire, enregistrement en cours, double appui),
 * 'echauffement' (série d'échauffement suivante) ou 'serie' (la série en cours est validée).
 * rest : { at } du repos en cours (début du repos), ou null.
 */
export function actionValider({ cursor, busy, rest, inWarm, now = Date.now() }) {
  if (!cursor || busy) return 'rien';
  if (rest && rest.at > 0 && now - rest.at >= 0 && now - rest.at < DOUBLE_APPUI_MS) return 'rien';
  return inWarm ? 'echauffement' : 'serie';
}

/*
 * Échauffements faits { `${séance}:${exercice}`: nombre }, gardés hors de l'écran : la séance rouverte
 * (réduite puis rouverte, notification de fin du repos) reprend au bon endroit au lieu de reproposer les
 * échauffements. Seule la séance notée en dernier est gardée.
 */
let echauffements = {};
const seanceDe = (cle) => {
  const k = String(cle);
  const n = k.lastIndexOf(':');
  return n < 0 ? k : k.slice(0, n);
};

export const lireEchauffements = () => echauffements;

/** Note n échauffements faits pour la clé `${séance}:${exercice}` ; rend le nouvel objet. */
export function noterEchauffements(cle, n) {
  if (!cle) return echauffements;
  const seance = seanceDe(cle);
  const garde = {};
  for (const k of Object.keys(echauffements)) if (seanceDe(k) === seance) garde[k] = echauffements[k];
  echauffements = { ...garde, [cle]: Math.max(0, Number(n) || 0) };
  return echauffements;
}

export function _resetEchauffementsForTests() {
  echauffements = {};
}

/**
 * Son de la séance (musique et voix) : seulement pendant la série en cours. Coupé au repos, en pause, hors
 * séance (aucune série à faire, séance finie) et quand le réglage est éteint.
 */
export function sonPendantSerie({ dispo, pret, reglage, enSerie, enPause }) {
  return !!(dispo && pret && reglage && enSerie && !enPause);
}

/**
 * Bouton son de l'en-tête (une touche) : allumé tant que la musique, la voix (module audio présent) ou les
 * bruitages jouent. Un appui coupe tout s'il est allumé, sinon rallume tout. -> { allume, cible } : cible =
 * état à poser sur musique, voix et bruitages.
 */
export function sonGlobal({ dispo, music, voice, bruitages }) {
  const allume = !!(bruitages || (dispo && (music || voice)));
  return { allume, cible: !allume };
}

/** Exercice en secondes : après ce délai (s), ⏮ recommence au lieu de revenir en arrière. */
export const RECOMMENCER_SEC = 3;

/**
 * Bouton ⏮ de la séance (demande du 22/12), comme sur un lecteur de musique : série entamée -> 'recommencer'
 * (elle repart de zéro) ; série au début (pas lancée, ou tout juste recommencée) -> 'precedent' (exercice d'avant).
 */
export function actionFlecheGauche({ enSerie, count, sec }) {
  return enSerie && count >= (sec ? RECOMMENCER_SEC : 1) ? 'recommencer' : 'precedent';
}
