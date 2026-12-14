// Recettes faites maison, lot 9 (recettes reportees du lot 8) : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  andouillette: {
    fiche: { emoji: '🌭', aisle: 'viandes-poissons', pricePerUnit: 2.5, pack: { qty: 4, unit: 'u', label: 'lot de 4' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Andouillette', en: 'Andouillette (French tripe sausage)', de: 'Andouillette (französische Kuttelwurst)', es: 'Andouillette (salchicha de callos)',
      it: 'Andouillette (salsiccia di trippa)', pt: 'Andouillette (salsicha de tripas)', nl: 'Andouillette (Franse pensworst)', sv: 'Andouillette (fransk innanmätskorv)',
      ru: 'Андуйетт (французская колбаска из рубца)', zh: '法式猪肚肠', ja: 'アンドゥイエット（豚の内臓ソーセージ）', ar: 'نقانق الأندويت الفرنسية', th: 'ไส้กรอกอองดุยเย็ต',
    },
  },
  crozets: {
    fiche: { emoji: '🍝', aisle: 'epicerie', pricePerKgOrL: 8, pack: { qty: 400, unit: 'g', label: 'sachet' }, pantry: true, allergens: ['gluten', 'oeuf'] },
    noms: {
      fr: 'Crozets (petites pâtes carrées de Savoie)', en: 'Crozets (small square pasta from Savoy)', de: 'Crozets (kleine quadratische Nudeln aus Savoyen)',
      es: 'Crozets (pasta cuadrada pequeña de Saboya)', it: 'Crozets (piccola pasta quadrata della Savoia)', pt: 'Crozets (massa quadrada pequena da Saboia)',
      nl: 'Crozets (kleine vierkante pasta uit Savoie)', sv: 'Crozets (små fyrkantiga pastabitar från Savojen)', ru: 'Крозе (маленькая квадратная паста из Савойи)',
      zh: '萨瓦方形小面片', ja: 'クロゼ（サヴォワ地方の四角い小型パスタ）', ar: 'كروزيه (معكرونة مربعة صغيرة من سافوا)', th: 'โครเซ่ (พาสต้าสี่เหลี่ยมเล็กจากซาวัว)',
    },
  },
  'filet-boeuf': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 50, pack: { qty: 600, unit: 'g', label: '4 tournedos' }, pantry: false },
    noms: {
      fr: 'Filet de bœuf (tournedos)', en: 'Beef fillet (tournedos)', de: 'Rinderfilet (Tournedos)', es: 'Solomillo de ternera (tournedós)',
      it: 'Filetto di manzo (tournedos)', pt: 'Lombo de vaca (tornedó)', nl: 'Ossenhaas (tournedos)', sv: 'Oxfilé (tournedos)',
      ru: 'Говяжья вырезка (турнедо)', zh: '牛里脊（菲力）', ja: '牛ヒレ肉（トゥルヌド）', ar: 'فيليه لحم البقر (تورنيدو)', th: 'เนื้อสันในวัว (ตูร์เนโด)',
    },
  },
  madere: {
    fiche: { emoji: '🍷', aisle: 'boissons', pricePerKgOrL: 15, pack: { qty: 750, unit: 'ml', label: 'bouteille' }, pantry: true, allergens: ['sulfites'] },
    noms: {
      fr: 'Vin de Madère', en: 'Madeira wine', de: 'Madeirawein', es: 'Vino de Madeira', it: 'Vino Madera', pt: 'Vinho da Madeira',
      nl: 'Madeirawijn', sv: 'Madeiravin', ru: 'Вино мадера', zh: '马德拉酒', ja: 'マデイラ酒', ar: 'نبيذ ماديرا', th: 'ไวน์มาเดรา',
    },
  },
  'tete-veau': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 12, pack: { qty: 1200, unit: 'g', label: 'roulée' }, pantry: false },
    noms: {
      fr: 'Tête de veau roulée', en: "Rolled calf's head", de: 'Gerollter Kalbskopf', es: 'Cabeza de ternera enrollada', it: 'Testina di vitello arrotolata',
      pt: 'Cabeça de vitela enrolada', nl: 'Gerolde kalfskop', sv: 'Rullat kalvhuvud', ru: 'Рулет из телячьей головы', zh: '小牛头肉卷',
      ja: '仔牛の頭肉のロール', ar: 'رأس العجل الملفوف', th: 'เนื้อหัวลูกวัวม้วน',
    },
  },
  'langue-boeuf': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 12, pack: { qty: 1200, unit: 'g', label: 'pièce' }, pantry: false },
    noms: {
      fr: 'Langue de bœuf', en: 'Beef tongue', de: 'Rinderzunge', es: 'Lengua de ternera', it: 'Lingua di manzo', pt: 'Língua de vaca',
      nl: 'Rundertong', sv: 'Oxtunga', ru: 'Говяжий язык', zh: '牛舌', ja: '牛タン', ar: 'لسان البقر', th: 'ลิ้นวัว',
    },
  },
  'foie-veau': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 35, pack: { qty: 600, unit: 'g', label: 'tranches' }, pantry: false },
    noms: {
      fr: 'Foie de veau', en: 'Calf liver', de: 'Kalbsleber', es: 'Hígado de ternera', it: 'Fegato di vitello', pt: 'Fígado de vitela',
      nl: 'Kalfslever', sv: 'Kalvlever', ru: 'Телячья печень', zh: '小牛肝', ja: '仔牛のレバー', ar: 'كبد العجل', th: 'ตับลูกวัว',
    },
  },
  maroilles: {
    fiche: { emoji: '🧀', aisle: 'cremerie', pricePerKgOrL: 18, pack: { qty: 200, unit: 'g', label: 'quart' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Maroilles', en: 'Maroilles cheese', de: 'Maroilles-Käse', es: 'Queso maroilles', it: 'Formaggio maroilles', pt: 'Queijo maroilles',
      nl: 'Maroilleskaas', sv: 'Maroillesost', ru: 'Сыр марой', zh: '马鲁瓦耶奶酪', ja: 'マロワールチーズ', ar: 'جبن ماروال', th: 'ชีสมาร็อย',
    },
  },
  'cote-boeuf': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 38, pack: { qty: 1200, unit: 'g', label: 'pièce' }, pantry: false },
    noms: {
      fr: 'Côte de bœuf avec filet (T-bone)', en: 'T-bone steak', de: 'T-Bone-Steak', es: 'Chuletón de ternera con solomillo (T-bone)', it: 'Bistecca con osso a T (fiorentina)',
      pt: 'Bife T-bone', nl: 'T-bonesteak', sv: 'T-benstek', ru: 'Стейк ти-бон', zh: 'T骨牛排', ja: 'Tボーンステーキ', ar: 'شريحة لحم بقري بعظم T (تي بون)', th: 'สเต๊กทีโบน',
    },
  },
  'noix-pecan': {
    fiche: { emoji: '🌰', aisle: 'epicerie', pricePerKgOrL: 35, pack: { qty: 200, unit: 'g', label: 'sachet' }, pantry: true, allergens: ['fruits-a-coque'] },
    noms: {
      fr: 'Noix de pécan', en: 'Pecans', de: 'Pekannüsse', es: 'Nueces pecanas', it: 'Noci pecan', pt: 'Nozes-pecã',
      nl: 'Pecannoten', sv: 'Pekannötter', ru: 'Орехи пекан', zh: '碧根果（山核桃）', ja: 'ピーカンナッツ', ar: 'جوز البقان', th: 'ถั่วพีแคน',
    },
  },
  'sang-porc': {
    fiche: { emoji: '🩸', aisle: 'viandes-poissons', pricePerKgOrL: 4, pack: { qty: 1000, unit: 'ml', label: 'bouteille' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Sang de porc', en: "Pig's blood", de: 'Schweineblut', es: 'Sangre de cerdo', it: 'Sangue di maiale', pt: 'Sangue de porco',
      nl: 'Varkensbloed', sv: 'Grisblod', ru: 'Свиная кровь', zh: '猪血', ja: '豚の血', ar: 'دم الخنزير', th: 'เลือดหมู',
    },
  },
  groseille: {
    fiche: { emoji: '🍒', aisle: 'fruits-legumes', pricePerKgOrL: 12, pack: { qty: 250, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Groseilles', en: 'Redcurrants', de: 'Rote Johannisbeeren', es: 'Grosellas rojas', it: 'Ribes rosso', pt: 'Groselhas vermelhas',
      nl: 'Rode bessen', sv: 'Röda vinbär', ru: 'Красная смородина', zh: '红醋栗', ja: '赤すぐり（レッドカラント）', ar: 'الكشمش الأحمر', th: 'เรดเคอร์แรนต์',
    },
  },
  'tomate-verte': {
    fiche: { emoji: '🍅', aisle: 'fruits-legumes', pricePerKgOrL: 3, pack: { qty: 1000, unit: 'g', label: 'cagette' }, pantry: false },
    noms: {
      fr: 'Tomates vertes (pas mûres)', en: 'Green tomatoes (unripe)', de: 'Grüne Tomaten (unreif)', es: 'Tomates verdes (sin madurar)', it: 'Pomodori verdi (acerbi)',
      pt: 'Tomates verdes (não maduros)', nl: 'Groene tomaten (onrijp)', sv: 'Gröna tomater (omogna)', ru: 'Зелёные помидоры (неспелые)', zh: '青番茄（未成熟）',
      ja: '青いトマト（未熟）', ar: 'طماطم خضراء (غير ناضجة)', th: 'มะเขือเทศดิบสีเขียว',
    },
  },
  clementine: {
    fiche: { emoji: '🍊', aisle: 'fruits-legumes', pricePerKgOrL: 3.5, pack: { qty: 1000, unit: 'g', label: 'filet' }, pantry: false },
    noms: {
      fr: 'Clémentines', en: 'Clementines', de: 'Clementinen', es: 'Clementinas', it: 'Clementine', pt: 'Clementinas',
      nl: 'Clementines', sv: 'Klementiner', ru: 'Клементины', zh: '克莱门氏小柑橘', ja: 'クレメンタイン', ar: 'يوسفي كليمنتين', th: 'ส้มเคลเมนไทน์',
    },
  },
};
