// Rapprochement d'un article de liste avec un produit d'une vraie boutique Pearl Streets.
// Même API publique qu'avant (norm, nameMatches, matchProduct, matchProducts) ; la règle
// binaire d'origine est remplacée par un SCORE de 0 à 100 :
//  - normalisation (accents, casse, ponctuation), singulier / pluriel français simple,
//    mots vides ignorés, mots entiers n'importe où dans le nom ;
//  - le mot principal de l'article doit être un mot « tête » du produit : le début du nom,
//    une fois écartés la marque (mots en majuscules, ou segment avant une virgule) et les
//    conditionnements (« Lot de 3 », « Filets de », « Bio ») ;
//  - forte pénalité si le produit est transformé (snack, chips, sirop, saveur, granola,
//    « en forme de »...) sans que l'article le dise ; pénalité pour un complément
//    (« au chocolat », « de coco ») ; bonus si le rayon du produit est alimentaire.
// Seuils : SEUIL_ACCEPTE (produit proposé, comparé) et SEUIL_SUR (mis au panier d'office).
// Entre les deux, l'article va dans Ma Liste plutôt qu'au panier.

export const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export const SEUIL_ACCEPTE = 50;
export const SEUIL_SUR = 70;

// ───────────────────────────── jeux de mots ─────────────────────────────

const STOP = new Set([
  'de', 'du', 'des', 'd', 'l', 'la', 'le', 'les', 'un', 'une', 'et', 'a', 'au', 'aux', 'en', 'sur', 'pour',
  'avec', 'sans', 'ou', 'x', 'of', 'and',
]);
const UNITES = new Set([
  'g', 'kg', 'mg', 'gr', 'l', 'cl', 'ml', 'pcs', 'pc', 'piece', 'pieces', 'unite', 'unites', 'u', 'm', 'cm', 'mm',
]);
// Conditionnements, coupes et qualificatifs placés DEVANT le nom principal sans en changer la nature.
const DEVANT = new Set([
  'bio', 'lot', 'sachet', 'filet', 'barquette', 'botte', 'boite', 'bocal', 'pot', 'paquet', 'tablette', 'bouteille',
  'brique', 'pack', 'plaquette', 'sac', 'flacon', 'tranche', 'cuisse', 'escalope', 'blanc', 'pave', 'darne', 'morceau',
  'portion', 'frais', 'fraiche', 'nouveau', 'nouvelle', 'beau', 'belle', 'gros', 'grosse', 'petit', 'petite', 'grand',
  'grande', 'mini', 'extra', 'pur', 'pure', 'vrai', 'vraie', 'premium', 'special', 'fin', 'fine', 'jeune',
]);
// Qualificatifs d'un article : facultatifs quand l'article a un autre mot (« lait demi ecreme » -> « lait »).
const QUALIF = new Set([
  'frais', 'fraiche', 'bio', 'nature', 'gros', 'grosse', 'petit', 'petite', 'grand', 'grande', 'entier', 'entiere',
  'demi', 'ecreme', 'ecremee', 'cru', 'crue', 'fin', 'fine', 'extra', 'vrac',
]);
// Produit transformé : jamais l'article simple (sauf si l'article le nomme lui-même).
const TRANSFORME = new Set([
  'snack', 'chip', 'biscuit', 'bonbon', 'sirop', 'arome', 'aromatise', 'saveur', 'gout', 'parfum', 'forme', 'granola',
  'muesli', 'barre', 'creme', 'sauce', 'boisson', 'jus', 'gateau', 'cake', 'tarte', 'glace', 'sorbet', 'confiture',
  'compote', 'soda', 'limonade', 'nouille', 'ramen', 'ramyun', 'soupe', 'bouillon', 'chewing', 'gum', 'liqueur',
  'biere', 'extrait', 'shampoing', 'savon', 'bougie', 'gel', 'lotion', 'serum', 'masque', 'complement', 'comprime',
  'capsule', 'vinaigrette', 'dessert', 'confiserie', 'cereale', 'cracker', 'galette', 'beignet', 'bille', 'infusion',
  'elixir', 'cosmetique', 'dentifrice', 'deodorant', 'coffret', 'liquide', 'cologne', 'toilette',
]);
// Pénalité plus légère : même aliment, autre état.
const ETAT = new Set(['cuit', 'precuit', 'instantane', 'deshydrate', 'lyophilise', 'pane', 'farci', 'marine']);
// Compléments sans conséquence après « de » (origine, usage) : « Farine de blé », « Sel de Guérande ».
const NEUTRES = new Set([
  'ble', 'froment', 'vache', 'table', 'cuisine', 'cuisson', 'mer', 'guerande', 'canne', 'provence', 'france', 'menton',
  'kalamata', 'mie', 'seigle', 'naturel', 'nature', 'poule', 'fleur', 'acacia', 'source', 'espagne', 'italie', 'pays', 'ferme', 'campagne', 'terroir', 'saison', 'bresse', 'bourgogne', 'maroc',
]);
// Aliments composés dont le premier mot, seul, désigne autre chose.
const COMPOSES = [
  'pomme de terre', 'noix de coco', 'noix de cajou', 'noix de muscade', 'noix de pecan', 'lait de coco', 'lait de soja',
  'lait d amande', 'lait de riz', 'huile de coco', 'pois chiche', 'pate d amande', 'beurre de cacahuete',
  'beurre de cacao', 'creme de coco', 'poudre de riz', 'farine de riz',
].map((c) => c.split(' ').map(racine).join(' '));

// Rayons : mêmes listes que le filtre des offres de Menus (lib/menus/pearl.js).
const NON_ALIMENTAIRE =
  /(bijou|jewel|cosmet|beaute|parfum|perfum|savon|bougie|vetement|cloth|textile|chaussure|shoe|maroquin|decor|jouet|toy|livre|book|librair|papeterie|accessoire|hygiene|ceramique|poterie|fleur|flower|artisan|galler|galerie|fitness|sport|fashion)/;
const ALIMENTAIRE =
  /(grocery|epicerie|local product|aliment|food|drink|restaurant|traiteur|caterer|meal|brunch|dining|rooftop|boulang|baker|patiss|pastr|boucher|butcher|charcut|poisson|fish|primeur|fruit|legume|fromag|cheese|cremerie|caviste|\bcave\b|\bvins?\b|wine|\bcafe\b|coffee|\bthe\b|\btea\b|chocolat|confiser|\bbio\b|organic|marche|market|superette|delicat|epice|spice|\bmiel\b|honey|pizz|snack|\bvrac\b)/;

/** true : rayon alimentaire ; false : rayon connu mais non alimentaire ; null : rayon inconnu. */
export function categorieAlimentaire(p) {
  if (!p || typeof p !== 'object') return calculerCategorie(p);
  const hit = cacheCategorie.get(p);
  if (hit && hit.sous === p.subcategory && hit.slug === p.subcategorySlug) return hit.v;
  const v = calculerCategorie(p);
  cacheCategorie.set(p, { sous: p.subcategory, slug: p.subcategorySlug, v });
  return v;
}
const cacheCategorie = new WeakMap(); // produit -> rayon alimentaire ou non
function calculerCategorie(p) {
  const sous = norm(`${(p && p.subcategory) || ''} ${(p && p.subcategorySlug) || ''}`).replace(/[_-]+/g, ' ').trim();
  if (!sous) return null;
  return !(NON_ALIMENTAIRE.test(sous) || !ALIMENTAIRE.test(sous));
}

// ───────────────────────────── mots et racines ─────────────────────────────

/** Singulier français simple : -eaux, -aux, -s, -x. Sert aux deux côtés de la comparaison. */
export function racine(w) {
  let s = String(w || '');
  if (s.length < 4) return s;
  if (s.endsWith('eaux')) return s.slice(0, -1);
  if (s.endsWith('aux')) return s.slice(0, -3) + 'al';
  if (s.endsWith('ss')) return s;
  if (s.endsWith('s') || s.endsWith('x')) return s.slice(0, -1);
  return s;
}

// Découpe en mots : { o (casse d'origine, sans accents), n (minuscule), st (racine), virg (virgule après) }.
function decouper(texte) {
  const base = String(texte || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE');
  const out = [];
  const re = /[A-Za-z0-9]+|,/g;
  let m;
  while ((m = re.exec(base))) {
    if (m[0] === ',') {
      if (out.length) out[out.length - 1].virg = true;
      continue;
    }
    const o = m[0];
    const n = o.toLowerCase();
    out.push({ o, n, st: racine(n), virg: false });
  }
  return out;
}

const estNombre = (t) => /\d/.test(t.n);
const estMajuscule = (t) => t.o.length >= 2 && /[A-Z]/.test(t.o) && t.o === t.o.toUpperCase() && !estNombre(t);
const estContenu = (t) => t.n.length > 1 && !STOP.has(t.n) && !UNITES.has(t.n) && !estNombre(t);

// Mots de tête du produit : indices dans `toks`.
function zoneTete(toks, marque) {
  const zone = new Set();
  const parcourir = (debut) => {
    for (let i = debut; i < toks.length; i++) {
      const t = toks[i];
      zone.add(i);
      if (!estContenu(t)) continue; // vide, nombre, unité
      if (DEVANT.has(t.n) || DEVANT.has(t.st)) continue; // conditionnement : le nom vient après
      break; // 1er vrai mot : le nom principal
    }
  };
  // Marque : mots en majuscules au début (sauf nom entièrement en majuscules), lettre isolée qui suit.
  const lettres = toks.filter((t) => t.o.length >= 2 && !estNombre(t));
  const toutMajuscule = lettres.length > 0 && lettres.every(estMajuscule);
  let d = 0;
  // Marque connue (champ `brand` d'un produit) : ses mots d'abord.
  const mq = decouper(marque).map((t) => t.n);
  if (mq.length && mq.every((w, i) => toks[i] && toks[i].n === w)) d = mq.length;
  if (!toutMajuscule) {
    while (d < toks.length && (estMajuscule(toks[d]) || (d > 0 && toks[d].o.length === 1 && estMajuscule(toks[d - 1])))) d++;
    while (d < toks.length && toks[d].o.length === 1 && /[A-Za-z]/.test(toks[d].o) && toks[d].n !== 'a') d++;
  }
  parcourir(d);
  // « CJ Hetbahn, riz cuit » : segment de marque (1 à 3 mots) avant une virgule, le nom suit.
  const v = toks.findIndex((t) => t.virg);
  if (v >= 0 && v <= 2 && v + 1 < toks.length && !estNombre(toks[v + 1])) parcourir(v + 1);
  return zone;
}

const cachePrep = new WeakMap(); // produit -> préparation
const cacheNom = new Map(); // nom -> préparation (produits sans objet stable)
function preparer(nom, marque) {
  const toks = decouper(nom);
  const positions = new Map(); // racine -> indices
  toks.forEach((t, i) => {
    if (!positions.has(t.st)) positions.set(t.st, []);
    positions.get(t.st).push(i);
  });
  const contenu = toks.filter((t) => estContenu(t) && !DEVANT.has(t.n));
  return {
    nom,
    toks,
    positions,
    zone: zoneTete(toks, marque),
    plat: toks.map((t) => t.st).join(' '),
    // racines des mots de contenu, hors marque en majuscules en tête
    contenuStems: contenu.map((t) => t.st),
  };
}
function prep(p) {
  const nom = p && typeof p === 'object' ? p.name : p;
  if (p && typeof p === 'object') {
    const hit = cachePrep.get(p);
    if (hit && hit.nom === nom && hit.marque === p.brand) return hit;
    const v = { ...preparer(nom, p.brand), marque: p.brand };
    cachePrep.set(p, v);
    return v;
  }
  let v = cacheNom.get(nom);
  if (!v) {
    v = preparer(nom);
    if (cacheNom.size > 2000) cacheNom.clear();
    cacheNom.set(nom, v);
  }
  return v;
}

// Article préparé : racines de contenu (qualificatifs facultatifs écartés), forme à plat.
const cacheArticle = new Map(); // nom -> article préparé (jamais modifié par ses lecteurs)
function preparerArticle(nom) {
  const cle = String(nom || '');
  let v = cacheArticle.get(cle);
  if (!v) {
    v = calculerArticle(cle);
    if (cacheArticle.size > 2000) cacheArticle.clear();
    cacheArticle.set(cle, v);
  }
  return v;
}
function calculerArticle(nom) {
  const toks = decouper(nom.replace(/\([^)]*\)/g, ' '));
  let contenu = toks.filter(estContenu);
  // « crème fraîche », « fromage frais » : le qualificatif fait partie du nom.
  const compose = contenu.length > 0 && (contenu[0].st === 'creme' || contenu[0].st === 'fromage');
  const sansQualif = contenu.filter((t, i) => i === 0 || compose || !(QUALIF.has(t.n) || QUALIF.has(t.st)));
  if (sansQualif.length) contenu = sansQualif;
  return {
    stems: contenu.map((t) => t.st),
    bruts: contenu.map((t) => t.n),
    plat: toks.map((t) => t.st).join(' '),
    texte: toks.filter((t) => !estNombre(t) && !UNITES.has(t.n)).map((t) => t.n).join(' '),
  };
}

// ───────────────────────────── score ─────────────────────────────

function scorePrepare(art, pr, cat) {
  const { stems, bruts } = art;
  if (!stems.length || !pr.toks.length) return 0;
  // Tous les mots de l'article présents comme mots entiers du produit.
  for (let i = 0; i < stems.length; i++) {
    const idx = pr.positions.get(stems[i]);
    if (!idx) return 0;
    // « pâtes » (pluriel) n'est pas « pâte de piment » (singulier) : la forme exacte compte pour ce mot.
    if (stems[i] === 'pate' && !idx.some((j) => pr.toks[j].n === bruts[i])) return 0;
  }
  // Le mot principal (le 1er de l'article) doit être un mot de tête du produit.
  let tetes = pr.positions.get(stems[0]).filter((j) => pr.zone.has(j));
  if (!tetes.length && stems.length >= 2) {
    // Article de plusieurs mots dans un autre ordre (« tradition baguette » / « Baguette tradition ») :
    // tous ses mots côte à côte, le groupe commençant dans la zone de tête.
    const n = stems.length;
    for (const st of stems) {
      for (const a of pr.positions.get(st)) {
        if (!pr.zone.has(a)) continue;
        let lo = a;
        let hi = a;
        for (const autre of stems) {
          const near = pr.positions.get(autre).reduce((b, j) => (Math.abs(j - a) < Math.abs(b - a) ? j : b));
          lo = Math.min(lo, near);
          hi = Math.max(hi, near);
        }
        if (hi - lo <= n + 1 && pr.zone.has(lo)) tetes = [lo];
      }
    }
  }
  if (!tetes.length) return 0;
  // Égalité : mêmes mots de contenu des deux côtés.
  const ensA = new Set(stems);
  const ensP = new Set(pr.contenuStems);
  const ensE = new Set(stems.filter((x) => !DEVANT.has(x)));
  if (ensE.size && ensE.size === ensP.size && [...ensE].every((x) => ensP.has(x))) return 100;

  let s = 72;
  if (cat === true) s += 8;
  else if (cat === false) s -= 25;

  // Fin de l'expression de l'article dans le produit, puis complément qui suit.
  let fin = tetes[0];
  for (const st of stems) {
    const idx = pr.positions.get(st);
    const apres = idx.find((j) => j >= tetes[0]);
    if (apres !== undefined && apres > fin && apres - tetes[0] <= stems.length + 3) fin = apres;
  }
  const prochain = pr.toks[fin + 1];
  // Premier mot de contenu à partir de l'indice k (« de la crème » -> crème).
  const motDe = (k) => {
    for (let i = k; i < pr.toks.length; i++) if (estContenu(pr.toks[i])) return pr.toks[i];
    return null;
  };
  const majuscule = (t) => /^[A-Z]/.test(t.o);
  // « de X » collé à l'expression : complément qui précise (ou change) l'aliment.
  if (prochain && !pr.toks[fin].virg && ['de', 'd', 'du', 'des'].includes(prochain.n)) {
    const c = motDe(fin + 2);
    if (c && !ensA.has(c.st) && !NEUTRES.has(c.n) && !majuscule(c)) s -= 15;
  }
  // « au / à la / avec / pour X » dans les mots qui suivent : plat préparé ou autre usage.
  for (let j = fin + 1; j <= fin + 3 && j < pr.toks.length; j++) {
    if (pr.toks[j - 1].virg) break;
    const sucre = pr.toks[j].n === 'en' && ['chocolat', 'sucre', 'massepain', 'caramel'].includes((motDe(j + 1) || {}).n);
    if (sucre || ['a', 'au', 'aux', 'avec', 'pour'].includes(pr.toks[j].n)) {
      const c = motDe(j + 1);
      if (c && !ensA.has(c.st) && !NEUTRES.has(c.n)) s -= pr.toks[j].n === 'pour' ? 15 : 35;
      break;
    }
  }
  // Aliment composé qui commence par le mot de l'article (« pomme de terre » pour « pomme »).
  for (const comp of COMPOSES) {
    if (pr.plat.includes(comp) && !art.plat.includes(comp) && comp.split(' ')[0] === stems[0]) {
      s -= 30;
      break;
    }
  }
  // Produit transformé : marqueur absent de l'article.
  let transforme = false;
  let etat = false;
  for (const t of pr.toks) {
    if (ensA.has(t.st)) continue;
    if (t.n === 'liquide' && ensA.has('creme')) continue; // « crème fraîche liquide »
    if (t.n === 'glace' && ensA.has('sucre')) continue; // « sucre glace »
    if (TRANSFORME.has(t.n) || TRANSFORME.has(t.st)) transforme = true;
    else if (ETAT.has(t.n)) etat = true;
  }
  if (transforme) s -= 45;
  if (etat) s -= 12;
  // Mots en trop (hors marque, conditionnement, nombres) : un léger malus au-delà de deux.
  const extra = pr.contenuStems.filter((x) => !ensA.has(x)).length;
  if (extra > 2) s -= Math.min(10, (extra - 2) * 2);
  return Math.max(0, Math.min(99, s));
}

/**
 * Score (0 à 100) du rapprochement entre un article et un produit. `produit` : un nom, ou un objet
 * { name, subcategory, subcategorySlug } (le rayon alimentaire pèse alors dans le score).
 * 0 = aucun rapport. SEUIL_ACCEPTE : proposé ; SEUIL_SUR : mis au panier d'office.
 */
export function scoreMatch(itemName, produit) {
  const art = preparerArticle(itemName);
  if (!art.stems.length || !produit) return 0;
  const nom = typeof produit === 'object' ? produit.name : produit;
  if (!nom) return 0;
  return scorePrepare(art, prep(produit), typeof produit === 'object' ? categorieAlimentaire(produit) : null);
}

/** Vrai si le produit (nom) correspond à l'article (nom). */
export function nameMatches(itemName, productName) {
  return scoreMatch(itemName, productName) >= SEUIL_ACCEPTE;
}

const asNames = (n) => (Array.isArray(n) ? n : [n]);
const articles = (itemNames) => asNames(itemNames).map(preparerArticle).filter((a) => a.stems.length);

function meilleurScore(arts, p) {
  let best = 0;
  const pr = prep(p);
  const cat = categorieAlimentaire(p);
  for (const a of arts) {
    const sc = scorePrepare(a, pr, cat);
    if (sc > best) best = sc;
  }
  return best;
}

/**
 * Produits retenus avec leur score : [{ product, score }] dans l'ordre de la liste, score >= seuil
 * (n = un nom, ou plusieurs noms équivalents ; le meilleur score des noms compte).
 */
export function matchProductsScored(itemNames, products, seuil = SEUIL_ACCEPTE) {
  const list = Array.isArray(products) ? products : [];
  const arts = articles(itemNames);
  if (!arts.length) return [];
  const out = [];
  for (const p of list) {
    if (!p || typeof p !== 'object' || !p.name) continue;
    const score = meilleurScore(arts, p);
    if (score >= seuil) out.push({ product: p, score });
  }
  return out;
}

/** Meilleur produit de la liste (score le plus haut, à égalité le premier de la liste), sinon undefined. */
export function matchProduct(itemNames, products, { seuil = SEUIL_ACCEPTE } = {}) {
  const list = Array.isArray(products) ? products : [];
  const arts = articles(itemNames);
  let best;
  let bestScore = 0;
  if (!arts.length) return undefined;
  for (const p of list) {
    if (!p || typeof p !== 'object' || !p.name) continue;
    const score = meilleurScore(arts, p);
    if (score >= seuil && score > bestScore) {
      best = p;
      bestScore = score;
    }
  }
  return best;
}

/** Tous les produits qui correspondent à l'un des noms (ordre de la liste). */
export function matchProducts(itemNames, products, { seuil = SEUIL_ACCEPTE } = {}) {
  return matchProductsScored(itemNames, products, seuil).map((x) => x.product);
}

/**
 * Mots à chercher auprès du serveur pour un article (un nom, ou plusieurs noms équivalents) :
 * au plus `max` formes distinctes (« tomate » et « tomates » comptent pour une), dans l'ordre reçu.
 */
export function termesDeRecherche(itemNames, max = 2) {
  const out = [];
  const vus = new Set();
  for (const n of asNames(itemNames)) {
    const a = preparerArticle(n);
    const cle = a.stems.join(' ');
    if (!cle || vus.has(cle)) continue;
    vus.add(cle);
    out.push(a.texte);
    if (out.length >= max) break;
  }
  return out;
}
