// Lot Thailande : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'papaye-verte': {
    fiche: { emoji: '🥭', aisle: 'fruits-legumes', pricePerUnit: 4, pack: { qty: 1, unit: 'u', label: 'pièce' }, pantry: false },
    noms: {
      fr: 'Papaye verte', en: 'Green papaya', de: 'Grüne Papaya', es: 'Papaya verde', it: 'Papaya verde', pt: 'Papaia verde', nl: 'Groene papaja',
      sv: 'Grön papaya', ru: 'Зелёная папайя', zh: '青木瓜', ja: '青パパイヤ', ar: 'بابايا خضراء', th: 'มะละกอดิบ',
    },
  },
  'riz-gluant': {
    fiche: { emoji: '🍙', aisle: 'epicerie', pricePerKgOrL: 3.5, pack: { qty: 1000, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Riz gluant', en: 'Glutinous rice (sticky rice)', de: 'Klebreis', es: 'Arroz glutinoso', it: 'Riso glutinoso', pt: 'Arroz glutinoso',
      nl: 'Kleefrijst', sv: 'Klibbris', ru: 'Клейкий рис', zh: '糯米', ja: 'もち米', ar: 'أرز دبق', th: 'ข้าวเหนียว',
    },
  },
  'vermicelles-mungo': {
    fiche: { emoji: '🍜', aisle: 'epicerie', pricePerKgOrL: 9, pack: { qty: 200, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Vermicelles de haricot mungo', en: 'Mung bean glass noodles', de: 'Glasnudeln aus Mungbohnen', es: 'Fideos de judía mungo',
      it: 'Spaghetti di fagioli mungo', pt: 'Aletria de feijão mungo', nl: 'Glasnoedels van mungbonen', sv: 'Glasnudlar av mungbönor',
      ru: 'Стеклянная лапша из бобов мунг', zh: '绿豆粉丝', ja: '緑豆春雨', ar: 'شعيرية فول المونج', th: 'วุ้นเส้น',
    },
  },
};
