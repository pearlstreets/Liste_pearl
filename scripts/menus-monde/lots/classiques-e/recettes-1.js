// Grands classiques, lot E : moussaka et aligot saucisse, chacun en trois versions (complète, halal, casher).

// ---- Moussaka : étapes communes aux trois versions ----
const M_DEGORGER = {
  fr: "Couper les aubergines en rondelles de 1 cm, les saupoudrer d'une partie du sel et les laisser dégorger 30 minutes, puis les rincer et les sécher. Éplucher les pommes de terre et les trancher en rondelles de 5 mm.",
  en: "Cut the aubergines into 1 cm rounds, sprinkle them with some of the salt and leave to drain for 30 minutes, then rinse and pat dry. Peel the potatoes and slice them into 5 mm rounds.",
  de: "Die Auberginen in 1 cm dicke Scheiben schneiden, mit etwas Salz bestreuen und 30 Minuten Wasser ziehen lassen, dann abspülen und trocken tupfen. Die Kartoffeln schälen und in 5 mm dicke Scheiben schneiden.",
  es: "Cortar las berenjenas en rodajas de 1 cm, espolvorearlas con parte de la sal y dejarlas sudar 30 minutos; después, enjuagarlas y secarlas. Pelar las patatas y cortarlas en rodajas de 5 mm.",
  it: "Tagliare le melanzane a rondelle di 1 cm, cospargerle con parte del sale e lasciarle spurgare 30 minuti, poi sciacquarle e asciugarle. Sbucciare le patate e affettarle a rondelle di 5 mm.",
  pt: "Cortar as beringelas em rodelas de 1 cm, polvilhar com parte do sal e deixar libertar a água durante 30 minutos; depois passar por água e secar. Descascar as batatas e cortá-las em rodelas de 5 mm.",
  nl: "Snijd de aubergines in plakken van 1 cm, bestrooi ze met een deel van het zout en laat ze 30 minuten uitlekken; spoel ze daarna af en dep ze droog. Schil de aardappelen en snijd ze in plakjes van 5 mm.",
  sv: "Skär auberginerna i centimetertjocka skivor, strö över en del av saltet och låt dem vätska ur i 30 minuter. Skölj och torka dem. Skala potatisen och skär den i 5 mm tjocka skivor.",
  ru: "Нарезать баклажаны кружками толщиной 1 см, посыпать частью соли и оставить на 30 минут, чтобы вышел сок, затем промыть и обсушить. Картофель очистить и нарезать кружками по 5 мм.",
  zh: "茄子切成1厘米厚的圆片，撒上一部分盐，静置30分钟出水，然后冲洗并擦干。土豆去皮，切成5毫米厚的圆片。",
  ja: "なすは1cm厚の輪切りにして塩の一部をふり、30分おいて水分を出してから、洗って水気をふく。じゃがいもは皮をむき、5mm厚の輪切りにする。",
  ar: "يُقطّع الباذنجان حلقات بسمك 1 سم، ويُرشّ بجزء من الملح ويُترك 30 دقيقة ليخرج ماؤه، ثم يُشطف ويُجفّف. تُقشّر البطاطا وتُقطّع حلقات بسمك 5 مم.",
  th: "หั่นมะเขือม่วงเป็นแว่นหนา 1 ซม. โรยเกลือบางส่วน พักไว้ 30 นาทีให้คายน้ำ แล้วล้างและซับให้แห้ง ปอกมันฝรั่งและหั่นเป็นแว่นหนา 5 มม.",
};
const M_ROTIR = {
  fr: "Préchauffer le four à 220 °C. Étaler les aubergines et les pommes de terre sur deux plaques, les badigeonner d'une grande partie de l'huile d'olive, saler, poivrer et les cuire 25 minutes en les retournant à mi-cuisson. Baisser ensuite le four à 180 °C.",
  en: "Preheat the oven to 220 °C. Spread the aubergines and potatoes over two baking trays, brush with most of the olive oil, season with salt and pepper and roast for 25 minutes, turning halfway. Then lower the oven to 180 °C.",
  de: "Den Ofen auf 220 °C vorheizen. Auberginen und Kartoffeln auf zwei Blechen verteilen, mit dem Großteil des Olivenöls bestreichen, salzen, pfeffern und 25 Minuten backen, dabei nach der Hälfte wenden. Danach den Ofen auf 180 °C herunterschalten.",
  es: "Precalentar el horno a 220 °C. Repartir las berenjenas y las patatas en dos bandejas, pincelarlas con la mayor parte del aceite de oliva, salpimentar y asarlas 25 minutos, dándoles la vuelta a media cocción. Bajar después el horno a 180 °C.",
  it: "Preriscaldare il forno a 220 °C. Distribuire melanzane e patate su due teglie, spennellarle con gran parte dell'olio d'oliva, salare, pepare e cuocere 25 minuti, girandole a metà cottura. Poi abbassare il forno a 180 °C.",
  pt: "Pré-aquecer o forno a 220 °C. Dispor as beringelas e as batatas em dois tabuleiros, pincelar com a maior parte do azeite, temperar com sal e pimenta e assar 25 minutos, virando a meio. Depois baixar o forno para 180 °C.",
  nl: "Verwarm de oven voor op 220 °C. Verdeel de aubergines en aardappelen over twee bakplaten, bestrijk ze met het grootste deel van de olijfolie, breng op smaak met zout en peper en rooster ze 25 minuten; keer ze halverwege. Zet de oven daarna op 180 °C.",
  sv: "Sätt ugnen på 220 °C. Bred ut aubergine och potatis på två plåtar, pensla med det mesta av olivoljan, salta, peppra och rosta i 25 minuter, vänd efter halva tiden. Sänk sedan ugnen till 180 °C.",
  ru: "Разогреть духовку до 220 °C. Разложить баклажаны и картофель на двух противнях, смазать большей частью оливкового масла, посолить, поперчить и запекать 25 минут, перевернув в середине. Затем убавить духовку до 180 °C.",
  zh: "烤箱预热至220°C。茄子和土豆分别铺在两个烤盘上，刷上大部分橄榄油，撒盐和胡椒，烤25分钟，中途翻面。然后把烤箱调到180°C。",
  ja: "オーブンを220°Cに予熱する。なすとじゃがいもを2枚の天板に並べ、オリーブオイルの大部分を塗り、塩、こしょうをして、途中で裏返しながら25分焼く。その後、温度を180°Cに下げる。",
  ar: "يُسخّن الفرن إلى 220 درجة مئوية. يُوزّع الباذنجان والبطاطا على صينيتين، ويُدهنان بمعظم زيت الزيتون ويُتبّلان بالملح والفلفل ويُشويان 25 دقيقة مع قلبهما في منتصف الوقت. ثم تُخفض الحرارة إلى 180 درجة.",
  th: "อุ่นเตาอบที่ 220 °C เรียงมะเขือม่วงและมันฝรั่งบนถาดสองใบ ทาน้ำมันมะกอกส่วนใหญ่ โรยเกลือและพริกไทย อบ 25 นาที กลับด้านเมื่อครบครึ่งเวลา จากนั้นลดไฟเหลือ 180 °C",
};
const M_REPOS = {
  fr: "Sortir la moussaka du four et la laisser reposer 20 minutes pour qu'elle se tienne à la découpe. Parsemer du reste de persil, poivrer et servir en parts généreuses.",
  en: "Take the moussaka out of the oven and let it rest for 20 minutes so that it holds its shape when cut. Scatter over the remaining parsley, add some pepper and serve in generous portions.",
  de: "Die Moussaka aus dem Ofen nehmen und 20 Minuten ruhen lassen, damit sie sich sauber schneiden lässt. Mit der restlichen Petersilie bestreuen, pfeffern und in großzügigen Stücken servieren.",
  es: "Sacar la musaca del horno y dejarla reposar 20 minutos para que no se desmorone al cortarla. Espolvorear con el resto del perejil y pimienta y servir en porciones generosas.",
  it: "Sfornare la moussaka e lasciarla riposare 20 minuti perché mantenga la forma al taglio. Cospargere con il prezzemolo rimasto, pepare e servire in porzioni generose.",
  pt: "Retirar a moussaka do forno e deixar repousar 20 minutos para não se desfazer ao cortar. Polvilhar com a restante salsa e pimenta e servir em fatias generosas.",
  nl: "Haal de moussaka uit de oven en laat hem 20 minuten rusten, zodat hij bij het snijden stevig blijft. Bestrooi met de rest van de peterselie en wat peper en serveer in royale porties.",
  sv: "Ta ut moussakan ur ugnen och låt den vila i 20 minuter så att den håller ihop när den skärs. Strö över resten av persiljan, peppra och servera i rejäla bitar.",
  ru: "Достать мусаку из духовки и дать ей постоять 20 минут, чтобы она держала форму при нарезке. Посыпать оставшейся петрушкой и перцем и подавать большими порциями.",
  zh: "从烤箱取出茄盒千层派，静置20分钟，切块时才不会散。撒上剩下的欧芹和胡椒，大块分装上桌。",
  ja: "ムサカをオーブンから出し、切り分けやすいように20分休ませる。残りのパセリとこしょうをふり、たっぷりと取り分けて出す。",
  ar: "تُخرج المسقعة من الفرن وتُترك لترتاح 20 دقيقة حتى تتماسك عند التقطيع. يُنثر عليها باقي البقدونس والفلفل وتُقدّم في حصص سخية.",
  th: "นำมูซากาออกจากเตา พักไว้ 20 นาทีให้อยู่ตัวเวลาตัด โรยพาร์สลีย์ที่เหลือและพริกไทย แล้วตักเสิร์ฟเป็นชิ้นใหญ่",
};

// ---- Aligot : étapes communes aux trois versions ----
const A_POMMES = {
  fr: "Éplucher les pommes de terre, les couper en gros morceaux et les cuire 25 minutes dans une casserole d'eau froide salée avec le laurier, jusqu'à ce qu'elles s'écrasent facilement.",
  en: "Peel the potatoes, cut them into large chunks and cook for 25 minutes in a pan of cold salted water with the bay leaves, until they mash easily.",
  de: "Die Kartoffeln schälen, in große Stücke schneiden und mit den Lorbeerblättern 25 Minuten in kalt aufgesetztem Salzwasser garen, bis sie sich leicht zerdrücken lassen.",
  es: "Pelar las patatas, cortarlas en trozos grandes y cocerlas 25 minutos en una olla con agua fría con sal y el laurel, hasta que se deshagan fácilmente.",
  it: "Sbucciare le patate, tagliarle a grossi pezzi e cuocerle 25 minuti in una pentola di acqua fredda salata con l'alloro, finché si schiacciano facilmente.",
  pt: "Descascar as batatas, cortá-las em pedaços grandes e cozê-las 25 minutos numa panela de água fria com sal e o louro, até se esmagarem facilmente.",
  nl: "Schil de aardappelen, snijd ze in grote stukken en kook ze 25 minuten in een pan koud gezouten water met de laurier, tot ze makkelijk te prakken zijn.",
  sv: "Skala potatisen, skär den i stora bitar och koka i 25 minuter i kallt saltat vatten med lagerbladen, tills den lätt går att mosa.",
  ru: "Картофель очистить, нарезать крупными кусками и варить 25 минут в подсоленной воде с лавровым листом, начиная с холодной, пока он не будет легко разминаться.",
  zh: "土豆去皮切大块，放入加了盐和月桂叶的冷水锅中煮25分钟，煮到能轻松压碎。",
  ja: "じゃがいもは皮をむいて大きめに切り、塩とローリエを入れた水からゆでる。簡単につぶれるまで25分ほど煮る。",
  ar: "تُقشّر البطاطا وتُقطّع قطعًا كبيرة، وتُسلق 25 دقيقة في قدر من الماء البارد المملح مع ورق الغار حتى يسهل هرسها.",
  th: "ปอกมันฝรั่ง หั่นเป็นชิ้นใหญ่ ต้มในน้ำเย็นใส่เกลือและใบกระวาน 25 นาที จนบี้ได้ง่าย",
};
const A_SALADE = {
  fr: "Laver et essorer la salade. Fouetter la moutarde avec le jus du citron, le sel, le poivre et l'huile de tournesol, puis ajouter la ciboulette et le persil ciselés.",
  en: "Wash and spin the lettuce. Whisk the mustard with the lemon juice, salt, pepper and sunflower oil, then add the chopped chives and parsley.",
  de: "Den Salat waschen und trocken schleudern. Senf mit Zitronensaft, Salz, Pfeffer und Sonnenblumenöl verquirlen, dann den gehackten Schnittlauch und die Petersilie zugeben.",
  es: "Lavar y escurrir la lechuga. Batir la mostaza con el zumo de limón, la sal, la pimienta y el aceite de girasol, y añadir el cebollino y el perejil picados.",
  it: "Lavare e asciugare l'insalata. Sbattere la senape con il succo di limone, il sale, il pepe e l'olio di semi di girasole, poi unire l'erba cipollina e il prezzemolo tritati.",
  pt: "Lavar e escorrer a alface. Bater a mostarda com o sumo de limão, o sal, a pimenta e o óleo de girassol e juntar o cebolinho e a salsa picados.",
  nl: "Was en slinger de sla. Klop de mosterd met het citroensap, zout, peper en zonnebloemolie en voeg de fijngehakte bieslook en peterselie toe.",
  sv: "Skölj och slunga salladen. Vispa senapen med citronsaft, salt, peppar och solrosolja och rör ner hackad gräslök och persilja.",
  ru: "Вымыть и обсушить салат. Взбить горчицу с лимонным соком, солью, перцем и подсолнечным маслом, добавить нарезанные лук-резанец и петрушку.",
  zh: "生菜洗净甩干。芥末酱加柠檬汁、盐、胡椒和葵花籽油搅匀，再加入切碎的香葱和欧芹。",
  ja: "レタスは洗って水気を切る。マスタード、レモン汁、塩、こしょう、ひまわり油を泡立て器で混ぜ、刻んだチャイブとパセリを加える。",
  ar: "يُغسل الخس ويُصفّى جيدًا. يُخفق الخردل مع عصير الليمون والملح والفلفل وزيت دوار الشمس، ثم يُضاف الثوم المعمر والبقدونس المفرومان.",
  th: "ล้างผักสลัดและสลัดน้ำให้แห้ง ตีมัสตาร์ดกับน้ำเลมอน เกลือ พริกไทย และน้ำมันดอกทานตะวัน แล้วใส่กุ้ยช่ายฝรั่งและพาร์สลีย์สับ",
};
const A_PUREE = {
  fr: "Égoutter les pommes de terre, retirer le laurier et les passer au presse-purée dans la casserole. Sur feu doux, incorporer le beurre, la crème fraîche chaude et l'ail pressé jusqu'à obtenir une purée bien lisse.",
  en: "Drain the potatoes, discard the bay leaves and put them through a ricer back into the pan. Over a low heat, work in the butter, the warmed crème fraîche and the crushed garlic until the mash is very smooth.",
  de: "Die Kartoffeln abgießen, die Lorbeerblätter entfernen und die Kartoffeln in den Topf pressen. Bei kleiner Hitze Butter, erwärmte Crème fraîche und gepressten Knoblauch unterarbeiten, bis das Püree ganz glatt ist.",
  es: "Escurrir las patatas, retirar el laurel y pasarlas por el pasapurés de vuelta a la olla. A fuego suave, incorporar la mantequilla, la nata fresca caliente y el ajo prensado hasta obtener un puré muy fino.",
  it: "Scolare le patate, eliminare l'alloro e passarle allo schiacciapatate nella pentola. A fuoco basso incorporare il burro, la panna fresca calda e l'aglio schiacciato fino a ottenere un purè liscissimo.",
  pt: "Escorrer as batatas, retirar o louro e passá-las pelo passe-vite para a panela. Em lume brando, envolver a manteiga, o creme fresco quente e o alho esmagado até obter um puré bem liso.",
  nl: "Giet de aardappelen af, verwijder de laurier en druk ze door een pureepers terug in de pan. Werk op laag vuur de boter, de warme crème fraîche en de geperste knoflook erdoor tot een heel gladde puree.",
  sv: "Häll av potatisen, ta bort lagerbladen och pressa den tillbaka i kastrullen. Arbeta på låg värme ner smör, uppvärmd crème fraîche och pressad vitlök till ett mycket slätt mos.",
  ru: "Слить воду, убрать лавровый лист и пропустить картофель через пресс обратно в кастрюлю. На слабом огне вмешать сливочное масло, тёплую сметану крем-фреш и давленый чеснок до гладкого пюре.",
  zh: "土豆沥干，拣出月桂叶，用压泥器压回锅中。小火加热，拌入黄油、温热的法式酸奶油和蒜泥，搅成细滑的土豆泥。",
  ja: "じゃがいもの湯を切り、ローリエを除いて、つぶし器で鍋に裏ごしする。弱火にかけ、バター、温めたクレームフレッシュ、つぶしたにんにくを混ぜ込み、なめらかなピュレにする。",
  ar: "تُصفّى البطاطا ويُنزع ورق الغار وتُهرس بالمهراسة داخل القدر. على نار هادئة تُدمج الزبدة والكريمة الطازجة الساخنة والثوم المهروس حتى يصبح الهريس ناعمًا جدًا.",
  th: "สะเด็ดน้ำมันฝรั่ง เอาใบกระวานออก แล้วบดผ่านที่บดกลับลงหม้อ ใช้ไฟอ่อน คนเนย ครีมเฟรชอุ่น และกระเทียมบดให้เข้ากันจนเนียน",
};
const A_FILER = {
  fr: "Ajouter la tomme fraîche de l'Aubrac en fines lamelles, toujours sur feu doux, et battre énergiquement à la spatule en bois 8 à 10 minutes, en soulevant l'aligot, jusqu'à ce qu'il forme un long ruban élastique.",
  en: "Add the fresh Aubrac tomme in thin slivers, still over a low heat, and beat vigorously with a wooden spoon for 8 to 10 minutes, lifting the aligot, until it stretches into a long elastic ribbon.",
  de: "Die frische Aubrac-Tomme in dünnen Scheibchen bei kleiner Hitze zugeben und 8 bis 10 Minuten kräftig mit einem Holzlöffel schlagen, dabei das Aligot hochziehen, bis es lange elastische Fäden zieht.",
  es: "Añadir la tomme fresca del Aubrac en láminas finas, siempre a fuego suave, y batir con energía con una espátula de madera de 8 a 10 minutos, levantando el aligot, hasta que forme una larga cinta elástica.",
  it: "Aggiungere la tomme fresca dell'Aubrac a fettine sottili, sempre a fuoco basso, e lavorare con energia con un cucchiaio di legno per 8-10 minuti, sollevando l'aligot, finché fila in un lungo nastro elastico.",
  pt: "Juntar a tomme fresca do Aubrac em lâminas finas, sempre em lume brando, e bater com energia com uma colher de pau durante 8 a 10 minutos, levantando o aligot, até formar uma longa fita elástica.",
  nl: "Voeg de verse Aubrac-tomme in dunne plakjes toe, nog steeds op laag vuur, en klop 8 tot 10 minuten krachtig met een houten lepel, waarbij u de aligot optilt, tot hij lange elastische linten trekt.",
  sv: "Tillsätt färsk Aubrac-tomme i tunna skivor, fortfarande på låg värme, och arbeta kraftigt med en träslev i 8 till 10 minuter medan du lyfter smeten, tills den drar långa elastiska band.",
  ru: "Добавить тонкими ломтиками свежий сыр томм из Обрака и на слабом огне энергично взбивать деревянной лопаткой 8-10 минут, приподнимая массу, пока алиго не потянется длинной эластичной лентой.",
  zh: "仍用小火，加入切成薄片的奥布拉克新鲜多姆奶酪，用木勺用力搅打8到10分钟，边打边提起，直到土豆泥能拉出长长的弹性丝带。",
  ja: "弱火のまま、薄切りにしたオーブラック産のフレッシュトムチーズを加え、木べらで持ち上げながら8〜10分力強く練り、長くよく伸びるまで仕上げる。",
  ar: "تُضاف جبنة التوم الطازجة من أوبراك شرائح رقيقة على نار هادئة دائمًا، وتُخفق بقوة بملعقة خشبية من 8 إلى 10 دقائق مع رفع المزيج حتى يتمطّط في شريط طويل مرن.",
  th: "ใส่ชีสตอมสดจากโอบรัคที่ฝานบาง โดยยังใช้ไฟอ่อน ตีแรง ๆ ด้วยพายไม้ 8 ถึง 10 นาที พร้อมยกเนื้อขึ้น จนยืดเป็นสายยาวเหนียวนุ่ม",
};

// { langue: [titre, étape...] } avec les étapes communes passées en constantes
const composer = (t, monter) => Object.fromEntries(Object.entries(t).map(([l, v]) => [l, monter(l, v)]));
const moussaka = (t) => composer(t, (l, [titre, viande, sauce, montage]) => [titre, M_DEGORGER[l], M_ROTIR[l], viande, sauce, montage, M_REPOS[l]]);
const aligot = (t) => composer(t, (l, [titre, plat, filage, service]) => [titre, A_POMMES[l], plat, A_SALADE[l], A_PUREE[l], A_FILER[l] + (filage ? (l === 'zh' || l === 'ja' ? '' : ' ') + filage : ''), service]);

// ---- Moussaka : béchamel au lait, commune aux versions complète et halal ----
const M_BECHAMEL = {
  fr: "Faire fondre le beurre dans une casserole, ajouter la farine et cuire 2 minutes. Verser le lait petit à petit en fouettant et laisser épaissir 8 minutes. Hors du feu, ajouter la muscade, le parmesan, le sel et le poivre, puis les œufs battus.",
  en: "Melt the butter in a saucepan, add the flour and cook for 2 minutes. Gradually whisk in the milk and let it thicken for 8 minutes. Off the heat, add the nutmeg, parmesan, salt and pepper, then the beaten eggs.",
  de: "Die Butter in einem Topf schmelzen, das Mehl zugeben und 2 Minuten anschwitzen. Die Milch nach und nach einrühren und 8 Minuten eindicken lassen. Vom Herd nehmen, Muskat, Parmesan, Salz und Pfeffer und dann die verquirlten Eier unterrühren.",
  es: "Derretir la mantequilla en un cazo, añadir la harina y cocinar 2 minutos. Verter la leche poco a poco sin dejar de batir y dejar espesar 8 minutos. Fuera del fuego, añadir la nuez moscada, el parmesano, sal y pimienta y, por último, los huevos batidos.",
  it: "Sciogliere il burro in un pentolino, unire la farina e cuocere 2 minuti. Versare il latte poco a poco mescolando con la frusta e far addensare 8 minuti. Fuori dal fuoco aggiungere la noce moscata, il parmigiano, sale e pepe, poi le uova sbattute.",
  pt: "Derreter a manteiga num tacho, juntar a farinha e cozinhar 2 minutos. Verter o leite aos poucos, mexendo com as varas, e deixar engrossar 8 minutos. Fora do lume, juntar a noz-moscada, o parmesão, sal e pimenta e depois os ovos batidos.",
  nl: "Smelt de boter in een steelpan, voeg de bloem toe en gaar 2 minuten. Klop er beetje bij beetje de melk door en laat 8 minuten indikken. Voeg van het vuur nootmuskaat, parmezaan, zout en peper toe en daarna de geklopte eieren.",
  sv: "Smält smöret i en kastrull, tillsätt mjölet och fräs i 2 minuter. Vispa i mjölken lite i taget och låt tjockna i 8 minuter. Ta från värmen och rör ner muskot, parmesan, salt, peppar och sedan de uppvispade äggen.",
  ru: "Растопить сливочное масло в сотейнике, всыпать муку и прогреть 2 минуты. Постепенно влить молоко, взбивая венчиком, и дать загустеть 8 минут. Сняв с огня, добавить мускатный орех, пармезан, соль, перец и взбитые яйца.",
  zh: "锅中融化黄油，加入面粉炒2分钟。边搅边慢慢倒入牛奶，煮8分钟至浓稠。离火后加入肉豆蔻、帕玛森奶酪、盐和胡椒，再拌入打散的鸡蛋。",
  ja: "鍋でバターを溶かし、小麦粉を加えて2分炒める。牛乳を少しずつ加えながら泡立て器で混ぜ、8分煮てとろみをつける。火からおろし、ナツメグ、パルメザン、塩、こしょう、最後に溶き卵を混ぜる。",
  ar: "تُذاب الزبدة في قدر صغيرة ويُضاف الدقيق ويُقلّب دقيقتين. يُصبّ الحليب تدريجيًا مع الخفق ويُترك 8 دقائق حتى يثخن. بعيدًا عن النار تُضاف جوزة الطيب والبارميزان والملح والفلفل ثم البيض المخفوق.",
  th: "ละลายเนยในหม้อ ใส่แป้งและคนบนไฟ 2 นาที ค่อย ๆ เทนมพร้อมตีด้วยตะกร้อ ต้มให้ข้น 8 นาที ยกลงจากเตา ใส่ลูกจันทน์เทศ พาร์เมซาน เกลือ พริกไทย แล้วใส่ไข่ที่ตีแล้ว",
};
// Montage avec pecorino : commun aux versions complète et halal
const M_MONTAGE = {
  fr: "Saupoudrer un grand plat à gratin de chapelure, ranger les pommes de terre, puis la moitié des aubergines, toute la viande et le reste des aubergines. Napper de béchamel, parsemer de pecorino et cuire 45 minutes à 180 °C, jusqu'à ce que le dessus soit bien doré.",
  en: "Sprinkle a large gratin dish with breadcrumbs, lay in the potatoes, then half the aubergines, all the meat sauce and the rest of the aubergines. Cover with the béchamel, scatter over the pecorino and bake for 45 minutes at 180 °C, until the top is deep golden.",
  de: "Eine große Auflaufform mit Semmelbröseln ausstreuen, die Kartoffeln einschichten, dann die Hälfte der Auberginen, das ganze Fleisch und die restlichen Auberginen. Mit der Béchamel bedecken, mit Pecorino bestreuen und 45 Minuten bei 180 °C goldbraun backen.",
  es: "Espolvorear una fuente grande para gratinar con pan rallado, colocar las patatas, después la mitad de las berenjenas, toda la carne y el resto de las berenjenas. Cubrir con la bechamel, repartir el pecorino y hornear 45 minutos a 180 °C, hasta que la superficie esté bien dorada.",
  it: "Cospargere una pirofila grande di pangrattato, disporre le patate, poi metà delle melanzane, tutta la carne e le melanzane rimaste. Coprire con la besciamella, spolverare di pecorino e infornare 45 minuti a 180 °C, finché la superficie è ben dorata.",
  pt: "Polvilhar uma travessa grande com pão ralado, dispor as batatas, depois metade das beringelas, toda a carne e as restantes beringelas. Cobrir com o béchamel, polvilhar com pecorino e levar ao forno 45 minutos a 180 °C, até o topo ficar bem dourado.",
  nl: "Bestrooi een grote ovenschaal met paneermeel, leg er de aardappelen in, dan de helft van de aubergines, al het vlees en de rest van de aubergines. Bedek met de bechamel, bestrooi met pecorino en bak 45 minuten op 180 °C, tot de bovenkant goudbruin is.",
  sv: "Strö ströbröd i en stor ugnsform, lägg i potatisen, sedan hälften av auberginerna, all köttfärssås och resten av auberginerna. Bred över béchamelsåsen, strö över pecorino och grädda i 45 minuter i 180 °C tills ytan är gyllenbrun.",
  ru: "Посыпать большую форму панировочными сухарями, выложить картофель, затем половину баклажанов, весь мясной соус и оставшиеся баклажаны. Залить бешамелем, посыпать пекорино и запекать 45 минут при 180 °C до золотистой корочки.",
  zh: "大烤盘撒上面包糠，先铺土豆，再铺一半茄子、全部肉酱和剩下的茄子。淋上白酱，撒上佩科里诺奶酪，180°C烤45分钟，至表面金黄。",
  ja: "大きなグラタン皿にパン粉を散らし、じゃがいも、なすの半量、ミートソース全部、残りのなすの順に重ねる。ベシャメルをかけ、ペコリーノをふって180°Cで45分、表面がこんがりするまで焼く。",
  ar: "يُرشّ طبق فرن كبير بفتات الخبز، وتُصفّ البطاطا ثم نصف الباذنجان ثم صلصة اللحم كلها ثم باقي الباذنجان. تُغطّى بالبشاميل ويُنثر البيكورينو وتُخبز 45 دقيقة على 180 درجة حتى يحمرّ الوجه.",
  th: "โรยเกล็ดขนมปังในถาดอบใบใหญ่ เรียงมันฝรั่ง ตามด้วยมะเขือม่วงครึ่งหนึ่ง ซอสเนื้อทั้งหมด และมะเขือม่วงที่เหลือ ราดซอสเบชาเมล โรยชีสเปโกรีโน อบ 45 นาทีที่ 180 °C จนหน้าเหลืองทอง",
};
// Ajout halal sur le fromage affiné
const PRESURE_HALAL = {
  fr: "Choisir le parmesan et le pecorino sans présure animale non halal.",
  en: "Choose parmesan and pecorino made without non-halal animal rennet.",
  de: "Parmesan und Pecorino ohne nicht halales tierisches Lab wählen.",
  es: "Elegir parmesano y pecorino sin cuajo animal no halal.",
  it: "Scegliere parmigiano e pecorino senza caglio animale non halal.",
  pt: "Escolher parmesão e pecorino sem coalho animal não halal.",
  nl: "Kies parmezaan en pecorino zonder niet-halal dierlijk stremsel.",
  sv: "Välj parmesan och pecorino utan animaliskt löpe som inte är halal.",
  ru: "Выбирать пармезан и пекорино без нехаляльного животного сычужного фермента.",
  zh: "帕玛森和佩科里诺奶酪要选不含非清真动物凝乳酶的。",
  ja: "パルメザンとペコリーノは、ハラールでない動物性レンネットを使っていないものを選ぶ。",
  ar: "يُختار البارميزان والبيكورينو الخاليان من المنفحة الحيوانية غير الحلال.",
  th: "เลือกพาร์เมซานและเปโกรีโนที่ไม่ใช้เรนเนตจากสัตว์ซึ่งไม่ฮาลาล",
};
const colle = (l, a, b) => a + (l === 'zh' || l === 'ja' ? '' : ' ') + b;

const MOUSSAKA_COMPLETE = {
  fr: ["Moussaka traditionnelle complète", "Chauffer le reste de l'huile d'olive, faire revenir l'oignon haché 5 minutes, ajouter l'ail, l'agneau et le bœuf hachés et les dorer 8 minutes. Incorporer le concentré, le vin rouge, les tomates concassées, le sucre, la cannelle, le piment de la Jamaïque, l'origan, le laurier, le sel et le poivre, puis mijoter 30 minutes. Retirer le laurier et ajouter la moitié du persil."],
  en: ["Traditional moussaka with all the trimmings", "Heat the remaining olive oil, soften the chopped onion for 5 minutes, then add the garlic, minced lamb and minced beef and brown for 8 minutes. Stir in the tomato purée, red wine, chopped tomatoes, sugar, cinnamon, allspice, oregano, bay leaves, salt and pepper and simmer for 30 minutes. Remove the bay leaves and add half the parsley."],
  de: ["Klassische Moussaka mit allem", "Das restliche Olivenöl erhitzen, die gehackte Zwiebel 5 Minuten anbraten, Knoblauch sowie Lamm- und Rinderhack zugeben und 8 Minuten bräunen. Tomatenmark, Rotwein, stückige Tomaten, Zucker, Zimt, Piment, Oregano, Lorbeer, Salz und Pfeffer einrühren und 30 Minuten köcheln. Lorbeer entfernen und die Hälfte der Petersilie zugeben."],
  es: ["Musaca tradicional completa", "Calentar el resto del aceite de oliva, sofreír la cebolla picada 5 minutos, añadir el ajo y la carne picada de cordero y de vacuno y dorar 8 minutos. Incorporar el concentrado, el vino tinto, el tomate troceado, el azúcar, la canela, la pimienta de Jamaica, el orégano, el laurel, sal y pimienta y cocer 30 minutos. Retirar el laurel y añadir la mitad del perejil."],
  it: ["Moussaka tradizionale completa", "Scaldare l'olio d'oliva rimasto, far appassire la cipolla tritata 5 minuti, unire l'aglio e il macinato di agnello e di manzo e rosolare 8 minuti. Aggiungere il concentrato, il vino rosso, la polpa di pomodoro, lo zucchero, la cannella, il pimento, l'origano, l'alloro, sale e pepe e cuocere 30 minuti. Togliere l'alloro e unire metà del prezzemolo."],
  pt: ["Moussaka tradicional completa", "Aquecer o resto do azeite, alourar a cebola picada 5 minutos, juntar o alho e as carnes picadas de borrego e de vaca e saltear 8 minutos. Envolver o concentrado, o vinho tinto, o tomate pelado em pedaços, o açúcar, a canela, a pimenta-da-jamaica, os orégãos, o louro, sal e pimenta e deixar apurar 30 minutos. Retirar o louro e juntar metade da salsa."],
  nl: ["Traditionele moussaka compleet", "Verhit de rest van de olijfolie, fruit de gesnipperde ui 5 minuten, voeg de knoflook, het lams- en rundergehakt toe en bak 8 minuten bruin. Roer de tomatenpuree, rode wijn, tomatenblokjes, suiker, kaneel, piment, oregano, laurier, zout en peper erdoor en laat 30 minuten sudderen. Verwijder de laurier en voeg de helft van de peterselie toe."],
  sv: ["Klassisk moussaka med allt", "Hetta upp resten av olivoljan, fräs den hackade löken i 5 minuter, tillsätt vitlök, lammfärs och nötfärs och bryn i 8 minuter. Rör ner tomatpuré, rödvin, krossade tomater, socker, kanel, kryddpeppar, oregano, lagerblad, salt och peppar och låt sjuda i 30 minuter. Ta bort lagerbladen och tillsätt hälften av persiljan."],
  ru: ["Традиционная мусака с полным набором", "Разогреть оставшееся оливковое масло, 5 минут пассеровать нарезанный лук, добавить чеснок, бараний и говяжий фарш и обжаривать 8 минут. Вмешать томатную пасту, красное вино, рубленые помидоры, сахар, корицу, душистый перец, орегано, лавровый лист, соль и перец и тушить 30 минут. Убрать лавровый лист и добавить половину петрушки."],
  zh: ["传统全料希腊茄盒千层派", "加热剩下的橄榄油，将洋葱末炒5分钟，加入蒜末、羊肉末和牛肉末炒8分钟至上色。拌入番茄膏、红葡萄酒、番茄丁、糖、肉桂、多香果、牛至、月桂叶、盐和胡椒，小火煮30分钟。挑出月桂叶，拌入一半欧芹。"],
  ja: ["伝統の具だくさんムサカ", "残りのオリーブオイルを熱し、みじん切りの玉ねぎを5分炒め、にんにく、ラムと牛のひき肉を加えて8分炒め色をつける。トマトペースト、赤ワイン、カットトマト、砂糖、シナモン、オールスパイス、オレガノ、ローリエ、塩、こしょうを加えて30分煮込む。ローリエを除き、パセリの半量を加える。"],
  ar: ["المسقعة اليونانية التقليدية الكاملة", "يُسخّن باقي زيت الزيتون ويُقلّى البصل المفروم 5 دقائق، ثم يُضاف الثوم ولحم الضأن ولحم البقر المفرومان ويُحمّران 8 دقائق. يُضاف معجون الطماطم والنبيذ الأحمر والطماطم المقطعة والسكر والقرفة والبهار الحلو والأوريغانو وورق الغار والملح والفلفل ويُترك على نار هادئة 30 دقيقة. يُنزع الغار ويُضاف نصف البقدونس."],
  th: ["มูซากาสูตรดั้งเดิมครบเครื่อง", "ตั้งน้ำมันมะกอกที่เหลือ ผัดหอมใหญ่สับ 5 นาที ใส่กระเทียม เนื้อแกะบดและเนื้อวัวบด ผัด 8 นาทีจนเกรียม ใส่มะเขือเทศเข้มข้น ไวน์แดง มะเขือเทศสับ น้ำตาล อบเชย ออลสไปซ์ ออริกาโน ใบกระวาน เกลือ พริกไทย เคี่ยว 30 นาที เอาใบกระวานออกแล้วใส่พาร์สลีย์ครึ่งหนึ่ง"],
};

const MOUSSAKA_HALAL = {
  fr: ["Moussaka halal complète", "Chauffer le reste de l'huile d'olive, faire revenir l'oignon haché 5 minutes, ajouter l'ail, l'agneau et le bœuf hachés halal et les dorer 8 minutes. Incorporer le concentré, le cube de bouillon halal dissous dans 150 ml d'eau, le jus de citron, les tomates concassées, le sucre, la cannelle, le piment de la Jamaïque, l'origan, le laurier, le sel et le poivre, puis mijoter 30 minutes. Retirer le laurier et ajouter la moitié du persil."],
  en: ["Halal moussaka with all the trimmings", "Heat the remaining olive oil, soften the chopped onion for 5 minutes, then add the garlic, halal minced lamb and halal minced beef and brown for 8 minutes. Stir in the tomato purée, the halal stock cube dissolved in 150 ml of water, the lemon juice, chopped tomatoes, sugar, cinnamon, allspice, oregano, bay leaves, salt and pepper and simmer for 30 minutes. Remove the bay leaves and add half the parsley."],
  de: ["Halal Moussaka mit allem", "Das restliche Olivenöl erhitzen, die gehackte Zwiebel 5 Minuten anbraten, Knoblauch sowie halal Lamm- und Rinderhack zugeben und 8 Minuten bräunen. Tomatenmark, den in 150 ml Wasser gelösten halal Brühwürfel, Zitronensaft, stückige Tomaten, Zucker, Zimt, Piment, Oregano, Lorbeer, Salz und Pfeffer einrühren und 30 Minuten köcheln. Lorbeer entfernen und die Hälfte der Petersilie zugeben."],
  es: ["Musaca halal completa", "Calentar el resto del aceite de oliva, sofreír la cebolla picada 5 minutos, añadir el ajo y la carne picada halal de cordero y de vacuno y dorar 8 minutos. Incorporar el concentrado, la pastilla de caldo halal disuelta en 150 ml de agua, el zumo de limón, el tomate troceado, el azúcar, la canela, la pimienta de Jamaica, el orégano, el laurel, sal y pimienta y cocer 30 minutos. Retirar el laurel y añadir la mitad del perejil."],
  it: ["Moussaka halal completa", "Scaldare l'olio d'oliva rimasto, far appassire la cipolla tritata 5 minuti, unire l'aglio e il macinato halal di agnello e di manzo e rosolare 8 minuti. Aggiungere il concentrato, il dado halal sciolto in 150 ml d'acqua, il succo di limone, la polpa di pomodoro, lo zucchero, la cannella, il pimento, l'origano, l'alloro, sale e pepe e cuocere 30 minuti. Togliere l'alloro e unire metà del prezzemolo."],
  pt: ["Moussaka halal completa", "Aquecer o resto do azeite, alourar a cebola picada 5 minutos, juntar o alho e as carnes picadas halal de borrego e de vaca e saltear 8 minutos. Envolver o concentrado, o cubo de caldo halal dissolvido em 150 ml de água, o sumo de limão, o tomate em pedaços, o açúcar, a canela, a pimenta-da-jamaica, os orégãos, o louro, sal e pimenta e deixar apurar 30 minutos. Retirar o louro e juntar metade da salsa."],
  nl: ["Halal moussaka compleet", "Verhit de rest van de olijfolie, fruit de gesnipperde ui 5 minuten, voeg de knoflook en het halal lams- en rundergehakt toe en bak 8 minuten bruin. Roer de tomatenpuree, het in 150 ml water opgeloste halal bouillonblokje, het citroensap, tomatenblokjes, suiker, kaneel, piment, oregano, laurier, zout en peper erdoor en laat 30 minuten sudderen. Verwijder de laurier en voeg de helft van de peterselie toe."],
  sv: ["Halal moussaka med allt", "Hetta upp resten av olivoljan, fräs den hackade löken i 5 minuter, tillsätt vitlök samt halal lammfärs och nötfärs och bryn i 8 minuter. Rör ner tomatpuré, halal buljongtärning upplöst i 150 ml vatten, citronsaft, krossade tomater, socker, kanel, kryddpeppar, oregano, lagerblad, salt och peppar och låt sjuda i 30 minuter. Ta bort lagerbladen och tillsätt hälften av persiljan."],
  ru: ["Халяльная мусака с полным набором", "Разогреть оставшееся оливковое масло, 5 минут пассеровать нарезанный лук, добавить чеснок, халяльный бараний и говяжий фарш и обжаривать 8 минут. Вмешать томатную пасту, халяльный бульонный кубик, растворённый в 150 мл воды, лимонный сок, рубленые помидоры, сахар, корицу, душистый перец, орегано, лавровый лист, соль и перец и тушить 30 минут. Убрать лавровый лист и добавить половину петрушки."],
  zh: ["清真全料希腊茄盒千层派", "加热剩下的橄榄油，将洋葱末炒5分钟，加入蒜末、清真羊肉末和清真牛肉末炒8分钟至上色。拌入番茄膏、用150毫升水化开的清真高汤块、柠檬汁、番茄丁、糖、肉桂、多香果、牛至、月桂叶、盐和胡椒，小火煮30分钟。挑出月桂叶，拌入一半欧芹。"],
  ja: ["ハラールの具だくさんムサカ", "残りのオリーブオイルを熱し、みじん切りの玉ねぎを5分炒め、にんにく、ハラールのラムと牛のひき肉を加えて8分炒め色をつける。トマトペースト、水150mlで溶いたハラールのブイヨンキューブ、レモン汁、カットトマト、砂糖、シナモン、オールスパイス、オレガノ、ローリエ、塩、こしょうを加えて30分煮込む。ローリエを除き、パセリの半量を加える。"],
  ar: ["المسقعة اليونانية الحلال الكاملة", "يُسخّن باقي زيت الزيتون ويُقلّى البصل المفروم 5 دقائق، ثم يُضاف الثوم ولحم الضأن ولحم البقر المفرومان الحلال ويُحمّران 8 دقائق. يُضاف معجون الطماطم ومكعب مرق حلال مذاب في 150 مل من الماء وعصير الليمون والطماطم المقطعة والسكر والقرفة والبهار الحلو والأوريغانو وورق الغار والملح والفلفل ويُترك على نار هادئة 30 دقيقة. يُنزع الغار ويُضاف نصف البقدونس."],
  th: ["มูซากาฮาลาลครบเครื่อง", "ตั้งน้ำมันมะกอกที่เหลือ ผัดหอมใหญ่สับ 5 นาที ใส่กระเทียม เนื้อแกะบดและเนื้อวัวบดฮาลาล ผัด 8 นาทีจนเกรียม ใส่มะเขือเทศเข้มข้น ซุปก้อนฮาลาลละลายในน้ำ 150 มล. น้ำเลมอน มะเขือเทศสับ น้ำตาล อบเชย ออลสไปซ์ ออริกาโน ใบกระวาน เกลือ พริกไทย เคี่ยว 30 นาที เอาใบกระวานออกแล้วใส่พาร์สลีย์ครึ่งหนึ่ง"],
};

const MOUSSAKA_CASHER = {
  fr: ["Moussaka casher complète",
    "Chauffer le reste de l'huile d'olive, faire revenir l'oignon haché 5 minutes, ajouter l'ail, l'épaule d'agneau et le paleron de bœuf hachés avec label casher et les dorer 8 minutes. Incorporer le concentré, le vin rouge casher, les tomates concassées, le sucre, la cannelle, le piment de la Jamaïque, l'origan, le laurier, le sel et le poivre, puis mijoter 30 minutes. Retirer le laurier et ajouter la moitié du persil.",
    "Chauffer l'huile de tournesol, ajouter la farine et cuire 2 minutes. Verser la boisson au soja nature petit à petit en fouettant et laisser épaissir 8 minutes. Hors du feu, ajouter la muscade, le sel et le poivre, puis les œufs battus.",
    "Saupoudrer un grand plat à gratin de la moitié de la chapelure casher, ranger les pommes de terre, puis la moitié des aubergines, toute la viande et le reste des aubergines. Napper de sauce blanche, parsemer du reste de chapelure et cuire 45 minutes à 180 °C, jusqu'à ce que le dessus soit bien doré."],
  en: ["Kosher moussaka with all the trimmings",
    "Heat the remaining olive oil, soften the chopped onion for 5 minutes, then add the garlic and kosher-certified minced lamb shoulder and beef chuck and brown for 8 minutes. Stir in the tomato purée, kosher red wine, chopped tomatoes, sugar, cinnamon, allspice, oregano, bay leaves, salt and pepper and simmer for 30 minutes. Remove the bay leaves and add half the parsley.",
    "Heat the sunflower oil, add the flour and cook for 2 minutes. Gradually whisk in the unsweetened soya drink and let it thicken for 8 minutes. Off the heat, add the nutmeg, salt and pepper, then the beaten eggs.",
    "Sprinkle a large gratin dish with half the kosher breadcrumbs, lay in the potatoes, then half the aubergines, all the meat sauce and the rest of the aubergines. Cover with the white sauce, scatter over the remaining breadcrumbs and bake for 45 minutes at 180 °C, until the top is deep golden."],
  de: ["Koschere Moussaka mit allem",
    "Das restliche Olivenöl erhitzen, die gehackte Zwiebel 5 Minuten anbraten, Knoblauch sowie koscher zertifiziertes Hack aus Lammschulter und Rinderschulter zugeben und 8 Minuten bräunen. Tomatenmark, koscheren Rotwein, stückige Tomaten, Zucker, Zimt, Piment, Oregano, Lorbeer, Salz und Pfeffer einrühren und 30 Minuten köcheln. Lorbeer entfernen und die Hälfte der Petersilie zugeben.",
    "Das Sonnenblumenöl erhitzen, das Mehl zugeben und 2 Minuten anschwitzen. Den ungesüßten Sojadrink nach und nach einrühren und 8 Minuten eindicken lassen. Vom Herd nehmen, Muskat, Salz und Pfeffer und dann die verquirlten Eier unterrühren.",
    "Eine große Auflaufform mit der Hälfte der koscheren Semmelbrösel ausstreuen, die Kartoffeln einschichten, dann die Hälfte der Auberginen, das ganze Fleisch und die restlichen Auberginen. Mit der weißen Sauce bedecken, mit den restlichen Bröseln bestreuen und 45 Minuten bei 180 °C goldbraun backen."],
  es: ["Musaca casher completa",
    "Calentar el resto del aceite de oliva, sofreír la cebolla picada 5 minutos, añadir el ajo y la paletilla de cordero y la espaldilla de vacuno picadas con certificación casher y dorar 8 minutos. Incorporar el concentrado, el vino tinto casher, el tomate troceado, el azúcar, la canela, la pimienta de Jamaica, el orégano, el laurel, sal y pimienta y cocer 30 minutos. Retirar el laurel y añadir la mitad del perejil.",
    "Calentar el aceite de girasol, añadir la harina y cocinar 2 minutos. Verter poco a poco la bebida de soja natural sin dejar de batir y dejar espesar 8 minutos. Fuera del fuego, añadir la nuez moscada, sal y pimienta y, después, los huevos batidos.",
    "Espolvorear una fuente grande con la mitad del pan rallado casher, colocar las patatas, después la mitad de las berenjenas, toda la carne y el resto de las berenjenas. Cubrir con la salsa blanca, repartir el resto del pan rallado y hornear 45 minutos a 180 °C, hasta que la superficie esté bien dorada."],
  it: ["Moussaka kasher completa",
    "Scaldare l'olio d'oliva rimasto, far appassire la cipolla tritata 5 minuti, unire l'aglio e il macinato di spalla d'agnello e di spalla di manzo certificato kasher e rosolare 8 minuti. Aggiungere il concentrato, il vino rosso kasher, la polpa di pomodoro, lo zucchero, la cannella, il pimento, l'origano, l'alloro, sale e pepe e cuocere 30 minuti. Togliere l'alloro e unire metà del prezzemolo.",
    "Scaldare l'olio di semi di girasole, unire la farina e cuocere 2 minuti. Versare poco a poco la bevanda di soia al naturale mescolando con la frusta e far addensare 8 minuti. Fuori dal fuoco aggiungere la noce moscata, sale e pepe, poi le uova sbattute.",
    "Cospargere una pirofila grande con metà del pangrattato kasher, disporre le patate, poi metà delle melanzane, tutta la carne e le melanzane rimaste. Coprire con la salsa bianca, spolverare con il pangrattato rimasto e infornare 45 minuti a 180 °C, finché la superficie è ben dorata."],
  pt: ["Moussaka kosher completa",
    "Aquecer o resto do azeite, alourar a cebola picada 5 minutos, juntar o alho e a pá de borrego e o acém de vaca picados com certificação kosher e saltear 8 minutos. Envolver o concentrado, o vinho tinto kosher, o tomate em pedaços, o açúcar, a canela, a pimenta-da-jamaica, os orégãos, o louro, sal e pimenta e deixar apurar 30 minutos. Retirar o louro e juntar metade da salsa.",
    "Aquecer o óleo de girassol, juntar a farinha e cozinhar 2 minutos. Verter aos poucos a bebida de soja natural, mexendo com as varas, e deixar engrossar 8 minutos. Fora do lume, juntar a noz-moscada, sal e pimenta e depois os ovos batidos.",
    "Polvilhar uma travessa grande com metade do pão ralado kosher, dispor as batatas, depois metade das beringelas, toda a carne e as restantes beringelas. Cobrir com o molho branco, polvilhar com o restante pão ralado e levar ao forno 45 minutos a 180 °C, até o topo ficar bem dourado."],
  nl: ["Koosjere moussaka compleet",
    "Verhit de rest van de olijfolie, fruit de gesnipperde ui 5 minuten, voeg de knoflook en koosjer gecertificeerd gehakt van lamsschouder en runderschouder toe en bak 8 minuten bruin. Roer de tomatenpuree, koosjere rode wijn, tomatenblokjes, suiker, kaneel, piment, oregano, laurier, zout en peper erdoor en laat 30 minuten sudderen. Verwijder de laurier en voeg de helft van de peterselie toe.",
    "Verhit de zonnebloemolie, voeg de bloem toe en gaar 2 minuten. Klop er beetje bij beetje de ongezoete sojadrink door en laat 8 minuten indikken. Voeg van het vuur nootmuskaat, zout en peper toe en daarna de geklopte eieren.",
    "Bestrooi een grote ovenschaal met de helft van het koosjere paneermeel, leg er de aardappelen in, dan de helft van de aubergines, al het vlees en de rest van de aubergines. Bedek met de witte saus, bestrooi met de rest van het paneermeel en bak 45 minuten op 180 °C, tot de bovenkant goudbruin is."],
  sv: ["Koscher moussaka med allt",
    "Hetta upp resten av olivoljan, fräs den hackade löken i 5 minuter, tillsätt vitlök och koschercertifierad färs av lammbog och nötbog och bryn i 8 minuter. Rör ner tomatpuré, koscher rödvin, krossade tomater, socker, kanel, kryddpeppar, oregano, lagerblad, salt och peppar och låt sjuda i 30 minuter. Ta bort lagerbladen och tillsätt hälften av persiljan.",
    "Hetta upp solrosoljan, tillsätt mjölet och fräs i 2 minuter. Vispa i den osötade sojadrycken lite i taget och låt tjockna i 8 minuter. Ta från värmen och rör ner muskot, salt, peppar och sedan de uppvispade äggen.",
    "Strö hälften av det koschra ströbrödet i en stor ugnsform, lägg i potatisen, sedan hälften av auberginerna, all köttfärssås och resten av auberginerna. Bred över den vita såsen, strö över resten av ströbrödet och grädda i 45 minuter i 180 °C tills ytan är gyllenbrun."],
  ru: ["Кошерная мусака с полным набором",
    "Разогреть оставшееся оливковое масло, 5 минут пассеровать нарезанный лук, добавить чеснок и фарш из бараньей лопатки и говяжьей лопатки с кошерным сертификатом и обжаривать 8 минут. Вмешать томатную пасту, кошерное красное вино, рубленые помидоры, сахар, корицу, душистый перец, орегано, лавровый лист, соль и перец и тушить 30 минут. Убрать лавровый лист и добавить половину петрушки.",
    "Разогреть подсолнечное масло, всыпать муку и прогреть 2 минуты. Постепенно влить несладкий соевый напиток, взбивая венчиком, и дать загустеть 8 минут. Сняв с огня, добавить мускатный орех, соль, перец и взбитые яйца.",
    "Посыпать большую форму половиной кошерных панировочных сухарей, выложить картофель, затем половину баклажанов, весь мясной соус и оставшиеся баклажаны. Залить белым соусом, посыпать оставшимися сухарями и запекать 45 минут при 180 °C до золотистой корочки."],
  zh: ["洁食全料希腊茄盒千层派",
    "加热剩下的橄榄油，将洋葱末炒5分钟，加入蒜末以及有洁食认证的羊肩肉末和牛肩肉末，炒8分钟至上色。拌入番茄膏、洁食红葡萄酒、番茄丁、糖、肉桂、多香果、牛至、月桂叶、盐和胡椒，小火煮30分钟。挑出月桂叶，拌入一半欧芹。",
    "加热葵花籽油，加入面粉炒2分钟。边搅边慢慢倒入无糖豆奶，煮8分钟至浓稠。离火后加入肉豆蔻、盐和胡椒，再拌入打散的鸡蛋。",
    "大烤盘撒上一半洁食面包糠，先铺土豆，再铺一半茄子、全部肉酱和剩下的茄子。淋上白酱，撒上剩下的面包糠，180°C烤45分钟，至表面金黄。"],
  ja: ["コーシャの具だくさんムサカ",
    "残りのオリーブオイルを熱し、みじん切りの玉ねぎを5分炒め、にんにく、コーシャ認証のラム肩と牛肩のひき肉を加えて8分炒め色をつける。トマトペースト、コーシャの赤ワイン、カットトマト、砂糖、シナモン、オールスパイス、オレガノ、ローリエ、塩、こしょうを加えて30分煮込む。ローリエを除き、パセリの半量を加える。",
    "ひまわり油を熱し、小麦粉を加えて2分炒める。無調整豆乳を少しずつ加えながら泡立て器で混ぜ、8分煮てとろみをつける。火からおろし、ナツメグ、塩、こしょう、最後に溶き卵を混ぜる。",
    "大きなグラタン皿にコーシャのパン粉の半量を散らし、じゃがいも、なすの半量、ミートソース全部、残りのなすの順に重ねる。ホワイトソースをかけ、残りのパン粉をふって180°Cで45分、表面がこんがりするまで焼く。"],
  ar: ["المسقعة اليونانية الكوشير الكاملة",
    "يُسخّن باقي زيت الزيتون ويُقلّى البصل المفروم 5 دقائق، ثم يُضاف الثوم ولحم كتف الضأن ولحم كتف البقر المفرومان بشهادة كوشير ويُحمّران 8 دقائق. يُضاف معجون الطماطم والنبيذ الأحمر الكوشير والطماطم المقطعة والسكر والقرفة والبهار الحلو والأوريغانو وورق الغار والملح والفلفل ويُترك على نار هادئة 30 دقيقة. يُنزع الغار ويُضاف نصف البقدونس.",
    "يُسخّن زيت دوار الشمس ويُضاف الدقيق ويُقلّب دقيقتين. يُصبّ مشروب الصويا غير المحلى تدريجيًا مع الخفق ويُترك 8 دقائق حتى يثخن. بعيدًا عن النار تُضاف جوزة الطيب والملح والفلفل ثم البيض المخفوق.",
    "يُرشّ طبق فرن كبير بنصف فتات الخبز الكوشير، وتُصفّ البطاطا ثم نصف الباذنجان ثم صلصة اللحم كلها ثم باقي الباذنجان. تُغطّى بالصلصة البيضاء ويُنثر باقي الفتات وتُخبز 45 دقيقة على 180 درجة حتى يحمرّ الوجه."],
  th: ["มูซากาโคเชอร์ครบเครื่อง",
    "ตั้งน้ำมันมะกอกที่เหลือ ผัดหอมใหญ่สับ 5 นาที ใส่กระเทียม เนื้อไหล่แกะบดและเนื้อไหล่วัวบดที่มีตรารับรองโคเชอร์ ผัด 8 นาทีจนเกรียม ใส่มะเขือเทศเข้มข้น ไวน์แดงโคเชอร์ มะเขือเทศสับ น้ำตาล อบเชย ออลสไปซ์ ออริกาโน ใบกระวาน เกลือ พริกไทย เคี่ยว 30 นาที เอาใบกระวานออกแล้วใส่พาร์สลีย์ครึ่งหนึ่ง",
    "ตั้งน้ำมันดอกทานตะวัน ใส่แป้งและคน 2 นาที ค่อย ๆ เทนมถั่วเหลืองไม่หวานพร้อมตีด้วยตะกร้อ ต้มให้ข้น 8 นาที ยกลงจากเตา ใส่ลูกจันทน์เทศ เกลือ พริกไทย แล้วใส่ไข่ที่ตีแล้ว",
    "โรยเกล็ดขนมปังโคเชอร์ครึ่งหนึ่งในถาดอบใบใหญ่ เรียงมันฝรั่ง ตามด้วยมะเขือม่วงครึ่งหนึ่ง ซอสเนื้อทั้งหมด และมะเขือม่วงที่เหลือ ราดซอสขาว โรยเกล็ดขนมปังที่เหลือ อบ 45 นาทีที่ 180 °C จนหน้าเหลืองทอง"],
};

const base = 'aubergine 900 g, pomme-de-terre 500 g, agneau 300 g, boeuf-hache 300 g, oignon 200 g, ail 3 u, tomate-concassee 400 g, concentre-tomate 30 g';
const epices = 'sucre 5 g, cannelle 1 cc, piment-jamaique 0.5 cc, origan 2 cc, laurier 2 u, persil 30 g, farine 50 g, oeuf 2 u, muscade 0.5 cc, chapelure 30 g, sel 2 cc, poivre 1 cc';
const fiche = {
  course: 'plat', timeMin: 150, difficulty: 3, leftoverOk: true, keepDays: 3, freezable: true,
  tags: ['four', 'batch', 'hiver', 'automne'],
  timers: { 0: [1800, 'repos'], 1: [1500, 'four'], 2: [1800, 'feu'], 4: [2700, 'four'], 5: [1200, 'repos'] },
  oven: 180,
};

module.exports = [
  {
    id: 'moussaka-complete', ...fiche, kcal: 1140, protein: 54,
    ing: `${base}, vin-rouge 150 ml, huile-olive 7 cs, ${epices}, beurre 50 g, lait 600 ml, parmesan 40 g, pecorino 40 g`,
    t: moussaka(composer(MOUSSAKA_COMPLETE, (l, [titre, viande]) => [titre, viande, M_BECHAMEL[l], M_MONTAGE[l]])),
  },
  {
    id: 'moussaka-halal', ...fiche, kcal: 1120, protein: 54,
    ing: `${base}, bouillon 1 u, citron 0.5 u, huile-olive 7 cs, ${epices}, beurre 50 g, lait 600 ml, parmesan 40 g, pecorino 40 g`,
    t: moussaka(composer(MOUSSAKA_HALAL, (l, [titre, viande]) => [titre, viande, M_BECHAMEL[l], colle(l, M_MONTAGE[l], PRESURE_HALAL[l])])),
  },
  {
    id: 'moussaka-casher', ...fiche, kcal: 1085, protein: 48,
    ing: `${base}, vin-rouge 150 ml, huile-olive 7 cs, ${epices}, huile-tournesol 4 cs, boisson-soja 600 ml`,
    t: moussaka(MOUSSAKA_CASHER),
  },
];

// ---- Aligot : garnitures et service ---- ({ langue: [titre, garniture, service] })
const ALIGOT_COMPLET = {
  fr: ["Aligot saucisse traditionnel complet", "Dorer les saucisses de porc 10 minutes dans une sauteuse avec un filet d'huile de tournesol, puis les réserver. Dans la même sauteuse, fondre les oignons et l'échalote émincés 10 minutes avec le thym, déglacer au vin blanc, remettre les saucisses, saler, poivrer et cuire 15 minutes à couvert.", "Mélanger la salade avec la vinaigrette. Servir l'aligot aussitôt, bien filant, avec les saucisses, les oignons et leur jus, un tour de poivre et la salade à côté."],
  en: ["Traditional aligot and sausage with all the trimmings", "Brown the pork sausages for 10 minutes in a sauté pan with a drizzle of sunflower oil, then set aside. In the same pan, soften the sliced onions and shallot for 10 minutes with the thyme, deglaze with the white wine, return the sausages, season with salt and pepper and cook covered for 15 minutes.", "Toss the lettuce with the vinaigrette. Serve the aligot at once, while stretchy, with the sausages, onions and their juices, a grind of pepper and the salad alongside."],
  de: ["Klassisches Aligot mit Bratwurst und allem", "Die Schweinswürste 10 Minuten in einer Schmorpfanne mit etwas Sonnenblumenöl anbraten und beiseitelegen. In derselben Pfanne die Zwiebel- und Schalottenscheiben mit dem Thymian 10 Minuten dünsten, mit Weißwein ablöschen, die Würste zurücklegen, salzen, pfeffern und zugedeckt 15 Minuten garen.", "Den Salat mit der Vinaigrette mischen. Das Aligot sofort, noch schön fadenziehend, mit Würsten, Zwiebeln und Bratensaft, etwas Pfeffer und dem Salat servieren."],
  es: ["Aligot tradicional completo con salchicha", "Dorar las salchichas de cerdo 10 minutos en una sartén honda con un chorrito de aceite de girasol y reservarlas. En la misma sartén, pochar las cebollas y la chalota en láminas 10 minutos con el tomillo, desglasar con el vino blanco, devolver las salchichas, salpimentar y cocer 15 minutos tapado.", "Mezclar la lechuga con la vinagreta. Servir el aligot enseguida, bien elástico, con las salchichas, las cebollas y su jugo, un toque de pimienta y la ensalada al lado."],
  it: ["Aligot tradizionale completo con salsiccia", "Rosolare le salsicce di maiale 10 minuti in una padella alta con un filo d'olio di girasole e tenerle da parte. Nella stessa padella far appassire cipolle e scalogno affettati per 10 minuti con il timo, sfumare con il vino bianco, rimettere le salsicce, salare, pepare e cuocere 15 minuti coperto.", "Condire l'insalata con la vinaigrette. Servire subito l'aligot ben filante con le salsicce, le cipolle e il loro sugo, una macinata di pepe e l'insalata a parte."],
  pt: ["Aligot tradicional completo com salsicha", "Alourar as salsichas de porco 10 minutos numa frigideira funda com um fio de óleo de girassol e reservar. Na mesma frigideira, cozinhar as cebolas e a chalota em fatias 10 minutos com o tomilho, refrescar com o vinho branco, voltar a juntar as salsichas, temperar com sal e pimenta e cozinhar 15 minutos tapado.", "Envolver a alface no vinagrete. Servir logo o aligot, bem elástico, com as salsichas, as cebolas e o seu molho, um pouco de pimenta e a salada ao lado."],
  nl: ["Traditionele aligot met worst compleet", "Bak de varkensworsten 10 minuten bruin in een hapjespan met een scheutje zonnebloemolie en zet ze apart. Fruit in dezelfde pan de gesneden uien en sjalot 10 minuten met de tijm, blus met de witte wijn, leg de worsten terug, breng op smaak met zout en peper en gaar 15 minuten met deksel.", "Meng de sla met de vinaigrette. Serveer de aligot meteen, lekker draderig, met de worsten, uien en jus, wat peper en de salade ernaast."],
  sv: ["Klassisk aligot med korv och alla tillbehör", "Bryn fläskkorvarna i 10 minuter i en traktörpanna med lite solrosolja och lägg dem åt sidan. Fräs skivad lök och schalottenlök med timjan i samma panna i 10 minuter, slå i det vita vinet, lägg tillbaka korvarna, salta, peppra och sjud under lock i 15 minuter.", "Blanda salladen med vinägretten. Servera aligoten genast, medan den drar trådar, med korvarna, löken och spadet, lite peppar och salladen vid sidan."],
  ru: ["Традиционное алиго с колбасками и всеми дополнениями", "Обжарить свиные колбаски 10 минут в сотейнике с каплей подсолнечного масла и отложить. В том же сотейнике 10 минут томить нарезанные лук и шалот с тимьяном, влить белое вино, вернуть колбаски, посолить, поперчить и готовить под крышкой 15 минут.", "Перемешать салат с заправкой. Сразу подавать тягучее алиго с колбасками, луком и соком, щепоткой перца и салатом рядом."],
  zh: ["传统全料奥布拉克拉丝土豆泥配香肠", "煎锅中倒少许葵花籽油，将猪肉香肠煎10分钟至上色，取出备用。用原锅把切片的洋葱和红葱头与百里香一起炒软10分钟，倒入白葡萄酒，放回香肠，撒盐和胡椒，加盖煮15分钟。", "生菜拌上油醋汁。趁土豆泥还能拉丝，立刻配香肠、洋葱和汤汁上桌，撒点胡椒，旁边配沙拉。"],
  ja: ["伝統の具だくさんアリゴとソーセージ", "深めのフライパンにひまわり油を少しひき、豚のソーセージを10分焼いて取り出す。同じフライパンで薄切りの玉ねぎとエシャロットをタイムと10分炒め、白ワインを加えてソーセージを戻し、塩、こしょうをしてふたをして15分煮る。", "レタスをドレッシングであえる。よく伸びるうちにアリゴをソーセージ、玉ねぎと煮汁とともにすぐ盛り、こしょうをふってサラダを添える。"],
  ar: ["أليغو تقليدي كامل مع النقانق", "تُحمّر نقانق لحم الخنزير 10 دقائق في مقلاة عميقة مع قليل من زيت دوار الشمس ثم تُرفع. في المقلاة نفسها يُذبّل البصل والكراث الأندلسي المقطعان 10 دقائق مع الزعتر، ويُضاف النبيذ الأبيض وتُعاد النقانق وتُتبّل بالملح والفلفل وتُطهى مغطاة 15 دقيقة.", "يُخلط الخس بالصلصة. يُقدّم الأليغو فورًا وهو متمطّط مع النقانق والبصل ومرقه ورشة فلفل والسلطة إلى جانبه."],
  th: ["อาลิโกกับไส้กรอกสูตรดั้งเดิมครบเครื่อง", "จี่ไส้กรอกหมู 10 นาทีในกระทะก้นลึกกับน้ำมันดอกทานตะวันเล็กน้อย แล้วพักไว้ ใช้กระทะเดิมผัดหอมใหญ่และหอมแดงฝรั่งหั่นบางกับไทม์ 10 นาที เติมไวน์ขาว ใส่ไส้กรอกกลับ โรยเกลือและพริกไทย ปิดฝาเคี่ยว 15 นาที", "คลุกผักสลัดกับน้ำสลัด เสิร์ฟอาลิโกทันทีขณะยังยืด คู่ไส้กรอก หอมใหญ่และน้ำซอส โรยพริกไทย พร้อมสลัดเคียง"],
};
const ALIGOT_HALAL = {
  fr: ["Aligot halal complet aux saucisses de volaille", "Dorer les saucisses de volaille halal 8 minutes dans une sauteuse avec un filet d'huile de tournesol, puis les réserver. Dans la même sauteuse, fondre les oignons et l'échalote émincés 10 minutes avec le thym, verser le cube de bouillon halal dissous dans 150 ml d'eau, remettre les saucisses de volaille, saler, poivrer et cuire 15 minutes à couvert.", "Mélanger la salade avec la vinaigrette. Servir l'aligot aussitôt, bien filant, avec les saucisses de volaille halal, les oignons et leur jus, un tour de poivre et la salade à côté."],
  en: ["Halal aligot with poultry sausages and all the trimmings", "Brown the halal poultry sausages for 8 minutes in a sauté pan with a drizzle of sunflower oil, then set aside. In the same pan, soften the sliced onions and shallot for 10 minutes with the thyme, pour in the halal stock cube dissolved in 150 ml of water, return the sausages, season with salt and pepper and cook covered for 15 minutes.", "Toss the lettuce with the vinaigrette. Serve the aligot at once, while stretchy, with the halal sausages, onions and their juices, a grind of pepper and the salad alongside."],
  de: ["Halal Aligot mit Geflügelwürstchen und allem", "Die halal Geflügelwürstchen 8 Minuten in einer Schmorpfanne mit etwas Sonnenblumenöl anbraten und beiseitelegen. In derselben Pfanne Zwiebel- und Schalottenscheiben mit dem Thymian 10 Minuten dünsten, den in 150 ml Wasser gelösten halal Brühwürfel angießen, die Würstchen zurücklegen, salzen, pfeffern und zugedeckt 15 Minuten garen.", "Den Salat mit der Vinaigrette mischen. Das Aligot sofort, noch schön fadenziehend, mit halal Würstchen, Zwiebeln und Sud, etwas Pfeffer und dem Salat servieren."],
  es: ["Aligot halal completo con salchichas de ave", "Dorar las salchichas de ave halal 8 minutos en una sartén honda con un chorrito de aceite de girasol y reservarlas. En la misma sartén, pochar las cebollas y la chalota en láminas 10 minutos con el tomillo, verter la pastilla de caldo halal disuelta en 150 ml de agua, devolver las salchichas, salpimentar y cocer 15 minutos tapado.", "Mezclar la lechuga con la vinagreta. Servir el aligot enseguida, bien elástico, con las salchichas halal, las cebollas y su jugo, un toque de pimienta y la ensalada al lado."],
  it: ["Aligot halal completo con salsicce di pollame", "Rosolare le salsicce di pollame halal 8 minuti in una padella alta con un filo d'olio di girasole e tenerle da parte. Nella stessa padella far appassire cipolle e scalogno affettati per 10 minuti con il timo, versare il dado halal sciolto in 150 ml d'acqua, rimettere le salsicce, salare, pepare e cuocere 15 minuti coperto.", "Condire l'insalata con la vinaigrette. Servire subito l'aligot ben filante con le salsicce halal, le cipolle e il loro sugo, una macinata di pepe e l'insalata a parte."],
  pt: ["Aligot halal completo com salsichas de aves", "Alourar as salsichas de aves halal 8 minutos numa frigideira funda com um fio de óleo de girassol e reservar. Na mesma frigideira, cozinhar as cebolas e a chalota em fatias 10 minutos com o tomilho, juntar o cubo de caldo halal dissolvido em 150 ml de água, voltar a colocar as salsichas, temperar com sal e pimenta e cozinhar 15 minutos tapado.", "Envolver a alface no vinagrete. Servir logo o aligot, bem elástico, com as salsichas halal, as cebolas e o seu molho, um pouco de pimenta e a salada ao lado."],
  nl: ["Halal aligot met gevogelteworstjes compleet", "Bak de halal gevogelteworstjes 8 minuten bruin in een hapjespan met een scheutje zonnebloemolie en zet ze apart. Fruit in dezelfde pan de gesneden uien en sjalot 10 minuten met de tijm, giet het in 150 ml water opgeloste halal bouillonblokje erbij, leg de worstjes terug, breng op smaak met zout en peper en gaar 15 minuten met deksel.", "Meng de sla met de vinaigrette. Serveer de aligot meteen, lekker draderig, met de halal worstjes, uien en jus, wat peper en de salade ernaast."],
  sv: ["Halal aligot med fågelkorv och alla tillbehör", "Bryn de halal fågelkorvarna i 8 minuter i en traktörpanna med lite solrosolja och lägg dem åt sidan. Fräs skivad lök och schalottenlök med timjan i samma panna i 10 minuter, häll i halal buljongtärningen upplöst i 150 ml vatten, lägg tillbaka korvarna, salta, peppra och sjud under lock i 15 minuter.", "Blanda salladen med vinägretten. Servera aligoten genast, medan den drar trådar, med halalkorvarna, löken och spadet, lite peppar och salladen vid sidan."],
  ru: ["Халяльное алиго с колбасками из птицы и всеми дополнениями", "Обжарить халяльные колбаски из птицы 8 минут в сотейнике с каплей подсолнечного масла и отложить. В том же сотейнике 10 минут томить нарезанные лук и шалот с тимьяном, влить халяльный бульонный кубик, растворённый в 150 мл воды, вернуть колбаски, посолить, поперчить и готовить под крышкой 15 минут.", "Перемешать салат с заправкой. Сразу подавать тягучее алиго с халяльными колбасками, луком и соком, щепоткой перца и салатом рядом."],
  zh: ["清真全料拉丝土豆泥配禽肉香肠", "煎锅中倒少许葵花籽油，将清真禽肉香肠煎8分钟至上色，取出备用。用原锅把切片的洋葱和红葱头与百里香一起炒软10分钟，倒入用150毫升水化开的清真高汤块，放回香肠，撒盐和胡椒，加盖煮15分钟。", "生菜拌上油醋汁。趁土豆泥还能拉丝，立刻配清真香肠、洋葱和汤汁上桌，撒点胡椒，旁边配沙拉。"],
  ja: ["ハラールの具だくさんアリゴと鶏肉ソーセージ", "深めのフライパンにひまわり油を少しひき、ハラールの鶏肉ソーセージを8分焼いて取り出す。同じフライパンで薄切りの玉ねぎとエシャロットをタイムと10分炒め、水150mlで溶いたハラールのブイヨンキューブを注ぎ、ソーセージを戻して塩、こしょうをし、ふたをして15分煮る。", "レタスをドレッシングであえる。よく伸びるうちにアリゴをハラールのソーセージ、玉ねぎと煮汁とともにすぐ盛り、こしょうをふってサラダを添える。"],
  ar: ["أليغو حلال كامل مع نقانق الدواجن", "تُحمّر نقانق الدواجن الحلال 8 دقائق في مقلاة عميقة مع قليل من زيت دوار الشمس ثم تُرفع. في المقلاة نفسها يُذبّل البصل والكراث الأندلسي المقطعان 10 دقائق مع الزعتر، ويُضاف مكعب مرق حلال مذاب في 150 مل من الماء وتُعاد النقانق وتُتبّل بالملح والفلفل وتُطهى مغطاة 15 دقيقة.", "يُخلط الخس بالصلصة. يُقدّم الأليغو فورًا وهو متمطّط مع النقانق الحلال والبصل ومرقه ورشة فلفل والسلطة إلى جانبه."],
  th: ["อาลิโกฮาลาลครบเครื่องกับไส้กรอกสัตว์ปีก", "จี่ไส้กรอกสัตว์ปีกฮาลาล 8 นาทีในกระทะก้นลึกกับน้ำมันดอกทานตะวันเล็กน้อย แล้วพักไว้ ใช้กระทะเดิมผัดหอมใหญ่และหอมแดงฝรั่งหั่นบางกับไทม์ 10 นาที เติมซุปก้อนฮาลาลละลายในน้ำ 150 มล. ใส่ไส้กรอกกลับ โรยเกลือและพริกไทย ปิดฝาเคี่ยว 15 นาที", "คลุกผักสลัดกับน้ำสลัด เสิร์ฟอาลิโกทันทีขณะยังยืด คู่ไส้กรอกฮาลาล หอมใหญ่และน้ำซอส โรยพริกไทย พร้อมสลัดเคียง"],
};
const ALIGOT_CASHER = {
  fr: ["Aligot casher complet aux champignons et légumes rôtis", "Préchauffer le four à 220 °C. Tailler les carottes et les panais en bâtonnets, les oignons et l'échalote en quartiers, les enrober de la moitié de l'huile d'olive avec le thym, le romarin, le sel et le poivre, puis les rôtir 30 minutes. Pendant ce temps, faire sauter les champignons émincés 10 minutes dans le reste de l'huile avec une gousse d'ail hachée.", "Mélanger la salade avec la vinaigrette. Servir l'aligot aussitôt avec les champignons et les légumes rôtis, en parsemant le tout de poivre. Choisir la moutarde et l'huile avec label casher."],
  en: ["Kosher aligot with mushrooms and roasted vegetables", "Preheat the oven to 220 °C. Cut the carrots and parsnips into batons and the onions and shallot into wedges, coat with half the olive oil, the thyme, rosemary, salt and pepper and roast for 30 minutes. Meanwhile, sauté the sliced mushrooms for 10 minutes in the rest of the oil with a chopped garlic clove.", "Toss the lettuce with the vinaigrette. Serve the aligot at once with the mushrooms and roasted vegetables, with a grind of pepper. Choose kosher-certified mustard and oil."],
  de: ["Koscheres Aligot mit Pilzen und Ofengemüse", "Den Ofen auf 220 °C vorheizen. Möhren und Pastinaken in Stifte, Zwiebeln und Schalotte in Spalten schneiden, mit der Hälfte des Olivenöls, Thymian, Rosmarin, Salz und Pfeffer mischen und 30 Minuten rösten. Inzwischen die Champignonscheiben 10 Minuten im restlichen Öl mit einer gehackten Knoblauchzehe braten.", "Den Salat mit der Vinaigrette mischen. Das Aligot sofort mit Pilzen und Ofengemüse servieren und pfeffern. Senf und Öl mit Koscher-Siegel wählen."],
  es: ["Aligot casher completo con champiñones y verduras asadas", "Precalentar el horno a 220 °C. Cortar las zanahorias y las chirivías en bastones y las cebollas y la chalota en gajos, mezclar con la mitad del aceite de oliva, el tomillo, el romero, sal y pimienta y asar 30 minutos. Mientras tanto, saltear los champiñones en láminas 10 minutos con el resto del aceite y un diente de ajo picado.", "Mezclar la lechuga con la vinagreta. Servir el aligot enseguida con los champiñones y las verduras asadas y un toque de pimienta. Elegir mostaza y aceite con sello casher."],
  it: ["Aligot kasher completo con funghi e verdure arrosto", "Preriscaldare il forno a 220 °C. Tagliare carote e pastinache a bastoncini, cipolle e scalogno a spicchi, condirli con metà dell'olio d'oliva, timo, rosmarino, sale e pepe e arrostirli 30 minuti. Nel frattempo saltare gli champignon affettati 10 minuti nell'olio rimasto con uno spicchio d'aglio tritato.", "Condire l'insalata con la vinaigrette. Servire subito l'aligot con i funghi e le verdure arrosto e una macinata di pepe. Scegliere senape e olio con certificazione kasher."],
  pt: ["Aligot kosher completo com cogumelos e legumes assados", "Pré-aquecer o forno a 220 °C. Cortar as cenouras e as pastinacas em palitos e as cebolas e a chalota em gomos, envolver em metade do azeite, tomilho, alecrim, sal e pimenta e assar 30 minutos. Entretanto, saltear os cogumelos fatiados 10 minutos no resto do azeite com um dente de alho picado.", "Envolver a alface no vinagrete. Servir logo o aligot com os cogumelos e os legumes assados e um pouco de pimenta. Escolher mostarda e óleo com certificação kosher."],
  nl: ["Koosjere aligot met champignons en geroosterde groenten", "Verwarm de oven voor op 220 °C. Snijd de wortels en pastinaken in reepjes en de uien en sjalot in partjes, schep ze om met de helft van de olijfolie, tijm, rozemarijn, zout en peper en rooster ze 30 minuten. Bak intussen de gesneden champignons 10 minuten in de rest van de olie met een gehakt teentje knoflook.", "Meng de sla met de vinaigrette. Serveer de aligot meteen met de champignons en geroosterde groenten en wat peper. Kies mosterd en olie met koosjer keurmerk."],
  sv: ["Koscher aligot med champinjoner och rostade grönsaker", "Sätt ugnen på 220 °C. Skär morötter och palsternackor i stavar och lök och schalottenlök i klyftor, vänd runt med hälften av olivoljan, timjan, rosmarin, salt och peppar och rosta i 30 minuter. Fräs under tiden de skivade champinjonerna i 10 minuter i resten av oljan med en hackad vitlöksklyfta.", "Blanda salladen med vinägretten. Servera aligoten genast med champinjonerna och de rostade grönsakerna och lite peppar. Välj senap och olja med koschercertifiering."],
  ru: ["Кошерное алиго с грибами и запечёнными овощами", "Разогреть духовку до 220 °C. Морковь и пастернак нарезать брусочками, лук и шалот дольками, смешать с половиной оливкового масла, тимьяном, розмарином, солью и перцем и запекать 30 минут. Тем временем 10 минут обжаривать нарезанные шампиньоны в остальном масле с рубленым зубчиком чеснока.", "Перемешать салат с заправкой. Сразу подавать алиго с грибами и запечёнными овощами, поперчив. Горчицу и масло выбирать с кошерным сертификатом."],
  zh: ["洁食全料拉丝土豆泥配蘑菇和烤蔬菜", "烤箱预热至220°C。胡萝卜和欧洲防风切条，洋葱和红葱头切角，拌上一半橄榄油、百里香、迷迭香、盐和胡椒，烤30分钟。同时用剩下的油把切片的白蘑菇和一瓣切碎的大蒜煸炒10分钟。", "生菜拌上油醋汁。土豆泥立刻配蘑菇和烤蔬菜上桌，撒点胡椒。芥末酱和油要选有洁食认证的。"],
  ja: ["コーシャの具だくさんアリゴ、きのことロースト野菜添え", "オーブンを220°Cに予熱する。にんじんとパースニップは棒状に、玉ねぎとエシャロットはくし形に切り、オリーブオイルの半量、タイム、ローズマリー、塩、こしょうをまぶして30分焼く。その間に、薄切りのマッシュルームを残りの油と刻んだにんにく1片で10分炒める。", "レタスをドレッシングであえる。アリゴをきのことロースト野菜とともにすぐ盛り、こしょうをふる。マスタードと油はコーシャ認証のものを選ぶ。"],
  ar: ["أليغو كوشير كامل مع الفطر والخضار المشوية", "يُسخّن الفرن إلى 220 درجة. يُقطّع الجزر والجزر الأبيض أصابع والبصل والكراث الأندلسي أرباعًا، وتُقلّب بنصف زيت الزيتون والزعتر وإكليل الجبل والملح والفلفل وتُشوى 30 دقيقة. في الأثناء يُشوّح الفطر المقطع 10 دقائق في باقي الزيت مع فص ثوم مفروم.", "يُخلط الخس بالصلصة. يُقدّم الأليغو فورًا مع الفطر والخضار المشوية ورشة فلفل. يُختار الخردل والزيت بشهادة كوشير."],
  th: ["อาลิโกโคเชอร์ครบเครื่องกับเห็ดและผักอบ", "อุ่นเตาอบที่ 220 °C หั่นแครอตและพาร์สนิปเป็นแท่ง หอมใหญ่และหอมแดงฝรั่งเป็นเสี้ยว คลุกกับน้ำมันมะกอกครึ่งหนึ่ง ไทม์ โรสแมรี่ เกลือ พริกไทย แล้วอบ 30 นาที ระหว่างนั้นผัดเห็ดฝาน 10 นาทีกับน้ำมันที่เหลือและกระเทียมสับ 1 กลีบ", "คลุกผักสลัดกับน้ำสลัด เสิร์ฟอาลิโกทันทีกับเห็ดและผักอบ โรยพริกไทย เลือกมัสตาร์ดและน้ำมันที่มีตรารับรองโคเชอร์"],
};
const FILAGE_HALAL = {
  fr: "Choisir une tomme fraîche sans présure animale non halal. Prendre aussi une moutarde certifiée halal.",
  en: "Choose a fresh tomme made without non-halal animal rennet. Use a halal-certified mustard too.",
  de: "Eine frische Tomme ohne nicht halales tierisches Lab wählen. Auch beim Senf ein halal-zertifiziertes Produkt nehmen.",
  es: "Elegir una tomme fresca sin cuajo animal no halal. Usar también una mostaza con certificado halal.",
  it: "Scegliere una tomme fresca senza caglio animale non halal. Usare anche una senape certificata halal.",
  pt: "Escolher uma tomme fresca sem coalho animal não halal. Usar também uma mostarda com certificado halal.",
  nl: "Kies een verse tomme zonder niet-halal dierlijk stremsel. Gebruik ook halal gecertificeerde mosterd.",
  sv: "Välj en färsk tomme utan animaliskt löpe som inte är halal. Använd även halalcertifierad senap.",
  ru: "Выбирать свежий томм без нехаляльного животного сычужного фермента. Горчицу тоже брать с халяльным сертификатом.",
  zh: "新鲜多姆奶酪要选不含非清真动物凝乳酶的。芥末酱也要选清真认证的。",
  ja: "フレッシュトムは、ハラールでない動物性レンネットを使っていないものを選ぶ。マスタードもハラール認証のものを使う。",
  ar: "تُختار جبنة توم طازجة خالية من المنفحة الحيوانية غير الحلال. ويُستعمل أيضاً خردل بشهادة حلال.",
  th: "เลือกชีสตอมสดที่ไม่ใช้เรนเนตจากสัตว์ซึ่งไม่ฮาลาล และใช้มัสตาร์ดที่มีเครื่องหมายฮาลาล",
};
const FILAGE_CASHER = {
  fr: "Choisir la tomme, le beurre et la crème fraîche avec label casher.",
  en: "Choose kosher-certified tomme, butter and crème fraîche.",
  de: "Tomme, Butter und Crème fraîche mit Koscher-Siegel wählen.",
  es: "Elegir la tomme, la mantequilla y la nata fresca con sello casher.",
  it: "Scegliere tomme, burro e panna fresca con certificazione kasher.",
  pt: "Escolher a tomme, a manteiga e o creme fresco com certificação kosher.",
  nl: "Kies tomme, boter en crème fraîche met koosjer keurmerk.",
  sv: "Välj tomme, smör och crème fraîche med koschercertifiering.",
  ru: "Томм, сливочное масло и крем-фреш выбирать с кошерным сертификатом.",
  zh: "多姆奶酪、黄油和法式酸奶油要选有洁食认证的。",
  ja: "トム、バター、クレームフレッシュはコーシャ認証のものを選ぶ。",
  ar: "تُختار جبنة التوم والزبدة والكريمة الطازجة بشهادة كوشير.",
  th: "เลือกชีสตอม เนย และครีมเฟรชที่มีตรารับรองโคเชอร์",
};
const avecFilage = (t, f) => composer(t, (l, [titre, plat, service]) => [titre, plat, f ? f[l] : '', service]);

const laitiers = 'pomme-de-terre 1000 g, tomme-fraiche 400 g, creme-fraiche 200 ml, beurre 60 g';
const salade = 'salade 1 u, moutarde 1 cc, citron 0.5 u, huile-tournesol 4 cs, ciboulette 15 g, persil 15 g, thym 1 cc, laurier 2 u, sel 2 cc, poivre 1 cc';
const ficheAligot = {
  course: 'plat', timeMin: 60, difficulty: 2, leftoverOk: false, keepDays: 2, freezable: false,
  tags: ['hiver', 'automne'],
};

module.exports.push(
  {
    id: 'aligot-saucisse-complet', ...ficheAligot, kcal: 1495, protein: 50,
    timers: { 0: [1500, 'feu'], 1: [1500, 'feu'], 4: [600, 'feu'] },
    ing: `${laitiers}, ail 2 u, saucisse 600 g, oignon 300 g, echalote 60 g, vin-blanc 100 ml, ${salade}`,
    t: aligot(avecFilage(ALIGOT_COMPLET)),
  },
  {
    id: 'aligot-halal', ...ficheAligot, kcal: 1305, protein: 56,
    timers: { 0: [1500, 'feu'], 1: [1500, 'feu'], 4: [600, 'feu'] },
    ing: `${laitiers}, ail 2 u, saucisse-volaille 600 g, oignon 300 g, echalote 60 g, bouillon 1 u, ${salade}`,
    t: aligot(avecFilage(ALIGOT_HALAL, FILAGE_HALAL)),
  },
  {
    id: 'aligot-casher', ...ficheAligot, kcal: 1175, protein: 35,
    timers: { 0: [1500, 'feu'], 1: [1800, 'four'], 4: [600, 'feu'] },
    ing: `${laitiers}, ail 3 u, champignon 500 g, carotte 300 g, panais 200 g, oignon 200 g, echalote 60 g, romarin 5 g, huile-olive 3 cs, ${salade}`,
    oven: 220, tags: ['hiver', 'automne', 'four'],
    t: aligot(avecFilage(ALIGOT_CASHER, FILAGE_CASHER)),
  },
);
