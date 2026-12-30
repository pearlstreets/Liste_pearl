// Montée en charge de la section Muscu : volume hebdomadaire par muscle (de 8 ou 10 séries jusqu'à 20), semaines
// de montée et semaine allégée, variantes au poids du corps, intensité (repos, supersets, série dégressive) et
// repos imposé. Module pur : aucun React, aucun stockage, jamais d'exception.
//
// Tout se déduit du programme et du journal : rien de nouveau n'est enregistré (un ancien journal reste lu
// tel quel). Le programme enregistré fixe les exercices et leur poids relatif ; progressiveProgram en rend la
// version « de cette semaine » (séries ajustées, variante débloquée, repos, supersets) utilisée pour
// afficher et démarrer une séance.
import { arr } from './util';
import { exerciseById, alternativesOf, horsForce } from './muscuExercises';
import { cleanProgram, estSeanceYoga, estimateMinutes, needsLoad, oneRm } from './muscuTraining';
import { recoveryStatus, tiredFor, canDo } from './muscuSetup';
import { activeOverride, copiesConformes } from './muscuProgramme';
import {
  chainOf,
  nextVariant,
  easiestVariant,
  classify,
  recentPerformances,
  doneOf,
  workSets,
  nextStep,
} from './muscuProgression';
import { SEUIL_VOLUME_DEPART, repriseMuscu } from './reprise';

/** Séries dures par semaine et par muscle au départ de la montée (débutant 8, sinon 10). */
export const START_SETS = { debutant: 8, intermediaire: 10, avance: 10 };
export const MAX_SETS = 20;
/** Muscles prioritaires : 30 % de séries en plus. */
export const FOCUS_FACTOR = 1.3;
/** Semaine allégée : 40 % de séries en moins (charges gardées). */
export const DELOAD_FACTOR = 0.6;
/** Récupération sous laquelle le repos est conseillé (60 % : un intervalle de 48 h sur 72 h passe). */
export const REST_PCT = 0.6;
/** Semaines de montée avant une semaine allégée. */
export const RAMP_WEEKS = 5;
/** Durée maximale d'une séance quand rien n'est choisi (minutes). */
export const DEFAULT_MINUTES = 45;
/** Séries de départ par muscle quand la semaine d'avant n'était pas réussie : on garde le même volume. */
const MIN_SETS = 2;
// Séries par semaine ajoutées au-dessus de la cible pour remplir la durée choisie (au plus).
export const FILL_EXTRA = 3;
const MAX_PER_EX = { poly: 6, iso: 5 };

const r1 = (n) => Math.round(n * 10) / 10;
const dayN = (key) => Math.round(Date.parse(`${key}T00:00:00Z`) / 86400000);
const keyOfN = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const mondayN = (key) => {
  const n = dayN(key);
  return n - ((new Date(n * 86400000).getUTCDay() + 6) % 7);
};
const validKey = (k) => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);
const todayKeyOf = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/* ------------------------------------------ semaines de montée ------------------------------------------ */

/** Part des exercices d'une semaine sans échec, ramenée si le nombre de séances prévu n'a pas été tenu. */
export function weekScore(sessions, trainDays = 3) {
  let ok = 0;
  let tot = 0;
  for (const s of arr(sessions))
    for (const x of arr(s && s.exercises)) {
      const sets = workSets(x);
      if (!sets.length) continue;
      tot++;
      const c = classify(
        { sets, repsMin: x.repsMin, repsMax: x.repsMax, effort: x.effort },
        { repsMin: x.repsMin, repsMax: x.repsMax, sets: sets.length }
      );
      if (c !== 'fail') ok++;
    }
  if (!tot) return 0;
  const want = Math.max(1, Math.min(7, Math.round(Number(trainDays) || 3)));
  const completion = Math.min(1, arr(sessions).length / want);
  return (ok / tot) * (completion >= 0.66 ? 1 : completion / 0.66);
}

/** Séries ajoutées par muscle à la semaine suivante d'après la réussite : 2, 1 ou 0 (on garde le volume). */
export const rampIncrement = (score) => (score >= 0.9 ? 2 : score >= 0.6 ? 1 : 0);

const exScore = (p) => {
  let best = 0;
  for (const st of p.sets) {
    const v = st.kg > 0 ? oneRm(st.kg, st.reps) : st.reps;
    if (v > best) best = v;
  }
  return best;
};

/**
 * Stagnation : au moins trois exercices (et la moitié de ceux qui ont trois séances) qui n'ont pas progressé
 * depuis deux séances de suite. `sessions` : séances d'avant la semaine, depuis la dernière reprise.
 */
export function isStagnating(sessions) {
  const l = arr(sessions);
  const ids = [];
  for (let i = l.length - 1; i >= 0 && i >= l.length - 6; i--)
    for (const x of arr(l[i].exercises)) if (!ids.includes(x.exId)) ids.push(x.exId);
  let seen = 0;
  let stuck = 0;
  for (const id of ids) {
    const p = recentPerformances(l, id, 3);
    if (p.length < 3) continue;
    seen++;
    if (exScore(p[0]) <= exScore(p[1]) && exScore(p[1]) <= exScore(p[2])) stuck++;
  }
  return seen >= 3 && stuck >= 3 && stuck / seen >= 0.5;
}

/**
 * Récupération qui reste basse : au moins deux des trois dernières séances ont commencé avec des muscles
 * récupérés à moins de 55 % en moyenne.
 */
export function isLowRecovery(sessions) {
  const l = arr(sessions);
  const last = l.slice(-3);
  if (last.length < 3) return false;
  let low = 0;
  for (const s of last) {
    const st = recoveryStatus(
      l.filter((x) => x.startedAt < s.startedAt),
      exerciseById,
      s.startedAt
    );
    const ms = [
      ...new Set(
        arr(s.exercises)
          .filter((x) => doneOf(x).length)
          .map((x) => (exerciseById(x.exId) || {}).muscle)
          .filter(Boolean)
      ),
    ];
    if (!ms.length) continue;
    const mean = ms.reduce((a, m) => a + (st[m] ? st[m].pct : 1), 0) / ms.length;
    if (mean < 0.55) low++;
  }
  return low >= 2;
}

/**
 * Semaine de montée de la personne, déduite de son journal :
 * { week (1 à 5, 0 en semaine allégée), deload, why ('cycle' | 'stagnation' | 'recovery' | null), cycle,
 *   base (séries par muscle visées en montée), target (celles de la semaine, -40 % si allégée), start }.
 * Semaine 1 : 8 séances par muscle (débutant) ou 10 ; ensuite +1 à 2 si les séances sont réussies ; une
 * semaine allégée toutes les 5 semaines, ou après deux séances de stagnation sur plusieurs exercices, ou si la
 * récupération reste basse ; la reprise démarre 2 séries plus haut. Deux semaines sans séance : on repart du début.
 */
export function rampState(log, { level = 'debutant', today, trainDays = 3 } = {}) {
  const start = START_SETS[level] || 10;
  const now = validKey(today) ? today : todayKeyOf();
  const curMon = mondayN(now);
  const l = arr(log).filter((s) => s && validKey(s.date) && s.date < keyOfN(curMon + 7));
  const base0 = {
    week: 1,
    deload: false,
    why: null,
    cycle: 0,
    base: start,
    target: start,
    start,
    weeksTrained: 0,
  };
  if (!l.length) return base0;
  const byWeek = new Map();
  for (const s of l) {
    const m = mondayN(s.date);
    byWeek.set(m, [...(byWeek.get(m) || []), s]);
  }
  const first = Math.min(...byWeek.keys());
  let st = { ...base0 };
  let sinceKey = keyOfN(first); // la reprise : stagnation et récupération se jugent depuis là
  let lastTrained = null;
  let lastDay = null; // dernier jour de séance (numéro de jour)
  let prevScore = 1;
  const nowN = dayN(now);
  for (let w = first; w <= curMon; w += 7) {
    const here = byWeek.get(w) || [];
    const gap = lastTrained === null ? 1 : (w - lastTrained) / 7;
    // Jours sans séance au début de cette semaine (première séance de la semaine, sinon fin de semaine ou
    // aujourd'hui) : la table de reprise (lib/menus/reprise.js) décide du retour au volume de départ.
    const refDay = here.length ? Math.min(...here.map((s) => dayN(s.date))) : Math.min(w + 6, nowN);
    const absence = lastDay === null ? 0 : refDay - lastDay;
    const before = l.filter((s) => s.date < keyOfN(w) && s.date >= sinceKey);
    if (lastTrained === null) {
      st = { ...base0, weeksTrained: 0 };
    } else if (gap >= 3 && absence >= SEUIL_VOLUME_DEPART) {
      // Au moins 60 jours sans séance : volume de départ (reprise prudente).
      st = { ...base0, weeksTrained: st.weeksTrained };
      sinceKey = keyOfN(w);
      prevScore = 1;
    } else if (gap >= 3) {
      // Deux semaines ou plus sans séance (moins de 60 jours) : le volume est gardé, pas de retour à la
      // semaine 1 ; charges et séries de reprise viennent de lib/menus/reprise.js.
      st = { ...st, deload: false, why: null, week: Math.max(1, st.week), target: st.base };
      sinceKey = keyOfN(w);
      prevScore = 1;
    } else if (gap === 2) {
      // Une semaine sans séance : le volume est gardé, la semaine ne compte pas.
      st = { ...st, deload: false, why: null, week: Math.max(1, st.week), target: st.base };
    } else if (st.deload) {
      const cycle = st.cycle + 1;
      const b = Math.min(16, start + 2 * cycle);
      st = { ...st, week: 1, deload: false, why: null, cycle, base: b, target: b };
      sinceKey = keyOfN(w);
      prevScore = 1;
    } else {
      const why =
        st.week >= RAMP_WEEKS
          ? 'cycle'
          : isStagnating(before)
            ? 'stagnation'
            : isLowRecovery(before)
              ? 'recovery'
              : null;
      if (why) {
        st = { ...st, week: 0, deload: true, why, target: Math.round(st.base * DELOAD_FACTOR) };
      } else {
        const b = Math.min(MAX_SETS, st.base + rampIncrement(prevScore));
        st = { ...st, week: st.week + 1, base: b, target: b };
      }
    }
    if (here.length) {
      lastTrained = w;
      lastDay = Math.max(...here.map((s) => dayN(s.date)));
      st.weeksTrained += 1;
      prevScore = weekScore(here, trainDays);
    }
  }
  return st;
}

/** Séances de la semaine de `today` (lundi à dimanche). */
const weekSessions = (log, today) => {
  const mon = mondayN(today);
  return arr(log).filter(
    (s) => s && validKey(s.date) && dayN(s.date) >= mon && dayN(s.date) <= mon + 6
  );
};

/**
 * Proposition d'ajouter une séance par semaine : le rythme prévu est tenu depuis trois semaines pleines de
 * suite (jamais imposée). { suggest, days } où days est le nombre de séances proposé.
 */
export function extraSessionAdvice(log, { trainDays = 3, today } = {}) {
  const now = validKey(today) ? today : todayKeyOf();
  const days = Math.max(1, Math.min(7, Math.round(Number(trainDays) || 3)));
  if (days >= 6) return { suggest: false, days };
  const cur = mondayN(now);
  const counts = new Map();
  for (const s of arr(log)) {
    if (!s || !validKey(s.date)) continue;
    const m = mondayN(s.date);
    counts.set(m, (counts.get(m) || 0) + 1);
  }
  let ok = true;
  for (let k = 1; k <= 3; k++) if ((counts.get(cur - 7 * k) || 0) < days) ok = false;
  return { suggest: ok, days: ok ? days + 1 : days };
}

/* ------------------------------------------ volume par muscle ------------------------------------------ */

/**
 * Séries par muscle d'une liste de séances du programme : direct (muscle principal) et indirect (muscles
 * secondaires, comptés pour une demi-série comme dans les statistiques). Le cardio n'est pas compté.
 */
export function muscleVolume(days) {
  const direct = {};
  const indirect = {};
  for (const d of arr(days))
    for (const x of arr(d.exercises)) {
      const ex = exerciseById(x.exId);
      if (!ex || horsForce(ex)) continue;
      direct[ex.muscle] = (direct[ex.muscle] || 0) + x.sets;
      for (const m of arr(ex.also)) indirect[m] = (indirect[m] || 0) + x.sets;
    }
  const total = {};
  for (const m of new Set([...Object.keys(direct), ...Object.keys(indirect)]))
    total[m] = Math.round(((direct[m] || 0) + (indirect[m] || 0) / 2) * 10) / 10;
  return { direct, indirect, total };
}

/** Séries visées par muscle cette semaine : base de la montée, +30 % pour les muscles prioritaires. */
export function volumeTargets(state, focus = []) {
  const foc = arr(focus);
  return (m) => Math.round(state.target * (foc.includes(m) ? FOCUS_FACTOR : 1));
}

// Répartit `total` séries entre des exercices selon leur poids de départ, chacun entre MIN et son maximum.
function spread(items, total) {
  const sum = items.reduce((a, x) => a + x.w, 0) || 1;
  const raw = items.map((x) => (x.w * total) / sum);
  const lim = items.map((x) => [MIN_SETS, MAX_PER_EX[x.kind] || 5]);
  const n = raw.map((r, i) => Math.max(lim[i][0], Math.min(lim[i][1], Math.round(r))));
  let diff = total - n.reduce((a, b) => a + b, 0);
  while (diff !== 0) {
    let pick = -1;
    for (let i = 0; i < n.length; i++) {
      const room = diff > 0 ? n[i] < lim[i][1] : n[i] > lim[i][0];
      if (!room) continue;
      const gap = raw[i] - n[i];
      if (pick < 0 || (diff > 0 ? gap > raw[pick] - n[pick] : gap < raw[pick] - n[pick])) pick = i;
    }
    if (pick < 0) break;
    n[pick] += diff > 0 ? 1 : -1;
    diff += diff > 0 ? -1 : 1;
  }
  return n;
}

/* ------------------------------------------- intensité ------------------------------------------- */

const ANTAGONISTS = {
  pectoraux: ['dos'],
  dos: ['pectoraux'],
  biceps: ['triceps'],
  triceps: ['biceps'],
  quadriceps: ['ischios'],
  ischios: ['quadriceps'],
  abdos: ['lombaires'],
  lombaires: ['abdos'],
};

/**
 * Repos (s) tenu dans la bonne fourchette : 2 à 3 min sur les gros exercices, 60 à 90 s en isolation.
 * prefs (facultatif) : repos par défaut choisi dans les réglages { poly, iso } (secondes), pris tel quel.
 */
export function restFor(ex, rest, prefs) {
  if (!ex || ex.unit === 'sec' || horsForce(ex)) return rest;
  const pick = prefs && Number(prefs[ex.kind === 'poly' ? 'poly' : 'iso']);
  if (pick >= 15 && pick <= 600) return Math.round(pick);
  const r = Number(rest) || 90;
  return ex.kind === 'poly' ? Math.max(120, Math.min(180, r)) : Math.max(60, Math.min(90, r));
}

// Supersets d'exercices d'isolation antagonistes : le second suit le premier, 15 s pour enchaîner, puis le repos.
function addSupersets(exercises) {
  const list = exercises.map((x) => ({ ...x }));
  const letters = ['A', 'B', 'C', 'D'];
  let used = 0;
  for (let i = 0; i < list.length && used < letters.length; i++) {
    const a = list[i];
    const ea = exerciseById(a.exId);
    if (!ea || a.superset || ea.kind !== 'iso' || ea.unit === 'sec') continue;
    const j = list.findIndex((b, k) => {
      const eb = exerciseById(b.exId);
      return (
        k > i &&
        !b.superset &&
        eb &&
        eb.kind === 'iso' &&
        eb.unit !== 'sec' &&
        arr(ANTAGONISTS[ea.muscle]).includes(eb.muscle)
      );
    });
    if (j < 0) continue;
    const [b] = list.splice(j, 1);
    const sets = Math.max(a.sets, b.sets);
    const rest = Math.max(a.rest, b.rest);
    list[i] = { ...a, sets, rest: 15, superset: letters[used] };
    list.splice(i + 1, 0, { ...b, sets, rest, superset: letters[used] });
    used++;
  }
  return list;
}

/* ------------------------------------------ programme de la semaine ------------------------------------------ */

// Variante à faire aujourd'hui pour un exercice à variantes : celle déjà atteinte (journal), la suivante quand
// toutes les séries de la dernière fois étaient au haut de la fourchette, sinon celle du programme (le
// débutant sans historique part de la plus facile faisable).
function pickVariant(item, log, owned, level) {
  const c = chainOf(item.exId);
  if (!c) return { exId: item.exId };
  let seen = -1;
  const l = arr(log);
  for (let i = l.length - 1; i >= 0 && seen < 0; i--) {
    for (const x of arr(l[i] && l[i].exercises)) {
      const at = c.ids.indexOf(x.exId);
      if (at >= 0 && doneOf(x).length) {
        seen = at;
        break;
      }
    }
  }
  const okIn = (id) =>
    !(owned instanceof Set) ||
    (!!exerciseById(id) &&
      owned.has(exerciseById(id).equip) &&
      arr(exerciseById(id).needs).every((n) => owned.has(n)));
  let at = Math.max(c.index, seen);
  if (!okIn(c.ids[at])) at = c.index;
  let exId = c.ids[at];
  if (seen < 0 && level === 'debutant') exId = easiestVariant(item.exId, owned);
  const perf = recentPerformances(log, exId, 1)[0];
  const cls = perf ? classify(perf, item) : null;
  if (cls === 'top' || cls === 'topEasy') {
    const next = nextVariant(exId, owned);
    if (next) return { exId: next, from: exId };
    // Plus de variante : une série de plus (jusqu'à 4), puis un tempo plus lent.
    return item.sets < 4 ? { exId, plusSet: true } : { exId, tempo: true };
  }
  return { exId };
}

/**
 * Programme de la semaine. Entrée : le programme enregistré, et { log, profile, today, ownedFor(day) }
 * (matériel de chaque séance, ownedFor peut manquer). Sortie :
 * { program, state, targets: { muscle: séries visées }, planned: { muscle: séries prévues }, minutes }
 * ou null sans programme. Chaque séance rendue garde son id ; ses exercices portent en plus, selon le cas,
 * superset ('A'), dropLast (dernière série dégressive), from (variante d'avant), tempo ; la séance porte
 * deload (semaine allégée : charges gardées).
 */
export function progressiveProgram(program, ctx) {
  const p = cleanProgram(program);
  if (!p) return null;
  // Séances dupliquées encore identiques : calculées une fois (sans elles), puis rendues comme leur source.
  // Dupliquer ne change ainsi ni la séance d'origine ni la copie (mêmes séries, même durée).
  const copies = copiesConformes(p.days);
  if (!Object.keys(copies).length) return weekProgram(p, ctx);
  const res = weekProgram({ ...p, days: p.days.filter((d) => !copies[d.id]) }, ctx);
  if (!res) return res;
  const byId = {};
  for (const d of res.program.days) byId[d.id] = d;
  const days = p.days
    .map((d) => {
      const src = copies[d.id] ? byId[copies[d.id]] : byId[d.id];
      if (!src) return null;
      if (!copies[d.id]) return src;
      const { copyOf, ...own } = d; // eslint-disable-line no-unused-vars
      return { ...src, ...own, exercises: src.exercises.map((x) => ({ ...x })) };
    })
    .filter(Boolean);
  const vol = muscleVolume(days).total;
  return {
    ...res,
    program: { ...res.program, days },
    planned: Object.fromEntries(Object.keys(res.planned).map((m) => [m, Math.round(vol[m] || 0)])),
    minutes: days.map((d) => estimateMinutes(d)),
  };
}

/** Calcul de la version de la semaine (programme déjà assaini, sans copie conforme). */
function weekProgram(p, ctx) {
  const { today, ownedFor } = ctx || {};
  const log = arr(ctx && ctx.log);
  const profile = ctx && ctx.profile && typeof ctx.profile === 'object' ? ctx.profile : {};
  const level = profile.level || p.level || 'debutant';
  const focus = arr(profile.focus);
  const limit = Number(profile.trainMin) > 0 ? Number(profile.trainMin) : DEFAULT_MINUTES;
  const restPrefs = profile.repos && typeof profile.repos === 'object' ? profile.repos : null;
  // Yoga : postures tenues toujours pareilles, ni montée ni semaine allégée ; ses séances ne comptent pas non plus
  // dans la montée de la musculation.
  const nYoga = p.days.filter(estSeanceYoga).length;
  const toutYoga = p.days.length > 0 && nYoga === p.days.length;
  const state = rampState(toutYoga ? [] : arr(log).filter((x) => !estSeanceYoga(x)), {
    level,
    today,
    trainDays: Math.max(1, (profile.trainDays || p.days.length) - (toutYoga ? 0 : nYoga)),
  });
  // Reprise après une absence (lib/menus/reprise.js) : une série de moins pendant la remontée des charges,
  // sauf « Garder mes charges » (profile.reprise.garder sur le même épisode).
  const reprise = repriseMuscu(log, validKey(today) ? today : todayKeyOf(), profile.reprise, {
    trainDays: profile.trainDays || p.days.length,
  });
  // Semaine allégée : on part du volume normal (celui de la montée, borné par la durée) puis on retire 40 %.
  const target = volumeTargets(state.deload ? { ...state, target: state.base } : state, focus);
  const ownedOf = (d) => (typeof ownedFor === 'function' ? ownedFor(d) : null);

  // 0. Consignes passagères (barre « Demander ») : muscles laissés de côté cette semaine, matériel seul
  //    aujourd'hui (exercices remplacés par un équivalent faisable, sinon retirés). Le programme enregistré
  //    ne change pas.
  const ov = activeOverride(profile.override, today);
  const days0 = p.days.map((d) => {
    // src : place de l'exercice dans le programme enregistré (l'éditeur modifie celui-là).
    let exercises = d.exercises.map((x, src) => ({ ...x, src }));
    if (ov.muscles.length)
      exercises = exercises.filter((x) => {
        const ex = exerciseById(x.exId);
        return !ex || !ov.muscles.includes(ex.muscle);
      });
    if (ov.equip.length) {
      const owned = ownedOf(d);
      const supports = ['banc', 'traction'].filter((n) => !(owned instanceof Set) || owned.has(n));
      const allowed = new Set([...ov.equip, ...supports]);
      const withBody = new Set([...allowed, 'poids-corps']);
      const taken = new Set();
      exercises = exercises
        .map((x) => {
          const ex = exerciseById(x.exId);
          if (!ex || canDo(ex, allowed)) return x;
          const alt = [
            ...alternativesOf(x.exId, allowed),
            ...alternativesOf(x.exId, withBody),
          ].find((a) => !a.custom && !a.variantOnly && !taken.has(a.id));
          if (!alt) return null;
          taken.add(alt.id);
          const { fixed, ...rest } = x; // eslint-disable-line no-unused-vars
          return { ...rest, exId: alt.id };
        })
        .filter(Boolean)
        .filter((x, i, a) => a.findIndex((y) => y.exId === x.exId) === i);
    }
    return { ...d, exercises };
  });

  // 1. Variantes débloquées.
  let days = days0.map((d) => {
    const owned = ownedOf(d);
    return {
      ...d,
      deload: state.deload,
      exercises: d.exercises.map((x) => {
        // Séries ou exercice choisis par la personne (fixed, choisi) : l'exercice reste tel quel, sans variante imposée.
        const v =
          x.fixed || x.choisi === 'main' ? { exId: x.exId } : pickVariant(x, log, owned, level);
        const ex = exerciseById(v.exId) || exerciseById(x.exId);
        return {
          ...x,
          exId: ex.id,
          rest: x.restFixed ? x.rest : restFor(ex, x.rest, restPrefs),
          ...(v.from ? { from: v.from } : {}),
          ...(v.tempo ? { tempo: true } : {}),
          ...(v.plusSet ? { plusSet: true } : {}),
          base: x.sets,
        };
      }),
    };
  });
  // Une variante déjà présente dans la séance (« Dips » sans barres devient « Dips sur banc », déjà prévu) laisse
  // sa place à un autre exercice du même muscle : jamais deux fois le même exercice.
  days = days.map((d, i) => {
    const ids = d.exercises.map((x) => x.exId);
    if (new Set(ids).size === ids.length) return d;
    const owned = ownedOf(d);
    const exercises = d.exercises.map((x, k) => {
      const origine = days0[i].exercises[k].exId;
      if (x.exId === origine || ids.filter((id) => id === x.exId).length < 2) return x;
      const pris = new Set(ids.flatMap((id) => [id, ...(chainOf(id) ? chainOf(id).ids : [])]));
      const alt = alternativesOf(x.exId, owned).find(
        (a) => !a.custom && !a.variantOnly && !pris.has(a.id)
      );
      if (!alt) return x;
      ids[k] = alt.id;
      const { from, tempo, plusSet, ...reste } = x; // eslint-disable-line no-unused-vars
      return {
        ...reste,
        exId: alt.id,
        rest: x.restFixed ? x.rest : restFor(alt, x.rest, restPrefs),
      };
    });
    return { ...d, exercises };
  });

  // 2. Séries par muscle : poids de départ du programme ramené à la cible de la semaine (deux passes, car les
  //    muscles secondaires comptent pour une demi-série).
  const refs = [];
  days.forEach((d) =>
    d.exercises.forEach((x) => {
      const ex = exerciseById(x.exId);
      if (ex && !horsForce(ex)) refs.push({ x, ex });
    })
  );
  const muscles = [...new Set(refs.map((r) => r.ex.muscle))];
  for (let pass = 0; pass < 2; pass++) {
    const vol = muscleVolume(days);
    for (const m of muscles) {
      // Séries choisies par la personne : comptées, jamais changées.
      const list = refs.filter((r) => r.ex.muscle === m && !r.x.fixed);
      if (!list.length) continue;
      const fixedSets = refs
        .filter((r) => r.ex.muscle === m && r.x.fixed)
        .reduce((a, r) => a + r.x.sets, 0);
      const t = target(m);
      const indirect = (vol.indirect[m] || 0) / 2;
      const need = Math.max(
        list.length * MIN_SETS,
        Math.max(Math.ceil(t / 2), Math.round(t - indirect)) - fixedSets
      );
      const sets = spread(
        list.map((r) => ({ w: r.x.base, kind: r.ex.kind })),
        need
      );
      list.forEach((r, i) => {
        r.x.sets = sets[i];
      });
    }
  }
  // Une série de plus quand il n'y a plus de variante au-dessus (hors semaine allégée).
  if (!state.deload)
    refs.forEach((r) => {
      if (r.x.plusSet && !r.x.fixed) r.x.sets = Math.min(MAX_PER_EX[r.ex.kind] || 5, r.x.sets + 1);
    });

  // 3. Intensité : supersets et dernière série dégressive au-delà du niveau débutant.
  if (level !== 'debutant')
    days = days.map((d) => {
      const exercises = addSupersets(d.exercises);
      if (!state.deload) {
        for (let k = exercises.length - 1; k >= 0; k--) {
          const ex = exerciseById(exercises[k].exId);
          if (ex && ex.kind === 'iso' && needsLoad(ex)) {
            exercises[k] = { ...exercises[k], dropLast: true };
            break;
          }
        }
      }
      return { ...d, exercises };
    });

  // 4. Durée : jamais au-dessus de la durée choisie. On retire une série au muscle le mieux servi, puis les
  //    derniers exercices (jamais en dessous de quatre).
  const partnerOf = (d, k) =>
    d.exercises[k].superset
      ? d.exercises.findIndex((y, n) => n !== k && y.superset === d.exercises[k].superset)
      : -1;
  days.forEach((d) => {
    for (let guard = 0; guard < 200 && estimateMinutes(d) > limit; guard++) {
      const vol = muscleVolume(days).total;
      let pick = -1;
      let score = -1;
      d.exercises.forEach((x, k) => {
        const ex = exerciseById(x.exId);
        if (!ex || horsForce(ex) || x.sets <= MIN_SETS || x.fixed) return;
        const sc = (vol[ex.muscle] || 0) / Math.max(1, target(ex.muscle)) + k * 0.001;
        if (sc > score) {
          score = sc;
          pick = k;
        }
      });
      if (pick >= 0) {
        d.exercises[pick] = { ...d.exercises[pick], sets: d.exercises[pick].sets - 1 };
        const q = partnerOf(d, pick);
        if (q >= 0 && d.exercises[q].sets > MIN_SETS)
          d.exercises[q] = { ...d.exercises[q], sets: d.exercises[q].sets - 1 };
        continue;
      }
      if (d.exercises.length <= 4) break;
      // Derniers exercices retirés, jamais un exercice réglé ou choisi à la main.
      let gone = -1;
      for (let k = d.exercises.length - 1; k >= 0 && gone < 0; k--)
        if (!d.exercises[k].fixed && !d.exercises[k].choisi) gone = k;
      if (gone < 0) break;
      d.exercises = d.exercises.filter((_, k) => k !== gone);
    }
  });

  // 5. Séance plus courte que la durée choisie (hors semaine allégée) : une série de plus, au muscle le moins
  //    servi, tant que la séance reste dans la durée et que le muscle reste près de sa cible (+3 séries par
  //    semaine au plus : la montée progressive garde la main). Ainsi la durée affichée suit la durée choisie.
  // Une série à la fois, séance après séance (le remplissage est réparti sur toute la semaine).
  const FILL_MAX = { poly: 5, iso: 4 };
  const fillOne = (d) => {
    const vol = muscleVolume(days).total;
    let pick = -1;
    let score = Infinity;
    d.exercises.forEach((x, k) => {
      const ex = exerciseById(x.exId);
      if (!ex || horsForce(ex) || ex.unit === 'sec' || x.fixed) return;
      if (x.sets >= (FILL_MAX[ex.kind] || 4)) return;
      const t = Math.max(1, target(ex.muscle));
      if ((vol[ex.muscle] || 0) + 1 > Math.min(MAX_SETS, t + FILL_EXTRA)) return;
      const sc = (vol[ex.muscle] || 0) / t + x.sets * 0.01 + k * 0.001;
      if (sc < score) {
        score = sc;
        pick = k;
      }
    });
    if (pick < 0) return false;
    const x = d.exercises[pick];
    // Exercice en superset : son partenaire suit (même nombre de séries).
    const q = partnerOf(d, pick);
    const plus = { ...x, sets: x.sets + 1 };
    const trial = d.exercises.map((y, k) =>
      k === pick ? plus : k === q && y.sets < plus.sets ? { ...y, sets: plus.sets } : y
    );
    if (estimateMinutes({ exercises: trial }) > limit) return false;
    d.exercises = trial;
    return true;
  };
  if (!state.deload) {
    const open = new Set(days.map((_, i) => i));
    for (let guard = 0; guard < 60 && open.size; guard++)
      days.forEach((d, i) => {
        if (open.has(i) && !fillOne(d)) open.delete(i);
      });
  }

  // Semaine allégée : -40 % de séries sur le volume réellement prévu (jamais sous 2 séries), charges gardées.
  if (state.deload)
    days.forEach((d) => {
      d.exercises = d.exercises.map((x) => {
        const ex = exerciseById(x.exId);
        if (!ex || horsForce(ex)) return x;
        return { ...x, sets: Math.max(MIN_SETS, Math.round(x.sets * DELOAD_FACTOR)) };
      });
    });

  // Reprise : une série de moins par exercice (jamais sous 2), cardio et séries choisies à la main gardés.
  if (reprise && reprise.moinsUneSerie && !state.deload)
    days.forEach((d) => {
      d.exercises = d.exercises.map((x) => {
        const ex = exerciseById(x.exId);
        if (!ex || horsForce(ex) || x.fixed) return x;
        return { ...x, sets: Math.max(MIN_SETS, x.sets - 1) };
      });
    });

  const finalDays = days.map((d) => ({
    ...d,
    ...(reprise ? { reprise } : {}),
    exercises: d.exercises.map((x) => {
      const { base, plusSet, ...rest } = x; // eslint-disable-line no-unused-vars
      return rest;
    }),
  }));
  const vol = muscleVolume(finalDays).total;
  const targets = {};
  for (const m of muscles) targets[m] = target(m);
  return {
    program: { ...p, days: finalDays },
    state,
    reprise,
    targets,
    planned: Object.fromEntries(muscles.map((m) => [m, Math.round(vol[m] || 0)])),
    minutes: finalDays.map((d) => estimateMinutes(d)),
  };
}

/** Séries faites cette semaine par muscle (principal : 1 par série, secondaire : une demi-série). */
export function doneThisWeek(log, today) {
  const out = {};
  for (const s of weekSessions(log, validKey(today) ? today : todayKeyOf()))
    for (const x of arr(s.exercises)) {
      const ex = exerciseById(x.exId);
      const n = doneOf(x).length;
      if (!ex || !n || horsForce(ex)) continue;
      out[ex.muscle] = (out[ex.muscle] || 0) + n;
      for (const m of arr(ex.also)) out[m] = (out[m] || 0) + n / 2;
    }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k]);
  return out;
}

/* ------------------------------------------- repos imposé ------------------------------------------- */

/** Groupe de muscles dont on parle à la personne (« vos jambes »). */
export const MUSCLE_GROUP = {
  quadriceps: 'legs',
  ischios: 'legs',
  fessiers: 'legs',
  mollets: 'legs',
  adducteurs: 'legs',
  pectoraux: 'chest',
  dos: 'back',
  lombaires: 'back',
  trapezes: 'back',
  epaules: 'shoulders',
  biceps: 'arms',
  triceps: 'arms',
  'avant-bras': 'arms',
  abdos: 'core',
  obliques: 'core',
};

/**
 * Repos conseillé avant une séance : { kind, groups, hours, alt }.
 *  - 'go' : rien ne s'y oppose ;
 *  - 'switch' : trop de muscles de la séance récupèrent encore, une autre séance du programme est possible
 *    (alt) ;
 *  - 'rest' : un jour de repos est conseillé (aucune autre séance reposée).
 * Une séance est « trop fatiguée » quand les muscles pas assez récupérés (moins de 60 %) portent au moins 30 %
 * de ses séries. hours : heures qu'il reste au muscle le moins reposé.
 */
export function restAdvice(day, program, recovery) {
  const rec = recovery || {};
  const info = (d) => {
    // Seuil de repos imposé plus bas que le simple « encore fatigué » (80 %) : trois séances plein corps
    // espacées de 48 h restent possibles, deux jours de suite sur les mêmes muscles non.
    const tired = tiredFor(d, rec, exerciseById).filter((x) => x.pct < REST_PCT);
    const names = new Set(tired.map((x) => x.muscle));
    let all = 0;
    let part = 0;
    for (const x of arr(d && d.exercises)) {
      const ex = exerciseById(x.exId);
      if (!ex) continue;
      all += x.sets;
      if (names.has(ex.muscle)) part += x.sets;
    }
    return { tired, share: all ? part / all : 0 };
  };
  const me = info(day);
  const groups = [...new Set(me.tired.map((x) => MUSCLE_GROUP[x.muscle] || 'core'))];
  const hours = me.tired.length ? Math.max(...me.tired.map((x) => x.hoursLeft)) : 0;
  if (!day || me.share < 0.3) return { kind: 'go', groups, hours, alt: null };
  const alt =
    arr(program && program.days).find(
      (d) => d.id !== day.id && arr(d.exercises).length && info(d).share < 0.3
    ) || null;
  return { kind: alt ? 'switch' : 'rest', groups, hours, alt };
}

/**
 * Étape suivante d'un exercice d'après la dernière fois (charge arrondie au matériel) : voir nextStep.
 * snap(exId, kg, dir) : charge réalisable, facultatif.
 */
export function stepFor(log, exId, snap) {
  const last = recentPerformances(log, exId, 1)[0];
  const topKg = last ? Math.max(...last.sets.map((s) => s.kg || 0)) : 0;
  const fit =
    typeof snap === 'function'
      ? (kg, dir) => {
          const v = snap(exId, kg, dir);
          return v === null || v === undefined ? kg : v;
        }
      : null;
  return nextStep(exId, topKg, fit);
}
