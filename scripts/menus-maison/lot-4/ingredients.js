// Recettes faites maison, lot 4 (patisserie, viennoiseries, desserts) : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  mirabelle: {
    fiche: { emoji: '🟡', aisle: 'fruits-legumes', pricePerKgOrL: 7, pack: { qty: 500, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Mirabelle', en: 'Mirabelle plum', de: 'Mirabelle', es: 'Ciruela mirabel', it: 'Mirabella', pt: 'Ameixa mirabela',
      nl: 'Mirabel', sv: 'Mirabell', ru: 'Мирабель', zh: '黄香李', ja: 'ミラベル', ar: 'برقوق الميرابيل', th: 'ลูกพลัมมิราเบล',
    },
  },
  'sirop-glucose': {
    fiche: { emoji: '🍯', aisle: 'epicerie', pricePerKgOrL: 12, pack: { qty: 500, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Sirop de glucose', en: 'Glucose syrup', de: 'Glukosesirup', es: 'Jarabe de glucosa', it: 'Sciroppo di glucosio',
      pt: 'Xarope de glucose', nl: 'Glucosestroop', sv: 'Glukossirap', ru: 'Глюкозный сироп', zh: '葡萄糖浆', ja: '水あめ',
      ar: 'شراب الجلوكوز', th: 'น้ำเชื่อมกลูโคส',
    },
  },
  'pain-azyme': {
    fiche: { emoji: '🫓', aisle: 'epicerie', pricePerUnit: 0.8, pack: { qty: 4, unit: 'u', label: 'lot de 4' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Feuille de pain azyme', en: 'Edible wafer paper sheet', de: 'Oblatenblatt', es: 'Hoja de pan ácimo (oblea)',
      it: 'Foglio di ostia', pt: 'Folha de obreia', nl: 'Ouwelblad', sv: 'Oblatark', ru: 'Лист вафельной облатки',
      zh: '可食用威化纸', ja: 'オブラート用ウエハースシート', ar: 'ورقة رقاقة الخبز الفطير', th: 'แผ่นเวเฟอร์กินได้',
    },
  },
  'pate-amande': {
    fiche: { emoji: '🍬', aisle: 'epicerie', pricePerKgOrL: 14, pack: { qty: 250, unit: 'g', label: 'pain' }, pantry: false, allergens: ['fruits-a-coque'] },
    noms: {
      fr: "Pâte d'amande", en: 'Marzipan', de: 'Marzipan', es: 'Mazapán', it: 'Pasta di mandorle', pt: 'Maçapão',
      nl: 'Marsepein', sv: 'Mandelmassa', ru: 'Марципан', zh: '杏仁膏', ja: 'マジパン', ar: 'عجينة اللوز', th: 'มาร์ซิแพน',
    },
  },
  'pate-levee-feuilletee': {
    fiche: { emoji: '🥐', aisle: 'cremerie', pricePerKgOrL: 10, pack: { qty: 500, unit: 'g', label: 'pâton' }, pantry: false, allergens: ['gluten', 'lait'] },
    noms: {
      fr: 'Pâte levée feuilletée (pâte à croissants)', en: 'Croissant dough (laminated yeast dough)', de: 'Plunderteig (Croissantteig)',
      es: 'Masa de hojaldre fermentada (masa de cruasán)', it: 'Pasta sfoglia lievitata (pasta per cornetti)',
      pt: 'Massa folhada levedada (massa de croissant)', nl: 'Croissantdeeg (gelaagd gistdeeg)', sv: 'Smördeg med jäst (croissantdeg)',
      ru: 'Слоёное дрожжевое тесто (для круассанов)', zh: '起酥发酵面团（可颂面团）', ja: 'クロワッサン生地（発酵折り込み生地）',
      ar: 'عجينة مورقة مخمرة (عجينة الكرواسون)', th: 'แป้งพัฟยีสต์ (แป้งครัวซองต์)',
    },
  },
};
