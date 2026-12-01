// Groupes de l'écran Découvrir (petit-déjeuner, soupes, desserts, boissons...) : un groupe principal par recette,
// calculé au build (scripts/menus-gen/groupes.js, build-groupes.js) et lu ici dans data/menus/groupes.js, un
// caractère par case. Aucun classement au démarrage : la colonne est décodée une fois (une boucle sur les cases) au
// premier filtre par groupe. Données calculées sur un autre catalogue (empreinte différente) : repli d'après le type
// de repas et la sous-catégorie de chaque case, jamais d'erreur.
import { estObjet, arr } from './util';
import { getCore, rowFromId } from './catalog';
import { getGenSource } from './genSource';

// Même ordre que GROUPES de scripts/menus-gen/groupes.js (codes = index), vérifié par les tests.
export const GROUPS = [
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

const ALPHA64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// Repli d'après la sous-catégorie, puis le type de repas.
const GROUP_OF_SUB = {
  soupes: 'soupes',
  salades: 'salades',
  aperitif: 'entrees',
  accompagnements: 'accompagnements',
  pates_riz: 'pates-riz',
  viandes: 'viandes',
  poissons: 'poissons',
  vegetarien: 'vegetarien',
  tartes_salees: 'tartes-pizzas',
  pizzas: 'tartes-pizzas',
  sandwichs: 'tartes-pizzas',
  gateaux: 'gateaux',
  desserts: 'desserts',
  boissons: 'boissons',
  petit_dejeuner: 'petit-dejeuner',
};
const GROUP_OF_COURSE = {
  entree: 'entrees',
  dessert: 'desserts',
  'petit-dejeuner': 'petit-dejeuner',
  boisson: 'boissons',
};

function fnv(courses, subs, from, n) {
  let h = 0x811c9dc5;
  for (let i = from; i < from + n; i++) {
    h ^= courses[i] * 64 + subs[i];
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function fnvIds(ids) {
  let h = 0x811c9dc5;
  for (const id of ids) {
    const s = String(id);
    for (let i = 0; i <= s.length; i++) {
      h ^= i < s.length ? s.charCodeAt(i) : 10;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
  }
  return h >>> 0;
}

let defaultData;
function groupData() {
  const src = getGenSource();
  if (src && src.groupes !== undefined) return estObjet(src.groupes) ? src.groupes : null;
  if (defaultData === undefined) {
    try {
      defaultData = require('../../data/menus/groupes');
    } catch {
      defaultData = null;
    }
    if (!estObjet(defaultData)) defaultData = null;
  }
  return defaultData;
}

function sameGroups(d) {
  return !!d && Array.isArray(d.GROUPES) && d.GROUPES.join('|') === GROUPS.join('|');
}

/** Groupe de repli d'une case ou d'une recette : sous-catégorie, puis type de repas ; plat inconnu = végétarien. */
export function fallbackGroup(course, sub) {
  if (course === 'boisson' || sub === 'boissons') return 'boissons';
  if (course === 'petit-dejeuner') return 'petit-dejeuner';
  const bySub = GROUP_OF_SUB[sub];
  if (course === 'dessert') return bySub === 'gateaux' ? 'gateaux' : 'desserts';
  if (bySub) return bySub;
  return GROUP_OF_COURSE[course] || 'vegetarien';
}

let colCache = { core: null, col: null };

/**
 * Colonne des groupes du catalogue : Uint8Array(N), index dans GROUPS (cases retirées : valeur sans objet).
 * null si le catalogue n'est pas prêt.
 */
export function groupColumn(c = getCore()) {
  if (!c || c.status !== 'ready') return null;
  if (colCache.core === c && colCache.col && colCache.col.length === c.N) return colCache.col;
  const { N, cols } = c;
  const col = new Uint8Array(N);
  const d = groupData();
  const ok = sameGroups(d);
  const fill = (from, n, s, cle) => {
    const valid =
      ok && typeof s === 'string' && s.length === n && fnv(cols.course, cols.sub, from, n) === cle;
    for (let i = 0; i < n; i++) {
      const v = valid ? ALPHA64.indexOf(s[i]) : -1;
      col[from + i] =
        v >= 0 && v < GROUPS.length
          ? v
          : GROUPS.indexOf(
              fallbackGroup(c.COURSES[cols.course[from + i]], c.SUBS[cols.sub[from + i]])
            );
    }
  };
  fill(0, c.genN, ok ? d.gen : null, ok ? d.GEN_CLE : 0);
  if (c.mondeN > 0) fill(c.mondeBase, c.mondeN, ok ? d.monde : null, ok ? d.MONDE_CLE : 0);
  colCache = { core: c, col };
  return col;
}

let legacyCache = null;
function legacyGroups() {
  if (legacyCache) return legacyCache;
  legacyCache = new Map();
  const d = groupData();
  if (!sameGroups(d) || typeof d.ecrites !== 'string') return legacyCache;
  let list = null;
  try {
    list = require('../../data/menus/recipes.json');
  } catch {
    list = null;
  }
  const ids = arr(list).map((r) => (estObjet(r) ? r.id : ''));
  if (ids.length !== d.ecrites.length || fnvIds(ids) !== d.ECRITES_CLE) return legacyCache;
  for (let i = 0; i < ids.length; i++) {
    const v = ALPHA64.indexOf(d.ecrites[i]);
    if (v >= 0 && v < GROUPS.length) legacyCache.set(ids[i], GROUPS[v]);
  }
  return legacyCache;
}

let ingDb = null;
function ingredientDb() {
  if (!ingDb) {
    try {
      ingDb = require('../../data/menus/ingredients.json');
    } catch {
      ingDb = {};
    }
    if (!estObjet(ingDb)) ingDb = {};
  }
  return ingDb;
}

// Recette personnelle (ou absente du fichier) : type de repas, puis viande ou poisson parmi ses ingrédients.
function groupOfOwn(r) {
  if (r.course && r.course !== 'plat') return fallbackGroup(r.course, r.sub);
  if (r.side === true) return 'accompagnements';
  if (r.sub && GROUP_OF_SUB[r.sub]) return GROUP_OF_SUB[r.sub];
  const db = ingredientDb();
  let fish = false;
  for (const l of arr(r.ingredients)) {
    const f = l && db[l.key];
    if (!f || f.aisle !== 'viandes-poissons') continue;
    const al = arr(f.allergens);
    if (al.includes('poisson') || al.includes('crustaces') || al.includes('mollusques'))
      fish = true;
    else return 'viandes';
  }
  return fish ? 'poissons' : 'vegetarien';
}

/** Groupe d'une recette (catalogue g- / w-, écrite à la main ou personnelle). */
export function groupOfRecipe(r) {
  if (!estObjet(r)) return null;
  const row = typeof r.id === 'string' ? rowFromId(r.id) : -1;
  if (row >= 0) {
    const col = groupColumn();
    if (col && row < col.length) return GROUPS[col[row]];
  }
  const known = legacyGroups().get(r.id);
  return known || groupOfOwn(r);
}

/** Groupes à afficher (au moins une recette d'après le build), dans l'ordre des puces. */
export function visibleGroups() {
  const d = groupData();
  if (!sameGroups(d) || !Array.isArray(d.COMPTES)) return GROUPS.slice();
  return GROUPS.filter((_, i) => d.COMPTES[i] > 0);
}

/** Vide les caches (tests, changement de source). */
export function resetGroups() {
  colCache = { core: null, col: null };
  legacyCache = null;
  defaultData = undefined;
}
