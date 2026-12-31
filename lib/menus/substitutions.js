// Équivalences courantes d'ingrédients (fiche recette, bouton « Remplacer »). Table statique, une ligne par
// ingrédient : ses remplaçants, du plus courant au moins courant, « clé:ratio » (ratio 1 quand il est absent).
// La quantité est multipliée par le ratio : à la pièce entre deux ingrédients vendus à la pièce, en poids sinon
// (poids d'une pièce : unitWeight de la fiche). Seulement de vraies équivalences de cuisine ; un ingrédient sans
// équivalent sensé (levain de kéfir, présure, encre de seiche...) n'a pas de ligne. Les noms viennent du catalogue
// d'ingrédients traduit (texts.ingredientName), dans les 13 langues. Fonctions pures, jamais de levée.
import { estObjet, arr } from './util';
import { formatQty } from './scaling';
import { allergenesEtDoutes, respecteRegime } from './allergens';

const TABLE = {
  // crèmerie et boissons végétales
  'creme-fraiche': 'yaourt-grec fromage-blanc creme-soja creme-sans-lactose',
  creme: 'yaourt-grec lait-coco creme-soja creme-avoine creme-sans-lactose',
  'lait-coco': 'creme creme-soja creme-avoine',
  'creme-soja': 'creme-avoine lait-coco creme',
  'creme-avoine': 'creme-soja lait-coco creme',
  'creme-sans-lactose': 'creme creme-soja lait-coco',
  chantilly: 'creme lait-coco',
  yaourt: 'skyr yaourt-soja fromage-blanc yaourt-grec',
  'yaourt-grec': 'skyr yaourt-soja fromage-blanc',
  'yaourt-soja': 'yaourt skyr',
  'fromage-blanc': 'yaourt-grec skyr yaourt-soja',
  skyr: 'yaourt-grec fromage-blanc yaourt-soja',
  kefir: 'yaourt yaourt-soja',
  kashk: 'yaourt-grec creme-fraiche',
  mascarpone: 'ricotta cream-cheese creme-fraiche',
  ricotta: 'fromage-blanc fromage-grains tofu',
  'fromage-grains': 'ricotta fromage-blanc tofu',
  'cream-cheese': 'fromage-blanc chevre-frais ricotta',
  'chevre-frais': 'cream-cheese ricotta feta',
  chevre: 'chevre-frais camembert feta',
  lait: 'boisson-avoine boisson-soja lait-amande lait-sans-lactose boisson-riz',
  'lait-sans-lactose': 'lait boisson-soja boisson-avoine',
  'lait-chevre': 'lait boisson-soja boisson-avoine',
  'lait-en-poudre': 'lait:8 boisson-soja:8',
  'lait-concentre-sucre': 'dulce-de-leche',
  'boisson-soja': 'boisson-avoine lait-amande boisson-riz lait',
  'boisson-avoine': 'boisson-riz boisson-soja lait-amande lait',
  'boisson-riz': 'boisson-avoine boisson-soja lait-amande lait',
  'lait-amande': 'boisson-avoine boisson-riz boisson-soja lait',
  'fromage-rape': 'emmental gruyere comte fromage-vegetal',
  'fromage-vegetal': 'fromage-rape emmental mozzarella',
  mozzarella: 'burrata provolone fromage-vegetal',
  burrata: 'mozzarella ricotta',
  feta: 'chevre-frais tofu ricotta',
  parmesan: 'pecorino comte levure-nutritionnelle:0.5',
  pecorino: 'parmesan comte levure-nutritionnelle:0.5',
  'levure-nutritionnelle': 'parmesan:2 pecorino:2',
  gruyere: 'emmental comte fromage-vegetal',
  emmental: 'comte gruyere fromage-vegetal',
  comte: 'gruyere emmental fromage-vegetal',
  cheddar: 'emmental comte fromage-vegetal',
  provolone: 'mozzarella cheddar fromage-vegetal',
  brie: 'camembert reblochon',
  camembert: 'brie reblochon',
  gorgonzola: 'roquefort:0.8 chevre-frais',
  roquefort: 'gorgonzola feta',
  halloumi: 'paneer feta tofu',
  paneer: 'halloumi tofu ricotta',
  'fromage-raclette': 'reblochon comte emmental fromage-vegetal',
  reblochon: 'fromage-raclette camembert brie',
  'mont-dor': 'camembert reblochon',
  maroilles: 'reblochon camembert',
  'tomme-fraiche': 'mozzarella emmental',
  tofu: 'tempeh seitan paneer pois-chiches',
  'tofu-fume': 'tofu tempeh seitan',
  tempeh: 'tofu seitan pois-chiches',
  seitan: 'tofu tempeh',
  'saucisse-vegetale': 'tofu-fume tempeh saucisse-volaille',
  oeuf: 'banane compote-pommes chia:0.2 tofu',
  kimchi: 'choucroute chou-chinois',
  // pâtes à tarte et feuilles
  'pate-feuilletee': 'pate-brisee feuille-brick:8',
  'pate-levee-feuilletee': 'pate-feuilletee',
  'pate-brisee': 'pate-feuilletee pate-sablee',
  'pate-sablee': 'pate-brisee speculoos',
  'pate-pizza': 'pain-pita:4 tortilla:4',
  'feuille-brick': 'galette-riz pate-feuilletee:0.12',
  'feuilles-wonton': 'galette-riz feuille-brick',
  'pate-kadaif': 'feuille-brick',
  // matières grasses
  beurre: 'huile-olive:0.8 huile-tournesol:0.8 margarine-vegetale compote-pommes:0.75',
  'beurre-demi-sel': 'beurre margarine-vegetale huile-olive:0.8',
  'margarine-vegetale': 'beurre huile-tournesol:0.8 huile-olive:0.8',
  'huile-tournesol': 'huile-olive margarine-vegetale:1.2 beurre:1.2',
  'huile-olive': 'huile-tournesol beurre:1.2',
  'huile-sesame': 'huile-tournesol huile-olive',
  'huile-argan': 'huile-olive huile-sesame',
  'huile-palme': 'huile-tournesol',
  saindoux: 'beurre graisse-canard margarine-vegetale huile-tournesol:0.8',
  'graisse-canard': 'huile-olive:0.8 beurre saindoux',
  // volaille
  'poulet-filet': 'dinde-escalope tofu seitan pois-chiches cuisse-poulet:1.4',
  'cuisse-poulet': 'poulet-filet:0.7 dinde-escalope:0.7 tofu:0.7',
  'ailes-poulet': 'cuisse-poulet chou-fleur',
  'poulet-entier': 'cuisse-poulet:0.9 pintade',
  pintade: 'poulet-entier cuisse-poulet:0.9',
  chapon: 'poulet-entier pintade dinde-entiere',
  'dinde-entiere': 'chapon poulet-entier',
  'dinde-escalope': 'poulet-filet escalope-veau tofu seitan',
  oie: 'canard-entier chapon',
  'canard-entier': 'cuisse-canard:0.8 poulet-entier',
  'cuisse-canard': 'cuisse-poulet magret-canard:0.7',
  'magret-canard': 'cuisse-canard:1.4 poulet-filet boeuf-rumsteck',
  caille: 'cuisse-poulet pintade',
  lapin: 'cuisse-poulet poulet-filet:0.7 veau:0.7',
  'gesier-confit': 'cuisse-canard foie-volaille champignon',
  'foie-volaille': 'foie-veau',
  'foie-veau': 'foie-volaille rognons-veau',
  'rognons-veau': 'foie-veau',
  'foie-gras-cru': 'foie-gras-cuit',
  'foie-gras-cuit': 'foie-gras-cru pate-campagne',
  'dinde-jambon': 'jambon-blanc dinde-fumee tofu-fume',
  'dinde-fumee': 'lardons tofu-fume dinde-jambon',
  'merguez-boeuf': 'merguez saucisse-volaille boeuf-hache saucisse-vegetale',
  'couenne-porc': 'poitrine-porc lardons',
  'saucisse-volaille': 'merguez-boeuf merguez chipolata saucisse-vegetale',
  // bœuf, veau, agneau, gibier
  'boeuf-hache': 'tofu proteines-soja-texturees:0.35 lentilles:0.4 dinde-escalope porc-hache',
  'proteines-soja-texturees': 'lentilles boeuf-hache:3 tofu:2',
  'boeuf-paleron': 'joue-boeuf veau porc-echine seitan',
  'boeuf-rumsteck': 'boeuf-bavette entrecote poulet-filet seitan',
  'boeuf-bavette': 'boeuf-rumsteck entrecote seitan',
  entrecote: 'boeuf-rumsteck boeuf-bavette cote-boeuf:1.3',
  'cote-boeuf': 'entrecote:0.75 boeuf-rumsteck:0.75',
  'filet-boeuf': 'boeuf-rumsteck entrecote magret-canard',
  'joue-boeuf': 'boeuf-paleron queue-boeuf:1.6 joue-porc',
  'queue-boeuf': 'boeuf-paleron:0.6 joue-boeuf:0.6',
  'plat-cotes-boeuf': 'boeuf-paleron:0.7 queue-boeuf',
  'langue-boeuf': 'joue-boeuf boeuf-paleron',
  'boeuf-seche': 'jambon-cru pastrami',
  pastrami: 'boeuf-seche:0.7 dinde-jambon jambon-blanc',
  khlii: 'boeuf-seche',
  veau: 'dinde-escalope poulet-filet porc-filet boeuf-paleron',
  'escalope-veau': 'dinde-escalope poulet-filet porc-filet',
  'tete-veau': 'langue-boeuf',
  'os-veau': 'queue-boeuf os-moelle',
  'os-moelle': 'os-veau',
  agneau: 'gigot-agneau:1.2 boeuf-paleron veau',
  'gigot-agneau': 'agneau:0.8 boeuf-paleron:0.8',
  'cotelette-agneau': 'gigot-agneau cotes-porc',
  merguez: 'saucisse-volaille chipolata saucisse-vegetale',
  chevreuil: 'boeuf-paleron sanglier agneau',
  sanglier: 'boeuf-paleron chevreuil porc-echine',
  'cuisse-grenouille': 'poulet-filet:0.6',
  // porc et charcuterie
  'porc-filet': 'veau dinde-escalope poulet-filet seitan',
  'porc-echine': 'boeuf-paleron veau cuisse-poulet:1.3',
  'porc-hache': 'boeuf-hache dinde-escalope tofu proteines-soja-texturees:0.35',
  'cotes-porc': 'escalope-veau:0.8 dinde-escalope:0.8 cotelette-agneau',
  'poitrine-porc': 'porc-echine dinde-fumee tofu-fume',
  'travers-porc': 'ailes-poulet porc-echine:0.7 plat-cotes-boeuf',
  'jarret-porc': 'petit-sale:0.7 queue-boeuf',
  'joue-porc': 'joue-boeuf porc-echine',
  'pied-porc': 'os-veau',
  'petit-sale': 'dinde-fumee lardons tofu-fume',
  'jambon-a-cuire': 'porc-echine:0.9 dinde-entiere',
  lardons: 'bacon dinde-fumee tofu-fume champignon',
  bacon: 'lardons dinde-fumee boeuf-seche tofu-fume',
  guanciale: 'lardons dinde-fumee tofu-fume',
  'jambon-blanc': 'dinde-jambon jambon-cru tofu-fume',
  'jambon-cru': 'boeuf-seche jambon-blanc saumon-fume',
  rosette: 'boeuf-seche jambon-cru',
  chorizo: 'merguez saucisse-fumee tofu-fume',
  saucisse: 'saucisse-volaille merguez saucisse-vegetale chipolata',
  'saucisse-fumee': 'saucisse-volaille dinde-fumee saucisse-vegetale tofu-fume',
  chipolata: 'saucisse-volaille merguez saucisse-vegetale',
  cotechino: 'saucisse-fumee saucisse-volaille',
  andouillette: 'saucisse saucisse-volaille saucisse-vegetale',
  'boudin-noir': 'boudin-blanc chipolata saucisse-vegetale',
  'boudin-blanc': 'saucisse-volaille poulet-filet saucisse-vegetale',
  'pate-campagne': 'jambon-blanc dinde-jambon',
  'boyau-porc': 'boyau-mouton',
  'boyau-mouton': 'boyau-porc',
  // poissons et fruits de mer
  saumon: 'truite cabillaud tofu',
  truite: 'saumon filet-bar',
  'saumon-fume': 'haddock hareng-fume tofu-fume',
  haddock: 'saumon-fume hareng-fume cabillaud',
  cabillaud: 'colin lieu-noir merlu tofu',
  colin: 'cabillaud lieu-noir merlu tofu',
  'lieu-noir': 'colin cabillaud merlu',
  merlu: 'colin cabillaud lieu-noir',
  'morue-salee': 'cabillaud:1.2 haddock',
  sole: 'colin filet-bar',
  'filet-bar': 'dorade truite cabillaud',
  dorade: 'filet-bar rouget',
  rouget: 'filet-bar dorade',
  lotte: 'cabillaud gambas merlu',
  'aile-raie': 'cabillaud:0.7 colin:0.7',
  'steak-thon': 'saumon maquereau tofu',
  'thon-conserve': 'sardine poulet-filet pois-chiches',
  sardine: 'thon-conserve maquereau',
  'sardine-fraiche': 'maquereau truite',
  maquereau: 'sardine-fraiche saumon truite',
  anchois: 'sardine capres olives',
  'hareng-marine': 'hareng-fume sardine',
  'hareng-fume': 'hareng-marine haddock saumon-fume',
  carpe: 'truite cabillaud',
  anguille: 'maquereau saumon',
  'oeufs-saumon': 'saumon-fume oeufs-cabillaud',
  'oeufs-cabillaud': 'oeufs-saumon',
  crevette: 'gambas poulet-filet tofu',
  gambas: 'crevette langoustine lotte',
  langoustine: 'gambas crevette',
  homard: 'langouste gambas:0.5',
  langouste: 'homard gambas:0.5',
  crabe: 'crevette thon-conserve',
  'saint-jacques': 'gambas lotte',
  calamar: 'poulpe crevette',
  poulpe: 'calamar',
  moule: 'palourde',
  palourde: 'moule',
  huitre: 'moule:1.5 palourde:1.5',
  bulot: 'escargots moule',
  escargots: 'bulot champignon',
  // légumes
  oignon: 'oignon-rouge echalote poireau',
  'oignon-rouge': 'oignon echalote oignon-nouveau',
  'oignon-nouveau': 'ciboulette:0.5 echalote poireau',
  'oignon-vinaigre': 'cornichon oignon-rouge',
  echalote: 'oignon:0.5 oignon-rouge oignon-nouveau',
  ail: 'echalote:3 ciboulette:2',
  poireau: 'oignon oignon-nouveau fenouil',
  carotte: 'panais patate-douce potimarron',
  'pomme-de-terre': 'patate-douce topinambour celeri-rave panais',
  'patate-douce': 'pomme-de-terre potimarron carotte',
  courgette: 'aubergine christophine courge',
  aubergine: 'courgette champignon',
  poivron: 'courgette tomate pimientos-padron',
  'pimientos-padron': 'poivron',
  tomate: 'tomate-concassee tomate-cerise poivron',
  'tomate-cerise': 'tomate',
  'tomate-verte': 'tomate',
  'tomate-concassee': 'tomate:1.2 coulis-tomate',
  'coulis-tomate': 'tomate-concassee tomate:1.3 concentre-tomate:0.25',
  'concentre-tomate': 'coulis-tomate:4 tomate-sechee',
  'tomate-sechee': 'tomate-cerise:3 olives',
  concombre: 'courgette cornichon-frais radis',
  'cornichon-frais': 'concombre',
  champignon: 'shiitake girolle courgette aubergine',
  shiitake: 'champignon cepe',
  cepe: 'girolle champignon shiitake',
  girolle: 'cepe champignon shiitake',
  'champignon-noir': 'shiitake:5 champignon:5',
  epinard: 'chou-kale blette epinard-surgele',
  'epinard-surgele': 'epinard blette',
  blette: 'epinard pak-choi chou-kale',
  'chou-kale': 'epinard blette chou-vert',
  oseille: 'epinard',
  salade: 'roquette epinard endive',
  roquette: 'salade cresson epinard',
  cresson: 'roquette epinard',
  endive: 'salade fenouil',
  brocoli: 'chou-fleur haricot-vert',
  'chou-fleur': 'brocoli',
  chou: 'chou-vert chou-chinois chou-rouge',
  'chou-vert': 'chou chou-kale',
  'chou-rouge': 'chou',
  'chou-bruxelles': 'brocoli chou-vert',
  'chou-chinois': 'pak-choi chou',
  'pak-choi': 'chou-chinois blette epinard',
  choucroute: 'chou kimchi',
  'haricot-vert': 'asperge-verte petits-pois brocoli',
  'petits-pois': 'feves haricot-vert',
  'asperge-verte': 'haricot-vert brocoli',
  courge: 'potimarron potiron patate-douce',
  potimarron: 'potiron courge patate-douce',
  potiron: 'potimarron courge patate-douce',
  betterave: 'carotte radis',
  radis: 'navet concombre',
  navet: 'rutabaga panais radis',
  rutabaga: 'navet panais',
  panais: 'carotte celeri-rave navet',
  'celeri-rave': 'panais navet pomme-de-terre',
  'celeri-branche': 'fenouil celeri-rave',
  fenouil: 'celeri-branche poireau',
  topinambour: 'coeur-artichaut pomme-de-terre',
  salsifis: 'panais topinambour',
  artichaut: 'coeur-artichaut',
  'coeur-artichaut': 'artichaut champignon asperge-verte',
  chouchou: 'christophine courgette',
  christophine: 'chouchou courgette',
  gombo: 'haricot-vert courgette',
  plantain: 'banane patate-douce pomme-de-terre',
  manioc: 'igname patate-douce pomme-de-terre',
  igname: 'manioc taro patate-douce',
  taro: 'igname pomme-de-terre',
  'fruit-a-pain': 'plantain pomme-de-terre',
  mais: 'petits-pois epi-mais',
  'epi-mais': 'mais',
  'papaye-verte': 'carotte:0.6 courgette:0.8',
  'racine-lotus': 'topinambour chataigne-eau',
  'chataigne-eau': 'racine-lotus pousses-bambou',
  'pousses-bambou': 'chataigne-eau asperge-verte',
  'germes-soja': 'chou-chinois',
  nopal: 'haricot-vert poivron',
  'jacquier-vert': 'champignon coeur-artichaut',
  avocat: 'petits-pois',
  'poelee-legumes': 'courgette haricot-vert',
  'feuilles-vigne': 'blette chou-vert',
  chataigne: 'patate-douce pomme-de-terre',
  nori: 'galette-riz',
  wakame: 'kombu:0.5 nori',
  kombu: 'wakame dashi',
  // herbes et épices
  persil: 'coriandre ciboulette',
  coriandre: 'persil menthe basilic',
  basilic: 'persil menthe',
  menthe: 'basilic coriandre',
  ciboulette: 'oignon-nouveau persil',
  aneth: 'estragon-frais ciboulette',
  estragon: 'estragon-frais:3 herbes',
  'estragon-frais': 'aneth estragon:0.33',
  thym: 'thym-frais:3 origan herbes',
  'thym-frais': 'thym:0.33 romarin',
  romarin: 'thym-frais thym:0.33',
  sauge: 'romarin thym-frais',
  laurier: 'thym:5',
  origan: 'thym herbes',
  herbes: 'origan thym',
  citronnelle: 'citron-vert:0.5',
  gingembre: 'gingembre-poudre:0.25',
  'gingembre-poudre': 'gingembre:4',
  'piment-frais': 'piment:0.15 piment-espelette:0.3',
  piment: 'piment-espelette:2 gochugaru:2 paprika:2',
  'piment-espelette': 'piment:0.5 paprika',
  gochugaru: 'piment-espelette piment:0.5',
  'piments-sees': 'piment-espelette:0.5 paprika:0.5',
  harissa: 'piment:0.3 gochujang',
  gochujang: 'harissa:0.5 pate-miso',
  'pate-aji-amarillo': 'harissa:0.4',
  paprika: 'piment-espelette',
  cumin: 'carvi ras-el-hanout',
  carvi: 'cumin graines-fenouil',
  curry: 'garam-masala poudre-colombo curcuma',
  'poudre-colombo': 'curry',
  'garam-masala': 'curry ras-el-hanout',
  'ras-el-hanout': 'garam-masala curry',
  berbere: 'ras-el-hanout',
  curcuma: 'curry',
  safran: 'curcuma:3',
  cannelle: 'piment-jamaique:0.5 muscade:0.5',
  muscade: 'piment-jamaique cannelle',
  'piment-jamaique': 'cannelle clou-girofle:0.5',
  'clou-girofle': 'piment-jamaique:1.5',
  badiane: 'anis-vert graines-fenouil',
  'anis-vert': 'graines-fenouil badiane',
  'graines-fenouil': 'anis-vert carvi',
  'cinq-epices': 'badiane garam-masala',
  cardamome: 'cannelle garam-masala',
  poivre: 'poivre-sichuan',
  'poivre-sichuan': 'poivre',
  sumac: 'zaatar',
  zaatar: 'origan sumac',
  fenugrec: 'curry',
  'graines-coriandre': 'cumin',
  'graines-moutarde': 'moutarde:3',
  'citron-confit': 'citron',
  'epine-vinette': 'canneberge-sechee',
  'baies-genievre': 'romarin',
  'poudre-mloukhia': 'epinard:5',
  vanille: 'sucre-vanille:1.5 gousse-vanille:0.4',
  'gousse-vanille': 'sucre-vanille:3.5 vanille:2.5',
  'sucre-vanille': 'sucre vanille:0.7',
  'extrait-pandan': 'vanille',
  'eau-fleur-oranger': 'eau-rose vanille:0.5',
  'eau-rose': 'eau-fleur-oranger',
  // fruits
  citron: 'citron-vert vinaigre:0.3',
  'citron-vert': 'citron:0.6 vinaigre:0.4',
  pamplemousse: 'orange clementine',
  orange: 'clementine pamplemousse',
  clementine: 'orange',
  pomme: 'poire coing',
  poire: 'pomme coing',
  coing: 'pomme poire',
  'compote-pommes': 'banane',
  banane: 'compote-pommes poire',
  fraise: 'framboise myrtille',
  framboise: 'framboise-surgelee fraise mure',
  'framboise-surgelee': 'framboise fraise',
  myrtille: 'mure framboise',
  mure: 'myrtille framboise',
  groseille: 'framboise canneberge',
  canneberge: 'airelles groseille',
  airelles: 'canneberge groseille',
  cerise: 'framboise prune',
  mangue: 'peche:1.6 ananas:0.3',
  peche: 'nectarine abricot',
  nectarine: 'peche abricot',
  abricot: 'nectarine peche mirabelle',
  mirabelle: 'prune abricot',
  prune: 'mirabelle abricot',
  raisin: 'figue pomme',
  figue: 'poire abricot',
  ananas: 'mangue:3 pomme',
  kiwi: 'fraise raisin',
  melon: 'pasteque mangue:2',
  pasteque: 'melon',
  litchi: 'raisin',
  kaki: 'mangue:0.7 abricot',
  grenade: 'groseille:0.5 framboise:0.5',
  'fruit-passion': 'mangue:0.2 ananas:0.05',
  rhubarbe: 'pomme groseille',
  'pulpe-acai': 'myrtille mure',
  'raisins-secs': 'canneberge-sechee abricot-sec datte',
  'canneberge-sechee': 'raisins-secs epine-vinette',
  'abricot-sec': 'raisins-secs pruneau',
  pruneau: 'abricot-sec raisins-secs datte',
  datte: 'pruneau raisins-secs',
  'fruits-confits': 'raisins-secs abricot-sec',
  'noix-coco-rapee': 'amande-poudre',
  // féculents, farines et pains
  riz: 'quinoa riz-basmati boulgour chou-fleur:2',
  'riz-basmati': 'riz quinoa boulgour',
  'riz-arborio': 'riz orge-perle',
  'riz-gluant': 'riz',
  'riz-aplati': 'flocons-avoine',
  'riz-souffle': 'cereales',
  pates: 'pates-sans-gluten nouilles-riz riz',
  'pates-sans-gluten': 'pates nouilles-riz',
  'pates-lasagne': 'aubergine:2 courgette:2 pates',
  crozets: 'pates gnocchi',
  gnocchi: 'pomme-de-terre pates:0.6',
  tteok: 'gnocchi nouilles-riz:0.6',
  nouilles: 'nouilles-riz pates soba',
  'nouilles-riz': 'vermicelles-mungo nouilles pates-sans-gluten',
  udon: 'nouilles soba nouilles-riz',
  soba: 'udon nouilles nouilles-riz',
  dangmyeon: 'vermicelles-mungo nouilles-riz',
  'vermicelles-mungo': 'nouilles-riz dangmyeon',
  semoule: 'quinoa boulgour polenta',
  boulgour: 'semoule quinoa riz',
  quinoa: 'riz boulgour mil',
  mil: 'quinoa fonio riz',
  fonio: 'quinoa semoule mil',
  frik: 'boulgour orge-perle quinoa',
  'orge-perle': 'ble-grains riz-arborio quinoa',
  'ble-grains': 'orge-perle riz',
  moghrabieh: 'semoule pates',
  attieke: 'semoule fonio',
  polenta: 'semoule quinoa',
  farine: 'farine-epeautre farine-riz farine-sans-gluten farine-complete',
  'farine-complete': 'farine farine-epeautre farine-sans-gluten',
  'farine-epeautre': 'farine farine-complete farine-sans-gluten',
  'farine-seigle': 'farine-complete sarrasin farine-sans-gluten',
  sarrasin: 'farine-complete farine-riz',
  'farine-sans-gluten': 'farine-riz farine',
  'farine-riz': 'farine-sans-gluten maizena:0.5 farine',
  'farine-riz-gluant': 'fecule-tapioca',
  'farine-pois-chiches': 'farine-riz farine',
  'farine-teff': 'sarrasin farine-complete',
  'farine-manioc': 'polenta chapelure',
  'farine-mais-precuite': 'masa-harina polenta',
  'masa-harina': 'farine-mais-precuite',
  maizena: 'farine:2 fecule-tapioca farine-riz',
  'fecule-tapioca': 'maizena',
  chapelure: 'flocons-avoine chapelure-sans-gluten amande-poudre biscotte',
  'chapelure-sans-gluten': 'amande-poudre polenta chapelure',
  'flocons-avoine': 'riz-aplati cereales',
  cereales: 'flocons-avoine riz-souffle',
  baguette: 'pain-campagne:6 pain-pita:4 pain-sans-gluten:8',
  'pain-campagne': 'pain-seigle baguette:0.16 pain-sans-gluten',
  'pain-seigle': 'pain-campagne pain-sans-gluten',
  'pain-sans-gluten': 'pain-mie pain-campagne',
  'pain-mie': 'pain-campagne pain-sans-gluten',
  'pain-burger': 'pain-hot-dog bagel pain-sans-gluten:2',
  'pain-hot-dog': 'pain-burger pain-sans-gluten:2',
  'pain-pita': 'tortilla pain-sans-gluten:2',
  bagel: 'pain-burger pain-sans-gluten:2',
  tortilla: 'tortilla-mais:2 pain-pita galette-riz',
  'tortilla-mais': 'tortilla:0.5 galette-riz',
  'galette-riz': 'feuille-brick tortilla',
  biscotte: 'pain-azyme:0.3 pain-sans-gluten:0.5',
  'pain-azyme': 'biscotte:3',
  brioche: 'pain-mie croissant',
  croissant: 'brioche',
  'pain-epices': 'speculoos brioche',
  speculoos: 'pain-epices biscuits-cuiller',
  'biscuits-cuiller': 'brioche speculoos',
  // légumes secs et graines (secs contre conserve : poids cuits comparables)
  lentilles: 'lentilles-corail pois-casses pois-chiches:2.2',
  'lentilles-corail': 'lentilles pois-casses',
  'pois-casses': 'lentilles-corail lentilles',
  'pois-chiches': 'haricots-blancs lentilles:0.45',
  'haricots-rouges': 'haricots-noirs:0.45 pois-chiches',
  'haricots-noirs': 'haricots-rouges:2.2 haricot-azuki',
  'haricots-blancs': 'flageolets pois-chiches',
  flageolets: 'haricots-blancs feves',
  feves: 'petits-pois flageolets',
  niebe: 'haricots-noirs haricots-blancs:2.2',
  'pois-angole': 'haricots-rouges pois-chiches',
  'haricots-mungo': 'lentilles-corail urad-dal',
  'urad-dal': 'haricots-mungo lentilles-corail',
  'haricot-azuki': 'haricots-noirs haricots-rouges:2.2',
  'soja-noir': 'haricots-noirs haricot-azuki',
  natto: 'tempeh',
  kinako: 'amande-poudre',
  'mais-hominy': 'mais pois-chiches',
  'pate-miso': 'doenjang sauce-soja',
  doenjang: 'pate-miso',
  chia: 'graines-lin graines-basilic',
  'graines-lin': 'chia',
  'graines-basilic': 'chia',
  psyllium: 'chia:2 graines-lin:2',
  sesame: 'graines-pavot graines-tournesol',
  'graines-pavot': 'sesame',
  'graines-tournesol': 'graines-courge sesame',
  'graines-courge': 'graines-tournesol pignons-de-pin',
  // fruits à coque
  noix: 'noix-pecan noisette graines-tournesol',
  'noix-pecan': 'noix noisette',
  noisette: 'amande noix graines-tournesol',
  amande: 'noisette noix-de-cajou graines-courge',
  'amande-poudre': 'noisette noix-coco-rapee farine:0.7',
  'amande-effilee': 'amande pignons-de-pin graines-courge',
  pistache: 'amande noix-de-cajou graines-courge',
  'noix-de-cajou': 'amande cacahuete graines-tournesol',
  cacahuete: 'noix-de-cajou amande graines-tournesol',
  'pignons-de-pin': 'noix-de-cajou amande-effilee graines-tournesol',
  'beurre-cacahuete': 'tahini pate-a-tartiner',
  tahini: 'beurre-cacahuete yaourt-grec',
  'pralines-roses': 'amande noisette',
  'pate-amande': 'amande-poudre',
  // sucres et desserts
  sucre: 'miel:0.75 sirop-erable:0.75 sucre-roux',
  'sucre-roux': 'sucre miel:0.75 sirop-erable:0.75',
  'sucre-glace': 'sucre',
  'sucre-perle': 'sucre-roux pepites-chocolat',
  miel: 'sirop-erable sucre:1.25 confiture',
  'sirop-erable': 'miel sucre:1.25',
  'sirop-glucose': 'miel sirop-erable',
  melasse: 'sirop-erable sucre-roux',
  'melasse-grenade': 'vinaigre-balsamique',
  caramel: 'dulce-de-leche sirop-erable',
  'dulce-de-leche': 'caramel lait-concentre-sucre',
  confiture: 'compote-pommes miel',
  'pate-goyave': 'confiture',
  'creme-marrons': 'pate-azuki pate-a-tartiner',
  'pate-azuki': 'creme-marrons',
  'pate-a-tartiner': 'beurre-cacahuete chocolat-noir',
  'chocolat-noir': 'pepites-chocolat cacao:0.4 chocolat-blanc',
  'pepites-chocolat': 'chocolat-noir raisins-secs',
  'chocolat-blanc': 'chocolat-noir',
  cacao: 'chocolat-noir:2.5',
  'glace-vanille': 'yaourt-grec skyr',
  gelatine: 'agar:0.17',
  agar: 'gelatine:6',
  levure: 'bicarbonate:0.3',
  bicarbonate: 'levure:3',
  'levure-boulangere': 'levain:20',
  levain: 'levure-boulangere:0.05',
  // sauces et condiments
  'sauce-soja': 'tamari nuoc-mam pate-miso',
  tamari: 'sauce-soja pate-miso',
  'kecap-manis': 'sauce-hoisin sauce-soja',
  'sauce-hoisin': 'kecap-manis sauce-barbecue',
  'sauce-huitre': 'sauce-hoisin sauce-soja',
  'nuoc-mam': 'sauce-soja tamari',
  'sauce-worcestershire': 'sauce-soja tamari',
  dashi: 'kombu bouillon-legumes',
  'fumet-poisson': 'dashi:0.01 bouillon-legumes:0.02',
  bouillon: 'bouillon-legumes pate-miso',
  'bouillon-legumes': 'bouillon pate-miso',
  moutarde: 'graines-moutarde:0.4 raifort',
  raifort: 'moutarde',
  ketchup: 'coulis-tomate concentre-tomate:0.5 sauce-barbecue',
  'sauce-barbecue': 'ketchup sauce-hoisin',
  mayonnaise: 'yaourt-grec fromage-blanc yaourt-soja',
  pesto: 'pesto-rosso basilic:0.4',
  'pesto-rosso': 'pesto tomate-sechee:0.6',
  olives: 'capres:0.5',
  capres: 'olives cornichon',
  cornichon: 'capres oignon-vinaigre',
  vinaigre: 'vinaigre-cidre citron vinaigre-balsamique',
  'vinaigre-cidre': 'vinaigre citron',
  'vinaigre-balsamique': 'vinaigre-cidre melasse-grenade',
  'vinaigre-noir': 'vinaigre-balsamique vinaigre-cidre',
  'pate-tamarin': 'tamarin citron-vert',
  tamarin: 'pate-tamarin citron-vert',
  'pate-curry-rouge': 'pate-curry-jaune pate-curry-vert curry:0.3',
  'pate-curry-vert': 'pate-curry-rouge pate-curry-jaune curry:0.3',
  'pate-curry-jaune': 'pate-curry-rouge curry:0.3',
  'pate-curry-massaman': 'pate-curry-rouge curry:0.3',
  'pate-curry-korma': 'pate-tikka-masala curry:0.3',
  'pate-tikka-masala': 'pate-curry-korma garam-masala:0.3',
  // boissons et alcools
  'vin-blanc': 'jus-raisin cidre vinaigre-cidre:0.3',
  'vin-rouge': 'jus-raisin vin-blanc',
  biere: 'eau-gazeuse cidre',
  cidre: 'jus-raisin vin-blanc',
  'vin-petillant': 'cidre eau-gazeuse',
  cognac: 'rhum whisky jus-orange',
  rhum: 'cognac jus-orange',
  whisky: 'cognac rhum',
  madere: 'porto marsala jus-raisin',
  marsala: 'madere porto jus-raisin',
  porto: 'madere marsala jus-raisin',
  mirin: 'jus-raisin vin-blanc',
  'vin-shaoxing': 'vin-blanc jus-raisin',
  vodka: 'gin eau-gazeuse',
  gin: 'vodka tonic',
  tequila: 'vodka rhum',
  cachaca: 'rhum',
  pisco: 'cachaca tequila',
  'bitter-rouge': 'vermouth-rouge',
  'vermouth-rouge': 'porto bitter-rouge',
  'liqueur-orange': 'jus-orange curacao-bleu',
  'curacao-bleu': 'liqueur-orange',
  'creme-cassis': 'sirop-grenadine',
  'liqueur-cafe': 'cafe:0.1',
  'liqueur-peche': 'liqueur-orange',
  'sirop-grenadine': 'sirop-sureau jus-canneberge',
  'sirop-sureau': 'sirop-grenadine',
  'sirop-orgeat': 'lait-amande sirop-erable',
  'jus-raisin': 'jus-canneberge jus-orange',
  'jus-orange': 'orange jus-canneberge',
  'jus-canneberge': 'jus-raisin jus-orange',
  'jus-tomate': 'coulis-tomate',
  'ginger-beer': 'tonic eau-gazeuse',
  tonic: 'eau-gazeuse ginger-beer',
  cola: 'eau-gazeuse ginger-beer',
  cafe: 'cafe-moulu:3',
  'cafe-moulu': 'cafe:0.3',
  'the-noir': 'the-vert rooibos',
  'the-vert': 'the-noir yerba-mate',
  rooibos: 'the-noir',
  'yerba-mate': 'the-vert',
  matcha: 'the-vert',
};

/** Toutes les équivalences, à plat : [{ de, par, ratio }]. */
export const SUBSTITUTIONS = Object.entries(TABLE).flatMap(([de, liste]) =>
  liste.split(' ').map((x) => {
    const [par, ratio] = x.split(':');
    return { de, par, ratio: ratio ? Number(ratio) : 1 };
  })
);

const PAR_CLE = new Map();
for (const x of SUBSTITUTIONS) {
  if (!PAR_CLE.has(x.de)) PAR_CLE.set(x.de, []);
  PAR_CLE.get(x.de).push(x);
}

let fiches = null;
const ficheDe = (key) => {
  if (!fiches) {
    try {
      fiches = require('../../data/menus/ingredients.json');
    } catch {
      fiches = {};
    }
  }
  return fiches[key] || null;
};
const aLaPiece = (key) => {
  const f = ficheDe(key);
  return !!(f && f.pack && f.pack.unit === 'u');
};

/** Équivalence de la table ({ de, par, ratio }), null si elle n'existe pas. */
export const equivalence = (de, par) => (PAR_CLE.get(de) || []).find((x) => x.par === par) || null;

/**
 * Quantité du remplaçant : { qty, unit }. Une quantité en pièces dont le remplaçant se pèse (1 œuf, 60 g de tofu)
 * passe en grammes, ou en millilitres pour un liquide. Quantité absente : rendue telle quelle.
 */
export function quantiteRemplacee(e, qty, unit) {
  const q = Number(qty);
  if (!(q > 0) || !Number.isFinite(q)) return { qty, unit };
  const poids = Number((ficheDe(e.de) || {}).unitWeight);
  const par = ficheDe(e.par);
  if (unit === 'u' && poids > 0 && par && !aLaPiece(e.par))
    return {
      qty: Math.round(q * poids * e.ratio * 10) / 10,
      unit: par.pack && par.pack.unit === 'ml' ? 'ml' : 'g',
    };
  return { qty: Math.round(q * e.ratio * 1000) / 1000, unit };
}

/**
 * Remplaçants possibles d'un ingrédient : [{ par, ratio }]. Avec `ingredients` (fiches du catalogue),
 * seulement ceux qui existent (nom traduit et photo disponibles).
 */
export function substitutsDe(key, ingredients) {
  const connues = estObjet(ingredients) ? ingredients : null;
  return (PAR_CLE.get(key) || [])
    .filter((x) => !connues || connues[x.par])
    .map((x) => ({ par: x.par, ratio: x.ratio }));
}

const REGIMES_LUS = [
  ['gluten', 'sans-gluten'],
  ['lait', 'sans-lactose'],
  ['porc', 'sans-porc'],
  ['fruits-a-coque', 'sans-fruits-a-coque'],
];
// un sucre à la place d'un autre n'est jamais dit « plus léger »
const SUCRANTS = /^(sucre|miel|sirop|melasse|confiture|lait-concentre-sucre)/;
let nutriments = null;
const kcalDe = (key) => {
  if (!nutriments) {
    try {
      nutriments = require('../../data/menus/nutrients.json').valeurs || {};
    } catch {
      nutriments = {};
    }
  }
  const v = nutriments[key];
  return v && Number.isFinite(v[1]) ? v[1] : null;
};
const prixAuKilo = (f) =>
  Number(f.pricePerKgOrL) > 0
    ? Number(f.pricePerKgOrL)
    : Number(f.pricePerUnit) > 0 && f.unitWeight > 0
      ? (f.pricePerUnit * 1000) / f.unitWeight
      : null;

/**
 * Ce que le remplaçant change par rapport à l'ingrédient d'origine, 3 étiquettes au plus : « vegetal »,
 * « vegetarien », « sans-gluten », « sans-lactose », « sans-porc », « sans-alcool », « moins-cher », « plus-leger »...
 * Calculé, jamais écrit à la main : règles d'allergènes et de régimes (allergens.js, au moindre doute rien n'est
 * promis), prix estimés du catalogue et énergie de nutrients.json, à quantité remplacée.
 */
export function etiquettesRemplacant(de, par, ingredients) {
  const e = equivalence(de, par);
  const connues = estObjet(ingredients) ? ingredients : {};
  const a = connues[de] || ficheDe(de);
  const b = connues[par] || ficheDe(par);
  if (!e || !a || !b) return [];
  const gagne = (regime) => !respecteRegime(regime, de, a) && respecteRegime(regime, par, b);
  const out = [];
  const alcool = allergenesEtDoutes(de, a).has('alcool');
  // vin ou bière sans produit animal déclaré : « sans alcool » suffit
  if (gagne('vegan') && !(alcool && respecteRegime('vegetarien', de, a))) out.push('vegetal');
  else if (gagne('vegetarien')) out.push('vegetarien');
  // seulement si la fiche d'origine déclare l'allergène : un simple doute ne fait pas une étiquette
  for (const [allergene, regime] of REGIMES_LUS)
    if (arr(a.allergens).includes(allergene) && gagne(regime)) out.push(regime);
  if (alcool && !allergenesEtDoutes(par, b).has('alcool')) out.push('sans-alcool');
  const pa = Number(a.unitWeight);
  const pb = Number(b.unitWeight);
  // grammes de remplaçant pour un gramme d'origine
  const poids =
    aLaPiece(de) && aLaPiece(par) ? (pa > 0 && pb > 0 ? (e.ratio * pb) / pa : null) : e.ratio;
  if (poids && !a.pantry && !b.pantry) {
    const [xa, xb] = [prixAuKilo(a), prixAuKilo(b)];
    if (xa && xb && xb * poids < xa * 0.8) out.push('moins-cher');
    const [ka, kb] = [kcalDe(de), kcalDe(par)];
    if (!SUCRANTS.test(par) && ka >= 80 && kb !== null && kb * poids < ka * 0.7)
      out.push('plus-leger');
  }
  return out.slice(0, 3);
}

/**
 * Ligne d'ingrédient (scaleIngredients) avec le remplaçant : clé du remplaçant, quantité recalculée (ratio),
 * `remplace` = clé d'origine. Entrée inconnue : ligne inchangée.
 */
export function substituerLigne(line, par, opts = {}) {
  if (!estObjet(line)) return line;
  const e = equivalence(line.key, par);
  if (!e) return line;
  const base = { ...line, key: e.par, remplace: line.key };
  if (!(Number(line.qty) > 0) || line.toTaste) return { ...base, qty: line.qty };
  const { qty, unit } = quantiteRemplacee(e, line.qty, line.unit);
  const f = formatQty(qty, unit, opts);
  return {
    ...base,
    qty,
    unit,
    amount: f.amount,
    displayUnit: f.unit,
    plural: (unit || 'u') === 'u' && f.value > 1,
  };
}

/** Lignes avec les remplacements choisis pour cette recette ({ <clé d'origine>: <remplaçant> }). */
export function appliquerSubstitutions(lines, choix, opts = {}) {
  const c = estObjet(choix) ? choix : {};
  return arr(lines).map((l) =>
    estObjet(l) && typeof c[l.key] === 'string' ? substituerLigne(l, c[l.key], opts) : l
  );
}

const INTERDITES = ['__proto__', 'constructor', 'prototype'];
const RECETTES_MAX = 300;

/**
 * Remplacements mémorisés, par recette : { <recette>: { <clé d'origine>: <remplaçant> } }. Seules les
 * équivalences de la table sont gardées ; 300 recettes au plus.
 */
export function cleanSubstitutions(v) {
  if (!estObjet(v)) return {};
  const out = {};
  for (const [rid, m] of Object.entries(v)) {
    if (typeof rid !== 'string' || !rid || INTERDITES.includes(rid) || !estObjet(m)) continue;
    const garde = {};
    for (const [de, par] of Object.entries(m))
      if (typeof par === 'string' && equivalence(de, par)) garde[de] = par;
    if (Object.keys(garde).length) out[rid] = garde;
    if (Object.keys(out).length >= RECETTES_MAX) break;
  }
  return out;
}

/** Choisit (`par`) ou annule (`par` vide) le remplacement de `de` dans une recette. */
export function choisirSubstitution(state, recipeId, de, par) {
  const s = cleanSubstitutions(state);
  if (typeof recipeId !== 'string' || !recipeId || INTERDITES.includes(recipeId)) return s;
  const cur = { ...(s[recipeId] || {}) };
  if (par && equivalence(de, par)) cur[de] = par;
  else delete cur[de];
  const out = { ...s };
  if (Object.keys(cur).length) out[recipeId] = cur;
  else delete out[recipeId];
  return cleanSubstitutions(out);
}
