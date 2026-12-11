// Nombre de paquets d'un produit de boutique à prendre pour couvrir un besoin
// de la liste ({ qty, unit }). Sans unité, ou à la pièce : la quantité telle
// quelle. En poids ou en volume : besoin / contenance du produit (lue dans son
// nom ou sa description), arrondi au paquet supérieur ; contenance illisible
// ou d'une autre famille : 1 paquet. Jamais 500 paquets pour « 500 g ».
import { lireContenance } from '../screens/cart/parcours/logique';

const PAQUETS_MAX = 99;

// Unité de la liste ramenée en kg ou en L.
const UNITES = {
  mg: { f: 0.000001, u: 'kg' },
  g: { f: 0.001, u: 'kg' },
  kg: { f: 1, u: 'kg' },
  ml: { f: 0.001, u: 'L' },
  cl: { f: 0.01, u: 'L' },
  dl: { f: 0.1, u: 'L' },
  l: { f: 1, u: 'L' },
};

const A_LA_PIECE = new Set(['', 'u', 'piece', 'pieces', 'pc', 'pcs']);

const sansAccent = (s) =>
  String(s == null ? '' : s)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function paquetsPourBesoin(besoin, produit) {
  const b = besoin && typeof besoin === 'object' ? besoin : {};
  const qty = Number(b.qty);
  const quantite = Number.isFinite(qty) && qty > 0 ? qty : 1;
  const unite = sansAccent(b.unit);
  if (A_LA_PIECE.has(unite)) return quantite;
  const u = UNITES[unite];
  if (!u) return 1;
  const p = produit && typeof produit === 'object' ? produit : {};
  const c = lireContenance(p.name, p.description);
  if (!c || c.unite !== u.u || !(c.quantite > 0)) return 1;
  const n = Math.ceil((quantite * u.f) / c.quantite - 1e-9);
  return Math.max(1, Math.min(PAQUETS_MAX, n || 1));
}
