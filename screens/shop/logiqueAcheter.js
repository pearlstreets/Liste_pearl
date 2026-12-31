// Onglet Acheter (Comparer, Boutiques, barre du panier) : fonctions pures.
// Aucune dépendance à React Native : testées dans __tests__/acheter-c2.test.js.
import { varianteDeLOption, cleVariante, plafonner } from '../../lib/variantes';
import { termesDeRecherche } from '../../lib/matchProduct';

const txt = (s) => String(s || '').toLowerCase().trim();

/**
 * Clé stable d'une boutique de la comparaison ou de la liste des boutiques :
 * id réel, sinon nom. Les sélections de Comparer sont indexées par cette clé,
 * jamais par la position dans la liste (l'ordre affiché change avec les favoris).
 */
export function cleBoutique(g) {
  if (!g || typeof g !== 'object') return '';
  const id = g.shopId != null ? g.shopId : g.id;
  if (id != null && id !== '') return 'id:' + String(id);
  return g.name ? 'nom:' + String(g.name) : '';
}

/** Mots cherchés auprès du serveur pour des articles à comparer (2 par article au plus, sans doublon). */
export function motsDesArticles(items) {
  const mots = new Set();
  (Array.isArray(items) ? items : []).forEach((it) => {
    if (!it) return;
    const noms = it.matchFor === it.name && Array.isArray(it.matchNames) && it.matchNames.length ? it.matchNames : it.name;
    termesDeRecherche(noms, 2).forEach((m) => mots.add(m));
  });
  return [...mots];
}

/** Produits choisis à mettre au panier : boutique cochée ET produit non décoché. */
export function selectionCochee(items, cochees) {
  const c = cochees && typeof cochees === 'object' ? cochees : {};
  return (Array.isArray(items) ? items : []).filter((si) => !!si && !!si.shopKey && !!c[si.shopKey] && si.checked !== false);
}

/** { boutiques, articles, total } d'une liste de produits choisis. */
export function resumeSelection(items) {
  const liste = (Array.isArray(items) ? items : []).filter(Boolean);
  const nombre = (v, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  };
  const articles = liste.reduce((s, si) => s + nombre(si.qty || 1, 1), 0);
  const total = liste.reduce((s, si) => s + nombre(si.price, 0) * nombre(si.qty || 1, 1), 0);
  const boutiques = new Set(liste.map((si) => si.shop).filter(Boolean)).size;
  return { boutiques, articles, total };
}

/**
 * Modes de réception connus d'au moins une boutique : une puce de filtre
 * n'est montrée que si la donnée existe (jamais de filtre vide).
 */
export function modesConnus(infos) {
  const out = { collect: false, delivery: false };
  Object.values(infos && typeof infos === 'object' ? infos : {}).forEach((i) => {
    if (!i) return;
    if (i.retraitPossible === true || i.retraitPossible === false) out.collect = true;
    if (i.livraisonPossible === true || i.livraisonPossible === false) out.delivery = true;
  });
  return out;
}

/**
 * Boutiques affichées : recherche (nom, adresse, produits), favoris seuls,
 * mode de réception. Une boutique dont le mode est inconnu reste affichée
 * (aucune boutique cachée faute de donnée). Favoris en tête, ordre d'origine
 * gardé (tri stable).
 */
export function filtrerBoutiques(shops, { recherche = '', favorisSeuls = false, mode = null, favShops = [], infos = {} } = {}) {
  const favs = new Set((Array.isArray(favShops) ? favShops : []).map((n) => String(n || '')));
  const q = txt(recherche);
  const inf = infos && typeof infos === 'object' ? infos : {};
  const liste = (Array.isArray(shops) ? shops : []).filter((s) => {
    if (!s) return false;
    if (q && !(txt(s.name).includes(q) || txt(s.address).includes(q)
      || (Array.isArray(s.products) ? s.products : []).some((p) => p && txt(p.name).includes(q)))) return false;
    if (favorisSeuls && !favs.has(String(s.name || ''))) return false;
    if (mode) {
      const i = s.id != null ? inf[String(s.id)] : null;
      if (i && mode === 'collect' && i.retraitPossible === false) return false;
      if (i && mode === 'delivery' && i.livraisonPossible === false) return false;
    }
    return true;
  });
  return liste
    .map((s, i) => ({ s, i, f: favs.has(String(s.name || '')) ? 0 : 1 }))
    .sort((a, b) => a.f - b.f || a.i - b.i)
    .map((x) => x.s);
}

/** { nb, total } du panier enregistré (KEY_CART brut ou déjà lu). Jamais d'erreur. */
export function resumePanier(valeur) {
  let arr = valeur;
  try {
    if (typeof valeur === 'string') arr = JSON.parse(valeur);
  } catch {
    arr = null;
  }
  const lignes = Array.isArray(arr) ? arr.filter((it) => it && typeof it === 'object') : [];
  const num = (v, d) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : d;
  };
  return {
    nb: lignes.reduce((s, it) => s + num(it.qty || 1, 1), 0),
    total: lignes.reduce((s, it) => s + num(it.price, 0) * num(it.qty || 1, 1), 0),
  };
}

/** Libellé traduit sans « : » ni « • » (les clés en portent pour d'autres écrans). */
export function libelleNet(v, defaut = '') {
  const s = String(v == null ? '' : v).replace(/[:•]/g, '').trim();
  return s || defaut;
}

/** Noms à rapprocher d'un article de liste (noms français équivalents d'un article venu de Menus). */
export function nomsArticle(it) {
  if (!it) return '';
  return (it.matchFor === it.name && Array.isArray(it.matchNames) && it.matchNames.length) ? it.matchNames : it.name;
}

/**
 * Articles de « À acheter » (Ma liste) répartis entre ceux qui restent à acheter
 * et ceux déjà au panier : un article dont un produit du panier est le
 * rapprochement sûr (`trouver(noms, lignesDuPanier)`, lib/matchProduct) n'est
 * pas proposé une deuxième fois. Panier illisible ou vide : tout reste à acheter.
 * `signature` change seulement quand la répartition change.
 */
export function separerAuPanier(items, panier, trouver) {
  let lignes = panier;
  try { if (typeof panier === 'string') lignes = JSON.parse(panier); } catch { lignes = null; }
  lignes = (Array.isArray(lignes) ? lignes : []).filter((l) => l && typeof l === 'object' && l.name);
  const liste = (Array.isArray(items) ? items : []).filter(Boolean);
  if (!lignes.length || typeof trouver !== 'function') return { aAcheter: liste, auPanier: [], signature: '' };
  const aAcheter = [];
  const auPanier = [];
  liste.forEach((it) => {
    let m = null;
    try { m = trouver(nomsArticle(it), lignes); } catch { m = null; }
    (m ? auPanier : aAcheter).push(it);
  });
  return { aAcheter, auPanier, signature: auPanier.map((it) => String(it.name || '')).join('\u0001') };
}

const prixFini = (v) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * Comparaison des prix réels de l'inventaire (boutiques × articles de la liste,
 * lignes { name, qty, price, available }) :
 * - `meilleurs` : { [article]: plus petit prix unitaire } pour les articles
 *   trouvés dans au moins 2 boutiques (badge « Meilleur prix ») ;
 * - `economie` : somme, sur ces articles, de l'écart entre la boutique la plus
 *   chère et la moins chère (prix × quantité), arrondie au centime ;
 * - `compares` : nombre d'articles comparés.
 * Jamais de prix inventé : une ligne sans prix réel est ignorée. Ne lève jamais.
 */
export function analyseComparaison(inv) {
  const parArticle = {};
  (Array.isArray(inv) ? inv : []).forEach((s) => {
    if (!s || !Array.isArray(s.items)) return;
    s.items.forEach((r) => {
      if (!r || !r.available || !r.name) return;
      const prix = prixFini(r.price);
      if (prix === null) return;
      const q = prixFini(r.qty) || 1;
      const a = parArticle[r.name] || (parArticle[r.name] = { min: Infinity, coutMin: Infinity, coutMax: 0, nb: 0 });
      a.nb += 1;
      a.min = Math.min(a.min, prix);
      a.coutMin = Math.min(a.coutMin, prix * q);
      a.coutMax = Math.max(a.coutMax, prix * q);
    });
  });
  const meilleurs = {};
  let economie = 0;
  let compares = 0;
  Object.keys(parArticle).forEach((nom) => {
    const a = parArticle[nom];
    if (a.nb < 2) return;
    compares += 1;
    meilleurs[nom] = a.min;
    economie += Math.max(0, a.coutMax - a.coutMin);
  });
  return { meilleurs, economie: Math.round(economie * 100) / 100, compares };
}

/** Vrai si le produit choisi (prix unitaire) est le moins cher des boutiques comparées pour son article. */
export function estMeilleurPrix(choisi, meilleurs) {
  if (!choisi || !meilleurs || typeof meilleurs !== 'object') return false;
  const nom = choisi.listName;
  if (!nom || !Object.prototype.hasOwnProperty.call(meilleurs, nom)) return false;
  const prix = prixFini(choisi.price);
  return prix !== null && prix <= meilleurs[nom] + 0.005;
}

/**
 * Disposition du segment Panier selon l'état :
 * - panier garni : le panier d'abord, « À acheter » seulement s'il reste des
 *   articles à comparer (ou source Menus, ou pas encore lu), jamais d'état vide ;
 * - panier vide et articles à comparer : « À acheter » en tête (ses puces
 *   seules, sans titre ni ligne « Panier vide ») ;
 * - panier vide et rien à comparer (Ma liste) : UN seul état vide (`accueil`).
 * nbPanier null : panier pas encore lu (rien n'est décidé, aucun état vide).
 * La source Menus garde ses propres états (« À acheter » toujours montré).
 * `lienMenus` : panier garni (ou pas lu) et Ma liste sans rien à acheter : le
 * titre et les puces sont cachés, un lien discret garde les Menus accessibles.
 */
export function dispositionPanier({ nbPanier = null, source = 'liste', pret = false, nbAAcheter = 0 } = {}) {
  const inconnu = nbPanier === null || nbPanier === undefined;
  const aComparer = source !== 'liste' || !pret || Number(nbAAcheter) > 0;
  if (inconnu || Number(nbPanier) > 0) {
    return { accueil: false, aAcheter: aComparer, panierVideCourt: false, lienMenus: !aComparer };
  }
  if (aComparer) return { accueil: false, aAcheter: true, panierVideCourt: true, lienMenus: false };
  return { accueil: true, aAcheter: false, panierVideCourt: false, lienMenus: false };
}

/** Texte à partager du résultat « À acheter » : phrase (avec l'économie si connue) puis lien. */
export function textePartageComparaison(phrase, lien) {
  const p = String(phrase || '').trim();
  const l = String(lien || '').trim();
  return l ? (p ? `${p}\n\n${l}` : l) : p;
}

/**
 * Produit sans prix (0, absent, illisible : « Grossiste, dès 50 flacons », devis) :
 * affiché « Prix sur demande », jamais à 0,00 € ni ajoutable au panier.
 */
export function prixSurDemande(p) {
  return !p || !(Number(p.price) > 0);
}

/**
 * Panier après l'ajout d'un produit d'une boutique (fiche produit ou « + »),
 * même règle partout (Boutiques, Rayons). `option` = option choisie (gardée en
 * `variant`, quantité plafonnée à son stock) ; `note` = instructions spéciales,
 * ajoutée à celle de la ligne existante. Ligne existante = même produit et même
 * option (sinon même nom dans la même boutique). Rend null quand rien ne doit
 * être écrit : produit sans prix, panier stocké illisible (jamais écrasé).
 */
export function panierAvecProduit(existing, shop, product, { qty = 1, option = null, note = '', detail = '' } = {}) {
  if (!shop || !product || prixSurDemande(product)) return null;
  if (existing != null && !Array.isArray(existing)) return null;
  const liste = (existing || []).filter(Boolean).map((e) => ({ ...e }));
  const variant = varianteDeLOption(option);
  const cap = option && option.stock !== null && option.stock !== undefined ? option.stock : null;
  const cle = cleVariante(variant);
  const n = String(note || '').trim();
  const idx = liste.findIndex((e) =>
    product.id != null && e.productId != null
      ? String(e.productId) === String(product.id) && cleVariante(e.variant) === cle
      : txt(e.name) === txt(product.name) && txt(e.shop) === txt(shop.name)
  );
  if (idx >= 0) {
    const l = liste[idx];
    l.qty = plafonner((l.qty || 1) + qty, cap);
    l.price = product.price || l.price;
    if (cap !== null) l.maxQty = cap;
    if (n) {
      const avant = String(l.note || '').trim();
      l.note = !avant ? n : avant.split('\n').includes(n) ? avant : `${avant}\n${n}`;
    }
    return liste;
  }
  liste.push({
    name: product.name,
    detail: detail || product.description || '',
    unitPrice: '',
    qty: plafonner(qty, cap),
    price: product.price || 0,
    shop: shop.name,
    shopId: shop.id,
    // productId réel : le serveur valide le vrai prix catalogue et résout les
    // coordonnées de la boutique pour l'itinéraire du livreur.
    productId: product.id,
    companyId: shop.id,
    image: product.image || '',
    category: shop.category || product.category || 'product_purchase',
    ...(variant ? { variant } : {}),
    ...(cap !== null ? { maxQty: cap } : {}),
    ...(n ? { note: n } : {}),
  });
  return liste;
}
