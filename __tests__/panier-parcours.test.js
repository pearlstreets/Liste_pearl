import {
  lireInfosBoutique,
  etatMinimum,
  boutiquesSousMinimum,
  dateIso,
  creneauxDepuisApi,
  intersecterCreneaux,
  choisirCreneaux,
  heureDebut,
  heureDebutComplete,
  restrictionsModes,
  modeImpose,
  selectionConservee,
  etageNumerique,
  fusionnerInstructions,
  lireContenance,
  prixAuKgL,
  choisirSuggestions,
  compterArticles,
} from '../screens/cart/parcours/logique';

describe('infos boutique', () => {
  it('lit minimum, adresse et coordonnées de la réponse details', () => {
    const info = lireInfosBoutique({
      status: true,
      data: {
        id: 12,
        companyName: 'ParFée',
        minimum_order_amount: '15.00',
        manual_address: { address1: '28 rue X, 69003 Lyon', lat: '45.76', lang: '4.86' },
        preparationTimes: { clickAndCollect: { preparationTimes: 30 } },
        serviceTypes: { clickAndCollect: false },
      },
    });
    expect(info).toMatchObject({ id: 12, nom: 'ParFée', minimum: 15, adresse: '28 rue X, 69003 Lyon', lat: 45.76, lng: 4.86, preparationRetrait: 30, retraitPossible: false });
  });
  it('sans minimum ou à 0 : null', () => {
    expect(lireInfosBoutique({ data: { minimum_order_amount: null } }).minimum).toBeNull();
    expect(lireInfosBoutique({ data: { minimum_order_amount: '0.00' } }).minimum).toBeNull();
    expect(lireInfosBoutique(null)).toBeNull();
  });
});

describe('minimum de commande', () => {
  it('calcule ce qui manque', () => {
    expect(etatMinimum(15, 10.5)).toEqual({ minimum: 15, manque: 4.5, atteint: false });
    expect(etatMinimum('15', 20)).toEqual({ minimum: 15, manque: 0, atteint: true });
    expect(etatMinimum(null, 3)).toBeNull();
    expect(etatMinimum(0, 3)).toBeNull();
  });
  it('liste les boutiques sous le minimum (sous-total non nul)', () => {
    const infos = { 1: { minimum: 20 }, 2: { minimum: null }, 3: { minimum: 5 } };
    const r = boutiquesSousMinimum(
      [
        { companyId: 1, shop: 'A', sousTotal: 12 },
        { companyId: 2, shop: 'B', sousTotal: 1 },
        { companyId: 3, shop: 'C', sousTotal: 8 },
        { companyId: 1, shop: 'A0', sousTotal: 0 },
      ],
      infos
    );
    expect(r).toEqual([{ companyId: 1, shop: 'A', sousTotal: 12, minimum: 20, manque: 8, atteint: false }]);
  });
});

describe('créneaux', () => {
  it('date locale AAAA-MM-JJ', () => {
    expect(dateIso(new Date(2026, 10, 3, 23, 30))).toBe('2026-11-03');
  });
  it('lit les créneaux disponibles de l\'API', () => {
    const res = { status: 'success', data: [
      { id: 'a', label: '09:00 - 10:00', available: true },
      { id: 'b', start: '10:00', end: '11:00' },
      { id: 'c', label: '11:00 - 12:00', available: false },
    ] };
    expect(creneauxDepuisApi(res)).toEqual(['09:00 - 10:00', '10:00 - 11:00']);
    expect(creneauxDepuisApi(null)).toEqual([]);
    expect(creneauxDepuisApi({ data: 'x' })).toEqual([]);
  });
  it('garde les créneaux communs, ignore les appels échoués', () => {
    expect(intersecterCreneaux([['9', '10', '11'], null, ['10', '11', '12']])).toEqual(['10', '11']);
    expect(intersecterCreneaux([null, null])).toBeNull();
  });
  it('repli sur les créneaux générés si l\'API ne donne rien', () => {
    expect(choisirCreneaux(['09:00 - 10:00'], ['08h00 - 08h30'])).toEqual({ creneaux: ['09:00 - 10:00'], source: 'api' });
    // Liste vide de l'API : aucun créneau commun ce jour, plus de faux créneaux 8h-22h.
    expect(choisirCreneaux([], ['08h00 - 08h30'])).toEqual({ creneaux: [], source: 'vide' });
    expect(choisirCreneaux(null, ['x'])).toEqual({ creneaux: ['x'], source: 'repli' });
  });
  it('heure de début complète pour cart/update-meta', () => {
    expect(heureDebutComplete('09:00 - 10:00')).toBe('09:00:00');
    expect(heureDebutComplete('18h30 - 19h00')).toBe('18:30:00');
    expect(heureDebutComplete('x')).toBeNull();
  });
  it('lit l\'heure de début des deux formats', () => {
    expect(heureDebut('09:00 - 10:00')).toBe(9);
    expect(heureDebut('18h30 - 19h00')).toBe(18);
    expect(heureDebut('')).toBeNull();
  });
});

describe('instructions d\'adresse', () => {
  it('fusionne digicode, interphone, étage et commentaire', () => {
    expect(fusionnerInstructions(
      { digicode: ' 12A4 ', interphone: 'Martin', etage: '3', commentaire: 'Sonner  deux fois' },
      { digicode: 'Digicode', interphone: 'Interphone', etage: 'Étage' }
    )).toBe('Digicode 12A4 · Interphone Martin · Étage 3 · Sonner deux fois');
  });
  it('omet les champs vides', () => {
    expect(fusionnerInstructions({ interphone: '', commentaire: 'Porte bleue' })).toBe('Porte bleue');
    expect(fusionnerInstructions({})).toBe('');
    expect(fusionnerInstructions(null)).toBe('');
  });
  it('étage numérique 0 à 100 seulement', () => {
    expect(etageNumerique('3')).toBe(3);
    expect(etageNumerique(0)).toBe(0);
    expect(etageNumerique('RDC')).toBeNull();
    expect(etageNumerique('101')).toBeNull();
    expect(etageNumerique('')).toBeNull();
  });
});

describe('prix au kilo ou au litre', () => {
  it('lit la contenance', () => {
    expect(lireContenance('Pâtes 500 g')).toEqual({ quantite: 0.5, unite: 'kg' });
    expect(lireContenance('', '6 x 33 cl')).toEqual({ quantite: 1.98, unite: 'L' });
    expect(lireContenance('1,5kg')).toEqual({ quantite: 1.5, unite: 'kg' });
    expect(lireContenance('Pomme')).toBeNull();
  });
  it('calcule le prix unitaire', () => {
    expect(prixAuKgL(2, 'Riz 500 g')).toEqual({ valeur: 4, unite: 'kg' });
    expect(prixAuKgL(1.5, 'Lait 1 L')).toEqual({ valeur: 1.5, unite: 'L' });
    expect(prixAuKgL(0, '500 g')).toBeNull();
    expect(prixAuKgL(3, 'Baguette')).toBeNull();
  });
});

describe('Et avec ceci', () => {
  const catalogue = [
    { id: 1, name: 'Pain', price: 1.2 },
    { id: 2, name: 'Beurre', price: 2.5, ventes: 3 },
    { id: 3, name: 'Confiture', price: 3, ventes: 10 },
    { id: 4, name: 'Café', price: 4 },
    { id: 5, name: 'Plat sur place', price: 9, surPlaceSeul: true },
    { id: 6, name: 'T-shirt', price: 15, options: { options: [{ id: 1 }] } },
    { id: 7, name: 'Gratuit', price: 0 },
  ];
  it('favoris, puis les plus commandés, sans doublon du panier', () => {
    const r = choisirSuggestions({ catalogue, favoris: [{ name: 'café' }], panier: [{ productId: 1 }] });
    expect(r.map((p) => p.id)).toEqual([4, 3, 2]);
  });
  it('rien sous le minimum de propositions', () => {
    expect(choisirSuggestions({ catalogue: [{ id: 1, name: 'Pain', price: 1 }], panier: [] })).toEqual([]);
  });
  it('au plus max propositions', () => {
    expect(choisirSuggestions({ catalogue, max: 2 }).length).toBe(2);
  });
  it('compte les articles', () => {
    expect(compterArticles([{ qty: 2 }, {}, null])).toBe(4);
  });
});

describe('modes de réception', () => {
  it('grise le mode refusé par une boutique, laisse les deux si inconnu', () => {
    const r = restrictionsModes([
      { nom: 'A', livraisonPossible: true, retraitPossible: false },
      { nom: 'B', livraisonPossible: null, retraitPossible: null },
    ]);
    expect(r).toEqual({ delivery: [], collect: [{ nom: 'A', seul: 'livraison' }] });
    expect(modeImpose(r, 'collect')).toBe('delivery');
    expect(modeImpose(r, 'delivery')).toBe('delivery');
    expect(restrictionsModes([{ nom: 'C' }])).toEqual({ delivery: [], collect: [] });
  });
  it("ne force rien quand aucun mode n'est possible", () => {
    const r = restrictionsModes([
      { nom: 'A', livraisonPossible: false, retraitPossible: true },
      { nom: 'B', livraisonPossible: true, retraitPossible: false },
    ]);
    expect(modeImpose(r, 'collect')).toBe('collect');
  });
});

describe('sélection du panier', () => {
  it('garde les coches des articles déjà présents, coche les nouveaux', () => {
    const avant = [{ productId: 1, name: 'a' }, { productId: 2, name: 'b' }];
    const apres = [{ productId: 2, name: 'b', qty: 3 }, { productId: 1, name: 'a' }, { productId: 3, name: 'c' }];
    expect(selectionConservee(avant, { 0: true, 1: false }, apres)).toEqual({ 0: false, 1: true, 2: true });
    expect(selectionConservee([], {}, apres)).toEqual({ 0: true, 1: true, 2: true });
  });
});
