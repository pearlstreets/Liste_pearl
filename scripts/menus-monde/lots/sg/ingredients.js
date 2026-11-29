// Lot Singapour : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'aile-raie': {
    fiche: { emoji: '🐟', aisle: 'viandes-poissons', pricePerKgOrL: 18, pack: { qty: 500, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['poisson'] },
    noms: {
      fr: 'Ailes de raie', en: 'Skate wings', de: 'Rochenflügel', es: 'Alas de raya', it: 'Ali di razza', pt: 'Asas de raia',
      nl: 'Rogvleugels', sv: 'Rockvingar', ru: 'Крылья ската', zh: '鳐鱼翅', ja: 'エイのひれ', ar: 'أجنحة سمك الراي', th: 'ครีบปลากระเบน',
    },
  },
  huitre: {
    fiche: { emoji: '🦪', aisle: 'viandes-poissons', pricePerUnit: 0.9, pack: { qty: 12, unit: 'u', label: 'bourriche de 12' }, pantry: false, allergens: ['crustaces'] },
    noms: {
      fr: 'Huîtres', en: 'Oysters', de: 'Austern', es: 'Ostras', it: 'Ostriche', pt: 'Ostras', nl: 'Oesters',
      sv: 'Ostron', ru: 'Устрицы', zh: '生蚝', ja: '牡蠣', ar: 'محار', th: 'หอยนางรม',
    },
  },
};
