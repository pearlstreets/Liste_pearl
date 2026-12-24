// Section Muscu : matériel (salle, maison avec l'inventaire précis, ou les deux), charges réalisables avec
// ses disques, récupération des muscles, jours d'entraînement et meilleur moment de la journée.
// Module pur : aucun React, aucun stockage, jamais d'exception.
import { estObjet, arr } from './util';

/* --------------------------------------------- matériel --------------------------------------------- */

/** Petit matériel de la maison (cases à cocher). */
export const HOME_ITEMS = ['tapis', 'traction', 'banc', 'elastiques', 'sac', 'corde'];
/** Disques proposés dans l'inventaire (kg). */
export const PLATE_SIZES = [25, 20, 15, 10, 5, 2.5, 2, 1.25, 1, 0.5];
export const DUMBBELL_TYPES = ['aucun', 'fixes', 'disques'];

const num = (v, min, max, def) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) && n >= min && n <= max ? n : def;
};
const r2 = (n) => Math.round(n * 100) / 100;

export function defaultHome() {
  return {
    items: [],
    halteres: 'aucun', // 'fixes' : haltères à poids fixe ; 'disques' : barres courtes + disques
    fixes: [], // kg par haltère, haltères fixes
    poigneeKg: 2, // poids d'une barre courte d'haltère à disques
    barre: false, // barre longue
    barreKg: 10,
    disques: [], // [{ kg, n }] nombre total de disques de ce poids (partagés barre et haltères)
    kettlebells: [], // kg
  };
}

const kgList = (v, max = 100) =>
  arr(v)
    .map((x) => num(x, 0.5, max, null))
    .filter((x) => x !== null)
    .map(r2)
    .filter((x, i, a) => a.indexOf(x) === i)
    .sort((a, b) => a - b)
    .slice(0, 30);

/** Inventaire de la maison assaini. */
export function cleanHome(v) {
  const d = defaultHome();
  if (!estObjet(v)) return d;
  const disques = [];
  for (const x of arr(v.disques)) {
    if (!estObjet(x)) continue;
    const kg = num(x.kg, 0.25, 50, null);
    const n = Math.round(num(x.n, 0, 40, 0));
    if (kg === null || !n) continue;
    const cur = disques.find((y) => y.kg === r2(kg));
    if (cur) cur.n = Math.min(40, cur.n + n);
    else disques.push({ kg: r2(kg), n });
  }
  disques.sort((a, b) => b.kg - a.kg);
  return {
    items: arr(v.items).filter((x, i, a) => HOME_ITEMS.includes(x) && a.indexOf(x) === i),
    halteres: DUMBBELL_TYPES.includes(v.halteres) ? v.halteres : d.halteres,
    fixes: kgList(v.fixes),
    poigneeKg: r2(num(v.poigneeKg, 0, 10, d.poigneeKg)),
    barre: v.barre === true,
    barreKg: r2(num(v.barreKg, 0, 30, d.barreKg)),
    disques,
    kettlebells: kgList(v.kettlebells, 60),
  };
}

const GYM = [
  'barre',
  'halteres',
  'machine',
  'poulie',
  'poids-corps',
  'kettlebell',
  // Pas d'élastiques en salle : matériel personnel, proposé seulement s'il est coché à la maison.
  'sac',
  'corde',
  'traction',
  'banc',
  'salle', // accessoires de salle (anneaux, sangles, ballon, caisse...)
];

/**
 * Matériel disponible (Set de codes) à un endroit : 'salle' (tout) ou 'maison' (selon l'inventaire). Les codes
 * mêlent le type de charge d'un exercice (barre, halteres, kettlebell, elastique, sac, corde, poids-corps…) et
 * les appuis nécessaires (traction, banc).
 */
export function ownedAt(where, home) {
  if (where === 'salle') return new Set(GYM);
  const h = cleanHome(home);
  const out = new Set(['poids-corps']);
  if (h.halteres === 'fixes' && h.fixes.length) out.add('halteres');
  if (h.halteres === 'disques') out.add('halteres');
  if (h.barre) out.add('barre');
  if (h.kettlebells.length) out.add('kettlebell');
  if (h.items.includes('elastiques')) out.add('elastique');
  if (h.items.includes('sac')) out.add('sac');
  if (h.items.includes('corde')) out.add('corde');
  if (h.items.includes('traction')) out.add('traction');
  if (h.items.includes('banc')) out.add('banc');
  return out;
}

/** Exercice faisable avec ce matériel. */
export const canDo = (ex, owned) =>
  !!ex && owned.has(ex.equip) && arr(ex.needs).every((n) => owned.has(n));

/* ---------------------------------------------- charges ---------------------------------------------- */

const GYM_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];
/** Barre olympique de salle à vide (kg) : départ standard des gros mouvements (développé, squat, rowing...). */
export const GYM_BAR_KG = 20;
/** Barre EZ ou barre fixe légère de salle (kg) : départ des isolations à la barre (curl, barre au front). */
export const GYM_EZ_KG = 10;
const GYM_LIGHT_BAR = [
  'curl-barre',
  'barre-front',
  'curl-barre-ez',
  'curl-prise-large',
  'curl-prise-serree',
  'curl-pupitre-barre',
  'curl-barre-corps',
  'curl-21',
  'extension-nuque-barre',
  'pullover-barre',
  'elevations-frontales-barre',
  'curl-poignets-barre',
  'curl-poignets-dos',
  'extension-poignets-barre',
  'curl-inverse-barre',
  'rotation-landmine',
];

/** Poids à vide de la barre utilisée en salle pour cet exercice (kg). */
export const gymBarKg = (exId) => (GYM_LIGHT_BAR.includes(exId) ? GYM_EZ_KG : GYM_BAR_KG);

/** En salle, une barre ne descend pas sous son poids à vide : la charge part de la barre seule. */
export function gymSnap(ex, kg) {
  if (!ex || ex.equip !== 'barre') return kg;
  const bar = gymBarKg(ex.id);
  return kg < bar ? bar : kg;
}

// Sommes réalisables par côté avec au plus `max[i]` disques de chaque taille (petit sac à dos, tailles peu
// nombreuses). -> Map somme -> liste des disques (du plus lourd au plus léger).
function sideSums(plates) {
  let states = new Map([[0, []]]);
  for (const { kg, max } of plates) {
    const next = new Map(states);
    for (const [s, list] of states) {
      for (let k = 1; k <= max; k++) {
        const t = r2(s + kg * k);
        if (t > 200) break;
        const cand = [...list, ...Array(k).fill(kg)];
        const cur = next.get(t);
        if (!cur || cand.length < cur.length) next.set(t, cand);
      }
    }
    states = next;
  }
  return states;
}

/**
 * Charges réalisables pour un type de charge, à la maison (inventaire) ou en salle (home null) :
 * [{ kg, perSide: [disques d'un côté], base }] triées. Haltères : kg par haltère (deux haltères chargés pareil,
 * chaque disque utilisé 4 fois) ; barre : kg total (chaque disque 2 fois) ; kettlebell : la liste.
 * gymBar : poids à vide de la barre de salle (20 kg, 10 kg pour une barre EZ, voir gymBarKg).
 */
export function loads(kind, home, gymBar = GYM_BAR_KG) {
  if (!home) {
    // Salle : barre de 20 kg (ou EZ de 10 kg), haltères de 1 en 1 kg jusqu'à 50, disques à volonté (pour l'affichage).
    if (kind === 'halteres')
      return Array.from({ length: 50 }, (_, i) => ({ kg: i + 1, perSide: [], base: i + 1 }));
    if (kind === 'barre') {
      const sums = sideSums(GYM_PLATES.map((kg) => ({ kg, max: 8 })));
      return [...sums.entries()]
        .map(([s, list]) => ({ kg: r2(gymBar + 2 * s), perSide: list, base: gymBar }))
        .sort((a, b) => a.kg - b.kg);
    }
    return [];
  }
  const h = cleanHome(home);
  if (kind === 'kettlebell') return h.kettlebells.map((kg) => ({ kg, perSide: [], base: kg }));
  if (kind === 'halteres' && h.halteres === 'fixes')
    return h.fixes.map((kg) => ({ kg, perSide: [], base: kg }));
  if ((kind === 'halteres' && h.halteres === 'disques') || (kind === 'barre' && h.barre)) {
    const per = kind === 'halteres' ? 4 : 2;
    const base = kind === 'halteres' ? h.poigneeKg : h.barreKg;
    const sums = sideSums(
      h.disques.map((d) => ({ kg: d.kg, max: Math.floor(d.n / per) })).filter((d) => d.max > 0)
    );
    return [...sums.entries()]
      .map(([s, list]) => ({ kg: r2(base + 2 * s), perSide: list, base }))
      .sort((a, b) => a.kg - b.kg);
  }
  return [];
}

/**
 * Charge réalisable la plus proche d'une cible : { kg, perSide, base } ou null (rien de réglable).
 * dir 'up' : la plus petite au moins égale (sinon la plus lourde) ; 'down' : la plus grande au plus égale ;
 * par défaut la plus proche.
 */
export function nearestLoad(kind, target, home, dir, gymBar) {
  const l = loads(kind, home, gymBar);
  if (!l.length || !(target >= 0)) return null;
  if (dir === 'up') return l.find((x) => x.kg >= target - 1e-9) || l[l.length - 1];
  if (dir === 'down') return [...l].reverse().find((x) => x.kg <= target + 1e-9) || l[0];
  let best = l[0];
  for (const x of l) if (Math.abs(x.kg - target) < Math.abs(best.kg - target)) best = x;
  return best;
}

/* -------------------------------------------- récupération -------------------------------------------- */

/** Heures de récupération d'un muscle après une séance normale (grands muscles 72 h, petits 48 h). */
export const RECOVERY_H = {
  pectoraux: 72,
  dos: 72,
  quadriceps: 72,
  ischios: 72,
  fessiers: 72,
  epaules: 48,
  biceps: 48,
  triceps: 48,
  mollets: 48,
  abdos: 24,
  cardio: 24,
  yoga: 24,
  'avant-bras': 48,
  trapezes: 48,
  lombaires: 72,
  adducteurs: 48,
  obliques: 24,
};

/**
 * État de récupération par muscle : { muscle: { lastMs, sets, need (h), pct 0..1, hoursLeft } }, d'après les
 * séances du journal (séries faites ; un muscle secondaire compte pour une demi-série). Le besoin grandit avec
 * le nombre de séries (de 50 % du repère pour 1 série à 100 % dès 4 séries, 120 % au-delà de 10).
 * `exerciseById` est passé pour garder ce module sans dépendance.
 */
export function recoveryStatus(log, exerciseById, nowMs = Date.now()) {
  const out = {};
  for (const s of arr(log)) {
    const end = s.endedAt || s.startedAt;
    if (!(end > 0) || nowMs - end > 7 * 86400000) continue;
    const parSeance = {};
    for (const x of arr(s.exercises)) {
      const ex = exerciseById(x.exId);
      const n = arr(x.sets).filter((st) => st.done && st.reps > 0).length;
      if (!ex || !n) continue;
      parSeance[ex.muscle] = (parSeance[ex.muscle] || 0) + n;
      for (const m of arr(ex.also)) parSeance[m] = (parSeance[m] || 0) + n / 2;
    }
    for (const [m, sets] of Object.entries(parSeance)) {
      if (!out[m] || out[m].lastMs <= end) out[m] = { lastMs: end, sets };
    }
  }
  for (const [m, v] of Object.entries(out)) {
    const base = RECOVERY_H[m] || 48;
    const f = v.sets >= 10 ? 1.2 : Math.min(1, 0.5 + v.sets / 8);
    const need = Math.round(base * f);
    const h = (nowMs - v.lastMs) / 3600000;
    v.need = need;
    v.pct = Math.max(0, Math.min(1, h / need));
    v.hoursLeft = Math.max(0, Math.ceil(need - h));
  }
  return out;
}

/** Muscles encore fatigués (moins de 80 % récupérés) parmi ceux d'une journée du programme. */
export function tiredFor(day, status, exerciseById) {
  const muscles = new Set(
    arr(day && day.exercises)
      .map((x) => exerciseById(x.exId))
      .filter(Boolean)
      .map((ex) => ex.muscle)
  );
  return [...muscles]
    .filter((m) => status[m] && status[m].pct < 0.8)
    .map((m) => ({ muscle: m, ...status[m] }));
}

/* ------------------------------------------ semaine et horaires ------------------------------------------ */

/** Jours d'entraînement par défaut (0 = lundi), bien répartis dans la semaine. */
export const DEFAULT_WEEKDAYS = {
  0: [],
  1: [2],
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
  7: [0, 1, 2, 3, 4, 5, 6],
};
export const weekdayOf = (d = new Date()) => (d.getDay() + 6) % 7;

/** Jours de repos qui se suivent le plus (au moins un jour de repos entre deux séances lourdes conseillé). */
export function maxConsecutive(weekdays) {
  const set = new Set(arr(weekdays));
  let best = 0;
  for (let start = 0; start < 7; start++) {
    let n = 0;
    while (n < 7 && set.has((start + n) % 7)) n++;
    best = Math.max(best, n);
  }
  return best;
}

/**
 * Meilleurs moments pour s'entraîner : [{ hour, score, why }] (3 au plus, du meilleur au moins bon).
 * Fenêtre : au moins 1 h après le réveil, séance finie 3 h avant le coucher, hors heures de travail (si
 * données). Le pic de force et de souplesse arrive environ 8 à 11 h après le réveil ; on préfère juste
 * après le travail plutôt que juste avant.
 */
export function bestTrainingHours({
  wakeHour = 7,
  sleepHour = 23,
  workStart,
  workEnd,
  trainMin = 60,
  all = false,
} = {}) {
  const wake = Number(wakeHour);
  let sleep = Number(sleepHour);
  if (sleep <= wake) sleep += 24;
  const dur = Math.ceil((Number(trainMin) || 60) / 60);
  const ws = workStart === null || workStart === undefined ? null : Number(workStart);
  const we = workEnd === null || workEnd === undefined ? null : Number(workEnd);
  const out = [];
  for (let h = wake + 1; h + dur <= sleep - 3; h++) {
    const hh = h % 24;
    if (ws !== null && we !== null && we > ws && hh + dur > ws && hh < we) continue;
    const peak = wake + 9.5;
    let score = 100 - Math.abs(h - peak) * 9;
    let why = Math.abs(h - peak) <= 2 ? 'pic' : h < peak ? 'matin' : 'soir';
    if (we !== null && hh >= we && hh <= we + 1) {
      score += 8;
      why = 'apresTravail';
    }
    if (h + dur > sleep - 4) score -= 15; // proche du coucher : sommeil moins bon
    out.push({ hour: hh, score: Math.round(score), why });
  }
  out.sort((a, b) => b.score - a.score);
  return all ? out : out.slice(0, 3);
}

/**
 * Horaires proposés dans les réglages : les meilleurs moments, plus l'horaire actuel (en tête) s'il n'y est
 * pas, pour qu'il soit toujours visible et coché. why 'actuel' pour cet horaire ajouté. Sans rythme renseigné
 * (réveil, coucher et travail laissés par défaut), aucune raison n'est inventée : why 'neutre'.
 */
export function trainingHourChoices(v = {}) {
  const best = bestTrainingHours({
    wakeHour: v.wakeHour,
    sleepHour: v.sleepHour,
    workStart: v.workStart,
    workEnd: v.workEnd,
    trainMin: v.trainMin,
  });
  const known = rhythmKnown(v);
  const out = best.map((b) => (known ? b : { ...b, why: 'neutre' }));
  const cur = Number(v.trainHour);
  if (v.trainHour !== null && v.trainHour !== undefined && Number.isInteger(cur) && cur >= 0 && cur <= 23)
    if (!out.some((b) => b.hour === cur)) out.unshift({ hour: cur, score: null, why: 'actuel' });
  return { known, best, choices: out };
}

/**
 * Vrai quand la journée a été renseignée. Indicateur explicite `rhythmSet` (posé dès que réveil,
 * coucher ou travail sont touchés dans le profil) ; pour les anciennes fiches sans indicateur,
 * repli sur une heuristique : réveil ou coucher différents du défaut (7 h / 23 h), ou travail saisi.
 */
export function rhythmKnown(v = {}) {
  if (v.rhythmSet === true) return true;
  const set = (x) => x !== null && x !== undefined;
  return (
    (set(v.wakeHour) && Number(v.wakeHour) !== 7) ||
    (set(v.sleepHour) && Number(v.sleepHour) !== 23) ||
    (set(v.workStart) && set(v.workEnd))
  );
}

/** Heures de sommeil (de l'heure du coucher à celle du réveil). */
export function sleepDuration(sleepHour, wakeHour) {
  let d = Number(wakeHour) - Number(sleepHour);
  if (d <= 0) d += 24;
  return d;
}
