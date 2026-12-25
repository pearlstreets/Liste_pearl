// Bibliothèque d'exercices de la section Muscu. Noms et conseils traduits : menus.muscu.ex.<id>.name / .tip.
// muscle : groupe principal ; also : groupes secondaires ; equip : matériel ; kind : 'poly' (polyarticulaire)
// ou 'iso' (isolation) ; inc : palier de charge en kg ; unit : 'reps' ou 'sec' (exercice tenu) ;
// bw : au poids du corps (la charge saisie est un lest facultatif).
import { BIBLIO } from './muscuBiblio';
import { CARDIO } from './muscuCardio';

export const MUSCLES = [
  'pectoraux',
  'dos',
  'epaules',
  'biceps',
  'triceps',
  'quadriceps',
  'ischios',
  'fessiers',
  'mollets',
  'abdos',
  // Ajoutés le 11/12/2026 (muscles prioritaires du corps cliquable) :
  'avant-bras',
  'trapezes',
  'lombaires',
  'adducteurs',
  'obliques',
];

export const EQUIPS = [
  'barre',
  'halteres',
  'machine',
  'poulie',
  'poids-corps',
  'kettlebell',
  'elastique',
  'sac',
  'corde',
];

/** Matériel par défaut d'un lieu (sans inventaire). L'inventaire précis de la maison : muscuSetup.ownedAt. */
// Salle : tout sauf les élastiques (matériel personnel, jamais proposé en salle sans être coché).
export const PLACES = {
  // 'salle' : accessoires de salle (anneaux, sangles, ballon, caisse...) de la bibliothèque étendue.
  salle: [...EQUIPS.filter((x) => x !== 'elastique'), 'traction', 'banc', 'salle'],
  maison: ['halteres', 'poids-corps', 'banc'],
  'poids-corps': ['poids-corps'],
};
export const PLACE_LIST = Object.keys(PLACES);

const E = (id, muscle, equip, kind, inc, extra = {}) => ({
  id,
  muscle,
  equip,
  kind,
  inc,
  unit: 'reps',
  bw: equip === 'poids-corps',
  also: [],
  ...extra,
});

export const EXERCISES = [
  // Pectoraux
  E('developpe-couche', 'pectoraux', 'barre', 'poly', 2.5, {
    also: ['triceps', 'epaules'],
    needs: ['banc'],
  }),
  E('developpe-incline-barre', 'pectoraux', 'barre', 'poly', 2.5, {
    also: ['epaules', 'triceps'],
    needs: ['banc'],
  }),
  E('developpe-couche-halteres', 'pectoraux', 'halteres', 'poly', 2, {
    also: ['triceps', 'epaules'],
    needs: ['banc'],
  }),
  E('developpe-incline-halteres', 'pectoraux', 'halteres', 'poly', 2, {
    also: ['epaules', 'triceps'],
    needs: ['banc'],
  }),
  E('developpe-machine', 'pectoraux', 'machine', 'poly', 5, { also: ['triceps'] }),
  E('dips', 'pectoraux', 'poids-corps', 'poly', 2.5, { also: ['triceps', 'epaules'] }),
  E('pompes', 'pectoraux', 'poids-corps', 'poly', 0, { also: ['triceps', 'epaules'] }),
  E('ecarte-halteres', 'pectoraux', 'halteres', 'iso', 1),
  E('ecarte-poulie', 'pectoraux', 'poulie', 'iso', 2.5),
  E('pec-deck', 'pectoraux', 'machine', 'iso', 2.5),
  // Dos
  E('tractions', 'dos', 'poids-corps', 'poly', 2.5, { also: ['biceps'], needs: ['traction'] }),
  E('tirage-vertical', 'dos', 'poulie', 'poly', 2.5, { also: ['biceps'] }),
  E('rowing-barre', 'dos', 'barre', 'poly', 2.5, { also: ['biceps'] }),
  E('rowing-haltere', 'dos', 'halteres', 'poly', 2, { also: ['biceps'] }),
  E('tirage-horizontal', 'dos', 'poulie', 'poly', 2.5, { also: ['biceps'] }),
  E('rowing-inverse', 'dos', 'poids-corps', 'poly', 0, { also: ['biceps'] }),
  E('souleve-de-terre', 'dos', 'barre', 'poly', 5, { also: ['ischios', 'fessiers'] }),
  E('pullover-poulie', 'dos', 'poulie', 'iso', 2.5),
  E('pullover-haltere', 'dos', 'halteres', 'iso', 2, { also: ['pectoraux'] }),
  // Épaules
  E('developpe-militaire', 'epaules', 'barre', 'poly', 2.5, { also: ['triceps'] }),
  E('developpe-halteres-assis', 'epaules', 'halteres', 'poly', 2, { also: ['triceps'] }),
  E('pompes-pike', 'epaules', 'poids-corps', 'poly', 0, { also: ['triceps'] }),
  E('elevations-laterales', 'epaules', 'halteres', 'iso', 1),
  E('elevations-laterales-poulie', 'epaules', 'poulie', 'iso', 2.5),
  E('oiseau', 'epaules', 'halteres', 'iso', 1, { also: ['dos'] }),
  E('face-pull', 'epaules', 'poulie', 'iso', 2.5, { also: ['dos'] }),
  // Biceps
  E('curl-barre', 'biceps', 'barre', 'iso', 2.5),
  E('curl-halteres', 'biceps', 'halteres', 'iso', 1),
  E('curl-marteau', 'biceps', 'halteres', 'iso', 1),
  E('curl-incline', 'biceps', 'halteres', 'iso', 1),
  E('curl-poulie', 'biceps', 'poulie', 'iso', 2.5),
  E('chin-up', 'biceps', 'poids-corps', 'poly', 2.5, { also: ['dos'], needs: ['traction'] }),
  // Triceps
  E('developpe-serre', 'triceps', 'barre', 'poly', 2.5, { also: ['pectoraux'] }),
  E('barre-front', 'triceps', 'barre', 'iso', 2.5),
  E('extension-poulie', 'triceps', 'poulie', 'iso', 2.5),
  E('extension-nuque-haltere', 'triceps', 'halteres', 'iso', 1),
  E('pompes-diamant', 'triceps', 'poids-corps', 'poly', 0, { also: ['pectoraux'] }),
  E('dips-banc', 'triceps', 'poids-corps', 'iso', 0),
  // Quadriceps
  E('squat', 'quadriceps', 'barre', 'poly', 2.5, { also: ['fessiers', 'ischios'] }),
  E('presse', 'quadriceps', 'machine', 'poly', 5, { also: ['fessiers'] }),
  E('goblet-squat', 'quadriceps', 'halteres', 'poly', 2, { also: ['fessiers'] }),
  E('fentes-halteres', 'quadriceps', 'halteres', 'poly', 2, { also: ['fessiers'] }),
  E('squat-bulgare', 'quadriceps', 'halteres', 'poly', 2, { also: ['fessiers'] }),
  E('leg-extension', 'quadriceps', 'machine', 'iso', 2.5),
  E('squat-poids-corps', 'quadriceps', 'poids-corps', 'poly', 0, { also: ['fessiers'] }),
  E('fentes-poids-corps', 'quadriceps', 'poids-corps', 'poly', 0, { also: ['fessiers'] }),
  // Ischios
  E('souleve-roumain', 'ischios', 'barre', 'poly', 2.5, { also: ['fessiers', 'dos'] }),
  E('souleve-roumain-halteres', 'ischios', 'halteres', 'poly', 2, { also: ['fessiers'] }),
  E('leg-curl', 'ischios', 'machine', 'iso', 2.5),
  E('pont-une-jambe', 'ischios', 'poids-corps', 'iso', 0, { also: ['fessiers'] }),
  // Fessiers
  E('hip-thrust', 'fessiers', 'barre', 'poly', 5, { also: ['ischios'] }),
  E('hip-thrust-haltere', 'fessiers', 'halteres', 'poly', 2, { also: ['ischios'] }),
  E('pont-fessier', 'fessiers', 'poids-corps', 'iso', 0, { also: ['ischios'] }),
  E('abduction-machine', 'fessiers', 'machine', 'iso', 2.5),
  E('kickback-poulie', 'fessiers', 'poulie', 'iso', 2.5),
  // Mollets
  E('mollets-debout', 'mollets', 'machine', 'iso', 5),
  E('mollets-assis', 'mollets', 'machine', 'iso', 2.5),
  E('mollets-halteres', 'mollets', 'halteres', 'iso', 2),
  E('mollets-poids-corps', 'mollets', 'poids-corps', 'iso', 0),
  // Abdos
  E('gainage', 'abdos', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('crunch', 'abdos', 'poids-corps', 'iso', 0),
  E('releve-jambes', 'abdos', 'poids-corps', 'iso', 0),
  E('roue-abdos', 'abdos', 'poids-corps', 'iso', 0),
  E('crunch-poulie', 'abdos', 'poulie', 'iso', 2.5),
  // Élastiques, kettlebell, barre de traction, sac de frappe et corde (matériel de la maison)
  E('developpe-elastique', 'pectoraux', 'elastique', 'poly', 0, { also: ['triceps'] }),
  E('tirage-elastique', 'dos', 'elastique', 'poly', 0, { also: ['biceps'] }),
  E('elevations-elastique', 'epaules', 'elastique', 'iso', 0),
  E('curl-elastique', 'biceps', 'elastique', 'iso', 0),
  E('extension-elastique', 'triceps', 'elastique', 'iso', 0),
  E('squat-elastique', 'quadriceps', 'elastique', 'poly', 0, { also: ['fessiers'] }),
  E('swing-kettlebell', 'fessiers', 'kettlebell', 'poly', 4, { also: ['ischios', 'dos'] }),
  E('goblet-kettlebell', 'quadriceps', 'kettlebell', 'poly', 4, { also: ['fessiers'] }),
  E('rowing-kettlebell', 'dos', 'kettlebell', 'poly', 4, { also: ['biceps'] }),
  E('developpe-kettlebell', 'epaules', 'kettlebell', 'poly', 4, { also: ['triceps'] }),
  E('releve-jambes-suspendu', 'abdos', 'poids-corps', 'iso', 0, { needs: ['traction'] }),
  E('boxe-sac', 'cardio', 'sac', 'iso', 0, { unit: 'sec', also: ['epaules'] }),
  E('corde-a-sauter', 'cardio', 'corde', 'iso', 0, { unit: 'sec', also: ['mollets'] }),
  E('burpees', 'cardio', 'poids-corps', 'poly', 0, { also: ['quadriceps', 'pectoraux'] }),
  // Yoga : postures tenues, au poids du corps. Jamais tirées dans une séance de musculation (horsForce).
  E('yoga-chien-tete-en-bas', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-cobra', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-chat-vache', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-enfant', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-guerrier', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-arbre', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-triangle', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-chaise', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-fente-basse', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-bateau', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-pince-assise', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  E('yoga-savasana', 'yoga', 'poids-corps', 'iso', 0, { unit: 'sec' }),
  // Avant-bras, trapèzes, lombaires, adducteurs et obliques (sans animation 3D : affichage de repli).
  E('curl-poignets-halteres', 'avant-bras', 'halteres', 'iso', 1),
  E('marche-fermier', 'avant-bras', 'halteres', 'iso', 2, { unit: 'sec', also: ['trapezes'] }),
  E('suspension-barre', 'avant-bras', 'poids-corps', 'iso', 0, {
    unit: 'sec',
    also: ['dos'],
    needs: ['traction'],
  }),
  E('shrug-halteres', 'trapezes', 'halteres', 'iso', 2),
  E('shrug-barre', 'trapezes', 'barre', 'iso', 2.5),
  E('elevations-y-allonge', 'trapezes', 'poids-corps', 'iso', 0, { also: ['epaules'] }),
  E('extension-lombaire', 'lombaires', 'poids-corps', 'iso', 0, { also: ['fessiers'] }),
  E('good-morning', 'lombaires', 'barre', 'poly', 2.5, { also: ['ischios', 'fessiers'] }),
  E('extension-banc-45', 'lombaires', 'machine', 'iso', 2.5, { also: ['fessiers', 'ischios'] }),
  E('adduction-machine', 'adducteurs', 'machine', 'iso', 2.5),
  E('squat-sumo-haltere', 'adducteurs', 'halteres', 'poly', 2, {
    also: ['quadriceps', 'fessiers'],
  }),
  E('adduction-allonge', 'adducteurs', 'poids-corps', 'iso', 0),
  E('gainage-lateral', 'obliques', 'poids-corps', 'iso', 0, { unit: 'sec', also: ['abdos'] }),
  E('rotation-russe', 'obliques', 'poids-corps', 'iso', 0, { also: ['abdos'] }),
  E('bucheron-poulie', 'obliques', 'poulie', 'iso', 2.5, { also: ['abdos'] }),
  // Variantes de progression au poids du corps (muscuProgression.VARIANT_CHAINS) : jamais choisies seules à la
  // création d'un programme (variantOnly), proposées quand la variante d'avant est maîtrisée.
  E('pompes-genoux', 'pectoraux', 'poids-corps', 'poly', 0, {
    also: ['triceps', 'epaules'],
    variantOnly: true,
  }),
  E('pompes-declinees', 'pectoraux', 'poids-corps', 'poly', 0, {
    also: ['epaules', 'triceps'],
    variantOnly: true,
  }),
  E('pompes-archer', 'pectoraux', 'poids-corps', 'poly', 0, {
    also: ['triceps', 'epaules'],
    variantOnly: true,
  }),
  E('dips-banc-tendu', 'triceps', 'poids-corps', 'iso', 0, { variantOnly: true }),
  E('squat-bulgare-poids-corps', 'quadriceps', 'poids-corps', 'poly', 0, {
    also: ['fessiers'],
    variantOnly: true,
  }),
  E('pistol-assiste', 'quadriceps', 'poids-corps', 'poly', 0, {
    also: ['fessiers'],
    variantOnly: true,
  }),
  E('gainage-dynamique', 'abdos', 'poids-corps', 'iso', 0, {
    unit: 'sec',
    also: ['obliques'],
    variantOnly: true,
  }),
  E('tractions-elastique', 'dos', 'elastique', 'poly', 0, {
    also: ['biceps'],
    needs: ['traction'],
    variantOnly: true,
  }),
  E('tractions-negatives', 'dos', 'poids-corps', 'poly', 0, {
    also: ['biceps'],
    needs: ['traction'],
    variantOnly: true,
  }),
  E('pompes-pike-surelevees', 'epaules', 'poids-corps', 'poly', 0, {
    also: ['triceps'],
    variantOnly: true,
  }),
  E('mollets-une-jambe', 'mollets', 'poids-corps', 'iso', 0, { variantOnly: true }),
  // Bibliothèque étendue, après les classiques : jamais choisie d'office (variantOnly).
  ...[...BIBLIO, ...CARDIO].map(([id, muscle, equip, kind, inc, extra]) =>
    E(id, muscle, equip, kind, inc, { ...extra, biblio: true, variantOnly: true })
  ),
];

/** Cardio et yoga : à part des muscles travaillés (ni volume, ni score, ni progression de charge). */
export const horsForce = (ex) => !!ex && (ex.muscle === 'cardio' || ex.muscle === 'yoga');

/**
 * Réglages d'un exercice tenu ajouté à la main : les siens (cardio : reglage [séries, min, max, repos]) ; une
 * posture de yoga s'enchaîne presque sans repos.
 */
export function reglagesTenu(ex) {
  if (ex && Array.isArray(ex.reglage)) {
    const [sets, repsMin, repsMax, rest] = ex.reglage;
    return { sets, repsMin, repsMax, rest };
  }
  return ex && ex.muscle === 'yoga'
    ? { sets: 2, repsMin: 30, repsMax: 45, rest: 15 }
    : { sets: 3, repsMin: 30, repsMax: 60, rest: 60 };
}

const BY_ID = new Map(EXERCISES.map((x) => [x.id, x]));

/* ------------------------------------- exercices créés par la personne ------------------------------------- */

// Exercices personnels (« Créer un exercice ») : identifiant « perso-… », enregistrés depuis la fiche Muscu
// (setCustomExercises). Tant qu'ils ne sont pas encore enregistrés (lecture du programme ou du journal avant la
// fiche), un exercice « perso-… » est rendu par une fiche provisoire : il n'est jamais retiré du programme ni du
// journal (aucune donnée perdue).
export const CUSTOM_PREFIX = 'perso-';
export const CUSTOM_UNITS = ['kg', 'reps', 'sec'];
export const CUSTOM_MAX = 60;
const CUSTOM = new Map();
let customList = [];
export const isCustomId = (id) => typeof id === 'string' && id.startsWith(CUSTOM_PREFIX) && id.length > 6;
const HEAVY = ['pectoraux', 'dos', 'quadriceps', 'ischios', 'fessiers'];

/** Exercice personnel assaini ({ id, name, muscle, equip, unit }), ou null. */
export function cleanCustomExercise(v) {
  if (!v || typeof v !== 'object' || !isCustomId(v.id)) return null;
  const name = typeof v.name === 'string' ? v.name.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  if (!name) return null;
  return {
    id: v.id.slice(0, 40),
    name,
    muscle: MUSCLES.includes(v.muscle) || v.muscle === 'yoga' ? v.muscle : 'abdos',
    equip: EQUIPS.includes(v.equip) ? v.equip : 'poids-corps',
    unit: CUSTOM_UNITS.includes(v.unit) ? v.unit : 'reps',
  };
}

/** Liste d'exercices personnels assainie (doublons d'identifiant retirés, CUSTOM_MAX au plus). */
export function cleanCustomExercises(list) {
  const out = [];
  const seen = new Set();
  for (const x of Array.isArray(list) ? list : []) {
    const c = cleanCustomExercise(x);
    if (c && !seen.has(c.id)) {
      seen.add(c.id);
      out.push(c);
    }
  }
  return out.slice(0, CUSTOM_MAX);
}

/** Exercice de la bibliothèque bâti d'après un exercice personnel. */
function fromCustom(c) {
  const kg = c.unit === 'kg';
  return {
    id: c.id,
    muscle: c.muscle,
    equip: c.equip,
    kind: kg && HEAVY.includes(c.muscle) ? 'poly' : 'iso',
    inc: kg ? (c.equip === 'barre' ? 2.5 : 1) : 0,
    unit: c.unit === 'sec' ? 'sec' : 'reps',
    bw: !kg,
    also: [],
    custom: true,
    name: c.name,
  };
}

/** Enregistre les exercices personnels de la personne affichée (remplace la liste d'avant). Jamais d'exception. */
export function setCustomExercises(list) {
  CUSTOM.clear();
  customList = cleanCustomExercises(list).map(fromCustom);
  for (const x of customList) CUSTOM.set(x.id, x);
  return customList;
}

/** Exercices personnels enregistrés (forme bibliothèque). */
export const customExercises = () => customList;

/** Bibliothèque complète : exercices fournis puis exercices personnels. */
export const allExercises = () => (customList.length ? [...EXERCISES, ...customList] : EXERCISES);

// Fiche provisoire d'un exercice personnel pas encore enregistré (bornes larges : rien n'est rogné).
const placeholder = (id) => ({
  id,
  muscle: 'abdos',
  equip: 'poids-corps',
  kind: 'iso',
  inc: 0,
  unit: 'reps',
  bw: true,
  also: [],
  custom: true,
  placeholder: true,
  name: '',
});

export const exerciseById = (id) =>
  BY_ID.get(id) || CUSTOM.get(id) || (isCustomId(id) ? placeholder(id) : null);

// Matériel : un nom de lieu (PLACES) ou un Set de codes (muscuSetup.ownedAt, inventaire précis).
const ownedOf = (place) => (place instanceof Set ? place : new Set(PLACES[place] || PLACES.salle));
const canDoEx = (x, owned) => owned.has(x.equip) && (x.needs || []).every((n) => owned.has(n));

/** Exercices faisables avec le matériel (nom de lieu ou Set de codes). */
export function exercisesFor(place) {
  const owned = ownedOf(place);
  return allExercises().filter((x) => canDoEx(x, owned));
}

/** Remplaçants d'un exercice : même muscle principal, faisables avec ce matériel, le même type d'abord. */
export function alternativesOf(id, place) {
  const ex = exerciseById(id);
  if (!ex) return [];
  return exercisesFor(place)
    .filter((x) => x.muscle === ex.muscle && x.id !== id)
    .sort((a, b) => (a.kind === ex.kind ? 0 : 1) - (b.kind === ex.kind ? 0 : 1));
}

/** Code du matériel montré : le lieu (piscine, extérieur, vélo...) quand il est précisé, sinon le matériel. */
export const materielAffiche = (ex) => ex.lieu || ex.equip;

/**
 * Exercices proches, du plus au moins ressemblant : même muscle principal, faisables avec ce matériel ; compte
 * les muscles aidants en commun, puis le type, puis l'unité. À égalité, les classiques d'abord.
 */
export function similairesA(id, place, max = 6) {
  const ex = exerciseById(id);
  if (!ex) return [];
  const aide = new Set(ex.also || []);
  const note = (x) =>
    (x.also || []).filter((m) => aide.has(m)).length * 2 +
    (x.kind === ex.kind ? 2 : 0) +
    (x.unit === ex.unit ? 1 : 0) -
    (x.biblio ? 0.5 : 0);
  return exercisesFor(place)
    .filter((x) => x.muscle === ex.muscle && x.id !== id)
    .map((x) => [note(x), x])
    .sort((a, b) => b[0] - a[0])
    .slice(0, max)
    .map((x) => x[1]);
}

/** Icône d'un exercice sans image : posture, cœur ou haltère. */
export const iconeExercice = (ex) =>
  ex && ex.muscle === 'yoga' ? 'body-outline' : ex && ex.muscle === 'cardio' ? 'heart-outline' : 'barbell-outline';
