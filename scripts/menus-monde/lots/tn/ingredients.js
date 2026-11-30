// Lot Tunisie : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  carvi: {
    fiche: { emoji: '🌿', aisle: 'epicerie', pricePerKgOrL: 25, pack: { qty: 50, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Carvi (graines)', en: 'Caraway seeds', de: 'Kümmel', es: 'Alcaravea', it: 'Semi di carvi', pt: 'Alcaravia', nl: 'Karwijzaad',
      sv: 'Kummin', ru: 'Тмин', zh: '葛缕子籽', ja: 'キャラウェイシード', ar: 'كروية', th: 'เมล็ดคาราเวย์',
    },
  },
  'poudre-mloukhia': {
    fiche: { emoji: '🌿', aisle: 'epicerie', pricePerKgOrL: 30, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Poudre de mloukhia (corète)', en: 'Mloukhia powder (jute mallow)', de: 'Mloukhia-Pulver (Muskraut)', es: 'Polvo de mloukhia (hojas de yute)',
      it: 'Polvere di mloukhia (foglie di iuta)', pt: 'Pó de mloukhia (folhas de juta)', nl: 'Mloukhiapoeder (juteblad)', sv: 'Mloukhiapulver (juteblad)',
      ru: 'Порошок млухии (листья джута)', zh: '黄麻叶粉（mloukhia）', ja: 'モロヘイヤパウダー', ar: 'ملوخية مطحونة', th: 'ผงใบปอ (โมโลเคีย)',
    },
  },
};
