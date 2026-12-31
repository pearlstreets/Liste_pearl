// Régime « casher possible » : jugé à l'exécution sur les ingrédients, aucune étiquette n'est écrite dans les données.
// Dans le doute, la recette est exclue ; l'app ne certifie rien (« possible », comme pour le halal).
import { estObjet, arr } from './util';
import { allergenesEtDoutes, DERIVES_ALLERGENE } from './allergens';

export const CASHER = 'casher-possible';

// Ce qu'un ingrédient apporte à la recette (bits)
const INTERDIT = 1;
const VIANDE = 2;
const LAIT = 4;
const BOUILLON = 8; // peut-être de volaille ou de bœuf
const LAIT_DOUTEUX = 16; // explique l'absence de « sans lactose » (charcuterie, bouillon)

// Bêtes et poissons sans écailles interdits, plus les doutes : pintade, fumet et arêtes (poisson inconnu), présure.
// Le porc, les crustacés, les coquillages, les escargots et la gélatine se lisent sur la fiche de l'ingrédient.
const INTERDITS =
  /(^|-)(lapin|lievre|cheval|chameau|sanglier|autruche|grenouille|escargots?|sang|boudin|gelatine|presure|pintade|anguille|congre|murene|lamproie|lotte|raie|requin|roussette|silure|poisson-chat|pangasius|esturgeon|caviar|espadon|turbot|fumet|aretes|seiche|calamar|poulpe|oursin|surimi)(-|$)/;

// Recettes dont les étapes citent un aliment interdit absent des ingrédients (relevées par les tests) :
// sauce cocktail servie avec des crevettes.
const ETAPES = new Set(['sauce-cocktail-maison']);

let fiches = null;
const ficheDe = (key) => {
  if (!fiches) fiches = require('../../data/menus/ingredients.json');
  return fiches[key];
};

const memo = new Map();
/** Bits d'un ingrédient ; clé inconnue : interdit. */
export function traitsCasher(key) {
  if (memo.has(key)) return memo.get(key);
  const fiche = ficheDe(key);
  const a = allergenesEtDoutes(key, fiche);
  let v = 0;
  if (!a || a.has('porc') || a.has('crustaces') || INTERDITS.test(key)) v = INTERDIT;
  else {
    const declares = arr(fiche.allergens);
    if (key === 'bouillon') v |= BOUILLON;
    else if (declares.includes('lait') || DERIVES_ALLERGENE.lait.includes(key)) v |= LAIT;
    if (a.has('viande') && !declares.includes('poisson')) v |= VIANDE;
    if (a.has('lait')) v |= LAIT_DOUTEUX;
  }
  memo.set(key, v);
  return v;
}

/** Verdict : bits réunis des ingrédients, et étiquettes qui portent les doutes lus dans les étapes. */
export function verdictCasher(bits, { id, sansPorc, sansLactose, vegetarien }) {
  if (bits & INTERDIT || !sansPorc || ETAPES.has(id)) return false;
  const viande = bits & VIANDE || (bits & BOUILLON && !vegetarien);
  if (!viande) return true;
  // ni viande avec un laitage, ni viande quand les étapes en laissent deviner un
  return !(bits & LAIT) && (sansLactose || !!(bits & LAIT_DOUTEUX));
}

/** La recette peut-elle être cuisinée casher ? Recette personnelle : non vérifiée, donc non. */
export function estCasher(recipe, etiquettes) {
  if (!estObjet(recipe) || recipe.custom) return false;
  const cles = arr(recipe.ingredients)
    .filter((i) => estObjet(i) && i.key)
    .map((i) => i.key);
  if (!cles.length) return false;
  const tags = etiquettes || new Set(arr(recipe.tags));
  return verdictCasher(
    cles.reduce((v, k) => v | traitsCasher(k), 0),
    {
      id: recipe.id,
      sansPorc: tags.has('sans-porc'),
      sansLactose: tags.has('sans-lactose'),
      vegetarien: arr(recipe.tags).includes('vegetarien'),
    }
  );
}

const MOTS =
  /^(casher|cacher|cachere|kasher|kascher|kosher|koscher|koosjer|kosjer|kashrut|kascherut)$/;
/** Mot de recherche (déjà normalisé) qui demande du casher. */
export const motCasher = (w) => MOTS.test(w);
