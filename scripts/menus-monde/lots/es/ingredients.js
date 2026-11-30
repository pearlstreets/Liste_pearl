// Lot Espagne : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  safran: {
    fiche: { emoji: '🌼', aisle: 'epicerie', pricePerKgOrL: 9000, pack: { qty: 1, unit: 'g', label: 'dosettes' }, pantry: true },
    noms: {
      fr: 'Safran (pistils ou poudre)', en: 'Saffron', de: 'Safran', es: 'Azafrán', it: 'Zafferano', pt: 'Açafrão (estigmas)', nl: 'Saffraan',
      sv: 'Saffran', ru: 'Шафран', zh: '藏红花', ja: 'サフラン', ar: 'زعفران', th: 'หญ้าฝรั่น',
    },
  },
  poulpe: {
    fiche: { emoji: '🐙', aisle: 'viandes-poissons', pricePerKgOrL: 18, pack: { qty: 1000, unit: 'g', label: 'pièce' }, pantry: false, allergens: ['crustaces'] },
    noms: {
      fr: 'Poulpe', en: 'Octopus', de: 'Oktopus (Krake)', es: 'Pulpo', it: 'Polpo', pt: 'Polvo', nl: 'Octopus',
      sv: 'Bläckfisk (åttaarmad)', ru: 'Осьминог', zh: '章鱼', ja: 'タコ', ar: 'أخطبوط', th: 'ปลาหมึกยักษ์',
    },
  },
  'encre-seiche': {
    fiche: { emoji: '🦑', aisle: 'viandes-poissons', pricePerKgOrL: 400, pack: { qty: 8, unit: 'g', label: 'lot de 2 sachets' }, pantry: false, allergens: ['crustaces'] },
    noms: {
      fr: 'Encre de seiche', en: 'Cuttlefish ink', de: 'Sepiatinte', es: 'Tinta de sepia', it: 'Nero di seppia', pt: 'Tinta de choco', nl: 'Inktvisinkt',
      sv: 'Sepiabläck', ru: 'Чернила каракатицы', zh: '墨鱼汁', ja: 'イカ墨', ar: 'حبر الحبار', th: 'หมึกปลาหมึก',
    },
  },
  'pimientos-padron': {
    fiche: { emoji: '🫑', aisle: 'fruits-legumes', pricePerKgOrL: 16, pack: { qty: 250, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Piments de Padrón', en: 'Padrón peppers', de: 'Padrón-Paprika', es: 'Pimientos de Padrón', it: 'Peperoncini di Padrón', pt: 'Pimentos de Padrón', nl: 'Padrónpepers',
      sv: 'Padrónpaprikor', ru: 'Перцы падрон', zh: '帕德龙小青椒', ja: 'パドロン（小型ピーマン）', ar: 'فلفل بادرون', th: 'พริกปาดรอน',
    },
  },
};
