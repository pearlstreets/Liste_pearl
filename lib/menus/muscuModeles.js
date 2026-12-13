// Section Muscu : modèles de programme (« Modèles ») : full body 3 jours, haut / bas 4 jours, push / pull /
// jambes 3 ou 6 jours, 5x5 force, débutant maison sans matériel, haltères seulement. Chaque modèle est bâti
// avec le matériel, le niveau, l'objectif et la durée de la personne (buildProgram), jamais avec un exercice
// infaisable. Module pur : aucun React, aucun stockage, jamais d'exception.
import { arr } from './util';
import { buildProgram, cleanProgram } from './muscuTraining';
import { exerciseById, alternativesOf } from './muscuExercises';
import { canDo } from './muscuSetup';

/**
 * Modèles proposés : id, nombre de séances, découpage (splits) ou séances imposées (force5x5), matériel
 * restreint (only : codes de matériel gardés en plus des appuis banc / barre de traction).
 */
export const MODELES = [
  { id: 'full3', days: 3, splits: ['fullA', 'fullB', 'fullC'], icon: 'body-outline' },
  { id: 'hautbas4', days: 4, splits: ['haut', 'bas', 'haut2', 'bas2'], icon: 'swap-vertical-outline' },
  { id: 'ppl3', days: 3, splits: ['push', 'pull', 'jambes'], icon: 'repeat-outline' },
  {
    id: 'ppl6',
    days: 6,
    splits: ['push', 'pull', 'jambes', 'push2', 'pull2', 'jambes2'],
    icon: 'flame-outline',
  },
  { id: 'force5x5', days: 3, force: true, icon: 'barbell-outline' },
  {
    id: 'maison0',
    days: 3,
    splits: ['fullA', 'fullB', 'fullC'],
    only: ['poids-corps'],
    where: 'maison',
    icon: 'home-outline',
  },
  { id: 'halteres', days: 3, splits: ['fullA', 'fullB', 'fullC'], only: ['halteres', 'poids-corps'], icon: 'fitness-outline' },
];

export const modeleById = (id) => MODELES.find((m) => m.id === id) || null;

// 5x5 : deux séances en alternance (A, B, A la première semaine). Exercice voulu, sinon un remplaçant faisable.
const FORCE = {
  fullA: ['squat', 'developpe-couche', 'rowing-barre', 'gainage'],
  fullB: ['squat', 'developpe-militaire', 'souleve-de-terre', 'gainage'],
};

/** Matériel d'un lieu restreint aux codes `only` (les appuis banc et barre de traction restent). */
function restrict(set, only) {
  if (!only) return set;
  const base = set instanceof Set ? set : new Set();
  return new Set([...only, ...['banc', 'traction'].filter((n) => base.has(n))]);
}

/** Matériel de chaque lieu pour un modèle : { salle, maison } (Sets). */
function ownedForModele(m, owned) {
  const o = owned && typeof owned === 'object' ? owned : {};
  const salle = o.salle instanceof Set ? o.salle : new Set(['poids-corps']);
  const maison = o.maison instanceof Set ? o.maison : new Set(['poids-corps']);
  if (!m.only) return { salle, maison };
  // Sans matériel : pas même un banc (débutant à la maison).
  if (m.id === 'maison0') return { salle: new Set(['poids-corps']), maison: new Set(['poids-corps']) };
  return { salle: restrict(salle, m.only), maison: restrict(maison, m.only) };
}

/**
 * Modèle faisable avec ce matériel : true, ou la raison ('halteres' : aucun haltère coché à la maison).
 * place : lieu de la fiche ('salle', 'maison', 'mixte').
 */
export function modeleDispo(id, { owned, place } = {}) {
  const m = modeleById(id);
  if (!m) return false;
  if (m.id === 'halteres') {
    const o = owned && typeof owned === 'object' ? owned : {};
    const at = place === 'salle' ? o.salle : o.maison;
    if (!(at instanceof Set) || !at.has('halteres')) return 'halteres';
  }
  return true;
}

/** Séance 5x5 : exercices voulus, ou leur remplaçant faisable (5 x 5, 3 min de repos, réglés tels quels). */
function forceDay(split, mat) {
  const used = new Set();
  const exercises = [];
  for (const id of FORCE[split]) {
    const ex = exerciseById(id);
    let pick = ex && canDo(ex, mat) ? ex : null;
    if (!pick && ex)
      pick =
        alternativesOf(id, mat).find(
          (a) => a.kind === ex.kind && !a.custom && !a.variantOnly && !used.has(a.id)
        ) || null;
    if (!pick || used.has(pick.id)) continue;
    used.add(pick.id);
    if (pick.unit === 'sec')
      exercises.push({ exId: pick.id, sets: 3, repsMin: 30, repsMax: 60, rest: 60 });
    else if (pick.bw)
      // Au poids du corps, 5 répétitions seraient trop faciles : 5 séries de 8 à 12.
      exercises.push({ exId: pick.id, sets: 5, repsMin: 8, repsMax: 12, rest: 120, fixed: true });
    else exercises.push({ exId: pick.id, sets: 5, repsMin: 5, repsMax: 5, rest: 180, fixed: true, restFixed: true });
  }
  return exercises;
}

/**
 * Programme d'un modèle, adapté à la personne. p : { owned: { salle, maison } (Sets), place, level, goal,
 * focus, trainMin, gymDays }. Rend un programme (cleanProgram) ou null (modèle inconnu ou infaisable).
 */
export function buildModele(id, p = {}) {
  const m = modeleById(id);
  if (!m || modeleDispo(id, p) !== true) return null;
  const owned = ownedForModele(m, p.owned);
  const place = m.where === 'maison' ? 'maison' : ['salle', 'maison', 'mixte'].includes(p.place) ? p.place : 'salle';
  if (m.force) {
    const base = buildProgram({ splits: ['fullA', 'fullB'], place, level: p.level, goal: p.goal, owned, gymDays: p.gymDays });
    if (!base) return null;
    const days = base.days.map((d) => ({
      ...d,
      exercises: forceDay(d.split, owned[d.where === 'salle' ? 'salle' : 'maison']),
    }));
    if (!days.every((d) => d.exercises.length >= 2)) return null;
    return cleanProgram({ ...base, days });
  }
  return cleanProgram(
    buildProgram({
      splits: m.splits,
      place,
      level: p.level,
      goal: p.goal,
      focus: arr(p.focus),
      trainMin: p.trainMin,
      gymDays: p.gymDays,
      owned,
    })
  );
}
