// Recherche exacte par ingrédients cités (« pâtes steak haché », photo de ce que l'on a) : les recettes gardées
// contiennent tous les ingrédients cités, et aucune autre viande ni autre poisson quand l'un d'eux est cité.
import { arr, estObjet, norm } from './util';
import { comprendre } from './demander';

const RAYON_VIANDES = 'viandes-poissons';
const DE_BASE = /^(?:sel|poivre|eau|sucre|huile)(?:-|$)/;
const AUTRES_VIANDES = ['crevette']; // au rayon surgelés

/** true si la clé est une viande, une charcuterie, un poisson ou un fruit de mer. */
export function estViande(cle, ingredients) {
  const ing = estObjet(ingredients) ? ingredients[cle] : null;
  return AUTRES_VIANDES.includes(cle) || !!(ing && ing.aisle === RAYON_VIANDES);
}

/**
 * groupes : [[clés]] (un groupe par ingrédient cité, l'une de ses clés suffit).
 * -> { requiredIngredients, excludedIngredients }. Le placard (sel, huile, épices) n'est exigé qu'avec
 * `placard` (texte tapé : « poulet curry »), sauf sel, poivre, huile, eau et sucre.
 */
export function filtresExacts(groupes, ingredients, { placard = false } = {}) {
  const ings = estObjet(ingredients) ? ingredients : {};
  const cites = arr(groupes).filter((g) => arr(g).length);
  const cles = new Set(cites.flat());
  const libre = (k) => ings[k] && ings[k].pantry && !(placard && !DE_BASE.test(k));
  const requis = cites.filter((g) => !g.every(libre));
  const avecViande = cites.some((g) => g.some((k) => estViande(k, ings)));
  return {
    requiredIngredients: requis,
    excludedIngredients: avecViande
      ? [...new Set([...Object.keys(ings), ...AUTRES_VIANDES])].filter(
          (k) => estViande(k, ings) && !cles.has(k)
        )
      : [],
  };
}

/**
 * Texte tapé dans la recherche par mots-clés, fait seulement d'ingrédients (au moins deux, ou la viande hachée
 * seule) -> { query, filters, groupes } ; sinon null (recherche habituelle).
 * noms : [{ key, name }] dans la langue. Ne lève jamais.
 */
export function rechercheExacte(texte, { lexique, noms, ingredients } = {}) {
  try {
    const i = comprendre(texte, { domaine: 'recettes', lexique, ingredients: noms });
    const groupes = arr(i.groupesIng);
    if (!groupes.length || arr(i.restants).length || Object.keys(i.filtres || {}).length) return null;
    const nomDe = new Map(arr(noms).map((x) => [x.key, norm(x.name)]));
    // Un seul ingrédient : recherche habituelle (« spaghetti » cherche les spaghettis), sauf la viande hachée,
    // dont les autres noms (« steak haché ») ne sont dans aucun titre.
    if (groupes.length === 1 && groupes[0].join() !== 'boeuf-hache') return null;
    // Noms du catalogue : le classement met en tête les titres qui les citent.
    const query = groupes
      .filter((g) => g.length === 1)
      .map((g) => nomDe.get(g[0]) || '')
      .join(' ')
      .trim();
    return { query, filters: filtresExacts(groupes, ingredients, { placard: true }), groupes };
  } catch {
    return null;
  }
}

/**
 * Bouton « Recettes avec ce que j'ai » : les aliments écrits dans la barre, sinon ceux du frigo, cherchés comme après
 * une photo. saisie : intention lue dans la barre (ou null). -> intention ; inchangée s'il n'y a aucun aliment.
 */
export function avecMesAliments(intention, { saisie, fridge } = {}) {
  const ecrits = saisie && !saisie.negation ? arr(saisie.ingredients) : [];
  const ingredients = ecrits.length ? ecrits : arr(fridge);
  if (!ingredients.length) return intention;
  const groupes = ecrits.length ? arr(saisie.groupesIng) : [];
  return {
    ...intention,
    mode: 'frigo',
    vide: false,
    avecFrigo: false,
    photo: true,
    filtres: {},
    restants: [],
    ingredients,
    groupesIng: groupes.length ? groupes : ingredients.map((k) => [k]),
  };
}

/** Recettes trouvées à partir des ingrédients cités : l'IA n'a rien à y remplacer. */
export function reponseExacte(intention, rep) {
  const n = intention && intention.groupesIng ? intention.groupesIng.length : 0;
  if (!n || !rep || rep.vide || rep.cle === 'rep.relache' || !(rep.actions || []).length) return false;
  if ((intention.restants || []).length) return false; // une question ou des mots non compris : l'IA répond mieux
  return intention.mode === 'frigo' || (intention.mode === 'chercher' && n >= 2);
}
