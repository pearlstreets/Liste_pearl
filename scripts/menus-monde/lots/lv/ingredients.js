// Lot Lettonie : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  'hareng-marine': {
    fiche: { emoji: '🐟', aisle: 'viandes-poissons', pricePerKgOrL: 16, pack: { qty: 250, unit: 'g', label: 'barquette' }, pantry: false, allergens: ['poisson'] },
    noms: {
      fr: 'Filets de hareng marinés', en: 'Marinated herring fillets', de: 'Marinierte Heringsfilets', es: 'Filetes de arenque marinado',
      it: 'Filetti di aringa marinata', pt: 'Filetes de arenque marinado', nl: 'Gemarineerde haringfilets', sv: 'Inlagda sillfiléer',
      ru: 'Филе маринованной сельди', zh: '腌鲱鱼柳', ja: 'ニシンの酢漬けフィレ', ar: 'شرائح رنجة متبلة', th: 'เนื้อปลาเฮร์ริงหมัก',
    },
  },
  'pain-seigle': {
    fiche: { emoji: '🍞', aisle: 'boulangerie', pricePerUnit: 0.4, pack: { qty: 10, unit: 'u', label: 'paquet (tranches)' }, pantry: false, allergens: ['gluten'] },
    noms: {
      fr: 'Pain de seigle (tranche)', en: 'Rye bread (slice)', de: 'Roggenbrot (Scheibe)', es: 'Pan de centeno (rebanada)',
      it: 'Pane di segale (fetta)', pt: 'Pão de centeio (fatia)', nl: 'Roggebrood (snee)', sv: 'Rågbröd (skiva)',
      ru: 'Ржаной хлеб (ломтик)', zh: '黑麦面包（片）', ja: 'ライ麦パン（スライス）', ar: 'خبز الجاودار (شريحة)', th: 'ขนมปังไรย์ (แผ่น)',
    },
  },
};
