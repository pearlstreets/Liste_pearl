// Lot Vietnam : nouveaux ingredients (fiche ingredients.json + nom dans les 13 langues).
module.exports = {
  badiane: {
    fiche: { emoji: '⭐', aisle: 'epicerie', pricePerKgOrL: 30, pack: { qty: 50, unit: 'g', label: 'sachet' }, pantry: true },
    noms: {
      fr: 'Badiane (anis étoilé)', en: 'Star anise', de: 'Sternanis', es: 'Anís estrellado', it: 'Anice stellato', pt: 'Anis-estrelado', nl: 'Steranijs',
      sv: 'Stjärnanis', ru: 'Бадьян (звёздчатый анис)', zh: '八角', ja: '八角（スターアニス）', ar: 'اليانسون النجمي', th: 'โป๊ยกั๊ก',
    },
  },
  'farine-riz': {
    fiche: { emoji: '🌾', aisle: 'epicerie', pricePerKgOrL: 3.5, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Farine de riz', en: 'Rice flour', de: 'Reismehl', es: 'Harina de arroz', it: 'Farina di riso', pt: 'Farinha de arroz', nl: 'Rijstmeel',
      sv: 'Rismjöl', ru: 'Рисовая мука', zh: '大米粉', ja: '米粉', ar: 'دقيق الأرز', th: 'แป้งข้าวเจ้า',
    },
  },
  'pate-tamarin': {
    fiche: { emoji: '🫙', aisle: 'epicerie', pricePerKgOrL: 15, pack: { qty: 200, unit: 'g', label: 'pot' }, pantry: true },
    noms: {
      fr: 'Pâte de tamarin', en: 'Tamarind paste', de: 'Tamarindenpaste', es: 'Pasta de tamarindo', it: 'Pasta di tamarindo', pt: 'Pasta de tamarindo',
      nl: 'Tamarindepasta', sv: 'Tamarindpasta', ru: 'Паста из тамаринда', zh: '罗望子酱', ja: 'タマリンドペースト', ar: 'معجون التمر الهندي', th: 'น้ำมะขามเปียก',
    },
  },
  'haricots-mungo': {
    fiche: { emoji: '🫘', aisle: 'epicerie', pricePerKgOrL: 5, pack: { qty: 500, unit: 'g', label: 'sachet' }, pantry: false },
    noms: {
      fr: 'Haricots mungo jaunes décortiqués', en: 'Split yellow mung beans', de: 'Geschälte gelbe Mungbohnen', es: 'Judías mungo amarillas peladas',
      it: 'Fagioli mungo gialli decorticati', pt: 'Feijão-mungo amarelo descascado', nl: 'Gepelde gele mungbonen', sv: 'Skalade gula mungbönor',
      ru: 'Очищенная жёлтая фасоль мунг (маш)', zh: '去皮绿豆瓣', ja: '皮むき緑豆（ムング豆）', ar: 'فاصوليا المونج الصفراء المقشورة', th: 'ถั่วเขียวซีก',
    },
  },
  'extrait-pandan': {
    fiche: { emoji: '🌿', aisle: 'epicerie', pricePerKgOrL: 60, pack: { qty: 30, unit: 'ml', label: 'flacon' }, pantry: true },
    noms: {
      fr: 'Extrait de pandan', en: 'Pandan extract', de: 'Pandanextrakt', es: 'Extracto de pandan', it: 'Estratto di pandan', pt: 'Extrato de pandan',
      nl: 'Pandanextract', sv: 'Pandanextrakt', ru: 'Экстракт пандана', zh: '香兰精', ja: 'パンダンエッセンス', ar: 'خلاصة الباندان', th: 'กลิ่นใบเตย',
    },
  },
  'cafe-moulu': {
    fiche: { emoji: '☕', aisle: 'boissons', pricePerKgOrL: 16, pack: { qty: 250, unit: 'g', label: 'paquet' }, pantry: true },
    noms: {
      fr: 'Café moulu', en: 'Ground coffee', de: 'Gemahlener Kaffee', es: 'Café molido', it: 'Caffè macinato', pt: 'Café moído',
      nl: 'Gemalen koffie', sv: 'Malet kaffe', ru: 'Молотый кофе', zh: '咖啡粉', ja: 'コーヒー粉', ar: 'قهوة مطحونة', th: 'กาแฟบด',
    },
  },
};
