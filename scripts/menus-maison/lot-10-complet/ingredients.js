// Recettes faites maison, lot 10 (complet) : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  chataigne: {
    fiche: { emoji: '🌰', aisle: 'epicerie', pricePerKgOrL: 12, pack: { qty: 400, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Châtaignes cuites (sous vide)', en: 'Cooked chestnuts (vacuum-packed)', de: 'Gegarte Maronen (vakuumverpackt)',
      es: 'Castañas cocidas (envasadas al vacío)', it: 'Castagne cotte (sottovuoto)', pt: 'Castanhas cozidas (embaladas a vácuo)',
      nl: 'Gekookte kastanjes (vacuümverpakt)', sv: 'Kokta kastanjer (vakuumförpackade)', ru: 'Варёные каштаны (в вакуумной упаковке)',
      zh: '熟栗子（真空包装）', ja: '加熱済みの栗（真空パック）', ar: 'كستناء مطبوخة (معبأة بالتفريغ)', th: 'เกาลัดต้มสุก (แพ็กสุญญากาศ)',
    },
  },
  grenade: {
    fiche: { emoji: '🍎', aisle: 'fruits-legumes', pricePerUnit: 1.5, pack: { qty: 1, unit: 'u', label: 'pièce' }, pantry: false },
    noms: {
      fr: 'Grenade (fruit)', en: 'Pomegranate', de: 'Granatapfel', es: 'Granada (fruta)', it: 'Melagrana', pt: 'Romã',
      nl: 'Granaatappel', sv: 'Granatäpple', ru: 'Гранат', zh: '石榴', ja: 'ザクロ', ar: 'رمان', th: 'ทับทิม',
    },
  },
  'fleur-sureau': {
    fiche: { emoji: '🌼', aisle: 'fruits-legumes', pricePerUnit: 0.3, pack: { qty: 20, unit: 'u', label: 'lot de 20' }, pantry: false },
    noms: {
      fr: 'Fleurs de sureau (ombelles fraîches)', en: 'Elderflowers (fresh heads)', de: 'Holunderblüten (frische Dolden)',
      es: 'Flores de saúco (umbelas frescas)', it: 'Fiori di sambuco (ombrelle fresche)', pt: 'Flores de sabugueiro (umbelas frescas)',
      nl: 'Vlierbloesem (verse schermen)', sv: 'Fläderblommor (färska klasar)', ru: 'Цветы бузины (свежие соцветия)',
      zh: '接骨木花（新鲜花序）', ja: 'エルダーフラワー（生の花房）', ar: 'أزهار البيلسان (عناقيد طازجة)', th: 'ดอกเอลเดอร์ (ช่อดอกสด)',
    },
  },
  'haricot-azuki': {
    fiche: { emoji: '🫘', aisle: 'epicerie', pricePerKgOrL: 8, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Haricots azuki secs', en: 'Dried adzuki beans', de: 'Getrocknete Azukibohnen', es: 'Judías azuki secas',
      it: 'Fagioli azuki secchi', pt: 'Feijão azuki seco', nl: 'Gedroogde adzukibonen', sv: 'Torkade adzukibönor',
      ru: 'Сухая фасоль адзуки', zh: '干红小豆', ja: '乾燥小豆', ar: 'فاصوليا الأزوكي المجففة', th: 'ถั่วแดงอะซูกิแห้ง',
    },
  },
};
