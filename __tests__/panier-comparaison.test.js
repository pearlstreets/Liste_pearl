// « Comparer ce panier » : équivalents par nom, totaux à articles égaux, passage dans une autre boutique, « Annuler ».
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(() => Promise.resolve(null)), setItem: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('../services/api', () => ({ apiGet: jest.fn() }));

import { articlesAComparer, chercherDansBoutique, chiffrer, classer, comparable, equivalent, formatsProches, modesBoutique, prendreOffre, annulerOffre, raisonRefus, occupes } from '../screens/cart/parcours/comparaison';

const huile = { name: "Huile d'olive", detail: '1 L', price: 13.4, qty: 1, shop: 'A', companyId: 1, shopId: 1, productId: 10, category: 'product_purchase' };
const pates = { name: 'Pâtes complètes', detail: '500 g', price: 2, qty: 3, shop: 'A', companyId: 1, shopId: 1, productId: 11, category: 'product_purchase' };
const riz = { name: 'Riz basmati', detail: '1 kg', price: 4, qty: 1, shop: 'B', companyId: 2, shopId: 2, productId: 20, category: 'product_purchase' };
const B = { id: 2, name: 'B', products: [
  { id: 21, name: "Huile d'olive", description: '1 L', price: 11 },
  { id: 22, name: "Huile d'olive", description: '1 L', price: 10.5 },
  { id: 23, name: "Huile d'olive", description: '50 cl', price: 3 },
  { id: 24, name: "Huile d'olive", description: '1 L', price: 1, surPlaceSeul: true },
  { id: 25, name: "Huile d'olive", description: '1 L', price: 1, options: { options: [{ id: 1 }] } },
].map((p) => ({ options: { options: [] }, ...p })) };
const tous = (p) => Object.fromEntries(p.map((_, i) => [i, true]));
const offreB = (panier, sel = tous(panier)) => { const a = articlesAComparer(panier, sel); return chiffrer(chercherDansBoutique(B, a), a, occupes(panier, sel)); };

test('meilleur équivalent : même format, achetable, le moins cher', () => {
  const [a] = articlesAComparer([huile], { 0: true });
  expect(equivalent(a, B.products).id).toBe(22);
});

test('formats', () => {
  expect(formatsProches({ quantite: 1, unite: 'L' }, { quantite: 0.5, unite: 'L' })).toBe(false);
  expect(formatsProches({ quantite: 1, unite: 'L' }, { quantite: 1, unite: 'kg' })).toBe(false);
  expect(formatsProches(null, { quantite: 1, unite: 'kg' })).toBe(true);
});

test('totaux à articles égaux : non trouvé exclu des deux côtés, déjà sur place compté', () => {
  const o = offreB([huile, pates, riz]);
  expect(o).toMatchObject({ trouves: 2, total: 3, ici: 17.4, labas: 14.5, ecart: -2.9 });
  expect(o.lignes[1].prixLabas).toBeNull();
  expect(o.lignes[2].deja).toBe(true);
});

test('rien à changer : pas d\'offre', () => {
  expect(offreB([riz])).toBeNull();
  expect(chiffrer(null, [])).toBeNull();
});

test('seuls les articles cochés et simples sont comparés', () => {
  expect(articlesAComparer([huile, pates], { 1: true })).toHaveLength(1);
  [{ commande: 5 }, { composition: {} }, { bloque: 'epuise' }, { category: 'food_drink' }, { price: 0 }, { productId: null }, { variant: { id: 3, title: 'M' } }]
    .forEach((x) => expect(comparable({ ...huile, ...x })).toBe(false));
});

test('classement : mode choisi, puis articles trouvés, puis prix', () => {
  const o = (id, trouves, ecart, delivery) => ({ id, trouves, ecart, modes: { delivery, km: null } });
  expect(classer([o(1, 3, -5, false), o(2, 2, -9, true), o(3, 3, 1, null), o(4, 3, -1, true)], 'delivery').map((x) => x.id)).toEqual([4, 3, 2]);
});

test('modes : inconnus sans information, jamais inventés', () => {
  expect(modesBoutique(null, null, null, false)).toMatchObject({ delivery: null, collect: null, drive: null });
  expect(modesBoutique({ livraisonPossible: true, retraitPossible: false }, null, null, true)).toMatchObject({ delivery: true, collect: false, drive: false });
});

test('prendre puis annuler : quantités, provenance et autres articles gardés', () => {
  const achat = [{ listId: 'l1', nom: 'huile', t: 5 }];
  const base = [{ ...huile, qty: 2, achat }, pates, riz];
  const { panier, journal } = prendreOffre(base, offreB(base));
  expect(panier).toHaveLength(3);
  expect(panier.find((x) => x.productId === 22)).toMatchObject({ qty: 2, companyId: 2, shop: 'B', price: 10.5, achat });
  const retour = annulerOffre(panier, journal);
  expect(retour).toHaveLength(3);
  expect(retour.find((x) => x.productId === 10)).toMatchObject({ qty: 2, price: 13.4, achat });
  expect(retour.some((x) => x.productId === 22)).toBe(false);
});

test('article déjà présent dans la boutique : quantités cumulées puis rendues', () => {
  const deja = { name: "Huile d'olive", detail: '1 L', price: 10.5, qty: 1, shop: 'B', companyId: 2, shopId: 2, productId: 22, category: 'product_purchase' };
  const base = [{ ...huile, qty: 2, achat: [{ listId: 'l1', nom: 'huile', t: 5 }] }, deja];
  const { panier, journal } = prendreOffre(base, offreB(base));
  expect(panier).toHaveLength(1);
  expect(panier[0].qty).toBe(3);
  const retour = annulerOffre(panier, journal);
  expect(retour.find((x) => x.productId === 22)).toMatchObject({ qty: 1 });
  expect(retour.find((x) => x.productId === 22).achat).toBeUndefined();
  expect(retour.find((x) => x.productId === 10).qty).toBe(2);
});

test('article retiré ou parti en commande entre-temps : pas touché', () => {
  const o = offreB([huile]);
  const vide = [pates];
  expect(prendreOffre(vide, o)).toEqual({ panier: vide, journal: [] });
  const enCommande = [{ ...huile, commande: 9 }];
  expect(prendreOffre(enCommande, o).panier).toBe(enCommande);
});

test('raison d\'un mode grisé', () => {
  const t = (c, o) => `${c}|${(o && o.boutique) || ''}`;
  const b = { nom: 'A', livraisonPossible: false, retraitPossible: true, driveActif: false, connu: true };
  expect(raisonRefus('delivery', [b], false, t)).toBe('commande.retraitUniquement|A');
  expect(raisonRefus('collect', [b], false, t)).toBe('');
  expect(raisonRefus('drive', [b], false, t)).toBe('panierCmp.sansDrive|A');
  expect(raisonRefus('drive', [{ ...b, driveActif: true }], true, t)).toBe('');
  expect(raisonRefus('drive', [{ ...b, connu: false }], false, t)).toBe('');
});

test('équivalent déjà au panier : stock dépassé, refusé ou décoché, l\'article reste où il est', () => {
  const chezB = { name: "Huile d'olive", detail: '1 L', price: 10.5, qty: 1, shop: 'B', companyId: 2, shopId: 2, productId: 22, category: 'product_purchase' };
  const ok = offreB([{ ...huile, qty: 3 }, chezB]);
  [{ maxQty: 2 }, { bloque: 'epuise' }].forEach((x) => {
    const base = [{ ...huile, qty: 3 }, { ...chezB, ...x }];
    expect(offreB(base)).toBeNull();
    expect(prendreOffre(base, ok)).toEqual({ panier: base, journal: [] }); // devenu impossible entre-temps
  });
  expect(offreB([huile, chezB], { 0: true })).toBeNull();
  expect(offreB([{ ...huile, qty: 3 }, { ...chezB, maxQty: 4 }])).not.toBeNull();
});

test('options inconnues ou vente fermée : jamais proposé', () => {
  const [a] = articlesAComparer([huile], { 0: true });
  const p = { id: 9, name: "Huile d'olive", description: '1 L', price: 5, options: { options: [] } };
  expect(equivalent(a, [p]).id).toBe(9);
  expect(equivalent(a, [{ ...p, options: undefined }])).toBeNull();
  expect(equivalent(a, [{ ...p, venteFermee: true }])).toBeNull();
});

test('boutique ni livrable ni à retirer : écartée', () => {
  expect(classer([{ id: 1, trouves: 1, ecart: 0, modes: { delivery: false, collect: false } }], 'delivery')).toEqual([]);
});

describe('option unique', () => {
  const unique = (title, stock = null) => ({ options: { options: [{ id: '1', title, stock }] } });
  const plateau = { ...huile, name: 'Plateau rond doré', detail: 'Décoration', price: 42, productId: 30, variant: { id: '1', title: 'Modèle unique' }, maxQty: 10 };
  const chezC = (...produits) => ({ id: 3, name: 'C', products: produits.map((p, i) => ({ id: 31 + i, name: 'Plateau rond doré', description: '', price: 40, ...p })) });
  const offre = (panier, boutique) => { const a = articlesAComparer(panier, tous(panier)); return chiffrer(chercherDansBoutique(boutique, a), a, occupes(panier, tous(panier))); };

  test('« Modèle unique » comparé, option et stock gardés, puis annulé', () => {
    const base = [{ ...plateau, qty: 2 }];
    const { panier, journal } = prendreOffre(base, offre(base, chezC(unique('Modèle unique', 5))));
    expect(panier).toHaveLength(1);
    expect(panier[0]).toMatchObject({ companyId: 3, productId: 31, qty: 2, price: 40, maxQty: 5, variant: { id: '1', title: 'Modèle unique' } });
    expect(annulerOffre(panier, journal)).toMatchObject([{ productId: 30, qty: 2, variant: { id: '1' }, maxQty: 10 }]);
  });

  test('stock insuffisant ou épuisé : pas d\'offre', () => {
    expect(offre([{ ...plateau, qty: 2 }], chezC(unique('Modèle unique', 1)))).toBeNull();
    expect(offre([plateau], chezC(unique('Modèle unique', 0)))).toBeNull();
  });

  test('taille ou couleur jamais échangée', () => {
    expect(comparable({ ...plateau, variant: { id: '1', title: '38' } })).toBe(false);
    expect(offre([plateau], chezC(unique('Noir')))).toBeNull();
  });

  test('contenance de l\'option comparée comme un format', () => {
    const vin = [{ ...plateau, variant: { id: '1', title: 'Bouteille 75 cl' } }];
    expect(offre(vin, chezC(unique('Magnum 150 cl')))).toBeNull();
    expect(offre(vin, chezC(unique('Bouteille 75 cl')))).toMatchObject({ trouves: 1, labas: 40 });
  });
});

test('même titre : reconnu malgré une marque en capitales, format toujours exigé', () => {
  const [a] = articlesAComparer([{ ...huile, name: 'OHSATO Natto Umaigaichiban 151,2 g', detail: '' }], { 0: true });
  const p = (id, name) => ({ id, name, price: 4.2, options: { options: [] } });
  expect(equivalent(a, [p(1, 'Ohsato natto umaigaichiban 151,2g')]).id).toBe(1);
  expect(equivalent(a, [p(2, 'OHSATO Natto Umaigaichiban 300 g')])).toBe(null);
  expect(equivalent(a, [p(3, 'OHSATO Tofu 151,2 g'), null])).toBe(null);
});
