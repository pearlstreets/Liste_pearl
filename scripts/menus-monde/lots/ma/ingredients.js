// Lot Maroc : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  fenugrec: {
    fiche: { emoji: '🌿', aisle: 'epicerie', pricePerKgOrL: 20, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Graines de fenugrec', en: 'Fenugreek seeds', de: 'Bockshornkleesamen', es: 'Semillas de fenogreco', it: 'Semi di fieno greco',
      pt: 'Sementes de feno-grego', nl: 'Fenegriekzaad', sv: 'Bockhornsklöverfrön', ru: 'Семена пажитника', zh: '葫芦巴籽', ja: 'フェヌグリークシード',
      ar: 'بذور الحلبة', th: 'เมล็ดลูกซัด',
    },
  },
  'citron-confit': {
    fiche: { emoji: '🍋', aisle: 'epicerie', pricePerKgOrL: 14, pack: { qty: 250, unit: 'g', label: 'bocal' }, pantry: false },
    noms: {
      fr: 'Citron confit au sel', en: 'Preserved lemon', de: 'Salzzitrone', es: 'Limón encurtido en sal', it: 'Limone sotto sale',
      pt: 'Limão em conserva de sal', nl: 'Gezouten citroen', sv: 'Saltinlagd citron', ru: 'Солёный лимон', zh: '盐渍柠檬', ja: '塩レモン',
      ar: 'حامض مصبّر', th: 'มะนาวดองเกลือ',
    },
  },
  khlii: {
    fiche: { emoji: '🥩', aisle: 'epicerie', pricePerKgOrL: 40, pack: { qty: 250, unit: 'g', label: 'pot' }, pantry: false },
    noms: {
      fr: 'Khlii (viande de bœuf séchée et confite)', en: 'Khlii (Moroccan dried preserved beef)', de: 'Khlii (marokkanisches Trockenfleisch vom Rind)',
      es: 'Khlii (carne de ternera seca y confitada)', it: 'Khlii (manzo essiccato e confit)', pt: 'Khlii (carne de vaca seca e confitada)',
      nl: 'Khlii (gedroogd en ingemaakt rundvlees)', sv: 'Khlii (torkat och konfiterat nötkött)', ru: 'Хлии (вяленая говядина в жире)',
      zh: '摩洛哥油封牛肉干（Khlii）', ja: 'フリーイ（モロッコの干し牛肉の脂漬け）', ar: 'الخليع', th: 'คลีอี (เนื้อวัวตากแห้งดองไขมัน)',
    },
  },
  'huile-argan': {
    fiche: { emoji: '🫒', aisle: 'epicerie', pricePerKgOrL: 60, pack: { qty: 250, unit: 'ml', label: 'flacon' }, pantry: true },
    noms: {
      fr: "Huile d'argan alimentaire", en: 'Culinary argan oil', de: 'Speise-Arganöl', es: 'Aceite de argán alimentario',
      it: "Olio di argan alimentare", pt: 'Óleo de argão alimentar', nl: 'Arganolie (voor consumptie)', sv: 'Arganolja (för matlagning)',
      ru: 'Пищевое аргановое масло', zh: '食用摩洛哥坚果油（阿甘油）', ja: '食用アルガンオイル', ar: 'زيت الأركان الغذائي', th: 'น้ำมันอาร์แกนสำหรับปรุงอาหาร',
    },
  },
};
