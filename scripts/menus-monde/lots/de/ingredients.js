// Lot Allemagne : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  bicarbonate: {
    fiche: { emoji: '🧂', aisle: 'epicerie', pricePerKgOrL: 6, pack: { qty: 250, unit: 'g', label: 'boîte' }, pantry: true },
    noms: {
      fr: 'Bicarbonate de soude alimentaire', en: 'Baking soda', de: 'Natron', es: 'Bicarbonato de sodio', it: 'Bicarbonato di sodio',
      pt: 'Bicarbonato de sódio', nl: 'Zuiveringszout', sv: 'Bikarbonat', ru: 'Пищевая сода', zh: '小苏打', ja: '重曹',
      ar: 'بيكربونات الصوديوم', th: 'เบกกิ้งโซดา',
    },
  },
  'pain-hot-dog': {
    fiche: { emoji: '🌭', aisle: 'boulangerie', pricePerUnit: 0.4, pack: { qty: 6, unit: 'u', label: 'lot de 6' }, pantry: false, allergens: ['gluten', 'lait'] },
    noms: {
      fr: 'Pains à hot-dog', en: 'Hot dog buns', de: 'Hot-Dog-Brötchen', es: 'Panes de perrito caliente', it: 'Panini per hot dog', pt: 'Pães de cachorro-quente', nl: 'Hotdogbroodjes',
      sv: 'Korvbröd', ru: 'Булочки для хот-дога', zh: '热狗面包', ja: 'ホットドッグ用パン', ar: 'خبز الهوت دوغ', th: 'ขนมปังฮอทดอก',
    },
  },
};
