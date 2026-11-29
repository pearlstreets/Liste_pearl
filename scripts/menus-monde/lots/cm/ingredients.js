// Lot Cameroun : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
// Reutilises tels quels depuis les autres lots : plantain, manioc, pulpe-palme (ci), niebe, gombo, huile-palme (sn).
module.exports = {
  taro: {
    fiche: { emoji: '🥔', aisle: 'fruits-legumes', pricePerKgOrL: 4.5, pack: { qty: 1000, unit: 'g', label: 'lot' }, pantry: false },
    noms: {
      fr: 'Taro (macabo)', en: 'Taro root', de: 'Taro (Wasserbrotwurzel)', es: 'Malanga (taro)', it: 'Taro', pt: 'Inhame-coco (taro)',
      nl: 'Taro', sv: 'Taro', ru: 'Таро', zh: '芋头', ja: 'タロイモ', ar: 'القلقاس', th: 'เผือก',
    },
  },
};
