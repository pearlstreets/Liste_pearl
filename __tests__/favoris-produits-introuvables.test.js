import { repartirFavorisProduits } from '../screens/shop/favorisProduits';

describe('repartirFavorisProduits', () => {
  const produits = [{ name: 'Pain de campagne' }, { name: 'Café Moulu' }];

  test('sépare favoris encore vendus et favoris introuvables (nom normalisé)', () => {
    const favoris = [{ name: 'pain de campagne' }, { name: 'Café moulu ' }, { name: 'Yaourt grec' }];
    const r = repartirFavorisProduits(favoris, produits);
    expect(r.visibles.map((f) => f.name)).toEqual(['pain de campagne', 'Café moulu ']);
    expect(r.introuvables.map((f) => f.name)).toEqual(['Yaourt grec']);
  });

  test('entrées invalides ignorées, jamais de plantage', () => {
    expect(repartirFavorisProduits(null, undefined)).toEqual({ visibles: [], introuvables: [] });
    const r = repartirFavorisProduits([null, {}, { name: 'X' }], [null]);
    expect(r.introuvables).toEqual([{ name: 'X' }]);
  });
});
