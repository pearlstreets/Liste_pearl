// Réglages communs des animations (valeurs reprises de l'accueil Muscu et de la composition du programme).
import { Easing } from 'react-native';

/** Durées (ms). */
export const DUREES = {
  court: 150,
  moyen: 320, // entrée en cascade (Entree.js)
  long: 450,
  confettisMini: 900,
  confettisGrande: 1500, // chute des confettis (CompositionProgramme.js)
};

/** Décalage entre deux rangs d'une cascade (ms) et nombre de rangs décalés au plus. */
export const PAS_CASCADE_MS = 40;
export const RANGS_MAX = 8;

/** Montée d'une entrée en cascade (px). */
export const MONTEE_PX = 8;

/** Ressort commun (coche qui s'allume) et ressort de rebond plus mou. */
export const RESSORT = { friction: 5, tension: 160 };
export const RESSORT_REBOND = { friction: 4, tension: 120 };

/** Échelles : appui sur un bouton, écrasement avant le pop. */
export const ECHELLE_APPUI = 0.96;
export const ECHELLE_POP = 0.85;

/** Courbes. */
export const SORTIE = Easing.out(Easing.cubic);
export const CHUTE = Easing.in(Easing.quad);

/** Réglage « réduire les animations » lu tardivement : au-delà, plus d'animation d'arrivée. */
export { DELAI_LECTURE_MS } from '../../menus/muscu/useMouvementReduit';
