// « Composer ma semaine » (Muscu > Programme) : la personne compose ses séances jour par jour, à la main ou au
// hasard. Module pur : aucun React, aucun stockage, hasard injecté (`rnd`, Math.random par défaut).
//
// Semaine en cours de composition : 7 jours (lundi = 0) { actif, id, split, name, where, exercises }. Un jour au
// repos garde ses exercices : « Ajouter une séance » les retrouve. Rien n'est écrit ici : programmeDe() rend le
// programme à enregistrer, avec `fixe` (la n-ième séance reste au n-ième jour d'entraînement, voir weekPlan).
import { arr, estObjet } from './util';
import { activeOverride } from './muscuProgramme';
import { exerciseById, exercisesFor, alternativesOf } from './muscuExercises';
import { chainOf } from './muscuProgression';
import { pruneMoves, weekDates } from './muscuMoves';
import { DEFAULT_WEEKDAYS } from './muscuSetup';
import {
  LEVELS,
  PER_DAY,
  SLOTS,
  SPLITS,
  addToProgram,
  baseSplit,
  cleanProgram,
  dateKey,
  estimateMinutes,
  weekPlan,
} from './muscuTraining';

/** Thèmes proposés, dans l'ordre des puces (découpages existants). */
export const THEMES = ['full', 'haut', 'bas', 'push', 'pull', 'yoga'];
/** Exercices d'un même muscle dans une séance tirée au sort, au plus. */
const PAR_MUSCLE = 3;
/** Une séance raccourcie par la durée choisie garde au moins ce nombre d'exercices. */
const MIN_EXERCICES = 4;
const JOURS = [0, 1, 2, 3, 4, 5, 6];

/** Puce allumée pour un découpage (« jambes » = Bas). */
export function themeDe(split) {
  const b = baseSplit(typeof split === 'string' && split ? split : 'full');
  if (b === 'jambes') return 'bas';
  return THEMES.includes(b) ? b : 'full';
}

/** Jour de la semaine d'aujourd'hui et lundi de la semaine (ms, midi), d'après 'AAAA-MM-JJ'. */
function semaineDe(today) {
  const [y, mo, d] = String(today).split('-').map(Number);
  const now = y ? new Date(y, mo - 1, d, 12) : new Date();
  const idx = (now.getDay() + 6) % 7;
  return {
    idx,
    lundi: new Date(now.getFullYear(), now.getMonth(), now.getDate() - idx, 12).getTime(),
  };
}

/** Séances déjà faites cette semaine : { [jour]: séance } (la dernière du jour). */
export function faitsSemaine(log, today) {
  const { idx, lundi } = semaineDe(today);
  const dates = weekDates(lundi);
  const out = {};
  for (const x of arr(log)) {
    const w = x ? dates.indexOf(x.date) : -1;
    if (w >= 0 && w <= idx) out[w] = x;
  }
  return out;
}

const vide = (where = null) => ({
  actif: false,
  id: null,
  split: 'full',
  name: '',
  where,
  exercises: [],
});

/** Lieu d'une séance ajoutée : en « mixte », la salle tant que le nombre de séances en salle n'est pas atteint. */
function lieuNouveau(jours, profile) {
  if (profile.place === 'salle') return 'salle';
  if (profile.place !== 'mixte') return 'maison';
  const enSalle = jours.filter((j) => j.actif && j.where === 'salle').length;
  return enSalle < (Number(profile.gymDays) || 0) ? 'salle' : 'maison';
}

/**
 * Point de départ : la semaine du programme actuel (mêmes jours, mêmes exercices, sans les déplacements d'une
 * seule semaine), sinon les jours de la fiche avec des séances vides.
 */
export function semaineDepart({ program, log, weekdays, today, profile }) {
  const pr = estObjet(profile) ? profile : {};
  const p = cleanProgram(program);
  if (!p) {
    const liste = arr(weekdays).length ? arr(weekdays) : DEFAULT_WEEKDAYS[3];
    const splits = SPLITS[Math.min(7, liste.length)] || SPLITS[3];
    const jours = JOURS.map(() => vide());
    JOURS.filter((w) => liste.includes(w)).forEach((w, i) => {
      jours[w] = {
        ...vide(lieuNouveau(jours, pr)),
        actif: true,
        split: themeDe(splits[i]),
      };
    });
    return jours;
  }
  const { idx, lundi } = semaineDe(today);
  const plan = weekPlan(p, log, weekdays, idx, faitsSemaine(log, today), dateKey(lundi));
  const places = new Set(JOURS.filter((w) => plan[w]).map((w) => plan[w].id));
  const restantes = p.days.filter((d) => !places.has(d.id));
  const vus = new Set();
  return JOURS.map((w) => {
    let d = plan[w];
    if (!d) return vide();
    // La même séance deux fois dans la semaine : une séance du programme sans jour prend la place de la seconde
    // (faite un jour de repos, elle disparaîtrait sinon) ; à défaut, la seconde devient une séance à part.
    if (vus.has(d.id) && restantes.length) d = restantes.shift();
    const id = vus.has(d.id) ? null : d.id;
    vus.add(d.id);
    return {
      actif: true,
      id,
      split: d.split,
      name: d.name,
      where: d.where,
      exercises: d.exercises.map((x) => ({ ...x })),
    };
  });
}

const changer = (jours, w, patch) => jours.map((j, i) => (i === w ? { ...j, ...patch } : j));

export const mettreAuRepos = (jours, w) => changer(jours, w, { actif: false });

export function ajouterSeance(jours, w, profile) {
  const where = jours[w].where || lieuNouveau(jours, profile || {});
  return changer(jours, w, { actif: true, where });
}

export const retirerExercice = (jours, w, index) =>
  changer(jours, w, { exercises: jours[w].exercises.filter((_, i) => i !== index) });

/* ------------------------------------------- tirage ------------------------------------------- */

/** Séries, répétitions et repos d'un exercice ajouté (addToProgram) ; débutant : une série de moins en polyarticulaire. */
function reglages(exId, profile, choisi) {
  const p = addToProgram({ days: [{ id: 'x', exercises: [] }] }, 'x', exId, profile.goal);
  const x = p && p.days[0].exercises[0];
  if (!x) return null;
  const ex = exerciseById(exId);
  const moins = (profile.level || 'debutant') === 'debutant' && ex.kind === 'poly' && ex.unit !== 'sec';
  return { ...x, sets: moins ? x.sets - 1 : x.sets, choisi };
}

/**
 * Exercices et toutes leurs variantes (pompes sur les genoux, pompes...) : la semaine de montée passe d'une
 * variante à l'autre, deux de la même famille finiraient en double dans la séance.
 */
export const avecVariantes = (ids) =>
  new Set(ids.flatMap((id) => (chainOf(id) ? [id, ...chainOf(id).ids] : [id])));

/** Exercice choisi à la main : ajouté en fin de séance, une seule fois (variantes comprises). */
export function ajouterExercice(jours, w, exId, profile) {
  if (avecVariantes(jours[w].exercises.map((x) => x.exId)).has(exId)) return jours;
  const x = reglages(exId, profile || {}, 'main');
  return x ? changer(jours, w, { exercises: [...jours[w].exercises, x] }) : jours;
}

const piocher = (list, rnd) => list[Math.min(list.length - 1, Math.floor(rnd() * list.length))];

/** Pioche dans la première liste non vide, de la plus exigeante à la plus souple. */
const piocherSelon = (pool, filtres, rnd) => {
  for (const f of filtres) {
    const l = pool.filter(f);
    if (l.length) return piocher(l, rnd);
  }
  return null;
};

const libre = (x) => !x.custom && !x.variantOnly;

/** Exercices des autres jours de séance (à ne pas répéter quand c'est possible). */
const desAutresJours = (jours, w) =>
  avecVariantes(jours.flatMap((j, i) => (i !== w && j.actif ? j.exercises.map((x) => x.exId) : [])));

/**
 * Exercices d'une séance tirée au sort. ctx : { profile, today, ownedFor(jour), rnd }. garder : exercices gardés
 * (changement de thème) ; avant : exercices du tirage précédent, évités pour qu'un nouveau tirage change vraiment.
 */
function tirer(jour, ctx, { garder = [], avant = [], eviter = new Set() }) {
  const profile = ctx.profile || {};
  const rnd = ctx.rnd || Math.random;
  const level = LEVELS.includes(profile.level) ? profile.level : 'debutant';
  const sans = activeOverride(profile.override, ctx.today).muscles;
  const pool = exercisesFor(ctx.ownedFor(jour)).filter((x) => libre(x) && !sans.includes(x.muscle));
  const reste = [...SLOTS[themeDe(jour.split)]];
  const pris = avecVariantes(garder.map((x) => x.exId));
  const parMuscle = {};
  const compter = (m) => {
    parMuscle[m] = (parMuscle[m] || 0) + 1;
  };
  for (const x of garder) {
    const ex = exerciseById(x.exId);
    if (!ex) continue;
    compter(ex.muscle);
    let k = reste.findIndex(([m, kind]) => m === ex.muscle && kind === ex.kind);
    if (k < 0) k = reste.findIndex(([m]) => m === ex.muscle);
    if (k >= 0) reste.splice(k, 1);
  }
  const vus = avecVariantes(avant);
  const neufs = [];
  const placer = (muscle, kind) => {
    if (muscle !== 'yoga' && (parMuscle[muscle] || 0) >= PAR_MUSCLE) return;
    const dispo = pool.filter((x) => x.muscle === muscle && !pris.has(x.id));
    const duType = dispo.filter((x) => x.kind === kind);
    const ex = piocherSelon(
      duType.length ? duType : dispo,
      [
        (x) => !vus.has(x.id) && !eviter.has(x.id),
        (x) => !vus.has(x.id),
        (x) => !eviter.has(x.id),
        () => true,
      ],
      rnd
    );
    if (!ex) return;
    avecVariantes([ex.id]).forEach((id) => pris.add(id));
    compter(muscle);
    neufs.push(reglages(ex.id, { ...profile, level }, 'hasard'));
  };
  // Un exercice par emplacement du thème (muscles variés), puis d'autres tours si le matériel est limité.
  const veut = PER_DAY[level];
  const tours = [reste, SLOTS[themeDe(jour.split)], SLOTS[themeDe(jour.split)]];
  for (const tour of tours)
    for (const [muscle, kind] of tour) {
      if (garder.length + neufs.length >= veut) break;
      placer(muscle, kind);
    }
  // Durée choisie : moins d'exercices (au moins 4), puis moins de séries (au moins 2).
  const limite = Number(profile.trainMin) > 0 ? Number(profile.trainMin) : Infinity;
  const minutes = (sets) =>
    estimateMinutes({
      exercises: [...garder, ...neufs.map((x) => (sets ? { ...x, sets: Math.min(sets, x.sets) } : x))],
    });
  while (neufs.length && garder.length + neufs.length > MIN_EXERCICES && minutes(3) > limite) neufs.pop();
  for (let guard = 0; guard < 40 && minutes() > limite; guard++) {
    const max = Math.max(0, ...neufs.map((x) => x.sets));
    if (max <= 2) break;
    const k = neufs.map((x) => x.sets).lastIndexOf(max);
    neufs[k] = { ...neufs[k], sets: max - 1 };
  }
  const rang = (x) => ((exerciseById(x.exId) || {}).kind === 'poly' ? 0 : 1);
  return [...garder, ...neufs].sort((a, b) => rang(a) - rang(b));
}

/** « Au hasard » : toute la séance tirée au sort selon le thème (inchangée si rien n'est faisable). */
export function tirerSeance(jours, w, ctx) {
  const j = jours[w];
  const exercises = tirer(j, ctx, {
    avant: j.exercises.map((x) => x.exId),
    eviter: desAutresJours(jours, w),
  });
  return exercises.length ? changer(jours, w, { exercises }) : jours;
}

/** « Tout au hasard » : toutes les séances de la semaine, sans répéter un exercice quand c'est possible. */
export function tirerSemaine(jours, ctx) {
  // Les anciens exercices des jours pas encore tirés ne gênent pas le tirage.
  let out = jours.map((j) => (j.actif ? { ...j, exercises: [] } : j));
  jours.forEach((j, w) => {
    if (!j.actif) return;
    const exercises = tirer(j, ctx, {
      avant: j.exercises.map((x) => x.exId),
      eviter: desAutresJours(out, w),
    });
    out = changer(out, w, { exercises: exercises.length ? exercises : j.exercises });
  });
  return out;
}

/**
 * Thème de la séance : une séance vide change seulement de thème ; sinon les exercices qui vont avec le nouveau
 * thème restent et les autres sont remplacés au sort.
 */
export function changerTheme(jours, w, theme, ctx) {
  const j = jours[w];
  if (!THEMES.includes(theme) || themeDe(j.split) === theme) return jours;
  const next = { ...j, split: theme, name: '' };
  if (!j.exercises.length) return changer(jours, w, next);
  const muscles = new Set(SLOTS[theme].map(([m]) => m));
  const yoga = themeDe(j.split) === 'yoga';
  const garder = j.exercises.filter((x) => {
    const ex = exerciseById(x.exId);
    // Séance de yoga qui devient « Tout » : les postures laissent la place aux exercices de musculation.
    if (theme === 'full') return !(yoga && ex && ex.muscle === 'yoga');
    return ex && muscles.has(ex.muscle);
  });
  const exercises = tirer(next, ctx, { garder, eviter: desAutresJours(jours, w) });
  return changer(jours, w, { ...next, exercises });
}

/** Remplaçants possibles d'un exercice : même muscle, faisables, ni affichés ni déjà dans la séance. */
export function remplacants(jours, w, index, ctx, affiches = []) {
  const j = jours[w];
  const x = j && j.exercises[index];
  if (!x) return [];
  const deja = avecVariantes([...j.exercises.map((y) => y.exId), ...affiches]);
  return alternativesOf(x.exId, ctx.ownedFor(j)).filter((a) => libre(a) && !deja.has(a.id));
}

/** Dé d'une ligne : un autre exercice du même muscle (même type d'abord), à la même place. */
export function autreExercice(jours, w, index, ctx, affiches = []) {
  const list = remplacants(jours, w, index, ctx, affiches);
  if (!list.length) return jours;
  const kind = (exerciseById(jours[w].exercises[index].exId) || {}).kind;
  const autres = desAutresJours(jours, w);
  const ex = piocherSelon(
    list,
    [(a) => a.kind === kind && !autres.has(a.id), (a) => a.kind === kind, () => true],
    ctx.rnd || Math.random
  );
  const x = reglages(ex.id, ctx.profile || {}, 'hasard');
  return changer(jours, w, {
    exercises: jours[w].exercises.map((y, i) => (i === index ? x : y)),
  });
}

/* ------------------------------------------- enregistrement ------------------------------------------- */

export const joursActifs = (jours) => JOURS.filter((w) => jours[w].actif);

/** Ce qui manque avant d'utiliser la semaine : 'aucun' (pas de jour), { vide: jour } ou null (prête). */
export function manque(jours) {
  const actifs = joursActifs(jours);
  if (!actifs.length) return 'aucun';
  const w = actifs.find((i) => !jours[i].exercises.length);
  return w === undefined ? null : { vide: w };
}

/**
 * Programme composé, séances dans l'ordre de la semaine. Les séances reprises gardent leur identifiant (une
 * séance déjà faite reste faite) ; les nouvelles en reçoivent un jamais utilisé (`tampon`). Chaque exercice porte
 * `choisi` : la semaine de montée ne le retire pas.
 */
export function programmeDe(jours, profile, tampon = Date.now()) {
  const pr = estObjet(profile) ? profile : {};
  const base = Number(tampon).toString(36);
  return cleanProgram({
    place: pr.place,
    level: pr.level,
    fixe: true,
    days: joursActifs(jours).map((w) => {
      const { actif, ...d } = jours[w]; // eslint-disable-line no-unused-vars
      return {
        ...d,
        id: d.id || `c${base}-${w}`,
        exercises: d.exercises.map((x) => ({ ...x, choisi: x.choisi || 'hasard' })),
      };
    }),
  });
}

/**
 * Séances déplacées ou passées de la semaine en cours : à partir d'aujourd'hui, seules restent celles qui ne
 * cachent aucune séance composée (séance déplacée sur un jour de repos, et son jour d'origine).
 */
export function deplacementsApres(moves, jours, program, today) {
  const { idx, lundi } = semaineDe(today);
  const out = pruneMoves(moves, dateKey(lundi + idx * 86400000));
  const dates = weekDates(lundi);
  const idDe = {};
  joursActifs(jours).forEach((w, i) => {
    idDe[w] = program.days[i] && program.days[i].id;
  });
  const connus = new Set(program.days.map((d) => d.id));
  const garde = (w) => {
    const mv = out[dates[w]];
    if (mv === 'rest') return JOURS.some((k) => k > w && !idDe[k] && idDe[w] && out[dates[k]] === idDe[w]);
    return !idDe[w] && connus.has(mv);
  };
  const retires = JOURS.filter((w) => w >= idx && out[dates[w]] && !garde(w));
  retires.forEach((w) => delete out[dates[w]]);
  return out;
}
