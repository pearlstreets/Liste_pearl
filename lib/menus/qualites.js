// Qualités d'un même ingrédient (fiche recette, feuille « Remplacer ») : bio, Label Rouge, AOP, plein air, pêche
// durable, équitable, halal, casher, complet... Une qualité n'est proposée que là où elle a un sens : listes
// explicites par rayon. C'est un repère d'achat choisi par la personne pour une ligne, écrit après le nom (« Poulet ·
// bio ») ; ni le prix, ni les étiquettes de régime, ni les alertes n'en dépendent, et rien n'est coché d'avance.
// Halal et casher : proposés sur toutes les viandes possibles, quel que soit le profil. Fonctions pures.
import { estObjet, arr } from './util';
import { traitsCasher } from './casher';

const mots = (s) => s.trim().split(/\s+/);
const lot = (...s) => new Set(s.flatMap(mots));

const VOLAILLE = `poulet-filet cuisse-poulet ailes-poulet poulet-entier pintade chapon dinde-entiere dinde-escalope oie
  canard-entier cuisse-canard magret-canard caille`;
const BOEUF = `boeuf-hache boeuf-paleron boeuf-rumsteck boeuf-bavette entrecote cote-boeuf filet-boeuf joue-boeuf
  plat-cotes-boeuf queue-boeuf langue-boeuf`;
const VEAU = 'veau escalope-veau';
const AGNEAU = 'agneau gigot-agneau cotelette-agneau';
const PORC = `porc-filet porc-echine cotes-porc porc-hache poitrine-porc travers-porc jarret-porc joue-porc
  jambon-a-cuire couenne-porc`;
const ABATS = `os-veau os-moelle tete-veau ris-veau rognons-veau foie-veau foie-volaille gesier-confit tripes
  foie-gras-cru foie-gras-cuit graisse-canard`;
const CHARCUTERIE_SANS_PORC =
  'merguez merguez-boeuf saucisse-volaille dinde-jambon dinde-fumee boeuf-seche pastrami khlii';
// poissons et fruits de mer d'élevage (les seuls qui puissent être bio) et de pêche
const ELEVAGE = 'saumon saumon-fume truite filet-bar dorade gambas crevette moule huitre carpe';
const PECHE = `saumon saumon-fume cabillaud colin lieu-noir merlu haddock morue-salee sole filet-bar dorade rouget lotte
  thon-conserve steak-thon sardine sardine-fraiche maquereau anchois hareng-marine hareng-fume crevette gambas
  langoustine homard langouste crabe saint-jacques calamar poulpe moule palourde bulot`;
const AGRUMES = 'citron citron-vert orange clementine pamplemousse';
const EXOTIQUES = `banane mangue ananas avocat fruit-passion gombo plantain manioc taro igname papaye-verte litchi
  racine-lotus fruit-a-pain christophine chouchou citronnelle citron-vert canneberge gingembre patate-douce germes-soja`;
const FROMAGES = `fromage-rape mozzarella feta parmesan chevre comte brie burrata cheddar chevre-frais cream-cheese
  emmental gorgonzola gruyere halloumi pecorino fromage-raclette reblochon roquefort provolone paneer maroilles
  camembert mont-dor tomme-fraiche ricotta mascarpone fromage-grains`;
const LEGUMES_SECS_CONSERVE =
  'pois-chiches haricots-rouges haricots-blancs flageolets feves pois-angole mais mais-hominy';
const TOMATE = 'tomate-concassee coulis-tomate concentre-tomate';
const COQUES = 'amande noisette noix-de-cajou pistache cacahuete noix noix-pecan pignons-de-pin';

// Pas de bio qui ait un sens : minéraux, eau, additifs, ferments, gibier, spiritueux et mélanges industriels.
const SANS_BIO = lot(
  `sel bicarbonate acide-citrique nigari presure eau-gazeuse glacons grains-kefir grains-kefir-fruits mere-kombucha
  ferment-tempeh koji ecorce-quinquina encre-seiche sang-porc boyau-porc boyau-mouton aretes-poisson fumet-poisson dashi
  nuoc-mam sauce-huitre cuisse-grenouille sanglier chevreuil escargots oeufs-saumon oeufs-cabillaud anguille khlii
  extrait-pandan lait-concentre-sucre vodka gin tequila whisky cachaca pisco rhum bitter-rouge vermouth-rouge
  liqueur-orange curacao-bleu creme-cassis liqueur-cafe liqueur-peche bitters-aromatiques cognac madere marsala porto
  pate-aji-amarillo piments-sees nopal mais-hominy pimientos-padron poudre-mloukhia pulpe-palme`
);

const LISTES = {
  'plein-air': lot('oeuf', VOLAILLE, PORC, 'foie-volaille'),
  'label-rouge': lot(
    VOLAILLE,
    VEAU,
    AGNEAU,
    `boeuf-hache boeuf-paleron boeuf-rumsteck boeuf-bavette entrecote cote-boeuf filet-boeuf`,
    `porc-filet porc-echine cotes-porc jambon-a-cuire jambon-blanc jambon-cru lardons rosette saucisse chipolata
    pate-campagne lapin foie-gras-cru foie-gras-cuit saumon saumon-fume filet-bar dorade huitre sardine oeuf
    pomme-de-terre ail echalote fraise abricot mirabelle miel herbes farine baguette pain-campagne brioche`
  ),
  aop: lot(
    `comte reblochon roquefort maroilles mont-dor camembert brie parmesan pecorino feta gorgonzola mozzarella provolone
    gruyere emmental chevre halloumi ricotta beurre beurre-demi-sel creme-fraiche creme`,
    `huile-olive olives piment-espelette paprika safran noix lentilles haricots-blancs chataigne miel vinaigre-balsamique
    tomate-concassee basilic ail oignon oignon-rouge pomme-de-terre pomme raisin figue`,
    `boeuf-rumsteck boeuf-paleron agneau gigot-agneau cotelette-agneau poulet-entier chapon dinde-entiere jambon-cru
    porc-echine moule vin-blanc vin-rouge vin-petillant cidre cognac rhum porto madere marsala`
  ),
  igp: lot(
    `riz citron clementine melon fraise kiwi pruneau mirabelle poire pomme asperge-verte ail poireau choucroute burrata
    haricots-blancs pates sarrasin farine-epeautre vinaigre-balsamique fromage-raclette emmental gruyere`,
    `canard-entier cuisse-canard magret-canard gesier-confit foie-gras-cru foie-gras-cuit poulet-entier poulet-filet
    cuisse-poulet pintade chapon veau escalope-veau agneau gigot-agneau cotelette-agneau jambon-cru saucisse-fumee
    porc-echine anchois saint-jacques huitre vin-blanc vin-rouge`
  ),
  'peche-durable': lot(PECHE),
  equitable: lot(
    `banane mangue ananas avocat cafe cafe-moulu the-noir the-vert rooibos matcha chocolat-noir chocolat-blanc
    pepites-chocolat cacao sucre sucre-roux vanille gousse-vanille sucre-vanille riz riz-basmati quinoa fonio lait-coco
    noix-coco-rapee noix-de-cajou cannelle poivre curcuma cardamome muscade clou-girofle gingembre-poudre miel jus-orange
    huile-argan pate-a-tartiner fleurs-hibiscus pulpe-acai`
  ),
  halal: lot(VOLAILLE, BOEUF, VEAU, AGNEAU, ABATS, CHARCUTERIE_SANS_PORC, 'lapin boyau-mouton'),
  casher: lot(
    VOLAILLE,
    BOEUF,
    VEAU,
    AGNEAU,
    ABATS,
    CHARCUTERIE_SANS_PORC,
    FROMAGES,
    'vin-blanc vin-rouge vin-petillant jus-raisin boyau-mouton'
  ),
  complet: lot(
    `riz riz-basmati pates pates-lasagne farine farine-epeautre semoule boulgour pain-mie baguette pain-burger pain-pita
    pain-campagne tortilla biscotte pain-azyme bagel nouilles-riz`
  ),
  'vierge-extra': lot('huile-olive'),
  'non-traite': lot(AGRUMES),
  'sans-nitrite': lot(
    `jambon-blanc jambon-cru lardons bacon chorizo rosette guanciale petit-sale saucisse-fumee pate-campagne dinde-jambon
    dinde-fumee pastrami`
  ),
  allege: lot(
    `creme creme-fraiche lait beurre margarine-vegetale fromage-rape mozzarella emmental cheddar feta cream-cheese ricotta
    mascarpone chantilly fromage-blanc yaourt yaourt-grec lait-coco mayonnaise confiture ketchup`
  ),
  'sans-sel': lot(
    LEGUMES_SECS_CONSERVE,
    TOMATE,
    COQUES,
    `amande-effilee petits-pois jus-tomate thon-conserve sardine beurre-cacahuete tahini graines-tournesol graines-courge
    bouillon-legumes bouillon`
  ),
  'sans-sucres': lot(
    `boisson-soja boisson-avoine lait-amande boisson-riz yaourt-soja jus-orange jus-raisin jus-canneberge confiture
    beurre-cacahuete chocolat-noir pulpe-acai canneberge-sechee cola tonic coulis-tomate ketchup`
  ),
  surgele: lot(
    `cabillaud colin lieu-noir merlu saumon crevette gambas saint-jacques calamar moule haricot-vert brocoli chou-fleur
    chou-bruxelles champignon oignon poivron courgette fraise myrtille mure groseille cerise mangue persil basilic
    ciboulette coriandre aneth pain-burger feuille-brick pate-feuilletee feves`
  ),
};

const RAYONS_BIO = new Set([
  'fruits-legumes',
  'viandes-poissons',
  'cremerie',
  'epicerie',
  'boulangerie',
  'surgeles',
  'boissons',
]);
const EXOTIQUE = lot(EXOTIQUES);
const D_ELEVAGE = lot(ELEVAGE);

const REGLES = {
  bio: (key, f) => {
    if (SANS_BIO.has(key) || !RAYONS_BIO.has(f.aisle)) return false;
    const marin = arr(f.allergens).some((a) => a === 'poisson' || a === 'crustaces');
    return !(marin && f.aisle === 'viandes-poissons') || D_ELEVAGE.has(key);
  },
  // fruits et légumes frais qui poussent sous nos climats, œufs et miel
  local: (key, f) =>
    (f.aisle === 'fruits-legumes' && !EXOTIQUE.has(key)) || key === 'oeuf' || key === 'miel',
  // jamais de porc, quel que soit l'état des listes ; merguez : de bœuf ou de mouton quand elles sont halal
  halal: (key, f) => LISTES.halal.has(key) && !arr(f.allergens).includes('porc'),
  casher: (key, f) =>
    LISTES.casher.has(key) &&
    !arr(f.allergens).includes('porc') &&
    (key === 'merguez' || !(traitsCasher(key) & 1)),
};

/** Toutes les qualités, dans l'ordre d'affichage. Libellés : menus recettesPlus.qualites.<id>. */
export const QUALITES = [
  'bio',
  'local',
  'plein-air',
  'label-rouge',
  'aop',
  'igp',
  'peche-durable',
  'equitable',
  'halal',
  'casher',
  'complet',
  'vierge-extra',
  'non-traite',
  'sans-nitrite',
  'allege',
  'sans-sel',
  'sans-sucres',
  'surgele',
];

let fiches = null;
const ficheDe = (key) => {
  if (!fiches) {
    try {
      fiches = require('../../data/menus/ingredients.json');
    } catch {
      fiches = {};
    }
  }
  return Object.prototype.hasOwnProperty.call(fiches, key) ? fiches[key] : null;
};

const memo = new Map();
const AUCUNE = [];
/** Qualités qui ont un sens pour cet ingrédient : [id]. Ingrédient inconnu : aucune. */
export function qualitesDe(key) {
  if (typeof key !== 'string' || !key) return AUCUNE;
  if (memo.has(key)) return memo.get(key);
  const f = ficheDe(key);
  if (!f) return AUCUNE;
  const out = QUALITES.filter((q) => (REGLES[q] ? REGLES[q](key, f) : LISTES[q].has(key)));
  memo.set(key, out);
  return out;
}

const INTERDITES = ['__proto__', 'constructor', 'prototype'];
const RECETTES_MAX = 300;

/**
 * Qualités mémorisées, par recette : { <recette>: { <clé d'ingrédient cuisiné>: <qualité> } }. Un remplaçant a donc la
 * sienne, et celle de l'ingrédient d'origine revient si le remplacement est annulé. Seules les qualités proposées
 * sont gardées ; 300 recettes au plus. Sauvegarde d'avant les qualités : {}.
 */
export function cleanQualites(v) {
  if (!estObjet(v)) return {};
  const out = {};
  let n = 0;
  for (const [rid, m] of Object.entries(v)) {
    if (!rid || INTERDITES.includes(rid) || !estObjet(m)) continue;
    const garde = {};
    for (const [key, q] of Object.entries(m))
      if (!INTERDITES.includes(key) && qualitesDe(key).includes(q)) garde[key] = q;
    if (!Object.keys(garde).length) continue;
    out[rid] = garde;
    if (++n >= RECETTES_MAX) break;
  }
  return out;
}

/** Choisit (`qualite`) ou retire (`qualite` vide) la qualité d'un ingrédient dans une recette. */
export function choisirQualite(state, recipeId, key, qualite) {
  const s = cleanQualites(state);
  if (typeof recipeId !== 'string' || !recipeId || INTERDITES.includes(recipeId)) return s;
  const cur = { ...(s[recipeId] || {}) };
  if (qualite && qualitesDe(key).includes(qualite)) cur[key] = qualite;
  else delete cur[key];
  // la recette modifiée passe en tête : au-delà de la limite, ce sont les plus anciennes qui partent
  const { [recipeId]: _avant, ...autres } = s;
  return cleanQualites(Object.keys(cur).length ? { [recipeId]: cur, ...autres } : autres);
}

/** Qualité choisie pour un ingrédient d'une recette, null sinon. */
export function qualiteDe(qualites, recipeId, key) {
  if (!estObjet(qualites) || !Object.prototype.hasOwnProperty.call(qualites, recipeId)) return null;
  const m = qualites[recipeId];
  const q = estObjet(m) && Object.prototype.hasOwnProperty.call(m, key) ? m[key] : null;
  return qualitesDe(key).includes(q) ? q : null;
}

/** Qualités choisies pour un ingrédient dans plusieurs recettes (ligne des courses), sans doublon, dans l'ordre. */
export function qualitesDesRecettes(qualites, recipeIds, key) {
  const vues = new Set(arr(recipeIds).map((id) => qualiteDe(qualites, id, key)));
  return vues.size ? QUALITES.filter((q) => vues.has(q)) : AUCUNE;
}

/** « Poulet · bio » : le nom suivi de ses qualités (une, ou une liste), traduites par `t`. */
export function nomAvecQualite(nom, qualite, t) {
  const l = (Array.isArray(qualite) ? qualite : [qualite]).filter((q) => QUALITES.includes(q));
  return l.length ? `${nom} · ${l.map((q) => t(`recettesPlus.qualites.${q}`)).join(', ')}` : nom;
}
