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
};
