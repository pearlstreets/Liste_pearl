// Bibliothèque d'exercices de la section Muscu. Noms et conseils traduits : menus.muscu.ex.<id>.name / .tip.
// muscle : groupe principal ; also : groupes secondaires ; equip : matériel ; kind : 'poly' (polyarticulaire)
// ou 'iso' (isolation) ; inc : palier de charge en kg ; unit : 'reps' ou 'sec' (exercice tenu) ;
// bw : au poids du corps (la charge saisie est un lest facultatif).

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
];

export const EQUIPS = ['barre', 'halteres', 'machine', 'poulie', 'poids-corps'];

/** Matériel disponible selon le lieu d'entraînement. */
export const PLACES = {
  salle: ['barre', 'halteres', 'machine', 'poulie', 'poids-corps'],
  maison: ['halteres', 'poids-corps'],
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
  E('developpe-couche', 'pectoraux', 'barre', 'poly', 2.5, { also: ['triceps', 'epaules'] }),
  E('developpe-incline-barre', 'pectoraux', 'barre', 'poly', 2.5, { also: ['epaules', 'triceps'] }),
  E('developpe-couche-halteres', 'pectoraux', 'halteres', 'poly', 2, { also: ['triceps', 'epaules'] }),
  E('developpe-incline-halteres', 'pectoraux', 'halteres', 'poly', 2, { also: ['epaules', 'triceps'] }),
  E('developpe-machine', 'pectoraux', 'machine', 'poly', 5, { also: ['triceps'] }),
  E('dips', 'pectoraux', 'poids-corps', 'poly', 2.5, { also: ['triceps', 'epaules'] }),
  E('pompes', 'pectoraux', 'poids-corps', 'poly', 0, { also: ['triceps', 'epaules'] }),
  E('ecarte-halteres', 'pectoraux', 'halteres', 'iso', 1),
  E('ecarte-poulie', 'pectoraux', 'poulie', 'iso', 2.5),
  E('pec-deck', 'pectoraux', 'machine', 'iso', 2.5),
  // Dos
  E('tractions', 'dos', 'poids-corps', 'poly', 2.5, { also: ['biceps'] }),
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
  E('elevations-laterales-poulie', 'epaules', 'poulie', 'iso', 1.25),
  E('oiseau', 'epaules', 'halteres', 'iso', 1, { also: ['dos'] }),
  E('face-pull', 'epaules', 'poulie', 'iso', 2.5, { also: ['dos'] }),
  // Biceps
  E('curl-barre', 'biceps', 'barre', 'iso', 1.25),
  E('curl-halteres', 'biceps', 'halteres', 'iso', 1),
  E('curl-marteau', 'biceps', 'halteres', 'iso', 1),
  E('curl-incline', 'biceps', 'halteres', 'iso', 1),
  E('curl-poulie', 'biceps', 'poulie', 'iso', 1.25),
  E('chin-up', 'biceps', 'poids-corps', 'poly', 2.5, { also: ['dos'] }),
  // Triceps
  E('developpe-serre', 'triceps', 'barre', 'poly', 2.5, { also: ['pectoraux'] }),
  E('barre-front', 'triceps', 'barre', 'iso', 1.25),
  E('extension-poulie', 'triceps', 'poulie', 'iso', 1.25),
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
  E('kickback-poulie', 'fessiers', 'poulie', 'iso', 1.25),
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
];

const BY_ID = new Map(EXERCISES.map((x) => [x.id, x]));
export const exerciseById = (id) => BY_ID.get(id) || null;

/** Exercices faisables avec le matériel du lieu. */
export function exercisesFor(place) {
  const ok = PLACES[place] || PLACES.salle;
  return EXERCISES.filter((x) => ok.includes(x.equip));
}

/** Remplaçants d'un exercice : même muscle principal, faisables au lieu donné, le même type d'abord. */
export function alternativesOf(id, place) {
  const ex = exerciseById(id);
  if (!ex) return [];
  return exercisesFor(place)
    .filter((x) => x.muscle === ex.muscle && x.id !== id)
    .sort((a, b) => (a.kind === ex.kind ? 0 : 1) - (b.kind === ex.kind ? 0 : 1));
}
