import {
  normaliserTexte,
  aplatirProduits,
  listerRayons,
  filtrerParRayon,
  chercherProduits,
  prixAuKgLProduit,
  formatProduit,
  extraireAchats,
  produitsHabituels,
  grouperParRayon,
  articleDepuisProduit,
  basculerFavori,
  quantitesAuPanier,
} from '../lib/rayons';

const boutiques = [
  {
    id: 10,
    name: 'Épicerie Martin',
    category: 'product_purchase',
    products: [
      {
        id: 1,
        name: 'Lessive liquide 2 L',
        price: 8,
        subcategory: 'Household',
        subcategorySlug: 'household',
        description: '',
      },
      {
        id: 2,
        name: 'Céréales croustillantes 375 g',
        price: 3,
        subcategory: 'Breakfast',
        subcategorySlug: 'breakfast',
        description: '',
      },
      {
        id: 3,
        name: 'Muesli',
        price: 4.5,
        subcategory: 'Breakfast',
        subcategorySlug: 'breakfast',
        description: 'Sachet de 500 g',
      },
      {
        id: 4,
        name: 'Plat du jour',
        price: 12,
        surPlaceSeul: true,
        subcategorySlug: 'breakfast',
        subcategory: 'Breakfast',
      },
      { id: 5, name: 'Sans prix', price: 0 },
    ],
  },
  {
    id: 20,
    name: 'Maison Durand',
    products: [
      {
        id: 6,
        name: 'Eau gazeuse 6 x 50 cl',
        price: 3.6,
        subcategory: 'Drinks',
        subcategorySlug: 'drinks',
      },
      { id: 7, name: 'Pain de campagne', price: 2.4, subcategory: '', subcategorySlug: '' },
    ],
  },
];

const produits = aplatirProduits(boutiques);

describe('rayons : catalogue', () => {
  test('normaliserTexte retire accents et espaces', () => {
    expect(normaliserTexte('  Céréales   Bio ')).toBe('cereales bio');
  });

  test('aplatirProduits garde seulement les produits achetables, avec leur boutique', () => {
    expect(produits.map((p) => p.id)).toEqual([1, 2, 3, 6, 7]);
    expect(produits[0]).toMatchObject({
      shopId: 10,
      shopName: 'Épicerie Martin',
      cle: '10:1',
      category: 'product_purchase',
    });
    expect(produits[3].category).toBe('product_purchase');
  });

  test('listerRayons : vraies sous-catégories, les plus fournies d abord', () => {
    const r = listerRayons(produits);
    expect(r.map((x) => x.cle)).toEqual(['breakfast', 'drinks', 'household']);
    expect(r[0].nb).toBe(2);
    expect(filtrerParRayon(produits, 'breakfast').map((p) => p.id)).toEqual([2, 3]);
    expect(filtrerParRayon(produits, '')).toHaveLength(5);
  });

  test('chercherProduits : sans accents, plusieurs demandes séparées par des virgules', () => {
    expect(chercherProduits(produits, 'lessive').map((p) => p.id)).toEqual([1]);
    expect(chercherProduits(produits, 'cereales').map((p) => p.id)).toEqual([2]);
    expect(chercherProduits(produits, 'Lessive, céréales').map((p) => p.id)).toEqual([1, 2]);
    expect(chercherProduits(produits, 'durand').map((p) => p.id)).toEqual([6, 7]);
    expect(chercherProduits(produits, '')).toHaveLength(5);
    expect(chercherProduits(produits, 'introuvable')).toEqual([]);
  });

  test('chercherProduits : nom qui commence par la recherche en premier', () => {
    const res = chercherProduits(produits, 'breakfast muesli');
    expect(res.map((p) => p.id)).toEqual([3]);
    const tri = chercherProduits(
      [
        { id: 'a', name: 'Pain au muesli', shopName: '' },
        { id: 'b', name: 'Muesli', shopName: '' },
        { id: 'c', name: 'Granola', description: 'muesli', shopName: '' },
      ],
      'muesli'
    );
    expect(tri.map((p) => p.id)).toEqual(['b', 'a', 'c']);
  });

  test('prix au kilo ou au litre et format', () => {
    expect(prixAuKgLProduit(produits[0])).toEqual({ valeur: 4, unite: 'L' });
    expect(prixAuKgLProduit(produits[1])).toEqual({ valeur: 8, unite: 'kg' });
    expect(prixAuKgLProduit(produits[2])).toEqual({ valeur: 9, unite: 'kg' });
    expect(prixAuKgLProduit(produits[3])).toEqual({ valeur: 1.2, unite: 'L' });
    expect(prixAuKgLProduit(produits[4])).toBeNull();
    expect(formatProduit(produits[0])).toBe('2 L');
    expect(formatProduit(produits[3])).toBe('6 x 50 cl');
    expect(formatProduit(produits[2])).toBe('500 g');
    expect(formatProduit(produits[4])).toBe('');
  });
});

describe('rayons : produits habituels', () => {
  const serveur = {
    status: true,
    orders: [
      {
        order_id: 100,
        status: 'completed',
        created_at: '2026-11-20T10:00:00',
        company: { company_id: 10, company_name: 'Épicerie Martin' },
        products: [
          { product_id: 2, product_name: 'Céréales croustillantes 375 g', quantity: 1 },
          { product_id: 1, product_name: 'Lessive liquide 2 L', quantity: 1 },
        ],
      },
      {
        order_id: 101,
        status: 'completed',
        created_at: '2026-11-27T10:00:00',
        company: { company_id: 10, company_name: 'Épicerie Martin' },
        products: [{ product_id: 2, product_name: 'Céréales croustillantes 375 g', quantity: 2 }],
      },
      {
        order_id: 102,
        status: 'cancelled',
        created_at: '2026-11-28T10:00:00',
        company: { company_id: 20, company_name: 'Maison Durand' },
        products: [{ product_id: 6, product_name: 'Eau gazeuse 6 x 50 cl', quantity: 9 }],
      },
      {
        order_id: 103,
        status: 'completed',
        is_refunded: true,
        company: { company_id: 20, company_name: 'Maison Durand' },
        products: [{ product_id: 6, quantity: 9 }],
      },
    ],
  };
  const local = [
    // Déjà connue du serveur : pas comptée deux fois.
    {
      id: 1,
      date: '2026-11-27',
      marketplaceOrderIds: [101],
      items: [{ productId: 2, companyId: 10, name: 'Céréales', qty: 2 }],
    },
    // Vraie commande pas encore relue sur le serveur.
    {
      id: 2,
      date: '2026-11-29',
      marketplaceOrderIds: [104],
      items: [
        { productId: 7, companyId: 20, name: 'Pain de campagne', shop: 'Maison Durand', qty: 1 },
      ],
    },
    // Flux local sans commande serveur : ignoré.
    { id: 3, date: '2026-11-29', items: [{ productId: 6, companyId: 20, qty: 4 }] },
  ];

  test('extraireAchats : commandes réelles seulement, sans doublon', () => {
    const a = extraireAchats(serveur, local);
    expect(a.map((x) => `${x.commande}:${x.productId}:${x.qty}`)).toEqual([
      's100:2:1',
      's100:1:1',
      's101:2:2',
      'l2:7:1',
    ]);
    expect(extraireAchats(null, null)).toEqual([]);
    expect(extraireAchats({ data: [{ orders: serveur.orders }] }, [])).toHaveLength(3);
  });

  test('produitsHabituels : plus de commandes d abord, puis quantité, puis favoris', () => {
    const achats = extraireAchats(serveur, local);
    const h = produitsHabituels({ achats, favoris: [{ name: 'Muesli' }], produits });
    expect(h.map((p) => p.id)).toEqual([2, 7, 1, 3]);
    expect(h[0]).toMatchObject({ commandes: 2, quantite: 3, favori: false });
    expect(h[3]).toMatchObject({ commandes: 0, favori: true });
  });

  test('produitsHabituels : retrouve par nom et boutique, ignore une autre boutique', () => {
    const h = produitsHabituels({
      achats: [
        {
          productId: null,
          name: 'lessive liquide 2 l',
          shop: 'Epicerie Martin',
          qty: 1,
          commande: 'x',
        },
        { productId: 6, companyId: 99, name: 'Autre', shop: 'Ailleurs', qty: 3, commande: 'y' },
      ],
      produits,
    });
    expect(h.map((p) => p.id)).toEqual([1]);
  });

  test('produitsHabituels : sans historique ni favori, liste vide', () => {
    expect(produitsHabituels({ achats: [], favoris: [], produits })).toEqual([]);
  });

  test('grouperParRayon garde l ordre des produits', () => {
    const g = grouperParRayon([produits[1], produits[0], produits[2]]);
    expect(g.map((x) => [x.cle, x.produits.map((p) => p.id)])).toEqual([
      ['breakfast', [2, 3]],
      ['household', [1]],
    ]);
  });
});

describe('rayons : panier et favoris', () => {
  test('articleDepuisProduit : même forme que l onglet Boutiques', () => {
    const a = articleDepuisProduit(produits[0], {
      variant: { id: 3, title: '2 L' },
      stock: 4,
      detail: 'Maison',
    });
    expect(a).toMatchObject({
      name: 'Lessive liquide 2 L',
      qty: 1,
      price: 8,
      shop: 'Épicerie Martin',
      shopId: 10,
      companyId: 10,
      productId: 1,
      category: 'product_purchase',
      variant: { id: 3, title: '2 L' },
      maxQty: 4,
      detail: 'Maison',
    });
    expect(articleDepuisProduit(produits[1])).not.toHaveProperty('variant');
    expect(articleDepuisProduit(produits[1])).not.toHaveProperty('maxQty');
  });

  test('basculerFavori ajoute puis retire', () => {
    const un = basculerFavori([], produits[0]);
    expect(un).toEqual([{ name: 'Lessive liquide 2 L', detail: '', price: 8, unitPrice: '' }]);
    expect(basculerFavori(un, produits[0])).toEqual([]);
  });

  test('quantitesAuPanier additionne par boutique et produit', () => {
    expect(
      quantitesAuPanier([
        { productId: 1, companyId: 10, qty: 2 },
        { productId: 1, companyId: 10 },
        { name: 'x' },
      ])
    ).toEqual({ '10:1': 3 });
  });
});
