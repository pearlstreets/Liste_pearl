// Barres « Demander » (recettes et Muscu) : moteur local SANS IA. Comprend une phrase courte en français et en
// anglais (et, via les libellés déjà traduits de l'application, les mots simples des 13 langues) et produit une
// intention, puis, côté Muscu, la réponse sous forme d'actions. Pur : aucun React, aucun stockage, aucun réseau.
//
// Les recettes sont cherchées dans le catalogue par lib/menus/demanderRecettes.js ; rien n'est inventé ici.
import { norm } from './util';
import {
  EXERCISES,
  MUSCLES,
  EQUIPS,
  exerciseById,
  horsForce,
  reglagesTenu,
} from './muscuExercises';

/* ------------------------------------------------ constantes ------------------------------------------------ */

export const TAGS_RECETTES = [
  'vegetarien',
  'vegan',
  'sans-gluten',
  'sans-lactose',
  'sans-porc',
  'halal-possible',
  'casher-possible',
  'sans-fruits-a-coque',
  'sans-cuisson',
  'four',
  'rapide',
  'batch',
  'economique',
  'leger',
  'enfants',
  'hiver',
  'printemps',
  'ete',
  'automne',
];
const GROUPES = [
  'petit-dejeuner',
  'pains',
  'entrees',
  'soupes',
  'salades',
  'viandes',
  'poissons',
  'vegetarien',
  'pates-riz',
  'tartes-pizzas',
  'accompagnements',
  'desserts',
  'gateaux',
  'fruits',
  'boissons',
];
const MOMENTS = ['matin', 'midi', 'soir'];
export const MINUTES_RAPIDE = 20;
export const PROTEINE_MIN = 25;
const PLENTY_VEG = 150; // même valeur que PLENTY_VEG de healthy.js (légumes par portion)

// Mots d'intention rangés par clé : la traduction des autres langues vient de demander.mots.<clé> (« a|b|c »).
export const CLES_MOTS = [
  'ajouter',
  'remplacer',
  'frigo',
  'seance',
  'douleur',
  'sansMateriel',
  'maison',
  'salle',
  'rapide',
  'leger',
  'economique',
  'proteine',
  'demain',
  'aujourdhui',
  'genou',
  'epaule',
  'dos',
  'poignet',
  'coude',
  'cheville',
  'minute',
  'halteres',
  'traction',
  'elastique',
];

/* ------------------------------------------- vocabulaire intégré ------------------------------------------- */
// Français et anglais, sans accents ni majuscules ; les autres langues arrivent par construireLexique.

const MOTS = {
  ajouter: [
    'ajoute',
    'ajouter',
    'rajoute',
    'rajouter',
    'mets',
    'mettre',
    'planifie',
    'add',
    'put',
    'insert',
  ],
  remplacer: [
    'remplace',
    'remplacer',
    'change',
    'changer',
    'echange',
    'echanger',
    'substitue',
    'swap',
    'replace',
    'a la place',
  ],
  frigo: [
    'avec ce que j ai',
    'ce que j ai',
    'ce qu il me reste',
    'il me reste',
    'frigo',
    'refrigerateur',
    'placard',
    'anti gaspi',
    'gaspi',
    'fridge',
    'leftover',
    'what i have',
    'with what i have',
  ],
  seance: ['seance', 'entrainement', 'workout', 'training', 'routine', 'session'],
  douleur: [
    'mal',
    'douleur',
    'douloureux',
    'blessure',
    'blesse',
    'gene',
    'fragile',
    'tendinite',
    'pain',
    'hurt',
    'injury',
    'injured',
    'sore',
    'ache',
  ],
  sansMateriel: [
    'sans materiel',
    'sans equipement',
    'sans rien',
    'poids du corps',
    'poids de corps',
    'a mains nues',
    'calisthenie',
    'no equipment',
    'bodyweight',
    'body weight',
  ],
  maison: ['maison', 'domicile', 'chez moi', 'home'],
  salle: ['salle de sport', 'salle', 'gym', 'fitness'],
  rapide: ['rapide', 'vite', 'express', 'quick', 'fast'],
  leger: ['leger', 'legere', 'light', 'pas lourd'],
  economique: ['economique', 'pas cher', 'petit budget', 'budget', 'cheap', 'moins cher'],
  proteine: ['proteine', 'proteines', 'riche en proteines', 'high protein', 'protein'],
  demain: ['demain', 'tomorrow'],
  aujourdhui: ['aujourd hui', 'today'],
  genou: ['genou', 'genoux', 'knee'],
  epaule: ['epaule', 'epaules', 'shoulder'],
  dos: ['dos', 'lombaire', 'lombaires', 'bas du dos', 'back', 'lower back'],
  poignet: ['poignet', 'poignets', 'wrist'],
  coude: ['coude', 'coudes', 'elbow'],
  cheville: ['cheville', 'chevilles', 'ankle'],
  minute: ['min', 'mn', 'minute', 'minutes'],
  halteres: ['haltere', 'dumbbell', 'dumbbells'],
  traction: ['barre de traction', 'barre traction', 'pull up bar', 'pullup bar'],
  elastique: ['elastique', 'bande elastique', 'resistance band', 'band'],
};

// Mots d'intention propres aux recettes qui ne se rangent pas dans les clés ci-dessus (français et anglais seulement).
const EXTRAS_RECETTES = {
  saison: ['de saison', 'saison', 'seasonal', 'in season'],
  equilibre: ['equilibre', 'equilibree', 'balanced'],
  legumes: ['plein de legumes', 'beaucoup de legumes', 'riche en legumes', 'lots of vegetables'],
  enfants: ['enfant', 'enfants', 'kid', 'kids', 'children'],
  halal: ['halal'],
  casher: ['casher', 'kasher', 'kosher'],
};

const TAGS_BUILTIN = {
  vegetarien: ['vegetarien', 'vegetarienne', 'vege', 'sans viande', 'vegetarian'],
  vegan: ['vegan', 'vegetalien', 'vegetalienne'],
  'sans-gluten': ['sans gluten', 'gluten free'],
  'sans-lactose': ['sans lactose', 'lactose free'],
  'sans-porc': ['sans porc', 'no pork'],
  'halal-possible': ['halal'],
  'casher-possible': ['casher', 'kasher', 'kosher'],
  'sans-fruits-a-coque': ['sans fruits a coque', 'sans noix', 'nut free'],
  'sans-cuisson': ['sans cuisson', 'no cook', 'no cooking'],
  four: ['au four', 'oven'],
  batch: ['batch', 'a l avance', 'batch cooking'],
  enfants: ['enfant', 'enfants', 'kid', 'kids'],
  hiver: ['hiver', 'winter'],
  printemps: ['printemps', 'spring'],
  ete: ['ete', 'summer'],
  automne: ['automne', 'autumn', 'fall'],
};

const GROUPES_BUILTIN = {
  pains: ['pain', 'brioche', 'bread'],
  entrees: ['entree', 'aperitif', 'apero', 'starter'],
  soupes: ['soupe', 'veloute', 'potage', 'soup'],
  salades: ['salade', 'salad'],
  viandes: ['viande', 'meat'],
  poissons: ['poisson', 'fruits de mer', 'fish', 'seafood'],
  'tartes-pizzas': ['pizza', 'tarte', 'quiche', 'sandwich'],
  accompagnements: ['accompagnement', 'side dish'],
  desserts: ['dessert', 'sucre'],
  gateaux: ['gateau', 'patisserie', 'cake', 'pastry'],
  boissons: ['boisson', 'smoothie', 'jus', 'drink', 'beverage'],
  'petit-dejeuner': ['petit dejeuner', 'petit dej', 'breakfast', 'brunch'],
  fruits: ['fruit', 'fruits', 'fruity'],
};

const CUISINES_BUILTIN = {
  asie: [
    'asiatique',
    'asie',
    'chinois',
    'chinoise',
    'japonais',
    'japonaise',
    'thai',
    'thailandais',
    'thailandaise',
    'vietnamien',
    'vietnamienne',
    'coreen',
    'coreenne',
    'asian',
  ],
  inde: ['indien', 'indienne', 'inde', 'indian'],
  'maghreb-orient': [
    'maghrebin',
    'marocain',
    'marocaine',
    'tunisien',
    'tunisienne',
    'algerien',
    'algerienne',
    'libanais',
    'libanaise',
    'oriental',
    'orientale',
    'turc',
    'turque',
  ],
  italie: ['italien', 'italienne', 'italie', 'italian'],
  'espagne-portugal': ['espagnol', 'espagnole', 'portugais', 'portugaise', 'spanish', 'portuguese'],
  grece: ['grec', 'grecque', 'grece', 'greek'],
  france: ['francais', 'francaise', 'french'],
  ameriques: [
    'mexicain',
    'mexicaine',
    'americain',
    'americaine',
    'bresilien',
    'bresilienne',
    'tex mex',
    'mexican',
  ],
  afrique: ['africain', 'africaine', 'senegalais', 'senegalaise', 'african'],
};

const JOURS_BUILTIN = {
  0: ['lundi', 'monday'],
  1: ['mardi', 'tuesday'],
  2: ['mercredi', 'wednesday'],
  3: ['jeudi', 'thursday'],
  4: ['vendredi', 'friday'],
  5: ['samedi', 'saturday'],
  6: ['dimanche', 'sunday'],
};
const MOMENTS_BUILTIN = {
  matin: ['petit dejeuner', 'petit dej', 'breakfast', 'matin', 'morning'],
  midi: ['dejeuner', 'midi', 'lunch'],
  soir: ['diner', 'soir', 'souper', 'dinner', 'evening'],
};

const MUSCLES_BUILTIN = {
  pectoraux: ['pec', 'pecs', 'pectoraux', 'poitrine', 'torse', 'chest'],
  dos: ['dos', 'dorsaux', 'grand dorsal', 'back'],
  epaules: ['epaule', 'epaules', 'deltoide', 'shoulder', 'shoulders', 'delt'],
  biceps: ['biceps'],
  triceps: ['triceps'],
  quadriceps: ['quadriceps', 'quad', 'quads'],
  ischios: ['ischio', 'ischios', 'ischio jambier', 'ischio jambiers', 'hamstring', 'hamstrings'],
  fessiers: ['fessier', 'fessiers', 'fesse', 'fesses', 'glute', 'glutes'],
  mollets: ['mollet', 'mollets', 'calf', 'calves'],
  abdos: ['abdo', 'abdos', 'abdominaux', 'ventre', 'sangle abdominale', 'abs'],
  'avant-bras': ['avant bras', 'forearm', 'forearms'],
  trapezes: ['trapeze', 'trapezes', 'trap', 'traps'],
  lombaires: ['lombaire', 'lombaires', 'bas du dos', 'lower back'],
  adducteurs: ['adducteur', 'adducteurs', 'interieur des cuisses', 'inner thigh'],
  obliques: ['oblique', 'obliques', 'taille', 'poignees d amour'],
  yoga: ['yoga'],
};
// Mots qui visent plusieurs muscles.
const GROUPES_MUSCLES = {
  bras: ['biceps', 'triceps', 'avant-bras'],
  arm: ['biceps', 'triceps', 'avant-bras'],
  arms: ['biceps', 'triceps', 'avant-bras'],
  jambe: ['quadriceps', 'ischios', 'fessiers', 'mollets'],
  legs: ['quadriceps', 'ischios', 'fessiers', 'mollets'],
  cuisse: ['quadriceps', 'ischios'],
  thigh: ['quadriceps', 'ischios'],
  'bas du corps': ['quadriceps', 'ischios', 'fessiers', 'mollets'],
  'lower body': ['quadriceps', 'ischios', 'fessiers', 'mollets'],
  'haut du corps': ['pectoraux', 'dos', 'epaules', 'biceps', 'triceps'],
  'upper body': ['pectoraux', 'dos', 'epaules', 'biceps', 'triceps'],
  core: ['abdos', 'obliques', 'lombaires'],
  gainage: ['abdos', 'obliques', 'lombaires'],
  'corps entier': [],
  'tout le corps': [],
  'full body': [],
};

const EQUIP_BUILTIN = {
  barre: ['barre', 'barbell', 'barre olympique'],
  kettlebell: ['kettlebell', 'kettle bell', 'kettle'],
  machine: ['machine', 'appareil'],
  poulie: ['poulie', 'cable'],
  banc: ['banc', 'bench'],
  corde: ['corde a sauter', 'jump rope', 'skipping rope'],
  sac: ['sac de frappe', 'punching bag'],
};

// Zones qui font mal : exercices à éviter (sinon variantes sans charge sur la zone). Prudence : liste raisonnée,
// pas un avis médical (la réponse le rappelle).
export const ZONES_DOULEUR = {
  genou: [
    'squat',
    'presse',
    'goblet-squat',
    'fentes-halteres',
    'squat-bulgare',
    'leg-extension',
    'squat-poids-corps',
    'fentes-poids-corps',
    'squat-elastique',
    'goblet-kettlebell',
    'squat-sumo-haltere',
    'burpees',
    'corde-a-sauter',
    'yoga-chaise',
    'yoga-fente-basse',
    'yoga-guerrier',
    'yoga-enfant',
  ],
  epaule: [
    'developpe-couche',
    'developpe-incline-barre',
    'developpe-couche-halteres',
    'developpe-incline-halteres',
    'developpe-machine',
    'dips',
    'pompes',
    'pompes-pike',
    'developpe-militaire',
    'developpe-halteres-assis',
    'developpe-kettlebell',
    'developpe-elastique',
    'elevations-laterales',
    'elevations-laterales-poulie',
    'elevations-elastique',
    'pullover-poulie',
    'pullover-haltere',
    'boxe-sac',
    'burpees',
    'yoga-chien-tete-en-bas',
  ],
  dos: [
    'souleve-de-terre',
    'souleve-roumain',
    'souleve-roumain-halteres',
    'good-morning',
    'rowing-barre',
    'extension-lombaire',
    'extension-banc-45',
    'swing-kettlebell',
    'squat',
    'burpees',
    'rowing-kettlebell',
    'yoga-cobra',
    'yoga-bateau',
    'yoga-pince-assise',
  ],
  poignet: [
    'pompes',
    'pompes-pike',
    'pompes-diamant',
    'curl-poignets-halteres',
    'marche-fermier',
    'suspension-barre',
    'roue-abdos',
    'burpees',
    'curl-barre',
    'developpe-couche',
    'yoga-chien-tete-en-bas',
    'yoga-cobra',
    'yoga-chat-vache',
  ],
  coude: [
    'dips',
    'dips-banc',
    'barre-front',
    'extension-poulie',
    'extension-nuque-haltere',
    'extension-elastique',
    'pompes-diamant',
    'curl-barre',
    'chin-up',
    'tractions',
    'developpe-serre',
  ],
  cheville: [
    'corde-a-sauter',
    'burpees',
    'mollets-debout',
    'mollets-assis',
    'mollets-halteres',
    'mollets-poids-corps',
    'fentes-halteres',
    'fentes-poids-corps',
    'squat-bulgare',
    'yoga-arbre',
  ],
};
const ZONES = Object.keys(ZONES_DOULEUR);

// Mots vides (français et anglais) : ils ne deviennent jamais des mots-clés de recherche.
const VIDES = new Set(
  (
    'je tu il elle on nous vous ils me moi mon ma mes ton ta tes le la les l un une des de du d en au aux a et ou ' +
    'pour par sur dans avec sans ce cet cette ces que qui quoi quel quelle ai as avons avez ont suis es est sont ' +
    'veux voudrais voudrai peux pourrais aimerais donne donner montre montrer propose proposer trouve trouver ' +
    'cherche chercher fais faire idee recette plat repas manger cuisiner preparer svp stp merci s il te plait ' +
    'plus moins tres bien tout tous toute pas ne n y t j m c qu nouveau nouvelle autre ' +
    'i want to show give find the an of for with without some any my and or in on please recipe meal meals idea ' +
    'dish what can make cook me us it is are do does how why which should would like need get let lets ' +
    'jour semaine'
  ).split(' ')
);

/* --------------------------------------------- aides de texte --------------------------------------------- */

const sing = (w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);
// Terme ou phrase : sans accents, au singulier mot à mot.
const normTerme = (s) => norm(s).split(' ').filter(Boolean).map(sing).join(' ');
const NON_LATIN = /[^\u0000-ɏ]/; // japonais, chinois, thaï : pas d'espaces, correspondance sans frontières
const arr = (v) => (Array.isArray(v) ? v : []);
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function position(texte, terme) {
  if (!terme) return -1;
  if (NON_LATIN.test(terme)) return texte.indexOf(terme);
  const i = texte.indexOf(` ${terme} `);
  return i < 0 ? -1 : i + 1;
}

/** Construit la table terme -> [{cat,id}] triée du terme le plus long au plus court. */
function compiler(entrees) {
  const par = new Map();
  for (const [cat, id, termes, autre] of entrees) {
    for (const brut of arr(termes)) {
      const terme = normTerme(brut);
      if (terme.length < 2 && !NON_LATIN.test(terme)) continue;
      if (!terme) continue;
      let l = par.get(terme);
      if (!l) par.set(terme, (l = []));
      if (!l.some((x) => x.cat === cat && x.id === id)) l.push(autre ? { cat, id, autre } : { cat, id });
    }
  }
  return [...par.entries()]
    .map(([terme, items]) => ({ terme, items }))
    .sort((a, b) => b.terme.length - a.terme.length || (a.terme < b.terme ? -1 : 1));
}

/** Retire de l'état chaque terme trouvé (remplacé par des espaces, positions conservées). -> trouvés, dans l'ordre. */
function extraire(etat, table) {
  const trouves = [];
  for (const { terme, items } of table) {
    let i = position(etat.texte, terme);
    let garde = 0;
    while (i >= 0 && garde++ < 20) {
      trouves.push({ terme, pos: i, items });
      etat.texte =
        etat.texte.slice(0, i) + ' '.repeat(terme.length) + etat.texte.slice(i + terme.length);
      i = position(etat.texte, terme);
    }
  }
  return trouves.sort((a, b) => a.pos - b.pos);
}

const sansDoublon = (l) => [...new Set(l)];

/* ------------------------------------------------ lexique ------------------------------------------------ */

/**
 * Libellés déjà traduits de l'application (étiquettes, groupes, jours, moments, muscles, matériel, exercices,
 * mots d'intention demander.mots.*). `t` : (clé relative au namespace « menus ») => texte. Ne lève jamais.
 */
export function construireLexique(t) {
  const lire = (k) => {
    try {
      const v = typeof t === 'function' ? t(k) : '';
      return typeof v === 'string' && v && v !== k && v !== `menus.${k}` ? v : '';
    } catch {
      return '';
    }
  };
  const un = (k) => {
    const v = lire(k);
    return v ? [v] : [];
  };
  const lex = {
    tags: {},
    groupes: {},
    jours: {},
    moments: {},
    muscles: {},
    equip: {},
    exos: {},
    mots: {},
  };
  for (const id of TAGS_RECETTES) lex.tags[id] = un(`tags.${id}`);
  for (const id of GROUPES) lex.groupes[id] = un(`group.${id}`);
  for (let d = 0; d < 7; d++) lex.jours[d] = un(`days.long.${d}`);
  for (const id of MOMENTS) lex.moments[id] = un(`slot.${id}`);
  for (const id of [...MUSCLES, 'cardio', 'yoga']) lex.muscles[id] = un(`muscu.muscle_${id}`);
  for (const id of EQUIPS) lex.equip[id] = un(`muscu.equip_${id}`);
  for (const ex of EXERCISES) lex.exos[ex.id] = un(`muscu.ex.${ex.id}.name`);
  for (const k of CLES_MOTS) {
    const brut = lire(`demander.mots.${k}`);
    lex.mots[k] = brut
      ? brut
          .split('|')
          .map((x) => x.trim())
          .filter(Boolean)
      : [];
  }
  return lex;
}

const CACHE_TABLES = new WeakMap();

// Autres noms courants d'un ingrédient du catalogue (écrits par l'utilisateur ou reconnus sur une photo).
// Un même mot sur plusieurs clés (« poulet ») : l'une ou l'autre convient.
const POULETS = ['poulet-filet', 'cuisse-poulet', 'ailes-poulet', 'poulet-entier'];
export const SYNONYMES_INGREDIENTS = {
  'boeuf-hache': [
    'steak haché', 'steack haché', 'steak hachée', 'steack hachée', 'stek haché', 'viande hachée', 'viande haché',
    'viande bh', 'viande de boeuf hachée', 'boeuf haché', 'boeuf hachée', 'haché de boeuf', 'hachis de boeuf',
    'minced beef', 'beef mince', 'ground beef', 'ground meat', 'minced meat', 'mince meat', 'beef patty', 'hamburger patty',
    'carne picada', 'carne molida', 'hackfleisch', 'rinderhack', 'macinato', 'carne macinata', 'carne trita',
    'carne moída', 'gehakt', 'rundergehakt', 'köttfärs', 'фарш', 'говяжий фарш', 'لحم مفروم', '牛肉馅', '肉末',
    '碎牛肉', 'ひき肉', '挽き肉', '牛挽肉', 'เนื้อบด', 'เนื้อสับ',
  ],
  'porc-hache': [
    'viande hachée de porc', 'viande de porc hachée', 'haché de porc', 'porc haché', 'steak haché de porc',
    'minced pork', 'pork mince', 'ground pork', 'schweinehackfleisch', 'carne picada de cerdo', '猪肉末', '猪肉馅',
    '豚ひき肉', '豚挽き肉', 'หมูสับ', 'หมูบด', 'เนื้อสับหมู',
  ],
  'dinde-escalope': [
    'dinde hachée', 'viande hachée de dinde', 'steak haché de dinde', 'turkey mince meat', 'turkey mince',
    'ground turkey', 'minced turkey',
  ],
  bouillon: [
    'bouillon de poulet', 'bouillon de volaille', 'bouillon de boeuf', 'chicken stock', 'chicken broth',
    'beef stock', 'beef broth', 'chicken bouillon',
  ],
  'jambon-cru': [
    'jambon de parme', 'jambon de bayonne', 'jambon serrano', 'jambon sec', 'jambon de pays', 'parma ham',
    'serrano ham', 'prosciutto',
  ],
  'boeuf-rumsteck': ['steak', 'steack', 'steak de boeuf', 'steack de boeuf', 'beef steak', 'beefsteak', 'bifteck'],
  pates: [
    'pâtes', 'spaghetti', 'penne', 'tagliatelle', 'macaroni', 'coquillette', 'fusilli', 'farfalle', 'rigatoni',
    'linguine', 'torsade', 'tortis', 'pasta', 'espagueti', 'macarrones', 'massa',
    'nudeln', 'spagetti', 'спагетти', 'макароны', 'паста', 'سباغيتي', 'مكرونة', '意面', '意粉', 'スパゲッティ',
    'スパゲティ', 'สปาเกตตี', 'เส้นพาสต้า',
  ],
  'pates-lasagne': ['lasagne', 'feuille de lasagne', 'lasagna sheet'],
  'jambon-blanc': ['jambon'],
  'pain-mie': ['pain de mie'],
  oeuf: ['œuf', 'egg'],
  'creme-fraiche': ['crème fraîche'],
  'coulis-tomate': ['sauce tomate', 'tomato sauce'],
  'pomme-de-terre': ['patate'],
};

// « Pâtes sans jambon » : l'ingrédient nommé n'est pas demandé, aucune recherche exacte.
const NEGATION =
  /(?:^| )(?:sans?|without|no|ohne|sin|senza|sem|zonder|utan|walang|без|بدون|pas? de|pas? d)(?= |$)|不要|なし|抜き|ไม่ใส่/;

// « Riz au lait », « poulet à la crème », « pasta al pesto » : un titre de plat, pas une liste d'ingrédients.
const TITRE_DE_PLAT = /\S (?:au|aux|a la|a l|al|alla|allo|alle|ao|aos) \S/;

/** « Steak de soja », « salmon steak » : ce n'est pas du bœuf. */
function autreSteak(texte, restants) {
  if (!/\bstea(?:c)?k/.test(texte)) return false;
  if (/\bsteac?ks? (?:de|d|of) (?!boeuf|beef)/.test(texte)) return true;
  const apres = /\bsteac?ks? (\S+)/.exec(texte);
  const avant = /(\S+) steac?ks?\b/.exec(texte);
  if (apres && restants.includes(apres[1])) return true;
  return !!(
    avant &&
    (restants.includes(avant[1]) || /^(?:salmon|pork|tuna|turkey|lamb|veal|soy|cauliflower)$/.test(avant[1]))
  );
}

/** Entrées de table des autres noms : [clé, noms], seulement pour les clés présentes dans le catalogue. */
function autresNoms(ingredients) {
  const cles = new Set(arr(ingredients).map((x) => x && x.key));
  const out = Object.entries(SYNONYMES_INGREDIENTS).filter(([k]) => cles.has(k));
  for (const k of POULETS) if (cles.has(k)) out.push([k, ['poulet', 'chicken']]);
  // Poulet haché : du poulet, jamais du bœuf haché.
  if (cles.has('poulet-filet'))
    out.push([
      'poulet-filet',
      ['poulet haché', 'viande hachée de poulet', 'steak haché de poulet', 'haché de poulet', 'chicken mince meat',
        'chicken mince', 'ground chicken', 'minced chicken', '鶏ひき肉', '鸡肉末', 'ไก่สับ', 'เนื้อสับไก่'],
    ]);
  return out;
}

function tableDe(domaine, lexique, ingredients) {
  const lex = estObjet(lexique) ? lexique : null;
  const cle = domaine === 'muscu' ? 'm' : 'r';
  if (lex && !ingredients) {
    const c = CACHE_TABLES.get(lex);
    if (c && c[cle]) return c[cle];
  }
  const e = [];
  const plus = (cat, id, builtin, extra) => e.push([cat, id, [...arr(builtin), ...arr(extra)]]);
  const L = lex || {};
  for (const k of CLES_MOTS) plus('mot', k, MOTS[k], L.mots && L.mots[k]);
  if (domaine === 'muscu') {
    for (const id of Object.keys(MUSCLES_BUILTIN))
      plus('muscle', id, MUSCLES_BUILTIN[id], L.muscles && L.muscles[id]);
    for (const id of Object.keys(GROUPES_MUSCLES)) e.push(['multi', id, [id]]);
    for (const id of Object.keys(EQUIP_BUILTIN))
      plus('equip', id, EQUIP_BUILTIN[id], L.equip && L.equip[id]);
    for (const [id, ex] of Object.entries(L.exos || {})) plus('exo', id, [], ex);
  } else {
    for (const id of Object.keys(EXTRAS_RECETTES)) plus('extra', id, EXTRAS_RECETTES[id], null);
    for (const id of TAGS_RECETTES) plus('tag', id, TAGS_BUILTIN[id], L.tags && L.tags[id]);
    for (const id of GROUPES) plus('groupe', id, GROUPES_BUILTIN[id], L.groupes && L.groupes[id]);
    for (const id of Object.keys(CUISINES_BUILTIN)) plus('cuisine', id, CUISINES_BUILTIN[id], null);
    for (let d = 0; d < 7; d++) plus('jour', d, JOURS_BUILTIN[d], L.jours && L.jours[d]);
    for (const id of MOMENTS) plus('moment', id, MOMENTS_BUILTIN[id], L.moments && L.moments[id]);
    for (const ing of arr(ingredients)) {
      if (ing && ing.key && typeof ing.name === 'string' && norm(ing.name).length >= 3)
        plus('ing', ing.key, [ing.name], null);
    }
    for (const [cle, noms] of autresNoms(ingredients)) e.push(['ing', cle, noms, true]);
  }
  // Les libellés de groupe et de moment trop courts ou trop génériques ne passent pas (déjà filtrés par compiler).
  const table = compiler(e);
  if (lex && !ingredients) {
    const c = CACHE_TABLES.get(lex) || {};
    c[cle] = table;
    CACHE_TABLES.set(lex, c);
  }
  return table;
}

/* ------------------------------------------------ intention ------------------------------------------------ */

const NOMBRES = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  troi: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
};

function extraireMinutes(etat, termesMinute) {
  const unites = sansDoublon(['min', 'mn', 'minute', ...arr(termesMinute).map(normTerme)])
    .filter(Boolean)
    .map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .sort((a, b) => b.length - a.length)
    .join('|');
  let min = null;
  let m;
  const t0 = etat.texte;
  if (/\bdemi heure\b|\bhalf an hour\b|\bhalf hour\b/.test(t0)) {
    min = 30;
    etat.texte = t0.replace(/\bdemi heure\b|\bhalf an hour\b|\bhalf hour\b/, ' ');
  } else if (/\bquart d heure\b/.test(t0)) {
    min = 15;
    etat.texte = t0.replace(/\bquart d heure\b/, ' ');
  } else if ((m = new RegExp(`(\\d{1,3})\\s*(?:${unites})(?![a-z])`).exec(t0))) {
    min = Number(m[1]);
    etat.texte = t0.replace(m[0], ' ');
  } else if ((m = /(\d{1,2})\s*(?:h|heure|hour)(?![a-z])/.exec(t0))) {
    min = Number(m[1]) * 60;
    etat.texte = t0.replace(m[0], ' ');
  } else if ((m = /\b(?:une|1|one)\s+(?:heure|hour)\b/.exec(t0))) {
    min = 60;
    etat.texte = t0.replace(m[0], ' ');
  }
  return min && min >= 5 && min <= 240 ? min : null;
}

function extraireQuantite(etat) {
  const m =
    /(?:^| )(\d{1,2}|un|une|deux|trois|troi|quatre|cinq|six|sept|one|two|three|four|five)(?= |$)/.exec(
      etat.texte
    );
  if (!m) return null;
  const mot = m[1];
  const n = /^\d/.test(mot) ? Number(mot) : NOMBRES[mot];
  if (!n || n < 1) return null;
  etat.texte = etat.texte.replace(m[0], ' ');
  return Math.min(n, 7);
}

const QUESTION =
  /^(pourquoi|comment|combien|quel|quelle|quels|quelles|est ce|qu est|que |quoi|why|how|what|which|can |should|do i|is it|est il)/;

/** Mots restants utiles à la recherche (sans mots vides, au plus 4). */
function motsRestants(texte) {
  const out = [];
  for (const w of texte.split(' ').filter(Boolean)) {
    if (
      !NON_LATIN.test(w) &&
      (VIDES.has(w) || VIDES.has(w + 's') || /^\d+$/.test(w) || w.length < 3)
    )
      continue;
    if (!out.includes(w)) out.push(w);
  }
  return out.slice(0, 4);
}

function ouverteDe(brut, texteBrut, structure, nbMots) {
  if (QUESTION.test(texteBrut)) return true;
  if (/\?\s*$/.test(String(brut || '')) && nbMots >= 4) return true;
  if (!structure && nbMots >= 4) return true;
  return nbMots >= 10;
}

/**
 * Comprend une phrase.
 * opts : { domaine:'recettes'|'muscu', lexique (construireLexique), ingredients:[{key,name}] (recettes), mois (0-11),
 *          aujourdhui (0-6, jour de la semaine du plan), quantiteMax }
 * -> intention { domaine, brut, vide, compris, ouverte, ... } (voir les champs ci-dessous). Ne lève jamais.
 */
export function comprendre(phrase, opts = {}) {
  const o = estObjet(opts) ? opts : {};
  const domaine = o.domaine === 'muscu' ? 'muscu' : 'recettes';
  const brut = typeof phrase === 'string' ? phrase.slice(0, 500) : '';
  const base = { domaine, brut, vide: false, compris: false, ouverte: false };
  try {
    const etat = { texte: ` ${normTerme(brut)} ` };
    const nbMotsTotal = etat.texte.split(' ').filter(Boolean).length;
    if (!nbMotsTotal) return { ...base, vide: true };
    const texteBrut = etat.texte.trim();
    const table = tableDe(domaine, o.lexique, domaine === 'recettes' ? o.ingredients : null);
    const minutes = extraireMinutes(etat, o.lexique && o.lexique.mots && o.lexique.mots.minute);
    const trouves = extraire(etat, table);
    const mots = new Set();
    for (const f of trouves) for (const it of f.items) if (it.cat === 'mot') mots.add(it.id);
    const quantite = mots.has('ajouter') ? extraireQuantite(etat) : null;
    const restants = motsRestants(etat.texte);
    const r =
      domaine === 'muscu'
        ? intentionMuscu({ base, trouves, mots, minutes, restants, texteBrut })
        : intentionRecettes({ base, trouves, mots, minutes, quantite, restants, o, texteBrut, negation: NEGATION.test(etat.texte) });
    const structure = r.compris;
    return { ...r, ouverte: ouverteDe(brut, texteBrut, structure, nbMotsTotal) };
  } catch {
    return { ...base, ouverte: true };
  }
}

function premier(trouves, cat, filtre) {
  for (const f of trouves)
    for (const it of f.items) if (it.cat === cat && (!filtre || filtre(it))) return it.id;
  return null;
}
function tous(trouves, cat) {
  const out = [];
  for (const f of trouves)
    for (const it of f.items) if (it.cat === cat && !out.includes(it.id)) out.push(it.id);
  return out;
}

/* --------------------------------------------------- recettes --------------------------------------------------- */

function intentionRecettes({ base, trouves, mots, minutes, quantite, restants, o, texteBrut, negation }) {
  const groupes = tous(trouves, 'groupe');
  // « plats végétariens » : l'étiquette (garantie) plutôt que le groupe de l'écran Découvrir
  const tags = tous(trouves, 'tag').filter((x) => x !== 'rapide');
  if (groupes.includes('vegetarien') && !tags.includes('vegetarien')) tags.push('vegetarien');
  const extras = tous(trouves, 'extra');
  const cuisine = premier(trouves, 'cuisine');
  const pasBoeuf = autreSteak(texteBrut, restants);
  const garde = (id) => !(pasBoeuf && id === 'boeuf-rumsteck');
  const ingredients = tous(trouves, 'ing').filter(garde);
  // Un groupe par ingrédient cité : les clés qui conviennent (« poulet » : filet, cuisse…).
  const groupesIng = [];
  for (const f of trouves) {
    const cles = f.items.filter((it) => it.cat === 'ing' && garde(it.id)).map((it) => it.id);
    if (cles.length && !groupesIng.some((g) => g.join() === cles.join())) groupesIng.push(cles);
  }
  const moments = tous(trouves, 'moment');
  const jours = tous(trouves, 'jour');
  const motsCles = [...restants];

  // Moment du repas (« ce soir », « le dîner »). « Petit-déjeuner » vaut aussi le groupe des petits-déjeuners.
  const moment = moments.length ? moments[0] : null;
  let jour = jours.length ? jours[0] : null;
  const auj = Number.isInteger(o.aujourdhui) ? o.aujourdhui : null;
  if (jour === null && auj !== null) {
    if (mots.has('demain')) jour = Math.min(6, auj + 1);
    else if (
      mots.has('aujourdhui') ||
      /(?:^| )(?:ce|cet|this) (?:soir|midi|matin|dejeuner|diner|evening|morning)(?: |$)|(?:^| )tonight(?: |$)/.test(
        texteBrut
      )
    )
      jour = auj;
  }

  let mode = 'chercher';
  if (mots.has('remplacer')) mode = 'remplacer';
  else if (mots.has('ajouter')) mode = 'ajouter';
  const frigoMot = mots.has('frigo');
  const jAi = /(?:^| )(?:j ai|i have|il me reste)(?: |$)/.test(texteBrut);
  if (mode === 'chercher' && (frigoMot || (jAi && ingredients.length))) mode = 'frigo';
  // Titre de plat : recherche habituelle. La viande hachée fait exception, aucun titre ne dit « steak haché ».
  const titre =
    mode !== 'frigo' && TITRE_DE_PLAT.test(texteBrut) && !groupesIng.some((g) => g.join() === 'boeuf-hache');
  if (negation || titre) groupesIng.length = 0;
  // « Pâtes steak haché » : que des ingrédients, au moins deux = recettes à faire avec eux.
  if (mode === 'chercher' && groupesIng.length >= 2 && !restants.length) mode = 'frigo';

  // Groupe : un seul ; petit-déjeuner imposé par le moment « matin » ; les autres mots deviennent des mots-clés.
  let group = null;
  if (moment === 'matin') group = 'petit-dejeuner';
  for (const g of groupes.filter((x) => x !== 'vegetarien')) {
    if (!group) group = g;
    else if (g !== group) motsCles.push(...GROUPES_BUILTIN_MOTS(g));
  }
  if (group && groupes.includes('fruits') && group !== 'fruits') motsCles.push('fruit');
  if (mode !== 'frigo') {
    const noms = new Map(arr(o.ingredients).map((x) => [x && x.key, x && x.name]));
    const ajouterMots = (texte) => {
      for (const w of normTerme(texte).split(' '))
        if (w.length >= 3 && !VIDES.has(w) && !motsCles.includes(w)) motsCles.push(w);
    };
    // Autre nom d'un ingrédient (« poulet », « steak ») : le mot écrit, pas les noms du catalogue.
    for (const f of trouves)
      for (const it of f.items)
        if (it.cat === 'ing') ajouterMots(it.autre || !garde(it.id) ? f.terme : noms.get(it.id) || '');
  }

  const filtres = {};
  if (tags.length) filtres.tags = tags;
  const rapide = mots.has('rapide') || tous(trouves, 'tag').includes('rapide');
  if (minutes) filtres.maxTimeMin = minutes;
  else if (rapide) filtres.maxTimeMin = MINUTES_RAPIDE;
  if (extras.includes('equilibre')) filtres.balanced = true;
  if (extras.includes('legumes')) filtres.minVeg = PLENTY_VEG;
  if (extras.includes('saison') && Number.isInteger(o.mois)) filtres.month = o.mois;
  if (extras.includes('halal') && !tags.includes('halal-possible'))
    filtres.tags = [...(filtres.tags || []), 'halal-possible'];
  if (extras.includes('casher') && !tags.includes('casher-possible'))
    filtres.tags = [...(filtres.tags || []), 'casher-possible'];
  if (extras.includes('enfants') && !(filtres.tags || []).includes('enfants'))
    filtres.tags = [...(filtres.tags || []), 'enfants'];
  if (mots.has('leger') && !(filtres.tags || []).includes('leger'))
    filtres.tags = [...(filtres.tags || []), 'leger'];
  if (mots.has('economique') && !(filtres.tags || []).includes('economique'))
    filtres.tags = [...(filtres.tags || []), 'economique'];
  if (mots.has('proteine')) filtres.minProtein = PROTEINE_MIN;
  if (cuisine) filtres.cuisine = cuisine;
  if (group) filtres.group = group;
  else if ((mode === 'ajouter' || mode === 'remplacer') && (moment === 'midi' || moment === 'soir'))
    filtres.course = 'plat';

  const compris =
    mode !== 'chercher' ||
    Object.keys(filtres).length > 0 ||
    ingredients.length > 0 ||
    moment !== null ||
    jour !== null;
  const motsClesFinal = sansDoublon(motsCles).slice(0, 4);
  return {
    ...base,
    mode,
    filtres,
    motsCles: motsClesFinal,
    ingredients,
    negation: !!negation,
    titre,
    groupesIng,
    restants,
    cible: { jour, moment },
    avecFrigo: frigoMot,
    quantite: mode === 'ajouter' ? quantite || 1 : null,
    compris,
  };
}

const GROUPES_BUILTIN_MOTS = (g) => {
  const l = GROUPES_BUILTIN[g];
  return l && l.length ? [normTerme(l[0])] : [];
};

/* ---------------------------------------------------- muscu ---------------------------------------------------- */

function intentionMuscu({ base, trouves, mots, minutes, restants }) {
  const douleur = mots.has('douleur');
  let zone = null;
  if (douleur) {
    for (const z of ZONES) if (mots.has(z)) zone = z;
  }
  // Les mots de zone ne sont des muscles que sans douleur (« épaules sans matériel » ≠ « mal à l'épaule »).
  const muscles = [];
  for (const f of trouves)
    for (const it of f.items) {
      if (it.cat === 'muscle') {
        if (zone && zoneDeMuscle(it.id) === zone) continue;
        if (!muscles.includes(it.id)) muscles.push(it.id);
      }
      if (it.cat === 'multi')
        for (const m of GROUPES_MUSCLES[it.id] || []) if (!muscles.includes(m)) muscles.push(m);
    }
  // « séance de yoga pour le dos » : une séance de yoga, pas un mélange avec la musculation du dos.
  if (muscles.includes('yoga')) muscles.splice(0, muscles.length, 'yoga');
  const equip = tous(trouves, 'equip');
  if (mots.has('halteres') && !equip.includes('halteres')) equip.push('halteres');
  if (mots.has('elastique') && !equip.includes('elastique')) equip.push('elastique');
  const sansMateriel = mots.has('sansMateriel');
  const traction = mots.has('traction');
  // « barre » seule ne doit pas valoir « barre de traction »
  const equipFinal = traction ? equip.filter((e) => e !== 'barre') : equip;
  let lieu = null;
  if (mots.has('maison')) lieu = 'maison';
  else if (mots.has('salle')) lieu = 'salle';
  const exos = tous(trouves, 'exo');

  let mode = 'lister';
  if (mots.has('remplacer')) mode = 'remplacer';
  else if (mots.has('ajouter')) mode = 'ajouter';
  else if (mots.has('seance') || minutes) mode = 'seance';

  // Mots restants proches d'un nom d'exercice (« les squats »).
  const motsCles = restants.filter((w) => w.length >= 4);
  // « dips sur une chaise » ne vise pas la posture de la chaise : une posture de yoga n'est gardée que si
  // le yoga est demandé, ou si rien d'autre n'est nommé.
  const autres = exos.filter((id) => !estYoga(exerciseById(id)));
  const cibles = muscles.includes('yoga') || !autres.length ? exos.slice() : autres;
  // « squat » nomme aussi ses variantes (squat bulgare...) : un nom d'un seul mot vise toute la famille.
  for (const id of exos) {
    if (id.includes('-')) continue;
    for (const ex of EXERCISES)
      if (
        !estYoga(ex) &&
        motsFamille(ex).includes(sing(id)) &&
        !cibles.includes(ex.id)
      )
        cibles.push(ex.id);
  }
  for (const w of motsCles) {
    for (const ex of EXERCISES) {
      if (estYoga(ex)) continue; // « fentes » reste un exercice de musculation
      if (motsFamille(ex).includes(w) && !cibles.includes(ex.id)) cibles.push(ex.id);
    }
  }
  const materiel = sansMateriel ? [] : [...equipFinal, ...(traction ? ['traction'] : [])];
  const compris =
    mode !== 'lister' ||
    muscles.length > 0 ||
    equipFinal.length > 0 ||
    sansMateriel ||
    traction ||
    !!lieu ||
    !!zone ||
    cibles.length > 0 ||
    mots.has('seance');
  return {
    ...base,
    mode,
    muscles,
    materiel,
    equip: equipFinal,
    sansMateriel,
    traction,
    lieu,
    minutes,
    zone,
    cibles,
    motsCles,
    quantite: null,
    compris,
  };
}

// Mots d'un identifiant qui nomment la famille du mouvement. Bibliothèque étendue : seulement le premier mot
// (« pompes », « fentes »), et jamais un mot de tous les jours (« je marche », « montée »).
const MOTS_COURANTS = new Set(
  (
    'marche montee descente position passage sauts saut touches tenue cercles bascule lancer glisse serrage ' +
    'ouverture touche releve equilibre pince epaule assis elevations avion aspiration'
  )
    .split(' ')
    .map(sing)
);
const motsFamille = (ex) => {
  const mots = ex.id.split('-').map(sing);
  return ex.biblio ? mots.slice(0, 1).filter((w) => !MOTS_COURANTS.has(w)) : mots;
};

function zoneDeMuscle(m) {
  if (m === 'epaules') return 'epaule';
  if (m === 'dos' || m === 'lombaires') return 'dos';
  return null;
}

/* ----------------------------------------- Muscu : réponse en actions ----------------------------------------- */

const sec = (ex) => ex && ex.unit === 'sec';
// Yoga : proposé seulement quand il est demandé.
const estYoga = (ex) => !!ex && ex.muscle === 'yoga';

/** Matériel (Set de codes) d'une intention, ou `defaut` quand la phrase n'en dit rien. */
export function materielDe(intention, defaut, lieux = {}) {
  const i = estObjet(intention) ? intention : {};
  if (i.sansMateriel) return new Set(['poids-corps']);
  const dem = arr(i.materiel);
  const sp = (lieux && i.lieu && lieux[i.lieu]) || null;
  if (dem.length) {
    // le matériel cité, plus le poids du corps ; les appuis (traction, banc) se déduisent du cité
    const s = new Set(['poids-corps', ...dem]);
    if (dem.includes('halteres') || dem.includes('barre')) s.add('banc');
    return s;
  }
  if (sp instanceof Set) return new Set(sp);
  if (defaut instanceof Set) return new Set(defaut);
  return new Set([
    'poids-corps',
    'halteres',
    'barre',
    'machine',
    'poulie',
    'kettlebell',
    'elastique',
    'banc',
    'traction',
  ]);
}

const peutFaire = (ex, owned) =>
  !!ex && owned.has(ex.equip) && arr(ex.needs).every((n) => owned.has(n));

/** Zones du corps sollicitées par un exercice, à ménager en cas de douleur (codes de ZONES_DOULEUR). */
export const zonesDe = (ex) =>
  ex ? ZONES.filter((z) => arr(ex.zones).includes(z) || ZONES_DOULEUR[z].includes(ex.id)) : [];

/** Exercices à éviter pour une zone douloureuse (Set d'identifiants). */
export const aEviter = (zone) =>
  new Set([
    ...(ZONES_DOULEUR[zone] || []),
    // Bibliothèque étendue : les zones sont notées sur l'exercice.
    ...EXERCISES.filter((ex) => arr(ex.zones).includes(zone)).map((ex) => ex.id),
  ]);

// Les classiques passent avant la bibliothèque étendue.
const classiquesDabord = (a, b) => (a.biblio ? 1 : 0) - (b.biblio ? 1 : 0);

/** Exercices demandés : muscle d'abord (principal avant secondaire), polyarticulaires avant isolations. */
export function exercicesPour(intention, { owned, evite, limite = 8 } = {}) {
  const i = estObjet(intention) ? intention : {};
  const mat = owned instanceof Set ? owned : materielDe(i);
  const ev = evite instanceof Set ? evite : new Set();
  const muscles = arr(i.muscles);
  const cibles = arr(i.cibles);
  const pref = new Set(arr(i.equip).filter((e) => e !== 'poids-corps'));
  const out = [];
  for (const ex of EXERCISES) {
    if (!peutFaire(ex, mat) || ev.has(ex.id)) continue;
    let rang;
    if (muscles.length) {
      if (muscles.includes(ex.muscle)) rang = 0;
      else if (arr(ex.also).some((a) => muscles.includes(a))) rang = 2;
      else continue;
    } else if (cibles.length) {
      if (cibles.includes(ex.id)) rang = 0;
      else continue;
    } else if (estYoga(ex)) continue;
    else rang = 1;
    if (pref.size && pref.has(ex.equip)) rang -= 0.5;
    out.push({ ex, rang });
  }
  out.sort(
    (a, b) =>
      a.rang - b.rang ||
      classiquesDabord(a.ex, b.ex) ||
      (a.ex.kind === b.ex.kind ? 0 : a.ex.kind === 'poly' ? -1 : 1) ||
      (a.ex.id < b.ex.id ? -1 : 1)
  );
  return out.slice(0, limite).map((x) => x.ex);
}

/** Séance courte : exercices variés (muscles tournants), durée visée en minutes. -> [{exerciceId, series, reps}] */
export function seanceCourte(intention, { owned, evite, minutes } = {}) {
  const i = estObjet(intention) ? intention : {};
  const mat = owned instanceof Set ? owned : materielDe(i);
  const ev = evite instanceof Set ? evite : new Set();
  const cible = Number(minutes || i.minutes) > 0 ? Number(minutes || i.minutes) : 30;
  const series = 3;
  const parMuscle = new Map();
  const muscles = arr(i.muscles).length
    ? arr(i.muscles)
    : [
        'pectoraux',
        'dos',
        'quadriceps',
        'epaules',
        'fessiers',
        'abdos',
        'ischios',
        'biceps',
        'triceps',
      ];
  const yoga = arr(i.muscles).includes('yoga');
  const dispo = EXERCISES.filter(
    (ex) => !ex.biblio && peutFaire(ex, mat) && !ev.has(ex.id) && (!horsForce(ex) || (yoga && estYoga(ex)))
  );
  for (const mu of muscles) {
    const tri = (l) =>
      l.sort(
        (a, b) => (a.kind === b.kind ? 0 : a.kind === 'poly' ? -1 : 1) || (a.id < b.id ? -1 : 1)
      );
    // yoga : ordre de la bibliothèque, de l'échauffement à la détente
    const siens = dispo.filter((ex) => ex.muscle === mu);
    const l = mu === 'yoga' ? siens : tri(siens);
    // muscle demandé : ses exercices secondaires complètent la liste (ex. pompes pour les épaules)
    if (arr(i.muscles).length)
      l.push(...tri(dispo.filter((ex) => ex.muscle !== mu && arr(ex.also).includes(mu))));
    if (l.length) parMuscle.set(mu, l);
  }
  const cles = [...parMuscle.keys()];
  const tenue = (ex) => (estYoga(ex) || ex.reglage ? reglagesTenu(ex) : null);
  const reposDe = (ex) => (sec(ex) ? 45 : ex.kind === 'poly' ? 90 : 60);
  const choix = [];
  let secondes = 300; // échauffement
  let tour = 0;
  tours: while (tour < (yoga ? 8 : 6) && choix.length < 8) {
    let ajoute = false;
    for (const mu of cles) {
      const ex = parMuscle.get(mu)[tour];
      if (!ex || choix.includes(ex)) continue;
      const y = tenue(ex);
      const cout = y ? y.sets * (y.repsMax + y.rest) : series * (40 + reposDe(ex));
      if (choix.length >= 2 && secondes + cout > cible * 60 + 90) break tours;
      choix.push(ex);
      secondes += cout;
      ajoute = true;
      if (secondes >= cible * 60 || choix.length >= 8) break tours;
    }
    if (!ajoute) break;
    tour++;
  }
  return choix.map((ex) => ({
    exerciceId: ex.id,
    series: tenue(ex) ? tenue(ex).sets : series,
    reps: ex.reglage ? ex.reglage[1] : sec(ex) ? 30 : ex.kind === 'poly' ? 10 : 12,
  }));
}

/** Remplaçants sûrs d'un exercice : même muscle, faisables, hors zone douloureuse ; sinon un muscle secondaire. */
export function remplacantsDe(exId, { owned, evite, exclus } = {}) {
  const ex = exerciseById(exId);
  if (!ex) return [];
  const mat = owned instanceof Set ? owned : materielDe({});
  const ev = evite instanceof Set ? evite : new Set();
  const ex2 = exclus instanceof Set ? exclus : new Set();
  const ok = (x) =>
    x.id !== exId && peutFaire(x, mat) && !ev.has(x.id) && !ex2.has(x.id) && (!horsForce(x) || (estYoga(ex) && estYoga(x)));
  const trie = (l) =>
    l.sort(
      (a, b) =>
        classiquesDabord(a, b) ||
        (a.kind === ex.kind ? 0 : 1) - (b.kind === ex.kind ? 0 : 1) ||
        (ev.size ? (a.equip === 'poids-corps' ? 0 : 1) - (b.equip === 'poids-corps' ? 0 : 1) : 0) ||
        (a.id < b.id ? -1 : 1)
    );
  const memes = trie(EXERCISES.filter((x) => ok(x) && x.muscle === ex.muscle));
  if (memes.length) return memes;
  return trie(EXERCISES.filter((x) => ok(x) && arr(ex.also).includes(x.muscle)));
}

/** Occurrences d'un exercice dans le programme : [{dayId, index, exId}]. */
function occurrences(programme, filtre) {
  const out = [];
  for (const d of arr(programme && programme.days))
    arr(d && d.exercises).forEach((x, index) => {
      if (x && filtre(x.exId)) out.push({ dayId: d.id, index, exId: x.exId });
    });
  return out;
}

const AVERT_DOULEUR = true;

/**
 * Réponse Muscu à une intention.
 * ctx : { owned:Set (matériel habituel), lieux:{maison:Set, salle:Set}, programme (nettoyé ou null) }
 * -> { cle, params, actions:[...], avertir, vide }
 */
export function repondreMuscu(intention, ctx = {}) {
  const i = estObjet(intention) ? intention : {};
  const c = estObjet(ctx) ? ctx : {};
  const owned = materielDe(i, c.owned, c.lieux);
  const evite = i.zone ? aEviter(i.zone) : new Set();
  const avertir = !!i.zone && AVERT_DOULEUR;
  const base = { avertir, vide: false, params: {}, actions: [] };

  if (i.mode === 'remplacer') {
    const prog = c.programme;
    let occ = [];
    if (arr(i.cibles).length) occ = occurrences(prog, (id) => i.cibles.includes(id));
    else if (i.zone) occ = occurrences(prog, (id) => evite.has(id));
    else if (arr(i.muscles).length)
      occ = occurrences(prog, (id) => {
        const ex = exerciseById(id);
        return !!ex && i.muscles.includes(ex.muscle);
      });
    const ids = sansDoublon(occ.map((x) => x.exId));
    if (!ids.length) {
      // rien à remplacer dans le programme : on propose des variantes (sans modification possible)
      const sources = arr(i.cibles).length ? i.cibles : [];
      const vus = [];
      for (const id of sources)
        for (const r of remplacantsDe(id, { owned, evite }).slice(0, 3))
          if (!vus.includes(r.id)) vus.push(r.id);
      if (!vus.length)
        return { ...base, cle: prog ? 'rep.rienARemplacer' : 'rep.sansProgramme', vide: true };
      return {
        ...base,
        cle: 'rep.variantes',
        actions: vus.slice(0, 6).map((id) => ({ type: 'voir_exercice', exerciceId: id })),
      };
    }
    const actions = [];
    const pris = new Set(occurrences(prog, () => true).map((x) => x.exId));
    for (const id of ids.slice(0, 6)) {
      const r = remplacantsDe(id, { owned, evite, exclus: pris });
      if (!r.length) continue;
      pris.add(r[0].id); // deux remplacements ne choisissent pas le même exercice
      actions.push({ type: 'remplacer_exercice', ancienId: id, nouveauId: r[0].id });
    }
    if (!actions.length) return { ...base, cle: 'rep.aucunRemplacant', vide: true };
    return { ...base, cle: 'rep.remplacerExo', actions };
  }

  if (i.mode === 'seance') {
    const s = seanceCourte(i, { owned, evite });
    if (!s.length) return { ...base, cle: 'rep.aucunExo', vide: true };
    return {
      ...base,
      cle: 'rep.seance',
      params: { min: i.minutes || 30 },
      actions: [{ type: 'seance', exercices: s }],
    };
  }

  const liste = exercicesPour(i, { owned, evite, limite: i.mode === 'ajouter' ? 3 : 8 });
  if (!liste.length) return { ...base, cle: 'rep.aucunExo', vide: true };
  const type = i.mode === 'ajouter' ? 'ajouter_exercice' : 'voir_exercice';
  return {
    ...base,
    cle: i.mode === 'ajouter' ? 'rep.ajouterExo' : 'rep.exos',
    actions: liste.map((ex) =>
      type === 'voir_exercice'
        ? { type, exerciceId: ex.id }
        : { type, exerciceId: ex.id, jour: null }
    ),
  };
}

/** Applique les actions locales ou IA sur le programme (pur) : renvoie le programme neuf ou null si rien ne change. */
export function remplacerDansProgramme(programme, ancienId, nouveauId, swapInProgram) {
  let p = programme;
  let change = false;
  for (const o of occurrences(programme, (id) => id === ancienId)) {
    const next = swapInProgram(p, o.dayId, o.index, nouveauId);
    if (next) {
      p = next;
      change = true;
    }
  }
  return change ? p : null;
}

/* --------------------------------------------------- suggestions --------------------------------------------------- */

export const SUGGESTIONS = {
  recettes: ['recettes1', 'recettes2', 'recettes3', 'recettes4'],
  muscu: ['muscu1', 'muscu2', 'muscu3', 'muscu4'],
};
