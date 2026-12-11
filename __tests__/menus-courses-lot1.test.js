// Courses : citron jamais apparié à un granola, plafond de prix resserré, ail sans « (gousse) » trompeur,
// « Commander » envoie dans Ma Liste les ingrédients sans produit Pearl Streets.
import fs from 'fs';
import path from 'path';
import { matchLines, plausibleOffer, singleWordFits } from '../lib/menus/pearl';
import { toListItems } from '../lib/menus/shopping';
import { getTexts } from '../lib/menus/recipes';

const P = (id, name, price) => ({ id, name, price, subcategory: 'Grocery', subcategorySlug: 'grocery' });
const shop = (id, name, products) => ({ id, name, address: '', products });
const fr = (k) => getTexts('fr').ingredientName(k);

describe('citron : un seul mot', () => {
  test('le produit commence par le mot, ou ne nomme aucun autre aliment', () => {
    expect(singleWordFits('Citron', 'Granola bio Citron & Cranberries')).toBe(false);
    expect(singleWordFits('Citron', 'Jus de citron')).toBe(false);
    expect(singleWordFits('Citron', 'Citron jaune bio')).toBe(true);
    expect(singleWordFits('Citron', 'Bio citrons de Menton')).toBe(true);
    expect(singleWordFits('Citron', 'Lot de 3 citrons')).toBe(true);
    // ingrédient de plusieurs mots : la règle ne s'applique pas
    expect(singleWordFits('Huile d\'olive', 'Bouteille huile d olive')).toBe(true);
    // équivalent du même ingrédient en tête : gardé
    expect(singleWordFits('Pâtes', 'Spaghetti n°5', ['pates', 'spaghetti'])).toBe(true);
  });
  test('matchLines : le granola au citron n\'est jamais le prix du citron, le vrai citron oui', () => {
    const shops = [
      shop(1, 'Épicerie', [P(11, 'Granola bio Citron & Cranberries', 1.9), P(12, 'Citron jaune bio', 0.8)]),
    ];
    const r = matchLines([{ key: 'citron', packs: 1 }], shops, fr);
    expect(r.covered).toEqual(['citron']);
    expect(r.byKey.citron.offers.map((o) => o.product.id)).toEqual([12]);
  });
  test('plafond : environ 4 fois la référence', () => {
    const ing = { pricePerKgOrL: 20, pack: { qty: 500, unit: 'g' } }; // référence 10 €
    expect(plausibleOffer({}, ing, 40)).toBe(true);
    expect(plausibleOffer({}, ing, 41)).toBe(false);
    const citron = { pricePerUnit: 0.5, pack: { qty: 1, unit: 'u', label: 'pièce' } }; // référence 0,50 €
    expect(plausibleOffer({}, citron, 2.5)).toBe(true);
    expect(plausibleOffer({}, citron, 8.5)).toBe(false);
  });
});

describe('Ma Liste : ail venu de Menus', () => {
  const ail = { key: 'ail', qty: 7, unit: 'u', packs: 1, packQty: 10, packUnit: 'u', packLabel: 'tête' };
  test('nom sans « (gousse) » quand la quantité compte des têtes', () => {
    const it = toListItems([ail], () => 'Ail (gousse)', [], { force: true, idGen: () => 'a' }).items[0];
    expect(it).toMatchObject({ name: 'Ail', qty: 1, unit: 'u', menusPackFor: 'Ail' });
  });
  test('ligne libre (gousses comptées une à une) : nom inchangé', () => {
    const it = toListItems([{ key: 'ail', qty: 3, unit: 'u', packs: 3, free: true }], () => 'Ail (gousse)', [], {
      force: true,
      idGen: () => 'a',
    }).items[0];
    expect(it.name).toBe('Ail (gousse)');
  });
  test('ancien article « Ail (gousse) » venu de Menus : fusionné, conditionnement gardé', () => {
    const ancien = {
      id: 'o',
      name: 'Ail (gousse)',
      qty: 1,
      unit: 'u',
      menusKey: 'ail',
      menusPack: { key: 'ail', qty: 10, unit: 'u', label: 'tête' },
      menusPackFor: 'Ail (gousse)',
    };
    const r = toListItems([ail], () => 'Ail (gousse)', [ancien], { force: true });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ name: 'Ail (gousse)', qty: 2, menusPackFor: 'Ail (gousse)' });
  });
});

describe('Commander depuis Menus > Courses', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'components', 'menus', 'ShoppingScreen.js'), 'utf8');
  // Logique partagée avec la fiche recette et Ma semaine (lot 23) : lib/menus/acheterIngredients.js.
  const lib = fs.readFileSync(path.join(__dirname, '..', 'lib', 'menus', 'acheterIngredients.js'), 'utf8');
  test('les lignes sans produit partent dans Ma Liste, avec le message « au panier, ajoutés à votre liste »', () => {
    expect(lib).toMatch(/!\(chosen && chosen\[l\.key\]\)/);
    expect(src).toMatch(/m\.sendToList\(listId, lignes\)/);
    expect(src).toMatch(/t\('courses\.orderSplit'/);
  });
});
