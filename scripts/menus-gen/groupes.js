// Groupes de l'écran Découvrir (petit-déjeuner, soupes, desserts, boissons...) : UN groupe principal par recette,
// calculé au build à partir du type de repas (course), de la sous-catégorie (sub), du titre français et des
// ingrédients. Le résultat est écrit dans data/menus/groupes.js (un caractère par case) par build-groupes.js ;
// l'application ne fait que le lire (lib/menus/groups.js). L'ordre de GROUPES est celui des puces de l'écran ;
// ne jamais réordonner ni retirer un groupe sans relancer build-groupes.js (les codes sont des index).
'use strict';

const GROUPES = [
  'petit-dejeuner',
  'pains',
  'entrees',
  'soupes',
  'salades',
  'viandes',
  'poissons',
  'vegetarien',
  'pates-riz',
  'tartes-pizzas',
  'accompagnements',
  'desserts',
  'gateaux',
  'fruits',
  'boissons',
];

// Repli quand la case n'a pas de groupe calculé (recette personnelle, données plus anciennes) : d'après course.
const GROUPE_DE_COURSE = {
  plat: 'vegetarien',
  entree: 'entrees',
  dessert: 'desserts',
  'petit-dejeuner': 'petit-dejeuner',
  boisson: 'boissons',
};

const norm = (s) =>
  ` ${String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/gi, 'oe')
    .replace(/æ/gi, 'ae')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

const FRUITS = new Set([
  'pomme',
  'poire',
  'banane',
  'orange',
  'fraise',
  'mangue',
  'ananas',
  'abricot',
  'cerise',
  'coing',
  'figue',
  'framboise',
  'framboise-surgelee',
  'fruit-passion',
  'kiwi',
  'melon',
  'mure',
  'myrtille',
  'nectarine',
  'pamplemousse',
  'pasteque',
  'peche',
  'prune',
  'raisin',
  'rhubarbe',
  'pruneau',
  'abricot-sec',
  'datte',
  'pulpe-acai',
]);
const NOMS_FRUITS =
  '(pommes?|poires?|bananes?|oranges?|fraises?|mangues?|ananas|abricots?|cerises?|coings?|figues?|framboises?|kiwis?|' +
  'melons?|mures?|myrtilles?|nectarines?|pamplemousses?|pasteques?|peches?|prunes?|raisins?|rhubarbe|agrumes|fruits?|' +
  'clementines?|mandarines?|litchis?|papayes?|goyaves?|grenades?|kakis?|groseilles?|cassis|mirabelles?|quetsches?)';

const R = {
  boisson:
    /^ (smoothies?|milkshakes?|lassis?|boissons?|jus|thes?|cafes?|chocolat chaud|limonades?|citronnades?|orangeades?|horchata|latte|chai|infusions?|sinh to|batidos?|frappes?|ayran|kefir a boire|sirops? de) /,
  soupe:
    /^ (soupes?|veloutes?|potages?|bouillons?|gaspachos?|gazpachos?|consommes?|cremes? de (legumes|potiron|courge|carottes?|champignons?|lentilles|petits pois|brocoli|chou fleur|tomates?)|minestrone|pho|ramen|laksa|harira|chorba|chorbas?|borsch|bortsch|borscht|shchi|tom yum|tom kha|caldo|sopa|solyanka|okroshka|miso shiru|garbure|bouillabaisse|chaudree|chowder|cock a leekie|goulash soupe) /,
  salade:
    /^ (salades?|taboules?|coleslaw|fattouche?|fattoush|panzanella|tabbouleh|tabboule|som tam|larb|ceviches?) /,
  gateau:
    /^ (gateaux?|cakes?|biscuits?|cookies?|brownies?|blondies?|muffins?|madeleines?|financiers?|tartes?|tartelettes?|sables?|macarons?|cupcakes?|cheesecakes?|quatre quarts|fondants?|moelleux|clafoutis|far|flan patissier|galettes? des rois|kouign|kougelhopf|babka|strudel|baklavas?|roules?|bueches?|charlottes?|millefeuilles?|eclairs?|choux|profiteroles|paris brest|biscuits?|carres?|barres?|meringues?|pavlovas?|brioches?|kringel|cannoli|koeksisters|bundt|pain d epices|spekul\w*|speculoos|churros|beignets?|donuts?|gaufres?) /,
  fruitDessert: new RegExp(
    `^ (salades? (de |d )?${NOMS_FRUITS}|compotes?|compotees?|poelees? (de |d )?${NOMS_FRUITS}|carpaccio (de |d )?${NOMS_FRUITS}|brochettes? (de |d )?${NOMS_FRUITS}|soupes? (de |d )?${NOMS_FRUITS}|sorbets?|granites?|${NOMS_FRUITS}( \\w+)? (rotie?s?|poelee?s?|pochee?s?|au four|caramelisee?s?|grillee?s?|au sirop|a la|au|aux|en|fraiche?s?|frais|givree?s?|farcie?s?|flambee?s?|au vin)) `
  ),
  tartePizza:
    /^ (tartes?|tartelettes?|quiches?|tourtes?|pizzas?|calzones?|flammekueches?|tartes? flambees?|sandwichs?|sandwiches|croques?|burgers?|hamburgers?|wraps?|tacos|burritos?|quesadillas?|empanadas?|paninis?|bagels?|hot dogs?|pitas? farcies?|kebabs? en pain|feuilletes?|chaussons?|piadinas?|pissaladiere|fougasses? garnies?|bruschettas?|tartines?|focaccias? garnies?) /,
  // pains, pains plats, petits pains et brioches (nom ou description) ; garnis, trempés, perdus : exclusions ci-dessous
  pain: /^ (pains?|petits pains?|grosses brioches?|brioches?|anneaux de pain|baguettes?( maison| du matin)?|naans?|nan e barbari|chapatis?|kulcha|focaccias?|fougasses?|ciabattas?|bagels?|bretzels?|brotchen|crumpets?|soda bread|hard dough bread|cornbread|mealie bread|cottage loaf|dinner rolls|bannock|damper|challah|khobz|khebez arabi|matlouh|lavash|injera|knackebrod|ruisleipa|rugbraud|bauernbrot|broa de milho|lagana|obi non|ramazan pidesi|pampushky|piragi|huajuan|mantou|simit|shokupan|melon pan|bo lo bao|conchas|cramique|macatias|johnny cakes|babakau|batbout|bazlama|ambasha|pandebono|pao de queijo|papo secos|tahinov hats|kanelbullar|korvapuusti|cinnamon rolls|kringel|cozonac|pan de muerto|buchteln|buchty|kolace|harcha|kesra|msemen|feteer meshaltet|malawach|kattama|cong you bing|shelpek|pol roti|roti canai|arepas colombiennes|tortillas de (ble|mais) maison) /,
  painExclu:
    / (perdus?|de viande|de thon|d epices|trempes?|emiettes?|ecrases?|imbibes?|rassis|dores?|farcis?|garnis?|omelette|sardine|patate|grilles? a la|crudites|sauce|jambon|vapeur|a l etouffee|creme fouettee) /,
  pates:
    /^ (pates|petites pates|spaghettis?|tagliatelles?|penne|fusilli|linguine|farfalle|macaronis?|lasagnes?|cannellonis?|raviolis?|gnocchis?|orecchiette|rigatoni|conchiglie|nouilles|vermicelles|udon|soba|ramen sautes?|pad thai|chow mein|lo mein|risottos?|riz|paellas?|biryanis?|pilafs?|pilaus?|plovs?|jambalaya|nasi goreng|bibimbap|donburi|congee|jollof|arroz|couscous|orzo|boulgour|quinoa) /,
};

// Le titre d'une recette du monde est « Nom local, description française » : la description dit ce qu'est le plat.
function teteDe(titre, monde) {
  const t = String(titre || '');
  const i = t.indexOf(',');
  return monde && i > 0 ? [norm(t), norm(t.slice(i + 1))] : [norm(t)];
}

/**
 * Groupe principal d'une recette. r = { course, sub, titre (fr), cles (ingrédients, les principaux d'abord),
 * monde (bool), side (bool) } ; infos = { <clé>: { aisle, allergens } } (data/menus/ingredients.json).
 */
function groupeDe(r, infos) {
  const course = r.course;
  const sub = r.sub || '';
  const tetes = teteDe(r.titre, r.monde);
  const a = (re) => tetes.some((t) => re.test(t));
  const cles = Array.isArray(r.cles) ? r.cles : [];

  if (course === 'boisson' || sub === 'boissons') return 'boissons';
  if ((course === 'petit-dejeuner' || course === 'dessert') && a(R.boisson)) return 'boissons';
  // pains (petit-déjeuner, entrée ou dessert seulement : un plat au pain est garni, il reste un plat)
  if (
    (course === 'petit-dejeuner' || course === 'entree' || course === 'dessert') &&
    a(R.pain) &&
    !a(R.painExclu)
  )
    return 'pains';
  if (course === 'petit-dejeuner') return 'petit-dejeuner';
  if (course === 'dessert') {
    if (sub === 'gateaux' || a(R.gateau)) return 'gateaux';
    if (a(R.fruitDessert)) return 'fruits';
    const p = cles[0];
    if (
      p &&
      FRUITS.has(p) &&
      !cles.some((k) => /chocolat|cacao|pate-a-tartiner/.test(k)) &&
      !a(
        /^ (cremes?|mousses?|flans?|riz au lait|puddings?|panna cotta|glaces?|semifreddo|crumbles?|verrines?|trifles?|parfaits?|yaourts?) /
      )
    )
      return 'fruits';
    return 'desserts';
  }
  if (sub === 'accompagnements' || r.side === true) return 'accompagnements';
  // monde : la sous-catégorie des lots repère « soupe » ou « salade » n'importe où dans le titre (accompagnement
  // compris) ; seul le début du nom ou de la description compte ici.
  if ((sub === 'soupes' && !r.monde) || a(R.soupe)) return 'soupes';
  if ((sub === 'salades' && !r.monde) || a(R.salade)) return 'salades';
  if (course === 'entree') return 'entrees';
  // plats
  if (sub === 'tartes_salees' || sub === 'pizzas' || sub === 'sandwichs' || a(R.tartePizza))
    return 'tartes-pizzas';
  if (sub === 'pates_riz' || a(R.pates)) return 'pates-riz';
  // monde : sous-catégorie poissons dès qu'un ingrédient porte l'allergène poisson (sauce nuoc-mam...) : recalculée.
  if (sub === 'poissons' && !r.monde) return 'poissons';
  if (sub === 'viandes' && !r.monde) return 'viandes';
  let mer = false;
  let viande = false;
  for (const k of cles) {
    const f = infos && infos[k];
    if (!f) continue;
    const al = f.allergens || [];
    if (al.includes('poisson') || al.includes('crustaces') || al.includes('mollusques')) mer = true;
    else if (f.aisle === 'viandes-poissons') viande = true;
  }
  if (viande) return 'viandes';
  if (mer) return 'poissons';
  return 'vegetarien';
}

module.exports = { GROUPES, GROUPE_DE_COURSE, groupeDe, norm };
