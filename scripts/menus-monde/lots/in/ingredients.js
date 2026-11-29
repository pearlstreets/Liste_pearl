// Lot Inde : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  paneer: {
    fiche: { emoji: '🧀', aisle: 'cremerie', pricePerKgOrL: 16, pack: { qty: 200, unit: 'g', label: 'bloc' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Paneer (fromage frais indien)', en: 'Paneer', de: 'Paneer (indischer Frischkäse)', es: 'Paneer (queso fresco indio)',
      it: 'Paneer (formaggio fresco indiano)', pt: 'Paneer (queijo fresco indiano)', nl: 'Paneer (Indiase verse kaas)',
      sv: 'Paneer (indisk färskost)', ru: 'Панир (индийский сыр)', zh: '印度奶酪（帕尼尔）', ja: 'パニール（インドのチーズ）',
      ar: 'جبن بانير الهندي', th: 'ชีสปานีร์ (ชีสสดอินเดีย)',
    },
  },
  cardamome: {
    fiche: { emoji: '🫚', aisle: 'epicerie', pricePerKgOrL: 90, pack: { qty: 40, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Cardamome verte', en: 'Green cardamom', de: 'Grüner Kardamom', es: 'Cardamomo verde', it: 'Cardamomo verde',
      pt: 'Cardamomo verde', nl: 'Groene kardemom', sv: 'Grön kardemumma', ru: 'Зелёный кардамон', zh: '绿豆蔻',
      ja: 'グリーンカルダモン', ar: 'هيل أخضر', th: 'กระวานเขียว',
    },
  },
  'graines-moutarde': {
    fiche: { emoji: '🟤', aisle: 'epicerie', pricePerKgOrL: 20, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: true, allergens: ['moutarde'] },
    noms: {
      fr: 'Graines de moutarde noire', en: 'Black mustard seeds', de: 'Schwarze Senfsamen', es: 'Semillas de mostaza negra',
      it: 'Semi di senape nera', pt: 'Sementes de mostarda preta', nl: 'Zwarte mosterdzaadjes', sv: 'Svarta senapsfrön',
      ru: 'Семена чёрной горчицы', zh: '黑芥菜籽', ja: 'ブラックマスタードシード', ar: 'بذور الخردل الأسود', th: 'เมล็ดมัสตาร์ดดำ',
    },
  },
  tamarin: {
    fiche: { emoji: '🟫', aisle: 'epicerie', pricePerKgOrL: 15, pack: { qty: 200, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Pâte de tamarin', en: 'Tamarind paste', de: 'Tamarindenpaste', es: 'Pasta de tamarindo', it: 'Pasta di tamarindo',
      pt: 'Pasta de tamarindo', nl: 'Tamarindepasta', sv: 'Tamarindpasta', ru: 'Паста тамаринда', zh: '罗望子酱',
      ja: 'タマリンドペースト', ar: 'معجون التمر الهندي', th: 'มะขามเปียก',
    },
  },
  'lait-en-poudre': {
    fiche: { emoji: '🥛', aisle: 'epicerie', pricePerKgOrL: 14, pack: { qty: 300, unit: 'g', label: 'boîte' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Lait en poudre entier', en: 'Whole milk powder', de: 'Vollmilchpulver', es: 'Leche entera en polvo', it: 'Latte intero in polvere',
      pt: 'Leite em pó gordo', nl: 'Volle melkpoeder', sv: 'Helmjölkspulver', ru: 'Сухое цельное молоко', zh: '全脂奶粉',
      ja: '全粉乳', ar: 'حليب بودرة كامل الدسم', th: 'นมผงครบส่วน',
    },
  },
  'riz-aplati': {
    fiche: { emoji: '🍚', aisle: 'epicerie', pricePerKgOrL: 6, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Riz aplati (poha)', en: 'Flattened rice (poha)', de: 'Reisflocken (Poha)', es: 'Arroz aplanado (poha)', it: 'Riso schiacciato (poha)',
      pt: 'Arroz achatado (poha)', nl: 'Platte rijst (poha)', sv: 'Platt ris (poha)', ru: 'Плющеный рис (поха)', zh: '扁米（poha）',
      ja: 'ポハ（平たい米）', ar: 'أرز مفلطح (بوها)', th: 'ข้าวเม่าแบน (โปฮา)',
    },
  },
  'the-noir': {
    fiche: { emoji: '🫖', aisle: 'epicerie', pricePerKgOrL: 30, pack: { qty: 100, unit: 'g', label: 'boîte' }, pantry: true },
    noms: {
      fr: 'Thé noir en vrac', en: 'Loose black tea', de: 'Schwarzer Tee (lose)', es: 'Té negro a granel', it: 'Tè nero sfuso',
      pt: 'Chá preto a granel', nl: 'Losse zwarte thee', sv: 'Svart te (löst)', ru: 'Чёрный листовой чай', zh: '散装红茶',
      ja: '紅茶（茶葉）', ar: 'شاي أسود سائب', th: 'ใบชาดำ',
    },
  },
};
