// Lot Iran : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  kashk: {
    fiche: { emoji: '🥛', aisle: 'cremerie', pricePerKgOrL: 14, pack: { qty: 200, unit: 'g', label: 'pot' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Kashk (lactosérum fermenté iranien)', en: 'Kashk (Persian fermented whey)', de: 'Kashk (persische fermentierte Molke)',
      es: 'Kashk (suero fermentado persa)', it: 'Kashk (siero fermentato persiano)', pt: 'Kashk (soro de leite fermentado persa)',
      nl: 'Kashk (Perzische gefermenteerde wei)', sv: 'Kashk (persisk fermenterad vassle)', ru: 'Кашк (иранская кисломолочная паста)',
      zh: '波斯发酵乳清酱（Kashk）', ja: 'キャシュク（ペルシャの発酵乳製品）', ar: 'كشك', th: 'คาชก์ (เวย์หมักแบบเปอร์เซีย)',
    },
  },
  'melasse-grenade': {
    fiche: { emoji: '🍷', aisle: 'epicerie', pricePerKgOrL: 16, pack: { qty: 250, unit: 'ml', label: 'bouteille' }, pantry: true },
    noms: {
      fr: 'Mélasse de grenade', en: 'Pomegranate molasses', de: 'Granatapfelsirup', es: 'Melaza de granada', it: 'Melassa di melograno',
      pt: 'Melaço de romã', nl: 'Granaatappelmelasse', sv: 'Granatäppelsirap', ru: 'Гранатовая патока (наршараб)', zh: '石榴糖浆',
      ja: 'ザクロモラセス', ar: 'دبس الرمان', th: 'กากน้ำตาลทับทิม',
    },
  },
  'citron-seche': {
    fiche: { emoji: '🟤', aisle: 'epicerie', pricePerKgOrL: 35, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Limes séchées (limoo amani)', en: 'Dried limes (limoo amani)', de: 'Getrocknete Limetten (Limoo Amani)',
      es: 'Limas secas (limoo amani)', it: 'Lime essiccati (limoo amani)', pt: 'Limas secas (limoo amani)',
      nl: 'Gedroogde limoenen (limoo amani)', sv: 'Torkade limefrukter (limoo amani)', ru: 'Сушёные лаймы (лиму амани)',
      zh: '波斯干青柠', ja: 'ドライライム（リムーアマーニ）', ar: 'لومي (ليمون أسود مجفف)', th: 'มะนาวตากแห้ง (ลีมูอามานี)',
    },
  },
  'epine-vinette': {
    fiche: { emoji: '🔴', aisle: 'epicerie', pricePerKgOrL: 45, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Épines-vinettes séchées (zereshk)', en: 'Dried barberries (zereshk)', de: 'Getrocknete Berberitzen (Zereshk)',
      es: 'Agracejo seco (zereshk)', it: 'Crespino essiccato (zereshk)', pt: 'Bérberis secas (zereshk)',
      nl: 'Gedroogde zuurbessen (zereshk)', sv: 'Torkade berberisbär (zereshk)', ru: 'Сушёный барбарис (зерешк)',
      zh: '干伏牛花果（Zereshk）', ja: '乾燥バーベリー（ゼレシュク）', ar: 'زرشك مجفف', th: 'เบอร์เบอร์รีแห้ง (เซเรชก์)',
    },
  },
  'eau-rose': {
    fiche: { emoji: '🌹', aisle: 'epicerie', pricePerKgOrL: 10, pack: { qty: 250, unit: 'ml', label: 'bouteille' }, pantry: true },
    noms: {
      fr: 'Eau de rose', en: 'Rose water', de: 'Rosenwasser', es: 'Agua de rosas', it: 'Acqua di rose', pt: 'Água de rosas',
      nl: 'Rozenwater', sv: 'Rosenvatten', ru: 'Розовая вода', zh: '玫瑰水', ja: 'ローズウォーター', ar: 'ماء الورد', th: 'น้ำกุหลาบ',
    },
  },
};
