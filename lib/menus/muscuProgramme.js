// Section Muscu : modifications du programme d'un geste (programmes précédents et « Annuler », séances
// renommées, dupliquées, retirées, déplacées à un autre jour de la semaine, séries réglées à la main) et
// consignes passagères (« pas de jambes cette semaine », « que des haltères aujourd'hui »).
// Module pur : aucun React, aucun stockage, jamais d'exception. Chaque fonction rend un programme neuf.
import { estObjet, arr } from './util';
import { cleanProgram, cleanSnapshots, editInProgram, SNAPSHOT_MAX } from './muscuTraining';
import { MUSCLES, EQUIPS } from './muscuExercises';

export { SNAPSHOT_MAX };

/* --------------------------------------- programmes précédents --------------------------------------- */

const sansPrev = (p) => {
  const c = cleanProgram(p);
  if (!c) return null;
  const { prev, ...reste } = c; // eslint-disable-line no-unused-vars
  return reste;
};

/**
 * Programme `next` qui remplace `cur` : `cur` rejoint les programmes précédents (le plus récent d'abord, 3 au
 * plus, un programme identique au dernier gardé n'est pas répété). info : { why, label, at, profil } (profil :
 * { trainDays, trainWeekdays } d'avant, rendu à la restauration). Sans `cur`, `next` tel quel.
 */
export function withSnapshot(next, cur, info = {}) {
  const n = sansPrev(next);
  if (!n) return null;
  const c = sansPrev(cur);
  const old = cur && cleanProgram(cur) ? arr(cleanProgram(cur).prev) : [];
  if (!c) return old.length ? cleanProgram({ ...n, prev: old }) : n;
  const i = estObjet(info) ? info : {};
  const snap = {
    at: Number(i.at) > 1e12 ? i.at : Date.now(),
    why: i.why || 'regen',
    label: typeof i.label === 'string' ? i.label : '',
    program: c,
    profil: estObjet(i.profil) ? i.profil : null,
  };
  const same = old.length && JSON.stringify(old[0].program) === JSON.stringify(c);
  const prev = cleanSnapshots(same ? old : [snap, ...old]).slice(0, SNAPSHOT_MAX);
  return cleanProgram({ ...n, prev });
}

/** Programmes précédents d'un programme (liste assainie, peut être vide). */
export const snapshotsOf = (program) => {
  const p = cleanProgram(program);
  return p ? arr(p.prev) : [];
};

/**
 * Restaure le programme précédent n° `index` : { program, profil } (profil : jours d'avant ou null) ou null.
 * Le programme remplacé prend sa place dans la liste : rien n'est perdu, on peut revenir en arrière.
 */
export function restoreSnapshot(program, index, info = {}) {
  const list = snapshotsOf(program);
  const snap = list[index];
  const cur = sansPrev(program);
  if (!snap || !cur) return null;
  const others = list.filter((_, k) => k !== index);
  const i = estObjet(info) ? info : {};
  const mine = {
    at: Number(i.at) > 1e12 ? i.at : Date.now(),
    why: 'restauration',
    label: '',
    program: cur,
    profil: estObjet(i.profil) ? i.profil : null,
  };
  const prev = cleanSnapshots([mine, ...others]).slice(0, SNAPSHOT_MAX);
  return { program: cleanProgram({ ...snap.program, prev }), profil: snap.profil };
}

/* --------------------------------------------- séances --------------------------------------------- */

/** Renomme une séance (nom vide = nom automatique d'après le découpage). */
export function renameDay(program, dayId, name) {
  const p = cleanProgram(program);
  if (!p) return p;
  const nom = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
  return cleanProgram({
    ...p,
    days: p.days.map((d) => (d.id === dayId ? { ...d, name: nom } : d)),
  });
}

/** Identifiant libre « jN » pour une nouvelle séance. */
function freeId(days) {
  const used = new Set(days.map((d) => d.id));
  for (let n = days.length + 1; n < 100; n++) if (!used.has(`j${n}`)) return `j${n}`;
  return `j${Date.now() % 100000}`;
}

// Même contenu : même lieu et mêmes exercices (exercice, séries, répétitions, repos, réglages à la main).
const memeSeance = (a, b) =>
  (a.where || null) === (b.where || null) && JSON.stringify(arr(a.exercises)) === JSON.stringify(arr(b.exercises));

/**
 * Copies conformes d'un programme : { idCopie: idSource } pour chaque séance dupliquée encore identique à sa
 * source. La version de la semaine leur donne exactement la séance de leur source (mêmes séries, même durée),
 * sans redistribuer le volume. Une copie modifiée redevient une séance comme les autres.
 */
export function copiesConformes(days) {
  const list = arr(days).filter(estObjet);
  const byId = {};
  for (const d of list) if (typeof d.id === 'string') byId[d.id] = d;
  const conforme = (d) => {
    const src = d && typeof d.copyOf === 'string' && d.copyOf !== d.id ? byId[d.copyOf] : null;
    return src && memeSeance(d, src) ? src : null;
  };
  const out = {};
  for (const d of list) {
    const src = conforme(d);
    // Jamais de chaîne : la source d'une copie conforme n'en est pas une elle-même.
    if (src && !conforme(src)) out[d.id] = src.id;
  }
  return out;
}

/** Duplique une séance juste après elle (7 séances au plus). Rend { program, dayId } ou null. */
export function duplicateDay(program, dayId) {
  const p = cleanProgram(program);
  if (!p || p.days.length >= 7) return null;
  const i = p.days.findIndex((d) => d.id === dayId);
  if (i < 0) return null;
  const id = freeId(p.days);
  // La copie suit la séance d'origine (ou l'origine de celle-ci quand on duplique une copie conforme).
  const copyOf = copiesConformes(p.days)[p.days[i].id] || p.days[i].id;
  const copy = { ...p.days[i], id, copyOf, exercises: p.days[i].exercises.map((x) => ({ ...x })) };
  const days = [...p.days.slice(0, i + 1), copy, ...p.days.slice(i + 1)];
  return { program: cleanProgram({ ...p, days }), dayId: id };
}

/** Retire une séance (jamais la dernière). */
export function removeDay(program, dayId) {
  const p = cleanProgram(program);
  if (!p || p.days.length <= 1 || !p.days.some((d) => d.id === dayId)) return null;
  return cleanProgram({ ...p, days: p.days.filter((d) => d.id !== dayId) });
}

/** Déplace une séance d'un cran dans l'ordre de la semaine (dir -1 ou +1). */
export function moveDay(program, dayId, dir) {
  const p = cleanProgram(program);
  if (!p) return p;
  const i = p.days.findIndex((d) => d.id === dayId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= p.days.length) return p;
  const days = [...p.days];
  [days[i], days[j]] = [days[j], days[i]];
  return cleanProgram({ ...p, days });
}

/**
 * Jour d'entraînement déplacé (0 = lundi) : `from` est remplacé par `to` dans la liste des jours. `to` déjà
 * un jour d'entraînement : les deux jours échangent leur séance (liste inchangée, rendue telle quelle avec
 * swap: true). Rend { weekdays, swap } ou null.
 */
export function moveWeekday(weekdays, from, to) {
  const list = arr(weekdays)
    .map(Number)
    .filter((d, i, a) => Number.isInteger(d) && d >= 0 && d <= 6 && a.indexOf(d) === i);
  const f = Number(from);
  const t = Number(to);
  if (!list.includes(f) || !Number.isInteger(t) || t < 0 || t > 6 || f === t) return null;
  if (list.includes(t)) return { weekdays: [...list].sort((a, b) => a - b), swap: true };
  return { weekdays: list.map((d) => (d === f ? t : d)).sort((a, b) => a - b), swap: false };
}

/** Séries d'un exercice réglées à la main : gardées telles quelles par la semaine de montée. */
export const setSetsInProgram = (program, dayId, index, sets) =>
  editInProgram(program, dayId, index, { sets, fixed: true });

/** Repos d'un exercice réglé à la main. */
export const setRestInProgram = (program, dayId, index, rest) =>
  editInProgram(program, dayId, index, { rest, restFixed: true });

/** Rend la main à l'app : séries et repos de l'exercice de nouveau ajustés chaque semaine. */
export function autoInProgram(program, dayId, index) {
  const p = cleanProgram(program);
  if (!p) return p;
  return cleanProgram({
    ...p,
    days: p.days.map((d) =>
      d.id !== dayId
        ? d
        : {
            ...d,
            exercises: d.exercises.map((x, i) => {
              if (i !== index) return x;
              const { fixed, restFixed, choisi, ...rest } = x; // eslint-disable-line no-unused-vars
              return rest;
            }),
          }
    ),
  });
}

/* ---------------------------------------- consignes passagères ---------------------------------------- */

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Consignes passagères de la fiche : { muscles, until } (muscles laissés de côté jusqu'au dimanche `until`
 * compris) et { equip, equipDate } (matériel seul ce jour-là). Valeurs d'avant ou illisibles : rien.
 */
export function cleanOverride(v) {
  const o = estObjet(v) ? v : {};
  const muscles = arr(o.muscles).filter((m, i, a) => MUSCLES.includes(m) && a.indexOf(m) === i);
  const equip = arr(o.equip).filter((e, i, a) => EQUIPS.includes(e) && a.indexOf(e) === i);
  const until = typeof o.until === 'string' && DATE_RE.test(o.until) ? o.until : null;
  const equipDate = typeof o.equipDate === 'string' && DATE_RE.test(o.equipDate) ? o.equipDate : null;
  return {
    muscles: until ? muscles : [],
    until: muscles.length ? until : null,
    equip: equipDate ? equip : [],
    equipDate: equip.length ? equipDate : null,
  };
}

/** Consignes encore valables le jour `today` ('AAAA-MM-JJ') : { muscles, equip } (listes vides sinon). */
export function activeOverride(v, today) {
  const o = cleanOverride(v);
  const d = typeof today === 'string' ? today : '';
  return {
    muscles: o.until && d && d <= o.until ? o.muscles : [],
    equip: o.equipDate && d === o.equipDate ? o.equip : [],
  };
}

/** Dimanche de la semaine du jour `today` ('AAAA-MM-JJ'), ou null. */
export function sundayOf(today) {
  if (typeof today !== 'string' || !DATE_RE.test(today)) return null;
  const [y, m, d] = today.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  const wd = (dt.getDay() + 6) % 7;
  const s = new Date(y, m - 1, d + (6 - wd), 12);
  const p2 = (n) => String(n).padStart(2, '0');
  return `${s.getFullYear()}-${p2(s.getMonth() + 1)}-${p2(s.getDate())}`;
}
