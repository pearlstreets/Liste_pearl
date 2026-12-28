// Courses du foyer : remplacements d'ingrédients choisis dans les recettes (« Remplacer ») appliqués aux achats,
// lignes rangées par rayon avec leur total estimé. Fonctions pures, jamais de levée : une donnée absente ou
// ancienne laisse les lignes telles quelles.
import { estObjet, arr, AISLE_ORDER, round2 } from './util';
import { SUBSTITUTIONS, cleanSubstitutions } from './substitutions';

const entree = (de, par) => SUBSTITUTIONS.find((x) => x.de === de && x.par === par) || null;

/**
 * Recette avec les remplacements choisis ({ <clé d'origine>: <remplaçant> }) : clé du remplaçant, quantité
 * multipliée par le ratio (même unité). Recette d'origine jamais modifiée ; sans remplacement valide, la même.
 */
export function substituerRecette(recette, choix) {
  if (!estObjet(recette) || !Array.isArray(recette.ingredients) || !estObjet(choix)) return recette;
  let change = false;
  const ingredients = recette.ingredients.map((it) => {
    if (!estObjet(it) || typeof it.key !== 'string') return it;
    const e = typeof choix[it.key] === 'string' ? entree(it.key, choix[it.key]) : null;
    if (!e) return it;
    change = true;
    const q = Number(it.qty);
    return {
      ...it,
      key: e.par,
      remplace: it.key,
      qty: Number.isFinite(q) && q > 0 ? Math.round(q * e.ratio * 1000) / 1000 : it.qty,
    };
  });
  if (!change) return recette;
  const out = { ...recette, ingredients };
  // plat principal d'une recette générée : calculé sur ses ingrédients d'origine, à relire sur les nouveaux
  delete out.dp;
  return out;
}

/**
 * Recette avec les remplacements mémorisés pour elle ({ <recette>: { <clé>: <remplaçant> } }). Déjà remplacée
 * (lignes `remplace`) : rendue telle quelle, jamais deux remplacements de suite.
 */
export function recetteAvecSubstitutions(recette, substitutions) {
  if (!estObjet(recette) || !estObjet(substitutions)) return recette;
  const choix = Object.prototype.hasOwnProperty.call(substitutions, recette.id)
    ? substitutions[recette.id]
    : null;
  if (!choix || arr(recette.ingredients).some((it) => estObjet(it) && it.remplace)) return recette;
  return substituerRecette(recette, choix);
}

/**
 * Index de recettes ({ get, has }) qui rend chaque recette avec ses remplacements : à passer à
 * buildShoppingList pour que les courses achètent l'ingrédient remplacé. Sans remplacement : l'index d'origine.
 */
export function indexAvecSubstitutions(index, substitutions) {
  if (!index || typeof index.get !== 'function' || typeof index.has !== 'function') return index;
  const subs = cleanSubstitutions(substitutions);
  const ids = Object.keys(subs);
  if (!ids.length) return index;
  // catalogue complet : il le reste, le menu automatique et les suggestions choisissent d'après la recette cuisinée
  if (typeof index.withCooked === 'function')
    return index.withCooked(ids, (r) => recetteAvecSubstitutions(r, subs));
  const cache = new Map();
  return {
    get(id) {
      const r = index.get(id);
      const c = subs[id];
      if (!c || !estObjet(r)) return r;
      let v = cache.get(id);
      if (!v || v.src !== r) {
        v = { src: r, out: substituerRecette(r, c) };
        cache.set(id, v);
      }
      return v.out;
    },
    has: (id) => index.has(id),
    values: () => (typeof index.values === 'function' ? index.values() : [][Symbol.iterator]()),
    get size() {
      return index.size;
    },
  };
}

/** Le plan utilise-t-il au moins une recette avec un remplacement ? (évite de recalculer les courses sinon) */
export function planASubstitutions(plan, substitutions) {
  const subs = cleanSubstitutions(substitutions);
  if (!Object.keys(subs).length) return false;
  for (const m of arr(plan && plan.meals)) {
    if (!estObjet(m)) continue;
    if ((m.recipeId && subs[m.recipeId]) || (m.sideId && subs[m.sideId])) return true;
  }
  return false;
}

const rang = (a) => {
  const i = AISLE_ORDER.indexOf(a);
  return i < 0 ? 99 : i;
};

/**
 * Lignes rangées par rayon (ordre du magasin, AISLE_ORDER) : [{ aisle, lignes, total }]. Dans un rayon,
 * par nom (nomDe facultatif) sinon dans l'ordre reçu. total = prix estimé des lignes du rayon.
 */
export function grouperParRayon(lignes, nomDe) {
  const liste = arr(lignes).filter((l) => estObjet(l) && l.key);
  const nom = (l) => {
    if (typeof nomDe !== 'function') return '';
    try {
      return String(nomDe(l.key) || '');
    } catch {
      return '';
    }
  };
  const tri = liste
    .map((l, i) => ({ l, i, r: rang(l.aisle || 'epicerie'), n: nom(l) }))
    .sort((a, b) => a.r - b.r || (a.n && b.n ? a.n.localeCompare(b.n) : 0) || a.i - b.i);
  const out = [];
  for (const x of tri) {
    const aisle = x.l.aisle || 'epicerie';
    let g = out[out.length - 1];
    if (!g || g.aisle !== aisle) {
      g = { aisle, lignes: [], total: 0 };
      out.push(g);
    }
    g.lignes.push(x.l);
    g.total = round2(g.total + (Number(x.l.estimatedEur) > 0 ? Number(x.l.estimatedEur) : 0));
  }
  return out;
}

/**
 * Total estimé des lignes cochées (`coches` : Set ou tableau de clés ; absent = toutes) :
 * { total, n, estime } (estime = au moins un prix de repli ou une ligne sans prix).
 */
export function totalCoche(lignes, coches) {
  const set =
    coches === undefined || coches === null
      ? null
      : coches instanceof Set
        ? coches
        : new Set(arr(coches));
  let total = 0;
  let n = 0;
  let estime = false;
  for (const l of arr(lignes)) {
    if (!estObjet(l) || !l.key || (set && !set.has(l.key))) continue;
    n++;
    const e = Number(l.estimatedEur);
    if (e > 0) total += e;
    if (!l.priceKnown || l.free) estime = true;
  }
  return { total: round2(total), n, estime };
}
