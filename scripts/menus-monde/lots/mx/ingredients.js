// Lot Mexique : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'tortilla-mais': {
    fiche: { emoji: '🫓', aisle: 'epicerie', pricePerUnit: 0.3, pack: { qty: 10, unit: 'u', label: 'paquet de 10' }, pantry: false },
    noms: {
      fr: 'Tortillas de maïs', en: 'Corn tortillas', de: 'Maistortillas', es: 'Tortillas de maíz', it: 'Tortillas di mais',
      pt: 'Tortilhas de milho', nl: 'Maistortilla\'s', sv: 'Majstortillas', ru: 'Кукурузные тортильи', zh: '玉米薄饼',
      ja: 'コーントルティーヤ', ar: 'تورتيلا الذرة', th: 'แผ่นตอร์ติญาข้าวโพด',
    },
  },
  'masa-harina': {
    fiche: { emoji: '🌽', aisle: 'epicerie', pricePerKgOrL: 5, pack: { qty: 1000, unit: 'g', label: 'paquet' }, pantry: false },
    noms: {
      fr: 'Masa harina (farine de maïs nixtamalisé)', en: 'Masa harina (nixtamalized corn flour)', de: 'Masa Harina (nixtamalisiertes Maismehl)',
      es: 'Masa harina (harina de maíz nixtamalizado)', it: 'Masa harina (farina di mais nixtamalizzato)', pt: 'Masa harina (farinha de milho nixtamalizado)',
      nl: 'Masa harina (genixtamaliseerd maismeel)', sv: 'Masa harina (nixtamaliserat majsmjöl)', ru: 'Маса харина (никстамализованная кукурузная мука)',
      zh: '玛莎玉米粉（碱化玉米粉）', ja: 'マサ・アリーナ（ニシュタマル化したトウモロコシ粉）', ar: 'ماسا هارينا (دقيق ذرة منقوع بالجير)', th: 'แป้งมาซาอารีนา (แป้งข้าวโพดนิกซ์ตามาล)',
    },
  },
  'piments-sees': {
    fiche: { emoji: '🌶️', aisle: 'epicerie', pricePerKgOrL: 60, pack: { qty: 50, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Piments séchés mexicains (guajillo ou ancho)', en: 'Mexican dried chilies (guajillo or ancho)', de: 'Getrocknete mexikanische Chilis (Guajillo oder Ancho)',
      es: 'Chiles secos (guajillo o ancho)', it: 'Peperoncini secchi messicani (guajillo o ancho)', pt: 'Pimentas secas mexicanas (guajillo ou ancho)',
      nl: 'Gedroogde Mexicaanse pepers (guajillo of ancho)', sv: 'Torkad mexikansk chili (guajillo eller ancho)', ru: 'Сушёный мексиканский перец (гуахильо или анчо)',
      zh: '墨西哥干辣椒（瓜希柳或安丘）', ja: 'メキシコの乾燥唐辛子（グアヒージョまたはアンチョ）', ar: 'فلفل مكسيكي مجفف (غواخيو أو أنشو)', th: 'พริกแห้งเม็กซิกัน (กวาฮีโยหรืออันโช)',
    },
  },
  'epi-mais': {
    fiche: { emoji: '🌽', aisle: 'fruits-legumes', pricePerUnit: 1.2, pack: { qty: 2, unit: 'u', label: 'lot de 2 (sous vide)' }, pantry: false },
    noms: {
      fr: 'Épis de maïs', en: 'Corn on the cob', de: 'Maiskolben', es: 'Mazorcas de maíz', it: 'Pannocchie di mais', pt: 'Maçarocas de milho',
      nl: 'Maiskolven', sv: 'Majskolvar', ru: 'Початки кукурузы', zh: '玉米棒', ja: 'トウモロコシ（穂付き）', ar: 'كيزان الذرة', th: 'ฝักข้าวโพด',
    },
  },
};
