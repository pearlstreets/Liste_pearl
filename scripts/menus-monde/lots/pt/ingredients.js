// Lot Portugal : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'morue-salee': {
    fiche: { emoji: '🐟', aisle: 'viandes-poissons', pricePerKgOrL: 18, pack: { qty: 500, unit: 'g', label: 'morceaux' }, pantry: false, allergens: ['poisson'] },
    noms: {
      fr: 'Morue salée', en: 'Salt cod', de: 'Stockfisch (gesalzener Kabeljau)', es: 'Bacalao salado', it: 'Baccalà', pt: 'Bacalhau salgado', nl: 'Gezouten kabeljauw (bakkeljauw)',
      sv: 'Kabeljo (saltad torsk)', ru: 'Солёная треска', zh: '咸鳕鱼', ja: '塩漬けタラ（バカリャウ）', ar: 'سمك القد المملح', th: 'ปลาค็อดเค็ม',
    },
  },
};
