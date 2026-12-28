// Import de séances depuis un export CSV de Strong ou de Hevy (logique pure, sans React) : lecture du CSV
// (virgules ou points-virgules, champs entre guillemets), reconnaissance du format, regroupement des séries
// en séances, correspondance des noms d'exercices avec la bibliothèque, puis fusion sans doublon dans le
// journal. Les séries d'échauffement sont ignorées, les livres converties en kg. Rien n'est écrit ici.
import { EXERCISES, exerciseById } from './muscuExercises';
import { cleanSession } from './muscuTraining';

const arr = (v) => (Array.isArray(v) ? v : []);
const LB = 0.45359237;
/** Taille maximale lue (texte collé) : au-delà, le reste est ignoré plutôt que de figer l'app. */
export const CSV_MAX = 2000000;
/** Deux séances à moins de 5 minutes d'écart = la même (doublon). */
const ECART_DOUBLON = 5 * 60000;

/* ---------------------------------------------- lecture ---------------------------------------------- */

/** Lignes d'un texte CSV : [[champs]]. Séparateur détecté sur la première ligne (',' ou ';' ou tabulation). */
export function lireCsv(texte) {
  const txt = typeof texte === 'string' ? texte.slice(0, CSV_MAX).replace(/^﻿/, '') : '';
  if (!txt.trim()) return [];
  const premiere = txt.split(/\r?\n/, 1)[0];
  const compte = (c) => premiere.split(c).length;
  const sep = compte(';') > compte(',') ? ';' : compte('\t') > compte(',') ? '\t' : ',';
  const rows = [];
  let row = [];
  let champ = '';
  let guillemets = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (guillemets) {
      if (c === '"') {
        if (txt[i + 1] === '"') {
          champ += '"';
          i++;
        } else guillemets = false;
      } else champ += c;
    } else if (c === '"' && champ === '') guillemets = true;
    else if (c === sep) {
      row.push(champ);
      champ = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && txt[i + 1] === '\n') i++;
      row.push(champ);
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
      champ = '';
    } else champ += c;
  }
  row.push(champ);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}

const norm = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Nombre lu d'un champ ('82,5', '82.5', '1 200') ou NaN. */
const nombre = (s) => {
  const t = String(s == null ? '' : s)
    .trim()
    .replace(/\s/g, '');
  if (!t) return NaN;
  return Number(t.replace(',', '.'));
};

const MOIS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
  fev: 1,
  avr: 3,
  mai: 4,
  juin: 5,
  juil: 6,
  aou: 7,
};

/**
 * Date et heure locales d'un champ en millisecondes, ou NaN : '2024-01-15 08:30:00', '2024-01-15T08:30:00Z',
 * '15 Jan 2024, 08:30' (Hevy), '15/01/2024 08:30'.
 */
export function lireDate(s) {
  const t = String(s || '').trim();
  let m = t.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?/
  );
  if (m) {
    if (m[7]) {
      const d = Date.parse(t.replace(' ', 'T'));
      return Number.isFinite(d) ? d : NaN;
    }
    return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0), +(m[6] || 0)).getTime();
  }
  m = norm(t).match(/^(\d{1,2}) ([a-z]+) (\d{4})(?: (\d{1,2}) (\d{2}))?/);
  if (m) {
    const mo = MOIS[m[2].slice(0, 4)] ?? MOIS[m[2].slice(0, 3)];
    if (mo === undefined) return NaN;
    return new Date(+m[3], mo, +m[1], +(m[4] || 12), +(m[5] || 0)).getTime();
  }
  // « Jan 20, 2024, 7:00 AM » (anglais américain).
  m = norm(t).match(/^([a-z]+) (\d{1,2}) (\d{4})(?: (\d{1,2}) (\d{2})(?: \d{2})?(?: (am|pm))?)?/);
  if (m) {
    const mo = MOIS[m[1].slice(0, 4)] ?? MOIS[m[1].slice(0, 3)];
    if (mo === undefined) return NaN;
    let h = +(m[4] || 12);
    if (m[6] === 'pm' && h < 12) h += 12;
    if (m[6] === 'am' && h === 12) h = 0;
    return new Date(+m[3], mo, +m[2], h, +(m[5] || 0)).getTime();
  }
  m = t.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:[ ,]+(\d{1,2}):(\d{2}))?/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 12), +(m[5] || 0)).getTime();
  return NaN;
}

/** Durée Strong ('1h 5m', '45m', '30s', '3600') en minutes, ou NaN. */
export function lireDuree(s) {
  const t = String(s || '')
    .trim()
    .toLowerCase();
  if (!t) return NaN;
  if (/^\d+$/.test(t)) return Math.round(Number(t) / 60);
  const h = t.match(/(\d+)\s*h/);
  const mi = t.match(/(\d+)\s*m(?!s)/);
  const se = t.match(/(\d+)\s*s/);
  if (!h && !mi && !se) return NaN;
  return (h ? +h[1] * 60 : 0) + (mi ? +mi[1] : 0) + (se ? Math.round(+se[1] / 60) : 0);
}

/* ------------------------------------------ correspondance des noms ------------------------------------------ */

const a = (re, id) => [re, id];
// Règles dans l'ordre : la première qui correspond l'emporte (du plus précis au plus général).
const REGLES = [
  a(/close grip bench|developpe serre/, 'developpe-serre'),
  a(/incline.*(bench|press|developpe)|developpe incline/, 'incline'),
  a(/bench press|developpe couche|chest press.*(barbell|smith)/, 'bench'),
  a(/chest press|developpe machine/, 'developpe-machine'),
  a(/reverse fly|rear delt|oiseau/, 'oiseau'),
  a(/pec deck|butterfly|machine fly|fly machine/, 'pec-deck'),
  a(/cable (fly|crossover)|crossover|ecarte poulie|vis a vis/, 'ecarte-poulie'),
  a(/fly|ecarte/, 'ecarte-halteres'),
  a(/diamond push|pompes diamant/, 'pompes-diamant'),
  a(/pike push|pompes pike/, 'pompes-pike'),
  a(/knee push|pompes genoux/, 'pompes-genoux'),
  a(/decline push|pompes declinees/, 'pompes-declinees'),
  a(/archer push|pompes archer/, 'pompes-archer'),
  a(/push ?up|pompes/, 'pompes'),
  a(/bench dip|dips banc/, 'dips-banc'),
  a(/\bdips?\b/, 'dips'),
  a(/chin ?up/, 'chin-up'),
  a(/negative pull|tractions negatives/, 'tractions-negatives'),
  a(
    /(assisted|band).*pull ?up|pull ?up.*(assisted|band)|tractions elastique/,
    'tractions-elastique'
  ),
  a(/pull ?up|traction/, 'tractions'),
  a(/pulldown|tirage vertical/, 'tirage-vertical'),
  a(/inverted row|rowing inverse/, 'rowing-inverse'),
  a(/(seated|cable).*(\brows?\b|rowing)|tirage horizontal/, 'tirage-horizontal'),
  a(/upright row/, 'shrug-barre'),
  a(/\brows?\b|rowing/, 'row'), // mot entier : ni « narrow » ni « throw »
  a(/romanian|rdl|stiff leg|souleve roumain|jambes tendues/, 'rdl'),
  a(/deadlift|souleve de terre/, 'souleve-de-terre'),
  a(/pullover/, 'pullover'),
  a(/arnold/, 'developpe-halteres-assis'),
  a(/overhead press|military|shoulder press|\bohp\b|developpe militaire|developpe epaules/, 'ohp'),
  a(/lateral raise|elevations? laterales?/, 'lateral'),
  a(/face pull/, 'face-pull'),
  a(/hammer curl|curl marteau/, 'curl-marteau'),
  a(/wrist curl|curl poignet/, 'curl-poignets-halteres'),
  a(/leg curl|hamstring curl|lying curl|seated curl|leg curl/, 'leg-curl'),
  a(/incline.*curl|curl incline/, 'curl-incline'),
  a(/curl/, 'curl'),
  a(/skull ?crusher|lying triceps|barre front/, 'barre-front'),
  a(/triceps kickback/, 'extension-nuque-haltere'),
  a(/push ?down|press ?down/, 'extension-poulie'),
  a(/triceps.*extension|extension.*triceps|overhead extension/, 'triceps-ext'),
  a(/front raise/, 'elevations-laterales'),
  a(/seated calf|mollets assis/, 'mollets-assis'),
  a(/calf|mollets/, 'calf'), // avant la presse : « Calf Press on Leg Press »
  a(/leg press|hack squat|presse/, 'presse'),
  a(/bulgarian|split squat|squat bulgare/, 'bulgare'),
  a(/goblet/, 'goblet'),
  a(/sumo squat|squat sumo/, 'squat-sumo-haltere'),
  a(/pistol/, 'pistol-assiste'),
  a(/(air|bodyweight).*squat|squat.*(bodyweight|poids du corps)/, 'squat-poids-corps'),
  a(/squat/, 'squat'),
  a(/lunge|fente/, 'fentes'),
  a(/leg extension/, 'leg-extension'),
  a(/hip thrust/, 'hip-thrust'),
  a(/single leg (glute )?bridge/, 'pont-une-jambe'),
  a(/glute bridge|pont fessier/, 'pont-fessier'),
  a(/abduct/, 'abduction-machine'),
  a(/adduct/, 'adduction-machine'),
  a(/kickback/, 'kickback-poulie'),
  a(/side plank|gainage lateral/, 'gainage-lateral'),
  a(/plank|gainage/, 'gainage'),
  a(/cable crunch|crunch poulie/, 'crunch-poulie'),
  a(/hanging.*raise|releve.*suspendu/, 'releve-jambes-suspendu'),
  a(/leg raise|knee raise|releve de jambes/, 'releve-jambes'),
  a(/ab wheel|rollout|roue/, 'roue-abdos'),
  a(/russian twist|rotation russe/, 'rotation-russe'),
  a(/wood ?chop|bucheron/, 'bucheron-poulie'),
  a(/crunch|sit ?up/, 'crunch'),
  a(/shrug/, 'shrug'),
  a(/back extension|hyperextension|extension lombaire/, 'extension-lombaire'),
  a(/good morning/, 'good-morning'),
  a(/farmer|marche du fermier/, 'marche-fermier'),
  a(/dead hang|suspension/, 'suspension-barre'),
  a(/swing/, 'swing-kettlebell'),
  a(/burpee/, 'burpees'),
  a(/jump rope|skipping|corde a sauter/, 'corde-a-sauter'),
];

/** Matériel lu dans un nom ('Bench Press (Dumbbell)') : 'halteres' | 'poulie' | 'machine' | ... | null. */
function materiel(n) {
  if (/dumbbell|halteres?\b/.test(n)) return 'halteres';
  if (/kettlebell/.test(n)) return 'kettlebell';
  if (/cable|poulie/.test(n)) return 'poulie';
  if (/\bband\b|elastique|resistance/.test(n)) return 'elastique';
  if (/machine|smith|lever/.test(n)) return 'machine';
  if (/bodyweight|poids du corps/.test(n)) return 'poids-corps';
  if (/barbell|\bbarre\b|\bez\b/.test(n)) return 'barre';
  return null;
}

/** Règles à plusieurs variantes selon le matériel (la première valeur sert par défaut). */
const VARIANTES = {
  incline: { halteres: 'developpe-incline-halteres', _: 'developpe-incline-barre' },
  bench: {
    halteres: 'developpe-couche-halteres',
    machine: 'developpe-machine',
    elastique: 'developpe-elastique',
    _: 'developpe-couche',
  },
  row: {
    halteres: 'rowing-haltere',
    kettlebell: 'rowing-kettlebell',
    poulie: 'tirage-horizontal',
    elastique: 'tirage-elastique',
    _: 'rowing-barre',
  },
  rdl: { halteres: 'souleve-roumain-halteres', _: 'souleve-roumain' },
  pullover: { poulie: 'pullover-poulie', _: 'pullover-haltere' },
  ohp: {
    halteres: 'developpe-halteres-assis',
    machine: 'developpe-halteres-assis',
    kettlebell: 'developpe-kettlebell',
    _: 'developpe-militaire',
  },
  lateral: {
    poulie: 'elevations-laterales-poulie',
    elastique: 'elevations-elastique',
    _: 'elevations-laterales',
  },
  curl: {
    halteres: 'curl-halteres',
    poulie: 'curl-poulie',
    elastique: 'curl-elastique',
    _: 'curl-barre',
  },
  'triceps-ext': {
    poulie: 'extension-poulie',
    elastique: 'extension-elastique',
    _: 'extension-nuque-haltere',
  },
  bulgare: { 'poids-corps': 'squat-bulgare-poids-corps', _: 'squat-bulgare' },
  goblet: { kettlebell: 'goblet-kettlebell', _: 'goblet-squat' },
  squat: {
    elastique: 'squat-elastique',
    'poids-corps': 'squat-poids-corps',
    halteres: 'goblet-squat',
    _: 'squat',
  },
  fentes: { 'poids-corps': 'fentes-poids-corps', _: 'fentes-halteres' },
  'hip-thrust': { halteres: 'hip-thrust-haltere', _: 'hip-thrust' },
  calf: { halteres: 'mollets-halteres', 'poids-corps': 'mollets-poids-corps', _: 'mollets-debout' },
  shrug: { barre: 'shrug-barre', _: 'shrug-halteres' },
};

/**
 * Exercice de la bibliothèque correspondant à un nom (Strong, Hevy, ou nom affiché de l'app) : id ou null.
 * nomsConnus : Map facultative nom normalisé -> id (noms traduits de l'app, essayés en premier).
 */
export function exercicePourNom(nom, nomsConnus) {
  const n = norm(nom);
  if (!n) return null;
  if (nomsConnus && typeof nomsConnus.get === 'function' && nomsConnus.get(n))
    return nomsConnus.get(n);
  if (exerciseById(n.replace(/ /g, '-'))) return n.replace(/ /g, '-');
  const mat = materiel(n);
  for (const [re, id] of REGLES) {
    if (!re.test(n)) continue;
    const v = VARIANTES[id];
    const out = v ? v[mat] || v._ : id;
    return exerciseById(out) ? out : null;
  }
  return null;
}

/** Table des noms connus (normalisés) à partir d'une fonction de nom traduit : Map nom -> id. */
export function tableNoms(exName) {
  const m = new Map();
  if (typeof exName !== 'function') return m;
  for (const ex of EXERCISES) {
    try {
      const n = norm(exName(ex.id));
      if (n && !m.has(n)) m.set(n, ex.id);
    } catch {
      // nom introuvable : ignoré
    }
  }
  return m;
}

/* ---------------------------------------------- formats ---------------------------------------------- */

const COLS = {
  date: ['date', 'start time', 'start_time'],
  fin: ['end time', 'end_time'],
  seance: ['workout name', 'title', 'workout'],
  duree: ['duration', 'workout duration'],
  exo: ['exercise name', 'exercise_title', 'exercise'],
  ordre: ['set order', 'set_index'],
  type: ['set_type', 'set type'],
  kg: ['weight', 'weight_kg', 'weight kg'],
  lbs: ['weight_lbs', 'weight lbs'],
  unite: ['weight unit'],
  reps: ['reps'],
  sec: ['seconds', 'duration_seconds'],
  rpe: ['rpe'],
};

/** Format reconnu d'après l'en-tête : 'hevy' | 'strong' | null. */
export function formatCsv(entete) {
  const h = arr(entete).map((x) => String(x).trim().toLowerCase());
  if (h.includes('exercise_title') && h.includes('start_time')) return 'hevy';
  if (h.includes('exercise name') && h.includes('date')) return 'strong';
  return null;
}

/**
 * Lit un export Strong ou Hevy : { format, seances (au format du journal, déjà assainies), lignes,
 * seriesIgnorees, inconnus: [noms d'exercices non reconnus] } ou { format: null, erreur: 'format' | 'vide' }.
 * tronque : texte plus long que CSV_MAX, la séance coupée est écartée. sansUnite : le fichier ne dit pas
 * l'unité des charges ; enLivres les lit alors en livres.
 */
export function analyserCsv(texte, { nomsConnus, enLivres } = {}) {
  const rows = lireCsv(texte);
  if (rows.length < 2) return { format: null, erreur: 'vide', seances: [], inconnus: [] };
  const format = formatCsv(rows[0]);
  if (!format) return { format: null, erreur: 'format', seances: [], inconnus: [] };
  const h = rows[0].map((x) => String(x).trim().toLowerCase());
  const col = (k) => {
    for (const nom of COLS[k]) {
      const i = h.indexOf(nom);
      if (i >= 0) return i;
    }
    return -1;
  };
  const c = Object.fromEntries(Object.keys(COLS).map((k) => [k, col(k)]));
  const champ = (r, k) => (c[k] >= 0 && c[k] < r.length ? r[c[k]] : '');
  // Texte coupé : la dernière séance est incomplète, et importée telle quelle elle passerait ensuite pour un
  // doublon. La dernière ligne et toutes celles de la même date sont écartées.
  const tronque = texte.length > CSV_MAX;
  if (tronque) {
    let coupee = String(champ(rows.pop(), 'date'));
    const avant = rows.length > 1 ? String(champ(rows[rows.length - 1], 'date')) : '';
    // Date elle-même coupée : celle de la ligne d'avant, si elle commence pareil.
    if (avant.startsWith(coupee)) coupee = avant;
    while (rows.length > 1 && champ(rows[rows.length - 1], 'date') === coupee) rows.pop();
  }
  // Colonne « Weight » seule (Strong) : ni kg ni livres annoncés.
  const sansUnite = c.lbs < 0 && c.unite < 0 && h[c.kg] === 'weight';
  const parSeance = new Map();
  const inconnus = new Set();
  const cache = new Map();
  let seriesIgnorees = 0;
  for (const r of rows.slice(1)) {
    const debut = lireDate(champ(r, 'date'));
    if (!Number.isFinite(debut)) {
      seriesIgnorees++;
      continue;
    }
    // Échauffements et minuteries de repos (Strong) : pas des séries de travail.
    const ordre = String(champ(r, 'ordre')).trim().toLowerCase();
    const type = String(champ(r, 'type')).trim().toLowerCase();
    if (type === 'warmup' || ordre === 'w' || ordre === 'rest timer' || /rest/.test(ordre)) {
      seriesIgnorees++;
      continue;
    }
    const nomExo = String(champ(r, 'exo')).trim();
    let exId = cache.get(nomExo);
    if (exId === undefined) {
      exId = exercicePourNom(nomExo, nomsConnus);
      cache.set(nomExo, exId);
    }
    if (!exId) {
      if (nomExo) inconnus.add(nomExo);
      seriesIgnorees++;
      continue;
    }
    const ex = exerciseById(exId);
    let kg = nombre(champ(r, 'kg'));
    const lbs = nombre(champ(r, 'lbs'));
    if (!Number.isFinite(kg) && Number.isFinite(lbs)) kg = lbs * LB;
    if (Number.isFinite(kg) && /lb/.test(String(champ(r, 'unite')).toLowerCase())) kg *= LB;
    if (sansUnite && enLivres) kg *= LB;
    let reps = nombre(champ(r, 'reps'));
    const sec = nombre(champ(r, 'sec'));
    if (ex.unit === 'sec') reps = Number.isFinite(sec) && sec > 0 ? sec : reps;
    if (!(reps > 0)) {
      seriesIgnorees++;
      continue;
    }
    const nomSeance = String(champ(r, 'seance')).trim();
    const cle = `${debut}|${nomSeance}`;
    let s = parSeance.get(cle);
    if (!s) {
      const fin = lireDate(champ(r, 'fin'));
      const duree = lireDuree(champ(r, 'duree'));
      s = {
        startedAt: debut,
        endedAt:
          Number.isFinite(fin) && fin > debut
            ? fin
            : debut + (Number.isFinite(duree) && duree > 0 ? duree : 60) * 60000,
        name: nomSeance,
        ordre: [],
        exos: new Map(),
      };
      parSeance.set(cle, s);
    }
    if (!s.exos.has(exId)) {
      s.exos.set(exId, []);
      s.ordre.push(exId);
    }
    const rpe = nombre(champ(r, 'rpe'));
    s.exos.get(exId).push({
      kg: Number.isFinite(kg) && kg > 0 ? Math.round(kg * 10) / 10 : null,
      reps: Math.round(reps),
      done: true,
      ...(rpe >= 1 && rpe <= 10 ? { rpe } : {}),
    });
  }
  const seances = [];
  for (const s of parSeance.values()) {
    const brut = {
      id: `imp-${format}-${s.startedAt}`,
      name: s.name,
      startedAt: s.startedAt,
      endedAt: s.endedAt,
      exercises: s.ordre.map((exId) => ({ exId, sets: s.exos.get(exId) })),
    };
    const propre = cleanSession(brut);
    if (propre && propre.endedAt && propre.exercises.some((x) => x.sets.length))
      seances.push(propre);
  }
  seances.sort((x, y) => x.startedAt - y.startedAt);
  // Rien de lisible (dates d'un autre format) et aucun exercice inconnu à montrer : format non reconnu.
  if (!seances.length && !inconnus.size)
    return { format: null, erreur: 'format', seances: [], inconnus: [] };
  return {
    format,
    seances,
    lignes: rows.length - 1,
    seriesIgnorees,
    inconnus: [...inconnus],
    tronque,
    sansUnite,
  };
}

/**
 * Séances importées absentes du journal : ni même id, ni une séance commencée à moins de 5 minutes
 * (déjà importée, ou la même faite dans l'app). Doublons de l'import lui-même retirés aussi.
 */
export function nouvellesSeances(log, importees) {
  const debuts = arr(log)
    .filter((s) => s && Number(s.startedAt) > 0)
    .map((s) => Number(s.startedAt))
    .sort((x, y) => x - y);
  const ids = new Set(arr(log).map((s) => s && s.id));
  const proche = (t) => {
    // Recherche dichotomique du début le plus proche.
    let lo = 0;
    let hi = debuts.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (Math.abs(debuts[mid] - t) < ECART_DOUBLON) return true;
      if (debuts[mid] < t) lo = mid + 1;
      else hi = mid - 1;
    }
    return false;
  };
  const out = [];
  for (const s of arr(importees)) {
    if (!s || ids.has(s.id) || proche(s.startedAt)) continue;
    out.push(s);
    ids.add(s.id);
    let i = 0;
    while (i < debuts.length && debuts[i] < s.startedAt) i++;
    debuts.splice(i, 0, s.startedAt);
  }
  return out;
}
