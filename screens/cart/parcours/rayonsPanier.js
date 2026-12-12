// Rayons des articles déjà au panier : les suggestions du panier restent dans ces rayons.
// `qtes` = { 'shopId:productId': quantité } (useQuantitesPanier), `produits` = produits à plat
// des boutiques (champ `cle` identique). Rend un Set de clés de rayon.
import { cleRayon } from '../../../lib/rayons';

export function rayonsDuPanier(produits, qtes) {
  const out = new Set();
  const q = qtes || {};
  (Array.isArray(produits) ? produits : []).forEach((p) => {
    if (p && p.cle && q[p.cle] > 0) {
      const cle = cleRayon(p);
      if (cle) out.add(cle);
    }
  });
  return out;
}

// Panier non vide ?
export function panierNonVide(qtes) {
  return Object.values(qtes || {}).some((n) => n > 0);
}
