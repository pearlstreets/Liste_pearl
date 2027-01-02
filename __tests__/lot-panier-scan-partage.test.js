// Panier vers la vraie boutique, quantité d'un repas scanné, liste envoyée par message.
import fs from 'fs';
import path from 'path';
import { boutiqueDuGroupe } from '../lib/panier';
import { pourQuantite } from '../lib/codeBarres';
import { texteListe, LIEN_PEARL_LIST } from '../screens/list/logiqueListe';

const lire = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

describe('panier : boutique réelle', () => {
  const boutiques = [{ id: 7, name: 'Chez Léa' }, { id: 9, name: 'Primeur du Port' }];
  test('par identifiant, même si le nom a changé', () => {
    expect(boutiqueDuGroupe({ shop: 'Ancien nom', items: [{ companyId: '9' }] }, boutiques).id).toBe(9);
  });
  test('identifiant hors ligne : jamais une autre boutique du même nom', () => {
    expect(boutiqueDuGroupe({ shop: 'Chez Léa', items: [{ companyId: 99 }] }, boutiques)).toBeNull();
  });
  test('sans identifiant : nom exact', () => {
    expect(boutiqueDuGroupe({ shop: ' chez léa ', items: [{}] }, boutiques).id).toBe(7);
    expect(boutiqueDuGroupe({ shop: '', items: [] }, boutiques)).toBeNull();
    expect(boutiqueDuGroupe({ shop: 'Chez Léa', items: [] }, null)).toBeNull();
  });
  test('le panier ne lit plus le catalogue de démonstration', () => {
    expect(lire('screens/cart/CartScreen.js')).not.toMatch(/search-map/);
  });
});

describe('repas scanné : quantité', () => {
  test('ramène les valeurs pour 100 g à la quantité', () => {
    expect(pourQuantite(250, '150')).toBe(375);
    expect(pourQuantite(3.3, '150', 1)).toBe(5);
    expect(pourQuantite(250, '62,5')).toBe(156);
    expect(pourQuantite(0, '200', 1)).toBe(0);
  });
  test('quantité vide ou nulle, valeur absente : rien', () => {
    for (const g of ['', '  ', '0', 'abc', null, undefined]) expect(pourQuantite(250, g)).toBeNull();
    expect(pourQuantite(null, '100')).toBeNull();
  });
});

describe('liste envoyée par message', () => {
  test('articles à acheter seulement, avec quantité, puis le lien', () => {
    const items = [
      { id: 1, name: 'Tomates', qty: 1, unit: 'kg' },
      { id: 2, name: 'Œufs', qty: 6, unit: 'u' },
      { id: 3, name: 'Pain', qty: 1, unit: 'u' },
      { id: 4, name: 'Lait', qty: 1, unit: 'u', crossed: true },
      null,
    ];
    expect(texteListe(items, { titre: 'Courses' })).toBe(
      `Courses\n\n• 1 kg Tomates\n• 6 Œufs\n• Pain\n\nPearl List : ${LIEN_PEARL_LIST}`
    );
  });
  test('précision entre parenthèses après le nom, rien quand elle est vide', () => {
    const items = [{ id: 1, name: 'Lait', qty: 2, precision: ' demi-écrémé ' }, { id: 2, name: 'Pain', precision: '' }];
    expect(texteListe(items, { lien: '' })).toBe('• 2 Lait (demi-écrémé)\n• Pain');
  });
  test('rien à acheter : pas de message', () => {
    expect(texteListe([{ id: 1, name: 'Lait', crossed: true }])).toBe('');
    expect(texteListe(undefined)).toBe('');
  });
});

test('textes présents dans les 13 langues, variables gardées', () => {
  for (const l of ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'ru', 'sv', 'ja', 'zh', 'ar', 'th']) {
    const d = JSON.parse(lire(`locales/${l}.json`));
    for (const k of ['sendListTitle', 'sendListHint', 'sendList']) expect(d.listScreen[k]).toBeTruthy();
    expect(d.natif.scanRepasQuantite).toBeTruthy();
    expect(d.natif.scanRepasPour100).toContain('{{kcal}}');
    expect(d.natif.scanRepasGrammes).toContain('{{n}}');
  }
});
