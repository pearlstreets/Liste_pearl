// Lot Turquie : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'pate-kadaif': {
    fiche: { emoji: '🍜', aisle: 'epicerie', pricePerKgOrL: 12, pack: { qty: 500, unit: 'g', label: 'paquet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Pâte kadaïf (cheveux d\'ange)', en: 'Kataifi pastry', de: 'Kadayif-Teig (Engelshaar)', es: 'Masa kataifi',
      it: 'Pasta kataifi', pt: 'Massa kataifi', nl: 'Kataifideeg', sv: 'Kataifideg',
      ru: 'Тесто кадаиф', zh: '卡达伊夫丝状面饼', ja: 'カダイフ', ar: 'عجينة الكنافة (الكنافة الشعر)', th: 'แป้งกาดายิฟเส้นฝอย',
    },
  },
};
