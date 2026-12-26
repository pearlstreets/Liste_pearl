// Semaines défilables de l'accueil Muscu (demande du user du 26/12) : la semaine en cours, celles d'avant (séances
// faites et manquées) et celles d'après (séances prévues). Fonctions pures.
import { dateKey } from './muscuTraining';
import { movedWeekPlan, weekDates } from './muscuMoves';

const DAY_MS = 86400000;
/** Semaines proposées avant et après celle en cours. */
export const SEMAINES_AVANT = 12;
export const SEMAINES_APRES = 8;

const arr = (x) => (Array.isArray(x) ? x : []);

/**
 * { [decalage]: { lundi, dates, done, plan, seances } } : 0 = semaine en cours, -1 = la précédente, 1 = la suivante.
 * - Semaine passée : une séance prévue et pas faite n'est gardée dans `plan` (donc « manquée ») qu'à partir de la toute
 *   première séance du journal, et jamais si toutes les séances de la semaine ont été faites (même un autre jour).
 * - Semaine à venir : la rotation continue après les séances encore prévues d'ici là.
 */
export function semainesDefilables({ program, log, weekdays, todayIdx, moves, monday }) {
  const l = arr(log).filter((x) => x && typeof x.date === 'string');
  const premiere = l.reduce((m, x) => (!m || x.date < m ? x.date : m), '');
  const out = {};
  const base = (decal) => {
    const lundi = monday + decal * 7 * DAY_MS;
    const dates = weekDates(lundi);
    const done = {};
    let seances = 0;
    for (const x of l) {
      const i = dates.indexOf(x.date);
      if (i < 0) continue;
      done[i] = x;
      seances++;
    }
    return { lundi: dateKey(lundi), ms: lundi, dates, done, seances };
  };

  for (let k = -SEMAINES_AVANT; k < 0; k++) {
    const { ms, ...w } = base(k);
    const plan = movedWeekPlan(program, l, weekdays, 7, w.done, moves, ms);
    const complete = Object.keys(w.done).length >= arr(weekdays).length;
    for (const i of Object.keys(plan)) {
      if (!w.done[i] && (complete || !premiere || w.dates[i] < premiere)) delete plan[i];
    }
    out[k] = { ...w, plan };
  }

  // Journal prolongé par les séances encore prévues : la semaine suivante repart de la bonne séance.
  let suite = l;
  for (let k = 0; k <= SEMAINES_APRES; k++) {
    const { ms, ...w } = base(k);
    const plan = movedWeekPlan(program, suite, weekdays, k ? -1 : todayIdx, w.done, moves, ms);
    out[k] = { ...w, plan };
    const prevues = [];
    for (let i = k ? 0 : todayIdx; i < 7; i++) {
      if (plan[i] && !w.done[i]) prevues.push({ date: w.dates[i], dayId: plan[i].id });
    }
    suite = [...suite, ...prevues];
  }
  return out;
}
