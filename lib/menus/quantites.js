// Quantité de chaque aliment À CETTE ÉTAPE, et non le total de la recette : « 2 cuillères d'huile » sur 5 = 2/5.
// Pur : ni React, ni réseau, ni stockage ; aucune fonction ne lève. On lit le texte FRANÇAIS des étapes, les
// aliments cités viennent de coupes.js. Règle : dans le doute null (aucune quantité), jamais un nombre faux.
import INGREDIENTS from '../../data/menus/ingredients.json';
import { lireRecette, preparer } from './coupes';
import { premierePhrase } from './phrases';
import { formatQty, scaleIngredients } from './scaling';
import { arr, estObjet } from './util';

/* ------------------------------------------------- mesures ------------------------------------------------- */

const ML_CS = 15;
const ML_CC = 5;
const ML_VERRE = 200;

// Grammes d'une cuillère à soupe rase ; la cuillère à café en vaut le tiers.
const G_CS = {
  sucre: 13,
  'sucre-roux': 13,
  'sucre-glace': 9,
  farine: 9,
  'farine-complete': 9,
  'farine-riz': 9,
  'farine-pois-chiches': 9,
  maizena: 9,
  cacao: 7,
  beurre: 14,
  'beurre-demi-sel': 14,
  saindoux: 14,
  'graisse-canard': 14,
  miel: 20,
  confiture: 20,
  'concentre-tomate': 16,
  moutarde: 15,
  tahini: 15,
  'beurre-cacahuete': 16,
  'fromage-blanc': 15,
  yaourt: 15,
  'yaourt-grec': 15,
  mascarpone: 15,
  mayonnaise: 14,
  ketchup: 16,
  parmesan: 6,
  'fromage-rape': 6,
  chapelure: 7,
  semoule: 11,
  riz: 14,
  sesame: 9,
  sel: 17,
  'levure-boulangere': 9,
  levure: 12,
  'amande-poudre': 7,
  'noix-coco-rapee': 6,
  capres: 9,
  persil: 4,
  coriandre: 4,
  ciboulette: 4,
  menthe: 4,
  basilic: 4,
  aneth: 4,
};
const HUILE = /^huile-/;
const LIQUIDE =
  /^(?:huile-|vinaigre|vin-|lait$|lait-(?!en-poudre|concentre)|creme$|creme-(?!marrons)|boisson|jus-|sauce-soja|tamari|nuoc-mam|eau-|rhum|cognac|madere|biere|cidre|bouillon-|coulis|mirin)/;
// Poids courant d'une pièce, pour les aliments que la recette compte en grammes : sert seulement à refuser
// « 1 oignon » quand la liste en prévoit trois.
const POIDS = {
  oignon: 100,
  'oignon-rouge': 100,
  carotte: 100,
  tomate: 120,
  courgette: 200,
  aubergine: 250,
  poivron: 160,
  pomme: 150,
  poire: 150,
  orange: 180,
  banane: 120,
  echalote: 25,
  'pomme-de-terre': 150,
  poireau: 180,
  navet: 120,
  mozzarella: 125,
  kiwi: 80,
};

const ficheDe = (key) => (estObjet(INGREDIENTS[key]) ? INGREDIENTS[key] : {});
// Se verse en plusieurs fois sans le dire : le total n'est jamais répété d'étape en étape.
const DIVISIBLE =
  /^(?:sucre|farine|beurre|miel|huile|parmesan$|fromage-rape$|chapelure|cacao$|glacons$|saindoux|fecule|sirop|chocolat-blanc$)/;
const ENTIER = /^(?:bouillon|laurier|agar|escargots|crozets|noix-pecan|chataigne)/;
const assaisonnant = (key) =>
  DIVISIBLE.test(key) || (ficheDe(key).pantry === true && !ENTIER.test(key));

const MOTS = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  quinze: 15,
  seize: 16,
  vingt: 20,
  trente: 30,
  demi: 0.5,
  demie: 0.5,
  '½': 0.5,
  '¼': 0.25,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
};
const N =
  '(?<![a-z0-9.,/])(\\d+ ?/ ?\\d+|\\d+(?:[.,]\\d+)? ?[½¼¾]|\\d+(?:[.,]\\d+)?|[½¼¾⅓⅔]|(?:un |une )?demie?|une?|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|seize|vingt|trente)';

function nombre(t) {
  const x = String(t).trim();
  const f = /^(\d+) ?\/ ?(\d+)$/.exec(x);
  if (f) return Number(f[2]) > 0 ? Number(f[1]) / Number(f[2]) : NaN;
  const m = /^(\d+(?:[.,]\d+)?) ?([½¼¾])$/.exec(x);
  if (m) return Number(m[1].replace(',', '.')) + MOTS[m[2]];
  const w = x.replace(/^une? (?=demi)/, '');
  return MOTS[w] !== undefined ? MOTS[w] : Number(w.replace(',', '.'));
}

const CUILLERE =
  '(?:cuill(?:ere|eree)s?|c\\.)(?: (?:rases?|bombees?|pleines?))?(?: ?a\\.? ?(?:soupe|cafe|the|dessert|s\\.?|c\\.?)(?![a-z]))?';
const UNITE = `(?:c[sc]|kilogrammes?|kilos?|kg|grammes?|gr|g|millilitres?|ml|centilitres?|cl|decilitres?|dl|litres?|l|${CUILLERE})(?![a-z])`;
const TAILLES =
  '(?:(?:petite?s?|grosse?s?|gros|grande?s?|belles?|beaux|bonnes?|bons?|genereuses?|moyenne?s?|fines?|longues?) )?';
const DE = "(?:de la |de l'|des |du |de |d')";
const ADJ =
  '(?:(?:petite?s?|gros|grosses?|grande?s?|beaux?|belles?|bonnes?|bons?|fraiches?|frais|jeunes?|moyenne?s?|fines?|tres|bien|autres?|vraie?s?|meme) )*';

/** Unité lue -> { dim: 'g'|'ml'|'cs'|'cc'|'cuillere', k }. */
function uniteDe(t) {
  if (/^c[sc]$/.test(t)) return { dim: t, k: 1 };
  if (/^(?:cuill|c\.)/.test(t)) {
    if (/ ?a\.? ?s(?:oupe|\.?$)/.test(t)) return { dim: 'cs', k: 1 };
    if (/ ?a\.? ?(?:cafe|the|c\.?$)/.test(t)) return { dim: 'cc', k: 1 };
    if (/dessert/.test(t)) return { dim: 'cc', k: 2 };
    return { dim: 'cuillere', k: 1 };
  }
  if (/^k/.test(t)) return { dim: 'g', k: 1000 };
  if (/^g/.test(t)) return { dim: 'g', k: 1 };
  if (/^m/.test(t)) return { dim: 'ml', k: 1 };
  if (/^c/.test(t)) return { dim: 'ml', k: 10 };
  if (/^d/.test(t)) return { dim: 'ml', k: 100 };
  return { dim: 'ml', k: 1000 };
}

/** Quantité du texte dans l'unité de la recette : { v, approx } ou null. */
function convertir(n, unite, key, vers) {
  let { dim } = unite;
  const x = n * unite.k;
  if (dim === 'cuillere') {
    if (vers === 'cs' || vers === 'cc') dim = vers;
    else if (vers === 'ml' && LIQUIDE.test(key)) dim = 'cs';
    else return null;
  }
  if (dim === vers) return { v: x, approx: false };
  if ((vers === 'kg' && dim === 'g') || (vers === 'l' && dim === 'ml'))
    return { v: x / 1000, approx: false };
  const spoon = (d) => d === 'cs' || d === 'cc';
  if (spoon(dim) && spoon(vers)) return { v: dim === 'cs' ? x * 3 : x / 3, approx: false };
  // tout passe par les grammes ou les millilitres
  const densite = HUILE.test(key) ? 0.92 : key === 'miel' ? 1.4 : LIQUIDE.test(key) ? 1 : null;
  const parCs = G_CS[key] || (densite ? densite * ML_CS : null);
  const enG = (d, q) =>
    d === 'g'
      ? q
      : d === 'ml'
        ? densite
          ? q * densite
          : null
        : parCs
          ? (q * parCs) / (d === 'cs' ? 1 : 3)
          : null;
  if (vers === 'ml' && spoon(dim)) return { v: x * (dim === 'cs' ? ML_CS : ML_CC), approx: true };
  if (spoon(vers) && dim === 'ml') return { v: x / (vers === 'cs' ? ML_CS : ML_CC), approx: true };
  const g = enG(dim, x);
  if (!(g > 0)) return null;
  if (vers === 'g') return { v: g, approx: true };
  if (vers === 'kg') return { v: g / 1000, approx: true };
  if (vers === 'ml' && densite) return { v: g / densite, approx: true };
  if (spoon(vers) && parCs) return { v: (g / parCs) * (vers === 'cs' ? 1 : 3), approx: true };
  const piece = Number(ficheDe(key).unitWeight);
  if (vers === 'u' && piece > 0) return { v: g / piece, approx: true };
  return null;
}

/* ---------------------------------------- quantité dite pour un aliment ---------------------------------------- */

const FRACTION = new RegExp(
  `(?:(?:^|[^a-z])(moitie)|(?:(deux|trois|2|3) )?(?:(?:dernier|premier|bon|petit)s? )?(?<![a-z])(tiers|quarts?))(?: restante?s?)? ${DE}(?:${N} )?${ADJ}$`
);
const RESTE = new RegExp(
  `(?:\\b(?:reste|restant|surplus) ${DE}(?:${N} )?|\\bl'autre (?!moitie)|\\b(?:les|aux|des) (?:\\d+ |deux |trois |quatre )?autres |\\b(?:derniere?s?|seconde?s?|deuxiemes?) )${ADJ}(?:(?:gousses?|cubes?|feuilles?|boules?|tranches?|filets?|jaunes?|blancs?|quartiers?|rondelles?|morceaux) ${DE})?${ADJ}$`
);
const RESTE_APRES =
  /^(?: (?!et |ou |avec |dans |sur )[a-z'-]+){0,3} (?:restante?s?|qui restent?)\b/;
const CUILLERE_SUIVANTE = new RegExp(
  `\\b(?:seconde?|deuxieme|derniere?|troisieme|autre) (${UNITE}) ${DE}${ADJ}$`
);
const MESURE = new RegExp(
  `${N}(?: ?(?:a|ou|-) ?${N})? ?${TAILLES}(${UNITE})( et demie?)?(?: (?:rases?|bombees?|pleines?|environ))? ?${DE}${ADJ}$`
);
const VAGUE = new RegExp(
  `(?:\\b(?:pincees?|filets?|traits?|peu|gouttes?|nuages?|soupcons?|pointes?|poignees?|lichettes?|voiles?|tours?|touches?|louches?|couches?|verres?|tasses?|bols?|noix|noisettes?|part(?:ie)?s?|dose|fond|exces|excedent|petits? morceaux?|cuill(?:ere|eree)s?|demi-cuill(?:ere|eree)s?|assez|trop|plus) ${DE}|\\bquelques |\\bplusieurs |\\bbeaucoup ${DE})(?:(?:quelques|la|le|les|l') ?)?${ADJ}(?:(?:feuilles?|brins?|tiges?|grains?|copeaux|rondelles?|tranches?|quartiers?|morceaux|cubes|des) ${DE})?$`
);
// « 2 rondelles de citron », « un bâtonnet de céleri » : une partie de l'aliment, sans mesure
const FORME_COMPTEE = new RegExp(
  `${N} ${ADJ}(?:rondelles?|quartiers?|lamelles?|batonnets?|morceaux?|cubes?|des|copeaux?|zestes?|lanieres?|brins?|branches?|pluches?|feuilles?|tiges?|grains?|moities?) (?:[a-z]+ )?${DE}${ADJ}$`
);
const TRANCHE = new RegExp(`${N} ${ADJ}(tranches?) (?:[a-z]+ )?${DE}${ADJ}$`);
// Contenant ou morceau qui se compte : « 2 gousses d'ail », « 4 filets de poulet »
const COMPTE = new RegExp(
  `(?:\\b(les|ces|leurs|aux|des) )?${N}(?: ?(?:a|ou|-) ?${N})? ${ADJ}(?:(gousses?|tetes?|jaunes?|blancs?|batons?|tiges?|cubes?|feuilles?|boules?|bottes?|bouquets?|boites?|sachets?|paquets?|filets?|escalopes?|paves?|cuisses?|branches?|buches?|disques?|abaisses?|rouleaux?|glacons?) (?:[a-z]+ )?${DE})?${ADJ}$`
);
const GARDE =
  /^[^.;]{0,60}?\b(?:(?:en |et |puis |,? ?)?(?:gard|reserv|conserv)(?:ant|er|ez)|sauf|moins|dont) (?:en )?(?:\d+(?![\d ]*(?:cm|mm|min|mn|h\b|heure|jour|semaine|mois|°))|une?\b|deux|trois|quatre|la moitie|le quart|un tiers|quelques|un peu)(?![^.;,]{0,25}\beau\b)/;
const PAR_PART =
  /\b(?:chacune?|chaque|par (?:verre|personne|assiette|bol|convive|tasse|portion|crepe|galette|piece|bocal|burger|part))\b/;
const PAR_PART_APRES = new RegExp(`^[^.;,]{0,40}${PAR_PART.source}`);
const TYPE =
  /\b(jus|zestes?|jaunes?|blancs?)(?: [a-z]+)? (?:et (?:le |la |les |l')?[a-z]+ )?(?:de la |de l'|de |des |du |d')(?:(?:une?|les?|deux|trois|quatre|cinq|six|\d+|demi|½) ?)*$/;
const JUS_COUPE =
  /\b(?:jus|zestes?)(?: [a-z]+)? (?:et (?:le |la |les |l')?[a-z]+ )?(?:de la |de l'|de |des |du |d')$/;

// Porte le nom de l'aliment sans l'être : « petit-lait », « petits-beurre », « crème anglaise ».
const PETIT = /\bpetits?[- ]$/;
const AUTRE_CREME =
  /^ (?:anglaise|patissiere|mousseline|diplomate|chiboust|brulee|renversee|catalane|glacee|d'amandes?\b|au beurre)/;
const autreChose = (key, s, men) =>
  (/^(?:lait|beurre)/.test(key) && PETIT.test(s.slice(Math.max(0, men.i - 8), men.i))) ||
  (/^creme/.test(key) && AUTRE_CREME.test(s.slice(men.j, men.j + 20)));
// « les demi-langoustes » : des moitiés déjà coupées, pas une demi-pièce.
const DES_DEMIS = /\b(?:les|des|ces|leurs|aux|autres|\d+|deux|trois|quatre|six|huit) demi-$/;
const DEMIS_COMPTES = /\b(\d+|deux|trois|quatre|six|huit) demi-$/;

// « huile de palme » quand la recette a aussi une « huile-palme » : c'est elle, pas l'huile de tournesol.
const TETE_PRECISE = /^(huile|farine|vinaigre|fecule) d(?:e |')([a-z]+)$/;
const clesPrecises = (men, s, totaux) => {
  const m = TETE_PRECISE.exec(s.slice(men.i, men.j));
  const precise = m && `${m[1]}-${m[2]}`;
  return precise && totaux.has(precise) ? [precise] : men.cles;
};
// « jusqu'à ce que la crème nappe la cuillère » avant toute crème : la crème anglaise en train de cuire.
const cremeCuite = (key, s, men) =>
  /^creme/.test(key) &&
  /\bque la $/.test(s.slice(Math.max(0, men.i - 8), men.i)) &&
  /^ (?:nappe|epaissi)/.test(s.slice(men.j, men.j + 10));

const lettresDe = (u) => (u || '').replace(/s$/, '');

/** Morceaux qui valent une pièce de la liste. */
function pieceDe(key, mot) {
  if (!mot) return true;
  const w = lettresDe(mot);
  if (key === 'ail' || key === 'gousse-vanille') return w === 'gousse';
  if (key === 'oeuf') return w === 'jaune' || w === 'blanc';
  if (key === 'bouillon') return w === 'cube';
  if (/^(?:laurier|gelatine|feuille-brick|pates-lasagne|galette-riz)$/.test(key))
    return w === 'feuille';
  if (key === 'citronnelle') return /^(?:baton|tige|branche)$/.test(w);
  if (/^pate-/.test(key)) return /^(?:rouleau|disque|abaisse)$/.test(w);
  return /^(?:magret|tete|boule|filet)$/.test(w);
}

/**
 * Ce que le texte dit de la quantité pour une citation.
 * -> { t: 'dit', f } fraction du total | { t: 'nb', n } pièces | { t: 'reste' } | { t: 'vague' } | { t: 'rien' }
 */
function quantiteDite(s, debut, men, key, total, unite, precedent) {
  let avant = s.slice(Math.max(debut, men.i - 90), men.i);
  const nom = s.slice(men.i, men.j);
  const apres = s.slice(men.j, men.j + 90);
  // le nom reconnu porte parfois son contenant (« gousse d'ail », « noix de beurre »)
  const dans = new RegExp(
    `^(gousses?|tetes?|noix|noisettes?|jaunes?|blancs?|feuilles?|cubes?|batons?|tiges?|branches?|filets?|escalopes?|tranches?|buches?|cuisses?|grains?|pousses?|cotes?|coeurs?|plaques?) ${DE}`
  ).exec(nom);
  if (dans) avant += dans[0];
  // après la parenthèse ouverte, une autre liste commence
  const vague = { t: 'vague' };
  const chacun =
    PAR_PART.test(avant) ||
    /\b(?:les|des|\d+|deux|quatre|six) (?:grands? |petits? |beaux )?(?:verres|flutes|coupes|tasses|mugs)\b/.test(
      avant
    ) ||
    PAR_PART_APRES.test(apres);
  const dit = (n, u) => {
    const c = convertir(n, u, key, unite);
    if (!c || !(c.v > 0)) return vague;
    return { t: 'dit', f: c.v / total, approx: c.approx, chacun, mesure: true };
  };
  // un cube dans la liste, un liquide dans le texte : « 5 cl de bouillon », « le reste du bouillon »
  if (
    key === 'bouillon' &&
    unite === 'u' &&
    !/\bcubes?\b|\btablettes?\b/.test(avant.slice(-25) + nom)
  )
    if (MESURE.test(avant) || RESTE.test(avant) || VAGUE.test(avant) || FRACTION.test(avant))
      return { t: 'hors' };
  if (GARDE.test(apres)) return vague;
  // « y poser 4 demi-œufs » : tout, sauf si le compte n'y est pas
  const demis = DEMIS_COMPTES.exec(avant);
  if (demis)
    return unite === 'u' && !chacun && nombre(demis[1]) / 2 < 0.95 * total ? vague : { t: 'rien' };
  let m = JUS_COUPE.exec(avant);
  // « 2 cuillères de jus de citron » : rien à dire du citron ; « le jus de la moitié du citron » se lit plus bas
  if (m) {
    const a = avant.slice(0, m.index);
    if (new RegExp(`(?:${UNITE}|\\bpeu|filet|trait|gouttes?|reste) ?${DE}$`).test(a))
      return /reste ?/.test(a.slice(-10)) ? { t: 'reste' } : vague;
    const f = /\b(moitie|tiers|quart) (?:du |de )$/.exec(a);
    if (f) return { t: 'dit', f: { moitie: 0.5, tiers: 1 / 3, quart: 0.25 }[f[1]] };
  }
  m = FRACTION.exec(avant);
  if (m) {
    // « garnir la moitié de la pâte, replier l'autre moitié » : un endroit, pas une quantité
    if (/^pate-|^tortilla|^galette|^feuille/.test(key) && /\bmoitie/.test(m[0]) && unite === 'u')
      if (total <= 1 || /\b(?:sur|garnir|couvrir|chaque) (?:la |une |l'autre )?moitie/.test(avant))
        return { t: 'rien', lieu: true };
    const part = m[1] ? 0.5 : (m[2] ? nombre(m[2]) : 1) / (/^tiers/.test(m[3]) ? 3 : 4);
    // « un tiers de lait chaud » : une proportion de la tasse, pas du total
    if (!m[4] && !m[1] && / (?:de |d')$/.test(m[0])) return vague;
    if (!m[4]) return { t: 'dit', f: part };
    return unite === 'u' ? { t: 'dit', f: (part * nombre(m[4])) / total } : vague;
  }
  m = CUILLERE_SUIVANTE.exec(avant);
  if (m) return dit(1, uniteDe(m[1]));
  if (RESTE.test(avant) || RESTE_APRES.test(apres)) return { t: 'reste' };
  m = MESURE.exec(avant);
  if (m) {
    // « 2 cuillères de l'huile de friture » : reprises dans l'huile déjà versée
    if (m[2] || (HUILE.test(key) && /^huile de friture/.test(s.slice(men.i, men.i + 16))))
      return vague;
    return dit(nombre(m[1]) + (m[4] ? 0.5 : 0), uniteDe(m[3]));
  }
  // « la farine (100 g) »
  m = new RegExp(`^(?: [a-z]+){0,2} ?\\((?:environ )?${N} ?(${UNITE})\\)`).exec(apres);
  if (m) return dit(nombre(m[1]), uniteDe(m[2]));
  if (
    VAGUE.test(avant) &&
    !/^(?:filets?|cuisses?)/.test(nom) &&
    !(/^noix/.test(key) && /noix (?:de |d')$/.test(avant))
  ) {
    // « 4 filets de cabillaud » est un compte, « un filet d'huile » non
    if (!/filets? (?:de |d')[a-z ]*$/.test(avant) || assaisonnant(key) || /citron/.test(key))
      return vague;
  }
  m = TRANCHE.exec(avant);
  if (m) {
    if (/^pain|baguette/.test(key) && unite === 'u' && key !== 'baguette')
      return { t: 'nb', n: nombre(m[1]), piece: true };
    return ficheDe(key).aisle === 'fruits-legumes' ? vague : { t: 'nb', n: nombre(m[1]) };
  }
  m = FORME_COMPTEE.exec(avant);
  if (m && !pieceDe(key, (/([a-z]+) (?:de |d')[^ ]*$/.exec(m[0].trim() + ' ') || [])[1] || 'x')) {
    const mot =
      /(feuilles?|tiges?|branches?|cubes?) (?:[a-z]+ )?(?:de la |de l'|des |du |de |d')/.exec(m[0]);
    if (!mot || !pieceDe(key, mot[1])) return vague;
  }
  m = COMPTE.exec(avant);
  if (m) {
    if (m[3]) return vague;
    const n = nombre(m[2]);
    const piece = unite === 'u' && pieceDe(key, m[4]);
    // « 2 œufs et 1 blanc »
    if (
      !(n > 0) ||
      (key === 'oeuf' && /^ et (?:\d+|une?|deux|trois) (?:jaunes?|blancs?)\b/.test(apres))
    )
      return vague;
    return {
      t: 'nb',
      n,
      piece,
      tous: !!m[1],
      chacun,
      centre: /^ au (?:centre|milieu)/.test(apres),
    };
  }
  // « 2 cuillères d'huile et de vinaigre », « la moitié du thym et du sel » : partagé, mais comment ?
  if (precedent && precedent.dite && precedent.dite.t !== 'rien') {
    const lien = s.slice(precedent.j, men.i);
    if (/^(?:,| et|, et) (?:de |d')$/.test(lien) && precedent.dite.t !== 'nb') return vague;
    if (
      /^(?:,| et|, et) (?:du |de la |de l'|des )$/.test(lien) &&
      (precedent.dite.t === 'reste' || precedent.partage)
    )
      return { t: 'rien', herite: precedent.dite.t === 'reste' ? 'reste' : precedent.dite.f };
  }
  return { t: 'rien' };
}

/* --------------------------------------------- rôle d'une citation --------------------------------------------- */

// Déjà dans le plat : on en parle sans en ajouter.
const RAPPEL_AVANT =
  /(?:\b(?:jusqu'a ce qu(?:e|')|quand|lorsqu(?:e|')|des qu(?:e|')|une fois|pendant qu(?:e|')|tant qu(?:e|')|si|sans|que|qu'|autour|hors) ?(?:de |d')?(?:la |le |les |l')?|\b(?:retirer|enlever|oter|remettre|retourner|egoutter|rincer|remuer|reprendre|sortir|jeter|laisser|eponger|secouer|recuperer|effilocher|decouper|surveiller|repartir) (?:la |le |les |l')?)$/;
const RAPPEL_APRES =
  /^ (?:fondue?s?|refroidie?s?|tiedie?s?|cuite?s?|infusee?s?|ramollie?s?|tamisee?s?|clarifiee?s?|caramelisee?s?|parfumee?s?|reservee?s?|egouttee?s?|chaude?s? de la|mousse|fond\b|fument|dore|devien|soit|soient|est\b|sont\b)/;
// Tout l'aliment passe par là avant d'être partagé.
const PREPARE_AVANT =
  /\b(?:eplucher|peler|laver|rincer|nettoyer|essuyer|couper|decouper|detailler|tailler|emincer|hacher|ciseler|raper|trancher|ecraser|concasser|zester|casser|separer|denoyauter|equeuter|effeuiller|peser|tamiser|preparer|cuire|egoutter|fondre|ramollir|torrefier|griller|battre|fouetter|tremper|decongeler|ecosser|blanchir|cuisez|coupez|epluchez) (?:[a-z' ]{0,18}(?:, | et ))?(?:la |le |les |l')?(?:(?:\d+|deux|trois|quatre) )?(?:[a-z]+ (?:de |d'|du ))?$/;

const IMPLICITES = [
  [/\b(?:re)?sal(?:er|ez)\b/g, /^sel$/],
  [/\b(?:re)?poivr(?:er|ez)\b/g, /^poivre$/],
  [/\bbeurr(?:er|ez)\b/g, /^beurre/],
  [/\bfarin(?:er|ez)\b/g, /^farine/],
  [/\bhuil(?:er|ez)\b/g, /^huile-/],
  [/\bsucr(?:er|ez)\b/g, /^sucre/],
];

const typeDe = (avant, nom, key) => {
  const m = TYPE.exec(avant) || /^(jaunes?|blancs?) d/.exec(nom);
  if (!m) return '';
  const t = lettresDe(m[1]);
  if (key === 'oeuf') return t === 'jaune' || t === 'blanc' ? t : '';
  return t === 'jus' || t === 'zeste' ? t : '';
};

/* ------------------------------------------------- partage ------------------------------------------------- */

/** Fraction sûre : 1 à un arrondi près, null si elle dépasse le total. */
const borne = (f, approx) => {
  if (!(f > 0) || f > (approx ? 1.35 : 1.05)) return null;
  return f > (approx ? 0.97 : 0.95) ? 1 : f;
};

/**
 * Part de chaque citation d'un même aliment, dans l'ordre du texte : remplit e.part (0..1 ou null).
 * e : { n (étape), dite, prep, rappel, groupe }
 */
function partager(evs, key, total, { seul, verres } = {}) {
  const divisible = assaisonnant(key);
  if (!evs.length) return;
  // tout est à la même étape (« la moitié…, puis le reste ») : l'aliment y passe en entier
  if (
    evs.every((e) => e.n === evs[0].n) &&
    evs.some((e) => e.dite.t === 'rien' || (e.dite.t === 'reste' && evs.length > 1))
  ) {
    evs.forEach((e) => (e.part = 1));
    return;
  }
  // « le reste des oignons et des carottes » : le reste aussi, si une part de carottes est déjà partie
  evs.forEach((e, r) => {
    const h = e.dite.herite;
    if (!h) return;
    const special = (x) => /^(?:dit|reste)$/.test(x.dite.t);
    if (h === 'reste') e.dite = { t: evs.slice(0, r).some(special) ? 'reste' : 'rien' };
    else e.dite = evs.slice(r + 1).some(special) ? { t: 'dit', f: h } : { t: 'vague' };
  });
  // « verser la moitié de la crème » après l'avoir cuite ou montée : c'est la préparation, pas la brique
  if (/^creme/.test(key))
    evs.forEach((e, r) => {
      const partage = e.dite.t === 'reste' || (e.dite.t === 'dit' && !e.dite.mesure);
      if (partage && evs.slice(0, r).some((x) => x.dite.t === 'rien')) e.dite = { t: 'vague' };
    });
  // « casser un œuf au centre », « ajouter 2 glaçons » : répété pour chacun, sans le dire
  if (seul && evs.length === 1) {
    const [e] = evs;
    const d = e.dite;
    const n = d.t === 'nb' && d.piece ? total / d.n : d.t === 'dit' && d.mesure ? 1 / d.f : 0;
    const rond = n > 1.9 && n < 12.1 && Math.abs(n - Math.round(n)) < 0.03;
    if (rond && (verres || (d.n === 1 && /^(?:oeuf|galette|tortilla|pate-)/.test(key)))) {
      e.part = 1;
      return;
    }
    if (d.t === 'nb' && d.piece && d.n === 1 && !d.chacun && total >= 2) e.dite = { t: 'vague' };
  }
  // « cuire les œufs », puis « garnir d'un œuf » chaque galette : ce sont les mêmes
  if (/^(?:oeuf|galette|tortilla)/.test(key) && evs.length > 1) {
    const e = evs[evs.length - 1];
    if (e.dite.t === 'nb' && e.dite.n === 1 && evs.slice(0, -1).every((x) => x.dite.t === 'rien'))
      if (evs.some((x) => x.prep)) e.dite = { t: 'rien' };
  }
  // 1. ce qui est dit, en fraction du total
  const comptes = evs.filter((e) => e.dite.t === 'nb');
  const autresDits = evs.some((e) => /^(?:dit|reste|vague)$/.test(e.dite.t));
  const somme = comptes.reduce((x, e) => x + e.dite.n, 0);
  comptes.forEach((e) => {
    const d = e.dite;
    if (d.piece) {
      if (d.chacun) e.dite = { t: 'dit', f: d.n / total, chacun: true };
      else e.dite = { t: 'dit', f: d.n / total, tous: d.tous, un: d.n === 1, centre: d.centre };
      return;
    }
    // compté en pièces, listé au poids : on compare les comptes entre eux
    if (comptes.length === 1 && !autresDits) {
      const p = POIDS[key];
      e.dite = p && d.n * p < 0.6 * total ? { t: 'vague' } : { t: 'rien', seul: true };
    } else if (comptes.length > 1 && !autresDits && !evs.some((x) => x.dite.t === 'rien')) {
      const p = POIDS[key];
      const ok = p && somme * p > 0.6 * total && somme * p < 1.6 * total;
      e.dite = ok ? { t: 'dit', f: d.n / somme } : { t: 'vague' };
    } else e.dite = { t: 'vague' };
  });
  // « un œuf dans la pâte », puis « casser un œuf au centre » de chaque galette : le compte n'y est pas
  const der = evs[evs.length - 1];
  if (
    der.dite.t === 'dit' &&
    der.dite.un &&
    evs.length > 1 &&
    evs.every((e) => e.dite.t === 'dit')
  ) {
    const manque = 1 - evs.reduce((x, e) => x + e.dite.f, 0);
    if (manque > 0.05) der.dite = { t: der.dite.centre ? 'reste' : 'vague' };
  }
  const speciaux = evs.filter((e) => e.dite.t !== 'rien');
  evs.forEach((e) => {
    const d = e.dite;
    if (d.t !== 'dit') return;
    if (d.chacun) {
      // « 40 ml dans chaque verre » : tout, si le total est un compte rond de verres
      const n = 1 / d.f;
      const rond = n >= 1.9 && n <= 12.1 && Math.abs(n - Math.round(n)) < 0.03;
      e.val = rond && speciaux.length === 1 ? 1 : d.f > 0.95 && d.f < 1.05 ? 1 : null;
      return;
    }
    // une cuillère n'est pas une balance : seule mesure dite et proche du total, c'est le total
    if (d.approx && speciaux.length === 1 && evs.length === 1 && d.f > 0.75 && d.f <= 1.35)
      e.val = 1;
    else e.val = borne(d.f, d.approx);
  });
  // 2. dans l'ordre du texte
  let pris = 0; // déjà utilisé
  let flou = false; // une part inconnue est déjà partie
  let dernier; // part en jeu
  let portions = 0;
  const usages = evs.filter((e) => e.dite.t === 'rien' && !e.rappel);
  const etapesUsage = new Set(usages.map((e) => e.n)).size;
  evs.forEach((e, r) => {
    const suite = evs.slice(r + 1);
    const dits = suite.filter((x) => x.dite.t === 'dit');
    const resteApres = suite.some((x) => x.dite.t === 'reste');
    const vagueApres = suite.some((x) => x.dite.t === 'vague');
    const t = e.dite.t;
    if (t === 'dit') {
      e.part = e.val;
      if (e.val === null) flou = true;
      // « les 2 oignons » déjà pris : on en reparle
      else if (e.dite.tous && portions && pris + e.val > 1.05) e.part = e.val;
      else pris += e.val;
      portions++;
      dernier = e.part;
      return;
    }
    if (t === 'reste') {
      const x = 1 - pris;
      e.part = !flou && pris > 0.02 && x > 0.02 ? x : null;
      pris = 1;
      flou = e.part === null;
      portions++;
      dernier = e.part;
      return;
    }
    if (t === 'vague') {
      e.part = null;
      flou = true;
      portions++;
      dernier = null;
      return;
    }
    if (e.rappel && dernier !== undefined && (portions < 2 || !divisible)) {
      e.part = portions < 2 ? dernier : null;
      return;
    }
    const total1 = dits.reduce((x, y) => x + (y.val || 0), 0);
    const ditsFlous = dits.some((x) => x.val === null);
    if (!divisible) {
      if (!portions) {
        if (!suite.some((x) => x.dite.t !== 'rien')) e.part = 1;
        else if (e.prep)
          e.part = !resteApres || total1 > 0 || suite.some((x) => x.dite.t === 'rien') ? 1 : null;
        else if (ditsFlous) e.part = null;
        else if (total1 > 0.95 || (total1 > 0 && resteApres)) e.part = 1;
        else if (total1 > 0 && !vagueApres) {
          e.part = 1 - total1;
          pris += e.part;
          portions++;
        } else e.part = null;
        dernier = e.part;
        return;
      }
      if (portions === 1) {
        // un seul partage : on reparle de cette part, sauf si le reste n'est dit nulle part
        e.part = pris > 0.95 || resteApres ? dernier : null;
      } else e.part = null;
      return;
    }
    // sel, huile, beurre, sucre… : jamais le total répété d'une étape à l'autre
    if (!speciaux.length) e.part = etapesUsage <= 1 ? 1 : null;
    else if (
      !flou &&
      etapesUsage === 1 &&
      usages.length === 1 &&
      !ditsFlous &&
      !resteApres &&
      !vagueApres &&
      !evs.some((x) => /^(?:reste|vague)$/.test(x.dite.t)) &&
      1 - pris - total1 > 0.02
    )
      e.part = 1 - pris - total1;
    else e.part = null;
    if (e.part === null) flou = true;
    else pris += e.part;
    portions++;
    dernier = e.part;
  });
}

/** Part d'une étape : ses citations réunies. */
function partDeLEtape(l, divisible) {
  if (l.some((e) => e.part === 1)) return 1;
  const uses = l.filter((e) => e.part !== undefined);
  const dits = uses.filter((e) => e.dite.t !== 'rien');
  const base = !divisible && dits.length ? dits : uses.filter((e) => !e.rappel);
  const liste = base.length ? base : uses.slice(0, 1);
  if (!liste.length || liste.some((e) => e.part === null)) return null;
  const x = liste.reduce((a, e) => a + e.part, 0);
  return borne(x);
}

/* ---------------------------------------------------- eau ---------------------------------------------------- */

const EAU = new RegExp(
  `${N}(?: ?(?:a|ou|-) ?${N})? ?${TAILLES}(${UNITE}|verres?)( et demie?)?(?: (?:rases?|bombees?|pleines?|environ))? ?d'eau\\b(?!-de| de (?!source|robinet)| gazeuse| petillante| tonique)`,
  'g'
);
// « l'eau tiède (20 cl) », « couvrir d'eau à hauteur (environ 1 L) »
const EAU_APRES = new RegExp(
  `\\b(?:l'eau(?: [a-z]+)?|d'eau(?: (?:froide|chaude|tiede|bouillante|fraiche|a hauteur|a niveau)){0,2}) \\((?:environ )?${N} ?(${UNITE})\\)`,
  'g'
);

const arrondi = (x) => Math.round(x * 100) / 100;

function eauDe(s, bornes) {
  const out = [];
  const rang = (i) =>
    Math.max(
      0,
      bornes.findIndex(([a, b]) => i >= a && i < b)
    );
  const mettre = (i, n, u, plus) => {
    if (!(n > 0)) return;
    const x = n + (plus ? 0.5 : 0);
    let ml;
    if (/^verre/.test(u)) ml = x * ML_VERRE;
    else {
      const { dim, k } = uniteDe(u);
      if (dim === 'g') ml = x * k;
      else ml = x * k * (dim === 'ml' ? 1 : dim === 'cc' ? ML_CC : ML_CS);
    }
    out.push({ ml: arrondi(ml), phrase: rang(i) });
  };
  let m;
  const fins = new Set();
  EAU.lastIndex = 0;
  while ((m = EAU.exec(s))) {
    const [a, b] = bornes[rang(m.index)] || [0, s.length];
    // par verre ou au bain-marie : pas la quantité de la recette
    if (/bain[- ]marie/.test(s.slice(a, b))) continue;
    const fin = m.index + m[0].length;
    fins.add(fin);
    if (PAR_PART.test(s.slice(a, m.index)) || PAR_PART_APRES.test(s.slice(fin, b))) continue;
    mettre(m.index, nombre(m[1]), m[3], m[4]);
  }
  EAU_APRES.lastIndex = 0;
  while ((m = EAU_APRES.exec(s)))
    // « 1 litre d'eau (100 cl) » : déjà compté
    if (!fins.has(m.index + "d'eau".length)) mettre(m.index, nombre(m[1]), m[2]);
  return out;
}

/* -------------------------------------------------- recette -------------------------------------------------- */

/** « cuillères à café » n'est pas du café : même longueur, mot neutre (comme actions.js). */
const sansMesure = (etape) =>
  typeof etape === 'string'
    ? etape.replace(
        /((?:cuill[a-zéèê]*|\bc)\.? ?(?:à|a) )(soupe|café|cafe)(?![a-zé])/gi,
        (x, a, b) => a + 'xxxxx'.slice(0, b.length)
      )
    : etape;

/** Bornes des phrases dans le texte préparé, au même découpage que l'affichage (phrases.js). */
function bornesDe(texte, longueur) {
  const out = [];
  const brut = String(texte || '').trimEnd();
  let reste = brut.trim();
  let i = 0;
  while (reste && out.length < 40) {
    const { suite } = premierePhrase(reste, 'fr');
    const j = suite ? preparer(brut.slice(0, brut.length - suite.length)).s.length : longueur;
    out.push([i, j]);
    i = j;
    reste = suite;
  }
  return out;
}

/**
 * Quantités d'une recette, étape par étape.
 * frSteps : étapes en français ; ingredients : [{ key, qty, unit }] ; nomFr : (key) -> nom français (ou table)
 * -> tableau aligné sur frSteps : [{ parts: { [key]: fraction du total (0 < x <= 1) ou null }, eau: [{ ml, phrase }] }]
 * null : une partie, sans pouvoir dire combien ; l'écran ne montre alors aucune quantité.
 */
export function quantitesDeRecette(recette) {
  const r = estObjet(recette) ? recette : {};
  const etapes = arr(r.frSteps);
  const sortie = etapes.map(() => ({ parts: {}, eau: [] }));
  try {
    const totaux = new Map();
    const doubles = new Set();
    arr(r.ingredients).forEach((x) => {
      if (!estObjet(x) || typeof x.key !== 'string') return;
      if (totaux.has(x.key)) doubles.add(x.key); // deux lignes pour un aliment : le total n'est pas net
      totaux.set(x.key, { qty: Number(x.qty), unit: x.unit || 'u' });
    });
    const lues = lireRecette({ ...r, frSteps: etapes.map(sansMesure) });
    const parCle = new Map(); // key -> [{ n, dite, prep, rappel, type }]
    const noter = (key, e) => {
      if (!parCle.has(key)) parCle.set(key, []);
      parCle.get(key).push(e);
    };
    etapes.forEach((etape, n) => {
      const detail = lues[n] && lues[n].detail;
      if (typeof etape !== 'string' || !detail) return;
      // « demi-citron » : même longueur ; « chaque demi-œuf » reste une forme
      const s = preparer(etape).s.replace(/\bdemi-(?!oeuf|feuille|rondelle)/g, (x, i, tout) =>
        DES_DEMIS.test(tout.slice(Math.max(0, i - 10), i) + x) ? x : 'demi '
      );
      const bornes = bornesDe(etape, s.length);
      sortie[n].eau = eauDe(s, bornes);
      let precedent = null;
      const vus = [];
      detail.mentions.forEach((men) => {
        const [debut] = bornes.find(([a, b]) => men.i >= a && men.i < b) || [0];
        const avant = s.slice(Math.max(debut, men.i - 60), men.i);
        const apres = s.slice(men.j, men.j + 30);
        const coupe = detail.coupes.some((c) => c.men === men);
        let derniere = null;
        const cles = clesPrecises(men, s, totaux);
        cles.forEach((key) => {
          if (autreChose(key, s, men)) return;
          if (!parCle.has(key) && !vus.some((v) => v.key === key) && cremeCuite(key, s, men))
            return;
          const tot = totaux.get(key);
          const ok = tot && tot.qty > 0 && !doubles.has(key);
          let dite = ok
            ? quantiteDite(s, debut, men, key, tot.qty, tot.unit, precedent)
            : { t: 'vague' };
          // « huile » pour deux huiles : un nombre ne dit pas laquelle
          if (cles.length > 1 && !men.groupe && dite.t !== 'rien') dite = { t: 'vague' };
          derniere = dite;
          vus.push({
            key,
            e: {
              n,
              i: men.i,
              dite,
              prep: coupe || PREPARE_AVANT.test(avant),
              rappel: RAPPEL_AVANT.test(avant) || RAPPEL_APRES.test(apres),
              type: typeDe(avant, s.slice(men.i, men.j), key),
            },
          });
        });
        precedent = {
          j: men.j,
          dite: derniere,
          partage:
            !!derniere &&
            derniere.t === 'dit' &&
            FRACTION.test(s.slice(Math.max(debut, men.i - 90), men.i)),
        };
      });
      // « saler », « huiler » : l'aliment sert sans être nommé
      IMPLICITES.forEach(([re, cle]) => {
        const possibles = [...totaux.keys()].filter((k) => cle.test(k));
        if (!possibles.length) return;
        re.lastIndex = 0;
        const m = re.exec(s);
        if (!m) return;
        // « saler avec 1 cuillère de sel » : c'est le même
        if (vus.some((v) => possibles.includes(v.key) && v.e.i > m.index && v.e.i - m.index < 60))
          return;
        const moule = /^[a-z]+ (?:[a-z]+ )?(?:l'eau|(?:grande? )?casserole)/.test(s.slice(m.index));
        if (moule) return;
        possibles.forEach((key) =>
          vus.push({
            key,
            e: { n, i: m.index, dite: { t: 'rien' }, prep: false, rappel: false, type: '' },
          })
        );
      });
      vus.sort((x, y) => x.e.i - y.e.i).forEach(({ key, e }) => noter(key, e));
    });
    const verres = etapes.some((x) =>
      /\b(?:verres?|tasses?|flûtes?|mugs?)\b(?! d['’])/i.test(String(x))
    );
    parCle.forEach((evs, key) => {
      const tot = totaux.get(key);
      const divisible = assaisonnant(key);
      const types = [...new Set(evs.map((e) => e.type))];
      types.forEach((type) =>
        partager(
          evs.filter((e) => e.type === type && e.dite.t !== 'hors'),
          key,
          tot ? tot.qty : 0,
          { seul: types.length === 1, verres }
        )
      );
      // un œuf entier d'un côté, trois jaunes de l'autre : « les blancs » n'est pas le total
      if (types.length > 1) {
        const partiel = (type) =>
          evs.some(
            (e) => e.type === type && e.type !== 'zeste' && e.dite.t !== 'rien' && e.part !== 1
          );
        types.forEach((type) => {
          const autre = type === '' ? types.some((x) => x && partiel(x)) : partiel('');
          if (type !== 'zeste' && autre)
            evs.forEach((e) => {
              if (e.type === type && e.dite.t !== 'dit') e.part = null;
            });
        });
      }
      new Set(evs.map((e) => e.n)).forEach((n) => {
        const ici = evs.filter((e) => e.n === n && e.dite.t !== 'hors');
        if (!ici.length) {
          sortie[n].parts[key] = null;
          return;
        }
        const parts = [...new Set(ici.map((e) => e.type))].map((type) =>
          partDeLEtape(
            ici.filter((e) => e.type === type),
            divisible
          )
        );
        sortie[n].parts[key] = parts.includes(1)
          ? 1
          : parts.includes(null)
            ? null
            : Math.max(...parts);
      });
    });
  } catch (_e) {
    return etapes.map(() => ({ parts: {}, eau: [] }));
  }
  return sortie;
}

/* --------------------------------------------------- écran --------------------------------------------------- */

const cleDe = (l) => l.remplace || l.key;

/**
 * Lignes de scaleIngredients (remplacements compris) avec la quantité de l'étape : même arrondi, mêmes unités.
 * parts : celles de l'étape ; aliment à null ou absent de parts : aucune quantité. opts : { lang, ingredients }.
 */
export function lignesAvecParts(lignes, parts, opts = {}) {
  const p = estObjet(parts) ? parts : {};
  return arr(lignes).map((l) => {
    if (!estObjet(l)) return l;
    const cle = cleDe(l);
    const f = Object.prototype.hasOwnProperty.call(p, cle) ? p[cle] : null;
    if (f === 1 || l.toTaste || !(Number(l.qty) > 0)) return l; // « selon votre goût » reste juste
    if (!(f > 0 && f < 1)) return { ...l, qty: 0, amount: '', displayUnit: '', plural: false };
    const qty = Number(l.qty) * f;
    // « la moitié d'un yaourt » : ½, pas 1 comme pour des courses
    if ((l.unit || 'u') === 'u' && qty < 0.8) {
      const v = formatQty(qty, l.unit, opts || {});
      return { ...l, qty, amount: v.amount, displayUnit: v.unit, plural: false };
    }
    const [x] = scaleIngredients(
      { servings: 1, ingredients: [{ key: l.key, qty, unit: l.unit, optional: l.optional }] },
      1,
      opts || {}
    );
    return x ? { ...l, ...x } : l;
  });
}
