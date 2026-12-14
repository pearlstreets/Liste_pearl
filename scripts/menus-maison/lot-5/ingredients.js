// Recettes faites maison, lot 5 (plats francais, entrees, soupes, accompagnements) : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  andouillette: {
    fiche: { emoji: '🌭', aisle: 'viandes-poissons', pricePerUnit: 2.5, pack: { qty: 4, unit: 'u', label: 'lot de 4' }, pantry: false, allergens: ['porc'] },
    noms: {
      fr: 'Andouillette', en: 'Andouillette (French tripe sausage)', de: 'Andouillette (französische Kuttelwurst)', es: 'Andouillette (salchicha de callos)',
      it: 'Andouillette (salsiccia di trippa)', pt: 'Andouillette (salsicha de tripas)', nl: 'Andouillette (Franse pensworst)', sv: 'Andouillette (fransk innanmätskorv)',
      ru: 'Андуйетт (французская колбаска из рубца)', zh: '法式猪肚肠', ja: 'アンドゥイエット（豚の内臓ソーセージ）', ar: 'نقانق الأندويت الفرنسية', th: 'ไส้กรอกอองดุยเย็ต',
    },
  },
  beaufort: {
    fiche: { emoji: '🧀', aisle: 'cremerie', pricePerKgOrL: 26, pack: { qty: 300, unit: 'g', label: 'morceau' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Beaufort', en: 'Beaufort cheese', de: 'Beaufort-Käse', es: 'Queso beaufort', it: 'Formaggio beaufort', pt: 'Queijo beaufort',
      nl: 'Beaufortkaas', sv: 'Beaufortost', ru: 'Сыр бофор', zh: '博福尔奶酪', ja: 'ボーフォールチーズ', ar: 'جبن بوفور', th: 'ชีสโบฟอร์',
    },
  },
  cognac: {
    fiche: { emoji: '🥃', aisle: 'boissons', pricePerKgOrL: 40, pack: { qty: 700, unit: 'ml', label: 'bouteille' }, pantry: true },
    noms: {
      fr: 'Cognac', en: 'Cognac (brandy)', de: 'Cognac (Weinbrand)', es: 'Coñac', it: 'Cognac (brandy)', pt: 'Conhaque',
      nl: 'Cognac', sv: 'Konjak', ru: 'Коньяк', zh: '干邑白兰地', ja: 'コニャック', ar: 'كونياك', th: 'คอนยัค',
    },
  },
  crozets: {
    fiche: { emoji: '🍝', aisle: 'epicerie', pricePerKgOrL: 8, pack: { qty: 400, unit: 'g', label: 'sachet' }, pantry: true, allergens: ['gluten', 'oeuf'] },
    noms: {
      fr: 'Crozets (petites pâtes carrées de Savoie)', en: 'Crozets (small square pasta from Savoy)', de: 'Crozets (kleine quadratische Nudeln aus Savoyen)',
      es: 'Crozets (pasta cuadrada pequeña de Saboya)', it: 'Crozets (piccola pasta quadrata della Savoia)', pt: 'Crozets (massa quadrada pequena da Saboia)',
      nl: 'Crozets (kleine vierkante pasta uit Savoie)', sv: 'Crozets (små fyrkantiga pastabitar från Savojen)', ru: 'Крозе (маленькая квадратная паста из Савойи)',
      zh: '萨瓦方形小面片', ja: 'クロゼ（サヴォワ地方の四角い小型パスタ）', ar: 'كروزيه (معكرونة مربعة صغيرة من سافوا)', th: 'โครเซ่ (พาสต้าสี่เหลี่ยมเล็กจากซาวัว)',
    },
  },
  entrecote: {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 32, pack: { qty: 400, unit: 'g', label: 'pièce' }, pantry: false },
    noms: {
      fr: 'Entrecôte de bœuf', en: 'Rib-eye steak', de: 'Rinder-Entrecôte', es: 'Entrecot de ternera', it: 'Costata di manzo (entrecôte)', pt: 'Entrecosto de vaca',
      nl: 'Runderentrecote', sv: 'Entrecôte', ru: 'Говяжий антрекот', zh: '肋眼牛排', ja: '牛リブロースステーキ', ar: 'شريحة ضلع لحم البقر (أنتريكوت)', th: 'สเต๊กเนื้อริบอาย',
    },
  },
  escargots: {
    fiche: { emoji: '🐌', aisle: 'epicerie', pricePerUnit: 0.35, pack: { qty: 24, unit: 'u', label: 'boîte de 24 avec coquilles' }, pantry: true, allergens: ['crustaces'] },
    noms: {
      fr: 'Escargots en conserve (avec coquilles)', en: 'Canned snails (with shells)', de: 'Weinbergschnecken aus der Dose (mit Häusern)',
      es: 'Caracoles en conserva (con conchas)', it: 'Lumache in scatola (con gusci)', pt: 'Caracóis em conserva (com conchas)',
      nl: 'Slakken uit blik (met huisjes)', sv: 'Konserverade sniglar (med skal)', ru: 'Консервированные улитки (с раковинами)',
      zh: '罐装蜗牛（附壳）', ja: 'エスカルゴ缶詰（殻付き）', ar: 'حلزون معلب (مع الأصداف)', th: 'หอยทากบรรจุกระป๋อง (พร้อมเปลือก)',
    },
  },
  'filet-boeuf': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 50, pack: { qty: 600, unit: 'g', label: '4 tournedos' }, pantry: false },
    noms: {
      fr: 'Filet de bœuf (tournedos)', en: 'Beef fillet (tournedos)', de: 'Rinderfilet (Tournedos)', es: 'Solomillo de ternera (tournedós)',
      it: 'Filetto di manzo (tournedos)', pt: 'Lombo de vaca (tornedó)', nl: 'Ossenhaas (tournedos)', sv: 'Oxfilé (tournedos)',
      ru: 'Говяжья вырезка (турнедо)', zh: '牛里脊（菲力）', ja: '牛ヒレ肉（トゥルヌド）', ar: 'فيليه لحم البقر (تورنيدو)', th: 'เนื้อสันในวัว (ตูร์เนโด)',
    },
  },
  'foie-veau': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 35, pack: { qty: 600, unit: 'g', label: 'tranches' }, pantry: false },
    noms: {
      fr: 'Foie de veau', en: 'Calf liver', de: 'Kalbsleber', es: 'Hígado de ternera', it: 'Fegato di vitello', pt: 'Fígado de vitela',
      nl: 'Kalfslever', sv: 'Kalvlever', ru: 'Телячья печень', zh: '小牛肝', ja: '仔牛のレバー', ar: 'كبد العجل', th: 'ตับลูกวัว',
    },
  },
  'graisse-canard': {
    fiche: { emoji: '🫙', aisle: 'epicerie', pricePerKgOrL: 12, pack: { qty: 600, unit: 'g', label: 'bocal' }, pantry: true },
    noms: {
      fr: 'Graisse de canard', en: 'Duck fat', de: 'Entenfett', es: 'Grasa de pato', it: "Grasso d'anatra", pt: 'Gordura de pato',
      nl: 'Eendenvet', sv: 'Ankfett', ru: 'Утиный жир', zh: '鸭油', ja: '鴨脂', ar: 'دهن البط', th: 'ไขมันเป็ด',
    },
  },
  homard: {
    fiche: { emoji: '🦞', aisle: 'viandes-poissons', pricePerUnit: 22, pack: { qty: 1, unit: 'u', label: 'pièce (environ 600 g)' }, pantry: false, allergens: ['crustaces'] },
    noms: {
      fr: 'Homard', en: 'Lobster', de: 'Hummer', es: 'Bogavante', it: 'Astice', pt: 'Lavagante',
      nl: 'Kreeft', sv: 'Hummer', ru: 'Омар', zh: '龙虾', ja: 'オマール海老', ar: 'جراد البحر (لوبستر)', th: 'กุ้งมังกรล็อบสเตอร์',
    },
  },
  'langue-boeuf': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 12, pack: { qty: 1200, unit: 'g', label: 'pièce' }, pantry: false },
    noms: {
      fr: 'Langue de bœuf', en: 'Beef tongue', de: 'Rinderzunge', es: 'Lengua de ternera', it: 'Lingua di manzo', pt: 'Língua de vaca',
      nl: 'Rundertong', sv: 'Oxtunga', ru: 'Говяжий язык', zh: '牛舌', ja: '牛タン', ar: 'لسان البقر', th: 'ลิ้นวัว',
    },
  },
  lotte: {
    fiche: { emoji: '🐟', aisle: 'viandes-poissons', pricePerKgOrL: 30, pack: { qty: 1000, unit: 'g', label: 'queue' }, pantry: false, allergens: ['poisson'] },
    noms: {
      fr: 'Lotte (queue)', en: 'Monkfish tail', de: 'Seeteufel (Schwanzstück)', es: 'Rape (cola)', it: 'Coda di rana pescatrice', pt: 'Tamboril (cauda)',
      nl: 'Zeeduivel (staart)', sv: 'Marulk (stjärt)', ru: 'Морской чёрт (хвост)', zh: '鮟鱇鱼尾', ja: 'アンコウの尾身', ar: 'ذيل سمك الراهب', th: 'หางปลามังค์ฟิช',
    },
  },
  madere: {
    fiche: { emoji: '🍷', aisle: 'boissons', pricePerKgOrL: 15, pack: { qty: 750, unit: 'ml', label: 'bouteille' }, pantry: true, allergens: ['sulfites'] },
    noms: {
      fr: 'Vin de Madère', en: 'Madeira wine', de: 'Madeirawein', es: 'Vino de Madeira', it: 'Vino Madera', pt: 'Vinho da Madeira',
      nl: 'Madeirawijn', sv: 'Madeiravin', ru: 'Вино мадера', zh: '马德拉酒', ja: 'マデイラ酒', ar: 'نبيذ ماديرا', th: 'ไวน์มาเดรา',
    },
  },
  oseille: {
    fiche: { emoji: '🌿', aisle: 'fruits-legumes', pricePerKgOrL: 20, pack: { qty: 100, unit: 'g', label: 'botte' }, pantry: false },
    noms: {
      fr: 'Oseille', en: 'Sorrel', de: 'Sauerampfer', es: 'Acedera', it: 'Acetosa', pt: 'Azeda',
      nl: 'Zuring', sv: 'Syra', ru: 'Щавель', zh: '酸模', ja: 'ソレル（スイバ）', ar: 'الحميض', th: 'ผักซอร์เรล',
    },
  },
  'rognons-veau': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 18, pack: { qty: 800, unit: 'g', label: 'barquette' }, pantry: false },
    noms: {
      fr: 'Rognons de veau', en: 'Veal kidneys', de: 'Kalbsnieren', es: 'Riñones de ternera', it: 'Rognone di vitello', pt: 'Rins de vitela',
      nl: 'Kalfsniertjes', sv: 'Kalvnjure', ru: 'Телячьи почки', zh: '小牛腰子', ja: '仔牛の腎臓（ロニョン）', ar: 'كلاوي العجل', th: 'ไตลูกวัว',
    },
  },
  'tete-veau': {
    fiche: { emoji: '🥩', aisle: 'viandes-poissons', pricePerKgOrL: 12, pack: { qty: 1200, unit: 'g', label: 'roulée' }, pantry: false },
    noms: {
      fr: 'Tête de veau roulée', en: "Rolled calf's head", de: 'Gerollter Kalbskopf', es: 'Cabeza de ternera enrollada', it: 'Testina di vitello arrotolata',
      pt: 'Cabeça de vitela enrolada', nl: 'Gerolde kalfskop', sv: 'Rullat kalvhuvud', ru: 'Рулет из телячьей головы', zh: '小牛头肉卷',
      ja: '仔牛の頭肉のロール', ar: 'رأس العجل الملفوف', th: 'เนื้อหัวลูกวัวม้วน',
    },
  },
};
