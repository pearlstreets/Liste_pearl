// Répartition des produits favoris (KEY_FAV_PRODUCTS, [{ name, ... }]) entre
// ceux que Rayons « Mes produits préférés » peut montrer (encore vendus par
// une boutique proche, même règle que produitsHabituels : nom normalisé) et
// ceux qui ne s'y affichent plus. Fonction pure.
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
