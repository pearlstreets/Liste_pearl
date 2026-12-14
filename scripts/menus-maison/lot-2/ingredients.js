// Recettes faites maison, lot 2 (quotidien et boissons) : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
const alcool = (emoji, prix, qty) => ({ emoji, aisle: 'boissons', pricePerKgOrL: prix, pack: { qty, unit: 'ml', label: 'bouteille' }, pantry: false });
module.exports = {
  vodka: {
    fiche: alcool('🍸', 20, 700),
    noms: {
      fr: 'Vodka', en: 'Vodka', de: 'Wodka', es: 'Vodka', it: 'Vodka', pt: 'Vodka', nl: 'Wodka',
      sv: 'Vodka', ru: 'Водка', zh: '伏特加', ja: 'ウォッカ', ar: 'فودكا', th: 'วอดก้า',
    },
  },
  gin: {
    fiche: alcool('🍸', 30, 700),
    noms: {
      fr: 'Gin (alcool)', en: 'Gin', de: 'Gin', es: 'Ginebra', it: 'Gin', pt: 'Gin', nl: 'Gin',
      sv: 'Gin', ru: 'Джин', zh: '金酒', ja: 'ジン', ar: 'جن', th: 'จิน',
    },
  },
  tequila: {
    fiche: alcool('🍸', 30, 700),
    noms: {
      fr: 'Tequila (alcool)', en: 'Tequila', de: 'Tequila', es: 'Tequila', it: 'Tequila', pt: 'Tequila', nl: 'Tequila',
      sv: 'Tequila', ru: 'Текила', zh: '龙舌兰酒', ja: 'テキーラ', ar: 'تكيلا', th: 'เตกีลา',
    },
  },
  whisky: {
    fiche: alcool('🥃', 30, 700),
    noms: {
      fr: 'Whisky', en: 'Whisky', de: 'Whisky', es: 'Whisky', it: 'Whisky', pt: 'Uísque', nl: 'Whisky',
      sv: 'Whisky', ru: 'Виски', zh: '威士忌', ja: 'ウイスキー', ar: 'ويسكي', th: 'วิสกี้',
    },
  },
  cachaca: {
    fiche: alcool('🥃', 25, 700),
    noms: {
      fr: 'Cachaça (alcool de canne)', en: 'Cachaça', de: 'Cachaça', es: 'Cachaza', it: 'Cachaça', pt: 'Cachaça', nl: 'Cachaça',
      sv: 'Cachaça', ru: 'Кашаса', zh: '卡沙萨甘蔗酒', ja: 'カシャッサ', ar: 'كاشاسا', th: 'กาชาซา',
    },
  },
  pisco: {
    fiche: alcool('🥃', 30, 700),
    noms: {
      fr: 'Pisco (alcool de raisin)', en: 'Pisco', de: 'Pisco', es: 'Pisco', it: 'Pisco', pt: 'Pisco', nl: 'Pisco',
      sv: 'Pisco', ru: 'Писко', zh: '皮斯科酒', ja: 'ピスコ', ar: 'بيسكو', th: 'พิสโก',
    },
  },
  'bitter-rouge': {
    fiche: alcool('🍹', 20, 700),
    noms: {
      fr: 'Bitter rouge italien (alcool)', en: 'Italian red bitter', de: 'Italienischer roter Bitter', es: 'Bitter rojo italiano',
      it: 'Bitter rosso', pt: 'Bitter vermelho italiano', nl: 'Italiaanse rode bitter', sv: 'Italiensk röd bitter',
      ru: 'Итальянский красный биттер', zh: '意大利红色苦味酒', ja: 'イタリアンレッドビター', ar: 'بيتر أحمر إيطالي', th: 'บิทเทอร์แดงอิตาลี',
    },
  },
  'vermouth-rouge': {
    fiche: { ...alcool('🍷', 14, 750), allergens: ['sulfites'] },
    noms: {
      fr: 'Vermouth rouge (vin aromatisé)', en: 'Sweet red vermouth', de: 'Roter Wermut', es: 'Vermut rojo', it: 'Vermouth rosso',
      pt: 'Vermute tinto', nl: 'Rode vermout', sv: 'Röd vermouth', ru: 'Красный вермут', zh: '红味美思', ja: 'スイートベルモット',
      ar: 'فيرموث أحمر', th: 'เวอร์มุตแดง',
    },
  },
  'vin-petillant': {
    fiche: { ...alcool('🥂', 9, 750), allergens: ['sulfites'] },
    noms: {
      fr: 'Vin effervescent brut', en: 'Dry sparkling wine', de: 'Trockener Schaumwein', es: 'Vino espumoso brut', it: 'Vino spumante brut',
      pt: 'Vinho espumante bruto', nl: 'Droge mousserende wijn', sv: 'Torrt mousserande vin', ru: 'Сухое игристое вино',
      zh: '干型起泡酒', ja: '辛口スパークリングワイン', ar: 'نبيذ فوار جاف', th: 'ไวน์สปาร์กลิงชนิดแห้ง',
    },
  },
  'liqueur-orange': {
    fiche: alcool('🍊', 30, 700),
    noms: {
      fr: "Liqueur d'orange (triple sec)", en: 'Orange liqueur (triple sec)', de: 'Orangenlikör (Triple Sec)', es: 'Licor de naranja (triple sec)',
      it: "Liquore all'arancia (triple sec)", pt: 'Licor de laranja (triple sec)', nl: 'Sinaasappellikeur (triple sec)',
      sv: 'Apelsinlikör (triple sec)', ru: 'Апельсиновый ликёр (трипл-сек)', zh: '橙味利口酒', ja: 'オレンジリキュール', ar: 'ليكيور البرتقال', th: 'เหล้าหวานรสส้ม',
    },
  },
  'curacao-bleu': {
    fiche: alcool('🔵', 22, 700),
    noms: {
      fr: 'Liqueur de curaçao bleu', en: 'Blue curaçao liqueur', de: 'Blue-Curaçao-Likör', es: 'Licor de curazao azul', it: 'Liquore blue curaçao',
      pt: 'Licor de curaçau azul', nl: 'Blauwe curaçaolikeur', sv: 'Blå curaçaolikör', ru: 'Ликёр блю кюрасао', zh: '蓝橙力娇酒',
      ja: 'ブルーキュラソー', ar: 'ليكيور الكوراساو الأزرق', th: 'เหล้าบลูคูราโซ',
    },
  },
  'creme-cassis': {
    fiche: alcool('🍇', 18, 500),
    noms: {
      fr: 'Liqueur de cassis (crème de cassis)', en: 'Blackcurrant liqueur (crème de cassis)', de: 'Johannisbeerlikör (Crème de Cassis)',
      es: 'Licor de grosella negra', it: 'Liquore di ribes nero', pt: 'Licor de groselha-preta', nl: 'Zwarte-bessenlikeur',
      sv: 'Svartvinbärslikör', ru: 'Ликёр из чёрной смородины', zh: '黑加仑利口酒', ja: 'カシスリキュール', ar: 'ليكيور الكشمش الأسود', th: 'เหล้าหวานแบล็กเคอร์แรนต์',
    },
  },
  'liqueur-cafe': {
    fiche: alcool('☕', 22, 700),
    noms: {
      fr: 'Liqueur de café', en: 'Coffee liqueur', de: 'Kaffeelikör', es: 'Licor de café', it: 'Liquore al caffè', pt: 'Licor de café',
      nl: 'Koffielikeur', sv: 'Kaffelikör', ru: 'Кофейный ликёр', zh: '咖啡利口酒', ja: 'コーヒーリキュール', ar: 'ليكيور القهوة', th: 'เหล้าหวานรสกาแฟ',
    },
  },
  'liqueur-peche': {
    fiche: alcool('🍑', 20, 700),
    noms: {
      fr: 'Liqueur de pêche', en: 'Peach liqueur', de: 'Pfirsichlikör', es: 'Licor de melocotón', it: 'Liquore alla pesca', pt: 'Licor de pêssego',
      nl: 'Perziklikeur', sv: 'Persikolikör', ru: 'Персиковый ликёр', zh: '桃子利口酒', ja: 'ピーチリキュール', ar: 'ليكيور الخوخ', th: 'เหล้าหวานรสพีช',
    },
  },
  'bitters-aromatiques': {
    fiche: { emoji: '🧴', aisle: 'boissons', pricePerKgOrL: 80, pack: { qty: 200, unit: 'ml', label: 'flacon' }, pantry: true },
    noms: {
      fr: 'Bitters aromatiques (amer à cocktail, alcool)', en: 'Aromatic bitters', de: 'Aromatische Bitters', es: 'Amargo aromático (bitters)',
      it: 'Bitter aromatico (bitters)', pt: 'Bitter aromático', nl: 'Aromatische bitters', sv: 'Aromatisk bitter',
      ru: 'Ароматический биттер', zh: '芳香苦精', ja: 'アロマティックビターズ', ar: 'مر عطري للكوكتيل', th: 'บิทเทอร์สอะโรมาติก',
    },
  },
  'sirop-grenadine': {
    fiche: { emoji: '🍒', aisle: 'boissons', pricePerKgOrL: 3, pack: { qty: 750, unit: 'ml', label: 'bouteille' }, pantry: false },
    noms: {
      fr: 'Sirop de grenadine', en: 'Grenadine syrup', de: 'Grenadinesirup', es: 'Sirope de granadina', it: 'Sciroppo di granatina',
      pt: 'Xarope de groselha (grenadine)', nl: 'Grenadinesiroop', sv: 'Grenadinsirap', ru: 'Сироп гренадин', zh: '红石榴糖浆',
      ja: 'グレナデンシロップ', ar: 'شراب الغرينادين', th: 'น้ำเชื่อมเกรนาดีน',
    },
  },
  'sirop-orgeat': {
    fiche: { emoji: '🥛', aisle: 'boissons', pricePerKgOrL: 5, pack: { qty: 700, unit: 'ml', label: 'bouteille' }, pantry: false, allergens: ['fruits-a-coque'] },
    noms: {
      fr: "Sirop d'orgeat (amande)", en: 'Orgeat syrup (almond)', de: 'Mandelsirup (Orgeat)', es: 'Sirope de horchata de almendra (orgeat)',
      it: 'Sciroppo di orzata', pt: 'Xarope de amêndoa (orgeat)', nl: 'Amandelsiroop (orgeat)', sv: 'Mandelsirap (orgeat)',
      ru: 'Миндальный сироп оршад', zh: '杏仁糖浆', ja: 'オルゲートシロップ（アーモンド）', ar: 'شراب اللوز (أورجيت)', th: 'น้ำเชื่อมอัลมอนด์ออร์จีต',
    },
  },
  'sirop-sureau': {
    fiche: { emoji: '🌼', aisle: 'boissons', pricePerKgOrL: 9, pack: { qty: 500, unit: 'ml', label: 'bouteille' }, pantry: false },
    noms: {
      fr: 'Sirop de fleur de sureau', en: 'Elderflower syrup', de: 'Holunderblütensirup', es: 'Sirope de flor de saúco', it: 'Sciroppo di fiori di sambuco',
      pt: 'Xarope de flor de sabugueiro', nl: 'Vlierbloesemsiroop', sv: 'Fläderblomssaft', ru: 'Сироп из цветков бузины', zh: '接骨木花糖浆',
      ja: 'エルダーフラワーシロップ', ar: 'شراب زهر البلسان', th: 'น้ำเชื่อมดอกเอลเดอร์',
    },
  },
  'ginger-beer': {
    fiche: { emoji: '🫚', aisle: 'boissons', pricePerKgOrL: 4, pack: { qty: 1000, unit: 'ml', label: 'bouteille' }, pantry: false },
    noms: {
      fr: 'Soda fort au gingembre', en: 'Spicy ginger soda', de: 'Scharfe Ingwerlimonade', es: 'Refresco fuerte de jengibre',
      it: 'Bibita frizzante allo zenzero', pt: 'Refrigerante forte de gengibre', nl: 'Pittige gemberlimonade', sv: 'Stark ingefärsläsk',
      ru: 'Острый имбирный лимонад', zh: '浓姜味汽水', ja: '辛口ジンジャーソーダ', ar: 'مشروب غازي بالزنجبيل الحار', th: 'โซดาขิงรสจัด',
    },
  },
  tonic: {
    fiche: { emoji: '🫧', aisle: 'boissons', pricePerKgOrL: 2.5, pack: { qty: 1000, unit: 'ml', label: 'bouteille' }, pantry: false },
    noms: {
      fr: 'Tonic (eau tonique)', en: 'Tonic water', de: 'Tonic Water', es: 'Agua tónica', it: 'Acqua tonica', pt: 'Água tónica', nl: 'Tonic',
      sv: 'Tonic', ru: 'Тоник', zh: '汤力水', ja: 'トニックウォーター', ar: 'ماء التونيك', th: 'โทนิก',
    },
  },
  cola: {
    fiche: { emoji: '🥤', aisle: 'boissons', pricePerKgOrL: 1.5, pack: { qty: 1500, unit: 'ml', label: 'bouteille' }, pantry: false },
    noms: {
      fr: 'Soda au cola', en: 'Cola', de: 'Cola', es: 'Refresco de cola', it: 'Bibita alla cola', pt: 'Refrigerante de cola', nl: 'Cola',
      sv: 'Cola', ru: 'Кола', zh: '可乐', ja: 'コーラ', ar: 'مشروب الكولا', th: 'น้ำอัดลมโคล่า',
    },
  },
  'jus-canneberge': {
    fiche: { emoji: '🧃', aisle: 'boissons', pricePerKgOrL: 3, pack: { qty: 1000, unit: 'ml', label: 'brique' }, pantry: false },
    noms: {
      fr: 'Jus de canneberge (cranberry)', en: 'Cranberry juice', de: 'Cranberrysaft', es: 'Zumo de arándano rojo', it: 'Succo di mirtillo rosso',
      pt: 'Sumo de arando vermelho', nl: 'Cranberrysap', sv: 'Tranbärsjuice', ru: 'Клюквенный сок', zh: '蔓越莓汁', ja: 'クランベリージュース',
      ar: 'عصير التوت البري', th: 'น้ำแครนเบอร์รี',
    },
  },
  'jus-tomate': {
    fiche: { emoji: '🍅', aisle: 'boissons', pricePerKgOrL: 2.2, pack: { qty: 1000, unit: 'ml', label: 'bouteille' }, pantry: false },
    noms: {
      fr: 'Jus de tomate', en: 'Tomato juice', de: 'Tomatensaft', es: 'Zumo de tomate', it: 'Succo di pomodoro', pt: 'Sumo de tomate',
      nl: 'Tomatensap', sv: 'Tomatjuice', ru: 'Томатный сок', zh: '番茄汁', ja: 'トマトジュース', ar: 'عصير الطماطم', th: 'น้ำมะเขือเทศ',
    },
  },
  'sauce-worcestershire': {
    fiche: { emoji: '🫙', aisle: 'epicerie', pricePerKgOrL: 20, pack: { qty: 150, unit: 'ml', label: 'flacon' }, pantry: true, allergens: ['poisson', 'sulfites'] },
    noms: {
      fr: 'Sauce Worcestershire', en: 'Worcestershire sauce', de: 'Worcestershiresauce', es: 'Salsa Worcestershire', it: 'Salsa Worcestershire',
      pt: 'Molho inglês (Worcestershire)', nl: 'Worcestershiresaus', sv: 'Worcestershiresås', ru: 'Вустерширский соус', zh: '伍斯特沙司',
      ja: 'ウスターソース', ar: 'صلصة ورسسترشاير', th: 'ซอสวูสเตอร์เชอร์',
    },
  },
  cereales: {
    fiche: { emoji: '🥣', aisle: 'epicerie', pricePerKgOrL: 6, pack: { qty: 375, unit: 'g', label: 'paquet' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Céréales du petit-déjeuner (pétales de maïs)', en: 'Breakfast cereal (corn flakes)', de: 'Frühstücksflocken (Cornflakes)',
      es: 'Cereales de desayuno (copos de maíz)', it: 'Cereali per la colazione (fiocchi di mais)', pt: 'Cereais de pequeno-almoço (flocos de milho)',
      nl: 'Ontbijtgranen (cornflakes)', sv: 'Frukostflingor (majsflingor)', ru: 'Сухой завтрак (кукурузные хлопья)', zh: '早餐玉米片',
      ja: '朝食用シリアル（コーンフレーク）', ar: 'رقائق الذرة للفطور', th: 'ซีเรียลอาหารเช้า (คอร์นเฟลก)',
    },
  },
  biscotte: {
    fiche: { emoji: '🍞', aisle: 'boulangerie', pricePerUnit: 0.07, pack: { qty: 36, unit: 'u', label: 'lot de 36' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Biscotte', en: 'Rusk (French toast crisp)', de: 'Zwieback', es: 'Biscote', it: 'Fetta biscottata', pt: 'Tosta', nl: 'Beschuit',
      sv: 'Skorpa', ru: 'Сухарик (бискот)', zh: '面包脆片', ja: 'ラスク（ビスコット）', ar: 'خبز محمص (بقسماط)', th: 'ขนมปังกรอบบิสก็อต',
    },
  },
  'mais-popcorn': {
    fiche: { emoji: '🍿', aisle: 'epicerie', pricePerKgOrL: 5, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Maïs à popcorn (grains)', en: 'Popcorn kernels', de: 'Popcornmais', es: 'Maíz para palomitas', it: 'Mais per popcorn', pt: 'Milho de pipoca',
      nl: 'Popcornmais', sv: 'Popcornmajs', ru: 'Зёрна кукурузы для попкорна', zh: '爆米花玉米粒', ja: 'ポップコーン用とうもろこし', ar: 'حبوب ذرة الفشار', th: 'เมล็ดข้าวโพดคั่ว',
    },
  },
  'hareng-fume': {
    fiche: { emoji: '🐟', aisle: 'viandes-poissons', pricePerKgOrL: 16, pack: { qty: 400, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['poisson'] },
    noms: {
      fr: 'Hareng fumé entier (kipper)', en: 'Kipper (smoked herring)', de: 'Räucherhering (Kipper)', es: 'Arenque ahumado (kipper)',
      it: 'Aringa affumicata (kipper)', pt: 'Arenque fumado (kipper)', nl: 'Gerookte haring (kipper)', sv: 'Rökt sill (kipper)',
      ru: 'Копчёная сельдь (киппер)', zh: '烟熏鲱鱼', ja: 'キッパー（燻製ニシン）', ar: 'رنجة مدخنة', th: 'ปลาเฮร์ริงรมควัน',
    },
  },
  'mere-kombucha': {
    fiche: { emoji: '🫙', aisle: 'epicerie', pricePerUnit: 15, pack: { qty: 1, unit: 'u', label: 'pièce' }, pantry: false },
    noms: {
      fr: 'Mère de kombucha (avec son liquide)', en: 'Kombucha SCOBY with starter liquid', de: 'Kombucha-Pilz mit Ansatzflüssigkeit',
      es: 'Madre de kombucha con su líquido', it: 'Madre di kombucha con il suo liquido', pt: 'Mãe de kombucha com o líquido',
      nl: 'Kombuchamoeder met startvloeistof', sv: 'Kombuchamoder med startvätska', ru: 'Чайный гриб с закваской', zh: '康普茶菌母（含原液）',
      ja: 'コンブチャの種菌（液付き）', ar: 'أم الكمبوتشا مع سائلها', th: 'หัวเชื้อคอมบูชาพร้อมน้ำ',
    },
  },
  'grains-kefir-fruits': {
    fiche: { emoji: '🫧', aisle: 'epicerie', pricePerKgOrL: 300, pack: { qty: 50, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Grains de kéfir de fruits', en: 'Water kefir grains', de: 'Wasserkefirkristalle', es: 'Nódulos de kéfir de agua', it: "Grani di kefir d'acqua",
      pt: 'Grãos de kefir de água', nl: 'Waterkefirkorrels', sv: 'Vattenkefirkorn', ru: 'Зёрна водного кефира', zh: '水开菲尔粒',
      ja: 'ウォーターケフィアグレイン', ar: 'حبيبات كفير الماء', th: 'เม็ดคีเฟอร์น้ำ',
    },
  },
  'ecorce-quinquina': {
    fiche: { emoji: '🪵', aisle: 'epicerie', pricePerKgOrL: 120, pack: { qty: 50, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Écorce de quinquina en poudre', en: 'Cinchona bark powder', de: 'Chinarindenpulver', es: 'Corteza de quina en polvo',
      it: 'Corteccia di china in polvere', pt: 'Casca de quina em pó', nl: 'Kinabastpoeder', sv: 'Kinabarkpulver', ru: 'Порошок коры хинного дерева',
      zh: '金鸡纳树皮粉', ja: 'キナ樹皮パウダー', ar: 'مسحوق لحاء الكينا', th: 'ผงเปลือกต้นซิงโคนา',
    },
  },
};
