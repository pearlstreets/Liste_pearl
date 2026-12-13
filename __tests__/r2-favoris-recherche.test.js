import { chercherBoutiques, commenceUnMot, cleRecherche } from '../screens/shop/rechercheBoutiques';
import { lignesFavorisProduits, retirerFavoriProduit, lignesFavorisBoutiques } from '../screens/shop/favorisProduits';

describe('recherche des boutiques (début de mot)', () => {
  const shops = [
    { id: 1, name: 'Le Grand Tétras', address: 'Rue du Lac', products: [{ name: 'Sparadrap' }, { name: 'Comparateur' }] },
    { id: 2, name: 'Épicerie Coreewa', address: '5 rue Mouffetard, Paris', products: [] },
    { id: 3, name: 'Primeur', address: 'Lyon', products: [{ name: 'Tomates cerises' }] },
  ];
  test('« par » ne trouve plus une boutique par un morceau de mot caché', () => {
    const r = chercherBoutiques(shops, 'par');
    expect(r.boutiques.map((s) => s.id)).toEqual([2]);
    expect(r.produitParId.size).toBe(0);
  });
  test('sans accent ni casse, plusieurs mots', () => {
    expect(chercherBoutiques(shops, 'EPICERIE').boutiques.map((s) => s.id)).toEqual([2]);
    expect(chercherBoutiques(shops, 'grand tetr').boutiques.map((s) => s.id)).toEqual([1]);
    expect(chercherBoutiques(shops, 'rue mouf').boutiques.map((s) => s.id)).toEqual([2]);
  });
  test('trouvée par un produit : le produit est rendu pour être montré', () => {
    const r = chercherBoutiques(shops, 'tomate');
    expect(r.boutiques.map((s) => s.id)).toEqual([3]);
    expect(r.produitParId.get('3')).toBe('Tomates cerises');
  });
  test('recherche vide : liste telle quelle ; entrées invalides sans plantage', () => {
    expect(chercherBoutiques(shops, '  ').boutiques).toBe(shops);
    expect(chercherBoutiques(null, 'x').boutiques).toEqual([]);
    expect(chercherBoutiques([null, {}], 'x').boutiques).toEqual([]);
    expect(commenceUnMot(null, 'a')).toBe(false);
    expect(cleRecherche('  Éé  ')).toBe('ee');
  });
});

describe('Favoris > Produits', () => {
  const produits = [{ name: 'Pain de campagne', price: 2.5, shopName: 'Boulangerie' }];
  test('ordre gardé, produit du catalogue joint, ancien format texte lu, doublons fusionnés', () => {
    const l = lignesFavorisProduits([{ name: 'pain de campagne' }, 'Yaourt grec', { name: 'Pain de Campagne ' }, null, {}], produits);
    expect(l.map((x) => x.name)).toEqual(['pain de campagne', 'Yaourt grec']);
    expect(l[0].produit.shopName).toBe('Boulangerie');
    expect(l[1].produit).toBeNull();
  });
  test('retrait par nom normalisé, objets et textes', () => {
    expect(retirerFavoriProduit([{ name: 'Café' }, 'cafe', { name: 'Thé' }], 'CAFÉ')).toEqual([{ name: 'Thé' }]);
    expect(retirerFavoriProduit(null, 'x')).toEqual([]);
  });
});

describe('Favoris > Boutiques', () => {
  const shops = [{ id: 1, name: 'A' }, { id: 2, name: 'B' }];
  test('en ligne et hors ligne, ordre des favoris', () => {
    expect(lignesFavorisBoutiques(['B', 'Z', 'A', 'B'], shops)).toEqual({ enLigne: [shops[1], shops[0]], horsLigne: ['Z'] });
  });
  test('aucun favori : vide ; liste pas lue : null', () => {
    expect(lignesFavorisBoutiques([], [])).toEqual({ enLigne: [], horsLigne: [] });
    expect(lignesFavorisBoutiques(['A'], [])).toBeNull();
    expect(lignesFavorisBoutiques(null, shops)).toEqual({ enLigne: [], horsLigne: [] });
  });
});
