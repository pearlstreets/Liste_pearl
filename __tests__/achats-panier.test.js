import {
  retirerArticle,
  changerQuantite,
  prixCatalogueAppliques,
  livraisonsASuivre,
  fraisEstimes,
} from '../screens/cart/parcours/logique';

const pomme = { productId: 1, companyId: 9, name: 'Pomme', shop: 'Primeur', price: 2, qty: 1 };
const poireL = {
  productId: 2,
  companyId: 9,
  name: 'Poire',
  shop: 'Primeur',
  price: 3,
  qty: 2,
  variant: { id: 'L', title: 'L' },
};
const poireS = {
  productId: 2,
  companyId: 9,
  name: 'Poire',
  shop: 'Primeur',
  price: 3,
  qty: 1,
  variant: { id: 'S', title: 'S' },
};
const libre = { name: 'Pain', shop: 'Boulangerie', price: 1.2, qty: 1 };

describe('retirerArticle', () => {
  it("retire l'article repéré par fiche et option, même si sa position a changé", () => {
    const recharge = [poireS, pomme, poireL];
    expect(retirerArticle(recharge, poireL)).toEqual([poireS, pomme]);
  });
  it('repère un article sans fiche par nom et boutique', () => {
    expect(retirerArticle([pomme, libre], { ...libre, qty: 5 })).toEqual([pomme]);
  });
  it('article absent : panier rendu tel quel (même référence)', () => {
    const p = [pomme];
    expect(retirerArticle(p, poireL)).toBe(p);
    expect(retirerArticle(p, null)).toBe(p);
    expect(retirerArticle(null, pomme)).toEqual([]);
  });
});

describe('changerQuantite', () => {
  it("change seulement l'article visé (option comprise)", () => {
    const r = changerQuantite([poireS, poireL], poireL, 1);
    expect(r[0]).toBe(poireS);
    expect(r[1].qty).toBe(3);
  });
  it('au moins 1, au plus le stock gardé (maxQty)', () => {
    expect(changerQuantite([pomme], pomme, -3)[0].qty).toBe(1);
    expect(changerQuantite([{ ...pomme, qty: 2, maxQty: 3 }], pomme, 5)[0].qty).toBe(3);
  });
  it('article absent : panier rendu tel quel', () => {
    const p = [pomme];
    expect(changerQuantite(p, libre, 1)).toBe(p);
  });
});

describe('prixCatalogueAppliques', () => {
  it('met à jour le prix changé et le signale', () => {
    const { panier, changes } = prixCatalogueAppliques([pomme, poireL, libre], {
      9: [
        { id: 1, price: '2.50' },
        { id: 2, price: 3 },
      ],
    });
    expect(panier[0].price).toBe(2.5);
    expect(panier[1]).toBe(poireL);
    expect(panier[2]).toBe(libre);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ productId: 1, price: 2.5 });
  });
  it('prix identique, invalide, nul ou fiche absente : rien ne change', () => {
    const p = [pomme];
    expect(prixCatalogueAppliques(p, { 9: [{ id: 1, price: '2.001' }] }).panier).toBe(p);
    expect(prixCatalogueAppliques(p, { 9: [{ id: 1, price: 0 }] }).changes).toEqual([]);
    expect(prixCatalogueAppliques(p, { 9: [{ id: 1, price: 'abc' }] }).changes).toEqual([]);
    expect(prixCatalogueAppliques(p, { 9: [{ id: 7, price: 4 }] }).changes).toEqual([]);
    expect(prixCatalogueAppliques(p, {}).changes).toEqual([]);
    expect(prixCatalogueAppliques(p, null).panier).toBe(p);
  });
});

describe('livraisonsASuivre', () => {
  const finis = ['delivered', 'cancelled'];
  it('garde les livraisons en cours seulement, au plus max', () => {
    const cmds = [
      { id: 1, mode: 'delivery', deliveryStatus: 'assigned' },
      { id: 2, mode: 'collect', deliveryStatus: 'assigned' },
      { id: 3, mode: 'delivery', deliveryStatus: 'delivered' },
      { id: 4, mode: 'delivery' },
      { id: 5, mode: 'delivery', deliveryStatus: 'picked_up' },
      { id: 6, mode: 'delivery', deliveryStatus: 'cancelled' },
      { id: 7, mode: 'delivery', deliveryStatus: 'pending' },
    ];
    expect(livraisonsASuivre(cmds, finis).map((o) => o.id)).toEqual([1, 5, 7]);
    expect(livraisonsASuivre(cmds, finis, 2).map((o) => o.id)).toEqual([1, 5]);
  });
  it('entrées invalides : liste vide', () => {
    expect(livraisonsASuivre(null, finis)).toEqual([]);
    expect(livraisonsASuivre([null, undefined], null)).toEqual([]);
  });
});

describe('fraisEstimes', () => {
  it('livraison offerte : 0 est un frais valide', () => {
    expect(fraisEstimes(0)).toBe(0);
    expect(fraisEstimes('0')).toBe(0);
    expect(fraisEstimes('0.00')).toBe(0);
  });
  it('frais positifs gardés', () => {
    expect(fraisEstimes(4.9)).toBe(4.9);
    expect(fraisEstimes('3.5')).toBe(3.5);
  });
  it('absents ou invalides : null', () => {
    expect(fraisEstimes(undefined)).toBeNull();
    expect(fraisEstimes(null)).toBeNull();
    expect(fraisEstimes('')).toBeNull();
    expect(fraisEstimes('abc')).toBeNull();
    expect(fraisEstimes(-2)).toBeNull();
    expect(fraisEstimes(NaN)).toBeNull();
  });
});
