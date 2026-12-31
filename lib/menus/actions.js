// Actions d'une étape de cuisine : le paragraphe français découpé en gestes courts, chacun avec ses aliments et
// ses repères. Pur : ni React, ni réseau, ni stockage ; aucune fonction ne lève. Les aliments cités et leurs
// coupes viennent de coupes.js. Règle : dans le doute, geste 'autre' (la phrase s'affiche) plutôt qu'un faux.
import {
  EN_FORME,
  FROMAGES,
  HERBES,
  LONGS,
  coupable,
  estInfinitif,
  formeDe,
  formeSensee,
  lireRecette,
  preparer,
} from './coupes';
import { premierePhrase } from './phrases';
import { arr, estObjet } from './util';

export const GESTES_ACTION = [
  'laver',
  'eplucher',
  'couper',
  'melanger',
  'battre',
  'mixer',
  'ajouter',
  'assaisonner',
  'prechauffer',
  'bouillir',
  'cuire',
  'four',
  'retourner',
  'egoutter',
  'etaler',
  'repos',
  'servir',
  'autre',
];

/** Au-delà, les gestes les plus proches sont réunis. */
const MAX = 4;
const VIDE = { min: null, minMax: null, temp: null, feu: null, couvert: false, frais: false };
const AVEC_ALIMENT = /^(?:couper|melanger|ajouter|assaisonner)$/;
const CHALEUR = /^(?:cuire|four|bouillir)$/;

/* --------------------------------------------------- verbes --------------------------------------------------- */

const verbes = (radicaux) => new RegExp(`^(?:${radicaux})(?:er|ir|re|ez|issez)$`);
// Verbes en -ir et -re que coupes.js ne connaît pas.
const AUTRES_VERBES = new Set(
  (
    'dissoudre recoudre coudre poursuivre attendre eteindre rabattre recuire precuire enduire rafraichir recueillir ' +
    'brunir blondir rougir jaunir assouplir adoucir murir choisir rassir vernir raidir grossir blanchir surir ' +
    'saisir amincir verdir repartir emplir unir reunir amollir moisir nourrir subir definir fleurir couvrir recouvrir ' +
    'rouvrir offrir amortir assortir ressortir retablir etablir elargir vieillir cailler rejoindre atteindre teindre ' +
    'resservir reservir desservir surprendre surfrire refaire parfaire'
  ).split(' ')
);
const NOMS_EN_ER = new Set(
  'shaker blender cuiller nez rez rocher clocher casher mortier quartier gaufrier merguez burger paneer'.split(
    ' '
  )
);
const estVerbe = (w) => (estInfinitif(w) && !NOMS_EN_ER.has(w)) || AUTRES_VERBES.has(w);

// Auxiliaires : c'est le verbe d'après qui compte (« faire revenir », « mettre à tremper »).
const AUXILIAIRE =
  /^(?:faire|faites|refaire|laisser|laissez|commencer|finir|terminer|mettre|mettez|remettre|venir|continuer|aller|porter|penser|poursuivre|servir)$/;

const COUPE =
  /^(?:coup|decoup|recoup|taill|detaill|eminc|hach|cisel|rap|tranch|ecras|concass|fend|ouvr|partag|divis)(?:er|re|ir|ez)$/;

const REPOS = verbes(
  'repos|refriger|marin|refroid|tied|attied|lev|infus|gonfl|congel|degorg|dessal|macer|ferment|attend|rafraich|tremp|rassi|' +
    'dessech|pouss|matur|murir|rehydrat|durc|raffermi?|fig|cristallis|patient|surgel|gel|decongel'
);

// Geste de chaque verbe ; l'ordre compte.
const GESTES = [
  ['laver', verbes('lav|rinc|nettoy|bross')],
  ['eplucher', verbes('epluch|pel|ecal|ecoss|decortiqu')],
  ['mixer', verbes('mix|broy|pil|moud|remix|blend|centrifug')],
  ['battre', verbes('batt|fouett|emulsionn|mouss')],
  [
    'melanger',
    verbes(
      'melang|mel|remelang|amalgam|malax|petr|enrob|brass|touill|combin|reun|delay|dissoud|mari|travaill|sabl|li'
    ),
  ],
  ['assaisonner', verbes('sal|poivr|assaisonn|relev|epic|resal|repoivr')],
  [
    'ajouter',
    verbes(
      'ajout|rajout|incorpor|vers|revers|mouill|arros|joind|deglac|parsem|saupoudr|garn|agrement|parfum|sucr|complet|' +
        'aromatis|allong|decor|surmont|eparpill|couronn|poudr|imbib|humect|recouvr|citronn|vinaigr'
    ),
  ],
  ['prechauffer', verbes('prechauff')],
  [
    'cuire',
    verbes(
      'cui|recui|precui|fri|rot|sais|dor|redor|rissol|chauff|rechauff|mijot|poel|grill|regrill|fond|toast|torrefi|torref|blanch|' +
        'poch|saut|su|brais|caramelis|flamb|fremi?|rouss|confi|compot|compote|etuv|mitonn|snack|blond|brun|color|nacr|nacrer|' +
        'surfri|attendr|croustill|evapor|gresill|brouill|ebouillant|crepit|eclat|bris|reven|epaiss'
    ),
  ],
  ['bouillir', verbes('bouill|sterilis|bouillonn')],
  ['four', verbes('enfourn|renfourn|gratin')],
  ['retourner', verbes('retourn')],
  ['egoutter', verbes('egoutt|filtr|essor|tamis|passoir')],
  [
    'etaler',
    verbes('etal|abaiss|tartin|badigeonn|napp|beurr|huil|enduir|lustr|laqu|graiss|deroul|fonc'),
  ],
  ['servir', verbes('serv|dress|degust|accompagn|savour|present|reserv?ir')],
];
// Poser l'aliment quelque part : un ajout, s'il y a un aliment.
const POSER = verbes(
  'mett|remett|repart|dispos|depos|pos|dispers|couch|altern|plac|gliss|coul|transfer|transvas|range|rang|tapiss|' +
    'intercal|superpos|empil|enfonc|introdui|insere|inser|loge|ajust|install|redispos|replac|rassembl|glac|dress|plong|replong|jet'
);
// Rien à montrer : la phrase est laissée de côté dès que l'étape a une autre action.
const MUETS = verbes(
  'gout|rectifi|evit|veill|surveill|remu|couvr|recouvr|decouvr|obten|reserv|laiss|poursuiv|continu|prolong|baiss|augment|' +
    'eteind|ralent|homogeneis|epaiss|gard|mainten|commenc|fini|termin|profit|verifi|controle|control|ajust|conserv|filme?|' +
    'film|allum|recommenc|renouvel|repet|procede|proced|utilis|prepar|prevo|compt|secou|regl|monte|ecum|lisse|lisse?r|liss|' +
    'consomm|degrais|reten|adapt|vis|decid|ten|cess|arret|impregn|penetr|aid|pren|reprend|colle?|accroch|brul|debord|bouger|boug|' +
    'fai|refai|met|remett|mett|mange|mang|agit|entrepos|stock|debarrass|egalis|racl|decoll|referm|serr|tass|souleve|soulev|lach|laisse'
);
// Geste réel, mais sans dessin : muet si l'aliment sert juste après, sinon 'autre'.
const PREPARE =
  /^(?:epepin|denoyaut|evid|equeut|effil|epong|essuy|sech|zest|press|effeuill|ebout|par|desoss|degerm|egren|egrain|prelev|effiloch|separ|casser?|cass|raye|entaill|incis|piqu|quadrill|degel|ouvr|coup|decoup|recoup|taill|detaill|eminc|hach|cisel|rap|tranch|ecras|concass|fend|partag|divis|gratt|reduire|choisi?|froiss|detendr?|assoupl|ramoll|egrapp|recuper|pes|mesur|ferm|soud|pinc|degaz|tri|rabatt|scell|humidifi|replie?|repli|trac|essuy|degraiss|ecaill)(?:er|ir|re|ez)?$/;
const RETIRE =
  /^(?:retir|ot|enlev|jet|sort|debarrass|elimin|supprim|repech|recueill|decant)(?:er|ir|ez)$/;

// Aliment dit par le verbe.
const IMPLICITES = [
  [/^(?:re)?sal(?:er|ez)$/, ['sel']],
  [/^(?:re)?poivr(?:er|ez)$/, ['poivre']],
  [/^beurr(?:er|ez)$/, ['beurre', 'beurre-demi-sel']],
  [/^farin(?:er|ez)$/, ['farine', 'farine-riz', 'farine-complete', 'maizena']],
  [/^huil(?:er|ez)$/, ['huile-olive', 'huile-tournesol', 'huile-sesame']],
  [/^sucr(?:er|ez)$/, ['sucre', 'sucre-roux', 'sucre-glace']],
  [/^citronn(?:er|ez)$/, ['citron', 'citron-vert']],
];

const AU_FOUR =
  /\b(?:au|du|dans le|dans un) four\b|\bsous le gril\b|\b(?:au|sous le) grill?\b|\bth(?:ermostat)?\.? ?\d/;
const AU_FROID = /\b(?:au (?:frais|refrigerateur|frigo|froid|frigidaire)|refriger\w+)\b/;
const CONGELE = /\b(?:au congelateur|congel\w+|surgel(?:er|ez))\b/;
const DUREE_MOT = /\b(?:minutes?|min|mn|heures?|h|secondes?|sec|nuit|jours?|semaines?)\b/;

/** Geste d'un verbe dans sa proposition ; null : verbe inconnu ; 'muet', 'prepare', 'retire' : voir plus haut. */
function gesteDuVerbe(w, reste, aux) {
  const bouillir =
    /\b(?:a|jusqu'a|a forte|a petite|a legere) ?(?:l'|petite |forte |legere |grosse |pleine )?(?:ebullition|fremissements?|fremir)\b/;
  if (
    /^(?:port|amen|mett|remett|ramen|report|mont|mettre)(?:er|re|ez)$/.test(w) &&
    bouillir.test(reste)
  )
    return 'bouillir';
  if (
    /^(?:poursuiv|prolong|continu|termin|fini|achev|acheve|repren|repre|reprendre|finir|complet|compt|lanc|demarr)(?:re|er|ir|ez|dre)?$/.test(
      w
    )
  ) {
    if (/\bcuissons?\b/.test(reste)) return /\bau four\b/.test(reste) ? 'four' : 'cuire';
    if (/^(?:poursuiv|prolong|continu)/.test(w) && DUREE_MOT.test(reste)) return 'cuire';
  }
  if (/^prechauff/.test(w)) return /\bfour\b|°/.test(reste) ? 'prechauffer' : 'cuire';
  if (/^allum/.test(w) && /\bfour\b/.test(reste)) return 'prechauffer';
  if (/^reduire$/.test(w)) {
    if (/\ben (?:puree|poudre|pate|creme|coulis|veloute|miettes|chapelure)\b/.test(reste))
      return 'mixer';
    if (
      aux ||
      /\b(?:de moitie|de tiers|des deux tiers|du tiers|sauce|jus|bouillon|vin)\b/.test(reste)
    )
      return 'cuire';
    return 'muet';
  }
  if (/^pass(?:er|ez)$/.test(w)) {
    if (/\b(?:mixeur|blender|robot|moulin|hachoir)\b/.test(reste)) return 'mixer';
    if (/\b(?:tamis|passoire|chinois|etamine|filtre)\b/.test(reste)) return 'egoutter';
    if (/\bsous (?:l'eau|un filet d'eau)/.test(reste)) return 'laver';
    if (AU_FOUR.test(reste)) return 'four';
    if (AU_FROID.test(reste)) return 'repos';
    return null;
  }
  if (/^press/.test(w))
    return /\b(?:eau|exces|liquide|egoutt\w+)\b/.test(reste) ? 'egoutter' : 'prepare';
  if (/^mont(?:er|ez)$/.test(w))
    return /\b(?:neige|chantilly|blancs?|creme|mayonnaise|fouet|batteur|ferme)\b/.test(reste)
      ? 'battre'
      : null;
  if (
    /^blanch/.test(w) &&
    /\b(?:oeufs?|jaunes?|sucre|fouet)\b/.test(reste) &&
    !/\beau\b/.test(reste)
  )
    return 'battre';
  if (/^serr/.test(w) || /^lev(?:er|ez)$/.test(w)) if (!aux) return null;
  if (/^frott/.test(w))
    return /\b(?:sel|epices?|melange|marinade|assaisonn)/.test(reste) ? 'assaisonner' : 'etaler';
  if (
    /^(?:prepar|confectionn|realis|fai|compos)/.test(w) &&
    /^[a-z]+ (?:(?!cuire)[a-z']+ ){1,6}?avec\b.*(?:,| et )/.test(reste) &&
    !/\b(?:caramel|sirop|roux|the|cafe|riz|omelette|bouillon|oeufs?|crepes?)\b/.test(
      reste.split(' avec')[0]
    )
  )
    return 'melanger';
  if (
    /^(?:prepar|confectionn|realis|fai)/.test(w) &&
    /\ben (?:fouettant|battant|melangeant)\b/.test(reste)
  )
    return /\ben melangeant\b/.test(reste) ? 'melanger' : 'battre';
  if (/^rempl/.test(w) && /\bde glacons\b/.test(reste)) return 'ajouter';
  if (/^mass(?:er|ez)$/.test(w)) return 'melanger';
  if (/^secou/.test(w))
    return /\b(?:shaker|glacons?|bocal|pot)\b/.test(reste) || aux ? 'melanger' : 'muet';
  if (/^remu/.test(w)) return 'remuer';
  if (/^nou(?:er|ez)$/.test(w)) return null;
  if (/^couvr/.test(w))
    return /^couvr\w+ (?:[a-z]+ ){0,4}(?:d'(?!un (?:linge|couvercle|torchon|film|papier))|de |du |avec (?:le reste|la|les|le) )/.test(
      reste
    ) && !/\b(?:linge|torchon|film|papier|couvercle|aluminium|assiette|alu|feuille)\b/.test(reste)
      ? 'ajouter'
      : 'muet';
  if (/^tremp/.test(w)) {
    if (aux || /\bnuit\b/.test(reste) || DUREE_MOT.test(reste)) return 'repos';
    return null;
  }
  if (/^dessech/.test(w) && /\bfeu\b/.test(reste)) return 'cuire';
  if (/^sech/.test(w)) return aux ? 'repos' : 'prepare';
  if (/^repos/.test(w) && !aux)
    return /\b(?:minutes?|min|heures?|h|frais|nuit)\b/.test(reste) ? 'repos' : 'muet';
  if (/^dress/.test(w) && /\bpoche\b|\bplaque\b|\bpetits tas\b/.test(reste)) return null;
  if (
    /^dor/.test(w) &&
    /\bpinceau\b|^dor[a-z]+ (?:[a-z' ]+ )?(?:au|a l'|avec (?:l'|le|un|du)) ?(?:[a-z]+ )?(?:oeuf|jaune)/.test(
      reste
    )
  )
    return 'etaler';
  if (/^emiett/.test(w)) return /\b(?:sur|dans|dessus)\b/.test(reste) ? 'ajouter' : 'prepare';
  if (/^farin/.test(w))
    return /\b(?:plan|moule|planche|surface|plaque|table)\b/.test(reste) ? 'muet' : 'ajouter';
  if (/^(?:prendre|cailler|vieillir)$/.test(w) && aux) return 'repos';
  if (/^ouvrir$/.test(w) && aux) return 'cuire';
  if (/^tomb/.test(w)) return aux ? 'cuire' : null;
  if (/^assembl/.test(w)) return /,.* et /.test(reste) ? 'melanger' : null;
  if (/^port(?:er|ez)$/.test(w) && /°/.test(reste)) return 'cuire';
  if (/^(?:conserv|gard|stock|entrepos)/.test(w)) {
    if (/\b(?:au chaud|de cote|un peu|l'eau|le jus)\b/.test(reste)) return 'muet';
    return /\b(?:au (?:frais|refrigerateur|froid|frigo))\b/.test(reste) &&
      !/\b(?:jours?|semaines?|mois)\b/.test(reste)
      ? 'repos'
      : 'muet';
  }
  if (RETIRE.test(w)) {
    if (/^sort/.test(w)) return 'muet';
    if (/^jet/.test(w) && /\bdans\b/.test(reste))
      return /\beau\b/.test(reste) ? 'cuire' : 'ajouter';
    return /^[a-z]+ (?:(?:la|le|les) )?(?:[a-z]+ )?(?:du |de la |de l'|des )?(?:feu|four|poele|plaque|refrigerateur|frigo|casserole|couvercle|papier|film|grille)/.test(
      reste
    )
      ? 'muet'
      : 'retire';
  }
  if (POSER.test(w) || /^reserv(?:er|ez)$/.test(w)) {
    if (CONGELE.test(reste)) return 'repos';
    if (AU_FROID.test(reste)) return 'repos';
    if (AU_FOUR.test(reste)) return 'four';
    if (/^reserv/.test(w)) return 'muet';
    if (
      /\b(?:au|a) ?(?:l')?(?:egoutter|sur papier absorbant)|\bpapier absorbant\b|\bpassoire\b/.test(
        reste
      )
    )
      return 'egoutter';
    if (/^plong|^replong|^jet/.test(w))
      return /\b(?:bouillante?|huile|friture|fremissante?|bouillon|chaude)\b/.test(reste)
        ? 'cuire'
        : /\beau (?:froide|glacee)|\bbain\b|\bglacons\b/.test(reste)
          ? 'repos'
          : null;
    return 'poser';
  }
  if (REPOS.test(w))
    return CONGELE.test(reste) || !/^(?:lev|pouss)/.test(w) || aux ? 'repos' : null;
  const g = GESTES.find(([, re]) => re.test(w));
  if (
    g &&
    g[0] === 'assaisonner' &&
    /^[a-z]+ (?:l'eau|leur eau|une? (?:grande? )?(?:casserole|marmite))/.test(reste)
  )
    return 'muet';
  if (g && g[0] === 'cuire') {
    if (/^epaiss/.test(w) && !aux) return 'muet';
    if (
      AU_FOUR.test(reste) ||
      (/\b(?:1[2-9]\d|2[0-9]\d) ?°/.test(reste) &&
        !/\b(?:huile|friture|friteuse|bain|poele|gaufrier)\b/.test(reste))
    )
      return 'four';
    return 'cuire';
  }
  if (g) return g[0];
  if (COUPE.test(w)) return 'couper';
  if (PREPARE.test(w)) return 'prepare';
  if (MUETS.test(w)) return 'muet';
  return null;
}

/* --------------------------------------------------- repères --------------------------------------------------- */

const NB =
  '(\\d+(?:[.,]\\d+)?|une?|deux|trois|quatre|cinq|six|huit|dix|douze|demi|une demi|quinze|vingt|trente|quelques)';
const DUREE = new RegExp(
  `\\b${NB}(?: ?(?:a|ou|-|–|et) ?${NB})?[ -]?(heures?|h|minutes?|min|mn|secondes?|sec|s|nuits?|jours?|semaines?)\\b(?: ?(et demie|et quart|\\d{1,2})(?! ?(?:g|ml|cl|cm|°|(?:a|ou) \\d+ ?(?:min|mn|g\\b)))\\b)?`,
  'g'
);
const MOTS_NB = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  huit: 8,
  dix: 10,
  douze: 12,
  quinze: 15,
  vingt: 20,
  trente: 30,
  demi: 0.5,
  'une demi': 0.5,
};
const nombre = (x) => (x in MOTS_NB ? MOTS_NB[x] : parseFloat(String(x).replace(',', '.')));
const FACTEUR = (u) =>
  /^h/.test(u)
    ? 60
    : /^s(?:ec|$)/.test(u)
      ? 1 / 60
      : /^nuit/.test(u)
        ? 480
        : /^jour/.test(u)
          ? 1440
          : /^sem/.test(u)
            ? 10080
            : 1;
const arrondi = (n) => Math.round(n * 100) / 100;

/** Première durée dite (« 1 h 30 » = 90, « 10 à 12 minutes » = 10 à 12) : { min, minMax, i } ou null. */
function dureeDans(s) {
  DUREE.lastIndex = 0;
  let m;
  while ((m = DUREE.exec(s))) {
    const avant = s.slice(Math.max(0, m.index - 24), m.index);
    // « toutes les 10 minutes », « au bout de 5 minutes », « 5 minutes avant la fin » : pas la durée du geste
    if (/\b(?:toutes les|au bout de|apres|tous les|a|il y a|les|dernieres?) $/.test(avant))
      continue;
    if (/^ (?:avant la fin|plus tard|apres)\b/.test(s.slice(DUREE.lastIndex))) continue;
    if (/\b(?:blanchi|cuit)e?s? $/.test(avant)) continue; // « le chou, blanchi 5 minutes » : déjà fait
    if (/^ fois\b/.test(s.slice(DUREE.lastIndex))) continue; // « une seconde fois »
    if (m.index < 4 && /^ avant\b/.test(s.slice(DUREE.lastIndex))) continue;
    if (/\bpar (?:kilo|kg|livre)/.test(s.slice(DUREE.lastIndex, DUREE.lastIndex + 14))) continue;
    const f = FACTEUR(m[3]);
    const a = nombre(m[1]);
    if (!Number.isFinite(a)) continue;
    let min = a * f;
    let max = m[2] ? nombre(m[2]) * f : null;
    if (m[4] && f === 60) {
      const plus = m[4] === 'et demie' ? 30 : m[4] === 'et quart' ? 15 : Number(m[4]);
      if (max) max += plus;
      else min += plus;
    }
    // « 45 minutes à 1 heure »
    const suite = /^ ?(?:a|ou|-) (\d+|une) ?(heures?|h)\b(?: ?(\d{1,2})\b)?/.exec(
      s.slice(DUREE.lastIndex)
    );
    if (suite && !max && (f === 1 || f === 60)) max = nombre(suite[1]) * 60 + Number(suite[3] || 0);
    if (!(min > 0) || (max && max <= min)) max = null;
    return { min: arrondi(min), minMax: max ? arrondi(max) : null, i: m.index, j: DUREE.lastIndex };
  }
  return null;
}

function reperesDe(s) {
  const d = dureeDans(s.replace(/\([^)]*\)/g, (x) => ' '.repeat(x.length))) || dureeDans(s);
  const t = /(\d{2,3})(?: ?(?:a|-|ou) ?(\d{2,3}))? ?°/.exec(s);
  // « 1 heure 30 à 180 °C » : 30 est la fin de la durée
  const temp = !t
    ? 0
    : Number(
        t[2] && (/\bh(?:eures?)? ?$/.test(s.slice(0, t.index)) || t[1] * 2 < t[2]) ? t[2] : t[1]
      );
  const feu =
    /\bfeu (?:tres |assez |plutot |bien )?(doux|moyen|vif|fort|modere)\b|\b(petit|grand) feu\b/.exec(
      s
    );
  const f = feu && (feu[1] || feu[2]);
  return {
    min: d ? d.min : null,
    minMax: d ? d.minMax : null,
    temp: temp >= 30 && temp <= 300 ? temp : null,
    feu: !f ? null : /doux|petit/.test(f) ? 'doux' : /moyen|modere/.test(f) ? 'moyen' : 'vif',
    couvert:
      /\ba couvert\b|\bsous (?:un )?couvercle\b|\bavec (?:un|le) couvercle\b|\bcouvr(?:ir|ez)\b(?! (?:largement |juste |a hauteur |tout juste )?(?:de|d'|du|avec)\b)(?! d')/.test(
        s
      ) && !/\bsans couvrir\b/.test(s),
    frais: AU_FROID.test(s),
    ...(d && /de chaque cote|par face|sur chaque face/.test(s) ? { fois: 2 } : null),
  };
}
const aRepere = (r) => !!(r.min || r.temp || r.feu || r.couvert || r.frais);

const differe = (a, b, cle) => !!(a[cle] && b[cle] && a[cle] !== b[cle]);

function unirReperes(a, b, somme) {
  const r = { ...a };
  if (a.min && b.min && somme) {
    const [x, y] = [a.fois || 1, b.fois || 1];
    const max = (a.minMax || a.min) * x + (b.minMax || b.min) * y;
    r.min = arrondi(a.min * x + b.min * y);
    delete r.fois;
    r.minMax = max > r.min ? arrondi(max) : null;
  } else if (!a.min) {
    r.min = b.min;
    r.minMax = b.minMax;
    if (b.fois) r.fois = b.fois;
  }
  // deux temps à des réglages différents, réunis faute de place : la durée totale, sans un réglage à moitié faux
  r.temp = somme && differe(a, b, 'temp') ? null : a.temp || b.temp;
  r.feu = somme && differe(a, b, 'feu') ? null : a.feu || b.feu;
  r.couvert = a.couvert || b.couvert;
  r.frais = a.frais || b.frais;
  return r;
}

/* --------------------------------------------------- découpage --------------------------------------------------- */

/** Bornes des phrases dans le texte préparé, au même découpage que l'affichage (phrases.js). */
function bornes(texte, longueur) {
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

const PRONOM = /(?:^|[ ,(])(les|la|le|l'|en|y) ?$/;
// « avant de servir », « pour décorer », « à faire » : pas une action.
const SUBORDONNE =
  /\b(?:pour|sans|afin de|afin d'|avant de|avant d'|de|d'|a|pas|jamais|peut|peuvent|doit|doivent|va|vont|puisse|puissent|faut|jusqu'a|qui|que|qu'on|qu'il|qu'elle|plutot que|au lieu de) (?:(?:les|la|le|l'|en|y|s'|se|bien|tout|trop|ne pas|pas|encore|legerement|completement|juste|presque) ?)*$/;

/** Propositions d'une phrase : [{ w, i, j, aux, pronom, texte }]. */
function propositions(s, i0, i1, mentions) {
  const out = [];
  const re = /[a-z]+/g;
  re.lastIndex = i0;
  let m;
  let aux = null;
  while ((m = re.exec(s)) && m.index < i1) {
    const w = m[0];
    const i = m.index;
    if (!estVerbe(w) || mentions.some((x) => i >= x.i && i < x.j)) continue;
    const avant = s.slice(Math.max(i0, i - 50), i);
    // « faire revenir », « laisser le riz cuire » : l'auxiliaire et son verbe ne font qu'un
    if (aux && !/[,;:]|\b(?:et|puis|ou|pour|avant)\b/.test(s.slice(aux.i + aux.w.length, i))) {
      aux.w = w;
      aux.aux = true;
      if (!AUXILIAIRE.test(w)) aux = null;
      continue;
    }
    aux = null;
    if (SUBORDONNE.test(avant)) {
      if (AUXILIAIRE.test(w)) aux = { w, i }; // « sans le faire bouillir » : ni l'un ni l'autre
      continue;
    }
    const p = PRONOM.exec(avant);
    const c = { w, i, aux: false, pronom: p ? p[1] : null };
    out.push(c);
    if (AUXILIAIRE.test(w)) aux = c;
  }
  out.forEach((c, n) => {
    c.j = n + 1 < out.length ? out[n + 1].i : i1;
    c.debut = c.i;
    c.texte = s.slice(c.i, c.j);
  });
  if (out.length) out[0].debut = i0;
  return out;
}

/* ----------------------------------------------- coupe par défaut ----------------------------------------------- */

const EN_LAMELLES = new Set(
  'poivron oignon oignon-rouge champignon shiitake cepe chou chou-vert chou-rouge chou-chinois chou-kale fenouil endive epinard blette pak-choi salade tortilla magret-canard'.split(
    ' '
  )
);
const EN_QUARTIERS = new Set(
  'citron citron-vert pomme poire orange clementine peche nectarine abricot prune figue tomate tomate-verte betterave'.split(
    ' '
  )
);
const EN_MOITIES = new Set(
  'tomate-cerise fraise raisin cerise oeuf mirabelle radis pain-burger'.split(' ')
);
const EN_TRANCHES = new Set(
  'baguette pain-campagne pain-mie pain-seigle brioche pain-epices mozzarella burrata halloumi saumon-fume jambon-cru rosette pastrami pasteque melon pain-sans-gluten'.split(
    ' '
  )
);
const EN_HACHE = new Set(
  'ail echalote piment-frais citronnelle noix noisette amande pistache cacahuete noix-pecan noix-de-cajou pignons-de-pin chocolat-noir chocolat-blanc capres anchois raisins-secs roquette oseille cresson'.split(
    ' '
  )
);
const EN_DES = new Set(
  'beurre beurre-demi-sel avocat mangue tofu tofu-fume jambon-blanc bacon dinde-jambon'.split(' ')
);

/** Forme prudente quand le texte dit seulement « couper ». */
function formeParDefaut(key) {
  if (HERBES.has(key) || EN_HACHE.has(key)) return 'hache';
  if (/^(?:brocoli|chou-fleur)$/.test(key)) return 'fleurettes';
  if (key === 'gingembre' || key === 'parmesan') return 'rape';
  if (EN_QUARTIERS.has(key)) return 'quartiers';
  if (EN_MOITIES.has(key)) return 'moitie';
  if (EN_LAMELLES.has(key)) return 'lamelles';
  if (EN_TRANCHES.has(key)) return 'tranches';
  if (EN_DES.has(key) || FROMAGES.has(key)) return 'des';
  if (LONGS.has(key) && !/^(?:haricot-vert|asperge-verte|salsifis)$/.test(key)) return 'rondelles';
  return 'morceaux';
}

/** Forme écrite entre i et j, quand la lecture des coupes ne l'a pas rattachée (« en deux tronçons »). */
function formeEcrite(s, i, j, key) {
  const bout = s.slice(i, j).replace(/\ben (?:deux|trois|cinq|sept) (?=[a-z]+s\b)/g, 'en ');
  EN_FORME.lastIndex = 0;
  const m = EN_FORME.exec(bout);
  return m ? formeSensee(formeDe(m[0]), key) : null;
}

const JAMAIS = new Set('oeuf lait yaourt creme margarine-vegetale grains-kefir levain'.split(' '));

/** Aliments cités, sans les faux : « jusqu'à obtenir une crème lisse », « pendant la cuisson de la viande : ». */
const citesDe = ({ txt, mentions }) =>
  mentions.filter(
    (x) =>
      !/\b(?:obtenir|former|forme|devien[a-z]+) (?:une?|des) (?:belle |sorte de )?$/.test(
        txt.s.slice(Math.max(0, x.i - 40), x.i)
      ) &&
      !/\bpendant la cuisson (?:du|de|des) [^:,.;]*$/.test(txt.s.slice(Math.max(0, x.i - 60), x.i))
  );

/* --------------------------------------------------- une étape --------------------------------------------------- */

const ajouterCle = (action, key) => {
  if (!action.cles.includes(key)) action.cles.push(key);
};
const nouvelle = (geste, phrase, i, cles = [], reperes = VIDE) => ({
  geste,
  phrase,
  i,
  cles: [...cles],
  reperes: { ...VIDE, ...reperes },
});

const REPRISE = /\b(?:reste|restant\w*|moitie|autres?|derniere?s?|reserve\w*)\b[^,.;]*$/;

// « former des boulettes et les cuire » : « les » n'est plus l'aliment d'avant
const NOUVEL_OBJET =
  /^[a-z]+ (?:[a-z]+ement )?(?:les?|la|l'|des|une?|chaque|\d+) ?(?!feu|four|tout|temps|poele|casserole|plat|chair|pulpe|fois|peu|minutes?|heures?|cuisson)[a-z]/;

/** Coupes utiles de l'étape : { tete, apres } ; apres : ce qui se coupe une fois cuit ou reposé. */
function trierCoupes(detail, props, coupesAvant, vusAvant) {
  const { txt, mentions } = detail;
  const coupes = detail.coupes.map((c) =>
    c.forme ? c : { ...c, forme: formeEcrite(txt.s, c.men.j, c.men.j + 45, c.key) }
  );
  // « éplucher l'ananas et couper la chair en morceaux »
  props.forEach((p) => {
    if (p.geste !== 'couper' || !p.chair) return;
    p.cles
      .filter((key) => coupable(key) && !coupes.some((c) => c.key === key))
      .forEach((key) =>
        coupes.push({
          key,
          forme: formeEcrite(txt.s, p.i, p.j, key),
          taille: null,
          pos: p.i,
          inf: true,
          men: { i: p.i - 1, j: p.i },
        })
      );
  });
  // « poivrons et oignons, coupés en dés » : la coupe vaut pour toute la liste
  const groupe = /, (?:coupe|taille|detaille|tranche|emince|hache|rape)e?s\b/g;
  let g;
  while ((g = groupe.exec(txt.s))) {
    let fin = g.index;
    for (let n = mentions.length - 1; n >= 0; n--) {
      const x = mentions[n];
      if (x.j > fin) continue;
      if (!/^[a-z ]{0,12}(?:,| et|)(?: (?:les?|la|l'|des))? ?$/.test(txt.s.slice(x.j, fin))) break;
      const [key] = x.cles;
      if (x.cles.length === 1 && coupable(key) && !coupes.some((c) => c.key === key))
        coupes.push({
          key,
          forme: formeEcrite(txt.s, g.index, g.index + 45, key),
          taille: null,
          pos: g.index,
          men: x,
        });
      fin = x.i;
    }
  }
  const chaud = props.filter((p) => CHALEUR.test(p.geste) || /^(?:repos|egoutter)$/.test(p.geste));
  const tete = new Map();
  const apres = [];
  [...coupes]
    .sort((x, y) => x.men.i - y.men.i || x.pos - y.pos)
    .forEach((c) => {
      const { key } = c;
      if (
        JAMAIS.has(key) &&
        !(
          key === 'oeuf' &&
          /\bdurs?\b|\becal|\ben (?:deux|quatre|quartiers|rondelles|tranches)\b/.test(txt.s)
        )
      )
        return;
      const deja = coupesAvant.get(key);
      const cuit = c.inf
        ? chaud.find((p) => p.i < c.pos && (!p.cles.length || p.cles.includes(key)))
        : null;
      const vuAvant =
        vusAvant.has(key) ||
        (cuit && mentions.some((x) => x.i < cuit.j && x.i < c.pos && x.cles.includes(key)));
      if (cuit && vuAvant) {
        if (deja && deja.forme === c.forme) return;
        const p = props.filter((x) => x.i <= c.pos).pop() || cuit;
        apres.push({ key, forme: c.forme, taille: c.taille, prop: p, pos: c.pos });
        return;
      }
      if (deja) {
        if (c.nom || !c.forme || deja.forme === c.forme) return;
        if (!c.inf && !REPRISE.test(txt.s.slice(Math.max(0, c.men.i - 45), c.men.i))) return;
      }
      const t = tete.get(key);
      if (t && (t.forme || !c.forme)) return;
      tete.set(key, {
        key,
        forme: c.forme,
        taille: c.taille,
        pos: Math.min(c.pos, t ? t.pos : c.pos),
      });
    });
  return { tete: [...tete.values()], apres };
}

function actionsDeLEtape(texte, detail, ctx) {
  const { txt } = detail;
  const { s } = txt;
  const mentions = citesDe(detail);
  const phrases = bornes(texte, s.length);
  const props = [];
  phrases.forEach(([i0, i1], phrase) =>
    propositions(s, i0, i1, mentions).forEach((p) => props.push({ ...p, phrase }))
  );
  props.forEach((p) => {
    p.geste = gesteDuVerbe(p.w, s.slice(p.i, p.j), p.aux);
    p.mentions = mentions.filter((x) => x.i >= p.debut && x.i < p.j);
    p.cles = [...new Set(p.mentions.flatMap((x) => x.cles))];
    const imp = IMPLICITES.find(([re]) => re.test(p.w));
    const dit = imp && imp[1].find((k) => ctx.cles.includes(k));
    if (dit && !p.cles.includes(dit)) p.cles.unshift(dit);
  });
  // « peler et concasser les tomates » : le premier verbe prend les aliments du second
  for (let n = props.length - 2; n >= 0; n--) {
    const p = props[n];
    if (p.cles.length || p.pronom || props[n + 1].phrase !== p.phrase || props[n + 1].pronom)
      continue;
    if (
      /^[a-z]+(?: (?:si besoin|bien|soigneusement|finement|rapidement))?,?(?: et| puis| ou)? ?(?:bien |soigneusement |finement |grossierement )?$/.test(
        p.texte
      )
    )
      p.cles = [...props[n + 1].cles];
  }
  // pronoms : « et les enfourner » reprend les aliments de la proposition d'avant
  let objets = ctx.objets.length > 4 ? [] : ctx.objets;
  props.forEach((p) => {
    p.repris = !!p.pronom && /^(?:l|e)/.test(p.pronom);
    if (p.repris && objets.length) {
      const l = p.pronom === 'le' || p.pronom === 'la' ? objets.slice(0, 1) : objets;
      p.cles = [...new Set([...l, ...p.cles])];
    }
    // seuls les compléments directs se reprennent (« les frire dans l'huile, puis les égoutter »)
    const directs = p.mentions
      .filter(
        (x) =>
          x.i > p.i &&
          !/\b(?:avec|dans|sur|a|au|aux|sous|en|pendant)\b/.test(s.slice(p.i + p.w.length, x.i))
      )
      .flatMap((x) => x.cles);
    if (
      p.geste === 'couper' &&
      !p.cles.length &&
      objets.length === 1 &&
      /^[a-z]+ (?:finement |grossierement )?(?:la|leur) (?:chair|pulpe)\b/.test(p.texte)
    ) {
      p.chair = true;
      p.cles = [...objets];
    } else if (directs.length) objets = p.repris ? [...new Set([...objets, ...directs])] : directs;
    else if (!p.pronom && NOUVEL_OBJET.test(p.texte)) objets = [];
  });

  const { tete, apres } = trierCoupes(detail, props, ctx.coupes, ctx.vus);
  const coupees = new Set([...tete, ...apres].map((c) => c.key));
  let actions = [];
  const muets = []; // laissés de côté : { p, fort }
  const attente = []; // repères d'un verbe muet, pour la cuisson voisine
  props.forEach((p) => {
    const rep = reperesDe(s.slice(p.debut, p.j));
    let g = p.geste;
    if (g === 'ajouter' && /^couvr/.test(p.w)) rep.couvert = false; // « couvrir de fromage »
    if (g === 'servir') Object.assign(rep, { min: null, minMax: null, temp: null }); // « servir avec le riz cuit 12 minutes »
    const prochains = props.filter((x) => x.phrase === p.phrase && x.i > p.i);
    if (g === 'couper') {
      apres
        .filter((c) => c.prop === p)
        .forEach((c) => {
          const der = actions[actions.length - 1];
          if (der && der.geste === 'couper' && der.apres) der.coupes.push(c);
          else actions.push({ ...nouvelle('couper', p.phrase, p.i), apres: true, coupes: [c] });
        });
      const l = actions[actions.length - 1];
      if (l && l.apres) l.cles = l.coupes.map((c) => c.key);
      if (![...tete, ...apres].some((c) => c.pos === p.i || p.cles.includes(c.key)))
        muets.push({ p, fort: true });
      else if (rep.min || rep.feu) attente.push({ p, rep });
      return;
    }
    if (g === 'poser') g = p.cles.length ? 'ajouter' : 'pose-vide';
    if (g === 'remuer')
      g =
        p.cles.length &&
        !/\b(?:souvent|regulierement|constamment|temps en temps|sans cesse|delicatement)\b/.test(
          p.texte
        )
          ? 'melanger'
          : 'muet';
    if (g === 'pose-vide' || g === 'muet') {
      // « laisser 10 minutes à feu doux », « réserver 1 heure »
      if (/^(?:laiss|reserv|mett|fai|gard|plac|compt)/.test(p.w) && rep.min && !/^compt/.test(p.w))
        g =
          rep.feu || (/\b(?:cuisson|feu|fremi|frire)/.test(p.texte) && !/hors du feu/.test(p.texte))
            ? 'cuire'
            : 'repos';
      else {
        if (aRepere(rep) && !/^sort/.test(p.w)) attente.push({ p, rep });
        muets.push({ p, fort: g === 'pose-vide' });
        return;
      }
    }
    if (g === 'prepare') {
      const reste = p.cles.filter((k) => !coupees.has(k));
      const sert = prochains.some((x) => x.geste && !/^(?:muet|prepare|retire)$/.test(x.geste));
      if (p.cles.length && (!reste.length || sert)) muets.push({ p, fort: false });
      else muets.push({ p, fort: true });
      return;
    }
    if (g === 'retire') {
      // la phrase entière pour un laurier retiré : seulement s'il finirait mixé, ou si elle ne dit que cela
      const seul = !props.some(
        (x) =>
          x.phrase === p.phrase && x !== p && x.geste && !/^(?:muet|prepare|retire)$/.test(x.geste)
      );
      const mixe = props.some((x) => x.i > p.i && x.geste === 'mixer');
      muets.push({ p, fort: seul || mixe, retire: true });
      p.cles.forEach((k) => ctx.retires.add(k));
      return;
    }
    if (g === null)
      g =
        /^plong/.test(p.w) && p.cles.length && prochains.some((x) => CHALEUR.test(x.geste))
          ? 'ajouter'
          : 'autre';
    if (g === 'repos' && CONGELE.test(p.texte)) g = 'autre'; // « au congélateur » : le repère « au frais » serait faux
    if (g === 'retourner' && (/\bmi[- ]cuisson\b|\ba mi\b/.test(p.texte) || p.aux)) {
      muets.push({ p, fort: false });
      return;
    }
    if (AVEC_ALIMENT.test(g) && !p.cles.length) {
      const av = actions.filter((x) => x.cles.length).pop();
      const eau = /\b(?:eau|glace|glacons)\b/.test(p.texte);
      if (g === 'melanger' && (av || ctx.derniers.length))
        p.cles = av ? [...av.cles] : [...ctx.derniers];
      else if (g === 'ajouter' && eau && prochains.some((x) => CHALEUR.test(x.geste))) {
        muets.push({ p, fort: false });
        return;
      } else {
        // « saler » sans sel dans la liste, « couvrir d'eau » : la phrase, si rien d'autre ne la montre
        if (aRepere(rep)) attente.push({ p, rep });
        muets.push({
          p,
          fort: g !== 'assaisonner',
          perdu: /^(?:r?ajout|incorpor)/.test(p.w) && !eau,
        });
        return;
      }
    }
    // « cuire 6 minutes à 170 °C, puis 2 minutes à 180 °C » : deux temps
    const morceaux = CHALEUR.test(g)
      ? p.texte.split(/(?=,? puis (?:encore |pendant )?\d+ ?(?:a \d+ )?min)/)
      : [p.texte];
    if (morceaux.length > 1) {
      morceaux.forEach((x, n) =>
        actions.push(nouvelle(g, p.phrase, p.i + n, p.cles, reperesDe(x)))
      );
      return;
    }
    actions.push(nouvelle(g, p.phrase, p.i, p.cles, rep));
  });

  // Coupes d'abord : une seule action, en tête de la phrase où elles servent
  if (tete.length) {
    const pos = Math.min(...tete.map((c) => c.pos));
    const phrase = Math.max(
      0,
      phrases.findIndex(([i0, i1]) => pos >= i0 && pos < i1)
    );
    const a = {
      ...nouvelle(
        'couper',
        phrase,
        phrases[phrase][0] - 0.5,
        tete.map((c) => c.key)
      ),
      coupes: tete,
    };
    // lavés ou épluchés d'abord quand le texte le dit (« laver et couper »)
    const n = actions.findIndex(
      (x) =>
        x.phrase >= phrase &&
        !(
          x.phrase === phrase &&
          /^(?:laver|eplucher)$/.test(x.geste) &&
          (x.i < pos || (x.cles.length && x.cles.every((k) => tete.some((c) => c.key === k))))
        )
    );
    actions.splice(n < 0 ? actions.length : n, 0, a);
  }

  // Verbes laissés de côté : 'autre' quand la phrase dirait quelque chose qui se perd
  muets.forEach(({ p, fort, retire, perdu }) => {
    const voisines = actions.filter((x) => x.phrase === p.phrase);
    if (!fort) return;
    const connus = p.cles.length && p.cles.every((k) => voisines.some((x) => x.cles.includes(k)));
    if (!retire && connus) return;
    if (
      !retire &&
      !perdu &&
      !p.cles.length &&
      voisines.some((x) => x.geste !== 'couper' || x.apres)
    )
      return;
    if (voisines.some((x) => x.geste === 'autre')) return;
    const n = actions.findIndex((x) => x.i > p.i);
    actions.splice(
      n < 0 ? actions.length : n,
      0,
      nouvelle('autre', p.phrase, p.i, p.cles, reperesDe(p.texte))
    );
  });
  // Une seule carte 'autre' par phrase : elle montre toute la phrase
  const vusAutre = new Map();
  actions = actions.filter((x) => {
    if (x.geste !== 'autre') return true;
    const y = vusAutre.get(x.phrase);
    if (!y) return vusAutre.set(x.phrase, x);
    x.cles.forEach((k) => ajouterCle(y, k));
    y.reperes = unirReperes(y.reperes, x.reperes);
    return false;
  });
  // Repères d'un verbe muet (« couvrir », « baisser le feu ») : à la cuisson ou au repos le plus proche
  attente.forEach(({ p, rep }) => {
    const ok = (x) => CHALEUR.test(x.geste) || x.geste === 'repos';
    const a =
      actions.find((x) => x.phrase === p.phrase && x.i > p.i && ok(x)) ||
      actions.filter((x) => x.i <= p.i && ok(x)).pop();
    if (a) a.reperes = unirReperes(a.reperes, rep);
  });

  return { actions, objets };
}

/* ---------------------------------------------------- fusion ---------------------------------------------------- */

/** Deux gestes voisins en un seul : [coût, geste], ou null s'ils ne se confondent pas. */
function proximite(a, b) {
  const g = a.geste;
  const h = b.geste;
  // deux durées : deux minuteurs, jamais additionnés (« 10 minutes à 250 °C, puis 50 minutes à 180 °C »)
  if (a.reperes.min && b.reperes.min) return null;
  if (/^(?:laver|eplucher)$/.test(g) && h === 'couper' && a.cles.every((k) => b.cles.includes(k)))
    return [4, 'couper'];
  if (g === 'couper' || h === 'couper') return null;
  // « à 250 °C, puis à 180 °C » : deux cuissons, réunies en tout dernier recours
  if (g === h && (differe(a.reperes, b.reperes, 'temp') || differe(a.reperes, b.reperes, 'feu')))
    return [10, g];
  const paire = (x, y) => (g === x && h === y) || (g === y && h === x);
  // « … laisser mijoter 15 minutes. Cuire le riz. » : deux cuissons, pas une
  if (
    g === h &&
    a.phrase !== b.phrase &&
    /^(?:cuire|four|bouillir|melanger|mixer|battre)$/.test(g) &&
    b.cles.some((k) => !a.cles.includes(k))
  )
    return [6, g];
  if (g === h) return [0, g];
  if (paire('assaisonner', 'ajouter')) return [1, 'ajouter'];
  if (paire('assaisonner', 'melanger')) return [1, 'melanger'];
  if (g === 'ajouter' && h === 'melanger') return [1, 'melanger'];
  if (g === 'laver' && h === 'eplucher') return [2, 'eplucher'];
  if (paire('melanger', 'battre')) return [3, 'melanger'];
  if (paire('assaisonner', 'battre')) return [2, 'battre'];
  if (paire('mixer', 'assaisonner')) return [2, 'mixer'];
  if (paire('retourner', 'cuire')) return [2, 'cuire'];
  if (paire('retourner', 'four')) return [2, 'four'];
  if (g === 'melanger' && h === 'ajouter') return [3, 'melanger'];
  if (paire('assaisonner', 'cuire')) return [3, 'cuire'];
  if (g === 'bouillir' && h === 'cuire') return [3, 'cuire'];
  if (paire('ajouter', 'servir')) return [4, 'servir'];
  if (g === 'assaisonner' && h === 'servir') return [4, 'servir'];
  if (paire('ajouter', 'battre')) return [4, 'battre'];
  if (paire('ajouter', 'mixer')) return [4, 'mixer'];
  // « réchauffer les pitas, les garnir de tomate » : la tomate ne cuit pas
  if (paire('ajouter', 'cuire')) return [g === 'cuire' ? 6 : 5, 'cuire'];
  if (paire('ajouter', 'bouillir')) return [5, 'bouillir'];
  if (paire('ajouter', 'four')) return [5, 'four'];
  if (g === 'assaisonner') return [5, h];
  if (h === 'assaisonner') return [5, g];
  if (paire('laver', 'egoutter')) return [4, 'laver'];
  if (/^(?:egoutter|laver|eplucher)$/.test(g)) return [6, h];
  if (h === 'egoutter') return [6, g];
  // la phrase entière en titre dit déjà de servir
  if (a.phrase === b.phrase && g === 'autre' && h === 'servir') return [4, 'autre'];
  if (a.phrase === b.phrase) return [g === 'autre' || h === 'autre' ? 5 : 8, 'autre'];
  return [9, h === 'autre' ? 'autre' : g === 'autre' ? 'autre' : h === 'servir' ? g : h];
}

function fondre(a, b, geste) {
  const meme = a.geste === b.geste;
  // la phrase à montrer reste celle de l'action 'autre'
  const phrase =
    geste === 'autre' && a.geste !== 'autre' && b.geste === 'autre' ? b.phrase : a.phrase;
  if (geste === 'couper') return { ...b, reperes: unirReperes(b.reperes, a.reperes) };
  const out = { ...a, geste, phrase, cles: [...a.cles] };
  b.cles.forEach((k) => ajouterCle(out, k));
  out.reperes = unirReperes(a.reperes, b.reperes, meme);
  return out;
}

function reduire(actions) {
  const l = [...actions];
  const passe = (seuil) => {
    let mieux = null;
    for (let n = 0; n + 1 < l.length; n++) {
      const p = proximite(l[n], l[n + 1]);
      if (p && p[0] <= seuil && (!mieux || p[0] < mieux.p[0])) mieux = { n, p };
    }
    if (!mieux) return false;
    l.splice(mieux.n, 2, fondre(l[mieux.n], l[mieux.n + 1], mieux.p[1]));
    return true;
  };
  while (passe(1));
  while (l.length > 3 && passe(3));
  while (l.length > MAX && passe(9));
  while (l.length > MAX) {
    // coupes et gestes alternés : les deux coupes se rejoignent en tête
    const c = l.findIndex((x) => x.geste === 'couper');
    const d = l.findIndex((x, n) => n > c && x.geste === 'couper');
    if (c < 0 || d < 0) break;
    const [y] = l.splice(d, 1);
    y.coupes.forEach((k) => {
      if (l[c].cles.includes(k.key)) return;
      l[c].cles.push(k.key);
      l[c].coupes.push(k);
    });
    while (l.length > MAX && passe(9));
  }
  while (l.length > MAX && passe(10));
  return l;
}

/* ---------------------------------------------------- recette ---------------------------------------------------- */

/** « 2 cuillères à soupe d'huile » n'est pas une soupe, ni « à café » du café : même longueur, mot neutre. */
const sansMesure = (etape) =>
  typeof etape === 'string'
    ? etape.replace(
        /(cuill[a-zéèê]*\.? (?:à|a) )(soupe|café|cafe)(?![a-zé])/gi,
        (x, a, b) => a + 'xxxxx'.slice(0, b.length)
      )
    : etape;

const repli = () => [nouvelleVue('autre', [], VIDE, 0)];
const nouvelleVue = (geste, lignes, reperes, phrase) => ({
  geste,
  lignes,
  reperes: { ...reperes },
  phrase,
});

/** Première forme dite plus loin dans la recette pour cet aliment (« couper l'oignon », puis « l'oignon émincé »). */
function formePlusLoin(lues, n, key) {
  for (let k = n; k < lues.length; k++) {
    const d = lues[k].detail;
    const c =
      d && d.coupes.find((x) => x.key === key && x.forme && (x.forme !== 'ecrase' || k === n));
    if (c) return c.forme;
  }
  return null;
}

/**
 * Actions d'une recette, étape par étape.
 * frSteps : étapes en français ; ingredients : [{ key }] ou [key] ; nomFr : (key) -> nom français (ou table)
 * -> tableau aligné sur frSteps, chaque élément non vide :
 *    [{ geste, lignes: [{ key, forme, taille, nouvelle, premiere }], reperes, phrase }]
 * premiere : première action de la recette où l'aliment paraît ; phrase : rang de la phrase (phrases.js).
 */
export function actionsDeRecette(recette) {
  let lues = [];
  let cles = [];
  try {
    lues = lireRecette(
      estObjet(recette) ? { ...recette, frSteps: arr(recette.frSteps).map(sansMesure) } : recette
    );
    cles = arr(estObjet(recette) ? recette.ingredients : null)
      .map((x) => (typeof x === 'string' ? x : estObjet(x) ? x.key : null))
      .filter((x) => typeof x === 'string');
  } catch (_e) {
    return [];
  }
  const etapes = arr(estObjet(recette) ? recette.frSteps : null);
  const coupes = new Map(); // key -> { forme, taille }
  const vus = new Set();
  let derniers = [];
  let objets = [];
  return etapes.map((etape, n) => {
    try {
      const detail = lues[n] && lues[n].detail;
      if (!detail) return repli();
      const retires = new Set(); // sortis du plat : rien à montrer
      const lue = actionsDeLEtape(etape, detail, { cles, coupes, vus, derniers, objets, retires });
      let { actions } = lue;
      objets = lue.objets;
      const mentions = citesDe(detail);
      // Aliment cité que rien ne montre : à l'action de sa place, sinon à la voisine
      if (!actions.length) actions = [nouvelle('autre', 0, 0)];
      const montres = new Set(actions.flatMap((x) => x.cles));
      mentions.forEach((x) =>
        x.cles.forEach((key) => {
          if (montres.has(key) || retires.has(key)) return;
          montres.add(key);
          const libres = actions.filter((y) => y.geste !== 'couper');
          let a = libres.filter((y) => y.i <= x.i).pop() || libres[0];
          // « cuire les pommes de terre, les écraser avec le beurre » : le beurre s'ajoute après la coupe
          const n = actions.findIndex((y) => y.apres && a && y.i > a.i && y.i <= x.i);
          if (n >= 0) {
            a = nouvelle('ajouter', actions[n].phrase, actions[n].i);
            actions.splice(n + 1, 0, a);
          }
          if (!a) {
            a = nouvelle('autre', 0, 0);
            actions.push(a);
          }
          ajouterCle(a, key);
        })
      );
      actions = reduire(actions);
      const vues = actions.map((a) => {
        if (a.coupes)
          a.coupes.forEach((c) => {
            const avant = coupes.get(c.key);
            const forme = c.forme || formePlusLoin(lues, n, c.key) || formeParDefaut(c.key);
            coupes.set(c.key, {
              forme,
              taille: c.taille || (avant && avant.forme === forme ? avant.taille : null),
            });
          });
        const lignes = a.cles.map((key) => {
          const f = coupes.get(key);
          const premiere = !vus.has(key);
          vus.add(key);
          return {
            key,
            forme: f ? f.forme : null,
            taille: f ? f.taille : null,
            nouvelle: a.geste === 'couper',
            premiere,
          };
        });
        return nouvelleVue(a.geste, lignes, a.reperes, a.phrase);
      });
      detail.efface.forEach(({ key }) => coupes.delete(key));
      derniers = [...new Set(vues.flatMap((a) => a.lignes.map((l) => l.key)))];
      return vues;
    } catch (_e) {
      return repli();
    }
  });
}
