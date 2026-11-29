// Lot Indonesie : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'kecap-manis': {
    fiche: { emoji: '🍶', aisle: 'epicerie', pricePerKgOrL: 14, pack: { qty: 275, unit: 'ml', label: 'bouteille' }, pantry: true, allergens: ['soja', 'gluten'] },
    noms: {
      fr: 'Kecap manis (sauce soja sucrée)', en: 'Kecap manis (sweet soy sauce)', de: 'Kecap Manis (süße Sojasauce)', es: 'Kecap manis (salsa de soja dulce)',
      it: 'Kecap manis (salsa di soia dolce)', pt: 'Kecap manis (molho de soja doce)', nl: 'Ketjap manis', sv: 'Kecap manis (söt soja)',
      ru: 'Кечап манис (сладкий соевый соус)', zh: '印尼甜酱油', ja: 'ケチャップマニス（甘口醤油）', ar: 'كيتشاب مانيس (صلصة صويا حلوة)', th: 'ซีอิ๊วหวานอินโดนีเซีย',
    },
  },
  tempeh: {
    fiche: { emoji: '🟫', aisle: 'cremerie', pricePerKgOrL: 16, pack: { qty: 200, unit: 'g', label: 'bloc' }, pantry: false, allergens: ['soja'] },
    noms: {
      fr: 'Tempeh', en: 'Tempeh', de: 'Tempeh', es: 'Tempeh', it: 'Tempeh', pt: 'Tempeh', nl: 'Tempé',
      sv: 'Tempeh', ru: 'Темпе', zh: '天贝', ja: 'テンペ', ar: 'تمبيه', th: 'เทมเป้',
    },
  },
};
