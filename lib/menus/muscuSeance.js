// Séance Muscu en cours : logique pure de l'écran de séance (WorkoutScreen) et du lecteur paysage.
// Curseur (supersets alternés A1 B1 A2 B2, exercice choisi), séries (ajouter, retirer, corriger, valider),
// exercices (déplacer, retirer avec annulation, remplacer sans perdre de séries), pas des boutons − / +,
// échauffement automatique, effort ressenti et « Pourquoi cette charge ? ».
// Aucun React, aucun stockage, jamais d'exception : chaque fonction rend une nouvelle séance (ou la même si
// rien ne change) au format déjà enregistré (cleanSession), lisible par les séances sauvegardées d'avant.
import { arr } from './util';
import { exerciseById } from './muscuExercises';
import { SEC_MAX, pasDuree } from './muscuDuree';
import { inheritedKg } from './muscuTraining';
import { decide } from './muscuProgression';
import { gelerRepos } from './muscuSerieAuto';

const r1 = (n) => Math.round(n * 10) / 10;
const exsOf = (s) => arr(s && s.exercises);
export const MAX_SETS = 15;
export const MAX_EXERCISES = 20;

/** Répétitions (ou secondes) prescrites pour une série. */
export const targetOf = (x, st) => (st && st.reps > 0 ? st.reps : (x && x.repsMin) || 1);

/** Première série non faite d'un exercice (indice), -1 si tout est fait. */
export const firstUndone = (x) => arr(x && x.sets).findIndex((st) => st && !st.done);

/** Séries faites / prévues d'un exercice : { done, total }. */
export const progressOf = (x) => {
  const sets = arr(x && x.sets);
  return { done: sets.filter((st) => st && st.done).length, total: sets.length };
};

/** Indices des exercices du même superset que i (lui compris, dans l'ordre), [i] hors superset. */
export function groupOf(session, i) {
  const list = exsOf(session);
  const x = list[i];
  if (!x) return [];
  const tag = typeof x.superset === 'string' && x.superset ? x.superset : null;
  if (!tag) return [i];
  const out = [];
  list.forEach((y, n) => {
    if (y && y.superset === tag) out.push(n);
  });
  return out;
}

/**
 * Prochaine série d'un groupe (superset) : le membre le moins avancé (première série non faite la plus basse),
 * à égalité le préféré (exercice choisi), sinon le premier dans l'ordre. A1 B1 A2 B2... puis le reste du plus
 * long. null si tout le groupe est fait.
 */
function groupCursor(list, group, prefer) {
  let best = null;
  for (const n of group) {
    const j = firstUndone(list[n]);
    if (j < 0) continue;
    if (!best || j < best.j || (j === best.j && n === prefer && best.i !== prefer))
      best = { i: n, j };
  }
  return best;
}

/**
 * Série à faire maintenant : { i, j } ou null quand tout est fait.
 *  - focus (indice d'exercice, facultatif) : exercice choisi dans la liste ou « Passer » ; gardé tant qu'il
 *    lui reste des séries (alternance gardée dans son superset) ;
 *  - sinon le premier exercice qui a des séries à faire, supersets alternés.
 */
export function findCursor(active, focus = null) {
  const list = exsOf(active);
  if (focus !== null && focus !== undefined && list[focus] && firstUndone(list[focus]) >= 0) {
    const c = groupCursor(list, groupOf(active, focus), focus);
    if (c) return c;
  }
  for (let i = 0; i < list.length; i++) {
    if (firstUndone(list[i]) < 0) continue;
    const c = groupCursor(list, groupOf(active, i), i);
    if (c) return c;
  }
  return null;
}

/**
 * « Passer » l'exercice i : le prochain exercice (après son groupe, en reprenant au début) qui a des séries à
 * faire, hors du groupe de i. null s'il n'y en a pas (rien à passer).
 */
export function skipTarget(active, i) {
  const list = exsOf(active);
  if (!list[i]) return null;
  const group = new Set(groupOf(active, i));
  for (let k = 1; k <= list.length; k++) {
    const n = (i + k) % list.length;
    if (!group.has(n) && firstUndone(list[n]) >= 0) return n;
  }
  return null;
}

/** Repos court (s) entre deux membres d'un même superset. */
export const SUPERSET_REST = 15;

/**
 * Repos après la série j de l'exercice i, la série suivante étant next ({ i, j } de findCursor, ou null) :
 * passage à un autre membre du même superset dans le même tour (série de même rang ou d'avant) = repos court
 * (SUPERSET_REST, jamais plus que le repos prévu) ; sinon (fin du tour, même exercice, autre exercice) le
 * repos prévu de l'exercice (5 s minimum, 90 s par défaut).
 */
export function restAfter(session, i, j, next) {
  const list = exsOf(session);
  const x = list[i];
  const full = Math.max(5, (x && Number(x.rest)) || 90);
  if (!x || !next || next.i === i || !list[next.i]) return full;
  const group = groupOf(session, i);
  if (group.length > 1 && group.includes(next.i) && next.j <= j) return Math.min(full, SUPERSET_REST);
  return full;
}

/**
 * Repos pendant qu'une feuille ou une confirmation est ouverte : gelé à l'ouverture, repris à la fermeture.
 * Marqué « feuille » : un repos déjà figé par « Pause » reste figé quand la feuille se ferme.
 */
export function suspendreRepos(rest, suspendu, now) {
  if (suspendu) {
    const r = gelerRepos(rest, true, now);
    return r === rest ? rest : { ...r, feuille: true };
  }
  if (!rest || !rest.feuille) return rest;
  const { feuille: _feuille, ...r } = rest;
  return gelerRepos(r, false, now);
}

/* ------------------------------------------------ séries ------------------------------------------------ */

const patchExercise = (session, i, fn) => {
  const list = exsOf(session);
  if (!list[i]) return session;
  const nx = fn(list[i]);
  if (nx === list[i]) return session;
  return { ...session, exercises: list.map((x, n) => (n === i ? nx : x)) };
};

/**
 * Charge d'une série (kg >= 0). Série pas encore faite : les séries suivantes à faire de l'exercice prévues à
 * la même charge suivent (on ne règle la charge qu'une fois). Série faite : elle seule change.
 */
export function setKgAt(session, i, j, kg) {
  const v = Number(kg);
  if (!Number.isFinite(v) || v < 0 || v > 1000) return session;
  const val = r1(v);
  return patchExercise(session, i, (x) => {
    const sets = arr(x.sets);
    const st = sets[j];
    if (!st) return x;
    const before = inheritedKg(x, j);
    const follow = !st.done;
    return {
      ...x,
      sets: sets.map((s2, n) => {
        if (n === j) return { ...s2, kg: val };
        if (follow && n > j && s2 && !s2.done && (inheritedKg(x, n) === before || !(s2.kg > 0)))
          return { ...s2, kg: val };
        return s2;
      }),
    };
  });
}

/** Répétitions (ou secondes) d'une série, de 1 à max. */
export function setRepsAt(session, i, j, reps, max = 100) {
  const v = Math.round(Number(reps));
  if (!Number.isFinite(v) || v < 1 || v > max) return session;
  return patchExercise(session, i, (x) => {
    const sets = arr(x.sets);
    if (!sets[j]) return x;
    return { ...x, sets: sets.map((s2, n) => (n === j ? { ...s2, reps: v } : s2)) };
  });
}

/** Valide la série (i, j) : faite, répétitions prescrites (ou les siennes), charge héritée si elle n'en a pas. */
export function validateSet(session, i, j) {
  return patchExercise(session, i, (x) => {
    const sets = arr(x.sets);
    const st = sets[j];
    if (!st) return x;
    const patch = { done: true, reps: targetOf(x, st) };
    const kg = inheritedKg(x, j);
    if (!(st.kg > 0) && kg > 0) patch.kg = kg;
    return { ...x, sets: sets.map((s2, n) => (n === j ? { ...s2, ...patch } : s2)) };
  });
}

/** Rouvre une série faite (elle redevient à faire, valeurs gardées). */
export function reopenSet(session, i, j) {
  return patchExercise(session, i, (x) => {
    const sets = arr(x.sets);
    if (!sets[j] || !sets[j].done) return x;
    return { ...x, sets: sets.map((s2, n) => (n === j ? { ...s2, done: false } : s2)) };
  });
}

/** Ajoute une série à faire (copie de la dernière : charge et répétitions), au plus MAX_SETS. */
export function addSet(session, i) {
  return patchExercise(session, i, (x) => {
    const sets = arr(x.sets);
    if (sets.length >= MAX_SETS) return x;
    const lastIdx = sets.length - 1;
    const last = sets[lastIdx];
    const kg = last ? inheritedKg(x, lastIdx) : null;
    const reps = last && last.reps > 0 ? last.reps : x.repsMin || null;
    return {
      ...x,
      sets: [...sets, { kg: kg > 0 ? kg : last ? last.kg : null, reps, done: false }],
    };
  });
}

/**
 * Retire la série j (faite ou non) : { session, undo } ; la dernière série d'un exercice ne se retire pas
 * (« Retirer l'exercice » le fait). undo : { i, j, set, exId } pour undoRemoveSet.
 */
export function removeSet(session, i, j) {
  const x = exsOf(session)[i];
  const sets = arr(x && x.sets);
  if (!x || !sets[j] || sets.length <= 1) return { session, undo: null };
  const next = patchExercise(session, i, (y) => ({ ...y, sets: sets.filter((_, n) => n !== j) }));
  return { session: next, undo: { i, j, set: sets[j], exId: x.exId } };
}

/** Remet une série retirée à sa place (exercice retrouvé par position puis par identifiant). */
export function undoRemoveSet(session, undo) {
  if (!undo || !undo.set) return session;
  const list = exsOf(session);
  let i = list[undo.i] && list[undo.i].exId === undo.exId ? undo.i : -1;
  if (i < 0) i = list.findIndex((x) => x && x.exId === undo.exId);
  if (i < 0) return session;
  return patchExercise(session, i, (x) => {
    const sets = arr(x.sets);
    if (sets.length >= MAX_SETS) return x;
    const at = Math.max(0, Math.min(sets.length, undo.j));
    return { ...x, sets: [...sets.slice(0, at), undo.set, ...sets.slice(at)] };
  });
}

/* ----------------------------------------------- exercices ----------------------------------------------- */

/** Déplace l'exercice i d'un cran (dir -1 vers le haut, +1 vers le bas). */
export function moveExercise(session, i, dir) {
  const list = exsOf(session);
  const k = i + (dir < 0 ? -1 : 1);
  if (!list[i] || !list[k]) return session;
  const out = [...list];
  out[i] = list[k];
  out[k] = list[i];
  return { ...session, exercises: out };
}

/** Place l'exercice i en fin de séance (« Passer » depuis la liste) ; ordre des autres gardé. */
export function moveExerciseToEnd(session, i) {
  const list = exsOf(session);
  if (!list[i] || i === list.length - 1) return session;
  return { ...session, exercises: [...list.slice(0, i), ...list.slice(i + 1), list[i]] };
}

/**
 * Retire l'exercice i : ses séries faites restent (elles comptent au journal), seules les séries à faire
 * partent ; sans série faite, l'exercice part entièrement. { session, undo } (undo : de quoi tout remettre).
 */
export function removeExercise(session, i) {
  const list = exsOf(session);
  const x = list[i];
  if (!x) return { session, undo: null };
  const sets = arr(x.sets);
  const faites = sets.filter((st) => st && st.done);
  if (faites.length === sets.length) return { session, undo: null };
  if (!faites.length) {
    return {
      session: { ...session, exercises: list.filter((_, n) => n !== i) },
      undo: { kind: 'whole', i, exercise: x },
    };
  }
  return {
    session: patchExercise(session, i, (y) => ({ ...y, sets: faites })),
    undo: { kind: 'sets', i, exId: x.exId, sets },
  };
}

/** Annule un retrait d'exercice (séries faites entre-temps gardées). */
export function undoRemoveExercise(session, undo) {
  if (!undo) return session;
  const list = exsOf(session);
  if (undo.kind === 'whole' && undo.exercise) {
    if (list.length >= MAX_EXERCISES) return session;
    const at = Math.max(0, Math.min(list.length, undo.i));
    return { ...session, exercises: [...list.slice(0, at), undo.exercise, ...list.slice(at)] };
  }
  if (undo.kind === 'sets') {
    let i = list[undo.i] && list[undo.i].exId === undo.exId ? undo.i : -1;
    if (i < 0) i = list.findIndex((x) => x && x.exId === undo.exId);
    if (i < 0) return session;
    return patchExercise(session, i, (x) => {
      const now = arr(x.sets);
      // Les séries à faire retirées reviennent après celles qui sont là (faites, éventuellement corrigées).
      const back = arr(undo.sets).filter((st) => st && !st.done);
      return { ...x, sets: [...now, ...back].slice(0, MAX_SETS) };
    });
  }
  return session;
}

/** Ajuste un exercice de séance à n séries (copie de la dernière pour compléter). */
const withSets = (nx, n) => {
  const sets = arr(nx.sets).slice(0, n);
  while (sets.length < n) {
    const last = sets[sets.length - 1] || { kg: null, reps: nx.repsMin || null };
    sets.push({ ...last, done: false });
  }
  return { ...nx, sets };
};

/**
 * Remplace l'exercice i par nx (exercice de séance déjà calculé : sessionExercise) en gardant le nombre de
 * séries prévu :
 *  - rien de fait : nx prend la place avec autant de séries que l'ancien ;
 *  - des séries faites : elles restent à l'ancien exercice (visibles, au journal), nx vient juste après avec
 *    les séries restantes (au moins une).
 * Le superset de l'ancien exercice passe au nouveau. Séance pleine : le dernier exercice pas commencé laisse
 * sa place (jamais des séries faites) ; sinon rien ne change.
 */
export function replaceExercise(session, i, nx) {
  const list = exsOf(session);
  const old = list[i];
  if (!old || !nx || !nx.exId) return session;
  const sets = arr(old.sets);
  const faites = sets.filter((st) => st && st.done);
  const tag = old.superset ? { superset: old.superset } : {};
  const base = { ...nx, ...tag };
  if (!tag.superset) delete base.superset;
  if (!faites.length) {
    const repl = withSets(base, Math.max(1, sets.length));
    return { ...session, exercises: list.map((x, n) => (n === i ? repl : x)) };
  }
  const reste = Math.max(1, sets.length - faites.length);
  const out = [...list];
  out.splice(i, 1, { ...old, sets: faites }, withSets(base, reste));
  if (out.length > MAX_EXERCISES) {
    let k = out.length - 1;
    while (k >= 0 && (k === i + 1 || arr(out[k].sets).some((st) => st && st.done))) k--;
    if (k < 0) return session;
    out.splice(k, 1);
  }
  return { ...session, exercises: out };
}

/** Ajoute un exercice en fin de séance (au plus MAX_EXERCISES). */
export function addExercise(session, nx) {
  const list = exsOf(session);
  if (!nx || !nx.exId || list.length >= MAX_EXERCISES) return session;
  return { ...session, exercises: [...list, nx] };
}

/* --------------------------------------------- boutons − / + --------------------------------------------- */

/** Pas de charge d'un exercice (kg) : son palier, sinon 2 kg aux haltères et 2,5 kg ailleurs. */
export const kgStepOf = (ex) =>
  ex && ex.inc > 0 ? ex.inc : ex && ex.equip === 'halteres' ? 2 : 2.5;

/**
 * Charge suivante avec − (dir -1) ou + (dir +1) : un palier, calé sur le matériel quand c'est possible
 * (snap(exId, kg, 'up' | 'down') -> charge réalisable), sinon le palier brut. Jamais sous 0 ni au-dessus de 1000.
 */
export function stepKg(kg, dir, ex, snap) {
  const cur = Number(kg) > 0 ? Number(kg) : 0;
  const inc = kgStepOf(ex);
  const raw = r1(Math.max(0, Math.min(1000, cur + (dir < 0 ? -inc : inc))));
  let v = raw;
  if (typeof snap === 'function' && ex) {
    let s = null;
    try {
      s = snap(ex.id, raw, dir < 0 ? 'down' : 'up');
    } catch {
      s = null;
    }
    if (Number.isFinite(s) && (dir < 0 ? s < cur - 1e-9 : s > cur + 1e-9) && s >= 0 && s <= 1000)
      v = r1(s);
  }
  return v;
}

/** Répétitions suivantes (1 de plus ou de moins ; pas de muscuDuree en secondes), entre 1 et 100 (max en secondes). */
export function stepReps(reps, dir, sec = false, maxSec = SEC_MAX) {
  const cur = Number(reps) > 0 ? Math.round(Number(reps)) : 1;
  const inc = sec ? pasDuree(cur, dir) : 1;
  const max = sec ? maxSec : 100;
  return Math.max(1, Math.min(max, cur + (dir < 0 ? -inc : inc)));
}

/* --------------------------------------------- échauffement --------------------------------------------- */

/** Paliers d'échauffement : part de la charge de travail et répétitions. */
export const WARMUP_STEPS = [
  { pct: 0.4, reps: 8 },
  { pct: 0.6, reps: 5 },
  { pct: 0.8, reps: 3 },
];
const WARMUP_EQUIP = ['barre', 'machine'];

/** Exercice qui mérite un échauffement automatique : polyarticulaire à la barre ou à la machine, chargé. */
export const warmupEligible = (ex) =>
  !!ex && ex.kind === 'poly' && WARMUP_EQUIP.includes(ex.equip) && !ex.bw && ex.unit !== 'sec';

/**
 * Séries d'échauffement pour une charge de travail : [{ kg, reps, pct }] (40 % x 8, 60 % x 5, 80 % x 3),
 * arrondies au matériel vers le bas, sans doublon de charge ni charge au moins égale à la charge de travail.
 * Rien sous 10 kg de travail.
 */
export function warmupSets(workKg, ex, snap) {
  const w = Number(workKg);
  if (!(w >= 10) || !ex) return [];
  const out = [];
  for (const step of WARMUP_STEPS) {
    let kg = r1(w * step.pct);
    if (typeof snap === 'function') {
      try {
        const v = snap(ex.id, kg, 'down');
        if (Number.isFinite(v) && v > 0) kg = r1(v);
      } catch {}
    }
    const step2 = kgStepOf(ex);
    if (typeof snap !== 'function') kg = r1(Math.floor(kg / step2) * step2);
    if (!(kg > 0) || kg >= w - 1e-9) continue;
    if (out.some((o) => Math.abs(o.kg - kg) < 1e-9)) continue;
    out.push({ kg, reps: step.reps, pct: step.pct });
  }
  return out;
}

/**
 * Exercice à échauffer dans la séance : le premier exercice éligible (warmupEligible), seulement s'il n'a
 * encore aucune série faite et une charge de travail connue. Rend son indice ou -1.
 */
export function warmupIndex(session) {
  const list = exsOf(session);
  for (let i = 0; i < list.length; i++) {
    const x = list[i];
    if (!warmupEligible(exerciseById(x && x.exId))) continue;
    if (arr(x.sets).some((st) => st && st.done)) return -1;
    return inheritedKg(x, 0) > 0 ? i : -1;
  }
  return -1;
}

/* ------------------------------------------------ effort ------------------------------------------------ */

/** Effort ressenti d'une série -> RPE enregistré (lu par classify : 7 et moins facile, 9,5 et plus dur). */
export const EFFORT_RPE = { easy: 7, ok: 8, hard: 9.5 };

/** Effort d'une série d'après son RPE ('easy' | 'ok' | 'hard'), null sans RPE. */
export function effortOfSet(st) {
  const r = Number(st && st.rpe);
  if (!(r >= 1 && r <= 10)) return null;
  if (r <= 7) return 'easy';
  if (r >= 9.5) return 'hard';
  return 'ok';
}

/**
 * Effort ressenti de la série (i, j) ('easy' | 'ok' | 'hard', ou null pour l'effacer) : RPE de la série et
 * effort de l'exercice (celui de la dernière série notée), lus par la progression (classify).
 */
export function setEffort(session, i, j, effort) {
  return patchExercise(session, i, (x) => {
    const sets = arr(x.sets);
    if (!sets[j]) return x;
    const nsets = sets.map((s2, n) => {
      if (n !== j) return s2;
      const { rpe: _rpe, ...rest } = s2;
      return effort && EFFORT_RPE[effort] ? { ...rest, rpe: EFFORT_RPE[effort] } : rest;
    });
    let last = null;
    for (const st of nsets) {
      const e = st && st.done ? effortOfSet(st) : null;
      if (e) last = e;
    }
    const { effort: _old, ...base } = x;
    return last ? { ...base, sets: nsets, effort: last } : { ...base, sets: nsets };
  });
}

/**
 * Conseil après l'effort d'une série, pour les séries suivantes de l'exercice : { kind: 'up' | 'down', kg }
 * ou null. Facile et cible atteinte : un palier de plus ; dur et au moins deux répétitions manquées : un palier
 * de moins. Rien sans charge.
 */
export function effortAdvice({ effort, reps, target, kg, ex, snap }) {
  if (!(kg > 0) || !ex || ex.bw || ex.unit === 'sec') return null;
  if (effort === 'easy' && reps >= target) {
    const up = stepKg(kg, 1, ex, snap);
    return up > kg ? { kind: 'up', kg: up } : null;
  }
  if (effort === 'hard' && reps <= target - 2) {
    const down = stepKg(kg, -1, ex, snap);
    return down < kg && down > 0 ? { kind: 'down', kg: down } : null;
  }
  return null;
}

/* ---------------------------------------- Pourquoi cette charge ? ---------------------------------------- */

/**
 * Raison de la charge affichée : { kind, last, proposed } ou null (exercice sans charge).
 *  - perfs : recentPerformances(log, exId, 2, début de séance) ; planned : { repsMin, repsMax, sets } ;
 *  - kg : charge affichée ; fit(kg, dir) : arrondi au matériel.
 * kind : 'first' (charge de départ estimée), 'up' (haut de fourchette atteint : palier de plus), 'reps' (même
 * charge, une répétition de plus), 'fail' (répétitions manquées : même charge), 'fail2' (deux fois de suite :
 * 10 % de moins), 'top' (pas plus lourd possible : plus de répétitions), 'hold' (charge gardée : semaine
 * allégée), 'custom' (charge changée à la main), 'reprise' (retour après une absence : charge baissée selon
 * lib/menus/reprise.js, avec jours et pct). last : { kg, reps } de la meilleure série de la dernière fois.
 * reprise (facultatif) : { jours, pct } de la séance (session.reprise).
 */
export function explainLoad({ perfs, planned, ex, kg, fit, reprise }) {
  if (!ex || ex.bw || ex.unit === 'sec' || ex.equip === 'elastique') return null;
  const list = arr(perfs);
  const cur = Number(kg) > 0 ? r1(Number(kg)) : 0;
  if (!list.length) return cur > 0 ? { kind: 'first', last: null, proposed: cur } : null;
  const top = arr(list[0].sets).reduce(
    (b, s) =>
      !b || (s.kg || 0) > (b.kg || 0) || ((s.kg || 0) === (b.kg || 0) && s.reps > b.reps) ? s : b,
    null
  );
  const last = top ? { kg: top.kg || 0, reps: top.reps || 0 } : null;
  let dec = null;
  try {
    dec = decide({
      perfs: list,
      planned: {
        repsMin: (planned && planned.repsMin) || list[0].repsMin || 8,
        repsMax: (planned && planned.repsMax) || list[0].repsMax || 12,
        sets: (planned && planned.sets) || list[0].sets.length,
      },
      ex,
      fit: typeof fit === 'function' ? fit : (v) => v,
    });
  } catch {
    dec = null;
  }
  if (!dec || dec.kind === 'first') return cur > 0 ? { kind: 'first', last, proposed: cur } : null;
  const proposed = r1(Number(dec.kg) || 0);
  const lastKg = last ? last.kg : 0;
  const same = (a, b) => Math.abs(a - b) < 0.05;
  // Reprise après une absence : charge sous celle de la dernière fois ET sous celle que la progression normale
  // aurait proposée (sinon la baisse vient d'ailleurs, deux échecs par exemple, et c'est elle qu'on explique).
  if (
    reprise &&
    reprise.pct > 0 &&
    reprise.jours > 0 &&
    cur > 0 &&
    lastKg > cur &&
    !same(cur, lastKg) &&
    proposed > cur &&
    !same(cur, proposed)
  )
    return { kind: 'reprise', last, proposed: cur, jours: reprise.jours, pct: Math.round(reprise.pct * 100) };
  if (!same(cur, proposed)) {
    // Charge plus lourde prévue mais celle de la dernière fois affichée : semaine allégée (charges gardées).
    if ((dec.kind === 'big' || dec.kind === 'small') && same(cur, lastKg))
      return { kind: 'hold', last, proposed };
    return { kind: 'custom', last, proposed };
  }
  const map = { big: 'up', small: 'up', reps: 'reps', fail: 'fail', fail2: 'fail2', top: 'top' };
  return { kind: map[dec.kind] || 'reps', last, proposed };
}

/**
 * Bande de repos posée par-dessus la liste de la séance : quand sa hauteur rendue à la liste passe de
 * `avant` à `apres`, la liste défile d'autant pour que le contenu reste à la même place à l'écran.
 * Rend le nouveau décalage (jamais négatif ; valeurs absurdes = 0).
 */
export function defilementBande(y, avant, apres) {
  const n = (v) => (Number.isFinite(v) ? v : 0);
  return Math.max(0, n(y) + n(apres) - n(avant));
}
