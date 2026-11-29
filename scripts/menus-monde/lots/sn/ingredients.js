// Lot Senegal : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  gombo: {
    fiche: { emoji: '🫛', aisle: 'fruits-legumes', pricePerKgOrL: 9, pack: { qty: 500, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Gombos', en: 'Okra', de: 'Okraschoten', es: 'Quimbombó', it: 'Gombo (okra)', pt: 'Quiabo', nl: 'Okra',
      sv: 'Okra', ru: 'Бамия', zh: '秋葵', ja: 'オクラ', ar: 'بامية', th: 'กระเจี๊ยบเขียว',
    },
  },
  niebe: {
    fiche: { emoji: '🫘', aisle: 'epicerie', pricePerKgOrL: 4.5, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Niébé (haricots cornille)', en: 'Black-eyed peas', de: 'Augenbohnen', es: 'Frijoles de ojo negro', it: 'Fagioli dall\'occhio',
      pt: 'Feijão-frade', nl: 'Zwartoogbonen', sv: 'Svartögda bönor', ru: 'Фасоль коровий горох (вигна)', zh: '黑眼豆', ja: 'ブラックアイビーンズ',
      ar: 'لوبيا العين السوداء', th: 'ถั่วตาดำ',
    },
  },
  mil: {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 5, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Mil roulé (arraw ou thiéré)', en: 'Rolled millet (arraw or thiéré)', de: 'Hirsegranulat (Arraw oder Thiéré)', es: 'Mijo granulado (arraw o thiéré)',
      it: 'Miglio granulato (arraw o thiéré)', pt: 'Milho-miúdo granulado (arraw ou thiéré)', nl: 'Gierstkorrels (arraw of thiéré)',
      sv: 'Hirsgryn (arraw eller thiéré)', ru: 'Просяная крупка (арро или тьере)', zh: '小米颗粒（arraw 或 thiéré）', ja: 'ミレット粒（アラウまたはチェレ）',
      ar: 'حبيبات الدخن (أراو أو تشيري)', th: 'ข้าวฟ่างเม็ด (อาราวหรือเชเร)',
    },
  },
  'poudre-baobab': {
    fiche: { emoji: '🌳', aisle: 'epicerie', pricePerKgOrL: 30, pack: { qty: 200, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Poudre de baobab (pain de singe)', en: 'Baobab fruit powder', de: 'Baobab-Fruchtpulver', es: 'Polvo de fruto de baobab',
      it: 'Polvere di frutto di baobab', pt: 'Pó de fruto de baobá', nl: 'Baobabvruchtpoeder', sv: 'Baobabpulver', ru: 'Порошок плодов баобаба',
      zh: '猴面包树果粉', ja: 'バオバブパウダー', ar: 'مسحوق ثمر الباوباب', th: 'ผงผลเบาบับ',
    },
  },
  'huile-palme': {
    fiche: { emoji: '🫗', aisle: 'epicerie', pricePerKgOrL: 8, pack: { qty: 500, unit: 'ml', label: 'bouteille' }, pantry: true },
    noms: {
      fr: 'Huile de palme rouge', en: 'Red palm oil', de: 'Rotes Palmöl', es: 'Aceite de palma rojo', it: 'Olio di palma rosso',
      pt: 'Azeite de dendê', nl: 'Rode palmolie', sv: 'Röd palmolja', ru: 'Красное пальмовое масло', zh: '红棕榈油', ja: 'レッドパームオイル',
      ar: 'زيت النخيل الأحمر', th: 'น้ำมันปาล์มแดง',
    },
  },
  'fleurs-hibiscus': {
    fiche: { emoji: '🌺', aisle: 'epicerie', pricePerKgOrL: 25, pack: { qty: 100, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: "Fleurs d'hibiscus séchées (bissap)", en: 'Dried hibiscus flowers', de: 'Getrocknete Hibiskusblüten', es: 'Flor de jamaica seca',
      it: 'Fiori di ibisco essiccati', pt: 'Flores de hibisco secas', nl: 'Gedroogde hibiscusbloemen', sv: 'Torkade hibiskusblommor',
      ru: 'Сушёные цветки гибискуса (каркаде)', zh: '干洛神花', ja: '乾燥ハイビスカス', ar: 'كركديه مجفف', th: 'ดอกกระเจี๊ยบแดงแห้ง',
    },
  },
};
