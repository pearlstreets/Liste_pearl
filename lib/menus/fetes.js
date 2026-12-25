// Menus par fête : quelles recettes pour quelle fête et à quel moment du repas (fetesDonnees.js), dans
// l'ordre des prochaines fêtes. Aucune date n'est affichée : les fêtes de calendrier lunaire peuvent bouger
// d'un jour selon le pays, elles ne servent ici qu'à ranger la liste.
import FETES_RECETTES from './fetesDonnees';

export const ROLES = [
  'petit-dejeuner',
  'aperitif',
  'entree',
  'plat',
  'accompagnement',
  'dessert',
  'boisson',
];
// Le repas proposé d'un coup : un plat par moment, les boissons et accompagnements restent dans la liste.
export const ROLES_REPAS = ['aperitif', 'entree', 'plat', 'dessert'];

export const FETE_ICONE = {
  noel: 'gift',
  'nouvel-an': 'sparkles',
  epiphanie: 'ribbon',
  'nouvel-an-lunaire': 'moon',
  chandeleur: 'ellipse',
  carnaval: 'color-palette',
  'saint-valentin': 'heart',
  'saint-patrick': 'leaf',
  paques: 'egg',
  ramadan: 'moon',
  aid: 'star',
  pessah: 'book',
  hanoucca: 'flame',
  'roch-hachana': 'calendar',
  diwali: 'bulb',
  holi: 'color-fill',
  norouz: 'flower',
  'saint-jean': 'bonfire',
  halloween: 'skull',
  'jour-des-morts': 'rose',
  thanksgiving: 'home',
  'mi-automne': 'moon',
  'saint-martin': 'flashlight',
  'saint-nicolas': 'gift',
  anniversaire: 'balloon',
  brunch: 'cafe',
};

// [mois, jour, jours pendant lesquels la fête reste en tête]
const FIXES = {
  noel: [12, 24, 1],
  'nouvel-an': [12, 31, 1],
  epiphanie: [1, 6, 25],
  chandeleur: [2, 2, 0],
  'saint-valentin': [2, 14, 0],
  'saint-patrick': [3, 17, 0],
  norouz: [3, 20, 13],
  'saint-jean': [6, 24, 0],
  halloween: [10, 31, 0],
  'jour-des-morts': [11, 1, 1],
  'saint-martin': [11, 11, 0],
  'saint-nicolas': [12, 6, 0],
};
const DUREE = {
  'nouvel-an-lunaire': 14,
  ramadan: 29,
  aid: 2,
  pessah: 8,
  'roch-hachana': 2,
  hanoucca: 8,
};
// Premier jour (AAAAMMJJ) des fêtes de calendrier lunaire, 2026 à 2037.
const MOBILES = {
  'nouvel-an-lunaire': [
    20260217, 20270207, 20280126, 20290213, 20300202, 20310123, 20320211, 20330131, 20340219,
    20350208, 20360128, 20370215,
  ],
  ramadan: [
    20260218, 20270208, 20280128, 20290116, 20300105, 20301226, 20311216, 20321204, 20331123,
    20341112, 20351101, 20361021, 20371010,
  ],
  aid: [
    20260320, 20260527, 20270309, 20270516, 20280226, 20280505, 20290214, 20290424, 20300204,
    20300413, 20310124, 20310402, 20320114, 20320322, 20330103, 20330312, 20331223, 20340301,
    20341212, 20350219, 20351201, 20360208, 20361119, 20370127, 20371109,
  ],
  pessah: [
    20260401, 20270421, 20280410, 20290330, 20300417, 20310407, 20320326, 20330413, 20340403,
    20350423, 20360411, 20370330,
  ],
  'roch-hachana': [
    20260911, 20271001, 20280920, 20290909, 20300927, 20310917, 20320905, 20330923, 20340913,
    20351003, 20360921, 20370909,
  ],
  'mi-automne': [
    20260925, 20270915, 20281003, 20290922, 20300912, 20311001, 20320919, 20330908, 20340927,
    20350916, 20361004, 20370924,
  ],
  hanoucca: [
    20261204, 20271224, 20281212, 20291201, 20301220, 20311209, 20321127, 20331216, 20341206,
    20351225, 20361213, 20371202,
  ],
  diwali: [20261108, 20271029, 20281017, 20291105, 20301026, 20311114, 20321102],
  holi: [20260304, 20270322, 20280311, 20290301, 20300320, 20310309, 20320327],
};

const JOUR = 86400000;
const jour = (a, m, j) => Date.UTC(a, m - 1, j) / JOUR;
const jourDe = (n) => jour(Math.floor(n / 10000), Math.floor(n / 100) % 100, n % 100);

/** Dimanche de Pâques (calendrier grégorien), en numéro de jour. */
export function paques(a) {
  const g = a % 19;
  const c = Math.floor(a / 100);
  const h = (c - Math.floor(c / 4) - Math.floor((8 * c + 13) / 25) + 19 * g + 15) % 30;
  const i = h - Math.floor(h / 28) * (1 - Math.floor(29 / (h + 1)) * Math.floor((21 - g) / 11));
  const j = (a + Math.floor(a / 4) + i + 2 - c + Math.floor(c / 4)) % 7;
  const l = i - j;
  const m = 3 + Math.floor((l + 40) / 44);
  return jour(a, m, l + 28 - 31 * Math.floor(m / 4));
}
// Quatrième jeudi de novembre.
const thanksgiving = (a) => {
  const premier = jour(a, 11, 1);
  const semaine = (premier + 4) % 7; // 1er janvier 1970 = jeudi ; 0 = dimanche
  return premier + ((4 - semaine + 7) % 7) + 21;
};

/** Jours avant la fête (0 : elle est en cours) ; Infinity pour anniversaire et brunch, bons toute l'année. */
export function joursAvant(fete, date = new Date()) {
  const a = date.getFullYear();
  const auj = jour(a, date.getMonth() + 1, date.getDate());
  let debuts = [];
  let duree = DUREE[fete] || 0;
  if (FIXES[fete]) {
    const [m, j, d] = FIXES[fete];
    duree = d;
    debuts = [a - 1, a, a + 1].map((x) => jour(x, m, j));
  } else if (MOBILES[fete]) debuts = MOBILES[fete].map(jourDe);
  else if (fete === 'paques') debuts = [a, a + 1].map((x) => paques(x));
  else if (fete === 'carnaval') debuts = [a, a + 1].map((x) => paques(x) - 47);
  else if (fete === 'thanksgiving') debuts = [a, a + 1].map(thanksgiving);
  if (fete === 'paques') duree = 1;
  const suite = debuts.find((d) => d + duree >= auj);
  return suite === undefined ? Infinity : Math.max(0, suite - auj);
}

/** Fêtes qui ont des recettes, la plus proche d'abord. */
export function fetesTriees(date = new Date(), donnees = FETES_RECETTES) {
  return Object.keys(donnees)
    .map((id, i) => ({ id, i, j: joursAvant(id, date) }))
    .sort((x, y) => (x.j === y.j ? x.i - y.i : x.j - y.j))
    .map((x) => x.id);
}

/**
 * Recettes d'une fête rangées par moment du repas : [{ role, recettes }], moments vides retirés.
 * garder(recette) écarte ce que le foyer ne mange pas.
 */
export function recettesDeFete(fete, recetteDe, garder = () => true, donnees = FETES_RECETTES) {
  const f = donnees[fete] || {};
  return ROLES.map((role) => ({
    role,
    recettes: (f[role] || []).map(recetteDe).filter((r) => r && garder(r)),
  })).filter((x) => x.recettes.length);
}

// Pays où l'on parle la langue de l'app : leurs recettes passent devant dans une fête.
const PAYS_DE_LANGUE = {
  fr: 'fr be ch mc lu',
  en: 'gb us ie au ca nz',
  de: 'de at ch li',
  es: 'es mx ar co pe cl ve uy ec',
  it: 'it sm va ch',
  pt: 'pt br ao cv',
  nl: 'nl be sr',
  sv: 'se fi',
  ru: 'ru by',
  zh: 'cn tw hk sg',
  ja: 'jp',
  ar: 'ma dz tn eg lb sy sa ae',
  th: 'th',
};

/** Les recettes des pays de la langue d'abord, l'ordre d'origine gardé dans chaque groupe. */
export function presDeChezSoi(recettes, langue) {
  const pays = (PAYS_DE_LANGUE[langue] || '').split(' ');
  // Les recettes maison n'ont pas de pays : cuisine française.
  const proche = (r) => pays.includes(String(r.pays || 'fr').toLowerCase());
  return [...recettes.filter(proche), ...recettes.filter((r) => !proche(r))];
}

/** Un repas complet : une recette par moment ; tirage 0, 1, 2… donne chaque fois un autre repas. */
export function repasDeFete(sections, tirage = 0) {
  const out = [];
  ROLES_REPAS.forEach((role) => {
    const sec = sections.find((x) => x.role === role);
    if (!sec) return;
    out.push({ role, recette: sec.recettes[tirage % sec.recettes.length] });
  });
  return out;
}
