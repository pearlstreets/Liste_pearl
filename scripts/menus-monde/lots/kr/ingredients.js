// Lot Coree du Sud : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  kimchi: {
    fiche: { emoji: '🥬', aisle: 'cremerie', pricePerKgOrL: 12, pack: { qty: 500, unit: 'g', label: 'bocal' }, pantry: false, allergens: ['poisson', 'crustaces'] },
    noms: {
      fr: 'Kimchi de chou', en: 'Cabbage kimchi', de: 'Kimchi (Chinakohl)', es: 'Kimchi de col', it: 'Kimchi di cavolo', pt: 'Kimchi de couve',
      nl: 'Koolkimchi', sv: 'Kålkimchi', ru: 'Кимчи из капусты', zh: '韩式辣白菜', ja: '白菜キムチ', ar: 'كيمتشي الملفوف', th: 'กิมจิผักกาดขาว',
    },
  },
  gochujang: {
    fiche: { emoji: '🌶️', aisle: 'epicerie', pricePerKgOrL: 16, pack: { qty: 500, unit: 'g', label: 'pot' }, pantry: true, allergens: ['gluten', 'soja'] },
    noms: {
      fr: 'Gochujang (pâte de piment coréenne)', en: 'Gochujang (Korean chili paste)', de: 'Gochujang (koreanische Chilipaste)',
      es: 'Gochujang (pasta de chile coreana)', it: 'Gochujang (pasta di peperoncino coreana)', pt: 'Gochujang (pasta de malagueta coreana)',
      nl: 'Gochujang (Koreaanse chilipasta)', sv: 'Gochujang (koreansk chilipasta)', ru: 'Кочхуджан (корейская перцовая паста)',
      zh: '韩式辣椒酱', ja: 'コチュジャン', ar: 'غوتشوجانغ (معجون الفلفل الكوري)', th: 'โคชูจัง (น้ำพริกเกาหลี)',
    },
  },
  gochugaru: {
    fiche: { emoji: '🌶️', aisle: 'epicerie', pricePerKgOrL: 30, pack: { qty: 200, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Gochugaru (piment coréen en flocons)', en: 'Gochugaru (Korean chili flakes)', de: 'Gochugaru (koreanische Chiliflocken)',
      es: 'Gochugaru (copos de chile coreano)', it: 'Gochugaru (fiocchi di peperoncino coreano)', pt: 'Gochugaru (flocos de malagueta coreana)',
      nl: 'Gochugaru (Koreaanse chilivlokken)', sv: 'Gochugaru (koreanska chiliflingor)', ru: 'Кочхукару (корейские хлопья перца)',
      zh: '韩式辣椒粉', ja: '韓国唐辛子（粉）', ar: 'غوتشوغارو (رقائق الفلفل الكوري)', th: 'พริกป่นเกาหลี (โคชูการู)',
    },
  },
  doenjang: {
    fiche: { emoji: '🫘', aisle: 'epicerie', pricePerKgOrL: 14, pack: { qty: 500, unit: 'g', label: 'pot' }, pantry: true, allergens: ['soja', 'gluten'] },
    noms: {
      fr: 'Doenjang (pâte de soja fermentée)', en: 'Doenjang (fermented soybean paste)', de: 'Doenjang (fermentierte Sojabohnenpaste)',
      es: 'Doenjang (pasta de soja fermentada)', it: 'Doenjang (pasta di soia fermentata)', pt: 'Doenjang (pasta de soja fermentada)',
      nl: 'Doenjang (gefermenteerde sojabonenpasta)', sv: 'Doenjang (fermenterad sojabönpasta)', ru: 'Твенджан (ферментированная соевая паста)',
      zh: '韩式大酱', ja: 'テンジャン（韓国味噌）', ar: 'دوينجانغ (معجون الصويا المخمر)', th: 'เต้าเจี้ยวเกาหลี (ดเวนจัง)',
    },
  },
  tteok: {
    fiche: { emoji: '🍡', aisle: 'epicerie', pricePerKgOrL: 9, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Tteok (bâtonnets de gâteau de riz)', en: 'Tteok (rice cake sticks)', de: 'Tteok (Reiskuchenstangen)', es: 'Tteok (barritas de pastel de arroz)',
      it: 'Tteok (bastoncini di torta di riso)', pt: 'Tteok (bastões de bolo de arroz)', nl: 'Tteok (rijstcakestaafjes)', sv: 'Tteok (riskaksstavar)',
      ru: 'Ттоки (рисовые палочки)', zh: '韩式年糕条', ja: 'トッポッキ用餅', ar: 'تيوك (أصابع كعك الأرز)', th: 'ต็อก (แป้งข้าวเกาหลีแท่ง)',
    },
  },
  dangmyeon: {
    fiche: { emoji: '🍜', aisle: 'epicerie', pricePerKgOrL: 12, pack: { qty: 250, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Nouilles de patate douce (dangmyeon)', en: 'Sweet potato glass noodles (dangmyeon)', de: 'Süßkartoffel-Glasnudeln (Dangmyeon)',
      es: 'Fideos de boniato (dangmyeon)', it: 'Spaghetti di patata dolce (dangmyeon)', pt: 'Massa de batata-doce (dangmyeon)',
      nl: 'Zoete-aardappelglasnoedels (dangmyeon)', sv: 'Glasnudlar av sötpotatis (dangmyeon)', ru: 'Стеклянная лапша из батата (танмён)',
      zh: '韩式红薯粉条', ja: 'タンミョン（さつまいも春雨）', ar: 'نودلز البطاطا الحلوة (دانغميون)', th: 'วุ้นเส้นมันเทศเกาหลี (ดังมยอน)',
    },
  },
  nori: {
    fiche: { emoji: '🟩', aisle: 'epicerie', pricePerUnit: 0.4, pack: { qty: 10, unit: 'u', label: 'paquet' }, pantry: false },
    noms: {
      fr: 'Feuilles de nori', en: 'Nori sheets', de: 'Noriblätter', es: 'Hojas de nori', it: 'Fogli di alga nori', pt: 'Folhas de nori',
      nl: 'Nori vellen', sv: 'Noriark', ru: 'Листы нори', zh: '海苔片', ja: '焼き海苔', ar: 'أوراق نوري', th: 'แผ่นสาหร่ายโนริ',
    },
  },
  'poitrine-porc': {
    fiche: { emoji: '🥓', aisle: 'viandes-poissons', pricePerKgOrL: 11, pack: { qty: 500, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Poitrine de porc fraîche', en: 'Fresh pork belly', de: 'Frischer Schweinebauch', es: 'Panceta fresca de cerdo', it: 'Pancetta fresca di maiale',
      pt: 'Entremeada de porco fresca', nl: 'Verse buikspek', sv: 'Färskt sidfläsk', ru: 'Свиная грудинка (свежая)', zh: '鲜五花肉', ja: '豚バラ肉',
      ar: 'لحم بطن الخنزير الطازج', th: 'หมูสามชั้น',
    },
  },
  'plat-cotes-boeuf': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 16, pack: { qty: 1000, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Plat de côtes de bœuf coupé fin', en: 'Thin-cut beef short ribs', de: 'Dünn geschnittene Rinderrippe', es: 'Costilla de ternera en corte fino',
      it: 'Costine di manzo tagliate sottili', pt: 'Costela de vaca em corte fino', nl: 'Dun gesneden runderribben', sv: 'Tunnskurna högrevsrevben',
      ru: 'Говяжьи рёбрышки тонкой нарезки', zh: '薄切牛小排', ja: '薄切り牛カルビ', ar: 'أضلاع البقر المقطعة رقيقاً', th: 'ซี่โครงวัวสไลซ์บาง',
    },
  },
};
