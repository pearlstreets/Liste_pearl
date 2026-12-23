// « Recommander » : le serveur ne rend pas l'option (taille, couleur) d'une
// commande passée. Elle est redemandée ; la seule option d'une fiche est prise
// d'office. Fonctions pures.
import { optionDOffice, optionEpuisee, varianteDeLOption } from './variantes';

/** Articles à relire : vraie fiche, option inconnue. */
export const sansOptionConnue = (items) => (Array.isArray(items) ? items : []).filter((it) => it && it.productId != null && !it.variant);

/** Pose les options lues (`parProduit` = { [productId]: { options } | null }) sur les articles sans option. */
export function avecOptions(items, parProduit) {
  return items.map((it) => {
    if (!it || it.productId == null || it.variant) return it;
    const lu = parProduit[String(it.productId)];
    const options = lu && Array.isArray(lu.options) ? lu.options : [];
    if (!options.length) return it;
    const seule = optionDOffice(options);
    return seule ? { ...it, variant: varianteDeLOption(seule) } : { ...it, options };
  });
}

/** Option choisie pour l'article `id` de la feuille (une option épuisée est ignorée). */
export function choisirOption(items, id, option) {
  if (optionEpuisee(option)) return items;
  return items.map((it) => (it.id === id ? { ...it, variant: varianteDeLOption(option) } : it));
}

/** Noms des articles cochés dont l'option reste à choisir. */
export function optionsManquantes(items) {
  return items.filter((it) => it && it.selected && !it.variant && Array.isArray(it.options) && it.options.length).map((it) => it.name || '');
}
