// Recettes faites maison, lot 1 : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  presure: {
    fiche: { emoji: '🧪', aisle: 'epicerie', pricePerKgOrL: 300, pack: { qty: 20, unit: 'ml', label: 'flacon' }, pantry: true },
    noms: {
      fr: 'Présure', en: 'Rennet', de: 'Lab', es: 'Cuajo', it: 'Caglio', pt: 'Coalho', nl: 'Stremsel',
      sv: 'Löpe', ru: 'Сычужный фермент', zh: '凝乳酶', ja: 'レンネット', ar: 'منفحة', th: 'เรนเนต',
    },
  },
  'acide-citrique': {
    fiche: { emoji: '🧂', aisle: 'epicerie', pricePerKgOrL: 30, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Acide citrique', en: 'Citric acid', de: 'Zitronensäure', es: 'Ácido cítrico', it: 'Acido citrico', pt: 'Ácido cítrico',
      nl: 'Citroenzuur', sv: 'Citronsyra', ru: 'Лимонная кислота', zh: '柠檬酸', ja: 'クエン酸', ar: 'حمض الستريك', th: 'กรดซิตริก',
    },
  },
  'lait-chevre': {
    fiche: { emoji: '🥛', aisle: 'cremerie', pricePerKgOrL: 3.5, pack: { qty: 1000, unit: 'ml', label: 'bouteille' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Lait de chèvre', en: 'Goat milk', de: 'Ziegenmilch', es: 'Leche de cabra', it: 'Latte di capra', pt: 'Leite de cabra',
      nl: 'Geitenmelk', sv: 'Getmjölk', ru: 'Козье молоко', zh: '山羊奶', ja: 'ヤギ乳', ar: 'حليب الماعز', th: 'นมแพะ',
    },
  },
  'grains-kefir': {
    fiche: { emoji: '🫧', aisle: 'cremerie', pricePerKgOrL: 500, pack: { qty: 20, unit: 'g', label: 'sachet' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Grains de kéfir de lait', en: 'Milk kefir grains', de: 'Milchkefirknollen', es: 'Nódulos de kéfir de leche', it: 'Grani di kefir di latte',
      pt: 'Grãos de kefir de leite', nl: 'Melkkefirkorrels', sv: 'Mjölkkefirkorn', ru: 'Молочные кефирные грибки', zh: '牛奶开菲尔粒',
      ja: 'ミルクケフィアグレイン', ar: 'حبيبات كفير الحليب', th: 'เม็ดคีเฟอร์นม',
    },
  },
  'soja-sec': {
    fiche: { emoji: '🫘', aisle: 'epicerie', pricePerKgOrL: 5, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false, allergens: ['soja'] },
    noms: {
      fr: 'Graines de soja jaune', en: 'Dried yellow soybeans', de: 'Getrocknete gelbe Sojabohnen', es: 'Soja amarilla seca',
      it: 'Semi di soia gialla secchi', pt: 'Soja amarela seca', nl: 'Gedroogde gele sojabonen', sv: 'Torkade gula sojabönor',
      ru: 'Сухие жёлтые соевые бобы', zh: '干黄豆', ja: '乾燥大豆', ar: 'فول الصويا الأصفر المجفف', th: 'ถั่วเหลืองแห้ง',
    },
  },
  nigari: {
    fiche: { emoji: '🧂', aisle: 'epicerie', pricePerKgOrL: 50, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Nigari (chlorure de magnésium)', en: 'Nigari (magnesium chloride)', de: 'Nigari (Magnesiumchlorid)', es: 'Nigari (cloruro de magnesio)',
      it: 'Nigari (cloruro di magnesio)', pt: 'Nigari (cloreto de magnésio)', nl: 'Nigari (magnesiumchloride)', sv: 'Nigari (magnesiumklorid)',
      ru: 'Нигари (хлорид магния)', zh: '卤水（氯化镁）', ja: 'にがり', ar: 'نيغاري (كلوريد المغنيسيوم)', th: 'นิการิ (แมกนีเซียมคลอไรด์)',
    },
  },
  'gluten-ble': {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 12, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Gluten de blé', en: 'Vital wheat gluten', de: 'Weizengluten', es: 'Gluten de trigo', it: 'Glutine di frumento', pt: 'Glúten de trigo',
      nl: 'Tarwegluten', sv: 'Vetegluten', ru: 'Пшеничная клейковина', zh: '小麦谷朊粉', ja: '小麦グルテン', ar: 'غلوتين القمح', th: 'กลูเตนข้าวสาลี',
    },
  },
  'ferment-tempeh': {
    fiche: { emoji: '🧫', aisle: 'epicerie', pricePerKgOrL: 600, pack: { qty: 10, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Ferment à tempeh', en: 'Tempeh starter', de: 'Tempeh-Starterkultur', es: 'Fermento para tempeh', it: 'Starter per tempeh',
      pt: 'Fermento para tempeh', nl: 'Tempehstarter', sv: 'Tempehstarter', ru: 'Закваска для темпе', zh: '天贝发酵菌', ja: 'テンペ菌',
      ar: 'خميرة التمبيه', th: 'หัวเชื้อเทมเป้',
    },
  },
  koji: {
    fiche: { emoji: '🍚', aisle: 'epicerie', pricePerKgOrL: 20, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Riz koji', en: 'Rice koji', de: 'Reis-Koji', es: 'Arroz koji', it: 'Riso koji', pt: 'Arroz koji', nl: 'Rijstkoji',
      sv: 'Riskoji', ru: 'Рисовый кодзи', zh: '米曲', ja: '米麹', ar: 'أرز الكوجي', th: 'ข้าวโคจิ',
    },
  },
  'os-veau': {
    fiche: { emoji: '🦴', aisle: 'viandes-poissons', pricePerKgOrL: 4, pack: { qty: 1000, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Os de veau', en: 'Veal bones', de: 'Kalbsknochen', es: 'Huesos de ternera', it: 'Ossa di vitello', pt: 'Ossos de vitela',
      nl: 'Kalfsbotten', sv: 'Kalvben', ru: 'Телячьи кости', zh: '小牛骨', ja: '仔牛の骨', ar: 'عظام العجل', th: 'กระดูกลูกวัว',
    },
  },
  'clou-girofle': {
    fiche: { emoji: '🌰', aisle: 'epicerie', pricePerKgOrL: 100, pack: { qty: 30, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Clous de girofle', en: 'Cloves', de: 'Gewürznelken', es: 'Clavos de olor', it: 'Chiodi di garofano', pt: 'Cravinhos',
      nl: 'Kruidnagels', sv: 'Kryddnejlikor', ru: 'Гвоздика', zh: '丁香', ja: 'クローブ', ar: 'قرنفل', th: 'กานพลู',
    },
  },
  'foie-gras-cru': {
    fiche: { emoji: '🍽️', aisle: 'viandes-poissons', pricePerKgOrL: 60, pack: { qty: 500, unit: 'g', label: 'lobe' }, pantry: false },
    noms: {
      fr: 'Foie gras de canard cru', en: 'Raw duck foie gras', de: 'Rohe Entenstopfleber', es: 'Foie gras de pato crudo',
      it: 'Fegato grasso d\'anatra crudo', pt: 'Foie gras de pato cru', nl: 'Rauwe eendenfoie gras', sv: 'Rå ankfoie gras',
      ru: 'Сырая утиная фуа-гра', zh: '生鸭肝', ja: '生の鴨フォアグラ', ar: 'كبد البط الدهني النيء', th: 'ฟัวกราเป็ดดิบ',
    },
  },
  'foie-volaille': {
    fiche: { emoji: '🍗', aisle: 'viandes-poissons', pricePerKgOrL: 7, pack: { qty: 500, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Foies de volaille', en: 'Chicken livers', de: 'Geflügelleber', es: 'Higaditos de pollo', it: 'Fegatini di pollo',
      pt: 'Fígados de frango', nl: 'Kippenlevers', sv: 'Kycklinglever', ru: 'Куриная печень', zh: '鸡肝', ja: '鶏レバー',
      ar: 'كبد الدجاج', th: 'ตับไก่',
    },
  },
  'boyau-porc': {
    fiche: { emoji: '🌭', aisle: 'viandes-poissons', pricePerUnit: 6, pack: { qty: 1, unit: 'u', label: 'pièce' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Boyau de porc (à saucisses)', en: 'Hog casing (for sausages)', de: 'Schweinedarm (für Würste)', es: 'Tripa de cerdo (para salchichas)',
      it: 'Budello di maiale (per salsicce)', pt: 'Tripa de porco (para salsichas)', nl: 'Varkensdarm (voor worsten)',
      sv: 'Fjälster (svintarm för korv)', ru: 'Свиная черева (для колбасок)', zh: '猪肠衣（灌香肠用）', ja: '豚腸（ソーセージ用）',
      ar: 'أمعاء الخنزير (للنقانق)', th: 'ไส้หมู (สำหรับไส้กรอก)',
    },
  },
  'boyau-mouton': {
    fiche: { emoji: '🌭', aisle: 'viandes-poissons', pricePerUnit: 6, pack: { qty: 1, unit: 'u', label: 'pièce' }, pantry: false },
    noms: {
      fr: 'Boyau de mouton (à merguez)', en: 'Sheep casing (for merguez)', de: 'Schafsdarm (für Merguez)', es: 'Tripa de cordero (para merguez)',
      it: 'Budello di montone (per merguez)', pt: 'Tripa de carneiro (para merguez)', nl: 'Schapendarm (voor merguez)',
      sv: 'Fårtarm (för merguez)', ru: 'Баранья черева (для мергеза)', zh: '羊肠衣（灌梅格斯香肠用）', ja: '羊腸（メルゲーズ用）',
      ar: 'أمعاء الغنم (للمرقاز)', th: 'ไส้แกะ (สำหรับเมอร์เกซ)',
    },
  },
  'cornichon-frais': {
    fiche: { emoji: '🥒', aisle: 'fruits-legumes', pricePerKgOrL: 6, pack: { qty: 1000, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Petits concombres à cornichons', en: 'Pickling cucumbers', de: 'Einlegegurken', es: 'Pepinillos frescos para encurtir',
      it: 'Cetriolini freschi da sottaceto', pt: 'Pepininhos frescos para conserva', nl: 'Augurken (vers)', sv: 'Färska inläggningsgurkor',
      ru: 'Огурчики для засолки', zh: '腌渍用小黄瓜', ja: 'ピクルス用きゅうり', ar: 'خيار صغير للتخليل', th: 'แตงกวาดองสด',
    },
  },
  levain: {
    fiche: { emoji: '🫙', aisle: 'boulangerie', pricePerKgOrL: 15, pack: { qty: 200, unit: 'g', label: 'pot' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Levain naturel', en: 'Sourdough starter', de: 'Sauerteig-Anstellgut', es: 'Masa madre', it: 'Lievito madre', pt: 'Fermento natural',
      nl: 'Zuurdesemstarter', sv: 'Surdegsgrund', ru: 'Закваска для хлеба', zh: '天然酵种', ja: 'サワードウスターター', ar: 'خميرة طبيعية (العجين المخمر)',
      th: 'หัวเชื้อซาวร์โดว์',
    },
  },
  psyllium: {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 30, pack: { qty: 200, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Psyllium blond en poudre', en: 'Psyllium husk powder', de: 'Flohsamenschalenpulver', es: 'Psyllium en polvo', it: 'Psillio in polvere',
      pt: 'Psyllium em pó', nl: 'Psylliumvezels (poeder)', sv: 'Psylliumfrön, pulver', ru: 'Порошок подорожника (псиллиум)', zh: '车前子壳粉',
      ja: 'サイリウムパウダー', ar: 'مسحوق قشر السيليوم', th: 'ผงไซเลียมฮัสก์',
    },
  },
};
