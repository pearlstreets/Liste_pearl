// Filtres de l'écran Recettes : un seul objet (groupe, repères santé, envies, cuisine), compté et
// affiché en puces retirables. Logique pure, sans React : testée dans __tests__/menus-filtres-recettes.test.js.
import { norm } from './util';

export const FILTRES_VIDES = Object.freeze({
  group: null,
  pays: null, // code du pays (paysIci.js)
  repas: null, // 'matin' | 'plat' | 'dessert' (REPAS_PAYS)
  tags: [],
  balanced: false,
  maxTime: null,
  plentyVeg: false,
  cuisine: null,
  maxCost: null, // euros par portion au plus
  maxKcal: null, // kcal par portion au plus
  minProtein: null, // grammes de protéines par portion au moins
  tri: 'pertinence',
});

// Choix proposés dans la feuille (une valeur à la fois par rangée).
export const COUTS_PORTION = [2, 3, 5];
export const KCALS_PORTION = [400, 600, 800];
export const PROTEINES_PORTION = [20, 30];
export const TRIS = ['pertinence', 'prix', 'temps', 'proteines'];
const triValide = (v) => (TRIS.includes(v) ? v : 'pertinence');

/** Filtres de départ (groupe ouvert depuis une sélection, sinon aucun). */
export function filtresInitiaux(group) {
  return { ...FILTRES_VIDES, tags: [], group: typeof group === 'string' && group ? group : null };
}

/** Puces des filtres actifs, dans l'ordre de la feuille. Chaque puce : { id, kind, value }. */
export function pucesActives(f) {
  const x = f || FILTRES_VIDES;
  const out = [];
  if (x.group) out.push({ id: `group:${x.group}`, kind: 'group', value: x.group });
  if (x.pays) out.push({ id: `pays:${x.pays}`, kind: 'pays', value: x.pays });
  if (x.repas) out.push({ id: `repas:${x.repas}`, kind: 'repas', value: x.repas });
  if (x.balanced) out.push({ id: 'balanced', kind: 'balanced', value: true });
  if (x.maxTime) out.push({ id: `time:${x.maxTime}`, kind: 'maxTime', value: x.maxTime });
  if (x.plentyVeg) out.push({ id: 'plentyVeg', kind: 'plentyVeg', value: true });
  for (const tg of Array.isArray(x.tags) ? x.tags : [])
    if (typeof tg === 'string' && tg) out.push({ id: `tag:${tg}`, kind: 'tag', value: tg });
  if (x.cuisine) out.push({ id: `cuisine:${x.cuisine}`, kind: 'cuisine', value: x.cuisine });
  if (x.maxCost > 0) out.push({ id: `cost:${x.maxCost}`, kind: 'maxCost', value: x.maxCost });
  if (x.maxKcal > 0) out.push({ id: `kcal:${x.maxKcal}`, kind: 'maxKcal', value: x.maxKcal });
  if (x.minProtein > 0) out.push({ id: `prot:${x.minProtein}`, kind: 'minProtein', value: x.minProtein });
  if (triValide(x.tri) !== 'pertinence') out.push({ id: `tri:${x.tri}`, kind: 'tri', value: x.tri });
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
    case 'pays':
      return { ...x, pays: null };
    case 'repas':
      return { ...x, repas: null };
    case 'balanced':
      return { ...x, balanced: false };
    case 'maxTime':
      return { ...x, maxTime: null };
    case 'plentyVeg':
      return { ...x, plentyVeg: false };
    case 'cuisine':
      return { ...x, cuisine: null };
    case 'maxCost':
      return { ...x, maxCost: null };
    case 'maxKcal':
      return { ...x, maxKcal: null };
    case 'minProtein':
      return { ...x, minProtein: null };
    case 'tri':
      return { ...x, tri: 'pertinence' };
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
    case 'maxCost':
      return { ...x, maxCost: x.maxCost === value ? null : value };
    case 'maxKcal':
      return { ...x, maxKcal: x.maxKcal === value ? null : value };
    case 'minProtein':
      return { ...x, minProtein: x.minProtein === value ? null : value };
    case 'tri':
      return { ...x, tri: triValide(value) };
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

/**
 * Résultats affinés par le prix par portion et triés (prix, temps, protéines) : tableau de références de
 * searchCatalog (>= 0 : case du catalogue ; < 0 : legacy[-v - 1]). cols : colonnes du catalogue { cost (dixièmes
 * d'euro par personne), time (pas de 5 min), prot (g), prix (facultatif : prix par personne exact affiché sur les
 * cartes, en euros, lib/menus/prixCatalogue.js ; prioritaire sur cost) }, absentes = inconnues. infoLegacy(recette) ->
 * { cout, temps, prot, kcal } pour les recettes écrites à la main. Valeur inconnue : jamais écartée, triée en
 * dernier. kcal maximales et protéines minimales : appliquées ici aux recettes écrites à la main (les cases du
 * catalogue sont déjà filtrées par searchCatalog). Sans aucun de ces filtres ni tri : les références reçues.
 */
export function affinerResultats(refs, legacy, filtres, cols, infoLegacy) {
  const f = filtres || FILTRES_VIDES;
  const maxC = Number(f.maxCost) > 0 ? Number(f.maxCost) : 0;
  const maxK = Number(f.maxKcal) > 0 ? Number(f.maxKcal) : 0;
  const minP = Number(f.minProtein) > 0 ? Number(f.minProtein) : 0;
  const tri = triValide(f.tri);
  const src = refs && typeof refs.length === 'number' ? refs : [];
  if (!maxC && !maxK && !minP && tri === 'pertinence') return src;
  const c = cols || {};
  const leg = Array.isArray(legacy) ? legacy : [];
  const n = src.length;
  const vals = [];
  for (let i = 0; i < n; i++) {
    const v = src[i];
    let cout = 0;
    let temps = 0;
    let prot = 0;
    if (v >= 0) {
      // prix exact affiché (cols.prix, euros) dès qu'il est calculé, sinon l'arrondi au dixième de la colonne
      if (c.prix && v < c.prix.length) cout = c.prix[v] > 0 ? c.prix[v] : 0;
      else cout = c.cost && c.cost[v] > 0 ? c.cost[v] / 10 : 0;
      temps = c.time && c.time[v] > 0 ? c.time[v] * 5 : 0;
      prot = c.prot && c.prot[v] > 0 ? c.prot[v] : 0;
    } else {
      const r = leg[-v - 1];
      let info = null;
      try {
        info = r && typeof infoLegacy === 'function' ? infoLegacy(r) : null;
      } catch {
        info = null;
      }
      if (info) {
        cout = Number(info.cout) > 0 ? Number(info.cout) : 0;
        temps = Number(info.temps) > 0 ? Number(info.temps) : 0;
        prot = Number(info.prot) > 0 ? Number(info.prot) : 0;
        const kcal = Number(info.kcal) > 0 ? Number(info.kcal) : 0;
        if (maxK && kcal && kcal > maxK) continue;
        if (minP && prot && prot < minP) continue;
      }
    }
    if (maxC && cout > maxC) continue;
    vals.push({ v, i, cout, temps, prot });
  }
  const inconnu = (x) => (x > 0 ? x : Infinity);
  if (tri === 'prix') vals.sort((a, b) => inconnu(a.cout) - inconnu(b.cout) || a.i - b.i);
  else if (tri === 'temps') vals.sort((a, b) => inconnu(a.temps) - inconnu(b.temps) || a.i - b.i);
  else if (tri === 'proteines') vals.sort((a, b) => b.prot - a.prot || a.i - b.i);
  return vals.map((x) => x.v);
}
