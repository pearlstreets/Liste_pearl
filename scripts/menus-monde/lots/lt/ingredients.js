// Lot Pays baltes : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  kefir: {
    fiche: { emoji: '🥛', aisle: 'cremerie', pricePerKgOrL: 2.8, pack: { qty: 1000, unit: 'ml', label: 'bouteille' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Kéfir de lait', en: 'Milk kefir', de: 'Kefir', es: 'Kéfir de leche', it: 'Kefir di latte', pt: 'Kefir de leite', nl: 'Kefir',
      sv: 'Kefir', ru: 'Кефир', zh: '开菲尔发酵乳', ja: 'ケフィア', ar: 'كفير الحليب', th: 'คีเฟอร์นม',
    },
  },
  'orge-perle': {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 3.5, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Orge perlé', en: 'Pearl barley', de: 'Perlgraupen', es: 'Cebada perlada', it: 'Orzo perlato', pt: 'Cevada perolada', nl: 'Parelgort',
      sv: 'Pärlgryn', ru: 'Перловая крупа', zh: '珍珠大麦', ja: '押し麦（パールバーリー）', ar: 'شعير مقشور (لؤلؤي)', th: 'ข้าวบาร์เลย์ขัด',
    },
  },
};
