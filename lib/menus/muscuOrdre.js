// Ordre des exercices d'une séance, tel que la personne le voit. La séance de la semaine (plan) rapproche les
// supersets et peut laisser des exercices de côté : déplacer un exercice suit donc l'ordre affiché, puis
// l'enregistre. `src` = place d'un exercice du plan dans le programme enregistré.
import { cleanProgram } from './muscuTraining';

/** Exercices affichés, regroupés : un superset reste ensemble. Rend des listes de src. */
function groupes(affiches) {
  const out = [];
  affiches.forEach((x, i) => {
    const avant = affiches[i - 1];
    if (avant && x.superset && avant.superset === x.superset) out[out.length - 1].push(x.src);
    else out.push([x.src]);
  });
  return out;
}

/**
 * Nouvel ordre (liste de places enregistrées) quand l'exercice `src` monte (-1) ou descend (1) d'un cran à
 * l'écran, ou null s'il est au bout ou laissé de côté. `affiches` : exercices affichés ; `total` : nombre
 * d'exercices enregistrés. Un exercice laissé de côté garde sa place.
 */
export function ordreApres(affiches, total, src, dir) {
  const g = groupes(affiches);
  const n = g.findIndex((b) => b.includes(src));
  if (n < 0) return null;
  const k = g[n].indexOf(src);
  if (g[n][k + dir] !== undefined) {
    [g[n][k], g[n][k + dir]] = [g[n][k + dir], g[n][k]];
  } else {
    if (!g[n + dir]) return null;
    [g[n], g[n + dir]] = [g[n + dir], g[n]];
  }
  const suite = g.flat();
  const vus = new Set(suite);
  return Array.from({ length: total }, (_, i) => (vus.has(i) ? suite.shift() : i));
}

/** Programme avec les exercices de cette séance dans l'ordre donné (liste de places actuelles). */
export function ordonnerSeance(program, dayId, ordre) {
  const p = cleanProgram(program);
  if (!p) return p;
  return cleanProgram({
    ...p,
    days: p.days.map((d) =>
      d.id === dayId && ordre.length === d.exercises.length
        ? { ...d, exercises: ordre.map((i) => d.exercises[i]) }
        : d
    ),
  });
}
