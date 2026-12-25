// Statistiques du volet Progrès de la Muscu (logique pure, sans React) : volume de la semaine par muscle
// contre une zone cible, état de récupération et alerte de fatigue avant une séance, plateaux par exercice,
// score de force (1RM estimé rapporté au poids du corps), records détaillés, calendrier du mois et textes
// à partager. Tout est tolérant : journal vide, abîmé ou d'un ancien format = résultats vides, jamais d'erreur.
import { exerciseById, alternativesOf, MUSCLES, horsForce } from './muscuExercises';
import { recoveryStatus } from './muscuSetup';
import { oneRm, sessionStats, nextDay, cleanProgram, dateKey } from './muscuTraining';

const arr = (v) => (Array.isArray(v) ? v : []);
const DAY = 86400000;
const r1 = (n) => Math.round(n * 10) / 10;
const dayNum = (s) => Math.round(Date.parse(`${s}T00:00:00Z`) / DAY);
const estDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const doneSets = (x) => arr(x && x.sets).filter((st) => st && st.done && Number(st.reps) > 0);
const sessionsOk = (log) =>
  arr(log).filter(
    (s) => s && estDate(s.date) && Number(s.startedAt) > 0 && Array.isArray(s.exercises)
  );

/* ------------------------------------------ volume par muscle ------------------------------------------ */

/** Muscles secondaires (rarement travaillés en direct) : zone cible réduite. */
export const MUSCLES_MINEURS = ['avant-bras', 'trapezes', 'lombaires', 'adducteurs', 'obliques'];

const ZONE_NIVEAU = {
  debutant: { min: 8, max: 14 },
  intermediaire: { min: 10, max: 20 },
  avance: { min: 12, max: 22 },
};

/**
 * Zone cible de séries par semaine pour un muscle : selon le niveau (débutant 8-14, intermédiaire 10-20,
 * avancé 12-22), réduite en maintien (60 %) et en sèche (haut de zone abaissé), et pour les petits muscles.
 */
export function zoneCible({ goal, level } = {}, muscle) {
  const z = ZONE_NIVEAU[level] || ZONE_NIVEAU.intermediaire;
  let min = z.min;
  let max = z.max;
  if (goal === 'maintien') {
    min = Math.round(min * 0.6);
    max = Math.round(max * 0.6);
  } else if (goal === 'seche') {
    max = Math.max(min + 2, max - 4);
  }
  if (MUSCLES_MINEURS.includes(muscle)) {
    min = Math.max(2, Math.round(min * 0.5));
    max = Math.max(min + 2, Math.round(max * 0.6));
  }
  return { min, max };
}

/** Zone d'un nombre de séries : 'sous' | 'optimal' | 'audessus'. */
export const zoneDe = (sets, { min, max }) =>
  sets < min ? 'sous' : sets > max ? 'audessus' : 'optimal';

/** Lundi (numéro de jour) de la semaine d'une date 'AAAA-MM-JJ'. */
const lundiDe = (key) => {
  const n = dayNum(key);
  return n - ((new Date(n * DAY).getUTCDay() + 6) % 7);
};

/** Muscles travaillés par une journée du programme (principaux), sans doublon. */
export function musclesDuJour(day) {
  const out = [];
  for (const x of arr(day && day.exercises)) {
    const ex = x && exerciseById(x.exId);
    if (ex && !horsForce(ex) && !out.includes(ex.muscle)) out.push(ex.muscle);
  }
  return out;
}

/**
 * Séries de la semaine (lundi à dimanche) par muscle, contre la zone cible :
 * [{ muscle, sets, min, max, zone }] dans l'ordre de la bibliothèque. Un muscle secondaire d'un exercice
 * compte pour une demi-série. Les muscles du programme pas encore travaillés apparaissent à 0, de même que
 * ceux de inclure (liste de muscles, par exemple les séries prévues de la semaine, secondaires compris).
 * Seule source des séries par muscle : Aujourd'hui (carte de montée) et Progrès lisent ce même calcul,
 * même arrondi (demi-série) et même zone cible.
 */
export function volumeParMuscle(
  log,
  { today = dateKey(Date.now()), goal, level, program, inclure } = {}
) {
  if (!estDate(today)) return [];
  const lun = lundiDe(today);
  const sets = {};
  for (const s of sessionsOk(log)) {
    const n = dayNum(s.date);
    if (n < lun || n > lun + 6) continue;
    for (const x of s.exercises) {
      const ex = x && exerciseById(x.exId);
      const d = doneSets(x).length;
      if (!ex || !d) continue;
      sets[ex.muscle] = (sets[ex.muscle] || 0) + d;
      for (const m of arr(ex.also)) sets[m] = (sets[m] || 0) + d / 2;
    }
  }
  const p = program ? cleanProgram(program) : null;
  if (p) for (const d of p.days) for (const m of musclesDuJour(d)) if (!(m in sets)) sets[m] = 0;
  for (const m of arr(inclure)) if (typeof m === 'string' && m !== 'cardio' && !(m in sets)) sets[m] = 0;
  return MUSCLES.filter((m) => m in sets).map((m) => {
    const z = zoneCible({ goal, level }, m);
    const v = Math.round(sets[m] * 2) / 2;
    return { muscle: m, sets: v, min: z.min, max: z.max, zone: zoneDe(v, z) };
  });
}

/**
 * Muscles de la semaine, liste commune à Aujourd'hui (carte de montée) et à Progrès (Cette semaine par muscle) :
 * muscles prévus cette semaine (planned : { muscle: séries prévues }) et muscles déjà travaillés, chiffrés par
 * volumeParMuscle. Ordre : les muscles travaillés d'abord (les plus chargés par rapport à leur zone en haut), puis
 * les prévus pas encore faits (les plus prévus d'abord), puis l'ordre de la bibliothèque. Sans planned (pas de
 * plan calculé), les muscles du programme tiennent lieu de prévus.
 */
export function musclesDeLaSemaine(log, { today, goal, level, program, planned } = {}) {
  const aPlan = !!planned && typeof planned === 'object';
  const prevu = (m) => (aPlan ? Number(planned[m]) || 0 : 0);
  const prevus = aPlan ? Object.keys(planned).filter((m) => prevu(m) > 0) : [];
  const liste = volumeParMuscle(log, { today, goal, level, program, inclure: prevus });
  const rang = (m) => MUSCLES.indexOf(m);
  return liste
    .filter((v) => !aPlan || v.sets > 0 || prevu(v.muscle) > 0)
    .sort(
      (a, b) =>
        (b.sets > 0) - (a.sets > 0) ||
        b.sets / (b.max || 1) - a.sets / (a.max || 1) ||
        prevu(b.muscle) - prevu(a.muscle) ||
        rang(a.muscle) - rang(b.muscle)
    );
}

/* ---------------------------------------- récupération et fatigue ---------------------------------------- */

/** Couleur de récupération : 'fatigue' (< 50 %), 'moyen' (< 80 %) ou 'pret'. */
export function couleurRecup(pct) {
  const p = Number(pct);
  if (!Number.isFinite(p)) return 'pret';
  return p < 0.5 ? 'fatigue' : p < 0.8 ? 'moyen' : 'pret';
}

/**
 * Fatigue des muscles d'une séance à venir (journée du programme ou séance en cours : { exercises: [{ exId }] }).
 * Rend { niveau: 'ok' | 'attention' | 'fatigue', muscles: [{ muscle, pct, hoursLeft, principal }] } :
 * muscles principaux sous 80 % de récupération, secondaires sous 50 %, les moins récupérés d'abord.
 * opts : { nowMs, recovery } (recovery = état déjà calculé par recoveryStatus, pour ne pas le refaire).
 */
export function fatigueAvantSeance(sessionPlan, log, opts = {}) {
  const vide = { niveau: 'ok', muscles: [] };
  try {
    const now = Number(opts.nowMs) || Date.now();
    const rec =
      opts.recovery && typeof opts.recovery === 'object'
        ? opts.recovery
        : recoveryStatus(sessionsOk(log), exerciseById, now);
    const principaux = new Set();
    const secondaires = new Set();
    for (const x of arr(sessionPlan && sessionPlan.exercises)) {
      const ex = x && exerciseById(x.exId);
      if (!ex) continue;
      principaux.add(ex.muscle);
      for (const m of arr(ex.also)) secondaires.add(m);
    }
    const muscles = [];
    for (const m of new Set([...principaux, ...secondaires])) {
      const r = rec[m];
      if (!r || !Number.isFinite(r.pct)) continue;
      const principal = principaux.has(m);
      if (r.pct < (principal ? 0.8 : 0.5))
        muscles.push({ muscle: m, pct: r.pct, hoursLeft: r.hoursLeft || 0, principal });
    }
    if (!muscles.length) return vide;
    muscles.sort((a, b) => a.pct - b.pct);
    const fatigue = muscles.some((x) => x.principal && x.pct < 0.5);
    return { niveau: fatigue ? 'fatigue' : 'attention', muscles };
  } catch {
    return vide;
  }
}

/**
 * Fiche d'un muscle pour la carte du corps : { pct, couleur, lastMs, hoursLeft, prochain } où prochain est
 * la prochaine journée du programme qui le travaille (principal ou secondaire), ou null.
 */
export function ficheMuscle(muscle, { recovery, program, log } = {}) {
  const r = (recovery && recovery[muscle]) || null;
  const pct = r && Number.isFinite(r.pct) ? r.pct : 1;
  return {
    pct,
    couleur: couleurRecup(pct),
    lastMs: r ? r.lastMs : null,
    hoursLeft: r ? r.hoursLeft || 0 : 0,
    prochain: prochaineSeanceMuscle(program, log, muscle),
  };
}

/** Prochaine journée du programme (à partir de celle qui suit la dernière faite) qui travaille ce muscle. */
export function prochaineSeanceMuscle(program, log, muscle) {
  try {
    const p = cleanProgram(program);
    if (!p || !p.days.length) return null;
    const first = nextDay(p, sessionsOk(log));
    const start = Math.max(
      0,
      p.days.findIndex((d) => d.id === (first && first.id))
    );
    for (let k = 0; k < p.days.length; k++) {
      const d = p.days[(start + k) % p.days.length];
      const touche = arr(d.exercises).some((x) => {
        const ex = exerciseById(x.exId);
        return ex && (ex.muscle === muscle || arr(ex.also).includes(muscle));
      });
      if (touche) return { day: d, rang: k };
    }
    return null;
  } catch {
    return null;
  }
}

/* -------------------------------------------- plateaux -------------------------------------------- */

/** Meilleure performance d'un exercice dans une séance : 1RM estimé si chargé, sinon répétitions (ou secondes). */
function perfSeance(x, ex) {
  let best = 0;
  let volume = 0;
  for (const st of doneSets(x)) {
    const kg = Number(st.kg) || 0;
    const reps = Number(st.reps) || 0;
    const v = ex.unit !== 'sec' && kg > 0 ? oneRm(kg, reps) : reps;
    if (v > best) best = v;
    volume += kg > 0 ? kg * reps : reps;
  }
  return { best, volume };
}

/** Historique par exercice : Map exId -> [{ date, n, best, volume, reps }] (une entrée par séance). */
function historiques(log) {
  const out = new Map();
  for (const s of sessionsOk(log).sort((a, b) => a.startedAt - b.startedAt)) {
    const vu = new Set();
    for (const x of s.exercises) {
      const ex = x && exerciseById(x.exId);
      if (!ex || vu.has(x.exId) || !doneSets(x).length) continue;
      vu.add(x.exId);
      const p = perfSeance(x, ex);
      const reps = doneSets(x).map((st) => Number(st.reps) || 0);
      const l = out.get(x.exId) || [];
      l.push({ date: s.date, n: dayNum(s.date), best: p.best, volume: p.volume, reps });
      out.set(x.exId, l);
    }
  }
  return out;
}

/**
 * Plateaux : exercices encore pratiqués (dernière fois il y a moins de 3 semaines) dont ni la meilleure
 * performance (1RM estimé, ou répétitions sans charge) ni le volume n'ont dépassé ceux d'avant depuis au moins
 * `seances` séances couvrant au moins 2 semaines (fenêtre = les séances des `jours` derniers jours, au moins
 * `seances`). Rend [{ exId, seances, jours, depuis, meilleur, suggestion, suggestions, variante }].
 * suggestion : 'deload' (longue stagnation), 'reps' (séries lourdes et courtes), sinon 'variante' s'il en
 * existe une, sinon 'deload'.
 */
export function plateaux(
  log,
  { today = dateKey(Date.now()), jours = 21, seances = 4, place } = {}
) {
  const out = [];
  if (!estDate(today)) return out;
  const todayN = dayNum(today);
  for (const [exId, h] of historiques(log)) {
    if (h.length < seances + 1) continue;
    const last = h[h.length - 1];
    if (todayN - last.n > jours) continue;
    let start = h.findIndex((e) => last.n - e.n <= jours);
    start = Math.min(start, h.length - seances);
    if (start < 1) continue;
    const win = h.slice(start);
    const span = last.n - win[0].n;
    if (span < 14) continue;
    const avant = h.slice(0, start);
    const bestAvant = Math.max(...avant.map((e) => e.best));
    const volAvant = Math.max(...avant.map((e) => e.volume));
    const bestWin = Math.max(...win.map((e) => e.best));
    const volWin = Math.max(...win.map((e) => e.volume));
    if (!(bestAvant > 0) || bestWin > bestAvant || volWin > volAvant) continue;
    const ex = exerciseById(exId);
    let variante = null;
    try {
      const alt = alternativesOf(exId, place || 'salle');
      const choix = alt.find((a) => !a.biblio) || alt[0];
      variante = choix ? choix.id : null;
    } catch {
      variante = null;
    }
    const repsRecents = win.flatMap((e) => e.reps);
    const lourd =
      ex.unit !== 'sec' &&
      repsRecents.length > 0 &&
      repsRecents.reduce((a, b) => a + b, 0) / repsRecents.length <= 6;
    const suggestions = [];
    if (win.length >= 6) suggestions.push('deload');
    if (lourd) suggestions.push('reps');
    if (variante) suggestions.push('variante');
    for (const k of ['deload', 'reps']) if (!suggestions.includes(k)) suggestions.push(k);
    out.push({
      exId,
      seances: win.length,
      jours: span,
      depuis: win[0].date,
      meilleur: r1(bestAvant),
      suggestion: suggestions[0],
      suggestions,
      variante,
    });
  }
  return out.sort((a, b) => b.seances - a.seances || b.jours - a.jours);
}

/* ------------------------------------------ score de force ------------------------------------------ */

/** Poids par défaut quand le poids du corps n'est pas connu. */
export const POIDS_DEFAUT = { m: 75, f: 62 };

/**
 * 1RM estimé visé par un pratiquant avancé, en part du poids du corps (100 points). Exercices sans repère :
 * valeur par matériel et type (haltères et kettlebells : charge par main).
 */
const REPERES = {
  'developpe-couche': 1.5,
  'developpe-incline-barre': 1.3,
  'developpe-serre': 1.25,
  'developpe-militaire': 1.0,
  squat: 2.0,
  'souleve-de-terre': 2.5,
  'souleve-roumain': 1.8,
  'rowing-barre': 1.3,
  'hip-thrust': 2.5,
  presse: 3.5,
  'curl-barre': 0.7,
  'barre-front': 0.7,
  'good-morning': 1.2,
  'shrug-barre': 2.0,
};
const REPERE_EQUIP = {
  poly: { barre: 1.3, halteres: 0.5, machine: 1.6, poulie: 1.1, kettlebell: 0.45, sac: 0.5 },
  iso: { barre: 0.7, halteres: 0.3, machine: 1.0, poulie: 0.6, kettlebell: 0.3, sac: 0.3 },
};
/** Répétitions visées sans charge (100 points). */
const REPERES_REPS = { tractions: 18, 'chin-up': 18, dips: 25, pompes: 45, 'rowing-inverse': 25 };

/** Points d'une série (0 à 120) : 1RM estimé / poids du corps contre le repère, ou répétitions sans charge. */
export function pointsSerie(exId, kg, reps, poidsCorps) {
  const ex = exerciseById(exId);
  const bw = Number(poidsCorps) > 0 ? Number(poidsCorps) : POIDS_DEFAUT.m;
  const k = Number(kg) || 0;
  const r = Number(reps) || 0;
  if (!ex || ex.unit === 'sec' || !(r > 0) || horsForce(ex)) return 0;
  let pts;
  if (ex.bw) {
    // Au poids du corps : répétitions, un lest les augmente d'autant (Epley sur le poids total).
    const ref = REPERES_REPS[exId] || 30;
    const eq = k > 0 ? oneRm(bw + k, r) / bw : 1;
    pts = (100 * r * eq) / ref;
  } else {
    if (!(k > 0)) return 0;
    const ref = REPERES[exId] || (REPERE_EQUIP[ex.kind] || REPERE_EQUIP.iso)[ex.equip] || 0.8;
    pts = (100 * (oneRm(k, r) / bw)) / ref;
  }
  return Math.max(0, Math.min(120, Math.round(pts)));
}

/** Niveau d'un score : 'debutant' (< 35), 'intermediaire' (< 60), 'avance' (< 85) ou 'elite'. */
export const niveauScore = (s) =>
  s < 35 ? 'debutant' : s < 60 ? 'intermediaire' : s < 85 ? 'avance' : 'elite';

function scoresFenetre(log, finN, debutN, bw) {
  const parMuscle = {};
  for (const s of sessionsOk(log)) {
    const n = dayNum(s.date);
    if (n > finN || n < debutN) continue;
    for (const x of s.exercises) {
      const ex = x && exerciseById(x.exId);
      if (!ex || horsForce(ex)) continue;
      for (const st of doneSets(x)) {
        const p = pointsSerie(x.exId, st.kg, st.reps, bw);
        if (p > (parMuscle[ex.muscle] || 0)) parMuscle[ex.muscle] = p;
      }
    }
  }
  return parMuscle;
}

const GRANDS = [
  'pectoraux',
  'dos',
  'epaules',
  'quadriceps',
  'ischios',
  'fessiers',
  'biceps',
  'triceps',
];
const moyenneGlobale = (pm) => {
  const ks = Object.keys(pm).filter((m) => !MUSCLES_MINEURS.includes(m));
  if (!ks.length) return null;
  // Grands groupes comptés double : le score global reflète d'abord les mouvements de base.
  let tot = 0;
  let poids = 0;
  for (const m of ks) {
    const w = GRANDS.includes(m) ? 2 : 1;
    tot += pm[m] * w;
    poids += w;
  }
  return Math.round(tot / poids);
};

/**
 * Score de force (0 à 120, 100 = niveau avancé) par muscle et global, sur les 90 derniers jours, avec la
 * tendance contre le même calcul 4 semaines plus tôt. poidsKg inconnu : poids par défaut (poidsEstime).
 * Rend { global, niveau, tendance, parMuscle: [{ muscle, score, tendance }], poidsEstime } ou null (rien).
 */
export function scoreForce(log, { poidsKg, sex, today = dateKey(Date.now()) } = {}) {
  if (!estDate(today)) return null;
  const poidsEstime = !(Number(poidsKg) > 0);
  const bw = poidsEstime ? POIDS_DEFAUT[sex] || POIDS_DEFAUT.m : Number(poidsKg);
  const t = dayNum(today);
  const now = scoresFenetre(log, t, t - 90, bw);
  const avant = scoresFenetre(log, t - 28, t - 118, bw);
  const global = moyenneGlobale(now);
  if (global === null) return null;
  const gAvant = moyenneGlobale(avant);
  const parMuscle = Object.keys(now)
    .filter((m) => now[m] > 0)
    .map((m) => ({
      muscle: m,
      score: now[m],
      tendance: avant[m] > 0 ? now[m] - avant[m] : null,
    }))
    .sort((a, b) => b.score - a.score);
  return {
    global,
    niveau: niveauScore(global),
    tendance: gAvant === null ? null : global - gAvant,
    parMuscle,
    poidsEstime,
  };
}

/**
 * Records par exercice : [{ exId, charge: { kg, reps, date }, reps: { kg, reps, date }, volume: { kg, reps,
 * volume, date }, e1rm, dernier (date du record le plus récent) }], records les plus récents d'abord.
 * charge : plus lourde série ; reps : plus de répétitions (à la charge la plus haute en cas d'égalité) ;
 * volume : meilleure série en charge x répétitions.
 */
export function recordsDetail(log) {
  const map = new Map();
  for (const s of sessionsOk(log).sort((a, b) => a.startedAt - b.startedAt)) {
    for (const x of s.exercises) {
      const ex = x && exerciseById(x.exId);
      if (!ex) continue;
      for (const st of doneSets(x)) {
        const kg = Number(st.kg) || 0;
        const reps = Number(st.reps) || 0;
        const cur = map.get(x.exId) || {
          exId: x.exId,
          unit: ex.unit,
          charge: null,
          reps: null,
          volume: null,
          e1rm: 0,
          dernier: s.date,
        };
        if (
          kg > 0 &&
          (!cur.charge || kg > cur.charge.kg || (kg === cur.charge.kg && reps > cur.charge.reps))
        ) {
          cur.charge = { kg, reps, date: s.date };
          cur.dernier = s.date;
        }
        if (!cur.reps || reps > cur.reps.reps || (reps === cur.reps.reps && kg > cur.reps.kg)) {
          cur.reps = { kg, reps, date: s.date };
          cur.dernier = s.date;
        }
        const vol = kg * reps;
        if (vol > 0 && (!cur.volume || vol > cur.volume.volume)) {
          cur.volume = { kg, reps, volume: r1(vol), date: s.date };
          cur.dernier = s.date;
        }
        if (ex.unit !== 'sec') cur.e1rm = Math.max(cur.e1rm, oneRm(kg, reps));
        map.set(x.exId, cur);
      }
    }
  }
  return [...map.values()].sort((a, b) =>
    a.dernier < b.dernier ? 1 : a.dernier > b.dernier ? -1 : b.e1rm - a.e1rm
  );
}

/* ------------------------------------------- calendrier ------------------------------------------- */

/**
 * Mois du calendrier (mois de 1 à 12) : { annee, mois, decalage (cases vides avant le 1er, lundi d'abord),
 * nbJours, jours: { 'AAAA-MM-JJ': [séances du jour, la plus ancienne d'abord] }, total }.
 */
export function calendrierMois(log, annee, mois) {
  const a = Math.round(Number(annee));
  const m = Math.round(Number(mois));
  const ok = a > 1900 && a < 3000 && m >= 1 && m <= 12;
  const y = ok ? a : new Date().getFullYear();
  const mo = ok ? m : new Date().getMonth() + 1;
  const prefix = `${y}-${String(mo).padStart(2, '0')}-`;
  const nbJours = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const decalage = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7;
  const jours = {};
  let total = 0;
  for (const s of sessionsOk(log).sort((p, q) => p.startedAt - q.startedAt)) {
    if (!s.date.startsWith(prefix)) continue;
    (jours[s.date] = jours[s.date] || []).push(s);
    total++;
  }
  return { annee: y, mois: mo, decalage, nbJours, jours, total };
}

/** Mois voisin : { annee, mois } (delta en mois, négatif = avant). */
export function moisVoisin(annee, mois, delta) {
  const i = annee * 12 + (mois - 1) + delta;
  return { annee: Math.floor(i / 12), mois: (i % 12) + 1 };
}

/* -------------------------------------------- détail et partage -------------------------------------------- */

/** Effort ressenti dominant d'une séance ('easy' | 'ok' | 'hard') ou null (non noté). */
export function effortSeance(session) {
  const n = { easy: 0, ok: 0, hard: 0 };
  let any = false;
  for (const x of arr(session && session.exercises))
    if (x && n[x.effort] !== undefined) {
      n[x.effort]++;
      any = true;
    }
  if (!any) return null;
  return ['hard', 'ok', 'easy'].reduce((a, b) => (n[b] > n[a] ? b : a), 'hard');
}

/** Volume d'un exercice de séance (kg x répétitions des séries faites ; 0 sans charge). */
export function volumeExercice(x) {
  const ex = x && exerciseById(x.exId);
  if (!ex || ex.unit === 'sec') return 0;
  return Math.round(doneSets(x).reduce((a, st) => a + (Number(st.kg) || 0) * st.reps, 0));
}

/**
 * Texte d'une séance à partager. l : { exName(id), fmt(n), titre, date, minutes(n), series(n), volume(txt),
 * serieKg(kg, reps), serieBw(reps), serieSec(s), signature }. Rien n'est envoyé : le texte seulement.
 */
export function texteSeance(session, l = {}) {
  if (!session || !Array.isArray(session.exercises)) return '';
  const f = (k, ...a) => (typeof l[k] === 'function' ? l[k](...a) : '');
  const fmt = typeof l.fmt === 'function' ? l.fmt : (n) => String(n);
  const st = sessionStats(session);
  const lignes = [];
  if (l.titre) lignes.push(l.titre);
  const meta = [l.date, f('minutes', st.minutes), f('series', st.sets)];
  if (st.volume > 0) meta.push(f('volume', fmt(st.volume, 0)));
  lignes.push(meta.filter(Boolean).join(' · '));
  for (const x of session.exercises) {
    const ex = x && exerciseById(x.exId);
    const sets = doneSets(x);
    if (!ex || !sets.length) continue;
    const det = sets
      .map((z) =>
        ex.unit === 'sec'
          ? f('serieSec', z.reps)
          : Number(z.kg) > 0
            ? f('serieKg', fmt(z.kg), z.reps)
            : f('serieBw', z.reps)
      )
      .join(', ');
    lignes.push(`• ${f('exName', x.exId)} : ${det}`);
  }
  if (l.signature) lignes.push('', l.signature);
  return lignes.join('\n');
}

/**
 * Texte du programme à partager. l : { exName(id), dayName(day), titre, ligne(sets, reps), signature }.
 * reps : « 8-12 » (ou une seule valeur) ; reps(x), facultatif : texte d'une durée (« 20-30 min »).
 */
export function texteProgramme(program, l = {}) {
  const p = cleanProgram(program);
  if (!p || !p.days.length) return '';
  const f = (k, ...a) => (typeof l[k] === 'function' ? l[k](...a) : '');
  const lignes = [];
  if (l.titre) lignes.push(l.titre);
  for (const d of p.days) {
    lignes.push('', f('dayName', d));
    for (const x of d.exercises) {
      const reps =
        f('reps', x) ||
        (x.repsMin && x.repsMax && x.repsMin !== x.repsMax
          ? `${x.repsMin}-${x.repsMax}`
          : String(x.repsMax || x.repsMin || ''));
      lignes.push(`• ${f('exName', x.exId)} : ${f('ligne', x.sets, reps)}`);
    }
  }
  if (l.signature) lignes.push('', l.signature);
  return lignes.join('\n').trim();
}
