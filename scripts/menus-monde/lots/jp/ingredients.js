// Lot Japon : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  nori: {
    fiche: { emoji: '🟩', aisle: 'epicerie', pricePerUnit: 0.4, pack: { qty: 10, unit: 'u', label: 'lot de 10' }, pantry: false },
    noms: {
      fr: 'Feuilles de nori', en: 'Nori sheets', de: 'Noriblätter', es: 'Hojas de nori', it: 'Fogli di alga nori', pt: 'Folhas de nori',
      nl: 'Nori-vellen', sv: 'Noriblad', ru: 'Листы нори', zh: '寿司海苔', ja: '焼き海苔', ar: 'أوراق النوري', th: 'แผ่นสาหร่ายโนริ',
    },
  },
  mirin: {
    fiche: { emoji: '🍶', aisle: 'epicerie', pricePerKgOrL: 12, pack: { qty: 300, unit: 'ml', label: 'bouteille' }, pantry: true },
    noms: {
      fr: 'Mirin', en: 'Mirin', de: 'Mirin', es: 'Mirin', it: 'Mirin', pt: 'Mirin', nl: 'Mirin',
      sv: 'Mirin', ru: 'Мирин', zh: '味醂', ja: 'みりん', ar: 'ميرين', th: 'มิริน',
    },
  },
  'pate-miso': {
    fiche: { emoji: '🥣', aisle: 'epicerie', pricePerKgOrL: 16, pack: { qty: 300, unit: 'g', label: 'pot' }, pantry: true, allergens: ['soja'] },
    noms: {
      fr: 'Pâte miso', en: 'Miso paste', de: 'Misopaste', es: 'Pasta de miso', it: 'Pasta di miso', pt: 'Pasta de missô',
      nl: 'Misopasta', sv: 'Misopasta', ru: 'Паста мисо', zh: '味噌', ja: '味噌', ar: 'معجون الميسو', th: 'มิโซะ',
    },
  },
  dashi: {
    fiche: { emoji: '🐟', aisle: 'epicerie', pricePerKgOrL: 40, pack: { qty: 50, unit: 'g', label: 'sachet' }, pantry: true, allergens: ['poisson'] },
    noms: {
      fr: 'Dashi en poudre (bouillon japonais)', en: 'Dashi powder (Japanese stock)', de: 'Dashi-Pulver (japanische Brühe)',
      es: 'Dashi en polvo (caldo japonés)', it: 'Dashi in polvere (brodo giapponese)', pt: 'Dashi em pó (caldo japonês)',
      nl: 'Dashipoeder (Japanse bouillon)', sv: 'Dashipulver (japansk buljong)', ru: 'Даси в порошке (японский бульон)',
      zh: '日式高汤粉', ja: '顆粒だし', ar: 'مسحوق الداشي (مرق ياباني)', th: 'ผงดาชิ (น้ำซุปญี่ปุ่น)',
    },
  },
  udon: {
    fiche: { emoji: '🍜', aisle: 'epicerie', pricePerKgOrL: 6, pack: { qty: 600, unit: 'g', label: 'lot de 3 portions' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Nouilles udon', en: 'Udon noodles', de: 'Udon-Nudeln', es: 'Fideos udon', it: 'Noodles udon', pt: 'Macarrão udon',
      nl: 'Udon-noedels', sv: 'Udonnudlar', ru: 'Лапша удон', zh: '乌冬面', ja: 'うどん', ar: 'نودلز الأودون', th: 'เส้นอุด้ง',
    },
  },
  soba: {
    fiche: { emoji: '🍜', aisle: 'epicerie', pricePerKgOrL: 10, pack: { qty: 300, unit: 'g', label: 'paquet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Nouilles soba (sarrasin)', en: 'Soba noodles (buckwheat)', de: 'Soba-Nudeln (Buchweizen)', es: 'Fideos soba (trigo sarraceno)',
      it: 'Noodles soba (grano saraceno)', pt: 'Macarrão soba (trigo-sarraceno)', nl: 'Soba-noedels (boekweit)', sv: 'Sobanudlar (bovete)',
      ru: 'Лапша соба (гречневая)', zh: '荞麦面', ja: 'そば', ar: 'نودلز السوبا (الحنطة السوداء)', th: 'เส้นโซบะ (บักวีต)',
    },
  },
  'farine-riz-gluant': {
    fiche: { emoji: '🍡', aisle: 'epicerie', pricePerKgOrL: 7, pack: { qty: 400, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Farine de riz gluant', en: 'Glutinous rice flour', de: 'Klebreismehl', es: 'Harina de arroz glutinoso', it: 'Farina di riso glutinoso',
      pt: 'Farinha de arroz glutinoso', nl: 'Kleefrijstmeel', sv: 'Klibbigt rismjöl', ru: 'Мука из клейкого риса', zh: '糯米粉', ja: '白玉粉',
      ar: 'دقيق الأرز الدبق', th: 'แป้งข้าวเหนียว',
    },
  },
  'pate-azuki': {
    fiche: { emoji: '🫘', aisle: 'epicerie', pricePerKgOrL: 14, pack: { qty: 500, unit: 'g', label: 'boîte' }, pantry: false },
    noms: {
      fr: 'Pâte de haricots azuki sucrée (anko)', en: 'Sweet red bean paste (anko)', de: 'Süße Azukibohnenpaste (Anko)',
      es: 'Pasta dulce de judías azuki (anko)', it: 'Pasta dolce di fagioli azuki (anko)', pt: 'Pasta doce de feijão azuki (anko)',
      nl: 'Zoete azukibonenpasta (anko)', sv: 'Söt azukibönpasta (anko)', ru: 'Сладкая паста из бобов адзуки (анко)', zh: '红豆沙',
      ja: 'あんこ', ar: 'معجون فاصولياء الأزوكي الحلو (أنكو)', th: 'ถั่วแดงกวน (อังโกะ)',
    },
  },
  matcha: {
    fiche: { emoji: '🍵', aisle: 'epicerie', pricePerKgOrL: 250, pack: { qty: 30, unit: 'g', label: 'boîte' }, pantry: true },
    noms: {
      fr: 'Thé matcha en poudre', en: 'Matcha green tea powder', de: 'Matcha-Pulver', es: 'Té matcha en polvo', it: 'Tè matcha in polvere',
      pt: 'Chá matcha em pó', nl: 'Matchapoeder', sv: 'Matchapulver', ru: 'Порошковый чай матча', zh: '抹茶粉', ja: '抹茶', ar: 'مسحوق شاي الماتشا', th: 'ผงมัทฉะ',
    },
  },
};
