// Lot Pays-Bas : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'chou-kale': {
    fiche: { emoji: '🥬', aisle: 'fruits-legumes', pricePerKgOrL: 8, pack: { qty: 300, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Chou kale', en: 'Kale', de: 'Grünkohl', es: 'Col rizada (kale)', it: 'Cavolo riccio (kale)', pt: 'Couve kale',
      nl: 'Boerenkool', sv: 'Grönkål', ru: 'Капуста кале', zh: '羽衣甘蓝', ja: 'ケール', ar: 'كرنب أجعد (كيل)', th: 'ผักเคล',
    },
  },
};
