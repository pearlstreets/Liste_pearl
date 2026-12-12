// Onglet Acheter (Comparer, Boutiques, barre du panier) : fonctions pures.
// Aucune dépendance à React Native : testées dans __tests__/acheter-c2.test.js.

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
