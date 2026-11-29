// Lot Islande : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  skyr: {
    fiche: { emoji: '🥛', aisle: 'cremerie', pricePerKgOrL: 5.5, pack: { qty: 450, unit: 'g', label: 'pot' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Skyr nature', en: 'Plain skyr', de: 'Skyr natur', es: 'Skyr natural', it: 'Skyr bianco', pt: 'Skyr natural', nl: 'Skyr naturel',
      sv: 'Naturell skyr', ru: 'Скир натуральный', zh: '原味冰岛酸奶（Skyr）', ja: 'プレーンスキール', ar: 'سكير طبيعي (لبن آيسلندي)', th: 'สกีร์รสธรรมชาติ',
    },
  },
  'farine-seigle': {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 2.8, pack: { qty: 1000, unit: 'g', label: 'paquet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Farine de seigle', en: 'Rye flour', de: 'Roggenmehl', es: 'Harina de centeno', it: 'Farina di segale', pt: 'Farinha de centeio',
      nl: 'Roggebloem', sv: 'Rågmjöl', ru: 'Ржаная мука', zh: '黑麦粉', ja: 'ライ麦粉', ar: 'دقيق الجاودار', th: 'แป้งข้าวไรย์',
    },
  },
};
