// Muscu, yoga ou les deux : programme qui suit l'activité choisie (démarrage, onglet Sport, Profil).
// Module pur : aucun React, aucun stockage, jamais d'exception. Le programme remplacé rejoint toujours les
// programmes précédents : revenir à la muscu rend le programme de muscu tel qu'il était.
import { ACTIVITES, cleanMuscu } from './muscu';
import { ownedAt } from './muscuSetup';
import { activiteDe, buildProgram, cleanProgram } from './muscuTraining';
import { restoreSnapshot, snapshotsOf, withSnapshot } from './muscuProgramme';

// « Les deux » avec une seule séance par semaine : rien à alterner, la séance de musculation reste.
const seuleSeance = (fiche, program) =>
  !!(
    fiche &&
    fiche.activite === 'deux' &&
    program &&
    Array.isArray(program.days) &&
    program.days.length === 1 &&
    activiteDe(program) === 'muscu'
  );

/** Activité affichée : celle du programme (toujours vraie), sinon celle de la fiche. */
export function activiteAffichee(fiche, program) {
  if (seuleSeance(fiche, program)) return 'deux';
  return (
    activiteDe(program) || (fiche && ACTIVITES.includes(fiche.activite) ? fiche.activite : 'muscu')
  );
}

/** Programme neuf d'après la fiche. */
export function programmePour(fiche) {
  const p = cleanMuscu(fiche);
  return buildProgram({
    days: p.trainDays || 3,
    place: p.place,
    level: p.level,
    goal: p.goal,
    focus: p.focus,
    gymDays: p.gymDays,
    trainMin: p.trainMin,
    activite: p.activite,
    owned: { salle: ownedAt('salle'), maison: ownedAt('maison', p.home) },
  });
}

/**
 * Programme après un changement d'activité (fiche déjà à jour) : le programme précédent de cette activité s'il
 * a encore le bon nombre de séances et le même lieu, sinon un programme neuf. Le programme actuel est gardé
 * dans les précédents. Rend le même programme si l'activité ne change pas.
 */
export function programmeActivite(fiche, program) {
  const p = cleanMuscu(fiche);
  const cur = cleanProgram(program);
  if (cur && (activiteDe(cur) === p.activite || seuleSeance(p, cur))) return cur;
  if (!cur) return cleanProgram(programmePour(p));
  const profil = { trainDays: p.trainDays, trainWeekdays: p.trainWeekdays };
  const i = snapshotsOf(cur).findIndex(
    (s) =>
      activiteDe(s.program) === p.activite &&
      // Même nombre de séances par semaine qu'à l'époque (une séance retirée ou dupliquée à la main ne compte pas).
      (s.program.days.length === p.trainDays || (s.profil && s.profil.trainDays === p.trainDays)) &&
      s.program.place === p.place
  );
  const rendu = i >= 0 ? restoreSnapshot(cur, i, { profil }) : null;
  return rendu ? rendu.program : withSnapshot(programmePour(p), cur, { why: 'regen', profil });
}
