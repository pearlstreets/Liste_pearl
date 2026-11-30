// Lot Canada : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'fromage-grains': {
    fiche: { emoji: '🧀', aisle: 'cremerie', pricePerKgOrL: 18, pack: { qty: 200, unit: 'g', label: 'sachet' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Fromage en grains (cheddar frais en crottes)', en: 'Cheese curds', de: 'Käsebruch (frischer Cheddar)', es: 'Cuajada de queso cheddar',
      it: 'Cagliata di cheddar fresco', pt: 'Coalhada de queijo cheddar', nl: 'Kaaswrongel (verse cheddar)', sv: 'Ostmassa (färsk cheddar)',
      ru: 'Сырные зёрна (свежий чеддер)', zh: '奶酪粒（新鲜切达凝乳）', ja: 'チーズカード', ar: 'خثارة جبن الشيدر الطازج', th: 'ชีสเคิร์ด (เชดดาร์สด)',
    },
  },
};
