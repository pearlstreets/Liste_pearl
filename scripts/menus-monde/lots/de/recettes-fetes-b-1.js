// Fêtes (lot b) : Noël.
module.exports = [
  {
    id: 'zimtsterne-etoiles-cannelle-amandes', course: 'dessert', timeMin: 90, difficulty: 2, kcal: 90, protein: 2, leftoverOk: true, keepDays: 14, freezable: true,
    tags: ['hiver', 'four'],
    ing: 'amande-poudre 300 g, sucre-glace 250 g, oeuf 3 u, cannelle 2 cc, citron 1 u',
    timers: { 2: [1800, 'repos'], 3: [720, 'four'] }, oven: 150,
    t: {
      fr: ['Zimtsterne, étoiles de Noël à la cannelle et aux amandes', "Monter les blancs d'œufs en neige, ajouter le sucre glace et le jus de citron, puis réserver un tiers de ce glaçage.", "Mélanger le reste avec la poudre d'amandes et la cannelle en une pâte.", "Étaler sur 1 cm, découper des étoiles, les glacer avec le glaçage réservé et laisser sécher 30 minutes.", "Cuire 12 minutes au four à 150 °C, le glaçage doit rester blanc."],
      en: ['Zimtsterne, cinnamon almond Christmas stars', 'Whisk the egg whites stiff, add the icing sugar and lemon juice, then set aside a third of this icing.', 'Mix the rest with the ground almonds and cinnamon into a dough.', 'Roll to 1 cm, cut stars, spread with the reserved icing and dry for 30 minutes.', 'Bake for 12 minutes at 150 °C; the icing should stay white.'],
      de: ['Zimtsterne', 'Eiweiß steif schlagen, Puderzucker und Zitronensaft unterrühren und ein Drittel als Glasur beiseitestellen.', 'Den Rest mit gemahlenen Mandeln und Zimt zu einem Teig verarbeiten.', '1 cm dick ausrollen, Sterne ausstechen, mit der Glasur bestreichen und 30 Minuten trocknen lassen.', '12 Minuten bei 150 °C backen, die Glasur soll weiß bleiben.'],
      es: ['Zimtsterne, estrellas navideñas de canela y almendra', 'Montar las claras a punto de nieve, añadir el azúcar glas y el zumo de limón y reservar un tercio del glaseado.', 'Mezclar el resto con la almendra molida y la canela hasta formar una masa.', 'Estirar a 1 cm, cortar estrellas, cubrirlas con el glaseado reservado y dejar secar 30 minutos.', 'Hornear 12 minutos a 150 °C; el glaseado debe quedar blanco.'],
      it: ['Zimtsterne, stelle di Natale alla cannella e mandorle', 'Montare gli albumi a neve, unire zucchero a velo e succo di limone e tenere da parte un terzo della glassa.', 'Mescolare il resto con farina di mandorle e cannella fino a un impasto.', 'Stendere a 1 cm, ritagliare le stelle, glassarle e far asciugare 30 minuti.', 'Cuocere 12 minuti a 150 °C, la glassa deve restare bianca.'],
      pt: ['Zimtsterne, estrelas de Natal de canela e amêndoa', 'Bater as claras em castelo, juntar o açúcar em pó e o sumo de limão e reservar um terço do glacê.', 'Misturar o resto com a amêndoa moída e a canela até formar uma massa.', 'Estender com 1 cm, cortar estrelas, cobrir com o glacê reservado e secar 30 minutos.', 'Cozer 12 minutos a 150 °C; o glacê deve ficar branco.'],
      nl: ['Zimtsterne, kaneel-amandelsterren', 'Klop de eiwitten stijf, voeg poedersuiker en citroensap toe en houd een derde apart als glazuur.', 'Meng de rest met gemalen amandelen en kaneel tot een deeg.', 'Rol uit tot 1 cm, steek sterren uit, bestrijk met het glazuur en laat 30 minuten drogen.', 'Bak 12 minuten op 150 °C; het glazuur moet wit blijven.'],
      sv: ['Zimtsterne, kanel- och mandelstjärnor', 'Vispa äggvitorna till hårt skum, rör ner florsocker och citronsaft och spara en tredjedel till glasyr.', 'Blanda resten med mandelmjöl och kanel till en deg.', 'Kavla till 1 cm, stansa ut stjärnor, bred på glasyren och låt torka 30 minuter.', 'Grädda 12 minuter i 150 °C; glasyren ska förbli vit.'],
      ru: ['Циммтштерне: миндальные звёзды с корицей', 'Взбейте белки в крепкую пену, добавьте сахарную пудру и лимонный сок, отложите треть для глазури.', 'Остальное смешайте с молотым миндалём и корицей в тесто.', 'Раскатайте до 1 см, вырежьте звёзды, покройте глазурью и подсушите 30 минут.', 'Выпекайте 12 минут при 150 °C, глазурь должна остаться белой.'],
      zh: ['德式肉桂杏仁星星饼干', '蛋白打发至硬性，加入糖粉和柠檬汁，留出三分之一作糖霜。', '其余与杏仁粉和肉桂拌成面团。', '擀成1厘米厚，切出星形，涂上糖霜，晾干30分钟。', '150 °C烤12分钟，糖霜应保持洁白。'],
      ja: ['ツィムトシュテルネ（シナモンの星クッキー）', '卵白をしっかり泡立て、粉砂糖とレモン汁を加え、3分の1をアイシング用に取り分けます。', '残りにアーモンドプードルとシナモンを混ぜて生地にします。', '厚さ1cmに伸ばして星型で抜き、アイシングを塗って30分乾かします。', '150 °Cで12分、アイシングが白いまま焼き上げます。'],
      ar: ['نجوم القرفة واللوز', 'خفق بياض البيض حتى يتماسك وإضافة السكر البودرة وعصير الليمون والاحتفاظ بثلث الخليط للتزيين.', 'خلط الباقي مع اللوز المطحون والقرفة حتى عجينة.', 'فردها بسمك 1 سم وتقطيع نجوم ودهنها بالخليط المحفوظ وتركها تجف 30 دقيقة.', 'خبزها 12 دقيقة على 150 °C مع بقاء الطبقة العلوية بيضاء.'],
      th: ['คุกกี้ดาวอบเชยอัลมอนด์แบบเยอรมัน', 'ตีไข่ขาวให้ตั้งยอด ใส่น้ำตาลไอซิ่งและน้ำเลมอน แบ่งไว้หนึ่งในสามสำหรับเคลือบ', 'ผสมส่วนที่เหลือกับอัลมอนด์ป่นและอบเชยเป็นแป้ง', 'รีดหนา 1 ซม. กดเป็นรูปดาว ทาไอซิ่งที่แบ่งไว้ แล้วผึ่ง 30 นาที', 'อบ 12 นาทีที่ 150 °C ให้ไอซิ่งยังขาวอยู่']
    }
  }
];
