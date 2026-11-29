// Lot Jamaique : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'piment-jamaique': {
    fiche: { emoji: '🫚', aisle: 'epicerie', pricePerKgOrL: 40, pack: { qty: 40, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Piment de la Jamaïque (toute-épice)', en: 'Allspice', de: 'Piment (Nelkenpfeffer)', es: 'Pimienta de Jamaica', it: 'Pimento (pepe della Giamaica)',
      pt: 'Pimenta-da-jamaica', nl: 'Piment (allspice)', sv: 'Kryddpeppar', ru: 'Душистый перец', zh: '多香果粉', ja: 'オールスパイス',
      ar: 'بهار حلو (فلفل جامايكي)', th: 'ออลสไปซ์',
    },
  },
  'queue-boeuf': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 14, pack: { qty: 1000, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Queue de bœuf', en: 'Oxtail', de: 'Ochsenschwanz', es: 'Rabo de vaca', it: 'Coda di manzo', pt: 'Rabo de boi', nl: 'Ossenstaart',
      sv: 'Oxsvans', ru: 'Говяжий хвост', zh: '牛尾', ja: '牛テール', ar: 'ذيل البقر', th: 'หางวัว',
    },
  },
};
