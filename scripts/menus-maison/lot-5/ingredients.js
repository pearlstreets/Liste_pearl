// Recettes faites maison, lot 5 (plats francais, entrees, soupes, accompagnements) : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  cognac: {
    fiche: { emoji: '🥃', aisle: 'boissons', pricePerKgOrL: 40, pack: { qty: 700, unit: 'ml', label: 'bouteille' }, pantry: true },
    noms: {
      fr: 'Cognac', en: 'Cognac (brandy)', de: 'Cognac (Weinbrand)', es: 'Coñac', it: 'Cognac (brandy)', pt: 'Conhaque',
      nl: 'Cognac', sv: 'Konjak', ru: 'Коньяк', zh: '干邑白兰地', ja: 'コニャック', ar: 'كونياك', th: 'คอนยัค',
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
  lotte: {
    fiche: { emoji: '🐟', aisle: 'viandes-poissons', pricePerKgOrL: 30, pack: { qty: 1000, unit: 'g', label: 'queue' }, pantry: false, allergens: ['poisson'] },
    noms: {
      fr: 'Lotte (queue)', en: 'Monkfish tail', de: 'Seeteufel (Schwanzstück)', es: 'Rape (cola)', it: 'Coda di rana pescatrice', pt: 'Tamboril (cauda)',
      nl: 'Zeeduivel (staart)', sv: 'Marulk (stjärt)', ru: 'Морской чёрт (хвост)', zh: '鮟鱇鱼尾', ja: 'アンコウの尾身', ar: 'ذيل سمك الراهب', th: 'หางปลามังค์ฟิช',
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
};
