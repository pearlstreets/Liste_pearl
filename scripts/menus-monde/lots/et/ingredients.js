// Lot Ethiopie : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'farine-teff': {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 9, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Farine de teff', en: 'Teff flour', de: 'Teffmehl', es: 'Harina de teff', it: 'Farina di teff', pt: 'Farinha de teff', nl: 'Teffmeel',
      sv: 'Teffmjöl', ru: 'Мука теффа', zh: '苔麸粉', ja: 'テフ粉', ar: 'دقيق التيف', th: 'แป้งเทฟ',
    },
  },
  berbere: {
    fiche: { emoji: '🌶️', aisle: 'epicerie', pricePerKgOrL: 40, pack: { qty: 50, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Berbéré (mélange d\'épices éthiopien)', en: 'Berbere (Ethiopian spice blend)', de: 'Berbere (äthiopische Gewürzmischung)',
      es: 'Berbere (mezcla de especias etíope)', it: 'Berbere (miscela di spezie etiope)', pt: 'Berbere (mistura de especiarias etíope)',
      nl: 'Berbere (Ethiopische kruidenmix)', sv: 'Berbere (etiopisk kryddblandning)', ru: 'Бербере (эфиопская смесь специй)',
      zh: '柏柏尔香料（埃塞俄比亚混合香料）', ja: 'ベルベレ（エチオピアのミックススパイス）', ar: 'بربري (خلطة توابل إثيوبية)', th: 'เบอร์เบเร (เครื่องเทศผสมเอธิโอเปีย)',
    },
  },
};
