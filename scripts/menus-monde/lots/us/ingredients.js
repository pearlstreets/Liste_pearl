// Lot Etats-Unis : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'ailes-poulet': {
    fiche: { emoji: '🍗', aisle: 'viandes-poissons', pricePerKgOrL: 6, pack: { qty: 1000, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Ailes de poulet', en: 'Chicken wings', de: 'Hähnchenflügel', es: 'Alitas de pollo', it: 'Ali di pollo', pt: 'Asas de frango',
      nl: 'Kippenvleugels', sv: 'Kycklingvingar', ru: 'Куриные крылышки', zh: '鸡翅', ja: '手羽先', ar: 'أجنحة الدجاج', th: 'ปีกไก่',
    },
  },
  'travers-porc': {
    fiche: { emoji: '🍖', aisle: 'viandes-poissons', pricePerKgOrL: 9, pack: { qty: 1000, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Travers de porc', en: 'Pork spare ribs', de: 'Schweinerippchen (Spareribs)', es: 'Costillas de cerdo', it: 'Costine di maiale',
      pt: 'Entrecosto de porco', nl: 'Varkensribben (spareribs)', sv: 'Revbensspjäll av fläsk', ru: 'Свиные рёбрышки', zh: '猪肋排',
      ja: '豚スペアリブ', ar: 'أضلاع لحم الخنزير', th: 'ซี่โครงหมู',
    },
  },
};
