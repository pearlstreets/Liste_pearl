// Lot Liban : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  moghrabieh: {
    fiche: { emoji: '⚪', aisle: 'epicerie', pricePerKgOrL: 6, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Moghrabieh (grosses perles de blé)', en: 'Moghrabieh (giant wheat pearls)', de: 'Moghrabieh (große Weizenperlen)',
      es: 'Moghrabieh (perlas grandes de trigo)', it: 'Moghrabieh (grosse perle di grano)', pt: 'Moghrabieh (pérolas grandes de trigo)',
      nl: 'Moghrabieh (grote tarweparels)', sv: 'Moghrabieh (stora vetepärlor)', ru: 'Могрбие (крупные пшеничные шарики)',
      zh: '黎巴嫩大颗粒小麦珍珠（Moghrabieh）', ja: 'モグラビエ（大粒の小麦パスタ）', ar: 'المغربية', th: 'มอกราบีเยห์ (เม็ดแป้งสาลีกลมใหญ่)',
    },
  },
  'feuilles-vigne': {
    fiche: { emoji: '🍃', aisle: 'epicerie', pricePerKgOrL: 14, pack: { qty: 250, unit: 'g', label: 'bocal (égouttées)' }, pantry: false, allergens: ['sulfites'] },
    noms: {
      fr: 'Feuilles de vigne en saumure', en: 'Vine leaves in brine', de: 'Weinblätter in Salzlake', es: 'Hojas de parra en salmuera',
      it: 'Foglie di vite in salamoia', pt: 'Folhas de videira em salmoura', nl: 'Wijnbladeren op pekel', sv: 'Vinblad i saltlake',
      ru: 'Виноградные листья в рассоле', zh: '盐水腌葡萄叶', ja: 'ぶどうの葉の塩水漬け', ar: 'ورق العنب المحفوظ', th: 'ใบองุ่นดองน้ำเกลือ',
    },
  },
};
