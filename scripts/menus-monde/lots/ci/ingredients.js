// Lot Cote d'Ivoire : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  plantain: {
    fiche: { emoji: '🍌', aisle: 'fruits-legumes', pricePerKgOrL: 3, pack: { qty: 1000, unit: 'g', label: 'lot' }, pantry: false },
    noms: {
      fr: 'Bananes plantains', en: 'Plantains', de: 'Kochbananen', es: 'Plátanos macho', it: 'Platani', pt: 'Bananas-pão',
      nl: 'Bakbananen', sv: 'Matbananer (kokbananer)', ru: 'Бананы плантайн', zh: '大蕉', ja: 'プランテン（料理用バナナ）',
      ar: 'موز الطبخ (بلانتين)', th: 'กล้วยกล้าย',
    },
  },
  attieke: {
    fiche: { emoji: '🍚', aisle: 'epicerie', pricePerKgOrL: 8, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Attiéké (manioc fermenté déshydraté)', en: 'Attiéké (dried fermented cassava)', de: 'Attiéké (getrockneter fermentierter Maniok)',
      es: 'Attiéké (mandioca fermentada deshidratada)', it: 'Attiéké (manioca fermentata essiccata)', pt: 'Attiéké (mandioca fermentada desidratada)',
      nl: 'Attiéké (gedroogde gefermenteerde cassave)', sv: 'Attiéké (torkad fermenterad maniok)', ru: 'Аттьеке (сушёная ферментированная маниока)',
      zh: '木薯发酵颗粒（attiéké，干）', ja: 'アチェケ（乾燥発酵キャッサバ）', ar: 'أتيكي (كسافا مخمرة مجففة)', th: 'อัตติเอเก (มันสำปะหลังหมักอบแห้ง)',
    },
  },
  manioc: {
    fiche: { emoji: '🥔', aisle: 'fruits-legumes', pricePerKgOrL: 3.5, pack: { qty: 1000, unit: 'g', label: 'lot' }, pantry: false },
    noms: {
      fr: 'Manioc frais', en: 'Fresh cassava', de: 'Frischer Maniok', es: 'Yuca fresca', it: 'Manioca fresca', pt: 'Mandioca fresca',
      nl: 'Verse cassave', sv: 'Färsk maniok', ru: 'Свежая маниока', zh: '新鲜木薯', ja: '生のキャッサバ', ar: 'كسافا طازجة', th: 'มันสำปะหลังสด',
    },
  },
  'pulpe-palme': {
    fiche: { emoji: '🌴', aisle: 'epicerie', pricePerKgOrL: 5, pack: { qty: 800, unit: 'g', label: 'boîte' }, pantry: false },
    noms: {
      fr: 'Pulpe de noix de palme (sauce graine)', en: 'Palm nut pulp (palm nut cream)', de: 'Palmnussfruchtfleisch (Palmnusscreme)',
      es: 'Pulpa de nuez de palma', it: 'Polpa di noce di palma', pt: 'Polpa de noz de palma (creme de dendém)', nl: 'Palmnotenpulp',
      sv: 'Palmnötspuré', ru: 'Пюре из плодов масличной пальмы', zh: '油棕果肉酱', ja: 'パームナッツペースト', ar: 'لب ثمار النخيل الزيتي',
      th: 'เนื้อผลปาล์มน้ำมันบด',
    },
  },
};
