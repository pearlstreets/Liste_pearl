// Coupes d'une recette : quel aliment couper, sous quelle forme, à quelle étape. Pur : ni stockage, ni
// réseau, ni React ; aucune fonction ne lève. On lit le texte FRANÇAIS des étapes, le même pour toutes les
// langues d'affichage. Règle : dans le doute, forme null (la photo de l'aliment) plutôt qu'une coupe fausse.
import INGREDIENTS from '../../data/menus/ingredients.json';
import { estObjet, arr } from './util';

export const FORMES = [
  'rondelles',
  'demi-rondelles',
  'des',
  'lamelles',
  'batonnets',
  'quartiers',
  'morceaux',
  'tranches',
  'fleurettes',
  'hache',
  'rape',
  'ecrase',
  'moitie',
];

const liste = (s) => new Set(s.split(' '));

/* ------------------------------------------- familles d'aliments ------------------------------------------- */

const HERBES = liste(
  'persil coriandre basilic menthe ciboulette aneth estragon-frais romarin sauge thym-frais oseille'
);
const FRUITS = liste(
  'citron citron-vert pomme poire banane orange fraise mangue ananas abricot cerise coing figue framboise ' +
    'fruit-passion kiwi melon mure myrtille nectarine pamplemousse pasteque peche prune raisin rhubarbe mirabelle ' +
    'groseille clementine grenade canneberge litchi kaki fleur-sureau avocat'
);
// Jamais compris dans « les légumes » d'une consigne de coupe : ils ont toujours leur propre geste.
const AROMATES = liste('ail echalote gingembre citronnelle piment-frais pimientos-padron cornichon-frais salade');
// Déjà coupés, râpés ou en petits morceaux à l'achat, ou qui ne se coupent pas : aucune forme.
const PAS_COUPES = liste(
  'boeuf-hache porc-hache lardons dinde-fumee boyau-porc boyau-mouton encre-seiche sang-porc os-veau os-moelle ' +
    'aretes-poisson crabe oeufs-saumon oeufs-cabillaud moule huitre palourde bulot germes-soja fleur-sureau ' +
    'choucroute thon-conserve plat-cotes-boeuf lait creme creme-fraiche fromage-rape yaourt fromage-blanc ' +
    'mascarpone ricotta chantilly cream-cheese yaourt-grec kashk skyr kefir lait-chevre grains-kefir creme-soja ' +
    'creme-avoine lait-sans-lactose creme-sans-lactose fromage-vegetal yaourt-soja fromage-grains pate-feuilletee ' +
    'pate-brisee pate-pizza pate-sablee pate-levee-feuilletee levain'
);
// Épicerie et surgelés qui se coupent, se hachent ou s'écrasent vraiment.
const EPICERIE_COUPEE = liste(
  'chocolat-noir chocolat-blanc noix cacahuete olives amande pistache haricots-rouges haricots-blancs feves ' +
    'pois-chiches lentilles haricots-noirs abricot-sec raisins-secs pruneau datte noisette noix-de-cajou noix-pecan ' +
    'pignons-de-pin capres coeur-artichaut cornichon tomate-sechee citron-confit chataigne gousse-vanille ' +
    'pralines-roses fruits-confits pousses-bambou piments-sees chataigne-eau jacquier-vert nopal canneberge-sechee ' +
    'champignon-noir oignon-vinaigre crevette flageolets niebe tteok pate-amande pate-goyave guimauve'
);
const CHARCUTERIE = liste(
  'saucisse jambon-blanc chorizo saumon-fume petit-sale saucisse-fumee boudin-noir anchois bacon chipolata guanciale ' +
    'jambon-cru merguez pate-campagne foie-gras-cuit pastrami rosette dinde-jambon boudin-blanc andouillette lardons ' +
    'boeuf-seche saucisse-volaille merguez-boeuf cotechino hareng-fume hareng-marine sardine thon-conserve'
);
const POISSONS = liste(
  'saumon cabillaud colin truite maquereau haddock filet-bar dorade lieu-noir merlu sole sardine-fraiche steak-thon ' +
    'morue-salee aile-raie lotte carpe rouget anguille'
);
const MER = liste(
  'calamar gambas saint-jacques palourde moule poulpe encre-seiche huitre homard langouste crabe langoustine bulot ' +
    'crevette oeufs-saumon oeufs-cabillaud aretes-poisson'
);
const FROMAGES = liste(
  'fromage-rape mozzarella feta parmesan chevre comte brie burrata cheddar chevre-frais emmental gorgonzola gruyere ' +
    'halloumi pecorino fromage-raclette reblochon roquefort provolone paneer maroilles camembert mont-dor tomme-fraiche ' +
    'fromage-vegetal fromage-grains'
);
// « Émincer » un légume long donne des rondelles fines, pas des lamelles.
const LONGS = liste(
  'poireau oignon-nouveau celeri-branche carotte courgette concombre radis gombo banane cornichon cornichon-frais ' +
    'piment-frais citronnelle panais asperge-verte haricot-vert saucisse saucisse-fumee chorizo plantain merguez ' +
    'pimientos-padron salsifis topinambour'
);

const rayon = (key) => (estObjet(INGREDIENTS[key]) ? INGREDIENTS[key].aisle : null);
const RAYONS_COUPES = liste('fruits-legumes viandes-poissons cremerie boulangerie');
const coupable = (key) =>
  !PAS_COUPES.has(key) && (RAYONS_COUPES.has(rayon(key)) || EPICERIE_COUPEE.has(key));
const estLegume = (key) =>
  rayon(key) === 'fruits-legumes' && !HERBES.has(key) && !FRUITS.has(key) && !AROMATES.has(key);
const estViande = (key) =>
  rayon(key) === 'viandes-poissons' &&
  !CHARCUTERIE.has(key) &&
  !POISSONS.has(key) &&
  !MER.has(key);

/* --------------------------------------------- noms dans le texte --------------------------------------------- */

const sansAccents = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Deux copies du texte de même longueur : avec accents (haché / hache) et sans accents. */
function preparer(texte) {
  const a = String(texte === null || texte === undefined ? '' : texte)
    .toLowerCase()
    .normalize('NFC')
    .replace(/[’`ʼ]/g, "'")
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[\u00a0\u202f\u2060\s]/g, ' ');
  let s = '';
  for (let i = 0; i < a.length; i++) s += (sansAccents(a[i]) || ' ')[0];
  return { a, s };
}

// Autres noms, au singulier et sans accents.
const ALIAS = {
  ail: "gousse d'ail|tete d'ail",
  champignon: 'champignon',
  epinard: "epinard|pousse d'epinard|feuille d'epinard",
  'epinard-surgele': 'epinard',
  salade: 'salade|laitue|romaine|batavia|sucrine|iceberg|mache|feuille de salade|coeur de laitue|coeur de romaine',
  courge: 'courge|butternut|courge butternut',
  chou: 'chou|chou blanc',
  oignon: 'oignon|oignon jaune|oignon blanc',
  'oignon-nouveau': 'oignon|oignon nouveau|oignon nouveaux|oignon vert|cebette|cive|ciboule|oignon frais',
  'oignon-rouge': 'oignon rouge|oignon',
  coriandre: 'coriandre|feuille de coriandre|tige de coriandre',
  persil: 'persil plat|persil frise|feuille de persil',
  menthe: 'feuille de menthe',
  basilic: 'feuille de basilic|basilic thai',
  sauge: 'feuille de sauge',
  'piment-frais': 'piment|piment vert|piment rouge|piment antillais|piment oiseau|piment jalapeno|jalapeno',
  'pimientos-padron': 'piment',
  'piments-sees': 'piment',
  'tomate-cerise': 'tomate cerise|tomate',
  'tomate-concassee': 'tomate concassee|tomate|pulpe de tomate|tomate en conserve',
  'tomate-sechee': 'tomate sechee|tomate confite',
  'tomate-verte': 'tomate verte|tomate',
  'concentre-tomate': 'concentre',
  'coulis-tomate': 'coulis',
  'celeri-branche': 'celeri|branche de celeri|celeri branche|cote de celeri|tige de celeri',
  'celeri-rave': 'celeri|celeri rave',
  'asperge-verte': 'asperge',
  'champignon-noir': 'champignon noir|champignon',
  shiitake: 'shiitake|champignon',
  cepe: 'cepe|champignon',
  girolle: 'girolle|champignon',
  citronnelle: 'citronnelle|baton de citronnelle|tige de citronnelle',
  'pak-choi': 'pak choi|pak choy|bok choy|chou pak choi',
  'chou-kale': 'kale|chou',
  'chou-vert': 'chou vert|chou',
  'chou-rouge': 'chou rouge|chou',
  'chou-chinois': 'chou chinois|chou',
  'chou-bruxelles': 'chou de bruxelles|chou',
  plantain: 'banane plantain|plantain|banane',
  'epi-mais': 'epi de mais|epi|mais',
  'racine-lotus': 'lotus|racine de lotus',
  'papaye-verte': 'papaye',
  'cornichon-frais': 'concombre|cornichon',
  'germes-soja': 'germe de soja|pousse de soja|soja',
  'nouilles-riz': 'nouille|vermicelle|nouille de riz',
  'vermicelles-mungo': 'vermicelle|nouille',
  udon: 'udon|nouille',
  soba: 'soba|nouille',
  dangmyeon: 'nouille|vermicelle',
  tamarin: 'tamarin',
  'pate-tamarin': 'tamarin',
  niebe: 'niebe|haricot',
  chorizo: 'chorizo|chourico',
  chouchou: 'chouchou|christophine',
  'fruit-passion': 'fruit de la passion',
  mais: 'mais|grain de mais',
  oeuf: "oeuf|jaune d'oeuf|blanc d'oeuf|oeuf dur",
  'poulet-filet': 'poulet|filet de poulet|blanc de poulet|escalope de poulet|poitrine de poulet',
  'cuisse-poulet': 'cuisse|poulet|haut de cuisse|pilon',
  'boeuf-paleron': 'boeuf|viande de boeuf|paleron',
  'porc-filet': 'filet mignon|porc|filet de porc',
  'porc-echine': 'echine|porc',
  'poitrine-porc': 'poitrine|poitrine de porc|porc|poitrine fumee',
  'cotes-porc': 'cote de porc|porc|cote',
  'jarret-porc': 'jarret|porc',
  'boeuf-hache': 'boeuf|viande hachee',
  'porc-hache': 'porc|viande hachee',
  agneau: 'agneau|epaule',
  'gigot-agneau': 'gigot|agneau',
  'saint-jacques': 'saint jacques|coquille saint jacques|noix',
  crevette: 'crevette',
  calamar: 'calamar|encornet|calmar',
  'thon-conserve': 'thon',
  'steak-thon': 'thon|steak',
  sardine: 'sardine',
  jambon: 'jambon',
  'saucisse-volaille': 'saucisse',
  'morue-salee': 'morue',
  creme: 'creme',
  'creme-fraiche': 'creme fraiche|creme',
  beurre: 'noix de beurre|noisette de beurre',
  'beurre-demi-sel': 'beurre',
  'fromage-rape': 'fromage|emmental rape|gruyere rape',
  chevre: 'chevre|buche de chevre',
  'chevre-frais': 'chevre',
  'fromage-raclette': 'fromage a raclette|raclette',
  'chocolat-noir': 'chocolat',
  'chocolat-blanc': 'chocolat blanc',
  pates:
    'spaghetti|tagliatelle|penne|linguine|fusilli|macaroni|coquillette|farfalle|rigatoni|orzo|nouille',
  'pates-lasagne': 'lasagne|feuille de lasagne|plaque de lasagne',
  'huile-olive': 'huile',
  'huile-tournesol': 'huile|huile vegetale|huile neutre',
  tahini: 'tahini|tahin',
  maizena: 'maizena|fecule',
  levure: 'levure chimique|levure',
  'levure-boulangere': 'levure',
  bouillon: 'bouillon|cube de bouillon',
  'noix-coco-rapee': 'noix de coco|coco rapee|coco',
  'lait-coco': 'lait de coco',
  muscade: 'muscade|noix de muscade',
  piment: 'piment en poudre|piment de cayenne|poudre de piment',
  'gingembre-poudre': 'gingembre moulu',
  'amande-poudre': "poudre d'amande",
  amande: 'amande',
  sesame: 'sesame',
  'gousse-vanille': 'vanille|gousse',
  vanille: 'vanille',
  laurier: 'laurier|feuille de laurier',
  'feuille-brick': 'brick|feuille',
  'galette-riz': 'galette',
  tortilla: 'tortilla|galette',
  'coeur-artichaut': "artichaut|coeur d'artichaut",
  anchois: 'anchois',
  'pain-mie': 'pain|pain de mie|tranche de pain',
  'pain-campagne': 'pain|tranche de pain',
  'pain-burger': 'pain|bun',
  'petits-pois': 'petit pois|petit poi',
  baguette: 'baguette|pain',
  'raisins-secs': 'raisin sec|raisin',
  'citron-confit': 'citron confit',
  'noix-de-cajou': 'cajou',
  'noix-pecan': 'pecan|noix',
};
// Premier mot du nom qui ne suffit pas à désigner l'aliment (« ajouter la pâte », « la sauce »).
const SANS_TETE = liste(
  'pate sauce jus eau poudre graine feuille fleur noix purée puree sirop liqueur boisson grain extrait pulpe tige coeur ' +
    'gousse epi fruit racine viande chair tete queue pied os aile dos biscuit perle melange petit petits plat glace ' +
    'algue poelee germe vin the clou baie mere ferment pepite pignon pousse bitter soda acide'
);
const MORCEAU = liste(
  'filet blanc escalope cuisse pave haut pilon aiguillette dos roti emince steak cote tranche viande saute epaule ' +
    'travers magret echine poitrine jarret joue cotelette gigot'
);
// Morceaux qui, seuls, désignent la viande de la recette (« Couper les filets en lanières »).
const MORCEAU_SEUL = liste('filet escalope cuisse pave magret echine poitrine jarret joue cotelette gigot travers');
const VIDES = liste(
  'de du des la le les un une au aux en et ou ferme frais fraiche entier entiere cuit cuite cru crue sec seche secs ' +
    'conserve decortique surgele nature morceau fume fumee braiser liquide epais epaisse mignon hache confit confite ' +
    'marine salee seche coupe roulee pur chinois blanc rouge noir volaille'
);

const singulier = (w) => (w.length > 3 ? w.replace(/(s|x)$/, '') : w);
const motif = (phrase) =>
  phrase
    .trim()
    .split(/[\s-]+/)
    .map((w) => {
      const m = /^(d|l)'(.*)$/.exec(w);
      const nu = (m ? m[2] : w).replace(/[^a-z0-9]/g, '');
      const vide = /^(de|du|des|la|le|a|en|sur)$/.test(nu);
      return (m ? `${m[1]}'` : '') + (vide ? nu : `${singulier(nu)}(?:s|x|es)?`);
    })
    .join('[\\s-]+');

const caches = new Map();

/** Façons d'écrire un aliment : [{ re, score }], du nom complet (3) au premier mot du nom (1). */
function motifsDe(key, nom) {
  const id = `${key}|${nom}`;
  if (caches.has(id)) return caches.get(id);
  const phrases = new Map();
  const mettre = (p, score, fin = '') => {
    if (p && !phrases.has(p)) phrases.set(p, { score, fin });
  };
  const propre = preparer(nom)
    .s.replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z' -]/g, ' ')
    .trim();
  if (key === 'pates' || key === 'pates-sans-gluten') {
    phrases.set('=pates', { score: 3, fin: '' });
  } else mettre(propre, 3);
  if (ALIAS[key]) for (const p of ALIAS[key].split('|')) mettre(p, propre === p ? 3 : 2);
  const mots = propre
    .split(/[\s-]+/)
    .map((w) => w.replace(/^[dl]'/, ''))
    .filter(Boolean);
  const tete = singulier(mots[0] || '');
  if (rayon(key) === 'viandes-poissons') {
    for (const m of mots) {
      const w = singulier(m);
      if (w.length < 3 || VIDES.has(m) || VIDES.has(w)) continue;
      if (MORCEAU_SEUL.has(w)) mettre(w, 1, "(?! d(?:e|u|es|')\\b| d')");
      else if (!MORCEAU.has(w) && !SANS_TETE.has(w)) mettre(w, 1);
    }
  } else if (tete.length >= 3 && !SANS_TETE.has(tete) && !/^pates/.test(key)) mettre(tete, 1);
  const out = [];
  phrases.forEach(({ score, fin }, p) => {
    const corps = p[0] === '=' ? p.slice(1) : motif(p);
    if (corps) out.push({ re: new RegExp(`\\b${corps}\\b${fin}`, 'g'), score });
  });
  if (caches.size > 3000) caches.clear();
  caches.set(id, out);
  return out;
}

// Préparations qui portent le nom d'un aliment sans être cet aliment (« bouillon de volaille »).
const COMPOSES = new RegExp(
  '\\b(?:' +
    '(?:bouillon|fond|fumet|concentre|coulis|puree|compote|confiture|sirop|liqueur|huile|vinaigre|sauce|beurre|lait|' +
    'creme|farine|fecule|poudre|graine|extrait|pate|eau|gelee|glace|sorbet|pulpe|cube|arete|parure|carcasse|soupe|' +
    "veloute|gratin|galette|boulette|tarte|gateau|feuille|biscuit|caviar)s? (?:de |d'|du |des |a la |a l'|aux |au )" +
    "(?:la |l')?[a-z]+(?: (?:de terre|douce|vert|verte|chiche|chiches))?" +
    '|sauce (?:tomate|soja|piment)[a-z]*|pommes? de terre|patates? douces?|chou[- ]fleurs?|choux[- ]fleurs?|petits[- ]pois|' +
    'pois[- ]chiches?|noix de [a-z]+|pate a [a-z]+|fruits? (?:rouge|sec|confit)s?|fruits de mer|legumes secs' +
    "|(?:taille|grosseur|forme|epaisseur|consistance|couleur|gout|parfum) (?:d'une?|de la|de l'|du|des|de|d') ?(?:petite? |grosse? )?[a-z]+" +
    "|comme (?:une?|des|de la|du) [a-z]+|papier [a-z]+|presse[- ]ail|(?:couteau|planche|moule|poele|plat) a [a-z]+" +
    '|vert (?:du|de|des) [a-z]+|(?:pain|boulettes?) de (?:viande|poisson)' +
    ')\\b',
  'g'
);
const TETE_COMPOSE = /^(huile|farine|vinaigre|bouillon|fecule)/;
// Partie de l'aliment : il est bien cité, mais ce n'est pas lui qu'on coupe.
const PARTIE =
  /\b(jus|zestes?|extremites?|bouts?|queues?|pieds?|base|sommet|chapeaux?|peau|croute|noyaux?|trognons?|couenne|gras|fanes|pepins?|membrane|ecorce|eau|coeur|cotes?|nervures?|tiges?|pointes?|racines?) (?:et (?:le |la |les |l')?[a-z]+ )?(?:de la |de l'|de |des |du |d')(?:(?:deux|trois|\d+|demi) )?$/;
const JAMAIS_COUPE = /\b(jus|zestes?|eau) (?:et (?:le |la |les |l')?[a-z]+ )?(?:de la |de l'|de |des |du |d')(?:(?!\bet (?:le|la|les|un|une) )[a-z0-9 ])*$/;

const COLLECTIFS = [
  [/\b(?:legumes?)\b(?! secs| racines| surgeles)/g, 'legumes'],
  [/\bviandes?\b(?! hachee| de )/g, 'viande'],
  [/\bpoissons?\b/g, 'poisson'],
  [/\bfromages?\b(?! blanc| rape| frais)/g, 'fromage'],
  [/\bherbes?\b(?! de provence)/g, 'herbes'],
  [/\bfruits?\b(?! de la passion| secs?| rouges?| confits?| de mer)/g, 'fruits'],
];

function collectif(type, cles) {
  if (type === 'legumes') return cles.filter(estLegume);
  if (type === 'herbes') return cles.filter((k) => HERBES.has(k) || k === 'herbes');
  if (type === 'fruits') return cles.filter((k) => FRUITS.has(k) && !/^citron|avocat/.test(k));
  const f =
    type === 'viande' ? estViande : (k) => (type === 'poisson' ? POISSONS : FROMAGES).has(k);
  const l = cles.filter(f);
  return l.length === 1 ? l : []; // plusieurs viandes : on ne sait pas laquelle
}

const E_FINAL = /é(?:e|s|es)?$/;

/** Aliments cités : [{ i, j, cles, partie, jus, groupe, pluriel }] dans l'ordre du texte. */
function mentionsDe({ a, s }, aliments, cles) {
  const bruts = [];
  let m;
  for (const al of aliments) {
    for (const { re, score } of al.motifs) {
      re.lastIndex = 0;
      while ((m = re.exec(s))) {
        const j = m.index + m[0].length;
        if (!m[0].length) re.lastIndex++;
        // « un moule beurré », « la planche farinée » : pas l'aliment
        else if (al.finE || !E_FINAL.test(a.slice(m.index, j))) bruts.push({ i: m.index, j, key: al.key, score });
      }
    }
  }
  COMPOSES.lastIndex = 0;
  while ((m = COMPOSES.exec(s)))
    bruts.push({ i: m.index, j: m.index + m[0].length, key: null, score: 0, texte: m[0] });
  for (const [re, type] of COLLECTIFS) {
    re.lastIndex = 0;
    while ((m = re.exec(s))) {
      const groupe = collectif(type, cles);
      if (groupe.length)
        bruts.push({ i: m.index, j: m.index + m[0].length, key: null, score: 0.5, groupe, type });
    }
  }
  bruts.sort((x, y) => x.i - y.i || y.j - x.j || y.score - x.score);
  const out = [];
  let k = 0;
  let fin = 0;
  while (k < bruts.length) {
    const b = bruts[k];
    const pareils = [];
    let n = k;
    while (n < bruts.length && bruts[n].i === b.i) pareils.push(bruts[n++]);
    k = n;
    if (b.i < fin) continue;
    const j = pareils[0].j;
    let bons = pareils.filter((x) => x.j === j && x.key);
    const compose = pareils.find((x) => x.j === j && x.texte);
    const groupe = !bons.length && !compose ? pareils.find((x) => x.j === j && x.groupe) : null;
    // « huile de friture » est l'huile de la recette, « noix de coco » n'est pas une noix
    if (!bons.length && compose && TETE_COMPOSE.test(compose.texte))
      bons = pareils.filter((x) => x.key);
    fin = j;
    if (!bons.length && !groupe) continue;
    const max = Math.max(0, ...bons.map((x) => x.score));
    const avant = s.slice(Math.max(0, b.i - 60), b.i);
    out.push({
      i: b.i,
      j,
      cles: groupe ? groupe.groupe : [...new Set(bons.filter((x) => x.score === max).map((x) => x.key))],
      autres: groupe ? [] : [...new Set(bons.map((x) => x.key))],
      groupe: groupe ? groupe.type : null,
      partie: PARTIE.test(avant),
      jus: JAMAIS_COUPE.test(avant),
      pluriel: estPluriel(s.slice(b.i, j), avant),
    });
  }
  return out;
}

function estPluriel(texte, avant) {
  const d = /(?:^|[\s,(])(les|des|ces|deux|trois|quatre|\d+|quelques|aux|le|la|l'|un|une|du|au|de la|de l')\s*(?:petite?s? |grosse?s? |belles? |beaux? |autres? )?$/.exec(
    avant
  );
  // « gousses d'ail », « filets de poulet » : c'est le contenant qui s'accorde
  const de = /\b([a-z]+) (?:de |d')$/.exec(avant);
  if (de) return /[sx]$/.test(de[1]);
  if (d) return /^(les|des|ces|deux|trois|quatre|quelques|aux|[2-9]|\d\d+)$/.test(d[1]);
  return /^[a-z]*[sx]\b/.test(texte) && !/^(radis|ananas|noix|mais|panais|anchois|cassis)\b/.test(texte);
}

/* ---------------------------------------------- verbes et formes ---------------------------------------------- */

// Verbe de coupe -> forme quand le texte n'en donne pas (null : « couper » seul ne dit pas comment).
const VERBES = {
  coup: null,
  decoup: null,
  recoup: null,
  taill: null,
  detaill: null,
  eminc: 'lamelles',
  hach: 'hache',
  cisel: 'hache',
  rap: 'rape',
  tranch: 'tranches',
  ecras: 'ecrase',
  concass: 'concasse',
};
const RADICAUX = Object.keys(VERBES).join('|');
const COUPER = new RegExp(`^(${RADICAUX})(?:er|ez)$`);
const COUPE_PART = /^(coup|découp|recoup|taill|détaill|éminc|hach|cisel|râp|tranch|écras|concass)(é|ée|és|ées)$/;
const FENDRE = /^(?:fend(?:re|ez)|ouvr(?:ir|ez)|partag(?:er|ez)|separ(?:er|ez)|divis(?:er|ez))$/;
const FENDU = /^(?:fendu|ouvert|partagé)(?:e|s|es)?$/;
const PUREE = /^(?:mix(?:er|ez)|pil(?:er|ez)|broy(?:er|ez)|moudre|press(?:er|ez)|effiloch(?:er|ez)|emiett(?:er|ez))$/;

const PAS_VERBE_ER = liste('cuiller papier panier premier dernier entier hiver amer mer poivrier leger regulier singulier particulier palmier saladier evier fer ver boulanger figuier olivier oranger ester cher hier');
const INF_AUTRES = liste(
  'servir remplir rotir blanchir ramollir farcir garnir sortir revenir bouillir fremir roussir finir epaissir tenir ouvrir ' +
    'couvrir petrir aplatir retenir obtenir reunir durcir tiedir refroidir attendrir maintenir ralentir raffermir elargir ' +
    'arrondir enduire reduire faire mettre cuire battre etendre fendre fondre repandre prendre remettre dissoudre moudre ' +
    'joindre disposer defaire reprendre extraire confire frire suivre rendre detendre permettre mordre tordre servez mettez ' +
    'faites cuisez battez prenez remettez'
);
const estInfinitif = (w) =>
  INF_AUTRES.has(w) || (/..(?:er|ez)$/.test(w) && !PAS_VERBE_ER.has(w) && w !== 'assez' && w !== 'chez');
// Verbes de préparation après lesquels « couper en dés » vise le même aliment.
const PREPA =
  /^(?:lav|epluch|pel|rinc|epepin|denoyaut|evid|equeut|egoutt|essuy|sech|nettoy|effeuill|effil|gratt|bross|decortiqu|epong|par|desoss|ecal|ebout|coup|fend|ouvr|deball)(?:er|re|ir|ez)$/;
// Après ces gestes « les couper » vise ce qui vient d'être formé (rouleaux, pâte, boulettes).
const FACONNE =
  /^(?:roul|form|faconn|etal|farc|enroul|garn|envelopp|mix|mouler|petr|empil|pli|replier|enfil|assembl|melang|mel|incorpor|repart|dispos|vers|ajout|enfourn|badigeonn|napp|sal|poivr|demoul)(?:er|ir|ez|issez)$/;

const ADJ =
  "(?:(?:tres|tout|toutes|tous|assez|plutot|de|des|gros|grosses?|petits?|petites?|fines?|fins?|longs?|longues?|larges?|epais|epaisses?|minces?|belles?|beaux|bons|bonnes|jolis|jolies|genereux|genereuses|reguliers|regulieres|moyens|moyennes|egaux|egales|demi|courts|courtes|minuscules|gros|quatre|six|huit|dix|douze|\\d+|a|ou|d'environ|environ) )*";
const NOMS_FORME =
  'demi[- ]rondelles?|demi[- ]lunes?|demi[- ]cercles?|demi[- ]tranches?|rondelles?|anneaux|cubes?|des|brunoise|mirepoix|' +
  'macedoine|lamelles?|lanieres?|batonnets?|batons?|julienne|allumettes|frites|quartiers?|morceaux|troncons?|bouchees|' +
  'paves?|tranches?|escalopes|medaillons|fleurettes?|(?:petits )?bouquets?|sommites|chiffonnade|carres?|moities?|' +
  'filaments|triangles?|losanges?|parts?|portions?|bandes?|bandelettes|rubans|copeaux|petales|biseaux?|sifflets?|eventail|' +
  'boules?|billes?|miettes|puree|poudre|pate|supremes|segments|carpaccio|tagliatelles|spaghettis?|lardons|eclats|dents|' +
  'accordeon|portefeuille|papillon|croix|aiguillettes|pointes|cretons|feuilles|galets|bris|mouillettes|croutons';
const EN_FORME = new RegExp(
  `\\ben (?:(?:deux|quatre|\\d+)(?= ?(?:dans|puis|et|,|\\.|;|$|sur|en|par|a |au|sans|avec|avant|horizont|vertic|mais|\\)|:))|${ADJ}(?:${NOMS_FORME})\\b)`,
  'g'
);
const NOM_DE = new RegExp(
  `\\b(demi[- ]rondelles?|demi[- ]lunes?|rondelles?|cubes?|des|lamelles?|lanieres?|batonnets?|quartiers?|morceaux|troncons?|tranches|fleurettes?|bouquets?|julienne) (?:(?:fine?s?|epaisse?s?|petite?s?) )?(?:de |d'|du )(?:la |l')?(?:(?:deux|\\d+|demi) )?$`
);

/** « en gros cubes » -> 'des' ; 'inconnue' pour une coupe sans dessin (triangles, boules…). */
function formeDe(texte) {
  const t = texte.replace(/^en /, '');
  if (/^(deux|2)$/.test(t) || /moitie/.test(t)) return 'moitie';
  if (/^(quatre|\d+)$/.test(t)) return /^(quatre|4|6|8|six|huit)$/.test(t) ? 'quartiers' : 'inconnue';
  if (/demi[- ](rondelle|lune|cercle)/.test(t)) return 'demi-rondelles';
  if (/rondelle|anneaux/.test(t)) return 'rondelles';
  if (/fleurette|bouquet|sommites/.test(t)) return 'fleurettes';
  if (/tranche|escalope|medaillon|carpaccio/.test(t)) return 'tranches';
  if (/lamelle|laniere|chiffonnade|bandelette|aiguillette/.test(t)) return 'lamelles';
  if (/baton|julienne|allumette|frites|lardons/.test(t)) return 'batonnets';
  if (/quartier/.test(t)) return 'quartiers';
  if (/morceaux|troncon|bouchee|pave/.test(t)) return 'morceaux';
  if (/cube|brunoise|mirepoix|macedoine|carre|croutons|(^| )des$/.test(t)) return 'des';
  if (/puree/.test(t)) return 'ecrase';
  return 'inconnue';
}

const TAILLE =
  /^(?:(?! et | puis | ou |[,.;:(] ?(?=[a-z(]))[\s\S]){0,42}?(\d+(?:[.,]\d+)?(?: ?(?:a|à|-|ou) ?\d+(?:[.,]\d+)?)?) ?(cm|mm|centimetres?|millimetres?)\b/;

function tailleApres(txt, fin) {
  const m = TAILLE.exec(txt.s.slice(fin, fin + 80));
  if (!m) return null;
  const n = m[1].replace('.', ',').replace(/ ?(a|-|ou) ?/, (x, l) => (l === '-' ? ' à ' : l === 'a' ? ' à ' : ' ou '));
  return `${n} ${/^m(m|i)/.test(m[2]) ? 'mm' : 'cm'}`;
}

function formeDefaut(verbe, key) {
  const f = VERBES[verbe];
  if (f === 'concasse') return key === 'tomate' || key === 'tomate-cerise' ? 'des' : 'hache';
  if (verbe === 'eminc') {
    if (HERBES.has(key)) return 'hache';
    return LONGS.has(key) ? 'rondelles' : 'lamelles';
  }
  return f;
}

/** Forme retenue pour cet aliment, ou null si elle n'a pas de sens pour lui. */
function formeSensee(forme, key) {
  if (!forme || forme === 'inconnue') return null;
  if (HERBES.has(key)) return /^(hache|lamelles|morceaux)$/.test(forme) ? 'hache' : null;
  if (forme === 'fleurettes') return /^(brocoli|chou-fleur)$/.test(key) ? forme : 'morceaux';
  if (forme === 'rape' && rayon(key) === 'viandes-poissons') return null;
  return FORMES.includes(forme) ? forme : null;
}

/* --------------------------------------------- lecture d'une étape --------------------------------------------- */

const ARRET = /[.;!?:]/;
const SUBORDONNEE = /^(?:qui|que|jusqu|jusqu'a|lorsque|quand|pendant|avant|apres|afin|tandis|des que|comme|sinon)$/;
const PREPOSITION = /^(?:avec|dans|sur|sans|sous|pour|contre|selon|entre|parmi|hors|depuis|vers|a|au|aux|chez)$/;

/** Mots de l'étape : [{ i, j, w, a, type }] ; type 'coupe' | 'verbe' | 'part' | 'arret' | 'forme' | 'prep' | null. */
function motsDe(txt, mentions) {
  const { a, s } = txt;
  const formes = [];
  let m;
  EN_FORME.lastIndex = 0;
  while ((m = EN_FORME.exec(s))) {
    const accent = a.slice(m.index, m.index + m[0].length);
    if (/(^| )des$/.test(m[0]) && !/dés$/.test(accent)) continue;
    const j = m.index + m[0].length;
    // « en morceaux ou en rondelles » : la première forme suffit
    const apresOu = / ou $/.test(s.slice(0, m.index));
    if (!apresOu) formes.push({ i: m.index, j, type: 'forme', forme: formeDe(m[0]), taille: tailleApres(txt, j) });
  }
  const mots = [];
  const re = /[a-z0-9]+'?|[.;!?:,()]/g;
  const dans = (x, l) => l.some((y) => x >= y.i && x < y.j);
  while ((m = re.exec(s))) {
    const i = m.index;
    if (dans(i, formes)) continue;
    const w = m[0].replace(/'$/, '');
    const acc = a.slice(i, i + w.length);
    const p = { i, j: i + m[0].length, w, a: acc, type: null };
    if (/^[.!?;:]$/.test(w)) {
      p.type = w === '.' && /\d$/.test(s.slice(0, i)) && /^\d/.test(s.slice(i + 1)) ? null : 'arret';
    } else if (/^[,()]$/.test(w)) p.type = 'virgule';
    else if (dans(i, mentions)) continue;
    else if (COUPER.test(w)) {
      p.type = 'coupe';
      p.verbe = COUPER.exec(w)[1];
    } else if (FENDRE.test(w)) {
      p.type = 'coupe';
      p.verbe = 'fend';
    } else if (COUPE_PART.test(acc) || FENDU.test(acc)) {
      p.type = 'part';
      p.verbe = FENDU.test(acc) ? 'fend' : sansAccents(COUPE_PART.exec(acc)[1]);
      p.pluriel = /s$/.test(acc);
    } else if (estInfinitif(w)) p.type = 'verbe';
    else if (/..ant$/.test(w) && /\ben (?:les |la |le |l')?$/.test(s.slice(0, i))) p.type = 'verbe';
    else if (SUBORDONNEE.test(w)) p.type = 'subordonnee';
    else if (PREPOSITION.test(w)) p.type = 'prep';
    mots.push(p);
  }
  return [...mots, ...formes, ...mentions.map((x) => ({ ...x, type: 'aliment', m: x }))].sort(
    (x, y) => x.i - y.i
  );
}

// Entre un aliment et « haché » : seulement des adjectifs, d'autres participes ou « en deux puis ».
const ENTRE = new RegExp(
  "^(?:[ ,]|(?:et|puis|bien|tres|finement|grossierement|frais|fraiches?|rouges?|verte?s?|jaunes?|blanche?s?|noire?s?|cuite?s?|crue?s?|dure?s?|mure?s?|entiere?s?|plate?s?|doux|douces?|nouveaux?|preal?ablement|prealablement|legerement|encore|tiedes?|chaude?s?|froide?s?|moyenne?s?|restante?s?|au|vapeur|fines?|secs?|seches?|une|fois|epepine|bien|mou|ramolli|confite?s?|cerises?|sans|peau|pepins?|noyau|ni|a|l'eau|menu|tout|juste|en|deux|quatre|gros|grosses?|petite?s?|" +
    NOMS_FORME +
    '|[a-z]+(?:e|ee|es|ees|i|is|ie|ies|u|ue|us|ues))(?![a-z]))*$'
);
const PAS_ENTRE = /\b(?:avec|dans|sur|le|la|les|de|du|des)\b|l'(?!eau)|[a-z]+ (?:de|d')/;

function analyser(txt, mentions, precedent) {
  const { a, s } = txt;
  const mots = motsDe(txt, mentions);
  const coupes = []; // { key, forme, taille, sur }
  const efface = [];
  const poser = (men, forme, taille, verbe, vuAvant) => {
    if (!men || men.jus) return;
    const choix = men.groupe
      ? men.cles
      : men.cles.some(coupable)
        ? men.cles
        : men.autres.filter(coupable).slice(0, 1);
    for (const key of choix) {
      if (!coupable(key)) continue;
      if (men.groupe && vuAvant && coupes.some((c) => c.key === key)) continue;
      const f = forme || formeDefaut(verbe, key);
      coupes.push({ key, forme: formeSensee(f, key), taille: taille || null, men, groupe: !!men.groupe });
      if (!men.cles.includes(key)) men.cles = [key];
    }
  };

  let objets = precedent; // derniers compléments directs, pour « les couper »
  let dernierVerbe = null;
  for (let n = 0; n < mots.length; n++) {
    const p = mots[n];
    if (p.type === 'arret') {
      dernierVerbe = null;
      continue;
    }
    if (p.type !== 'coupe' && p.type !== 'verbe') continue;
    const avant = s.slice(Math.max(0, p.i - 12), p.i);
    const pronom = (/(?:^|[ ,(])(les|la|le|l')\s*$/.exec(avant) || [])[1];
    const nie = /\b(?:sans|ne pas)(?: (?:les|la|le|l'|trop))? ?$/.test(avant);
    const verbe = p.type === 'coupe' ? p.verbe : null;
    const groupes = [];
    let cur = { l: [], forme: null, taille: null };
    let directs = true;
    let enTete = null; // « couper en dés les carottes »
    if (verbe && pronom && objets.length && !(dernierVerbe && FACONNE.test(dernierVerbe))) {
      if (pronom === 'les') {
        if (objets.length > 1 || objets[0].pluriel || objets[0].groupe) cur.l = [...objets];
      } else {
        const seuls = objets.filter((o) => !o.pluriel && !o.groupe);
        if (seuls.length === 1) cur.l = seuls;
      }
    }
    const suivis = [];
    let k = n + 1;
    for (; k < mots.length; k++) {
      const q = mots[k];
      if (/^(coupe|verbe|arret|subordonnee)$/.test(q.type || '')) break;
      if (q.type === 'prep') {
        // « hacher la viande avec l'oignon » : les deux sont hachés
        if (q.w === 'avec' && p.verbe === 'hach') continue;
        directs = false;
      } else if (q.type === 'part') {
        if (cur.l.length && verbe) directs = directs && !/^(fend)$/.test(q.verbe);
      } else if (q.type === 'aliment') {
        if (!directs) continue;
        const bout = q.m.partie && !(verbe && !q.m.jus && formeSuit(mots, k));
        if (bout) continue;
        suivis.push(q.m);
        if (cur.forme) {
          groupes.push(cur);
          cur = { l: [], forme: null, taille: null };
        }
        cur.l.push(q.m);
      } else if (q.type === 'forme') {
        // « et l'oignon haché en dés » : la forme d'un participe est lue plus bas
        if (mots[k - 1] && mots[k - 1].type === 'part') continue;
        if (!cur.l.length && !groupes.length) enTete = q;
        else {
          // « en deux puis en tranches » : la dernière ; « en tranches de 2 cm en biais » : la première
          if (cur.forme && q.forme === 'inconnue' && !/(?:puis|et|,) $/.test(s.slice(0, q.i))) continue;
          cur.forme = q.forme;
          cur.taille = q.taille;
        }
        directs = true;
      }
    }
    groupes.push(cur);
    if (verbe && !nie) {
      const vides = !groupes.some((g) => g.l.length);
      // « Éplucher les carottes puis couper en rondelles »
      const colle = enTete && /^(?: (?:tres|bien|finement|grossierement|ensuite))* $/.test(s.slice(p.j, enTete.i));
      if (vides && colle && verbe !== 'fend' && !pronom && dernierVerbe && PREPA.test(dernierVerbe) && objets !== precedent)
        groupes[0] = { l: objets, forme: enTete.forme, taille: enTete.taille };
      groupes.forEach((g, r) => {
        const forme = g.forme || (enTete ? enTete.forme : null);
        const taille = g.forme ? g.taille : enTete ? enTete.taille : null;
        if (verbe === 'fend' && !forme) return;
        // « couper les carottes en dés et l'oignon » : rien ne dit comment couper l'oignon
        const f = !forme && r > 0 && !VERBES[verbe] ? 'inconnue' : forme;
        g.l.forEach((men) => poser(men, f, taille, verbe, true));
      });
    } else if (PUREE.test(p.w) && !nie) {
      const l = pronom && !suivis.length ? [] : suivis;
      l.forEach((men) => men.cles.forEach((key) => efface.push({ key, i: p.i })));
    }
    if (suivis.length) objets = suivis;
    dernierVerbe = p.w;
  }

  // Participes : « l'oignon émincé », « les carottes pelées et coupées en rondelles »
  const listeMen = mots.filter((x) => x.type === 'aliment').map((x) => x.m);
  mots.forEach((p, n) => {
    if (p.type !== 'part') return;
    const suite = s.slice(p.j, p.j + 6);
    if (/^ (?:de|du|d') ?/.test(suite) && !/^ de (?:\d)/.test(suite) && !p.pluriel) return; // « émincé de veau »
    let r = listeMen.length - 1;
    while (r >= 0 && listeMen[r].j > p.i) r--;
    if (r < 0) return;
    const men = listeMen[r];
    const entre = s.slice(men.j, p.i);
    if (!ENTRE.test(entre) || PAS_ENTRE.test(entre)) return;
    // forme donnée juste après le participe
    let f = null;
    const q = mots[n + 1];
    if (q && q.type === 'forme' && /^[ a-z]{0,24}$/.test(s.slice(p.j, q.i))) f = q;
    if (f) {
      const z = mots[n + 2];
      if (z && z.type === 'forme' && /^ ?(?:puis|et) $/.test(s.slice(f.j, z.i))) f = z;
    }
    if (p.verbe === 'fend' && !f) return;
    const cibles = [men];
    // participe au pluriel après un nom au singulier : il vise toute la liste (« l'ail et le persil hachés »)
    if (p.pluriel && !men.pluriel && !men.groupe) {
      for (let q2 = r - 1; q2 >= 0; q2--) {
        const lien = s.slice(listeMen[q2].j, listeMen[q2 + 1].i);
        if (!/^(?: frais| fraiche| rouge| vert)?(?:,| et|, et) (?:(?:le reste|la moitie|un peu) (?:du |de la |de l'|de |d')|(?:le|la|les|un|une|du|des|de la|de|\d+) |l'|de l'|d')?(?:[a-z]+ (?:de |d'))?$/.test(lien))
          break;
        cibles.push(listeMen[q2]);
        if (listeMen[q2].pluriel) break;
      }
      if (cibles.length === 1) cibles.length = /[sx]$/.test(s.slice(men.i, men.j)) ? 1 : 0;
    }
    cibles.forEach((c) => {
      // viande hachée, fromage râpé, tomates concassées en boîte : c'est le produit acheté
      const produit = c.cles.every(
        (key) =>
          (p.verbe === 'hach' && estViande(key)) ||
          (p.verbe === 'rap' && FROMAGES.has(key)) ||
          (p.verbe === 'tranch' && rayon(key) === 'boulangerie')
      );
      if (produit || (c.partie && !f)) return;
      poser(c, f ? f.forme : null, f ? f.taille : null, p.verbe, true);
    });
  });

  // « la tomate en dés », « le gingembre en fines tranches » : la forme suit l'aliment, sans verbe
  mots.forEach((q, n) => {
    const p = mots[n - 1];
    if (q.type !== 'forme' || q.forme === 'inconnue' || q.forme === 'ecrase' || !p) return;
    let r = listeMen.length - 1;
    while (r >= 0 && listeMen[r].j > q.i) r--;
    const men = listeMen[r];
    if (!men || men.partie || coupes.some((c) => c.men === men)) return;
    const entre = s.slice(men.j, q.i);
    if (!ENTRE.test(entre) || PAS_ENTRE.test(entre) || /[,(]| et | puis /.test(entre)) return;
    poser(men, q.forme, q.taille, 'coup', true);
  });

  // Noms : « des quartiers de citron », « les rondelles de courgette »
  for (const men of listeMen) {
    if (men.groupe || men.jus) continue;
    const debut = Math.max(0, men.i - 50);
    const m = NOM_DE.exec(s.slice(debut, men.i));
    if (!m) continue;
    const pos = debut + m.index;
    if (m[1] === 'des' && a.slice(pos, pos + 3) !== 'dés') continue;
    const forme = formeDe(m[1]);
    men.cles.forEach((key) => {
      if (!coupable(key) || coupes.some((c) => c.key === key)) return;
      if (/^(tranches|morceaux)$/.test(forme) && rayon(key) !== 'fruits-legumes') return;
      coupes.push({ key, forme: formeSensee(forme, key), taille: null, men, nom: true });
    });
  }
  return { coupes, efface, objets };
}

/** La forme est-elle dite avant le prochain aliment ? (« couper les tiges de céleri en tronçons ») */
function formeSuit(mots, k) {
  for (let n = k + 1; n < mots.length; n++) {
    if (mots[n].type === 'forme') return true;
    if (mots[n].type && !/^(virgule|part)$/.test(mots[n].type)) return false;
  }
  return false;
}

/* --------------------------------------------------- geste --------------------------------------------------- */

const GESTES = [
  [
    'couper',
    /^(?:coup|decoup|recoup|taill|detaill|eminc|hach|cisel|rap|tranch|ecras|concass|fend|ouvr|effil|denoyaut|epepin|evid)(?:er|re|ir|ez)$/,
  ],
  ['ajouter', /^(?:ajout|incorpor|vers|mouill|arros|delay|remett|rajout|joind|deglac|nou)(?:er|re|ez)$/],
  [
    'cuire',
    /^(?:cui|fri|rot|sais|dor|rissol|chauff|rechauff|prechauff|port|mijot|bouill|poel|grill|fond|braise?|toast|torrefi|revenir|blanch|reduire|pocher|poch|saut|su|brais|caramelis|flamb|gratin|plong|roussir|fremir|suer|confire)(?:re|er|ir|ez|issez)?$/,
  ],
  ['four', /^enfourn(?:er|ez)$/],
  ['repos', /^(?:repos|refriger|marin|refroid|tremp|lev|infus|tied|gonfl|congel|degorg)(?:er|ir|ez)$/],
  ['servir', /^(?:serv|dress|degust)(?:ir|er|ez)$/],
];
const REPOS =
  /\b(?:laisser|laissez|faire|faites|mettre|mettez|placer|placez|reserver|reservez|garder)\b[^.;]{0,45}?\b(?:reposer|refroidir|tiedir|mariner|lever|infuser|gonfler|tremper|prendre|macerer|fermenter|secher|degorger|dessaler|au frais|au refrigerateur|au congelateur|au froid)\b/;

function gesteDe(txt, coupes, nLignes) {
  const { s } = txt;
  const mots = s.match(/[a-z]+|[.;]/g) || [];
  let neutre = false;
  for (let n = 0; n < mots.length; n++) {
    const w = mots[n];
    if (/^prechauff/.test(w)) {
      neutre = true;
      while (n < mots.length - 1 && !/^[.;]$/.test(mots[n + 1]) && !estInfinitif(mots[n + 1])) n++;
      continue;
    }
    if (/^(?:laisser|laissez|faire|faites|mettre|mettez|placer|placez)$/.test(w)) {
      const reste = mots.slice(n).join(' ').split(/[.;]/)[0];
      const r = REPOS.exec(reste);
      if (r && r.index === 0) return 'repos';
      continue;
    }
    if (!estInfinitif(w)) continue;
    // « avant de servir », « pour décorer », « sans cuire » : pas le geste de l'étape
    if (/^(?:avant|pour|sans|afin)$/.test(mots[n - 1] || '')) continue;
    if (mots[n - 1] === 'de' && /^(?:avant|afin|moment)$/.test(mots[n - 2] || '')) continue;
    const g = GESTES.find(([, re]) => re.test(w));
    if (!g) {
      neutre = true;
      continue;
    }
    const fin = s.slice(s.indexOf(w)).split(/[,;]|\. /)[0];
    if (/^tremp/.test(w) && !/\d+ ?(?:min|h)|heure|nuit|\beau\b/.test(fin)) {
      neutre = true; // « tremper dans la sauce »
      continue;
    }
    if (g[0] === 'cuire' && /\bau four\b|\b(?:1\d\d|2\d\d) ?°/.test(fin) && !/huile|eau/.test(fin)) return 'four';
    if (g[0] === 'ajouter' && !nLignes && /\bau four\b|\benfourn/.test(s)) return 'four';
    if (g[0] === 'couper' && !coupes.length && !/^(?:denoyaut|epepin|evid)/.test(w)) {
      neutre = true; // « couper le feu », « couper le gâteau en parts »
      continue;
    }
    return g[0];
  }
  if (/\bau four\b/.test(s) && !/prechauffer/.test(s)) return 'four';
  if (neutre && /^ *(?:parsem|saupoudr|assaisonn|sal|poivr)(?:er|ez)\b/.test(s)) return 'ajouter';
  return 'autre';
}

/* --------------------------------------------------- recette --------------------------------------------------- */

const paragraphe = (s, i, j) => s.slice(i, j).lastIndexOf('(') > s.slice(i, j).lastIndexOf(')');

const cleDe = (x) => (typeof x === 'string' ? x : estObjet(x) && typeof x.key === 'string' ? x.key : null);

/**
 * Coupes d'une recette, étape par étape.
 * frSteps : étapes en français ; ingredients : [{ key }] ou [key] ; nomFr : (key) -> nom français (ou table)
 * -> [{ geste, lignes: [{ key, forme, nouvelle, taille, premiere }] }], aligné sur frSteps.
 * Une forme demandée reste celle de l'aliment aux étapes suivantes, jusqu'à la prochaine coupe.
 */
export function coupesDeRecette(recette) {
  const { frSteps, ingredients, nomFr } = estObjet(recette) ? recette : {};
  const etapes = arr(frSteps);
  const vide = () => ({ geste: 'autre', lignes: [] });
  let aliments = [];
  let cles = [];
  try {
    cles = [...new Set(arr(ingredients).map(cleDe).filter(Boolean))];
    aliments = cles.map((key) => {
      const nom =
        typeof nomFr === 'function' ? nomFr(key) : estObjet(nomFr) ? nomFr[key] : null;
      const texte = typeof nom === 'string' && nom ? nom : key.replace(/-/g, ' ');
      return { key, motifs: motifsDe(key, texte), finE: /é(?:e|s|es)?(?![a-zà-ÿ])/i.test(texte.normalize('NFC')) };
    });
  } catch (_e) {
    return etapes.map(vide);
  }
  const etat = new Map(); // key -> { forme, taille }
  const vus = new Set();
  let objets = [];
  return etapes.map((etape) => {
    try {
      const txt = preparer(etape);
      const mentions = mentionsDe(txt, aliments, cles);
      // « les légumes » : ceux déjà préparés s'il y en a, sinon tous
      const seuls = new Set(mentions.filter((x) => !x.groupe).flatMap((x) => x.cles));
      mentions.forEach((x) => {
        if (!x.groupe) return;
        // « les légumes en gros morceaux (carottes, navets) » : la liste est dite
        const dits = mentions.filter(
          (y) => !y.groupe && y.i > x.j && y.i - x.j < 200 && paragraphe(txt.s, x.j, y.i)
        );
        if (dits.length > 1) {
          x.cles = [...new Set(dits.flatMap((y) => y.cles))];
          return;
        }
        const vusAvant = x.cles.filter((k) => vus.has(k));
        x.cles = (vusAvant.length ? vusAvant : x.cles).filter((k) => !seuls.has(k));
      });
      const lu = analyser(txt, mentions, objets.length === 1 ? objets : []);
      objets = lu.objets;
      const nouvelles = new Map();
      lu.coupes.forEach((c) => {
        const avant = nouvelles.get(c.key);
        if (avant && avant.forme && !c.forme) return;
        // « couper en morceaux, cuire, puis écraser » : on montre la coupe, on retient l'écrasé pour la suite
        if (avant && avant.forme && c.forme === 'ecrase') {
          avant.ensuite = 'ecrase';
          return;
        }
        nouvelles.set(c.key, c);
      });
      const lignes = [];
      const deja = new Set();
      mentions.forEach((x) =>
        x.cles.forEach((key) => {
          if (deja.has(key)) return;
          deja.add(key);
          const c = nouvelles.get(key);
          const e = etat.get(key);
          let nouvelle = false;
          // « des morceaux de carotte » ne change rien ; « des rondelles de banane » après une banane écrasée, si
          const rappel = c && c.nom && e && e.forme && (e.forme !== 'ecrase' || c.forme === 'morceaux');
          if (c && !rappel) {
            const pareil = !!e && !!e.forme && (e.forme === c.forme || !c.forme) && !c.taille;
            nouvelle = !!c.forme && !pareil;
            if (!pareil) etat.set(key, { forme: c.forme, taille: c.taille });
          }
          const f = etat.get(key);
          if (c && c.ensuite) etat.set(key, { forme: c.ensuite, taille: null });
          lignes.push({
            key,
            forme: f ? f.forme : null,
            nouvelle,
            taille: f && f.forme ? f.taille : null,
            premiere: !vus.has(key),
          });
        })
      );
      lignes.forEach((l) => vus.add(l.key));
      lu.efface.forEach(({ key }) => etat.delete(key));
      return { geste: gesteDe(txt, lu.coupes, lignes.length), lignes };
    } catch (_e) {
      return vide();
    }
  });
}

/* --------------------------------------------------- couleurs --------------------------------------------------- */

// dessus (face coupée), cote (peau ou tranche dans l'ombre), clair (cœur, reflets)
const COULEURS = {
  carotte: '#F58A2B #D96C12 #FBB066',
  courgette: '#EEF3BF #3F8A35 #CDD88A',
  navet: '#FFFDF4 #D9CFB0 #C2B791',
  oignon: '#FBF3E4 #D9B98A #FFFBF2',
  'oignon-rouge': '#F3DDEE #A2467F #FBF3FA',
  'oignon-nouveau': '#CFE6A5 #6FA544 #F5FAE8',
  'oignon-vinaigre': '#F6EFDD #D8C9A2 #FFFBF0',
  echalote: '#F0DCEA #A9698F #FBF1F8',
  ail: '#FBF6E8 #DCD0B2 #FFFDF6',
  poireau: '#DDEBB8 #7FAE57 #F4F8E4',
  'pomme-de-terre': '#F7E3A0 #D2B269 #FCF1C9',
  'patate-douce': '#F0964A #C76A2B #F8B983',
  aubergine: '#F4EFD6 #5A2E63 #DCD2A8',
  poivron: '#E3392F #B4221C #F47C6E',
  tomate: '#E8463A #C22D24 #F58C7C',
  'tomate-cerise': '#EA4A3B #C52F25 #F79383',
  'tomate-verte': '#A9C65A #7A9C37 #D5E3A0',
  'tomate-sechee': '#A8332A #7C211C #C85C4C',
  concombre: '#DDEDB5 #3E7F3A #F2F8DC',
  'cornichon-frais': '#CFE2A0 #4F8638 #EAF3CD',
  cornichon: '#B7C766 #6E8432 #DCE5A3',
  champignon: '#F5EBDD #CDB79C #FFF9F0',
  shiitake: '#EFE0C8 #8A5A36 #FAF2E3',
  cepe: '#F3E6CB #9B6A3C #FCF5E4',
  girolle: '#F2B544 #CC8A22 #F9D588',
  'champignon-noir': '#5B4638 #33261E #80675A',
  epinard: '#4F9A43 #2F6E2B #8CC47A',
  salade: '#A5D165 #6FA33A #DCEFB4',
  roquette: '#5EA046 #3A752C #9CCB85',
  cresson: '#5A9F4A #35732D #97C988',
  brocoli: '#5DA547 #37752E #9CCB7E',
  'chou-fleur': '#FBF6E6 #D8CDAE #FFFDF5',
  chou: '#E6F0C4 #AEC67E #F7FAE6',
  'chou-vert': '#A9CF76 #5F9340 #DCECB9',
  'chou-rouge': '#8E3F87 #5F2560 #D9A9D4',
  'chou-chinois': '#EDF3CC #A9C873 #FAFCEB',
  'chou-bruxelles': '#A8CB66 #6A9638 #E0ECB4',
  'chou-kale': '#4F8E48 #2D5F2C #8DBB82',
  'pak-choi': '#EAF3D2 #5B9A48 #FAFDF0',
  blette: '#EDF3DC #4F9443 #FAFCF2',
  endive: '#FBF7DC #D9D58A #FFFDF0',
  'haricot-vert': '#6DB04B #41802E #A6D486',
  'asperge-verte': '#8FBF5B #5A8A35 #C4DF9E',
  courge: '#F6A63C #D07F1E #FBC981',
  potiron: '#F2902F #C96A17 #F9BB78',
  potimarron: '#F29A38 #C94F1D #F9C27E',
  betterave: '#9C1F4E #6C1136 #C65480',
  radis: '#FFF6F6 #D93A62 #FFFFFF',
  panais: '#F8EDCB #D3BF8B #FDF8E6',
  'celeri-rave': '#F8F2DC #CFC199 #FEFBF0',
  'celeri-branche': '#C9E09A #86AE55 #EAF4D0',
  fenouil: '#EFF5DA #AECB86 #FBFDF1',
  rutabaga: '#F5DC9A #B98A5C #FBEDC6',
  topinambour: '#F8F0DB #B99A79 #FEFAEE',
  salsifis: '#F8F2E2 #6B5440 #FEFBF3',
  artichaut: '#D5DDA2 #7E9A54 #EEF2CF',
  'coeur-artichaut': '#DDE0AC #A3A964 #F1F3D3',
  gombo: '#A9CC72 #5F9140 #E3EFC4',
  plantain: '#F8E09A #C9A33F #FDF1C8',
  manioc: '#FFFCF2 #8B6545 #FFFFFF',
  igname: '#FBF4E2 #8A6A4D #FFFCF3',
  taro: '#F1EAF0 #8C6B58 #FBF7FA',
  'epi-mais': '#F9CF3F #D7A51F #FDE68B',
  'racine-lotus': '#F7ECD8 #CDB08C #FDF8EE',
  chouchou: '#DDEBB4 #8DB45A #F3F8DE',
  christophine: '#DDEBB4 #8DB45A #F3F8DE',
  'papaye-verte': '#E7F0C4 #6E9B45 #F8FBE6',
  'fruit-a-pain': '#FBF3D4 #8FA552 #FFFBEC',
  'jacquier-vert': '#F1E8C6 #C2B27E #FBF6E2',
  nopal: '#8DBB5E #55863A #C2DDA0',
  gingembre: '#F6E1A0 #C49A5B #FCF0C9',
  citronnelle: '#EFF1C8 #B3BE74 #FAFBE6',
  'piment-frais': '#E23A2C #AE1F17 #F3EBC0',
  'pimientos-padron': '#7DB44F #4C8130 #C2DFA2',
  'piments-sees': '#8E2A20 #5E1914 #B7574A',
  persil: '#4E9E3F #2E6E28 #8CC97C',
  coriandre: '#59A745 #357628 #98D085',
  basilic: '#4C9A3D #2C6A26 #8AC67A',
  menthe: '#56AA6A #2F7543 #97D3A6',
  ciboulette: '#5CAE48 #37792B #9BD489',
  aneth: '#6AAE4B #42802F #A8D58D',
  'estragon-frais': '#5FA24A #3A732E #9CCB89',
  romarin: '#5F8A5A #3B5F3A #9CB996',
  sauge: '#8FAE88 #5F8060 #C2D5BC',
  'thym-frais': '#6E9455 #476637 #A9C594',
  oseille: '#5EA848 #38752C #9CD088',
  citron: '#FBE36A #E3BD22 #FFF6BC',
  'citron-vert': '#CBE57A #6FA82E #EFF8C8',
  'citron-confit': '#EEC63E #C0922A #F8E08A',
  orange: '#FBA63A #E27E16 #FFD08E',
  clementine: '#FB9A2E #DF7312 #FFC787',
  pamplemousse: '#F58374 #F0B04A #FBB9AE',
  avocat: '#DDE48A #4C6B2E #F3F3B4',
  pomme: '#FBF3D3 #D2402F #FFFBEA',
  poire: '#FBF5DA #B7C255 #FFFCEC',
  coing: '#F9ECB6 #DDBB3C #FDF6D8',
  banane: '#FBEFC0 #EBC63B #FFF9E0',
  fraise: '#EF4A4A #C8262C #FBC0B8',
  framboise: '#E54470 #B8244E #F48FAA',
  mangue: '#FBB531 #E08A1B #FDD485',
  ananas: '#FBDD5C #C99A2B #FEEFA6',
  abricot: '#FBAA45 #E5802A #FDCF94',
  peche: '#FBC46C #E87B4C #FEE2AE',
  nectarine: '#FBC062 #D8483A #FEDFA8',
  prune: '#F0B95A #6B2F63 #F8DB9F',
  mirabelle: '#F8CB4B #DDA024 #FCE394',
  cerise: '#C5213B #8A1026 #E8677B',
  figue: '#D9607A #5B3560 #F3B4B0',
  kiwi: '#9CCB3B #8A6B42 #E6F1B4',
  melon: '#FBAE5E #C9BD7C #FDD3A3',
  pasteque: '#EF4B50 #3F8A3B #F9A09F',
  raisin: '#B9CC63 #869C36 #E2EBB0',
  rhubarbe: '#E99A9C #B9364A #F7D3CC',
  kaki: '#F98A2C #D8641A #FCB978',
  litchi: '#FBF6F2 #C24A4E #FFFFFF',
  grenade: '#D22B45 #97152B #EE7F8F',
  // viandes et poissons
  'poulet-filet': '#F6CDBB #DDA08A #FCE6DB',
  'cuisse-poulet': '#EFBDA6 #D0896E #F9DBCD',
  'dinde-escalope': '#F4C5B4 #D89985 #FBE1D6',
  agneau: '#C8524B #96332F #E58E85',
  'gigot-agneau': '#C8524B #96332F #E58E85',
  veau: '#E9A396 #C47566 #F6CDC3',
  'escalope-veau': '#EBA99C #C67A6B #F7D1C8',
  lapin: '#EFBBAA #CC8A77 #F9DCD1',
  'porc-filet': '#EDA99C #CB7B6D #F8D2C9',
  'porc-echine': '#E8988B #C26C5F #F7D0C6',
  'poitrine-porc': '#EFA79A #C87768 #FBE6DD',
  'jambon-blanc': '#F6BDBB #DC918F #FCE0DE',
  'jambon-cru': '#BF4A48 #8E2C2D #EFB9B0',
  bacon: '#D0675A #A04034 #F6D5C4',
  chorizo: '#C23A24 #8E2113 #EB8A66',
  saucisse: '#E0A08A #B56C54 #F1CBBB',
  'saucisse-fumee': '#C9705A #94432F #E6A48F',
  'magret-canard': '#B8413C #7E2523 #F0CDB4',
  'foie-volaille': '#8F4038 #63261F #B66E63',
  saumon: '#FA8F6B #DE6A46 #FDC3AC',
  'saumon-fume': '#F97F55 #DB5B33 #FDB99C',
  truite: '#F9A183 #DB7755 #FCCDBB',
  'steak-thon': '#B9384A #842234 #DE7F8B',
  crevette: '#FBA98A #E5795A #FEDACB',
  gambas: '#FBA07E #DE6D4C #FED4C3',
  homard: '#F27A56 #C9452A #FCD8C8',
  langouste: '#F27A56 #C9452A #FCD8C8',
  langoustine: '#F9A183 #DB6F4E #FED9CC',
  calamar: '#FBF3EE #DCC6BE #FFFFFF',
  poulpe: '#D98A92 #8E4555 #F6DADA',
  // crèmerie
  oeuf: '#FDFBF4 #E2DCC8 #F9C33A',
  beurre: '#FBE487 #E2BE4C #FEF3BF',
  'beurre-demi-sel': '#FBE487 #E2BE4C #FEF3BF',
  mozzarella: '#FFFDF6 #E3DCC8 #FFFFFF',
  feta: '#FFFEFA #DFDAC9 #FFFFFF',
  tofu: '#FBF6E6 #DDD2B3 #FFFDF6',
  'tofu-fume': '#EFD9B0 #B98A54 #FAEED4',
  tempeh: '#E9D9B4 #B79E6C #F7EED6',
  halloumi: '#FDF9EA #DCD0AC #FFFEF8',
  paneer: '#FFFBEE #DDD3B6 #FFFFFF',
  cheddar: '#F9A93A #DB8220 #FCCF87',
  roquefort: '#F6F2DF #7E9A9C #FEFCF2',
  gorgonzola: '#F6F2DF #7E9A9C #FEFCF2',
  // épicerie et boulangerie
  'chocolat-noir': '#5C3422 #3A1E12 #83533C',
  'chocolat-blanc': '#F8ECCB #DCC790 #FDF7E5',
  olives: '#8C9A44 #5F6B28 #BEC987',
  noix: '#D9AE78 #9C6B3B #EED2AC',
  noisette: '#E3BD8B #A6733F #F3DDBE',
  amande: '#F3E2C2 #A9693A #FBF2DF',
  pistache: '#B5C765 #7F9240 #DCE5A9',
  cacahuete: '#E8C68F #B98B4E #F5E1BF',
  'noix-de-cajou': '#F1DDB2 #CDAE74 #FAF0D7',
  'noix-pecan': '#B87840 #7D4A20 #DBA974',
  chataigne: '#EFD59E #9A6233 #F8E8C6',
  datte: '#8E4B26 #5E2D14 #B87A50',
  pruneau: '#4A2A3A #2C1722 #74505F',
  'abricot-sec': '#EF8F2E #C46A17 #F8BA78',
  'raisins-secs': '#7B4A3A #4F2C22 #A67765',
  'pousses-bambou': '#F8EAB8 #D6BE76 #FDF6DA',
  capres: '#7F8F45 #56642B #B3C07F',
};
const PAR_RAYON = {
  'fruits-legumes': '#B9D77A #7FA545 #E2F0C0',
  'viandes-poissons': '#E9A396 #C47566 #F6CDC3',
  cremerie: '#FBEBB2 #DFC576 #FEF7DA',
  epicerie: '#E3C08C #B28A52 #F3DFC0',
  boulangerie: '#F6E2B8 #C98F4B #FCF1D8',
  surgeles: '#B9D77A #7FA545 #E2F0C0',
  boissons: '#F0D9A0 #CFAE66 #FAEFD0',
};
const BOEUF = '#B8403A #862725 #DC7F75';
const POISSON_BLANC = '#FBF3EC #DCC8BB #FFFFFF';

/** Couleurs naturelles d'un aliment coupé : { dessus, cote, clair }. Aliment inconnu : celles de son rayon. */
export function couleursDe(key) {
  const k = typeof key === 'string' ? key : '';
  const possede = (o, x) => Object.prototype.hasOwnProperty.call(o, x);
  const r = possede(INGREDIENTS, k) ? rayon(k) : null;
  const t =
    (possede(COULEURS, k) && COULEURS[k]) ||
    (/boeuf|entrecote|chevreuil|sanglier/.test(k) && BOEUF) ||
    (/porc/.test(k) && r === 'viandes-poissons' && COULEURS['porc-filet']) ||
    (POISSONS.has(k) && POISSON_BLANC) ||
    (r && PAR_RAYON[r]) ||
    PAR_RAYON['fruits-legumes'];
  const [dessus, cote, clair] = t.split(' ');
  return { dessus, cote, clair };
}
