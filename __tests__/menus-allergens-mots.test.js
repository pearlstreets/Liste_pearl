import { findAllergens } from '../lib/menus/allergens';

// Recettes personnelles : alcools, fromages et produits de boulangerie courants doivent être repérés
// (profil halal, intolérance au lactose, cœliaque), dans plusieurs langues.
describe('alcool des recettes personnelles', () => {
  test.each([
    'gin tonic',
    'poulet au cidre',
    "tiramisu à l'amaretto",
    '2 cl de tequila',
    'champagne brut',
    'prosecco',
    'liqueur de café',
    'porto rouge',
    'escalope au marsala',
    'saké',
    'mirin',
    'calvados',
    'kirsch',
    'pastis',
    'cognac',
    'eau-de-vie de poire',
    'triple sec',
    'whiskey',
    'Rotwein',
    'водка',
    'みりん',
    '料理酒',
    'ويسكي',
    'เหล้าขาว',
  ])('%s', (txt) => {
    expect(findAllergens(txt, ['alcool'])).toEqual(['alcool']);
  });
});

describe('lait des recettes personnelles', () => {
  test.each([
    'Tartiflette : reblochon, lardons',
    'parmesan râpé',
    'mozzarella',
    'emmental',
    'comté',
    'gruyère',
    'cheddar',
    'feta',
    'ricotta',
    'mascarpone',
    'chèvre frais',
    'brie de Meaux',
    'camembert',
    'roquefort',
    'raclette',
    'burrata',
    'halloumi grillé',
    'paneer',
    'crème chantilly',
    'saint-nectaire',
    'yaourt nature',
    'beurre doux',
    'gouda',
    'пармезан',
    '奶酪',
  ])('%s', (txt) => {
    expect(findAllergens(txt, ['lait'])).toEqual(['lait']);
  });
});

describe('gluten des recettes personnelles', () => {
  test.each([
    'baguette',
    'croissants',
    'brioche',
    'pâte feuilletée',
    'pâte brisée',
    'pâtes',
    'nouilles',
    'semoule',
    'couscous',
    'boulgour',
    'chapelure',
    'croûtons',
    'biscuits',
    'farine de blé',
    'seitan',
    'orge perlé',
    'seigle',
    'pizza',
    'penne',
    'pain pita',
    'naan',
    'quiche lorraine',
    'focaccia',
    'Brezel',
    'Apfel Kuchen',
    'der Teig',
    '披萨',
    '餃子',
  ])('%s', (txt) => {
    expect(findAllergens(txt, ['gluten'])).toEqual(['gluten']);
  });
});

describe('prudence conservée et faux positifs évités', () => {
  // logique déjà en place : dans le doute on alerte ("lait de coco" alerte sur le lait)
  test('les doutes restent signalés', () => {
    expect(findAllergens('lait de coco', ['lait'])).toEqual(['lait']);
    expect(findAllergens('vinaigre de vin', ['alcool'])).toEqual(['alcool']);
  });
  test.each(['tomate, courgette, poivron', 'riz basmati', 'gingembre frais', 'ginger', 'arrosez en abondance', 'sugar snaps', "huile d'olive", 'gousse de vanille bourbon', 'Küchenpapier', 'Küchenmaschine'])(
    'rien dans « %s »',
    (txt) => {
      expect(findAllergens(txt, ['alcool', 'lait', 'gluten'])).toEqual([]);
    }
  );
});
