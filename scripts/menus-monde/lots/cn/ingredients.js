// Lot Chine : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'porc-hache': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 10, pack: { qty: 500, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Porc haché', en: 'Minced pork', de: 'Schweinehackfleisch', es: 'Carne picada de cerdo', it: 'Carne macinata di maiale',
      pt: 'Carne de porco picada', nl: 'Varkensgehakt', sv: 'Fläskfärs', ru: 'Свиной фарш', zh: '猪肉末', ja: '豚ひき肉',
      ar: 'لحم خنزير مفروم', th: 'หมูสับ',
    },
  },
  'poitrine-porc': {
    fiche: { emoji: '🥓', aisle: 'viandes-poissons', pricePerKgOrL: 11, pack: { qty: 800, unit: 'g', label: 'pièce' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Poitrine de porc fraîche', en: 'Fresh pork belly', de: 'Frischer Schweinebauch', es: 'Panceta fresca de cerdo', it: 'Pancia di maiale fresca',
      pt: 'Entremeada de porco fresca', nl: 'Verse buikspek', sv: 'Färskt sidfläsk', ru: 'Свиная грудинка', zh: '五花肉', ja: '豚バラ肉（ブロック）',
      ar: 'لحم بطن الخنزير', th: 'หมูสามชั้น',
    },
  },
  'sauce-hoisin': {
    fiche: { emoji: '🫙', aisle: 'epicerie', pricePerKgOrL: 14, pack: { qty: 250, unit: 'ml', label: 'flacon' }, pantry: true, allergens: ['soja', 'gluten', 'sesame'] },
    noms: {
      fr: 'Sauce hoisin', en: 'Hoisin sauce', de: 'Hoisinsauce', es: 'Salsa hoisin', it: 'Salsa hoisin', pt: 'Molho hoisin',
      nl: 'Hoisinsaus', sv: 'Hoisinsås', ru: 'Соус хойсин', zh: '海鲜酱', ja: '海鮮醤（ホイシンソース）', ar: 'صلصة هويسين', th: 'ซอสฮอยซิน',
    },
  },
  'cinq-epices': {
    fiche: { emoji: '🌟', aisle: 'epicerie', pricePerKgOrL: 40, pack: { qty: 50, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Cinq-épices chinois', en: 'Chinese five-spice powder', de: 'Chinesisches Fünf-Gewürze-Pulver', es: 'Cinco especias chinas',
      it: 'Cinque spezie cinesi', pt: 'Cinco especiarias chinesas', nl: 'Chinese vijfkruidenpoeder', sv: 'Kinesisk femkryddsblandning',
      ru: 'Китайская смесь пяти специй', zh: '五香粉', ja: '五香粉', ar: 'خلطة البهارات الصينية الخمس', th: 'ผงพะโล้',
    },
  },
  'poivre-sichuan': {
    fiche: { emoji: '🌶️', aisle: 'epicerie', pricePerKgOrL: 60, pack: { qty: 50, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Poivre du Sichuan', en: 'Sichuan pepper', de: 'Szechuanpfeffer', es: 'Pimienta de Sichuan', it: 'Pepe di Sichuan',
      pt: 'Pimenta de Sichuan', nl: 'Sichuanpeper', sv: 'Szechuanpeppar', ru: 'Сычуаньский перец', zh: '花椒', ja: '花椒（ホアジャオ）',
      ar: 'فلفل سيشوان', th: 'พริกหมาล่า (ฮวาเจียว)',
    },
  },
  'feuilles-wonton': {
    fiche: { emoji: '🥟', aisle: 'surgeles', pricePerUnit: 0.08, pack: { qty: 40, unit: 'u', label: 'sachet de 40' }, pantry: false, allergens: ['gluten', 'oeuf'] },
    noms: {
      fr: 'Feuilles à raviolis chinois (wonton)', en: 'Wonton wrappers', de: 'Wan-Tan-Teigblätter', es: 'Láminas para wonton',
      it: 'Sfoglie per wonton', pt: 'Folhas para wonton', nl: 'Wontonvellen', sv: 'Wontonplattor', ru: 'Листы теста для вонтонов',
      zh: '馄饨皮', ja: 'ワンタンの皮', ar: 'رقائق عجين الونتون', th: 'แผ่นเกี๊ยว',
    },
  },
  'vinaigre-noir': {
    fiche: { emoji: '🫗', aisle: 'epicerie', pricePerKgOrL: 8, pack: { qty: 500, unit: 'ml', label: 'bouteille' }, pantry: true, allergens: ['gluten', 'sulfites'] },
    noms: {
      fr: 'Vinaigre noir chinois (Zhenjiang)', en: 'Chinese black vinegar (Zhenjiang)', de: 'Chinesischer schwarzer Essig (Zhenjiang)',
      es: 'Vinagre negro chino (Zhenjiang)', it: 'Aceto nero cinese (Zhenjiang)', pt: 'Vinagre preto chinês (Zhenjiang)',
      nl: 'Chinese zwarte azijn (Zhenjiang)', sv: 'Kinesisk svart vinäger (Zhenjiang)', ru: 'Китайский чёрный уксус (чжэньцзян)',
      zh: '镇江香醋', ja: '黒酢（鎮江香醋）', ar: 'خل صيني أسود (تشنجيانغ)', th: 'น้ำส้มสายชูดำจีน (เจิ้นเจียง)',
    },
  },
  'vin-shaoxing': {
    fiche: { emoji: '🍶', aisle: 'epicerie', pricePerKgOrL: 8, pack: { qty: 750, unit: 'ml', label: 'bouteille' }, pantry: true, allergens: ['gluten', 'sulfites'] },
    noms: {
      fr: 'Vin de Shaoxing (vin de riz chinois)', en: 'Shaoxing rice wine', de: 'Shaoxing-Reiswein', es: 'Vino de arroz Shaoxing',
      it: 'Vino di riso Shaoxing', pt: 'Vinho de arroz Shaoxing', nl: 'Shaoxing-rijstwijn', sv: 'Shaoxing-risvin', ru: 'Рисовое вино шаосин',
      zh: '绍兴料酒', ja: '紹興酒', ar: 'نبيذ الأرز شاوشينغ', th: 'เหล้าจีนเส้าซิง',
    },
  },
};
