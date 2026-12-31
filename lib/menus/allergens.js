// Sécurité alimentaire des recettes personnelles : leurs ingrédients ne sont pas vérifiés. On
// cherche dans leur texte les mots qui évoquent un allergène ou un interdit du profil. Prudent par
// construction : "lait de coco" alerte sur le lait, mieux vaut une alerte de trop qu'une de moins.
// Pur et tolérant. Les mots sont cherchés dans TOUTES les langues : une recette importée n'est pas
// forcément écrite dans la langue de l'application.
import { estObjet, arr, norm } from './util';
import { normalizeProfile } from './profile';

// w : mots entiers (pluriels en -s, -x, -es acceptés).
// s : morceaux cherchés partout (mots composés allemands, néerlandais, suédois ; langues sans espaces).
const LISTES = {
  gluten: {
    w: `ble farine farines pain pate pates semoule couscous boulgour orge seigle epeautre chapelure biscuit
      brioche crepe nouille raviolis lasagne spaghetti tagliatelle macaroni gnocchi avoine seitan malt
      wheat flour bread breadcrumbs pasta noodle barley rye spelt semolina bulgur oat oats cracker tortilla
      trigo harina cebada centeno fideos espelta semola grano frumento farina pane segale farro
      farinha pao massa cevada centeio aveia tarwe gerst rogge vete korn
      baguette croissant viennoiserie pizza panure croutons biscotte gateau galette gaufre beignet crumble quiche tarte
      tartelette feuilletee brisee sablee penne fusilli farfalle rigatoni linguine fettuccine pappardelle
      vermicelle vermicelli cannelloni tortellini orecchiette orzo ebly kamut freekeh pita naan chapati bagel blinis
      focaccia ciabatta grissini pangrattato panettone panko bun buns pastry dough crouton waffle pancake
      muffin cake cookie pretzel ramen udon soba gyoza dumpling wonton matzo empanada galleta bizcocho bolacha
      brezel spatzle knodel deeg brod mjol manka kuchen teig`,
    s: `weizen mehl brot nudel roggen dinkel gerste griess meel brood vetemjol ragmjol пшениц мука муки муку хлеб
      макарон лапш ячмен 小麦 面粉 面包 面条 麵 大麦 黑麦 薄力粉 強力粉 パン パスタ うどん ラーメン 麺
      قمح دقيق طحين خبز معكرونة شعير برغل سميد แป้ง ข้าวสาลี ขนมปัง บะหมี่ พาสต้า
      semmel булк пирог сухар пельмен вареник лаваш кускус булгур круассан пицц
      意面 饺子 馒头 包子 披萨 饼干 ピザ 餃子 天ぷら クロワッサン パン粉 كعك بسكويت بيتزا كسكس فريكة كرواسون
      พิซซ่า ครัวซองต์ เกี๊ยว`,
  },
  lait: {
    w: `lait beurre creme fromage yaourt yogourt lactose mozzarella parmesan gruyere emmental comte chevre feta
      mascarpone ricotta lactoserum ghee bechamel cheddar milk butter cream cheese yogurt yoghurt whey buttermilk
      leche mantequilla nata queso yogur crema latte burro panna formaggio leite manteiga natas queijo iogurte
      room smor ost сыр сыра творог кефир йогурт
      reblochon raclette camembert brie roquefort tomme morbier munster mimolette cancoillotte beaufort
      coulommiers boursin faisselle chantilly gorgonzola pecorino parmigiano grana burrata stracciatella provolone
      scamorza taleggio fontina gouda edam leerdammer maasdam manchego halloumi paneer labneh skyr kefir lassi
      caseine casein requeijao requeson`,
    s: `milch butter sahne kase joghurt rahm quark melk boter kaas mjolk gradde молок сливк сливочн сметан
      牛奶 奶油 黄油 奶酪 芝士 酸奶 乳 牛乳 ミルク バター チーズ ヨーグルト クリーム
      حليب زبدة جبن قشطة لبن زبادي كريمة นม เนย ชีส โยเกิร์ต ครีม
      брынз моцарелл пармезан 奶 干酪 起司 モッツァレラ パルメザン`,
  },
  oeuf: {
    w: `oeuf mayonnaise meringue egg mayo ei eier eigelb eiweiss huevo uovo uova tuorlo ovo gema eieren eidooier agg aggula`,
    s: `яйц яиц яичн 鸡蛋 蛋 卵 たまご 玉子 マヨネーズ بيض مايونيز ไข่`,
  },
  poisson: {
    w: `poisson saumon thon cabillaud morue truite sardine maquereau anchois colin merlu dorade hareng lotte surimi
      fish salmon tuna cod trout mackerel anchovy anchovies herring haddock halibut tilapia
      pescado atun bacalao trucha sardina anchoa merluza caballa pesce salmone tonno merluzzo trota acciuga acciughe
      sgombro baccala peixe salmao atum bacalhau truta anchova vis zalm tonijn kabeljauw forel haring ansjovis
      lax torsk sill makrill kabeljau forelle sardelle hering nuoc`,
    s: `fisch lachs fisk рыб лосос тунец треск сельд форел скумбри 鱼 魚 鮭 サーモン ツナ マグロ サバ イワシ
      سمك سلمون تونة أنشوجة ปลา`,
  },
  crustaces: {
    w: `crevette crabe homard langouste langoustine gambas ecrevisse crustace shrimp prawn crab lobster crayfish
      shellfish seafood krabbe hummer krebs languste meeresfruchte gamba camaron cangrejo langosta marisco
      gambero gamberi gamberetti granchio aragosta scampi camarao caranguejo lagosta garnaal garnalen krab kreeft
      rakor raka krabba moule huitre palourde bulot calamar encornet seiche poulpe mussel oyster clam squid
      octopus scallop mejillon ostra almeja calamares pulpo cozza cozze ostrica vongole polpo seppia mexilhao
      amejoa lula mossel oester inktvis musslor ostron blackfisk`,
    s: `garnele кревет краб омар лобстер мидии устриц кальмар осьминог 虾 蟹 エビ 海老 カニ ロブスター 贝 牡蛎 鱿鱼 章鱼 ムール 牡蠣 イカ タコ
      روبيان جمبري سلطعون كركند محار حبار أخطبوط กุ้ง ปู หอย ปลาหมึก`,
  },
  soja: {
    w: `soja tofu tempeh miso edamame tamari soy soya soybean soia`,
    s: `соя сое соев 大豆 豆腐 酱油 味噌 黄豆 醤油 納豆 しょうゆ صويا توفو ถั่วเหลือง เต้าหู้ ซีอิ๊ว`,
  },
  sesame: {
    w: `sesame tahini tahin gomasio sesamo gergelim`,
    s: `sesam кунжут 芝麻 ごま 胡麻 セサミ سمسم طحينة งาขาว งาดำ น้ำมันงา`,
  },
  'fruits-a-coque': {
    w: `noix noisette amande pistache cajou pecan macadamia pignon praline arachide cacahuete nougat frangipane
      nut walnut hazelnut almond pistachio cashew peanut marzipan pistazie nuez nueces avellana almendra pistacho
      anacardo mani noce noci nocciola nocciole mandorla mandorle pistacchio anacardi noz nozes avela amendoa
      pistacio amendoim caju noot noten pinda notter`,
    s: `nuss nusse mandel marzipan walnoot hazelnoot amandel hasselnot valnot jordnot орех миндал фисташ фундук
      арахис кешью 坚果 核桃 杏仁 榛子 花生 腰果 开心果 ナッツ くるみ クルミ アーモンド ピーナッツ カシュー ピスタチオ
      مكسرات لوز جوز بندق فستق كاجو ถั่ว อัลมอนด์ วอลนัท`,
  },
  celeri: {
    w: `celeri celeriac celery apio sedano aipo selderij selder selleri`,
    s: `sellerie selderij сельдер 芹菜 セロリ كرفس ขึ้นฉ่าย คื่นฉ่าย`,
  },
  moutarde: {
    w: `moutarde mustard mostaza senape mostarda senap dijon`,
    s: `senf mosterd горчиц 芥末 芥子 マスタード からし 辛子 خردل มัสตาร์ด`,
  },
  lupin: {
    w: `lupin lupins lupine lupini lupino altramuz altramuces tremoco tremocos`,
    s: `lupin люпин 羽扇豆 ルピナス ترمس ลูพิน`,
  },
  sulfites: {
    w: `sulfite sulphite sulfiti sulfito sulfitos vin vinaigre cidre biere pruneau wine vinegar cider beer prune
      vino vinagre sidra cerveza aceto sidro birra vinho cerveja wijn azijn bier vinager ol`,
    s: `sulfit sulphit wein essig apfelwein rosinen rozijn вино уксус пиво сидр изюм курага чернослив сульфит
      葡萄酒 醋 葡萄干 ワイン 酢 ビール 干しぶどう レーズン نبيذ خل بيرة زبيب ไวน์ น้ำส้มสายชู เบียร์ ลูกเกด`,
  },
  miel: {
    w: `miel honey miele mel honing honung мед меда`,
    s: `honig 蜂蜜 はちみつ ハチミツ عسل น้ำผึ้ง`,
  },
  porc: {
    w: `porc lardon lard jambon bacon saucisse saucisson chorizo pancetta coppa rillettes andouille boudin chipolata
      prosciutto pork ham sausage gammon pepperoni salami schinken speck cerdo jamon tocino panceta maiale guanciale
      salame porco presunto toucinho varken spek flask skinka сало gelatine gelatin gelatina`,
    s: `schwein свинин бекон ветчин 猪 培根 火腿 豚 ベーコン ハム خنزير หมู เบคอน แฮม`,
  },
  viande: {
    w: `viande boeuf veau agneau poulet dinde canard mouton lapin steak volaille merguez meat beef veal lamb chicken
      turkey duck mutton poultry rind huhn hahnchen pute ente lamm carne pollo ternera cordero pavo pato manzo
      vitello agnello tacchino anatra frango vitela borrego peru vlees rund kip lam kalkoen eend kyckling`,
    s: `fleisch kott мяс говядин куриц баранин индейк утк 肉 鸡 鶏 チキン لحم دجاج เนื้อ ไก่ เป็ด`,
  },
  alcool: {
    w: `vin biere rhum cognac whisky vodka alcool alcohol wine beer rum vino birra cerveja cerveza vinho
      gin tequila mezcal champagne prosecco cava cremant spumante sekt cidre cider sidra sidro liqueur liquor licor
      liquore likor likeur sake mirin porto madere madeira xeres jerez sherry marsala vermouth vermut wermut kirsch
      calvados armagnac brandy grappa pastis ricard anisette absinthe ouzo raki amaretto limoncello cointreau
      marnier aperol campari baileys kahlua cachaca pisco soju hydromel mead spiritueux schnaps schnapps sprit
      brannvin akvavit aquavit jenever genever wijn ron aguardiente whiskey`,
    s: `wein bier вино пиво 酒 ワイン ビール نبيذ بيرة ไวน์ เบียร์
      водк коньяк виски ликер ликёр шампанск портвейн херес текил сидр бренди 味醂 みりん ウイスキー ウォッカ
      テキーラ リキュール シャンパン ブランデー كحول ويسكي فودكا شمبانيا เหล้า สุรา วิสกี้ วอดก้า แชมเปญ ไซเดอร์`,
  },
};

const compile = (bloc) =>
  bloc
    .trim()
    .split(/\s+/)
    .map(norm)
    .filter(Boolean);

// Expressions de plusieurs mots.
const EXPRESSIONS = {
  crustaces: ['fruits de mer', 'frutti di mare', 'saint jacques'],
  sulfites: ['fruits secs', 'abricots secs', 'abricot sec', 'raisins secs', 'dried fruit', 'dried apricot'],
  viande: ['ديك رومي'],
  alcool: ['eau de vie', 'eaux de vie', 'triple sec'],
  lait: ['saint nectaire'],
};

/** Allergies proposees au profil (cases), dans l'ordre d'affichage : les 14 allergenes de l'Union europeenne
 * (arachide avec les fruits a coque, mollusques avec les crustaces) et le miel. */
export const ALLERGEN_CHOICES = [
  'gluten',
  'lait',
  'oeuf',
  'poisson',
  'crustaces',
  'soja',
  'sesame',
  'fruits-a-coque',
  'celeri',
  'moutarde',
  'lupin',
  'sulfites',
  'miel',
];

export const ALLERGEN_WORDS = Object.fromEntries(
  Object.entries(LISTES).map(([k, v]) => [
    k,
    {
      words: new Set(compile(v.w)),
      parts: [...compile(v.s), ...(EXPRESSIONS[k] || []).map((e) => norm(e))],
    },
  ])
);

/*
 * Table unique des derives, lue par l'eligibilite des recettes ecrites a la main ET des recettes generees
 * (pool.js), et par l'avertissement des recettes personnelles. Les fiches d'ingredients (ingredients.json)
 * portent deja leurs allergenes : fromage, beurre, creme, parmesan... ont "lait" ; lardons, jambon, chorizo...
 * ont "porc" ; pain, pates, semoule, boulgour, biere... ont "gluten". Exclure un allergene exclut donc deja ces
 * ingredients. La table ajoute ce que les fiches ne disent pas :
 * - DERIVES_ALLERGENE : ingredients qui contiennent souvent l'allergene sans que leur fiche le declare (doutes :
 *   securite alimentaire, en cas de doute la recette est exclue) ;
 * - DERIVES_ALIMENT : ingredients faits a partir d'un aliment exclu, ou autre forme du meme aliment ;
 * - ALIMENT_ALLERGENE : aliment exclu qui vaut toute sa famille (filet de porc exclu : tout le porc).
 */
export const DERIVES_ALLERGENE = {
  gluten: ['moutarde', 'sauce-barbecue', 'bouillon-legumes', 'levure-nutritionnelle'],
  lait: ['pain-burger'],
  oeuf: ['gnocchi', 'nouilles', 'pates-lasagne', 'pain-burger', 'pain-mie', 'pain-sans-gluten', 'saucisse-vegetale'],
  soja: ['chocolat-noir', 'margarine-vegetale', 'fromage-vegetal'],
  // la noix de coco n'est pas un fruit a coque pour l'Union europeenne, mais l'est pour d'autres pays : doute
  'fruits-a-coque': ['noix-coco-rapee', 'lait-coco', 'eau-de-coco', 'fromage-vegetal'],
  porc: ['merguez', 'guimauve', 'cotechino', 'saindoux', 'sanglier'],
  // viandes dont le nom n'est pas dans ALLERGEN_WORDS (« caille » y serait confondu avec le lait caillé)
  viande: [
    'caille', 'tripes', 'chapon', 'oie', 'pintade', 'chevreuil', 'sanglier', 'pastrami', 'gesier-confit',
    'cuisse-grenouille', 'foie-gras-cuit', 'khlii', 'graisse-canard', 'dinde-jambon', 'boeuf-seche',
    'dinde-fumee', 'saucisse-volaille', 'os-moelle', 'merguez-boeuf',
  ],
  // bouillons et melanges d'epices contiennent souvent du celeri ou de la moutarde
  celeri: ['celeri-branche', 'celeri-rave', 'bouillon', 'curry'],
  moutarde: ['moutarde', 'mayonnaise', 'sauce-barbecue', 'cornichon', 'curry'],
  // farine de lupin frequente dans les pains industriels
  lupin: ['pain-burger', 'pain-mie', 'pain-sans-gluten', 'pates-sans-gluten', 'farine-sans-gluten'],
  sulfites: [
    'vin-blanc',
    'vin-rouge',
    'vinaigre',
    'vinaigre-balsamique',
    'vinaigre-cidre',
    'biere',
    'cidre',
    'abricot-sec',
    'raisins-secs',
    'pruneau',
    'tomate-sechee',
    'moutarde',
    'cornichon',
    'vin-petillant',
    'vermouth-rouge',
    'marsala',
    'porto',
  ],
  // boissons alcoolisees : exclues du profil halal, quel que soit leur nom
  alcool: [
    'vin-blanc',
    'vin-rouge',
    'biere',
    'cidre',
    'rhum',
    'vodka',
    'gin',
    'tequila',
    'whisky',
    'cachaca',
    'pisco',
    'bitter-rouge',
    'vermouth-rouge',
    'vin-petillant',
    'liqueur-orange',
    'curacao-bleu',
    'creme-cassis',
    'liqueur-cafe',
    'liqueur-peche',
    'bitters-aromatiques',
    'marsala',
    'porto',
    'mirin',
    'cognac',
    'madere',
    'vin-shaoxing',
  ],
};

// Alcools de cuisine : exclus du halal, sans retirer « vegan » (pas de collage animal).
const ALCOOL_DE_CUISINE = new Set(['mirin', 'cognac', 'madere', 'vin-shaoxing']);

export const DERIVES_ALIMENT = {
  tomate: [
    'tomate-cerise',
    'tomate-concassee',
    'concentre-tomate',
    'coulis-tomate',
    'tomate-sechee',
    'ketchup',
    'sauce-barbecue',
  ],
  oignon: ['oignon-rouge', 'oignon-nouveau', 'oignon-vinaigre'],
  champignon: ['shiitake'],
  piment: ['piment-frais', 'piment-espelette', 'harissa'],
  'piment-frais': ['piment', 'piment-espelette', 'harissa'],
  'poulet-filet': ['cuisse-poulet'],
  'cuisse-poulet': ['poulet-filet'],
  'boeuf-hache': ['boeuf-paleron', 'boeuf-rumsteck', 'boeuf-bavette'],
  'boeuf-paleron': ['boeuf-hache', 'boeuf-rumsteck', 'boeuf-bavette'],
  'boeuf-rumsteck': ['boeuf-hache', 'boeuf-paleron', 'boeuf-bavette'],
  'boeuf-bavette': ['boeuf-hache', 'boeuf-paleron', 'boeuf-rumsteck'],
  agneau: ['gigot-agneau', 'cotelette-agneau', 'merguez'],
  'gigot-agneau': ['agneau', 'cotelette-agneau', 'merguez'],
  'cotelette-agneau': ['agneau', 'gigot-agneau', 'merguez'],
  'cuisse-canard': ['magret-canard'],
  'magret-canard': ['cuisse-canard'],
  veau: ['escalope-veau'],
  'escalope-veau': ['veau'],
  saumon: ['saumon-fume'],
  'saumon-fume': ['saumon'],
  'thon-conserve': ['steak-thon'],
  'steak-thon': ['thon-conserve'],
  sardine: ['sardine-fraiche'],
  'sardine-fraiche': ['sardine'],
  anchois: ['nuoc-mam'],
  'lait-coco': ['noix-coco-rapee', 'eau-de-coco'],
  'noix-coco-rapee': ['lait-coco', 'eau-de-coco'],
  'eau-de-coco': ['lait-coco', 'noix-coco-rapee'],
  'chocolat-noir': ['pepites-chocolat', 'pate-a-tartiner', 'chocolat-blanc'],
  cacao: ['chocolat-noir', 'pepites-chocolat', 'pate-a-tartiner'],
  cacahuete: ['beurre-cacahuete'],
  amande: ['amande-poudre', 'amande-effilee', 'lait-amande'],
  noisette: ['pate-a-tartiner'],
  pates: ['pates-lasagne'],
  riz: ['riz-arborio', 'riz-basmati', 'nouilles-riz', 'galette-riz', 'boisson-riz'],
  yaourt: ['yaourt-grec'],
  chevre: ['chevre-frais'],
  creme: ['creme-fraiche', 'chantilly'],
  'creme-fraiche': ['creme'],
  beurre: ['beurre-demi-sel'],
  'pomme-de-terre': ['gnocchi'],
  mais: ['polenta', 'maizena', 'pates-sans-gluten', 'farine-sans-gluten', 'chapelure-sans-gluten', 'pain-sans-gluten'],
  'pois-chiches': ['farine-pois-chiches'],
  moutarde: ['mayonnaise', 'sauce-barbecue'],
  'celeri-branche': ['celeri-rave', 'bouillon', 'bouillon-legumes'],
  'celeri-rave': ['celeri-branche', 'bouillon', 'bouillon-legumes'],
  vinaigre: ['vinaigre-balsamique', 'vinaigre-cidre'],
  sucre: ['sucre-roux', 'sucre-vanille'],
  thym: ['thym-frais'],
  'thym-frais': ['thym'],
  estragon: ['estragon-frais'],
  'estragon-frais': ['estragon'],
  gingembre: ['gingembre-poudre'],
  'gingembre-poudre': ['gingembre'],
  vanille: ['gousse-vanille', 'sucre-vanille'],
  'gousse-vanille': ['vanille', 'sucre-vanille'],
  orange: ['jus-orange'],
  epinard: ['epinard-surgele'],
  'epinard-surgele': ['epinard'],
  raisin: ['raisins-secs', 'jus-raisin'],
  abricot: ['abricot-sec'],
  prune: ['pruneau'],
  pomme: ['cidre', 'vinaigre-cidre', 'compote-pommes'],
};

export const ALIMENT_ALLERGENE = {
  'porc-filet': 'porc',
  'porc-echine': 'porc',
  'cotes-porc': 'porc',
};

/**
 * Exclusions du profil (cles d'ingredients ou allergenes) etendues a leurs derives :
 * { allergens:Set (allergenes refuses dans les fiches), keys:Set (cles d'ingredients refusees) }.
 * Un allergene refuse aussi ses ingredients douteux ; un aliment ses derives (et toute sa famille s'il en est une).
 */
export function expandExclusions(excluded) {
  const allergens = new Set();
  const keys = new Set();
  for (const raw of arr(excluded)) {
    if (typeof raw !== 'string' || !raw) continue;
    const x = raw.toLowerCase();
    allergens.add(x); // une cle peut aussi etre un nom d'allergene (lait, oeuf, sesame, miel)
    keys.add(x);
    for (const k of arr(DERIVES_ALIMENT[x])) keys.add(k);
    if (ALIMENT_ALLERGENE[x]) allergens.add(ALIMENT_ALLERGENE[x]);
  }
  for (const a of allergens) for (const k of arr(DERIVES_ALLERGENE[a])) keys.add(k);
  return { allergens, keys };
}

export const DIET_ALLERGENS = {
  'sans-gluten': ['gluten'],
  'sans-lactose': ['lait'],
  'sans-fruits-a-coque': ['fruits-a-coque'],
  'sans-porc': ['porc'],
  'halal-possible': ['porc', 'alcool'],
  vegetarien: ['viande', 'porc', 'poisson', 'crustaces'],
  vegan: ['viande', 'porc', 'poisson', 'crustaces', 'lait', 'oeuf', 'miel'],
};

// Doutes par ingrédient propres aux étiquettes de régime (charcuteries, levure, sauces...) : copie des règles qui posent
// les étiquettes (scripts/menus-gen/regimes.js, un test vérifie qu'elles restent identiques).
const CHARCUTERIE = ['gluten', 'lait'];
export const DOUTES_REGIME = {
  gnocchi: ['oeuf'],
  nouilles: ['oeuf'],
  merguez: ['porc', ...CHARCUTERIE],
  'sauce-huitre': ['crustaces', 'viande'],
  gelatine: ['viande'],
  'nuoc-mam': ['viande'],
  vanille: ['alcool'],
  levure: ['gluten'],
  'sauce-barbecue': ['gluten'],
  moutarde: ['gluten'],
  ketchup: ['gluten'],
  sarrasin: ['gluten'],
  'pate-curry-jaune': ['gluten'],
  'pate-curry-korma': ['gluten'],
  'pate-curry-massaman': ['gluten'],
  'pate-curry-rouge': ['gluten'],
  'pate-curry-vert': ['gluten'],
  'pate-tikka-masala': ['gluten', 'fruits-a-coque'],
  'jambon-blanc': CHARCUTERIE,
  'jambon-cru': CHARCUTERIE,
  lardons: CHARCUTERIE,
  bacon: CHARCUTERIE,
  chorizo: CHARCUTERIE,
  guanciale: CHARCUTERIE,
  saucisse: CHARCUTERIE,
  'saucisse-fumee': CHARCUTERIE,
  chipolata: CHARCUTERIE,
  'petit-sale': CHARCUTERIE,
  'boudin-noir': CHARCUTERIE,
  'dinde-jambon': CHARCUTERIE,
  'boeuf-seche': CHARCUTERIE,
  rosette: CHARCUTERIE,
  'dinde-fumee': CHARCUTERIE,
  'saucisse-volaille': CHARCUTERIE,
  'merguez-boeuf': CHARCUTERIE,
};

/** Allergènes d'un ingrédient, doutes compris (Set) ; « viande » et « alcool » compris. null si la fiche est inconnue. */
export function allergenesEtDoutes(key, ingredient) {
  if (!ingredient) return null;
  const out = new Set(arr(ingredient.allergens).map((a) => String(a).toLowerCase()));
  if (ingredient.aisle === 'viandes-poissons') out.add('viande');
  for (const a of arr(DOUTES_REGIME[key])) out.add(a);
  for (const [a, cles] of Object.entries(DERIVES_ALLERGENE)) if (cles.includes(key)) out.add(a);
  return out;
}

// Laitages sans lactose : permis au régime « sans lactose », jamais à une allergie au lait (la fiche garde « lait »).
// Même liste dans scripts/menus-gen/regimes.js.
export const LAIT_SANS_LACTOSE = new Set(['lait-sans-lactose', 'creme-sans-lactose']);

/** L'ingrédient respecte-t-il ce régime sans le moindre doute ? (même exigence que les étiquettes) */
export function respecteRegime(regime, key, ingredient) {
  const interdits = DIET_ALLERGENS[regime];
  const a = interdits ? allergenesEtDoutes(key, ingredient) : null;
  if (!a) return false;
  if (regime === 'sans-lactose' && LAIT_SANS_LACTOSE.has(key)) return true;
  // vegan : l'alcool peut être collé au poisson ou à la gélatine
  return (
    !interdits.some((x) => a.has(x)) &&
    !(regime === 'vegan' && a.has('alcool') && !ALCOOL_DE_CUISINE.has(key))
  );
}

/** Ce que le profil interdit : { allergens:[clés de ALLERGEN_WORDS], keys:[ingrédients écartés], any } */
export function restrictionsOf(profile) {
  const p = normalizeProfile(profile);
  const allergens = new Set();
  const keys = [];
  for (const x of p.excludedIngredients) {
    if (ALLERGEN_WORDS[x]) allergens.add(x);
    else keys.push(x);
    if (ALIMENT_ALLERGENE[x]) allergens.add(ALIMENT_ALLERGENE[x]); // filet de porc exclu : tout le porc
  }
  for (const d of p.diets) for (const a of arr(DIET_ALLERGENS[d])) allergens.add(a);
  // casher possible (casher.js) : porc, crustacés, bêtes et poissons interdits ; viande avec un laitage dans recipeWarnings
  const casher = p.diets.includes('casher-possible');
  if (casher) {
    for (const a of ['porc', 'crustaces']) allergens.add(a);
    keys.push('lapin', 'anguille', 'lotte', 'gelatine');
  }
  return {
    casher,
    allergens: [...allergens],
    keys,
    any: p.diets.length > 0 || p.excludedIngredients.length > 0,
  };
}

function motsDe(texteNorm) {
  const set = new Set();
  for (const m of texteNorm.split(' ')) {
    if (!m) continue;
    set.add(m);
    set.add(m.replace(/(es|s|x)$/, ''));
    set.add(m.replace(/[sx]$/, ''));
  }
  return set;
}

// Jambon de dinde, saucisses de volaille : de la viande, mais pas de porc (même règle que FAUX_PORC de scripts/menus-gen/regimes.js), dans les
// langues où son nom contient un mot du porc. Lu sur le texte brut : « turkey, ham » reste de la dinde ET du jambon.
const JAMBON_DE_DINDE =
  /(jambon de dinde|saucisses? de volaille|turkey[ -]ham|poultry sausages?|jamón de pavo|prosciutto di tacchino|ветчин(?:[аыуе]|ой) из индейки)(?![a-z])|火鸡火腿|ターキーハム|七面鳥の?ハム|แฮมไก่งวง/gi;

/** Allergènes de `wanted` évoqués par ce texte : [clé]. */
export function findAllergens(text, wanted) {
  const nt = norm(text);
  if (!nt) return [];
  const sansDinde = String(text).replace(JAMBON_DE_DINDE, ' ');
  const dinde = sansDinde !== String(text);
  const lire = (n) => ({ n, mots: motsDe(n), cadre: ` ${n} ` });
  const complet = lire(nt);
  const horsDinde = dinde ? lire(norm(sansDinde)) : complet;
  const out = [];
  for (const a of arr(wanted)) {
    const l = ALLERGEN_WORDS[a];
    if (!l) continue;
    const { n, mots, cadre } = a === 'porc' ? horsDinde : complet;
    let hit = dinde && a === 'viande';
    for (const m of mots)
      if (l.words.has(m)) {
        hit = true;
        break;
      }
    if (!hit) hit = l.parts.some((p) => (p.includes(' ') ? cadre.includes(` ${p} `) : n.includes(p)));
    if (hit) out.push(a);
  }
  return out;
}

// Noms qui contiennent un mot d'alcool sans en être (vinaigre de vin ou de cidre, ginger beer).
const FAUX_ALCOOL = /(^|[\s-])(vinaigre|vinegar|ginger)([\s-]|$)/;

/** La recette contient-elle un ingrédient alcoolisé (clé d'ingrédient, ou nom saisi pour une recette perso) ? */
export function recipeHasAlcohol(recipe) {
  try {
    if (!estObjet(recipe)) return false;
    return arr(recipe.ingredients).some((i) => {
      if (!estObjet(i)) return false;
      const brut = typeof i.key === 'string' && i.key ? i.key : typeof i.name === 'string' ? i.name : '';
      const n = norm(brut.replace(/-/g, ' '));
      if (!n || FAUX_ALCOOL.test(n)) return false;
      return findAllergens(n, ['alcool']).length > 0;
    });
  } catch {
    return false;
  }
}

/**
 * Avertissement pour une recette personnelle, null si la recette n'en est pas une ou si le profil
 * n'a aucune restriction. -> { allergens:[clés], ingredients:[noms écartés retrouvés], found:bool }
 * found = false : rien de repéré, mais rien n'est vérifié non plus.
 */
export function recipeWarnings({ recipe, profile, ingredients, texts } = {}) {
  try {
    if (!estObjet(recipe) || !recipe.custom) return null;
    const r = restrictionsOf(profile);
    if (!r.any) return null;
    const nomDe = (key) => {
      try {
        return texts && texts.ingredientName ? texts.ingredientName(key) : '';
      } catch {
        return '';
      }
    };
    const lignes = arr(recipe.ingredients).filter(estObjet);
    const noms = lignes.map((i) => i.name || nomDe(i.key)).filter(Boolean);
    const texte = [recipe.title, ...noms, ...arr(recipe.steps)].join(' . ');
    const trouves = new Set(findAllergens(texte, r.allergens));
    for (const i of lignes) {
      const fiche = estObjet(ingredients) ? ingredients[i.key] : null;
      for (const a of arr(fiche && fiche.allergens)) if (r.allergens.includes(a)) trouves.add(a);
      // derives douteux (table unique, comme l'eligibilite des plans)
      for (const a of r.allergens) if (arr(DERIVES_ALLERGENE[a]).includes(i.key)) trouves.add(a);
    }
    if (r.casher) {
      const melange = findAllergens(texte, ['viande', 'lait']);
      if (melange.length === 2) for (const a of melange) trouves.add(a);
    }
    const nt = norm(texte);
    const ecartes = [];
    for (const key of r.keys) {
      const derives = arr(DERIVES_ALIMENT[key]);
      const direct = lignes.some((i) => i.key === key || derives.includes(i.key));
      const n = norm(nomDe(key));
      if (direct || (n.length >= 3 && ` ${nt} `.includes(` ${n} `))) ecartes.push(nomDe(key) || key);
    }
    const allergens = [...trouves];
    return { allergens, ingredients: ecartes, found: allergens.length + ecartes.length > 0 };
  } catch {
    return { allergens: [], ingredients: [], found: false };
  }
}
