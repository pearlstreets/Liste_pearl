// Grands classiques en trois versions : classique, halal, casher. Une seule carte par plat dans les listes, la version
// du régime choisi par la personne (classique sans régime : rien n'est jamais deviné) ; la fiche permet d'en changer.
import { estObjet, arr, norm } from './util';
import { CASHER, motCasher } from './casher';

const memeRecette = (id) => ({ halal: id, casher: id });
/** Recette classique -> ses versions. Une version absente du catalogue est ignorée. */
export const VARIANTES = {
  'raclette-complete': { halal: 'raclette-halal', casher: 'raclette-casher' },
  'tartiflette-complete': { halal: 'tartiflette-halal', casher: 'tartiflette-casher' },
  'cassoulet-complet': { halal: 'cassoulet-halal', casher: 'cassoulet-casher' },
  'choucroute-complete': { halal: 'choucroute-halal', casher: 'choucroute-casher' },
  'poule-au-pot-complete': { halal: 'poule-au-pot-halal', casher: 'poule-au-pot-casher' },
  'boeuf-bourguignon-complet': {
    halal: 'boeuf-bourguignon-halal',
    casher: 'boeuf-bourguignon-casher',
  },
  'moussaka-complete': { halal: 'moussaka-halal', casher: 'moussaka-casher' },
  'aligot-saucisse-complet': { halal: 'aligot-halal', casher: 'aligot-casher' },
  'quiche-lorraine': { halal: 'quiche-lorraine-halal', casher: 'quiche-lorraine-casher' },
  // conviennent telles quelles
  'couscous-royal': memeRecette('couscous-royal'),
  'pierrade-complete': memeRecette('pierrade-complete'),
  'pot-au-feu-complet': memeRecette('pot-au-feu-complet'),
};

const CLASSIQUES = new Map();
for (const [id, v] of Object.entries(VARIANTES))
  for (const x of [id, v.halal, v.casher]) CLASSIQUES.set(x, id);

/** Recette classique dont `id` est une version (elle-même comprise), sinon null. */
export const classiqueDe = (id) => CLASSIQUES.get(id) || null;

const versionVoulue = (diets) =>
  arr(diets).includes(CASHER) ? 'casher' : arr(diets).includes('halal-possible') ? 'halal' : null;

/** Versions à proposer sur la fiche : [{ version, id }], vide s'il n'y a rien à choisir. existe(id) -> présente au catalogue. */
export function versionsDe(id, existe) {
  const base = classiqueDe(id);
  if (!base) return [];
  const out = [
    { version: 'classique', id: base },
    { version: 'halal', id: VARIANTES[base].halal },
    { version: 'casher', id: VARIANTES[base].casher },
  ].filter((x, i) => (i === 0 || x.id !== base) && existe(x.id));
  return out.length > 1 ? out : [];
}

/** Recette à ouvrir pour ce plat selon les régimes du profil. Une version demandée par son nom s'ouvre telle quelle. */
export function versionPour(id, diets, existe) {
  const v = versionVoulue(diets);
  const cible = v && estObjet(VARIANTES[id]) ? VARIANTES[id][v] : id;
  return existe(cible) ? cible : id;
}

/** Une carte par plat : seule reste la version des régimes choisis, ou la classique. */
export function uneParPlat(recipes, diets) {
  const list = arr(recipes);
  const presents = new Set();
  for (const r of list) if (r && CLASSIQUES.has(r.id)) presents.add(r.id);
  if (!presents.size) return list;
  return list.filter(
    (r) =>
      !r ||
      !presents.has(r.id) ||
      r.id === versionPour(classiqueDe(r.id), diets, (x) => presents.has(x))
  );
}

const MOTS_HALAL = /^(halal|hallal|halaal|helal|halalt)$/;
// écritures non latines : le mot peut être collé à un autre
const AUTRES_ECRITURES =
  /حلال|كوشر|халял|кошер|清真|犹太洁食|ハラール|ハラル|コーシャ|コーシェル|ฮาลาล|โคเชอร/;
/** La recherche demande-t-elle une version (« raclette halal ») ? Les versions sont alors toutes montrées. */
export const demandeVersion = (query) => {
  const q = norm(query);
  return AUTRES_ECRITURES.test(q) || q.split(' ').some((w) => motCasher(w) || MOTS_HALAL.test(w));
};

/** Recettes à lister pour une recherche { query, filters, diets }. Un favori n'est jamais caché. */
export function cartesDe(recipes, { query, filters, diets } = {}) {
  const f = estObjet(filters) ? filters : {};
  if (f.favoritesOnly || demandeVersion(query)) return recipes;
  return uneParPlat(recipes, [...arr(diets), ...arr(f.tags)]);
}
