// Grands classiques, lot 2 : ingrédients ajoutés le 31/12/2026 (prix estimés).
module.exports = {
  'dinde-fumee': {
    fiche: { emoji: '🦃', aisle: 'viandes-poissons', pricePerKgOrL: 14, pack: { qty: 150, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Dinde fumée en dés', en: 'Diced smoked turkey', de: 'Geräucherte Putenwürfel', es: 'Pavo ahumado en dados', it: 'Tacchino affumicato a cubetti', pt: 'Peru fumado em cubos',
      nl: 'Gerookte kalkoenblokjes', sv: 'Rökt kalkon i tärningar', ru: 'Копчёная индейка кубиками', zh: '烟熏火鸡丁', ja: '角切りスモークターキー', ar: 'مكعبات ديك رومي مدخن', th: 'ไก่งวงรมควันหั่นเต๋า',
    },
  },
  'saucisse-volaille': {
    fiche: { emoji: '🌭', aisle: 'viandes-poissons', pricePerKgOrL: 11, pack: { qty: 300, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Saucisses de volaille', en: 'Poultry sausages', de: 'Geflügelwürstchen', es: 'Salchichas de ave', it: 'Salsicce di pollame', pt: 'Salsichas de aves',
      nl: 'Gevogelteworstjes', sv: 'Fågelkorvar', ru: 'Колбаски из птицы', zh: '禽肉香肠', ja: '鶏肉ソーセージ', ar: 'نقانق دواجن', th: 'ไส้กรอกไก่',
    },
  },
  'os-moelle': {
    fiche: { emoji: '🦴', aisle: 'viandes-poissons', pricePerKgOrL: 6, pack: { qty: 600, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Os à moelle de bœuf', en: 'Beef marrow bones', de: 'Rindermarkknochen', es: 'Huesos de tuétano de vaca', it: 'Ossa di manzo con midollo', pt: 'Ossos de vaca com tutano',
      nl: 'Rundermergpijpen', sv: 'Märgben av nöt', ru: 'Говяжьи мозговые кости', zh: '牛骨髓骨', ja: '牛の骨髄入り骨', ar: 'عظام بقر بالنخاع', th: 'กระดูกวัวติดไขกระดูก',
    },
  },
  'tomme-fraiche': {
    fiche: { emoji: '🧀', aisle: 'cremerie', pricePerKgOrL: 15, pack: { qty: 400, unit: 'g', label: 'pièce' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: "Tomme fraîche de l'Aubrac", en: 'Fresh Aubrac tomme cheese', de: 'Frischer Tomme-Käse aus dem Aubrac', es: 'Queso tomme fresco de Aubrac', it: "Formaggio tomme fresco dell'Aubrac", pt: 'Queijo tomme fresco de Aubrac',
      nl: 'Verse tomme-kaas uit Aubrac', sv: 'Färsk tommeost från Aubrac', ru: 'Свежий сыр том из Обрака', zh: '奥布拉克新鲜多姆奶酪', ja: 'オーブラックのフレッシュトムチーズ', ar: 'جبن توم طازج من أوبراك', th: 'ชีสทอมสดจากโอบรัก',
    },
  },
  'couenne-porc': {
    fiche: { emoji: '🥓', aisle: 'viandes-poissons', pricePerKgOrL: 5, pack: { qty: 250, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Couenne de porc', en: 'Pork rind', de: 'Schweineschwarte', es: 'Corteza de cerdo', it: 'Cotenna di maiale', pt: 'Couro de porco',
      nl: 'Varkenszwoerd', sv: 'Fläsksvål', ru: 'Свиная шкурка', zh: '猪皮', ja: '豚皮', ar: 'جلد خنزير', th: 'หนังหมู',
    },
  },
  'merguez-boeuf': {
    fiche: { emoji: '🌭', aisle: 'viandes-poissons', pricePerKgOrL: 14, pack: { qty: 300, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['sulfites'] },
    noms: {
      fr: 'Merguez pur bœuf', en: 'All-beef merguez', de: 'Merguez aus reinem Rindfleisch', es: 'Merguez de pura ternera', it: 'Merguez di puro manzo', pt: 'Merguez só de vaca',
      nl: 'Merguez van puur rundvlees', sv: 'Merguez av rent nötkött', ru: 'Мергез из чистой говядины', zh: '纯牛肉梅尔盖兹香肠', ja: '牛肉100%メルゲーズ', ar: 'مرقاز لحم بقري خالص', th: 'ไส้กรอกเมอร์เกซเนื้อวัวล้วน',
    },
  },
};
