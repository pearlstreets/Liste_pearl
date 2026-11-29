// Lot Belgique : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  moule: {
    fiche: { emoji: '🦪', aisle: 'viandes-poissons', pricePerKgOrL: 6, pack: { qty: 1000, unit: 'g', label: 'filet' }, pantry: false, allergens: ['crustaces'] },
    noms: {
      fr: 'Moules', en: 'Mussels', de: 'Miesmuscheln', es: 'Mejillones', it: 'Cozze', pt: 'Mexilhões', nl: 'Mosselen',
      sv: 'Blåmusslor', ru: 'Мидии', zh: '青口贝', ja: 'ムール貝', ar: 'بلح البحر', th: 'หอยแมลงภู่',
    },
  },
  'sucre-perle': {
    fiche: { emoji: '🍬', aisle: 'epicerie', pricePerKgOrL: 7, pack: { qty: 300, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Sucre perlé', en: 'Pearl sugar', de: 'Hagelzucker', es: 'Azúcar perlado', it: 'Granella di zucchero', pt: 'Açúcar pérola',
      nl: 'Parelsuiker', sv: 'Pärlsocker', ru: 'Жемчужный сахар', zh: '珍珠糖', ja: 'パールシュガー', ar: 'سكر اللؤلؤ', th: 'น้ำตาลเม็ดไข่มุก',
    },
  },
};
