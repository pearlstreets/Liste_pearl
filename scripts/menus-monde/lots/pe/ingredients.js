// Lot Perou : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'pate-aji-amarillo': {
    fiche: { emoji: '🌶️', aisle: 'epicerie', pricePerKgOrL: 25, pack: { qty: 200, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Pâte de piment ají amarillo', en: 'Ají amarillo chili paste', de: 'Ají-Amarillo-Chilipaste', es: 'Pasta de ají amarillo',
      it: 'Pasta di peperoncino ají amarillo', pt: 'Pasta de pimenta ají amarillo', nl: 'Ají amarillo-pepperpasta', sv: 'Ají amarillo-chilipasta',
      ru: 'Паста из перца ахи амарильо', zh: '秘鲁黄辣椒酱（ají amarillo）', ja: 'アヒ・アマリージョ（黄唐辛子ペースト）', ar: 'معجون فلفل أخي أماريو', th: 'พริกบดอาฮี อามาริโย (พริกเหลืองเปรู)',
    },
  },
  'dulce-de-leche': {
    fiche: { emoji: '🍯', aisle: 'epicerie', pricePerKgOrL: 9, pack: { qty: 400, unit: 'g', label: 'pot' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Confiture de lait (dulce de leche)', en: 'Dulce de leche', de: 'Dulce de Leche (Milchkaramellcreme)', es: 'Dulce de leche',
      it: 'Dulce de leche (crema di latte caramellata)', pt: 'Doce de leite', nl: 'Dulce de leche (melkkaramel)', sv: 'Dulce de leche (mjölkkola)',
      ru: 'Дульсе де лече (варёная сгущёнка)', zh: '牛奶焦糖酱（dulce de leche）', ja: 'ドゥルセ・デ・レチェ（ミルクジャム）', ar: 'دولسي دي ليتشي (مربى الحليب)', th: 'ดุลเซ เด เลเช (แยมนมคาราเมล)',
    },
  },
};
