// Produits sans prix (« Prix sur demande ») et ajout au panier depuis la fiche produit
// (Boutiques et Rayons, même règle : screens/shop/logiqueAcheter.js).
import { prixSurDemande, panierAvecProduit } from '../screens/shop/logiqueAcheter';

const shop = { id: 7, name: 'Maison Jennah Paris', category: 'product_purchase' };
const produit = {
  id: 42,
  name: 'Élixir 100 ml',
  price: 50,
  image: 'https://x/y.jpg',
  description: 'Parfum',
};

describe('prixSurDemande', () => {
  it('vrai pour un prix nul, absent, négatif ou illisible', () => {
    expect(prixSurDemande({ price: 0 })).toBe(true);
    expect(prixSurDemande({})).toBe(true);
    expect(prixSurDemande({ price: -3 })).toBe(true);
    expect(prixSurDemande({ price: 'abc' })).toBe(true);
    expect(prixSurDemande(null)).toBe(true);
  });
  it('faux pour un vrai prix, nombre ou texte', () => {
    expect(prixSurDemande({ price: 20 })).toBe(false);
    expect(prixSurDemande({ price: '8.60' })).toBe(false);
  });
});

describe('panierAvecProduit', () => {
  it("n'ajoute jamais un produit à 0 €", () => {
    expect(
      panierAvecProduit([], shop, { id: 1, name: 'Grossiste, dès 50 flacons', price: 0 })
    ).toBeNull();
  });
  it("n'écrase jamais un panier stocké illisible", () => {
    expect(panierAvecProduit({ pas: 'un tableau' }, shop, produit)).toBeNull();
  });
  it('crée la ligne avec boutique, option, plafond et note', () => {
    const r = panierAvecProduit(null, shop, produit, {
      qty: 5,
      option: { id: 3, title: 'Ambre', stock: 2 },
      note: '  emballage cadeau ',
      detail: 'Parfumeries',
    });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      name: 'Élixir 100 ml',
      detail: 'Parfumeries',
      qty: 2,
      price: 50,
      shop: 'Maison Jennah Paris',
      shopId: 7,
      productId: 42,
      companyId: 7,
      variant: { id: 3, title: 'Ambre' },
      maxQty: 2,
      note: 'emballage cadeau',
      category: 'product_purchase',
    });
  });
  it('cumule la même option et garde les notes sans doublon', () => {
    const a = panierAvecProduit([], shop, produit, { note: 'A' });
    const b = panierAvecProduit(a, shop, produit, { qty: 2, note: 'B' });
    const c = panierAvecProduit(b, shop, produit, { note: 'A' });
    expect(c).toHaveLength(1);
    expect(c[0].qty).toBe(4);
    expect(c[0].note).toBe('A\nB');
    expect(a[0].qty).toBe(1); // panier d'entrée jamais modifié
  });
  it('sépare deux options du même produit et ignore les lignes vides', () => {
    const a = panierAvecProduit([null], shop, produit, { option: { id: 1, title: 'S' } });
    const b = panierAvecProduit(a, shop, produit, { option: { id: 2, title: 'M' } });
    expect(b).toHaveLength(2);
  });
  it('sans id produit : même nom dans la même boutique', () => {
    const p = { name: 'Savon', price: 3 };
    const a = panierAvecProduit(
      [{ name: 'savon ', shop: 'maison jennah paris', qty: 1, price: 3 }],
      shop,
      p
    );
    expect(a).toHaveLength(1);
    expect(a[0].qty).toBe(2);
  });
});
