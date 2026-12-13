// Répartition des produits favoris (KEY_FAV_PRODUCTS, [{ name, ... }]) entre
// ceux que Rayons « Mes produits préférés » peut montrer (encore vendus par
// une boutique proche, même règle que produitsHabituels : nom normalisé) et
// ceux qui ne s'y affichent plus. Fonction pure. Plus bas : lignes des pages
// Favoris > Produits et Favoris > Boutiques.
import { normaliserTexte } from '../../lib/rayons';

export function repartirFavorisProduits(favoris, produits) {
  const liste = (Array.isArray(favoris) ? favoris : []).filter((f) => f && f.name);
  const vendus = new Set(
    (Array.isArray(produits) ? produits : [])
      .map((p) => normaliserTexte(p && p.name))
      .filter(Boolean)
  );
  const visibles = [];
  const introuvables = [];
  liste.forEach((f) => {
    (vendus.has(normaliserTexte(f.name)) ? visibles : introuvables).push(f);
  });
  return { visibles, introuvables };
}

// Entrée stockée -> { name, detail } (ancien format : simple nom en texte).
function entreeFavori(f) {
  if (typeof f === 'string') return f.trim() ? { name: f.trim(), detail: '' } : null;
  if (f && typeof f === 'object' && typeof f.name === 'string' && f.name.trim()) return f;
  return null;
}

/**
 * Lignes de Favoris > Produits, dans l'ordre d'ajout : { cle, name, detail,
 * produit } où `produit` est le produit du catalogue du même nom (prix,
 * boutique) ou null s'il n'est plus vendu près de vous. Doublons de nom
 * fusionnés. Fonction pure, jamais d'exception.
 */
export function lignesFavorisProduits(favoris, produits) {
  const parNom = new Map();
  (Array.isArray(produits) ? produits : []).forEach((p) => {
    const k = normaliserTexte(p && p.name);
    if (k && !parNom.has(k)) parNom.set(k, p);
  });
  const vus = new Set();
  const out = [];
  (Array.isArray(favoris) ? favoris : []).forEach((brut) => {
    const f = entreeFavori(brut);
    if (!f) return;
    const k = normaliserTexte(f.name);
    if (!k || vus.has(k)) return;
    vus.add(k);
    out.push({ cle: k, name: f.name, detail: typeof f.detail === 'string' ? f.detail : '', produit: parNom.get(k) || null });
  });
  return out;
}

/** Favoris produits sans `nom` (objets ou anciens noms en texte, nom normalisé). */
export function retirerFavoriProduit(favoris, nom) {
  const k = normaliserTexte(nom);
  return (Array.isArray(favoris) ? favoris : []).filter((brut) => {
    const f = entreeFavori(brut);
    return f && normaliserTexte(f.name) !== k;
  });
}

/**
 * Favoris > Boutiques : { enLigne: [boutique], horsLigne: [nom] } dans l'ordre
 * des favoris (noms, KEY_FAV_SHOPS). Liste des boutiques pas encore lue :
 * null (rien n'est affirmé avant de savoir), sauf sans aucun favori.
 */
export function lignesFavorisBoutiques(favNoms, boutiques) {
  const noms = [...new Set((Array.isArray(favNoms) ? favNoms : []).map((n) => String(n || '').trim()).filter(Boolean))];
  if (!noms.length) return { enLigne: [], horsLigne: [] };
  const liste = Array.isArray(boutiques) ? boutiques : [];
  if (!liste.length) return null;
  const parNom = new Map();
  liste.forEach((b) => {
    const n = String((b && b.name) || '').trim();
    if (n && !parNom.has(n)) parNom.set(n, b);
  });
  const enLigne = [];
  const horsLigne = [];
  noms.forEach((n) => (parNom.has(n) ? enLigne.push(parNom.get(n)) : horsLigne.push(n)));
  return { enLigne, horsLigne };
}
