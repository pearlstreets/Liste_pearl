// Lot Bresil : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'haricots-noirs': {
    fiche: { emoji: '🫘', aisle: 'epicerie', pricePerKgOrL: 4, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Haricots noirs secs', en: 'Dried black beans', de: 'Getrocknete schwarze Bohnen', es: 'Frijoles negros secos', it: 'Fagioli neri secchi',
      pt: 'Feijão-preto seco', nl: 'Gedroogde zwarte bonen', sv: 'Torkade svarta bönor', ru: 'Сушёная чёрная фасоль', zh: '干黑豆', ja: '乾燥黒いんげん豆',
      ar: 'فاصوليا سوداء مجففة', th: 'ถั่วดำแห้ง',
    },
  },
  'farine-manioc': {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 6, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Farine de manioc grillée (farinha)', en: 'Toasted cassava flour (farinha)', de: 'Geröstetes Maniokmehl (Farinha)', es: 'Harina de mandioca tostada (farinha)',
      it: 'Farina di manioca tostata (farinha)', pt: 'Farinha de mandioca torrada', nl: 'Geroosterd cassavemeel (farinha)', sv: 'Rostat maniokmjöl (farinha)',
      ru: 'Обжаренная мука из маниоки (фаринья)', zh: '烤木薯粉（farinha）', ja: 'ローストキャッサバ粉（ファリーニャ）', ar: 'دقيق الكسافا المحمص (فارينيا)', th: 'แป้งมันสำปะหลังคั่ว (ฟารินญา)',
    },
  },
  'fecule-tapioca': {
    fiche: { emoji: '🥣', aisle: 'epicerie', pricePerKgOrL: 6, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Fécule de tapioca (polvilho)', en: 'Tapioca starch (polvilho)', de: 'Tapiokastärke (Polvilho)', es: 'Almidón de tapioca (polvilho)',
      it: 'Fecola di tapioca (polvilho)', pt: 'Polvilho (fécula de mandioca)', nl: 'Tapiocazetmeel (polvilho)', sv: 'Tapiokastärkelse (polvilho)',
      ru: 'Крахмал тапиоки (польвилью)', zh: '木薯淀粉（polvilho）', ja: 'タピオカ粉（ポルヴィーリョ）', ar: 'نشا التابيوكا (بولفيليو)', th: 'แป้งมันสำปะหลัง (โพลวิลโย)',
    },
  },
  'pulpe-acai': {
    fiche: { emoji: '🫐', aisle: 'surgeles', pricePerKgOrL: 18, pack: { qty: 400, unit: 'g', label: 'sachet de pulpe surgelée' }, pantry: false },
    noms: {
      fr: "Pulpe d'açaí surgelée", en: 'Frozen açaí pulp', de: 'Tiefgekühltes Açaí-Fruchtmark', es: 'Pulpa de açaí congelada', it: 'Polpa di açaí surgelata',
      pt: 'Polpa de açaí congelada', nl: 'Diepgevroren açaípulp', sv: 'Fryst açaípuré', ru: 'Замороженная мякоть асаи', zh: '冷冻巴西莓果泥', ja: '冷凍アサイーピューレ',
      ar: 'لب الأساي المجمد', th: 'เนื้ออาซาอิแช่แข็ง',
    },
  },
  'lait-concentre-sucre': {
    fiche: { emoji: '🥫', aisle: 'epicerie', pricePerKgOrL: 5.5, pack: { qty: 397, unit: 'g', label: 'boîte' }, pantry: false, allergens: ['lait'] },
    noms: {
      fr: 'Lait concentré sucré', en: 'Sweetened condensed milk', de: 'Gezuckerte Kondensmilch', es: 'Leche condensada', it: 'Latte condensato zuccherato',
      pt: 'Leite condensado', nl: 'Gezoete gecondenseerde melk', sv: 'Sötad kondenserad mjölk', ru: 'Сгущённое молоко', zh: '甜炼乳', ja: '加糖練乳',
      ar: 'حليب مكثف محلى', th: 'นมข้นหวาน',
    },
  },
};
