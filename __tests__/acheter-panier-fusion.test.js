// Acheter : Comparer fusionné dans le Panier (« À acheter »), contrat de navigation
// et articles déjà au panier non proposés deux fois.
import {
  SEGMENT_COMPARER,
  SEGMENT_PANIER,
  SEGMENT_BOUTIQUES,
  SOURCE_LISTE,
  SOURCE_MENUS,
  SEGMENTS_ACHETER,
  segmentValable,
  sourceDemandee,
  aAcheterDemande,
  routeDOnglet,
  destinationSegmentMenus,
  actionVersAcheter,
} from '../app/onglets';
import { separerAuPanier, nomsArticle } from '../screens/shop/logiqueAcheter';
import { matchProduct, SEUIL_SUR } from '../lib/matchProduct';

describe('demandes de l’ancien segment Comparer', () => {
  test('SEGMENT_COMPARER reste exporté et ouvre le Panier', () => {
    expect(SEGMENT_COMPARER).toBe('comparer');
    expect(SEGMENTS_ACHETER).not.toContain(SEGMENT_COMPARER);
    expect(segmentValable(SEGMENT_COMPARER, null)).toBe(SEGMENT_PANIER);
  });
  test('ancienne route products : Panier, Ma liste, À acheter', () => {
    const r = routeDOnglet('products');
    expect(r.name).toBe('acheter');
    expect(segmentValable(r.params.segment, null)).toBe(SEGMENT_PANIER);
    expect(sourceDemandee(r.params)).toBe(SOURCE_LISTE);
    expect(aAcheterDemande(r.params)).toBe(true);
  });
  test("'shop' de Menus : Panier, source Menus, À acheter", () => {
    const d = destinationSegmentMenus('shop');
    expect(segmentValable(d.params.segment, null)).toBe(SEGMENT_PANIER);
    expect(sourceDemandee(d.params)).toBe(SOURCE_MENUS);
    expect(aAcheterDemande(d.params)).toBe(true);
  });
  test("navigate('products') réécrit vers Acheter, segment comparer normalisé en panier", () => {
    const a = actionVersAcheter({ type: 'NAVIGATE', payload: { name: 'products', params: { source: 'menus' } } });
    expect(a.payload.name).toBe('acheter');
    expect(segmentValable(a.payload.params.segment, null)).toBe(SEGMENT_PANIER);
    expect(sourceDemandee(a.payload.params)).toBe(SOURCE_MENUS);
  });
  test("'cart' ouvre le Panier sans défiler vers À acheter", () => {
    const r = routeDOnglet('cart');
    expect(segmentValable(r.params.segment, null)).toBe(SEGMENT_PANIER);
    expect(aAcheterDemande(r.params)).toBe(false);
    expect(aAcheterDemande({ segment: SEGMENT_PANIER, vue: 'commandes', n: 1 })).toBe(false);
  });
  test('source donnée seule : À acheter', () => {
    expect(aAcheterDemande({ source: 'liste' })).toBe(true);
    expect(aAcheterDemande({ segment: SEGMENT_BOUTIQUES })).toBe(false);
    expect(aAcheterDemande({ source: 'x' })).toBe(false);
    expect(aAcheterDemande(null)).toBe(false);
    expect(aAcheterDemande(undefined)).toBe(false);
  });
});

describe('separerAuPanier', () => {
  const trouver = (noms, lignes) => matchProduct(noms, lignes, { seuil: SEUIL_SUR });
  const liste = [{ name: 'lait', qty: 1 }, { name: 'tomates', qty: 2 }, null];
  test('panier vide, illisible ou sans fonction : tout reste à acheter', () => {
    expect(separerAuPanier(liste, null, trouver).aAcheter.map((i) => i.name)).toEqual(['lait', 'tomates']);
    expect(separerAuPanier(liste, '{oups', trouver).auPanier).toEqual([]);
    expect(separerAuPanier(liste, [{ name: 'Lait' }], null).aAcheter).toHaveLength(2);
    expect(separerAuPanier(null, [], trouver)).toEqual({ aAcheter: [], auPanier: [], signature: '' });
  });
  test('article dont un produit du panier est le rapprochement sûr : déjà au panier', () => {
    const panier = JSON.stringify([{ name: 'Lait demi-écrémé 1L', qty: 1, price: 1.2 }]);
    const r = separerAuPanier(liste, panier, trouver);
    expect(r.auPanier.map((i) => i.name)).toEqual(['lait']);
    expect(r.aAcheter.map((i) => i.name)).toEqual(['tomates']);
    expect(r.signature).toBe('lait');
  });
  test('la signature ne dépend que de la répartition', () => {
    const a = separerAuPanier(liste, [{ name: 'Lait entier', qty: 1 }], trouver).signature;
    const b = separerAuPanier(liste, [{ name: 'Lait entier', qty: 3 }, { name: 'Savon' }], trouver).signature;
    expect(a).toBe(b);
  });
  test('une erreur du rapprochement laisse l’article à acheter', () => {
    const r = separerAuPanier(liste, [{ name: 'X' }], () => { throw new Error('x'); });
    expect(r.aAcheter).toHaveLength(2);
  });
  test('nomsArticle : noms français équivalents d’un article de Menus', () => {
    expect(nomsArticle({ name: 'x', matchFor: 'x', matchNames: ['a', 'b'] })).toEqual(['a', 'b']);
    expect(nomsArticle({ name: 'lait' })).toBe('lait');
    expect(nomsArticle(null)).toBe('');
  });
});
