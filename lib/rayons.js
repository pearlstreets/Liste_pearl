// Écran « Rayons » et « Mes produits préférés » : fonctions pures.
// Les produits viennent des vraies boutiques Pearl Streets (lib/shopsCache,
// getShopsByCategory) ; les rayons sont leurs vraies sous-catégories ; les
// produits habituels sont calculés depuis les commandes réelles
// (/users/orders-new/ et historique de l'appareil) et les favoris.
// Aucune dépendance React : testées dans __tests__/rayons.test.js.
import { prixAuKgL } from '../screens/cart/parcours/logique';

// Minuscules, sans accents ni espaces en trop (recherche « cereales » = « Céréales »).
export function normaliserTexte(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Clé du rayon d'un produit : slug de sa sous-catégorie, sinon son nom.
export function cleRayon(p) {
  if (!p) return '';
  return String(p.subcategorySlug || normaliserTexte(p.subcategory) || '');
}

// Tous les produits des boutiques, à plat, avec leur boutique. Seuls ceux qui
// peuvent aller au panier : un prix, pas « sur place seulement ».
export function aplatirProduits(boutiques) {
  const out = [];
  const vus = new Set();
  (Array.isArray(boutiques) ? boutiques : []).forEach((b) => {
    if (!b || b.id == null) return;
    (Array.isArray(b.products) ? b.products : []).forEach((p) => {
      if (!p || p.id == null || !p.name || !(Number(p.price) > 0) || p.surPlaceSeul) return;
      const cle = `${b.id}:${p.id}`;
      if (vus.has(cle)) return;
      vus.add(cle);
      out.push({
        ...p,
        cle,
        shopId: b.id,
        shopName: b.name || '',
        category: b.category || 'product_purchase',
      });
    });
  });
  return out;
}

// Rayons présents dans les produits : [{ cle, slug, nom, nb }], les plus
// fournis d'abord, puis par nom. Produits sans sous-catégorie : pas de rayon.
export function listerRayons(produits) {
  const parCle = new Map();
  (Array.isArray(produits) ? produits : []).forEach((p) => {
    const cle = cleRayon(p);
    if (!cle) return;
    const r = parCle.get(cle) || {
      cle,
      slug: p.subcategorySlug || '',
      nom: p.subcategory || '',
      nb: 0,
    };
    r.nb += 1;
    parCle.set(cle, r);
  });
  return [...parCle.values()].sort(
    (a, b) => b.nb - a.nb || normaliserTexte(a.nom).localeCompare(normaliserTexte(b.nom))
  );
}

export function filtrerParRayon(produits, cle) {
  const liste = Array.isArray(produits) ? produits : [];
  if (!cle) return liste;
  return liste.filter((p) => cleRayon(p) === cle);
}

// Recherche « Lessive, céréales… » : chaque mot doit se trouver dans le nom,
// le rayon, la boutique ou la description. Plusieurs recherches séparées par
// des virgules = l'une OU l'autre. Les noms qui commencent par la recherche
// d'abord, puis ceux qui la contiennent, puis le reste ; ordre d'origine sinon.
// `libelleRayon(p)` donne le rayon traduit (facultatif).
export function chercherProduits(produits, requete, libelleRayon) {
  const liste = Array.isArray(produits) ? produits : [];
  const demandes = String(requete || '')
    .split(',')
    .map(normaliserTexte)
    .filter(Boolean);
  if (!demandes.length) return liste;
  const scores = [];
  liste.forEach((p, i) => {
    const nom = normaliserTexte(p.name);
    const texte = [
      nom,
      normaliserTexte(p.subcategory),
      normaliserTexte(libelleRayon ? libelleRayon(p) : ''),
      normaliserTexte(p.shopName),
      normaliserTexte(p.description),
    ].join(' ');
    let meilleur = -1;
    demandes.forEach((d) => {
      const mots = d.split(' ');
      if (!mots.every((m) => texte.includes(m))) return;
      const s = nom.startsWith(d)
        ? 3
        : nom.includes(d)
          ? 2
          : mots.every((m) => nom.includes(m))
            ? 1
            : 0;
      if (s > meilleur) meilleur = s;
    });
    if (meilleur >= 0) scores.push({ p, s: meilleur, i });
  });
  return scores.sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.p);
}

// Prix au kilo ou au litre d'un produit (nom ou description donnent la
// contenance : « Lessive 2 L », « Céréales 375 g »). null si inconnu.
export function prixAuKgLProduit(p) {
  if (!p) return null;
  return prixAuKgL(p.price, p.name, p.description);
}

// Format écrit dans le nom ou la description (« 500 g », « 6 x 33 cl », « 2 L »).
export function formatProduit(p) {
  if (!p) return '';
  for (const t of [p.name, p.description]) {
    const m = String(t || '').match(/(?:(\d+)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|mg|g|cl|ml|l)\b/i);
    if (!m) continue;
    const unite = m[3].toLowerCase() === 'l' ? 'L' : m[3].toLowerCase();
    return (m[1] ? `${m[1]} x ` : '') + `${m[2]} ${unite}`;
  }
  return '';
}

// ── Commandes réelles ───────────────────────────────────────────────────────

const ANNULEE = ['cancelled', 'canceled', 'refunded', 'rejected', 'failed'];

// Articles achetés, lus dans la réponse de /users/orders-new/ ({ orders: [...] },
// ou ses anciennes formes) et dans l'historique de l'appareil (KEY_ORDER_HISTORY).
// Une commande du serveur annulée ou remboursée ne compte pas. Une commande
// locale déjà connue du serveur (marketplaceOrderIds) n'est pas comptée deux
// fois. Rend [{ productId, name, shop, companyId, qty, commande, date }].
export function extraireAchats(reponseServeur, historiqueLocal) {
  const achats = [];
  const racine =
    reponseServeur && typeof reponseServeur === 'object'
      ? reponseServeur.orders || reponseServeur.data || reponseServeur.results || reponseServeur
      : null;
  const commandes = [];
  (Array.isArray(racine) ? racine : []).forEach((e) => {
    if (e && Array.isArray(e.orders)) commandes.push(...e.orders);
    else if (e) commandes.push(e);
  });
  const connues = new Set();
  commandes.forEach((o) => {
    if (!o || o.order_id == null) return;
    connues.add(String(o.order_id));
    const st = String(o.status || o.raw_status || '').toLowerCase();
    if (o.is_refunded || ANNULEE.includes(st)) return;
    const comp = o.company || {};
    (Array.isArray(o.products) ? o.products : []).forEach((p) => {
      if (!p) return;
      achats.push({
        productId: p.product_id != null ? p.product_id : null,
        name: p.product_name || '',
        shop: comp.company_name || '',
        companyId: comp.company_id != null ? comp.company_id : null,
        qty: Math.max(1, Number(p.quantity) || 1),
        commande: 's' + o.order_id,
        date: o.created_at || '',
      });
    });
  });
  (Array.isArray(historiqueLocal) ? historiqueLocal : []).forEach((o) => {
    if (!o || !Array.isArray(o.items)) return;
    const ids = Array.isArray(o.marketplaceOrderIds) ? o.marketplaceOrderIds.map(String) : [];
    // Seules les vraies commandes (créées sur le serveur) comptent.
    if (!ids.length || ids.some((id) => connues.has(id))) return;
    o.items.forEach((it) => {
      if (!it) return;
      achats.push({
        productId: it.productId != null ? it.productId : null,
        name: it.name || '',
        shop: it.shop || '',
        companyId: it.companyId != null ? it.companyId : null,
        qty: Math.max(1, Number(it.qty) || 1),
        commande: 'l' + o.id,
        date: o.date || '',
      });
    });
  });
  return achats;
}

// Produits habituels : produits du catalogue actuel que l'utilisateur a déjà
// commandés (dans le plus de commandes différentes d'abord, puis la plus
// grande quantité, puis le plus récent), puis ses favoris. Un achat se
// retrouve par l'id du produit, sinon par nom et boutique. Rend les produits
// du catalogue, avec { commandes, quantite, favori }.
export function produitsHabituels({ achats, favoris, produits, max = 60 } = {}) {
  const catalogue = Array.isArray(produits) ? produits : [];
  const parId = new Map();
  const parNom = new Map();
  catalogue.forEach((p) => {
    parId.set(String(p.id), p);
    const cle = normaliserTexte(p.name) + '|' + normaliserTexte(p.shopName);
    if (!parNom.has(cle)) parNom.set(cle, p);
  });
  const stats = new Map(); // cle produit -> stats
  const statsDe = (p) => {
    if (!stats.has(p.cle))
      stats.set(p.cle, { p, commandes: new Set(), quantite: 0, date: '', favori: false });
    return stats.get(p.cle);
  };
  (Array.isArray(achats) ? achats : []).forEach((a) => {
    if (!a) return;
    let p = a.productId != null ? parId.get(String(a.productId)) : null;
    if (p && a.companyId != null && String(p.shopId) !== String(a.companyId)) p = null;
    if (!p) p = parNom.get(normaliserTexte(a.name) + '|' + normaliserTexte(a.shop));
    if (!p) return;
    const s = statsDe(p);
    s.commandes.add(a.commande || '');
    s.quantite += Number(a.qty) || 1;
    if (String(a.date || '') > s.date) s.date = String(a.date || '');
  });
  const favs = new Set(
    (Array.isArray(favoris) ? favoris : [])
      .map((f) => normaliserTexte(f && (f.name || f)))
      .filter(Boolean)
  );
  if (favs.size) {
    catalogue.forEach((p) => {
      if (favs.has(normaliserTexte(p.name))) statsDe(p).favori = true;
    });
  }
  return [...stats.values()]
    .sort(
      (a, b) =>
        b.commandes.size - a.commandes.size ||
        b.quantite - a.quantite ||
        (b.date > a.date ? 1 : b.date < a.date ? -1 : 0) ||
        Number(b.favori) - Number(a.favori)
    )
    .slice(0, max)
    .map((s) => ({ ...s.p, commandes: s.commandes.size, quantite: s.quantite, favori: s.favori }));
}

// Regroupe des produits par rayon, dans l'ordre de leur première apparition
// (les rayons des produits les plus achetés d'abord). [{ cle, nom, slug, produits }].
export function grouperParRayon(produits) {
  const groupes = new Map();
  (Array.isArray(produits) ? produits : []).forEach((p) => {
    const cle = cleRayon(p) || '_';
    if (!groupes.has(cle))
      groupes.set(cle, {
        cle,
        nom: p.subcategory || '',
        slug: p.subcategorySlug || '',
        produits: [],
      });
    groupes.get(cle).produits.push(p);
  });
  return [...groupes.values()];
}

// ── Panier et favoris ───────────────────────────────────────────────────────

// Article du panier (même forme que l'ajout depuis l'onglet Boutiques).
// `variant` = option choisie ({ id, title }) ou null ; `stock` plafonne la quantité.
export function articleDepuisProduit(p, { variant = null, stock = null, detail = '' } = {}) {
  return {
    name: p.name,
    detail: detail || '',
    unitPrice: '',
    qty: 1,
    price: Number(p.price) || 0,
    shop: p.shopName || '',
    shopId: p.shopId,
    productId: p.id,
    companyId: p.shopId,
    image: p.image || '',
    category: p.category || 'product_purchase',
    ...(variant ? { variant } : {}),
    ...(stock !== null && stock !== undefined ? { maxQty: stock } : {}),
  };
}

// Favoris produits (KEY_FAV_PRODUCTS, par nom, comme l'onglet Comparer) :
// ajoute ou retire le produit, rend la nouvelle liste.
export function basculerFavori(favoris, p) {
  const liste = Array.isArray(favoris) ? favoris.filter(Boolean) : [];
  if (!p || !p.name) return liste;
  if (liste.some((f) => f.name === p.name)) return liste.filter((f) => f.name !== p.name);
  return [
    ...liste,
    { name: p.name, detail: p.detail || '', price: Number(p.price) || 0, unitPrice: '' },
  ];
}

// Quantité de chaque produit déjà au panier : { 'shopId:productId': qty }.
export function quantitesAuPanier(panier) {
  const out = {};
  (Array.isArray(panier) ? panier : []).forEach((it) => {
    if (!it || it.productId == null || it.companyId == null) return;
    const cle = `${it.companyId}:${it.productId}`;
    out[cle] = (out[cle] || 0) + (Number(it.qty) || 1);
  });
  return out;
}
