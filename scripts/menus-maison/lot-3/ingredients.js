// Recettes faites maison, lot 3 (fast-food maison et sauces) : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  bagel: {
    fiche: { emoji: '🥯', aisle: 'boulangerie', pricePerUnit: 0.6, pack: { qty: 4, unit: 'u', label: 'lot de 4' }, pantry: false, allergens: ['gluten', 'sesame'] },
    noms: {
      fr: 'Bagel', en: 'Bagel', de: 'Bagel', es: 'Bagel', it: 'Bagel', pt: 'Bagel', nl: 'Bagel',
      sv: 'Bagel', ru: 'Бейгл', zh: '贝果', ja: 'ベーグル', ar: 'خبز بيغل', th: 'เบเกิล',
    },
  },
  'aretes-poisson': {
    fiche: { emoji: '🐟', aisle: 'viandes-poissons', pricePerKgOrL: 3, pack: { qty: 1000, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['poisson'] },
    noms: {
      fr: 'Arêtes et parures de poisson blanc', en: 'White fish bones and trimmings', de: 'Gräten und Abschnitte von Weißfisch',
      es: 'Espinas y recortes de pescado blanco', it: 'Lische e ritagli di pesce bianco', pt: 'Espinhas e aparas de peixe branco',
      nl: 'Graten en restjes van witte vis', sv: 'Ben och putsrester av vit fisk', ru: 'Кости и обрезки белой рыбы',
      zh: '白鱼骨和边角料', ja: '白身魚のアラ', ar: 'عظام وبقايا السمك الأبيض', th: 'ก้างและเศษปลาเนื้อขาว',
    },
  },
  'fumet-poisson': {
    fiche: { emoji: '🍲', aisle: 'epicerie', pricePerKgOrL: 8, pack: { qty: 500, unit: 'ml', label: 'brique' }, pantry: false, allergens: ['poisson'] },
    noms: {
      fr: 'Fumet de poisson', en: 'Fish stock', de: 'Fischfond', es: 'Fumet de pescado', it: 'Fumetto di pesce', pt: 'Caldo de peixe',
      nl: 'Visfond', sv: 'Fiskfond', ru: 'Рыбный бульон', zh: '鱼高汤', ja: '魚のだし（フュメ）', ar: 'مرق السمك', th: 'น้ำสต็อกปลา',
    },
  },
};
