// Le geste d'un exercice en trois étapes (titre d'un mot, consigne courte) et l'erreur à éviter. Les phrases sont
// partagées entre exercices et traduites (menus.muscu.geste) ; muscuGesteData.js dit lesquelles pour chaque exercice.
import { GESTES } from './muscuGesteData';

const VIDE = { v: [], c: [], e: '', large: 1, bout: 0.5 };
const lire = (exId) =>
  Object.prototype.hasOwnProperty.call(GESTES, exId) ? GESTES[exId] : null;

/** Cadrage et bout du mouvement : large (part de l'image occupée), bout (position 0..1 de l'image 2). */
export function cadreDe(exId) {
  const g = lire(exId);
  if (!g) return { large: VIDE.large, bout: VIDE.bout };
  return { large: Math.min(1, (g[3] || 100) / 100), bout: Math.max(0.15, Math.min(0.85, (g[4] || 50) / 100)) };
}

/** -> { etapes: [{ titre, texte } x 3], erreur } ou null (exercice sans consignes : l'appelant garde le conseil). */
export function gesteDe(t, exId) {
  const g = lire(exId);
  if (!g || !g[0]) return null;
  const v = g[0].split(' ');
  const c = g[1].split(' ');
  return {
    etapes: v.map((k, i) => ({ titre: t(`muscu.geste.v.${k}`), texte: t(`muscu.geste.c.${c[i]}`) })),
    erreur: g[2] ? t(`muscu.geste.e.${g[2]}`) : '',
  };
}

/** Étape éclairée (0, 1, 2) : la mise en place avant le départ, puis l'aller et le retour avec la vidéo. */
export const etapeDe = (enCours, phase, bout = 0.5) => (!enCours ? 0 : phase < bout ? 1 : 2);
