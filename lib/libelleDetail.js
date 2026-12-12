// Détail produit tel qu'il est AFFICHÉ (« Origine France · 1kg »).
// La valeur brute (« Origine France – 1kg ») reste l'identifiant : clés
// productDetails des locales, data/search-map.json, favoris enregistrés sur
// le serveur. On ne la modifie jamais, on la normalise seulement à l'écran.
const TIRETS = /\s*[–—]\s*/g;

export function normaliserDetail(detail) {
  if (detail === null || detail === undefined) return '';
  return String(detail).replace(TIRETS, ' · ');
}

// Avec `t`, traduit d'abord par la clé brute (productDetails.<valeur brute>),
// puis normalise le résultat ; sans `t`, normalise seulement.
export function libelleDetail(detail, t) {
  if (!detail) return '';
  const brut = String(detail);
  let texte = typeof t === 'function' ? t('productDetails.' + brut, { defaultValue: brut }) : brut;
  // Sous-catégorie enregistrée en anglais dans le panier (« Grocery », « Art galleries ») :
  // traduite par son slug (grocery, art_galleries), sinon la valeur reste telle quelle.
  if (typeof t === 'function' && texte === brut && /^[A-Za-z][A-Za-z &'-]*$/.test(brut)) {
    const slug = brut.toLowerCase().replace(/&/g, ' ').replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
    if (slug) texte = t('subcategories.' + slug, { defaultValue: brut });
  }
  return normaliserDetail(texte);
}
