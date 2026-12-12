// Filtres de l'écran Recettes : un seul objet (groupe, repères santé, envies, cuisine), compté et
// affiché en puces retirables. Logique pure, sans React : testée dans __tests__/menus-filtres-recettes.test.js.
import { norm } from './util';

export const FILTRES_VIDES = Object.freeze({
  group: null,
  tags: [],
  balanced: false,
  maxTime: null,
  plentyVeg: false,
  cuisine: null,
});

/** Filtres de départ (groupe ouvert depuis une sélection, sinon aucun). */
export function filtresInitiaux(group) {
  return { ...FILTRES_VIDES, tags: [], group: typeof group === 'string' && group ? group : null };
}

/** Puces des filtres actifs, dans l'ordre de la feuille. Chaque puce : { id, kind, value }. */
export function pucesActives(f) {
  const x = f || FILTRES_VIDES;
  const out = [];
  if (x.group) out.push({ id: `group:${x.group}`, kind: 'group', value: x.group });
  if (x.balanced) out.push({ id: 'balanced', kind: 'balanced', value: true });
  if (x.maxTime) out.push({ id: `time:${x.maxTime}`, kind: 'maxTime', value: x.maxTime });
  if (x.plentyVeg) out.push({ id: 'plentyVeg', kind: 'plentyVeg', value: true });
  for (const tg of Array.isArray(x.tags) ? x.tags : [])
    if (typeof tg === 'string' && tg) out.push({ id: `tag:${tg}`, kind: 'tag', value: tg });
  if (x.cuisine) out.push({ id: `cuisine:${x.cuisine}`, kind: 'cuisine', value: x.cuisine });
  return out;
}

/** Nombre de filtres actifs (celui du bouton « Filtres (N) »). */
export function compterFiltres(f) {
  return pucesActives(f).length;
}

/** Filtres sans la puce retirée ; les autres valeurs gardent leur référence. */
export function retirerPuce(f, puce) {
  const x = f || FILTRES_VIDES;
  if (!puce) return x;
  switch (puce.kind) {
    case 'group':
      return { ...x, group: null };
    case 'balanced':
      return { ...x, balanced: false };
    case 'maxTime':
      return { ...x, maxTime: null };
    case 'plentyVeg':
      return { ...x, plentyVeg: false };
    case 'cuisine':
      return { ...x, cuisine: null };
    case 'tag':
      return { ...x, tags: (Array.isArray(x.tags) ? x.tags : []).filter((t) => t !== puce.value) };
    default:
      return x;
  }
}

/** Bascule d'une valeur : groupe, temps et cuisine n'en gardent qu'une ; les envies s'additionnent. */
export function basculer(f, kind, value) {
  const x = f || FILTRES_VIDES;
  switch (kind) {
    case 'group':
      return { ...x, group: x.group === value ? null : value };
    case 'maxTime':
      return { ...x, maxTime: x.maxTime === value ? null : value };
    case 'cuisine':
      return { ...x, cuisine: x.cuisine === value ? null : value };
    case 'balanced':
      return { ...x, balanced: !x.balanced };
    case 'plentyVeg':
      return { ...x, plentyVeg: !x.plentyVeg };
    case 'tag': {
      const cur = Array.isArray(x.tags) ? x.tags : [];
      return { ...x, tags: cur.includes(value) ? cur.filter((t) => t !== value) : [...cur, value] };
    }
    default:
      return x;
  }
}

/**
 * Historique filtré par la recherche : une semaine reste si l'un de ses plats contient les mots cherchés
 * (accents et casse ignorés). Les semaines sans plat ou mal formées ne font pas planter.
 */
export function filtrerHistorique(semaines, q, titreDe) {
  const list = Array.isArray(semaines) ? semaines : [];
  const mots = norm(q || '')
    .split(/\s+/)
    .filter(Boolean);
  if (!mots.length) return list;
  return list.filter((sem) => {
    const repas = sem && Array.isArray(sem.meals) ? sem.meals : [];
    return repas.some((x) => {
      if (!x || !x.recipeId) return false;
      let titre = '';
      try {
        titre = norm(String((titreDe && titreDe(x.recipeId)) || ''));
      } catch {
        titre = '';
      }
      return mots.every((w) => titre.includes(w));
    });
  });
}
