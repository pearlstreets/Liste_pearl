import { analyseComparaison, estMeilleurPrix, dispositionPanier, textePartageComparaison } from '../screens/shop/logiqueAcheter';

describe('analyseComparaison', () => {
  const inv = [
    { name: 'A', items: [{ name: 'lait', qty: 2, price: 1.2, available: true }, { name: 'pain', qty: 1, price: 1, available: true }] },
    { name: 'B', items: [{ name: 'lait', qty: 2, price: 0.9, available: true }, { name: 'pain', qty: 1, price: null, available: false }] },
    { name: 'C', items: [{ name: 'lait', qty: 1, price: 'x', available: true }] },
  ];
  it('économie et meilleurs prix sur les articles vus dans 2 boutiques', () => {
    const r = analyseComparaison(inv);
    expect(r.meilleurs).toEqual({ lait: 0.9 });
    expect(r.economie).toBe(0.6);
    expect(r.compares).toBe(1);
  });
  it('jamais d erreur', () => {
    expect(analyseComparaison(null)).toEqual({ meilleurs: {}, economie: 0, compares: 0 });
    expect(analyseComparaison([null, { items: [null] }]).economie).toBe(0);
  });
});

describe('estMeilleurPrix', () => {
  it('compare le prix unitaire au plus petit', () => {
    expect(estMeilleurPrix({ listName: 'lait', price: 0.9 }, { lait: 0.9 })).toBe(true);
    expect(estMeilleurPrix({ listName: 'lait', price: 1.2 }, { lait: 0.9 })).toBe(false);
    expect(estMeilleurPrix({ listName: 'pain', price: 1 }, { lait: 0.9 })).toBe(false);
    expect(estMeilleurPrix(null, { lait: 1 })).toBe(false);
  });
});

describe('dispositionPanier', () => {
  it('panier garni : À acheter seulement s il reste à comparer', () => {
    expect(dispositionPanier({ nbPanier: 2, pret: true, nbAAcheter: 0 })).toEqual({ accueil: false, aAcheter: false, panierVideCourt: false, lienMenus: true });
    expect(dispositionPanier({ nbPanier: 2, pret: true, nbAAcheter: 3 }).aAcheter).toBe(true);
    expect(dispositionPanier({ nbPanier: 2, source: 'menus', pret: true, nbAAcheter: 0 }).aAcheter).toBe(true);
    // Panier garni, Ma liste vide : les Menus restent accessibles par le lien.
    expect(dispositionPanier({ nbPanier: 2, pret: true, nbAAcheter: 3 }).lienMenus).toBe(false);
    expect(dispositionPanier({ nbPanier: 2, source: 'menus', pret: true }).lienMenus).toBe(false);
  });
  it('panier vide : À acheter en tête, ou un seul état vide', () => {
    expect(dispositionPanier({ nbPanier: 0, pret: true, nbAAcheter: 1 })).toEqual({ accueil: false, aAcheter: true, panierVideCourt: true, lienMenus: false });
    expect(dispositionPanier({ nbPanier: 0, pret: true, nbAAcheter: 0 })).toEqual({ accueil: true, aAcheter: false, panierVideCourt: false, lienMenus: false });
    expect(dispositionPanier({ nbPanier: 0, source: 'menus', pret: true }).accueil).toBe(false);
  });
  it('rien de décidé avant lecture', () => {
    expect(dispositionPanier({ nbPanier: null, pret: true, nbAAcheter: 0 }).accueil).toBe(false);
    expect(dispositionPanier({ nbPanier: 0, pret: false }).accueil).toBe(false);
    expect(dispositionPanier().accueil).toBe(false);
  });
});

describe('textePartageComparaison', () => {
  it('phrase puis lien', () => {
    expect(textePartageComparaison('Bonjour', 'https://x')).toBe('Bonjour\n\nhttps://x');
    expect(textePartageComparaison('', 'https://x')).toBe('https://x');
    expect(textePartageComparaison('Seul', '')).toBe('Seul');
  });
});
