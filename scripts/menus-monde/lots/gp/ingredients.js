// Lot Antilles francaises : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'poudre-colombo': {
    fiche: { emoji: '🟡', aisle: 'epicerie', pricePerKgOrL: 30, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: true, allergens: ['moutarde'] },
    noms: {
      fr: 'Poudre de colombo', en: 'Colombo spice powder', de: 'Colombo-Gewürzpulver', es: 'Especias colombo en polvo', it: 'Spezie colombo in polvere',
      pt: 'Especiarias colombo em pó', nl: 'Colombokruiden', sv: 'Colombokrydda', ru: 'Смесь специй коломбо', zh: '科伦坡香料粉', ja: 'コロンボパウダー',
      ar: 'بهارات الكولومبو', th: 'ผงเครื่องเทศโคลอมโบ',
    },
  },
};
