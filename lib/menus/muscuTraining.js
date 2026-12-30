// Entraînement de la section Muscu : programme généré, séances, progression des charges, records et
// statistiques. Module pur : aucun React, aucun stockage, jamais d'exception.
//
// Programme : { place, level, days: [{ id, split, exercises: [{ exId, sets, repsMin, repsMax, rest }] }] }
// Séance (journal) : { id, date 'AAAA-MM-JJ', dayId|null, split|null, startedAt, endedAt (ms),
//   exercises: [{ exId, rest, sets: [{ kg, reps, done }] }] }
import { estObjet, arr } from './util';
import {
  EXERCISES,
  MUSCLES,
  exerciseById,
  exercisesFor,
  alternativesOf,
  horsForce,
  reglagesTenu,
} from './muscuExercises';
import { DUREE_LONGUE, SEC_MAX_CARDIO, progresDuree, secMax } from './muscuDuree';
import { decide, recentPerformances } from './muscuProgression';
import { chargeReprise, serieSemainesGelee } from './reprise';

/** Lieux d'un programme : salle, maison, les deux ; « poids-corps » (ancien) reste lisible. */
export const PLACE_NAMES = ['salle', 'maison', 'mixte', 'poids-corps'];

export const LEVELS = ['debutant', 'intermediaire', 'avance'];
export const LOG_MAX = 400;
/** Effort ressenti d'un exercice (facultatif) : facile, juste, dur. */
export const EFFORTS = ['easy', 'ok', 'hard'];

const num = (v, min, max, def) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const r1 = (n) => Math.round(n * 10) / 10;
const pad = (n) => String(n).padStart(2, '0');
export const dateKey = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const dayNum = (s) => Math.round(Date.parse(`${s}T00:00:00Z`) / 86400000);

/* ------------------------------------------- programme ------------------------------------------- */

// Découpage de la semaine selon le nombre de séances.
export const SPLITS = {
  1: ['full'],
  2: ['fullA', 'fullB'],
  3: ['fullA', 'fullB', 'fullC'],
  4: ['haut', 'bas', 'haut2', 'bas2'],
  5: ['push', 'pull', 'jambes', 'haut', 'bas'],
  6: ['push', 'pull', 'jambes', 'push2', 'pull2', 'jambes2'],
  // 7 séances : la rotation push, pull, jambes ne remet jamais les mêmes muscles deux jours de suite, même
  // du dimanche au lundi (le 7e jour est un 3e pull, sans pectoraux ni jambes).
  7: ['push', 'pull', 'jambes', 'push2', 'pull2', 'jambes2', 'pullC'],
};

// Emplacements de chaque séance : muscle + type (poly / iso). Les séances « 2 » prennent la variante suivante.
export const SLOTS = {
  full: [
    ['quadriceps', 'poly'],
    ['pectoraux', 'poly'],
    ['dos', 'poly'],
    ['epaules', 'poly'],
    ['ischios', 'poly'],
    ['biceps', 'iso'],
    ['triceps', 'iso'],
    ['abdos', 'iso'],
  ],
  haut: [
    ['pectoraux', 'poly'],
    ['dos', 'poly'],
    ['epaules', 'poly'],
    ['dos', 'poly'],
    ['epaules', 'iso'],
    ['biceps', 'iso'],
    ['triceps', 'iso'],
  ],
  bas: [
    ['quadriceps', 'poly'],
    ['ischios', 'poly'],
    ['fessiers', 'poly'],
    ['quadriceps', 'iso'],
    ['ischios', 'iso'],
    ['mollets', 'iso'],
    ['abdos', 'iso'],
  ],
  push: [
    ['pectoraux', 'poly'],
    ['epaules', 'poly'],
    ['pectoraux', 'poly'],
    ['epaules', 'iso'],
    ['pectoraux', 'iso'],
    ['triceps', 'iso'],
    ['triceps', 'iso'],
  ],
  pull: [
    ['dos', 'poly'],
    ['dos', 'poly'],
    ['dos', 'poly'],
    ['epaules', 'iso'],
    ['biceps', 'iso'],
    ['biceps', 'iso'],
    ['abdos', 'iso'],
  ],
  jambes: [
    ['quadriceps', 'poly'],
    ['ischios', 'poly'],
    ['quadriceps', 'poly'],
    ['fessiers', 'poly'],
    ['ischios', 'iso'],
    ['mollets', 'iso'],
    ['abdos', 'iso'],
  ],
  // Yoga : seulement quand la personne choisit ce thème (« Composer ma semaine »).
  yoga: Array.from({ length: 8 }, () => ['yoga', 'iso']),
};

/* Yoga : trois séances complètes, dans l'ordre d'une vraie séance (échauffement, debout, sol, détente). Les
 * premières postures suffisent à un débutant ; la détente finale est toujours gardée. */
const YOGA_SEANCES = [
  // A : équilibre et jambes
  ['yoga-chat-vache', 'yoga-chien-tete-en-bas', 'yoga-guerrier', 'yoga-triangle', 'yoga-arbre', 'yoga-pince-assise', 'yoga-chaise', 'yoga-fente-basse', 'yoga-cobra', 'yoga-bateau'],
  // B : dos et souplesse
  ['yoga-chat-vache', 'yoga-cobra', 'yoga-chien-tete-en-bas', 'yoga-fente-basse', 'yoga-pont', 'yoga-pince-assise', 'yoga-sphinx', 'yoga-fil-aiguille', 'yoga-papillon', 'yoga-torsion-allongee'],
  // C : force douce
  ['yoga-chat-vache', 'yoga-chaise', 'yoga-guerrier', 'yoga-chien-tete-en-bas', 'yoga-bateau', 'yoga-pont', 'yoga-triangle', 'yoga-cobra', 'yoga-arbre', 'yoga-pince-assise'],
];
const YOGA_FIN = ['yoga-enfant', 'yoga-savasana'];
// Ordre dans la séance : échauffement, debout, équilibre, sol, puis la détente (YOGA_FIN).
const YOGA_ORDRE = ['yoga-chat-vache', 'yoga-chien-tete-en-bas', 'yoga-fente-basse', 'yoga-chaise', 'yoga-guerrier', 'yoga-triangle', 'yoga-arbre', 'yoga-cobra', 'yoga-sphinx', 'yoga-fil-aiguille', 'yoga-bateau', 'yoga-pont', 'yoga-papillon', 'yoga-pince-assise', 'yoga-torsion-allongee'];
const YOGA_POSTURES = { debutant: 6, intermediaire: 8, avance: 10 };

/** Postures d'une séance de yoga : `variant` 0, 1 ou 2, nombre selon le niveau, dans la durée choisie. */
function seanceYoga(variant, level, limit) {
  const poser = (id) => {
    const ex = exerciseById(id);
    return ex ? { exId: id, ...reglagesTenu(ex) } : null;
  };
  const fin = YOGA_FIN.map(poser).filter(Boolean).map((x) => ({ ...x, sets: 1 }));
  let corps = YOGA_SEANCES[variant % YOGA_SEANCES.length].slice(0, YOGA_POSTURES[level]);
  const seance = () => [
    ...YOGA_ORDRE.filter((id) => corps.includes(id)).map(poser).filter(Boolean),
    ...fin,
  ];
  while (corps.length > 3 && estimateMinutes({ exercises: seance() }) > limit) corps = corps.slice(0, -1);
  return seance();
}

/** Découpage de la semaine selon l'activité : null = musculation (SPLITS). « Les deux » : en alternance. */
export function splitsActivite(days, activite) {
  if (activite !== 'yoga' && activite !== 'deux') return null;
  const d = Math.min(7, Math.max(1, Math.round(Number(days) || 3)));
  const yoga = (k) => `yoga${'ABC'[k % 3]}`;
  if (activite === 'yoga') return Array.from({ length: d }, (_, i) => yoga(i));
  // Une seule séance par semaine : elle reste une séance de musculation complète.
  const force = SPLITS[Math.ceil(d / 2)];
  return Array.from({ length: d }, (_, i) => (i % 2 ? yoga((i - 1) / 2) : force[i / 2]));
}

/** Séance de yoga (journée du programme) ? */
export const estSeanceYoga = (d) => estObjet(d) && baseSplit(String(d.split || '')) === 'yoga';

/** Activité d'un programme d'après ses séances : 'muscu', 'yoga' ou 'deux' ; null sans programme. */
export function activiteDe(program) {
  const days = arr(program && program.days).filter(estObjet);
  if (!days.length) return null;
  const n = days.filter(estSeanceYoga).length;
  return n === 0 ? 'muscu' : n === days.length ? 'yoga' : 'deux';
}

export const baseSplit = (split) => split.replace(/[A-C2]$/, '').replace(/^full.*/, 'full');
const variantOf = (split) => {
  const m = split.match(/([A-C2])$/);
  if (!m) return 0;
  return { A: 0, B: 1, C: 2, 2: 1 }[m[1]];
};

// Séries et répétitions selon l'objectif (Muscu : masse, sèche, recompo, maintien).
const SCHEME = {
  masse: { poly: [4, 6, 10, 150], iso: [3, 10, 15, 75] },
  recompo: { poly: [4, 6, 10, 120], iso: [3, 10, 15, 75] },
  seche: { poly: [3, 8, 12, 105], iso: [3, 12, 15, 60] },
  maintien: { poly: [3, 8, 12, 120], iso: [3, 10, 15, 75] },
};
export const PER_DAY = { debutant: 5, intermediaire: 6, avance: 7 };

// Muscles prioritaires absents des emplacements : séances où ils ont leur place (en plus des full body).
const FOCUS_DAYS = {
  'avant-bras': ['pull', 'haut'],
  trapezes: ['pull', 'haut'],
  lombaires: ['bas', 'jambes', 'pull'],
  adducteurs: ['bas', 'jambes'],
  obliques: ['bas', 'jambes', 'pull'],
};
const focusFits = (m, split, dayMuscles) => {
  const base = baseSplit(split);
  return base === 'full' || dayMuscles.has(m) || (FOCUS_DAYS[m] || []).includes(base);
};

/**
 * Muscles prioritaires de chaque séance (2 au plus par séance) : chaque muscle va d'abord aux séances où il
 * a été le moins placé, pour qu'il soit travaillé au moins deux fois par semaine quand le découpage le permet.
 * Avec 2 priorités ou moins, chaque séance compatible les reçoit toutes (dans l'ordre choisi).
 */
export function focusPerDay(splits, focus) {
  const count = new Map(arr(focus).map((m) => [m, 0]));
  return arr(splits).map((split) => {
    const dayMuscles = new Set((SLOTS[baseSplit(split)] || []).map(([m]) => m));
    const fits = arr(focus).filter((m) => focusFits(m, split, dayMuscles));
    const chosen = [...fits]
      .sort((a, b) => count.get(a) - count.get(b) || fits.indexOf(a) - fits.indexOf(b))
      .slice(0, 2);
    chosen.forEach((m) => count.set(m, count.get(m) + 1));
    return fits.filter((m) => chosen.includes(m));
  });
}

// Exercice préféré pour un emplacement : l'ordre de la bibliothèque est déjà du plus classique au moins.
function pickFor(muscle, kind, place, used, variant) {
  // Exercices personnels jamais choisis d'office (seulement ajoutés à la main).
  const pool = exercisesFor(place).filter((x) => x.muscle === muscle && !x.custom);
  const fit = pool.filter((x) => x.kind === kind && !used.has(x.id) && !x.variantOnly);
  const any = pool.filter((x) => !used.has(x.id) && !x.variantOnly);
  const list = fit.length ? fit : any;
  if (!list.length) return null;
  return list[variant % list.length];
}

/**
 * Programme de départ : séances selon `days` (1 à 7), exercices faisables au lieu (`place`), séries et
 * répétitions selon l'objectif, volume selon le niveau (débutant : 5 exercices et une série de moins sur les
 * exercices polyarticulaires ; avancé : 7 exercices).
 */
export function buildProgram({
  days = 3,
  place = 'salle',
  level = 'debutant',
  goal = 'masse',
  focus = [],
  owned = null,
  gymDays = 1,
  trainMin = null,
  splits = null,
  activite = 'muscu',
} = {}) {
  // splits : découpage imposé (modèles : haut / bas, push / pull / jambes…), sinon selon le nombre de séances.
  const imposed = arr(splits).filter((x) => typeof x === 'string' && SLOTS[baseSplit(x)]).slice(0, 7);
  const d = imposed.length || Math.min(7, Math.max(1, Math.round(Number(days) || 3)));
  const splitList = imposed.length ? imposed : splitsActivite(d, activite) || SPLITS[d];
  const pl = PLACE_NAMES.includes(place) ? place : 'salle';
  const lv = LEVELS.includes(level) ? level : 'debutant';
  const sch = SCHEME[goal] || SCHEME.masse;
  const foc = arr(focus).filter((m, i, a) => MUSCLES.includes(m) && a.indexOf(m) === i);
  // Lieu de chaque séance : en « mixte », `gymDays` séances en salle réparties dans la semaine.
  const wheres = Array(d).fill(pl === 'mixte' ? 'maison' : pl === 'salle' ? 'salle' : 'maison');
  if (pl === 'mixte') {
    // Les séances de yoga se font partout : la salle va aux séances de musculation.
    const force = splitList.map((x, i) => (baseSplit(x) === 'yoga' ? -1 : i)).filter((i) => i >= 0);
    const g = Math.min(force.length, Math.max(0, Math.round(Number(gymDays) || 0)));
    for (let k = 0; k < g; k++) wheres[force[Math.floor((k * force.length) / g)]] = 'salle';
  }
  // Matériel de chaque lieu : Set de codes (inventaire) ou nom de lieu par défaut.
  const ownedFor = (w) =>
    owned && owned[w] instanceof Set
      ? owned[w]
      : w === 'salle'
        ? 'salle'
        : pl === 'poids-corps'
          ? 'poids-corps'
          : 'maison';
  const out = [];
  const focusDays = focusPerDay(splitList, foc);
  splitList.forEach((split, i) => {
    // Yoga : partout, sans matériel ; séance déjà écrite, dans l'ordre.
    if (baseSplit(split) === 'yoga') {
      const max = Number(trainMin) > 0 ? Number(trainMin) : Infinity;
      out.push({ id: `j${i + 1}`, split, name: '', where: 'maison', exercises: seanceYoga(variantOf(split), lv, max) });
      return;
    }
    const where = wheres[i];
    const mat = ownedFor(where);
    const used = new Set();
    const variant = variantOf(split);
    const all = SLOTS[baseSplit(split)];
    // Muscles prioritaires travaillés ce jour-là : un exercice de plus (d'isolation si possible), juste
    // après les premiers exercices polyarticulaires, et une série de plus sur leurs exercices.
    const focusHere = focusDays[i];
    const want = PER_DAY[lv] + focusHere.length;
    const extra = focusHere.map((m) => [m, 'iso']);
    const planned = [...all.slice(0, 2), ...extra, ...all.slice(2, PER_DAY[lv])];
    // Puis (matériel limité) les autres emplacements de la séance et les abdos pour garder le bon nombre.
    const slots = [...planned, ...all, ...extra, ['abdos', 'iso'], ['abdos', 'iso']];
    const exercises = [];
    for (const [muscle, kind] of slots) {
      if (exercises.length >= want) break;
      const ex = pickFor(muscle, kind, mat, used, variant);
      if (!ex) continue;
      used.add(ex.id);
      const [sets, repsMin, repsMax, rest] = sch[ex.kind];
      let n = lv === 'debutant' && ex.kind === 'poly' ? sets - 1 : sets;
      if (foc.includes(ex.muscle)) n = Math.min(5, n + 1);
      exercises.push(
        ex.unit === 'sec'
          ? { exId: ex.id, sets: 3, repsMin: 30, repsMax: 60, rest: 60 }
          : { exId: ex.id, sets: n, repsMin, repsMax, rest }
      );
    }
    // Sèche ou recomposition avec un sac de frappe ou une corde : un final cardio en intervalles.
    if (goal === 'seche' || goal === 'recompo') {
      const cardio = exercisesFor(mat).find(
        (x) => x.muscle === 'cardio' && x.equip !== 'poids-corps' && !x.variantOnly && !used.has(x.id)
      );
      if (cardio) exercises.push({ exId: cardio.id, sets: 4, repsMin: 45, repsMax: 60, rest: 45 });
    }
    // Durée choisie (trainMin, durée affichée jamais au-dessus) : on retire d'abord les derniers exercices hors
    // priorités (au moins 4 gardés), puis des séries, puis les derniers exercices.
    const limit = Number(trainMin) > 0 ? Number(trainMin) : Infinity;
    const minutes = () => estimateMinutes({ exercises });
    // Le premier muscle de la séance garde toujours au moins un exercice ; un full body garde aussi les
    // pectoraux et le dos (le haut du corps reste travaillé même avec des priorités sur les jambes).
    const mains = new Set(
      (baseSplit(split) === 'full' ? all.slice(0, 3) : all.slice(0, 1)).map(([m]) => m)
    );
    const keepsMain = (k) => {
      const ex = exerciseById(exercises[k].exId);
      return (
        !!ex &&
        mains.has(ex.muscle) &&
        !exercises.some((y, n) => n !== k && (exerciseById(y.exId) || {}).muscle === ex.muscle)
      );
    };
    for (let k = exercises.length - 1; k >= 0 && minutes() > limit && exercises.length > 4; k--) {
      const ex = exerciseById(exercises[k].exId);
      if (ex && !foc.includes(ex.muscle) && !horsForce(ex) && !keepsMain(k))
        exercises.splice(k, 1);
    }
    // Puis une série de moins aux exercices d'isolation (au moins 2), puis aux polyarticulaires (au moins 3).
    for (const [kind, min] of [
      ['iso', 2],
      ['poly', 3],
    ]) {
      for (let moins = true; moins && minutes() > limit; ) {
        moins = false;
        for (let k = exercises.length - 1; k >= 0 && minutes() > limit; k--) {
          const ex = exerciseById(exercises[k].exId);
          if (ex && ex.kind === kind && ex.unit !== 'sec' && exercises[k].sets > min) {
            exercises[k].sets -= 1;
            moins = true;
          }
        }
      }
    }
    // Toujours trop long (beaucoup de priorités) : les derniers exercices, au moins 4 gardés.
    for (let k = exercises.length - 1; k >= 0 && minutes() > limit && exercises.length > 4; k--) {
      if (!keepsMain(k)) exercises.splice(k, 1);
    }
    // Séance bien plus courte que la durée choisie : on la remplit sans jamais dépasser la durée, d'abord les
    // séries retirées aux débutants, puis des exercices des autres emplacements, puis une série de plus.
    if (limit !== Infinity) {
      const tryAdd = (apply, undo) => {
        apply();
        if (minutes() > limit) {
          undo();
          return false;
        }
        return true;
      };
      const strength = (x) => {
        const ex = exerciseById(x.exId);
        return ex && ex.unit !== 'sec' && !horsForce(ex) ? ex : null;
      };
      for (const x of exercises) {
        const ex = strength(x);
        if (ex && x.sets < sch[ex.kind][0])
          tryAdd(
            () => (x.sets += 1),
            () => (x.sets -= 1)
          );
      }
      const cardioAt = exercises.findIndex((x) => (exerciseById(x.exId) || {}).muscle === 'cardio');
      let at = cardioAt >= 0 ? cardioAt : exercises.length;
      const maxEx = PER_DAY[lv] + 2 + (cardioAt >= 0 ? 1 : 0);
      for (const [muscle, kind] of [...all, ...extra, ['abdos', 'iso']]) {
        if (exercises.length >= maxEx) break;
        const ex = pickFor(muscle, kind, mat, used, variant);
        if (!ex || horsForce(ex)) continue;
        const [sets, repsMin, repsMax, rest] = sch[ex.kind];
        const item =
          ex.unit === 'sec'
            ? { exId: ex.id, sets: 3, repsMin: 30, repsMax: 60, rest: 60 }
            : { exId: ex.id, sets, repsMin, repsMax, rest };
        const pos = at;
        if (
          tryAdd(
            () => exercises.splice(pos, 0, item),
            () => exercises.splice(pos, 1)
          )
        ) {
          used.add(ex.id);
          at += 1;
        }
      }
      for (const kind of ['poly', 'iso']) {
        for (let plus = true; plus; ) {
          plus = false;
          for (const x of exercises) {
            const ex = strength(x);
            if (ex && ex.kind === kind && x.sets < (kind === 'poly' ? 5 : 4))
              plus =
                tryAdd(
                  () => (x.sets += 1),
                  () => (x.sets -= 1)
                ) || plus;
          }
        }
      }
    }
    out.push({ id: `j${i + 1}`, split, name: '', where, exercises });
  });
  return { place: pl, level: lv, days: out };
}

const cleanPlanned = (x) => {
  if (!estObjet(x) || !exerciseById(x.exId)) return null;
  const ex = exerciseById(x.exId);
  const unit = ex.unit;
  // Exercice personnel pas encore enregistré : bornes larges, rien n'est rogné.
  const top = ex.placeholder ? SEC_MAX_CARDIO : unit === 'sec' ? secMax(ex) : 100;
  const repsMin = Math.round(num(x.repsMin, 1, top, unit === 'sec' ? 30 : 8));
  return {
    exId: x.exId,
    sets: Math.round(num(x.sets, 1, 10, 3)),
    repsMin,
    repsMax: Math.max(repsMin, Math.round(num(x.repsMax, 1, top, repsMin))),
    rest: Math.round(num(x.rest, 10, 600, 90)),
    // Facultatifs (programmes d'avant : absents) : séries ou repos choisis par la personne, gardés tels quels
    // par la semaine de montée (lib/menus/muscuMontee.js).
    ...(x.fixed === true ? { fixed: true } : {}),
    ...(x.restFixed === true ? { restFixed: true } : {}),
    // Facultatif (« Composer ma semaine ») : jamais retiré par la durée ; 'main' = jamais remplacé non plus.
    ...(x.choisi === 'main' || x.choisi === 'hasard' ? { choisi: x.choisi } : {}),
  };
};

/** Programmes précédents gardés (« Annuler », « Programmes précédents ») : 3 au plus, du plus récent au plus ancien. */
export const SNAPSHOT_MAX = 3;
const SNAP_WHY = ['regen', 'modele', 'commande', 'jour', 'restauration', 'compose'];

/** Liste de programmes précédents assainie : [{ at, why, label, program, profil }]. */
export function cleanSnapshots(list) {
  const out = [];
  for (const x of arr(list)) {
    if (!estObjet(x)) continue;
    const program = cleanProgram(estObjet(x.program) ? { ...x.program, prev: null } : null);
    if (!program) continue;
    const at = num(x.at, 1e12, 1e13, null);
    const pr = estObjet(x.profil) ? x.profil : null;
    out.push({
      at: at === null ? 0 : Math.round(at),
      why: SNAP_WHY.includes(x.why) ? x.why : 'regen',
      label: typeof x.label === 'string' ? x.label.slice(0, 40) : '',
      program,
      profil: pr
        ? {
            trainDays: Math.round(num(pr.trainDays, 0, 7, program.days.length)),
            trainWeekdays: Array.isArray(pr.trainWeekdays)
              ? pr.trainWeekdays
                  .map(Number)
                  .filter((d, i, a) => Number.isInteger(d) && d >= 0 && d <= 6 && a.indexOf(d) === i)
                  .sort((a, b) => a - b)
              : null,
          }
        : null,
    });
    if (out.length >= SNAPSHOT_MAX) break;
  }
  return out;
}

/** Programme assaini, ou null (pas encore créé). */
export function cleanProgram(p) {
  if (!estObjet(p)) return null;
  const days = arr(p.days)
    .filter(estObjet)
    .slice(0, 7)
    .map((d, i) => ({
      id: typeof d.id === 'string' && d.id ? d.id.slice(0, 20) : `j${i + 1}`,
      split: typeof d.split === 'string' && d.split ? d.split.slice(0, 20) : 'full',
      name: typeof d.name === 'string' ? d.name.slice(0, 40) : '',
      where: d.where === 'salle' || d.where === 'maison' ? d.where : null,
      exercises: arr(d.exercises).map(cleanPlanned).filter(Boolean).slice(0, 15),
      // Facultatif : séance d'origine d'une copie (« Dupliquer »), suivie tant que la copie reste identique.
      ...(typeof d.copyOf === 'string' && d.copyOf ? { copyOf: d.copyOf.slice(0, 20) } : {}),
    }));
  if (!days.length) return null;
  const prev = p.prev ? cleanSnapshots(p.prev) : [];
  return {
    place: PLACE_NAMES.includes(p.place) ? p.place : 'salle',
    level: LEVELS.includes(p.level) ? p.level : 'debutant',
    days,
    // Facultatif (« Composer ma semaine ») : chaque séance reste à son jour de la semaine (weekPlan).
    ...(p.fixe === true ? { fixe: true } : {}),
    // Facultatif : programmes précédents (absent tant qu'aucun n'a été remplacé).
    ...(prev.length ? { prev } : {}),
  };
}

/**
 * Remplace un exercice d'une séance du programme (mêmes séries et répétitions). Programme neuf.
 * Répétitions remplacées par un exercice tenu, ou l'inverse : réglages par défaut du nouvel exercice.
 */
export function swapInProgram(program, dayId, index, exId, goal = 'masse') {
  const p = cleanProgram(program);
  const ex = exerciseById(exId);
  if (!p || !ex) return p;
  const neuf = (x) => {
    const old = exerciseById(x.exId);
    // Durées propres à l'exercice (footing, 30/30...) : jamais reprises ni héritées d'un autre.
    const propre = ex.unit === 'sec' && (ex.reglage || (old && old.reglage));
    if (!old || (!propre && (old.unit === 'sec') === (ex.unit === 'sec'))) return { ...x, exId };
    if (ex.unit === 'sec') return { exId, ...reglagesTenu(ex) };
    const [sets, repsMin, repsMax, rest] = (SCHEME[goal] || SCHEME.masse)[ex.kind];
    return { exId, sets, repsMin, repsMax, rest };
  };
  return cleanProgram({
    ...p,
    days: p.days.map((d) =>
      d.id !== dayId
        ? d
        : { ...d, exercises: d.exercises.map((x, i) => (i === index ? neuf(x) : x)) }
    ),
  });
}

/** Ajoute un exercice en fin de séance (séries et répétitions par défaut selon son type). */
export function addToProgram(program, dayId, exId, goal = 'masse') {
  const p = cleanProgram(program);
  const ex = exerciseById(exId);
  if (!p || !ex) return p;
  const [sets, repsMin, repsMax, rest] = (SCHEME[goal] || SCHEME.masse)[ex.kind];
  const item =
    ex.unit === 'sec'
      ? { exId, ...reglagesTenu(ex) }
      : { exId, sets, repsMin, repsMax, rest };
  return cleanProgram({
    ...p,
    days: p.days.map((d) => (d.id !== dayId ? d : { ...d, exercises: [...d.exercises, item] })),
  });
}

/** Modifie un exercice d'une séance (patch : sets, repsMin, repsMax, rest) ou le retire (patch null). */
export function editInProgram(program, dayId, index, patch) {
  const p = cleanProgram(program);
  if (!p) return p;
  return cleanProgram({
    ...p,
    days: p.days.map((d) => {
      if (d.id !== dayId) return d;
      if (patch === null) return { ...d, exercises: d.exercises.filter((_, i) => i !== index) };
      return { ...d, exercises: d.exercises.map((x, i) => (i === index ? { ...x, ...patch } : x)) };
    }),
  });
}

/** Déplace un exercice d'un cran (dir -1 vers le haut, +1 vers le bas). */
export function moveInProgram(program, dayId, index, dir) {
  const p = cleanProgram(program);
  if (!p) return p;
  return cleanProgram({
    ...p,
    days: p.days.map((d) => {
      if (d.id !== dayId) return d;
      const j = index + dir;
      if (j < 0 || j >= d.exercises.length) return d;
      const ex = [...d.exercises];
      [ex[index], ex[j]] = [ex[j], ex[index]];
      return { ...d, exercises: ex };
    }),
  });
}

/** Durée estimée d'une séance en minutes (40 s par série, ou sa vraie durée si elle est longue, + repos, 5 min d'échauffement). */
export function estimateMinutes(day) {
  let sec = 300;
  for (const x of arr(day && day.exercises)) {
    const long = (exerciseById(x.exId) || {}).unit === 'sec' && x.repsMax >= DUREE_LONGUE;
    sec += long
      ? x.sets * ((x.repsMin + x.repsMax) / 2) + (x.sets - 1) * x.rest
      : x.sets * (40 + x.rest);
  }
  return Math.round(sec / 60 / 5) * 5;
}

/* ------------------------------------------- journal ------------------------------------------- */

const cleanSet = (s) =>
  estObjet(s)
    ? {
        kg: s.kg === null || s.kg === '' || s.kg === undefined ? null : r1(num(s.kg, 0, 1000, 0)),
        reps:
          s.reps === null || s.reps === '' || s.reps === undefined
            ? null
            : Math.round(num(s.reps, 0, SEC_MAX_CARDIO, 0)),
        done: s.done === true,
        ...(Number(s.rpe) >= 1 && Number(s.rpe) <= 10 ? { rpe: r1(Number(s.rpe)) } : {}),
      }
    : null;

/** Une séance assainie, ou null. */
export function cleanSession(s) {
  if (!estObjet(s)) return null;
  const startedAt = num(s.startedAt, 1e12, 1e13, null);
  if (startedAt === null) return null;
  const endedAt = num(s.endedAt, startedAt, 1e13, null);
  const exercises = arr(s.exercises)
    .filter((x) => estObjet(x) && exerciseById(x.exId))
    .slice(0, 20)
    .map((x) => ({
      exId: x.exId,
      rest: Math.round(num(x.rest, 10, 600, 90)),
      repsMin: x.repsMin == null ? null : Math.round(num(x.repsMin, 1, SEC_MAX_CARDIO, 8)),
      repsMax: x.repsMax == null ? null : Math.round(num(x.repsMax, 1, SEC_MAX_CARDIO, 12)),
      sets: arr(x.sets).map(cleanSet).filter(Boolean).slice(0, 15),
      // Champs facultatifs (journal d'avant : absents) : superset, dernière série dégressive, effort ressenti.
      ...(typeof x.superset === 'string' && x.superset ? { superset: x.superset.slice(0, 3) } : {}),
      ...(x.dropLast === true ? { dropLast: true } : {}),
      ...(EFFORTS.includes(x.effort) ? { effort: x.effort } : {}),
    }));
  // Reprise après une absence (lib/menus/reprise.js), facultatif : jours d'absence et baisse des charges.
  const rp = estObjet(s.reprise) ? s.reprise : null;
  const reprise =
    rp && Number.isFinite(rp.jours) && rp.jours > 0 && Number.isFinite(rp.pct) && rp.pct >= 0 && rp.pct < 1
      ? { jours: Math.round(Math.min(rp.jours, 9999)), pct: Math.round(rp.pct * 100) / 100 }
      : null;
  // Longue série en cours (course, vélo...), facultatif : série, secondes comptées, heure de départ si elle court.
  const ch = estObjet(s.chrono) && typeof s.chrono.k === 'string' && s.chrono.k ? s.chrono : null;
  const depuis = ch ? num(ch.depuis, 1e12, 1e13, null) : null;
  const chrono = ch
    ? {
        k: ch.k.slice(0, 60),
        sec: Math.round(num(ch.sec, 0, SEC_MAX_CARDIO, 0)),
        ...(depuis === null ? {} : { depuis }),
      }
    : null;
  return {
    id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : `s${startedAt}`,
    date: dateKey(startedAt),
    dayId: typeof s.dayId === 'string' ? s.dayId.slice(0, 20) : null,
    split: typeof s.split === 'string' ? s.split.slice(0, 20) : null,
    name: typeof s.name === 'string' ? s.name.slice(0, 40) : '',
    where: s.where === 'salle' || s.where === 'maison' ? s.where : null,
    startedAt,
    endedAt,
    exercises,
    ...(reprise ? { reprise } : {}),
    ...(chrono ? { chrono } : {}),
    // Séance lancée « quand même » un jour de repos : bilan sobre, aucune fête.
    ...(s.horsPlan === true ? { horsPlan: true } : {}),
  };
}

/** Journal assaini : séances terminées, de la plus ancienne à la plus récente, au plus LOG_MAX. */
export function cleanLog(list) {
  return arr(list)
    .map(cleanSession)
    .filter((s) => s && s.endedAt)
    .sort((a, b) => a.startedAt - b.startedAt)
    .filter((s, i, a) => i === 0 || a[i - 1].id !== s.id)
    .slice(-LOG_MAX);
}

/** Séries réellement faites d'un exercice (cochées, avec des répétitions). */
const doneSets = (x) => arr(x && x.sets).filter((s) => s.done && s.reps > 0);

/** Dernière fois qu'un exercice a été fait : { date, sets } ou null. */
export function lastPerformance(log, exId, beforeMs = Infinity) {
  const l = arr(log);
  for (let i = l.length - 1; i >= 0; i--) {
    const s = l[i];
    if (s.startedAt >= beforeMs) continue;
    const x = s.exercises.find((e) => e.exId === exId);
    const sets = doneSets(x);
    if (sets.length) return { date: s.date, sets, repsMin: x.repsMin, repsMax: x.repsMax };
  }
  return null;
}

/**
 * Charge et répétitions conseillées pour aujourd'hui (surcharge progressive) : [{ kg, reps }] par série.
 *  - jamais fait : charge vide (à saisir), répétitions basses de la fourchette ;
 *  - toutes les séries de la dernière fois au haut de la fourchette : + un palier de charge, retour en bas ;
 *  - sinon : même charge, une répétition de plus que la dernière fois (sans dépasser le haut).
 * Exercice au poids du corps (palier 0) : on ajoute des répétitions, puis on reste au haut de la fourchette.
 */
/*
 * Charge de départ (première fois, sans historique) : 1RM estimé d'un débutant en part du poids du corps,
 * selon l'exercice (barre et machines : charge totale ; haltères et kettlebells : par main), corrigé par le
 * niveau et le sexe, puis charge de travail prudente pour le haut de la fourchette de répétitions
 * (Epley inversé, 85 % pour garder 2 à 3 répétitions en réserve la première fois).
 */
const START_RATIO = {
  'developpe-couche': 0.75,
  'developpe-incline-barre': 0.6,
  'developpe-serre': 0.6,
  'rowing-barre': 0.65,
  'souleve-de-terre': 1.25,
  'developpe-militaire': 0.45,
  'curl-barre': 0.35,
  'barre-front': 0.3,
  squat: 1.0,
  'souleve-roumain': 0.9,
  'hip-thrust': 1.0,
  'developpe-couche-halteres': 0.3,
  'developpe-incline-halteres': 0.25,
  'ecarte-halteres': 0.12,
  'rowing-haltere': 0.3,
  'pullover-haltere': 0.2,
  'developpe-halteres-assis': 0.2,
  'elevations-laterales': 0.07,
  oiseau: 0.06,
  'curl-halteres': 0.14,
  'curl-marteau': 0.15,
  'curl-incline': 0.11,
  'extension-nuque-haltere': 0.2,
  'goblet-squat': 0.3,
  'fentes-halteres': 0.2,
  'squat-bulgare': 0.15,
  'souleve-roumain-halteres': 0.3,
  'hip-thrust-haltere': 0.4,
  'mollets-halteres': 0.3,
  'swing-kettlebell': 0.25,
  'goblet-kettlebell': 0.25,
  'rowing-kettlebell': 0.25,
  'developpe-kettlebell': 0.15,
  'tirage-vertical': 0.6,
  'tirage-horizontal': 0.6,
  'developpe-machine': 0.6,
  'pec-deck': 0.4,
  'ecarte-poulie': 0.15,
  'pullover-poulie': 0.3,
  'elevations-laterales-poulie': 0.06,
  'face-pull': 0.25,
  'curl-poulie': 0.25,
  'extension-poulie': 0.3,
  presse: 1.8,
  'leg-extension': 0.5,
  'leg-curl': 0.4,
  'abduction-machine': 0.6,
  'kickback-poulie': 0.1,
  'mollets-debout': 1.0,
  'mollets-assis': 0.6,
  'crunch-poulie': 0.4,
  // Bibliothèque étendue : seulement les mouvements loin de la valeur par défaut de leur matériel.
  'developpe-decline-barre': 0.75,
  'developpe-couche-pause': 0.65,
  'developpe-couche-smith': 0.75,
  'developpe-couche-prise-neutre': 0.27,
  'developpe-decline-halteres': 0.3,
  'developpe-sol-halteres': 0.27,
  'developpe-poulie': 0.25,
  'presse-svend': 0.06,
  'ecarte-poulie-basse': 0.12,
  'ecarte-poulie-haute': 0.15,
  'ecarte-poulie-couche': 0.12,
  'tirage-vertical-unilateral': 0.3,
  'tirage-horizontal-unilateral': 0.3,
  'souleve-de-terre-sumo': 1.2,
  'souleve-de-terre-trap-bar': 1.3,
  'souleve-de-terre-deficit': 1.05,
  'souleve-de-terre-prise-large': 0.9,
  'rack-pull': 1.35,
  'rowing-meadows': 0.3,
  'pullover-barre': 0.25,
  'souleve-de-terre-halteres': 0.4,
  'souleve-de-terre-kettlebell': 0.4,
  'rowing-renegat': 0.14,
  'developpe-militaire-assis': 0.45,
  'developpe-elan': 0.5,
  'jete-epaules': 0.55,
  'epaule-jete': 0.55,
  'arrache-barre': 0.4,
  'developpe-landmine': 0.3,
  'developpe-assis-sol': 0.35,
  'tirage-menton-barre': 0.35,
  'developpe-epaules-machine': 0.45,
  'developpe-epaules-smith': 0.45,
  'developpe-epaules-poulie': 0.25,
  'tirage-menton-poulie': 0.35,
  'tirage-menton-halteres': 0.12,
  'rowing-coudes-ouverts': 0.15,
  'developpe-kettlebell-inversee': 0.08,
  'releve-turc': 0.12,
  'rotation-cubaine': 0.04,
  'elevations-laterales-assis': 0.06,
  'elevations-laterales-inclinees': 0.05,
  'elevations-laterales-allonge': 0.04,
  'elevations-frontales-halteres': 0.07,
  'elevations-scapulaires': 0.05,
  'oiseau-banc-incline': 0.05,
  'rotation-externe-haltere': 0.03,
  'elevations-y-halteres': 0.03,
  'elevations-frontales-barre': 0.15,
  'elevations-frontales-poulie': 0.08,
  'elevations-y-poulie': 0.05,
  'oiseau-poulie': 0.05,
  'oiseau-machine': 0.3,
  'elevations-laterales-machine': 0.2,
  'rotation-externe-poulie': 0.05,
  'rotation-interne-poulie': 0.08,
  'curl-21': 0.2,
  'curl-poulie-haute': 0.1,
  'curl-poulie-derriere': 0.1,
  'extension-poulie-un-bras': 0.1,
  'extension-poulie-croisee': 0.1,
  'extension-poulie-supination': 0.2,
  'kickback-triceps': 0.06,
  'kickback-triceps-poulie': 0.07,
  'extension-nuque-un-bras': 0.08,
  'squat-avant': 0.8,
  'squat-bras-tendus': 0.45,
  'squat-zercher': 0.7,
  'squat-barre-basse': 1.0,
  'squat-boite': 0.85,
  'squat-pause': 0.8,
  'squat-smith': 0.9,
  'hack-squat': 1.1,
  'squat-pendulaire': 0.9,
  'squat-ceinture': 0.9,
  'presse-horizontale': 1.4,
  'presse-une-jambe': 0.8,
  'fentes-barre': 0.5,
  'squat-bulgare-barre': 0.5,
  'squat-developpe-barre': 0.4,
  'fentes-smith': 0.5,
  'leg-extension-une-jambe': 0.25,
  'leg-extension-poulie': 0.12,
  'souleve-jambes-tendues': 0.8,
  'souleve-roumain-smith': 0.85,
  'souleve-roumain-poulie': 0.5,
  'good-morning-assis': 0.3,
  'good-morning-smith': 0.35,
  'leg-curl-debout': 0.2,
  'leg-curl-poulie': 0.1,
  'hip-thrust-machine': 1.0,
  'hip-thrust-smith': 1.0,
  'pont-fessier-barre': 0.9,
  'pont-fessier-haltere': 0.35,
  'abduction-poulie': 0.08,
  'adduction-poulie': 0.1,
  'tirage-entre-jambes': 0.5,
  'mollets-presse': 1.2,
  'mollets-smith': 0.9,
  'mollets-ane': 0.9,
  'mollets-barre': 0.8,
  'mollets-haltere-une-jambe': 0.2,
  'mollets-assis-halteres': 0.25,
  'releve-jambes-poulie': 0.1,
  'crunch-haltere': 0.15,
  'pallof-poulie': 0.15,
  'flexion-laterale-poulie': 0.25,
  'flexion-laterale-haltere': 0.25,
  'rotation-poulie': 0.15,
  'bucheron-inverse-poulie': 0.12,
  'rotation-landmine': 0.25,
  'shrug-poulie': 0.6,
  'shrug-machine': 0.9,
  'shrug-smith': 0.9,
  'shrug-barre-derriere': 0.7,
  'shrug-trap-bar': 1.0,
  'shrug-kettlebell': 0.3,
  'shrug-banc-incline': 0.2,
  'tirage-haut-barre': 0.6,
  'curl-poignets-barre': 0.25,
  'curl-poignets-dos': 0.3,
  'extension-poignets-barre': 0.15,
  'curl-inverse-barre': 0.22,
  'curl-inverse-poulie': 0.18,
  'extension-poignets-halteres': 0.05,
  'rotation-poignet-haltere': 0.03,
  'inclinaison-poignet-haltere': 0.03,
  'squat-sumo-barre': 0.9,
  'squat-sumo-kettlebell': 0.35,
  'enroulement-jefferson': 0.05,
};
const START_LEVEL = { debutant: 1, intermediaire: 1.35, avance: 1.7 };
const LOWER = ['quadriceps', 'ischios', 'fessiers', 'mollets'];
const LOADED = ['barre', 'halteres', 'machine', 'poulie', 'kettlebell'];

/** Charge de départ conseillée (kg) pour un exercice, ou null (poids du corps, élastique, fiche incomplète). */
export function startingLoad(exId, profile, reps = 10) {
  const ex = exerciseById(exId);
  if (!ex || ex.bw || !LOADED.includes(ex.equip)) return null;
  const w = profile && Number(profile.weightKg);
  if (!(w > 0)) return null;
  const ratio =
    START_RATIO[ex.id] ??
    (ex.equip === 'halteres' || ex.equip === 'kettlebell'
      ? ex.kind === 'poly'
        ? 0.2
        : 0.1
      : ex.kind === 'poly'
        ? 0.6
        : 0.3);
  const sexK = profile.sex === 'f' ? (LOWER.includes(ex.muscle) ? 0.75 : 0.6) : 1;
  const oneRm = w * ratio * (START_LEVEL[profile.level] || 1) * sexK;
  const kg = (oneRm / (1 + (reps || 10) / 30)) * 0.85;
  // Au palier de l'exercice, jamais sous le premier palier (2 kg par haltère, 4 kg en kettlebell...).
  const step = ex.inc > 0 ? ex.inc : 1;
  return Math.max(step, Math.floor(kg / step) * step);
}

/** Exercice qui se fait avec une charge en kg (ni poids du corps, ni élastique, ni gainage en secondes). */
export function needsLoad(ex) {
  return !!ex && !ex.bw && LOADED.includes(ex.equip) && ex.unit !== 'sec';
}

/** Poids de corps de secours quand la fiche n'en a pas : la charge reste proposée, jamais demandée. */
const DEFAULT_WEIGHT = { m: 75, f: 62 };

/**
 * Séance dont des séries d'un exercice chargé n'ont pas de charge (séance commencée avant les charges de
 * départ, journal sans charge, exercice ajouté) : chaque série à faire reprend la charge de la série faite
 * juste avant, sinon la charge de départ calée sur le matériel. Rend la même séance si rien ne manque.
 */
export function fillLoads(session, profile, snap) {
  if (!session || !Array.isArray(session.exercises)) return session;
  let changed = false;
  const exercises = session.exercises.map((x) => {
    const ex = exerciseById(x && x.exId);
    if (!needsLoad(ex) || !Array.isArray(x.sets)) return x;
    if (x.sets.every((st) => !st || st.done || st.kg > 0)) return x;
    const reps = x.repsMax || x.repsMin || 10;
    const w = profile && Number(profile.weightKg) > 0 ? profile : null;
    let start = startingLoad(
      ex.id,
      w || { ...(profile || {}), weightKg: DEFAULT_WEIGHT[profile && profile.sex] || 70 },
      reps
    );
    if (!(start > 0)) return x;
    if (typeof snap === 'function') {
      const v = snap(ex.id, start, 'down');
      if (v > 0) start = v;
    }
    changed = true;
    return {
      ...x,
      sets: x.sets.map((st, j) =>
        !st || st.done || st.kg > 0 ? st : { ...st, kg: inheritedKg(x, j) || start }
      ),
    };
  });
  return changed ? { ...session, exercises } : session;
}

export function suggestSets(log, planned, snap, profile, opts) {
  const ex = exerciseById(planned && planned.exId);
  if (!ex) return [];
  const n = planned.sets || 3;
  const last = lastPerformance(log, ex.id);
  const lo = planned.repsMin;
  const hi = planned.repsMax;
  // snap(exId, kg, dir) : charge réalisable avec le matériel (disques de la maison), sinon la charge telle quelle.
  const fit = (kg, dir) => {
    if (kg === null || kg === undefined || typeof snap !== 'function') return kg;
    const v = snap(ex.id, kg, dir);
    return v === null || v === undefined ? kg : v;
  };
  if (!last) {
    // Première fois : l'app propose une charge de départ prudente (calée sur le matériel disponible).
    const start = ex.bw ? 0 : startingLoad(ex.id, profile, hi || lo);
    const kg = start === null ? (ex.equip === 'elastique' ? 0 : null) : fit(start, 'down');
    return Array.from({ length: n }, () => ({ kg, reps: lo }));
  }
  const ref = last.sets;
  const topKg = Math.max(...ref.map((s) => s.kg || 0));
  // Exercice chargé fait la dernière fois sans charge notée : l'app repart de la charge de départ.
  if (!(topKg > 0) && needsLoad(ex) && profile) {
    const start = startingLoad(ex.id, profile, hi || lo);
    if (start > 0) return Array.from({ length: n }, () => ({ kg: fit(start, 'down'), reps: lo }));
  }
  // Double progression accélérée (muscuProgression.decide) : grand palier avec de la marge, petit palier de
  // justesse (le plus petit poids réalisable au-dessus), même charge après un échec, 10 % de moins après deux
  // échecs de suite ; semaine allégée (opts.hold) : charges gardées.
  const dec = decide({
    perfs: recentPerformances(log, ex.id, 2),
    planned: { ...planned, sets: n },
    ex,
    fit: (kg, dir) => {
      const v = fit(kg, dir);
      return v === null || v === undefined ? kg : v;
    },
    hold: !!(opts && opts.hold),
  });
  const allTop = dec.cls === 'top' || dec.cls === 'topEasy';
  const sameLoad = ['hold', 'fail', 'top', 'reps'].includes(dec.kind);
  // Reprise après une absence (opts.reprise, lib/menus/reprise.js) : charge d'avant baissée selon la table,
  // puis remontée en 1 à 3 séances réussies ; jamais sous la progression normale une fois revenu.
  const rep = opts && opts.reprise && !ex.bw ? chargeReprise(log, ex.id, opts.reprise, fit) : null;
  if (rep) {
    const normal = Number(sameLoad ? (ref[0] && ref[0].kg) || topKg : dec.kg) || 0;
    // Premier retour : la plus basse des deux (deux échecs avant l'absence : déjà allégée).
    const kg = rep.k === 0 ? (normal > 0 ? Math.min(rep.kg, normal) : rep.kg) : Math.max(rep.kg, normal);
    if (rep.k === 0 || kg > normal)
      return Array.from({ length: n }, () => ({ kg: r1(kg), reps: lo }));
  }
  return Array.from({ length: n }, (_, i) => {
    const prev = ref[Math.min(i, ref.length - 1)];
    if (!sameLoad) return { kg: r1(dec.kg), reps: lo };
    if (dec.kind === 'hold')
      return { kg: prev.kg ?? topKg, reps: Math.min(hi, Math.max(lo, prev.reps)) };
    if (ex.unit === 'sec') return { kg: prev.kg || 0, reps: Math.min(hi, prev.reps + progresDuree(prev.reps)) };
    if (allTop && ex.inc > 0)
      return { kg: prev.kg ?? topKg, reps: Math.min(hi + 4, prev.reps + 1) };
    return { kg: prev.kg ?? topKg, reps: Math.min(hi, Math.max(lo, prev.reps + 1)) };
  });
}

/** Nouvelle séance prête à remplir à partir d'une journée du programme (null = séance libre). */
export function startSession(log, day, now = Date.now(), snap, profile) {
  const exercises = arr(day && day.exercises).map((p) => ({
    exId: p.exId,
    rest: p.rest,
    repsMin: p.repsMin,
    repsMax: p.repsMax,
    ...(p.superset ? { superset: p.superset } : {}),
    ...(p.dropLast ? { dropLast: true } : {}),
    sets: suggestSets(log, p, snap, profile, sessionOpts(day)).map((s) => ({ ...s, done: false })),
  }));
  const rp = day && !day.deload && day.reprise && day.reprise.pct > 0 ? day.reprise : null;
  return cleanSession({
    id: `s${now}`,
    dayId: day ? day.id : null,
    split: day ? day.split : null,
    name: day && day.name ? day.name : '',
    where: day && day.where ? day.where : null,
    startedAt: now,
    endedAt: null,
    exercises,
    ...(rp ? { reprise: { jours: rp.jours, pct: rp.pct } } : {}),
  });
}

/**
 * Options de suggestSets pour une journée du programme : semaine allégée (charges gardées) ou reprise après
 * une absence (day.reprise, posé par muscuMontee.progressiveProgram).
 */
export function sessionOpts(day) {
  if (!day) return undefined;
  if (day.deload) return { hold: true };
  if (day.reprise && day.reprise.pct > 0) return { reprise: day.reprise };
  return undefined;
}

/**
 * Exercice ajouté (ou mis à la place d'un autre) pendant une séance (3 séries conseillées). Repos : celui
 * choisi dans les réglages (profile.repos { poly, iso }, comme les exercices du programme), sinon le conseillé.
 */
export function sessionExercise(log, exId, goal = 'masse', snap, profile) {
  const ex = exerciseById(exId);
  if (!ex) return null;
  const tenu = reglagesTenu(ex);
  const [sets, repsMin, repsMax, rest0] =
    ex.unit === 'sec'
      ? [tenu.sets, tenu.repsMin, tenu.repsMax, tenu.rest]
      : (SCHEME[goal] || SCHEME.masse)[ex.kind];
  const repos = profile && profile.repos && typeof profile.repos === 'object' ? profile.repos : null;
  const pick =
    repos && ex.unit !== 'sec' && !horsForce(ex)
      ? Number(repos[ex.kind === 'poly' ? 'poly' : 'iso'])
      : NaN;
  const rest = pick >= 15 && pick <= 600 ? Math.round(pick) : rest0;
  const planned = { exId, sets, repsMin, repsMax, rest };
  return {
    exId,
    rest,
    repsMin,
    repsMax,
    sets: suggestSets(log, planned, snap, profile).map((s) => ({ ...s, done: false })),
  };
}

/** Prochaine journée du programme : celle qui suit la dernière séance faite (sinon la première). */
export function nextDay(program, log) {
  const p = cleanProgram(program);
  if (!p) return null;
  const l = arr(log);
  for (let i = l.length - 1; i >= 0; i--) {
    const idx = p.days.findIndex((d) => d.id === l[i].dayId);
    if (idx >= 0) return p.days[(idx + 1) % p.days.length];
  }
  return p.days[0];
}

/**
 * Séance prévue pour chaque jour d'entraînement de la semaine (lundi = 0) : la rotation part de la séance
 * qui suivait la dernière faite avant lundi et avance jour après jour. Un jour fait prend la séance faite
 * (la rotation repart d'elle), un jour passé pas fait garde la séance qui y était prévue (celle affichée ce
 * jour-là), la suite continue sans la répéter. Partagé par « Ma semaine » et « Programme ».
 * done : jours de la semaine déjà faits (objet { jour: séance } ou Set d'index). mondayKey ('AAAA-MM-JJ',
 * facultatif) : les séances datées d'avant ce lundi fixent le départ ; sans lui, les séances de `done`
 * sont retirées du journal. Rend { [jour]: journée }.
 * Semaine composée (program.fixe, une séance par jour d'entraînement) : aucune rotation, la n-ième séance est
 * celle du n-ième jour ; une séance faite un autre jour échange sa place avec celle qui y était prévue.
 */
export function weekPlan(program, log, weekdays, todayIdx, done, mondayKey) {
  const out = {};
  const p = cleanProgram(program);
  if (!p || !p.days.length) return out;
  const isSet = done instanceof Set;
  const doneAt = (i) => (isSet ? (done.has(i) ? true : null) : (done && done[i]) || null);
  if (p.fixe) {
    const jours = [...new Set(arr(weekdays))].sort((a, b) => a - b);
    if (jours.length === p.days.length) {
      jours.forEach((w, i) => {
        out[w] = p.days[i];
      });
      for (const w of jours) {
        const d = doneAt(w);
        const fait = d && typeof d === 'object' ? p.days.find((x) => x.id === d.dayId) : null;
        if (!fait || out[w].id === fait.id) continue;
        const j = jours.find((x) => x !== w && out[x].id === fait.id && !doneAt(x));
        if (j !== undefined) out[j] = out[w];
        out[w] = fait;
      }
      return out;
    }
  }
  const l = arr(log);
  let before;
  if (typeof mondayKey === 'string' && mondayKey) {
    before = l.filter((x) => x && typeof x.date === 'string' && x.date < mondayKey);
  } else {
    const mine = new Set();
    if (!isSet && done && typeof done === 'object')
      for (const x of Object.values(done)) if (x && typeof x === 'object') mine.add(x);
    before = l.filter((x) => !mine.has(x));
  }
  const first = nextDay(p, before);
  const n = p.days.length;
  let cur = Math.max(
    0,
    p.days.findIndex((d) => d.id === (first && first.id))
  );
  const list = new Set(arr(weekdays));
  for (let i = 0; i < 7; i++) {
    const d = doneAt(i);
    const k = d && typeof d === 'object' ? p.days.findIndex((x) => x.id === d.dayId) : -1;
    if (k >= 0) {
      if (list.has(i)) out[i] = p.days[k];
      cur = (k + 1) % n;
    } else if (list.has(i)) {
      out[i] = p.days[cur];
      cur = (cur + 1) % n;
    }
  }
  return out;
}

/* ----------------------------------------- calculs et records ----------------------------------------- */

/** 1RM estimé (Epley) : charge x (1 + répétitions / 30) ; 1 répétition = la charge. */
export const oneRm = (kg, reps) =>
  !(kg > 0) || !(reps > 0) ? 0 : reps === 1 ? kg : r1(kg * (1 + reps / 30));

/** Résumé d'une séance : { minutes, sets, reps, volume (kg x reps), exercises } (séries faites). */
export function sessionStats(s) {
  let sets = 0;
  let reps = 0;
  let volume = 0;
  let exercises = 0;
  for (const x of arr(s && s.exercises)) {
    const d = doneSets(x);
    if (d.length) exercises++;
    const ex = exerciseById(x.exId);
    for (const st of d) {
      sets++;
      if (ex && ex.unit === 'sec') continue;
      reps += st.reps;
      volume += (st.kg || 0) * st.reps;
    }
  }
  const end = s && (s.endedAt || Date.now());
  const minutes = s ? Math.max(1, Math.round((end - s.startedAt) / 60000)) : 0;
  return { minutes, sets, reps, volume: Math.round(volume), exercises };
}

/** Meilleurs résultats par exercice : Map exId -> { oneRm, kg, reps, date, bestSetVolume }. */
export function records(log, beforeMs = Infinity) {
  const out = new Map();
  for (const s of arr(log)) {
    if (s.startedAt >= beforeMs) continue;
    for (const x of s.exercises) {
      const ex = exerciseById(x.exId);
      for (const st of doneSets(x)) {
        const cur = out.get(x.exId) || { oneRm: 0, kg: 0, reps: 0, date: s.date };
        const rm = ex && ex.unit === 'sec' ? 0 : oneRm(st.kg || 0, st.reps);
        const better =
          rm > cur.oneRm ||
          (rm === cur.oneRm && (st.kg || 0) > cur.kg) ||
          (rm === 0 && cur.oneRm === 0 && (st.kg || 0) === cur.kg && st.reps > cur.reps);
        if (better) out.set(x.exId, { oneRm: rm, kg: st.kg || 0, reps: st.reps, date: s.date });
      }
    }
  }
  return out;
}

/** Records battus pendant une séance : [{ exId, oneRm, kg, reps, prev }] (comparés aux séances d'avant). */
export function newRecords(log, session) {
  const before = records(log, session.startedAt);
  const now = records([{ ...session, endedAt: session.endedAt || Date.now() }]);
  const out = [];
  for (const [exId, r] of now) {
    const prev = before.get(exId);
    if (!prev) continue; // première fois : pas un record, une référence
    if (r.oneRm > prev.oneRm || (r.oneRm === 0 && prev.oneRm === 0 && r.reps > prev.reps))
      out.push({ exId, ...r, prev });
  }
  return out;
}

/** Courbe d'un exercice : [{ date, oneRm, kg, reps }] meilleure série de chaque séance. */
export function exerciseHistory(log, exId) {
  const out = [];
  const ex = exerciseById(exId);
  for (const s of arr(log)) {
    const x = s.exercises.find((e) => e.exId === exId);
    const d = doneSets(x);
    if (!d.length) continue;
    let best = null;
    for (const st of d) {
      const rm = ex && ex.unit === 'sec' ? st.reps : oneRm(st.kg || 0, st.reps);
      if (!best || rm > best.oneRm)
        best = { date: s.date, oneRm: rm, kg: st.kg || 0, reps: st.reps };
    }
    out.push({ ...best, sets: d });
  }
  return out;
}

/** Lundi de la semaine d'une date 'AAAA-MM-JJ' (numéro de jour). */
const mondayOf = (key) => {
  const n = dayNum(key);
  const wd = (new Date(n * 86400000).getUTCDay() + 6) % 7;
  return n - wd;
};

/**
 * Statistiques : { thisWeek, weekGoal, streakWeeks, total, monthSessions, weekVolume, muscleSets
 * (séries de la semaine par muscle, les muscles secondaires comptent pour une demi-série), weekDays
 * (7 booléens, lundi d'abord) }.
 */
export function trainingStats(log, weekGoal = 3, today = dateKey(Date.now())) {
  const l = arr(log);
  const mon = mondayOf(today);
  const weekDays = [false, false, false, false, false, false, false];
  const muscleSets = {};
  let thisWeek = 0;
  let weekVolume = 0;
  let monthSessions = 0;
  const todayN = dayNum(today);
  for (const s of l) {
    const n = dayNum(s.date);
    if (todayN - n < 30) monthSessions++;
    if (n < mon || n > mon + 6) continue;
    thisWeek++;
    weekDays[n - mon] = true;
    weekVolume += sessionStats(s).volume;
    for (const x of s.exercises) {
      const ex = exerciseById(x.exId);
      const d = doneSets(x).length;
      if (!ex || !d) continue;
      muscleSets[ex.muscle] = (muscleSets[ex.muscle] || 0) + d;
      for (const m of ex.also) muscleSets[m] = (muscleSets[m] || 0) + d / 2;
    }
  }
  // Semaines d'affilée avec au moins une séance (la semaine en cours compte si elle en a une) ; une absence
  // de 14 jours au plus est gelée : la série est gardée et repart (lib/menus/reprise.js). recordWeeks : la
  // plus longue série, jamais perdue.
  const { serie: streakWeeks, record: recordWeeks } = serieSemainesGelee(
    l.map((s) => s.date),
    today
  );
  for (const k of Object.keys(muscleSets)) muscleSets[k] = Math.round(muscleSets[k]);
  return {
    thisWeek,
    weekGoal,
    streakWeeks,
    recordWeeks,
    total: l.length,
    monthSessions,
    weekVolume: Math.round(weekVolume),
    muscleSets,
    weekDays,
  };
}

/**
 * Charge de la série j d'un exercice de séance : la sienne, sinon celle de la dernière série faite avant
 * elle (0 si aucune). Partagée par l'écran portrait et le lecteur.
 */
export function inheritedKg(x, j) {
  const sets = arr(x && x.sets);
  if (!sets[j]) return 0;
  if (sets[j].kg > 0) return sets[j].kg;
  for (let n = j - 1; n >= 0; n--) if (sets[n] && sets[n].done && sets[n].kg > 0) return sets[n].kg;
  return 0;
}

/**
 * Comparaison d'une séance terminée avec la précédente du même jour de programme (même dayId) :
 * { prev, volumePct (ou null), setsDiff, progress: [{ exId, from, to, unit }] } ou null (pas de dayId, pas
 * de séance précédente). progress : exercices faits les deux fois dont la meilleure charge monte (unit 'kg'),
 * ou, sans charge, les répétitions (unit 'reps') ou les secondes (unit 'sec').
 */
export function compareWithLast(log, session) {
  if (!session || !session.dayId) return null;
  const l = arr(log);
  let prev = null;
  for (let i = l.length - 1; i >= 0; i--) {
    const s = l[i];
    if (!s || s.id === session.id || !(s.startedAt < session.startedAt)) continue;
    if (s.dayId === session.dayId && sessionStats(s).sets > 0) {
      prev = s;
      break;
    }
  }
  if (!prev) return null;
  const a = sessionStats(prev);
  const b = sessionStats(session);
  // Volume comparé seulement entre séances comparables : une séance écourtée (moins des trois quarts des
  // séries de la précédente) n'affiche pas de baisse de volume, seulement ses progrès.
  const volumePct =
    a.volume > 0 && b.volume > 0 && b.sets >= a.sets * 0.75
      ? Math.round(((b.volume - a.volume) / a.volume) * 100)
      : null;
  const best = (x) => {
    let top = null;
    for (const st of doneSets(x))
      if (
        !top ||
        (st.kg || 0) > (top.kg || 0) ||
        ((st.kg || 0) === (top.kg || 0) && st.reps > top.reps)
      )
        top = st;
    return top;
  };
  const progress = [];
  for (const x of arr(session.exercises)) {
    if (progress.some((p) => p.exId === x.exId)) continue;
    const now = best(x);
    const old = best(arr(prev.exercises).find((e) => e.exId === x.exId));
    if (!now || !old) continue;
    const ex = exerciseById(x.exId);
    if ((now.kg || 0) > 0 && (old.kg || 0) > 0) {
      if (now.kg > old.kg) progress.push({ exId: x.exId, from: old.kg, to: now.kg, unit: 'kg' });
    } else if (!(now.kg > 0) && !(old.kg > 0) && now.reps > old.reps)
      progress.push({
        exId: x.exId,
        from: old.reps,
        to: now.reps,
        unit: ex && ex.unit === 'sec' ? 'sec' : 'reps',
      });
  }
  return { prev, volumePct, setsDiff: b.sets - a.sets, progress };
}

/** Repère de volume par muscle et par semaine (séries) : de 10 à 20 pour progresser. */
export const WEEKLY_SETS = { min: 10, max: 20 };

export { EXERCISES, exerciseById, alternativesOf };
