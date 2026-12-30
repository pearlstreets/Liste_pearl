// Grands classiques (lot sans pays, fusionné dans data/menus/recipes.json) : ingrédients ajoutés le 30/12/2026.
// Clés choisies pour les règles de lib/menus/variety.js : dinde-... = volaille (jamais porc), boeuf-... = bœuf.
module.exports = {
  'dinde-jambon': {
    fiche: { emoji: '🦃', aisle: 'viandes-poissons', pricePerKgOrL: 16, pack: { qty: 160, unit: 'g', label: '4 tranches' }, pantry: false },
    noms: {
      fr: 'Jambon de dinde', en: 'Turkey ham', de: 'Putenschinken', es: 'Jamón de pavo', it: 'Prosciutto di tacchino', pt: 'Fiambre de peru',
      nl: 'Kalkoenham', sv: 'Kalkonskinka', ru: 'Ветчина из индейки', zh: '火鸡火腿', ja: 'ターキーハム', ar: 'شرائح ديك رومي مدخنة', th: 'แฮมไก่งวง',
    },
  },
  'boeuf-seche': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 45, pack: { qty: 100, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Viande de bœuf séchée', en: 'Air-dried beef', de: 'Getrocknetes Rindfleisch', es: 'Cecina de vaca', it: 'Bresaola di manzo', pt: 'Carne de vaca curada',
      nl: 'Gedroogd rundvlees', sv: 'Lufttorkat nötkött', ru: 'Вяленая говядина', zh: '风干牛肉', ja: '乾燥牛肉', ar: 'لحم بقري مجفف', th: 'เนื้อวัวตากแห้ง',
    },
  },
  rosette: {
    fiche: { emoji: '🥓', aisle: 'viandes-poissons', pricePerKgOrL: 20, pack: { qty: 100, unit: 'g', label: 'paquet' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Rosette de porc', en: 'Rosette (dry-cured pork sausage)', de: 'Rosette (luftgetrocknete Schweinesalami)', es: 'Rosette (salchichón de cerdo)',
      it: 'Rosette (salame di maiale)', pt: 'Rosette (salame de porco)', nl: 'Rosette (gedroogde varkensworst)', sv: 'Rosette (lufttorkad fläskkorv)',
      ru: 'Розет (сыровяленая свиная колбаса)', zh: '罗塞特猪肉干香肠', ja: 'ロゼット（豚肉のドライソーセージ）', ar: 'نقانق خنزير مجففة (روزيت)', th: 'โรเซตต์ (ไส้กรอกหมูแห้ง)',
    },
  },
  'oignon-vinaigre': {
    fiche: { emoji: '🧅', aisle: 'epicerie', pricePerKgOrL: 9, pack: { qty: 200, unit: 'g', label: 'bocal' }, pantry: false, allergens: ['moutarde', 'sulfites'] },
    noms: {
      fr: 'Petits oignons au vinaigre', en: 'Pickled pearl onions', de: 'Silberzwiebeln', es: 'Cebollitas en vinagre', it: "Cipolline sott'aceto", pt: 'Cebolinhas em vinagre',
      nl: 'Zilveruitjes', sv: 'Syltlök', ru: 'Маринованный мелкий лук', zh: '醋渍小洋葱', ja: '小玉ねぎの酢漬け', ar: 'بصل صغير مخلل', th: 'หอมหัวเล็กดอง',
    },
  },
};
