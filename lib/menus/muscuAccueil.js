// Accueil de l'onglet Muscu (volet Aujourd'hui) : ce que montrent la carte du jour et la bande de progrès,
// calculé à partir des données existantes seulement (journal des séances, programme). Sans React Native.
import { arr } from './util';
import { trainingStats, newRecords } from './muscuTraining';

// Séances relues au plus pour trouver le dernier record (les plus récentes d'abord).
const RECORD_FENETRE = 20;

/**
 * Dernier record battu : { exId, kg, reps, oneRm, date } de la séance la plus récente qui en a battu un
 * (meilleur des records de cette séance), sinon null. Une première fois n'est pas un record.
 */
export function dernierRecord(log, fenetre = RECORD_FENETRE) {
  const l = arr(log).filter((s) => s && Array.isArray(s.exercises) && Number.isFinite(s.startedAt));
  const recentes = [...l].sort((a, b) => b.startedAt - a.startedAt).slice(0, Math.max(0, fenetre));
  for (const s of recentes) {
    const recs = newRecords(l, s);
    if (!recs.length) continue;
    const best = [...recs].sort((a, b) => b.oneRm - a.oneRm || b.reps - a.reps)[0];
    return { exId: best.exId, kg: best.kg || 0, reps: best.reps, oneRm: best.oneRm, date: s.date };
  }
  return null;
}

/**
 * Bande de progrès de l'accueil : { seances, objectif, semaines, record }.
 * seances : séances faites cette semaine ; objectif : séances prévues par semaine (au moins 1) ;
 * semaines : semaines d'affilée avec au moins une séance ; record : dernierRecord (ou null).
 */
export function resumeAccueil(log, objectif, today) {
  const but = Math.max(1, Math.round(Number(objectif) || 0) || 3);
  const st = trainingStats(log, but, today);
  return {
    seances: st.thisWeek,
    objectif: but,
    semaines: st.streakWeeks,
    record: dernierRecord(log),
  };
}

/** Journal sans les séances lancées « quand même » un jour de repos : elles comptent, mais ne sont jamais fêtées. */
export const sansHorsPlan = (log) => arr(log).filter((s) => s && s.horsPlan !== true);

/** Objectif de la semaine atteint par les séances prévues : seul cas fêté. */
export function objectifAFeter(log, objectif, today) {
  const r = resumeAccueil(sansHorsPlan(log), objectif, today);
  return r.seances >= r.objectif;
}

/** Clé de la fête d'objectif : une fois par semaine et par personne (clé d'origine pour la personne principale). */
export const cleObjectif = (lundi, personneId) =>
  `muscu-objectif:${lundi}${personneId ? `:${personneId}` : ''}`;

/**
 * Muscles travaillés par une séance (muscle principal de chaque exercice, sans doublon, dans l'ordre),
 * au plus max. exerciseById : fonction qui rend la fiche d'un exercice ({ muscle }) ou undefined.
 */
export function musclesSeance(session, exerciseById, max = 4) {
  const out = [];
  for (const x of arr(session && session.exercises)) {
    const ex = x && typeof exerciseById === 'function' ? exerciseById(x.exId) : null;
    const m = ex && ex.muscle;
    if (m && !out.includes(m)) out.push(m);
    if (out.length >= max) break;
  }
  return out;
}
