// Lot Nigeria : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'graines-courge': {
    fiche: { emoji: '🎃', aisle: 'epicerie', pricePerKgOrL: 18, pack: { qty: 200, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Graines de courge décortiquées', en: 'Shelled pumpkin seeds', de: 'Geschälte Kürbiskerne', es: 'Pipas de calabaza peladas',
      it: 'Semi di zucca decorticati', pt: 'Sementes de abóbora descascadas', nl: 'Gepelde pompoenpitten', sv: 'Skalade pumpafrön',
      ru: 'Очищенные тыквенные семечки', zh: '去壳南瓜子', ja: 'むきかぼちゃの種', ar: 'بذور القرع المقشرة', th: 'เมล็ดฟักทองกะเทาะเปลือก',
    },
  },
  igname: {
    fiche: { emoji: '🍠', aisle: 'fruits-legumes', pricePerKgOrL: 4, pack: { qty: 1000, unit: 'g', label: 'lot' }, pantry: false },
    noms: {
      fr: 'Igname', en: 'Yam', de: 'Yamswurzel', es: 'Ñame', it: 'Igname', pt: 'Inhame', nl: 'Yam', sv: 'Jams',
      ru: 'Ямс', zh: '山药（非洲薯蓣）', ja: 'ヤムイモ', ar: 'يام', th: 'มันเสา',
    },
  },
};
