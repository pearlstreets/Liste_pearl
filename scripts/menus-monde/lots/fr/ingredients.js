// Lot France : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'sucre-glace': {
    fiche: { emoji: '🍚', aisle: 'epicerie', pricePerKgOrL: 2.5, pack: { qty: 500, unit: 'g', label: 'paquet' }, pantry: true },
    noms: {
      fr: 'Sucre glace', en: 'Icing sugar', de: 'Puderzucker', es: 'Azúcar glas', it: 'Zucchero a velo', pt: 'Açúcar em pó',
      nl: 'Poedersuiker', sv: 'Florsocker', ru: 'Сахарная пудра', zh: '糖粉', ja: '粉砂糖', ar: 'سكر بودرة', th: 'น้ำตาลไอซิ่ง',
    },
  },
  'pralines-roses': {
    fiche: { emoji: '🌸', aisle: 'epicerie', pricePerKgOrL: 22, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: false, allergens: ['fruits-a-coque'] },
    noms: {
      fr: 'Pralines roses', en: 'Pink pralines (sugar-coated almonds)', de: 'Rosa Pralinen (gebrannte Mandeln)', es: 'Garrapiñadas rosas de almendra',
      it: 'Pralines rosa (mandorle caramellate)', pt: 'Pralinés cor-de-rosa (amêndoas caramelizadas)', nl: 'Roze pralines (gebrande amandelen)',
      sv: 'Rosa pralinerade mandlar', ru: 'Розовое пралине (засахаренный миндаль)', zh: '粉红糖衣杏仁', ja: 'ピンクプラリーヌ（砂糖がけアーモンド）',
      ar: 'برالين وردي (لوز مكرمل)', th: 'อัลมอนด์เคลือบน้ำตาลสีชมพู',
    },
  },
  'biscuits-cuiller': {
    fiche: { emoji: '🥖', aisle: 'epicerie', pricePerKgOrL: 9, pack: { qty: 200, unit: 'g', label: 'paquet' }, pantry: false, allergens: ['gluten', 'oeuf'] },
    noms: {
      fr: 'Biscuits à la cuillère', en: 'Ladyfingers', de: 'Löffelbiskuits', es: 'Bizcochos de soletilla', it: 'Savoiardi', pt: 'Palitos de la Reine',
      nl: 'Lange vingers', sv: 'Savoiardikex', ru: 'Печенье савоярди', zh: '手指饼干', ja: 'フィンガービスケット', ar: 'بسكويت الأصابع', th: 'บิสกิตเลดี้ฟิงเกอร์',
    },
  },
  'fruits-confits': {
    fiche: { emoji: '🍒', aisle: 'epicerie', pricePerKgOrL: 16, pack: { qty: 200, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['sulfites'] },
    noms: {
      fr: 'Fruits confits', en: 'Candied fruit', de: 'Kandierte Früchte', es: 'Frutas confitadas', it: 'Canditi', pt: 'Frutas cristalizadas',
      nl: 'Gekonfijt fruit', sv: 'Kanderad frukt', ru: 'Цукаты', zh: '蜜饯水果', ja: 'フルーツの砂糖漬け', ar: 'فواكه مسكرة', th: 'ผลไม้เชื่อม',
    },
  },
  'creme-marrons': {
    fiche: { emoji: '🌰', aisle: 'epicerie', pricePerKgOrL: 12, pack: { qty: 500, unit: 'g', label: 'boîte' }, pantry: false },
    noms: {
      fr: 'Crème de marrons', en: 'Sweet chestnut spread', de: 'Maronencreme', es: 'Crema de castañas', it: 'Crema di marroni', pt: 'Creme de castanha',
      nl: 'Kastanjecrème', sv: 'Kastanjkräm', ru: 'Каштановый крем', zh: '栗子酱', ja: 'マロンクリーム', ar: 'كريمة الكستناء', th: 'ครีมเกาลัด',
    },
  },
  'farine-complete': {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 2.2, pack: { qty: 1000, unit: 'g', label: 'paquet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Farine complète (T150)', en: 'Wholemeal flour', de: 'Weizenvollkornmehl', es: 'Harina integral', it: 'Farina integrale', pt: 'Farinha integral',
      nl: 'Volkorenmeel', sv: 'Fullkornsvetemjöl', ru: 'Цельнозерновая пшеничная мука', zh: '全麦面粉', ja: '全粒粉', ar: 'دقيق القمح الكامل', th: 'แป้งโฮลวีต',
    },
  },
  'farine-epeautre': {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 4.5, pack: { qty: 1000, unit: 'g', label: 'paquet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: "Farine d'épeautre", en: 'Spelt flour', de: 'Dinkelmehl', es: 'Harina de espelta', it: 'Farina di farro spelta', pt: 'Farinha de espelta',
      nl: 'Speltmeel', sv: 'Dinkelmjöl', ru: 'Мука из спельты', zh: '斯佩尔特小麦粉', ja: 'スペルト小麦粉', ar: 'دقيق الحنطة الإسبلتية', th: 'แป้งสเปลต์',
    },
  },
};

// Ingrédients des repas de fête et des petits déjeuners (24/12/2026)
Object.assign(module.exports, require('./ingredients-fetes.js'));

// Ingrédients des grands classiques manquants (25/12/2026)
Object.assign(module.exports, require('./ingredients-classiques.js'));

// Seconde vague de classiques (25/12/2026)
Object.assign(module.exports, require('./ingredients-classiques-2.js'));
