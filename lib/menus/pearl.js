// Menus x Pearl Streets : quels ingrédients existent chez de VRAIES boutiques, à quel prix réel.
// Aucun prix inventé : sans correspondance, rien n'est dit. Règle de correspondance partagée avec
// l'écran Produits (lib/matchProduct.js). Le nom utilisé est TOUJOURS le nom français.
import { matchProductsScored, categorieAlimentaire, termesDeRecherche, norm, SEUIL_SUR } from '../matchProduct';
import { sansPlatsSurPlaceSeul } from '../surPlaceSeul';
import { getIngredients } from './recipes';
import { packPrice } from './pricing';

// Équivalents simples (nom français), par clé d'ingrédient. Le nom français lui-même passe en premier.
const SYNONYMS = {
  'poulet-filet': ['blanc de poulet', 'escalope de poulet'],
  'cuisse-poulet': ['cuisses de poulet', 'poulet cuisse'],
  'pomme-de-terre': ['pommes de terre'],
  'patate-douce': ['patates douces'],
  oeuf: ['oeufs'],
  'boeuf-hache': ['viande hachee', 'steak hache'],
  'dinde-escalope': ['escalope de dinde', 'blanc de dinde'],
  'thon-conserve': ['thon'],
  sardine: ['sardines'],
  saucisse: ['saucisses'],
  yaourt: ['yaourts', 'yaourt nature', 'yogourt'],
  'fromage-rape': ['emmental rape', 'gruyere rape'],
  creme: ['creme liquide', 'creme fleurette'],
  'creme-fraiche': ['creme fraiche', 'creme epaisse'],
  'pates-lasagne': ['lasagnes', 'feuilles de lasagnes'],
  pates: ['spaghetti', 'penne', 'tagliatelles', 'coquillettes'],
  lentilles: ['lentilles vertes', 'lentilles corail'],
  'tomate-concassee': ['tomates concassees', 'tomates pelees'],
  'concentre-tomate': ['double concentre de tomate'],
  'lait-coco': ['lait de coco', 'lait de noix de coco'],
  'huile-olive': ['huile d olive'],
  'sauce-soja': ['sauce soja salee', 'soja sauce'],
  'chocolat-noir': ['chocolat noir patissier', 'chocolat noir dessert'],
  cacahuete: ['cacahuetes', 'arachides'],
  'flocons-avoine': ['flocons d avoine'],
  'jus-orange': ['jus d orange'],
  crevette: ['crevettes'],
  champignon: ['champignons de paris', 'champignons'],
  'petits-pois': ['petits pois'],
  citron: ['citrons'],
  tomate: ['tomates'],
  carotte: ['carottes'],
  courgette: ['courgettes'],
  oignon: ['oignons'],
  banane: ['bananes'],
  orange: ['oranges'],
  poivron: ['poivrons'],
  concombre: ['concombres'],
  avocat: ['avocats'],
};

const QUALIFIERS = /\b(frais|fraiche|fraiches|surgele|surgeles|surgelee|surgelees|cuite|cuit|en conserve|decortiquees|en poudre|chimique|gousse|cube|tranche|ferme)\b/g;

/** Nom français sans parenthèses ni ligature : "Ail (gousse)" -> "ail". */
export function cleanName(fr) {
  return norm(String(fr || '').replace(/\([^)]*\)/g, ' '))
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/'/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Noms français équivalents à essayer, du plus précis au plus large. */
export function ingredientQueries(key, frName) {
  const base = cleanName(frName || String(key || '').replace(/-/g, ' '));
  const out = [];
  const add = (x) => {
    const v = String(x || '').trim();
    if (v && !out.includes(v)) out.push(v);
  };
  add(base);
  const stripped = base.replace(QUALIFIERS, ' ').replace(/\s+/g, ' ').trim();
  add(stripped);
  (SYNONYMS[key] || []).forEach(add);
  const words = stripped.split(' ');
  if (words.length === 1 && stripped && !/[sx]$/.test(stripped)) add(stripped + 's');
  return out;
}

/**
 * Mots à chercher auprès du serveur pour des lignes de courses (catalogue complet des boutiques) :
 * 1 à `parLigne` mots par ligne (nom français, puis le premier équivalent différent), sans doublon.
 */
export function termesPourLignes(lines, frNameOf, parLigne = 2) {
  const out = [];
  const vus = new Set();
  for (const l of Array.isArray(lines) ? lines : []) {
    if (!l || !l.key) continue;
    const fr = typeof frNameOf === 'function' ? frNameOf(l.key) : '';
    for (const t of termesDeRecherche(ingredientQueries(l.key, fr), parLigne)) {
      if (!vus.has(t)) {
        vus.add(t);
        out.push(t);
      }
    }
  }
  return out;
}

// Rayons alimentaires ou non : lib/matchProduct.js (categorieAlimentaire). Sous-catégorie connue mais ni
// alimentaire ni reconnue : dans le doute, la correspondance est ignorée (jamais un « prix réel » douteux).
// Prix plausible d'un produit pour un ingrédient : comparé au prix estimé d'un paquet de l'ingrédient (pricing.js),
// avec un peu de marge (bio, conditionnement, producteur : environ 4 fois la référence, au moins référence + 2 €), sinon plafond absolu. Hors bornes : correspondance
// ignorée (nom identique mais autre chose, prix au lot ou erreur de saisie), jamais affichée.
const PLAFOND_SANS_REFERENCE = 60;
export function plausibleOffer(product, ing, price) {
  if (!(price > 0)) return false;
  if (categorieAlimentaire(product) === false) return false;
  const ref = ing ? packPrice(ing) : null;
  if (ref && ref.priceKnown && ref.eur > 0) {
    return price <= Math.max(ref.eur * 4, ref.eur + 2) && price >= ref.eur / 10;
  }
  return price <= PLAFOND_SANS_REFERENCE;
}

// Mots placés devant le nom principal d'un produit sans en changer la nature (« Bio citrons », « Lot de 3 avocats »).
const MOTS_DEVANT = new Set([
  'bio', 'lot', 'de', 'du', 'des', 'd', 'l', 'la', 'le', 'les', 'un', 'une', 'x', 'sachet', 'filet', 'barquette',
  'botte', 'boite', 'bocal', 'pot', 'kg', 'g', 'gr', 'piece', 'pieces', 'paquet', 'frais', 'fraiche', 'fraiches',
]);
// Autres aliments qu'un produit peut nommer en plus d'un ingrédient d'un seul mot (« Granola bio Citron », « Jus de citron »).
const AUTRES_ALIMENTS = [
  'granola', 'muesli', 'cereales', 'jus', 'sauce', 'sirop', 'confiture', 'compote', 'biscuit', 'biscuits', 'gateau',
  'cake', 'tarte', 'glace', 'sorbet', 'bonbon', 'bonbons', 'the', 'tisane', 'infusion', 'yaourt', 'yaourts',
  'chocolat', 'cranberries', 'cranberry', 'canneberges', 'limonade', 'soda', 'boisson', 'vinaigrette', 'savon',
];
let alimentsConnus = null;
function estAutreAliment(mot, racine) {
  if (!alimentsConnus) {
    alimentsConnus = new Set(AUTRES_ALIMENTS);
    try {
      for (const k of Object.keys(getIngredients() || {})) if (!k.includes('-') && k.length >= 4) alimentsConnus.add(k);
    } catch {
      // catalogue illisible : la liste de base suffit
    }
  }
  const m = mot.replace(/[sx]$/, '');
  if (m === racine || mot === racine) return false;
  return alimentsConnus.has(mot) || alimentsConnus.has(m);
}

/**
 * Ingrédient d'un seul mot (« citron ») : le produit doit COMMENCER par ce mot ou l'un de ses équivalents
 * (`autres`, ex. « spaghetti » pour « pâtes » ; préfixes comme « Bio », « Lot de 3 » écartés), ou ne nommer
 * aucun autre aliment. « Granola bio Citron & Cranberries » n'est pas un citron.
 * Ingrédient de plusieurs mots : toujours accepté (la règle de matchProducts suffit).
 */
export function singleWordFits(ingredientName, productName, autres = []) {
  const w = cleanName(ingredientName).replace(QUALIFIERS, ' ').replace(/\s+/g, ' ').trim();
  if (!w || w.includes(' ')) return true;
  const racine = w.replace(/[sx]$/, '');
  const debuts = [racine];
  for (const a of Array.isArray(autres) ? autres : []) {
    const d = cleanName(a).split(' ')[0];
    if (d) debuts.push(d.replace(/[sx]$/, ''));
  }
  const toks = cleanName(productName).split(' ').filter(Boolean);
  const premier = toks.find((x) => !/^\d/.test(x) && !MOTS_DEVANT.has(x)) || '';
  if (premier && debuts.some((d) => premier.startsWith(d))) return true;
  return !toks.some((x) => estAutreAliment(x, racine));
}

const num = (x) => {
  const n = Number(x);
  return Number.isFinite(n) ? n : NaN;
};
const round2 = (x) => Math.round(x * 100) / 100;

/**
 * matchLines(lines, shops, frNameOf) ->
 * { byKey: { [key]: { count, min, offers:[{shop, product, price}] } }, covered: [key],
 *   totalReal, best: [{ shop, count, total }] }
 * Prix = prix réel d'UN produit de la boutique ; total = nombre de paquets de la ligne x prix.
 * Plats au seul sur place, prix nuls, produits non alimentaires et prix hors bornes (plausibleOffer) exclus.
 * Boutique sans produit correspondant : absente.
 */
export function matchLines(lines, shops, frNameOf) {
  const out = { byKey: {}, covered: [], totalReal: 0, best: [] };
  const L = Array.isArray(lines) ? lines.filter((l) => l && l.key) : [];
  const S = sansPlatsSurPlaceSeul(Array.isArray(shops) ? shops : []).filter(
    (s) => s && Array.isArray(s.products) && s.products.length > 0
  );
  if (!L.length || !S.length) return out;
  const perShop = new Map();
  let fiches = {};
  try {
    fiches = getIngredients() || {};
  } catch {
    fiches = {};
  }
  for (const l of L) {
    const ing = fiches[l.key] || null;
    const frName = typeof frNameOf === 'function' ? frNameOf(l.key) : '';
    const names = ingredientQueries(l.key, frName);
    const offers = [];
    for (const shop of S) {
      let best = null;
      // Seuls les produits SÛRS : un rapprochement moyen n'affiche ni prix réel ni panier (Ma Liste).
      for (const { product: p, score } of matchProductsScored(names, shop.products, SEUIL_SUR)) {
        const price = num(p.price);
        if (!plausibleOffer(p, ing, price)) continue;
        if (!best || price < best.price) best = { shop, product: p, price: round2(price), score };
      }
      if (best) offers.push(best);
    }
    if (!offers.length) continue;
    offers.sort((a, b) => a.price - b.price);
    const packs = l.packs > 0 ? l.packs : 1;
    out.byKey[l.key] = { count: offers.length, min: offers[0].price, offers };
    out.covered.push(l.key);
    out.totalReal += offers[0].price * packs;
    for (const o of offers) {
      const k = String(o.shop.id);
      const cur = perShop.get(k) || { shop: o.shop, count: 0, total: 0 };
      cur.count += 1;
      cur.total += o.price * packs;
      perShop.set(k, cur);
    }
  }
  out.totalReal = round2(out.totalReal);
  out.best = [...perShop.values()]
    .map((x) => ({ ...x, total: round2(x.total) }))
    .sort((a, b) => b.count - a.count || a.total - b.total || String(a.shop.name).localeCompare(String(b.shop.name)))
    .slice(0, 3);
  return out;
}

/** Restaurants et traiteurs "autour" : ville ou code postal connus de l'appli, trouvés dans l'adresse de la boutique. */
export function nearbyShops(shops, place, limit = 3) {
  const city = cleanName(place && place.city);
  const postal = String((place && (place.postalCode || place.postcode)) || '')
    .replace(/\s+/g, '')
    .trim();
  if (!city && !postal) return [];
  const list = (Array.isArray(shops) ? shops : []).filter((s) => s && s.id != null && s.name);
  const scored = [];
  for (const s of list) {
    const addr = String(s.address || '');
    const flat = addr.replace(/\s+/g, '');
    let score = 0;
    if (postal && postal.length >= 4 && flat.includes(postal)) score += 2;
    if (city && ` ${cleanName(addr)} `.includes(` ${city} `)) score += 1;
    if (score > 0) scored.push({ s, score });
  }
  scored.sort((a, b) => b.score - a.score || String(a.s.name).localeCompare(String(b.s.name)));
  return scored.slice(0, limit).map((x) => x.s);
}

/* ------------------- produits choisis pour les courses ------------------- */

const FORMAT_RE =
  /(\d+(?:[.,]\d+)?)\s*(kg|kilos?|g|gr|grammes?|mg|l|litres?|cl|ml|pi[eè]ces?|pcs?|unit[eé]s?)(?![a-z])/i;
const LOT_RE = /(?:lot\s+de|x|par)\s*(\d{1,3})(?![\d.,])|(\d{1,3})\s*x(?![a-z])/i;

/**
 * Format lu dans le nom d'un produit : { amt, fam, label } avec amt en g (fam 'g'), ml ('ml') ou pièces ('u').
 * « Carottes 1 kg » -> { amt: 1000, fam: 'g', label: '1 kg' } ; « Lot de 6 oeufs » -> { amt: 6, fam: 'u' }.
 * Rien de lisible : null (jamais de format inventé).
 */
export function productFormat(name) {
  const s = String(name || '');
  const m = s.match(FORMAT_RE);
  if (m) {
    const n = Number(String(m[1]).replace(',', '.'));
    const u = m[2].toLowerCase();
    if (!(n > 0)) return null;
    let amt;
    let fam;
    if (/^(kg|kilo)/.test(u)) [amt, fam] = [n * 1000, 'g'];
    else if (u === 'mg') [amt, fam] = [n / 1000, 'g'];
    else if (/^(g|gr|gramme)/.test(u)) [amt, fam] = [n, 'g'];
    else if (u === 'cl') [amt, fam] = [n * 10, 'ml'];
    else if (u === 'ml') [amt, fam] = [n, 'ml'];
    else if (/^l/.test(u)) [amt, fam] = [n * 1000, 'ml'];
    else [amt, fam] = [n, 'u'];
    const lot = s.match(LOT_RE);
    const k = lot ? Number(lot[1] || lot[2]) : 1;
    if (k > 1 && fam !== 'u' && k <= 48) amt *= k;
    return { amt, fam, label: m[0].trim() };
  }
  const lot = s.match(LOT_RE);
  if (lot) {
    const k = Number(lot[1] || lot[2]);
    if (k > 0 && k <= 100) return { amt: k, fam: 'u', label: lot[0].trim() };
  }
  return null;
}

export const QTY_MAX = 12;

/**
 * Nombre de produits à prendre pour couvrir une ligne de courses (« ajustement des quantités ») :
 * besoin / format du produit quand le format est lisible dans la même unité, sinon le nombre de paquets
 * de la ligne. Toujours entre 1 et QTY_MAX.
 */
export function defaultQty(line, product) {
  const clamp = (n) => Math.max(1, Math.min(QTY_MAX, Math.round(n) || 1));
  const l = line || {};
  const f = productFormat(product && product.name);
  const need = Number(l.qty);
  if (f && !l.noQty && need > 0 && f.fam === l.unit) return clamp(Math.ceil(need / f.amt - 1e-9));
  return clamp(l.packs > 0 ? l.packs : 1);
}

/** Identifiant stable d'une offre (boutique + produit). */
export function offerId(o) {
  if (!o) return '';
  const p = o.product || {};
  return `${o.shop && o.shop.id != null ? o.shop.id : ''}|${p.id != null ? p.id : p.name || ''}`;
}

/**
 * Trie les offres d'une ligne. mode 'cheap' (« Le moins cher ») : prix du produit croissant.
 * mode 'value' (« Meilleur rapport qualité/prix ») : coût pour couvrir le besoin de la ligne
 * (quantité ajustée x prix), puis le produit avec photo, puis le prix. Ne modifie pas `offers`.
 */
export function sortOffers(offers, line, mode = 'value') {
  const list = Array.isArray(offers) ? offers.filter((o) => o && o.price > 0) : [];
  const name = (o) => String((o.product && o.product.name) || '');
  const byName = (a, b) => name(a).localeCompare(name(b)) || offerId(a).localeCompare(offerId(b));
  if (mode === 'cheap') return [...list].sort((a, b) => a.price - b.price || byName(a, b));
  const cost = (o) => round2(defaultQty(line, o.product) * o.price);
  const photo = (o) => (o.product && o.product.image ? 0 : 1);
  return [...list].sort(
    (a, b) => cost(a) - cost(b) || photo(a) - photo(b) || a.price - b.price || byName(a, b)
  );
}

/** Offre assez sûre pour partir au panier d'office (score absent : offre fournie à la main, donc sûre). */
export const offreSure = (o) => !!o && (o.score === undefined || o.score === null || o.score >= SEUIL_SUR);

const montantConnu = (x) => {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Une seule boutique par défaut : { [key]: shopId } pour chaque ligne couverte.
 * La 1re boutique est celle qui couvre le plus de lignes, au coût total le plus bas (quantité ajustée x prix,
 * plus les frais de livraison `deliveryFee` et le complément jusqu'au minimum `minimumOrder` / `minimum`
 * quand la boutique les fournit). Une 2e boutique (puis une 3e…) n'est ajoutée que pour les lignes que les
 * boutiques déjà retenues n'ont pas. Égalité : nom de la boutique, puis identifiant.
 */
export function repartirBoutiques(lines, byKey) {
  const reste = new Map();
  for (const l of Array.isArray(lines) ? lines : []) {
    const m = l && byKey && byKey[l.key];
    if (!m || !Array.isArray(m.offers)) continue;
    const offers = m.offers.filter((o) => o && o.shop && o.shop.id != null && o.price > 0 && offreSure(o));
    if (offers.length) reste.set(l.key, { line: l, offers });
  }
  const out = {};
  while (reste.size) {
    const parBoutique = new Map();
    for (const [key, { line, offers }] of reste) {
      for (const o of offers) {
        const id = String(o.shop.id);
        const cout = defaultQty(line, o.product) * o.price;
        const cur = parBoutique.get(id) || { shop: o.shop, lignes: new Map() };
        const avant = cur.lignes.get(key);
        if (avant === undefined || cout < avant) cur.lignes.set(key, cout);
        parBoutique.set(id, cur);
      }
    }
    let meilleur = null;
    for (const [id, b] of parBoutique) {
      let sous = 0;
      for (const c of b.lignes.values()) sous += c;
      const min = montantConnu(b.shop.minimumOrder != null ? b.shop.minimumOrder : b.shop.minimum);
      const total = round2(sous + montantConnu(b.shop.deliveryFee) + Math.max(0, min - sous));
      const cand = { id, n: b.lignes.size, total, nom: String(b.shop.name || ''), lignes: b.lignes };
      if (
        !meilleur ||
        cand.n > meilleur.n ||
        (cand.n === meilleur.n &&
          (cand.total < meilleur.total ||
            (cand.total === meilleur.total &&
              (cand.nom.localeCompare(meilleur.nom) < 0 ||
                (cand.nom === meilleur.nom && cand.id < meilleur.id)))))
      )
        meilleur = cand;
    }
    if (!meilleur) break;
    for (const key of meilleur.lignes.keys()) {
      out[key] = meilleur.id;
      reste.delete(key);
    }
  }
  return out;
}

/**
 * Produit retenu pour chaque ligne couverte : { [key]: { offer, qty, others, sorted } }.
 * `picks` : { [key]: { id?, qty? } } choix de l'utilisateur (offre changée, quantité) ; sinon la
 * première offre du tri et defaultQty. `sorted` = offres triées, `others` = nombre d'autres offres.
 * `opts.uneBoutique` : sans choix de l'utilisateur, l'offre retenue est la meilleure de la boutique
 * attribuée par repartirBoutiques (le moins de boutiques possible) ; sinon la meilleure toutes boutiques.
 */
export function chooseProducts(lines, byKey, mode = 'value', picks = {}, opts = {}) {
  const out = {};
  const boutiqueDe = opts && opts.uneBoutique ? repartirBoutiques(lines, byKey) : null;
  for (const l of Array.isArray(lines) ? lines : []) {
    const m = l && byKey && byKey[l.key];
    if (!m || !Array.isArray(m.offers) || !m.offers.length) continue;
    const sorted = sortOffers(m.offers, l, mode);
    if (!sorted.length) continue;
    const p = (picks && picks[l.key]) || {};
    // D'office, seuls les produits SÛRS : un produit au score moyen laisse la ligne sans produit
    // (l'article part dans Ma Liste). Un produit moyen n'est retenu que si l'utilisateur l'a choisi.
    const surs = sorted.filter(offreSure);
    const attribuee = boutiqueDe && boutiqueDe[l.key];
    const choisie = p.id && sorted.find((o) => offerId(o) === p.id);
    const offer = choisie || (attribuee && surs.find((o) => o.shop && String(o.shop.id) === attribuee)) || surs[0];
    if (!offer) continue;
    // Jamais plusieurs exemplaires d'un produit douteux.
    const qty =
      Number.isFinite(p.qty) && p.qty >= 0
        ? Math.min(offreSure(offer) ? QTY_MAX : 1, p.qty)
        : offreSure(offer)
          ? defaultQty(l, offer.product)
          : 1;
    out[l.key] = { offer, qty, others: sorted.length - 1, sorted };
  }
  return out;
}

/** Total des produits retenus et économie sur prix barré : { total, savings, count }. */
export function basketTotals(chosen) {
  let total = 0;
  let savings = 0;
  let count = 0;
  for (const c of Object.values(chosen || {})) {
    if (!c || !c.offer || !(c.qty > 0)) continue;
    const p = c.offer.product || {};
    total += c.offer.price * c.qty;
    count += c.qty;
    const base = Number(p.basePrice);
    if (p.promo && base > c.offer.price) savings += (base - c.offer.price) * c.qty;
  }
  return { total: round2(total), savings: round2(savings), count };
}

/** Articles du panier (même forme que l'onglet Boutiques) pour les produits retenus. */
export function cartItemsOf(chosen, keys) {
  const keep = keys ? new Set(keys) : null;
  const out = [];
  for (const [key, c] of Object.entries(chosen || {})) {
    if (keep && !keep.has(key)) continue;
    if (!c || !c.offer || !(c.qty > 0)) continue;
    const { shop, product } = c.offer;
    out.push({
      name: product.name,
      detail: product.subcategory || '',
      unitPrice: '',
      qty: c.qty,
      price: c.offer.price,
      shop: shop.name,
      shopId: shop.id,
      productId: product.id,
      companyId: shop.id,
      image: product.image || '',
      category: shop.category || 'product_purchase',
    });
  }
  return out;
}
