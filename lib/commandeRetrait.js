// Commande en retrait / drive : le panier du compte (serveur) peut porter
// d'autres articles que ceux affichés (site, autre appareil, essai précédent).
// Seules les lignes affichées partent (`cart_ids` d'order/create), à la quantité
// affichée. Fonctions pures, tolérantes à tout format, sans lever.
import { cleVariante, champsVariantePanier } from './variantes';
import { sansProvenance } from './provenanceAchat';

const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const quantite = (v) => Math.max(1, Math.round(Number(v) || 1));

/** Articles identiques réunis en un seul, quantités additionnées (le serveur REMPLACE la quantité d'une ligne). */
export function regrouperArticles(items) {
  const parCle = new Map();
  (Array.isArray(items) ? items : []).filter(estObjet).forEach((it) => {
    const cle = `${it.productId}|${cleVariante(it.variant)}`;
    const deja = parCle.get(cle);
    parCle.set(cle, deja ? { ...deja, qty: quantite(deja.qty) + quantite(it.qty) } : it);
  });
  return [...parCle.values()];
}

/** Corps de cart/add. `selected_customizations: []` : la ligne sans supplément, jamais celle composée ailleurs. */
export function corpsAjout(it, cle = 2) {
  return {
    product_id: it.productId,
    company_id: it.companyId,
    quantity: quantite(it.qty),
    order_type_key: cle,
    selected_customizations: [],
    ...champsVariantePanier(it.variant),
  };
}

/** Corps d'order/create : les seules lignes choisies (`cle` 2 = Click and Collect, 3 = livraison). */
export function corpsCommande(ids, base, cle = 2) {
  return { ...(base || {}), cart_ids: [...new Set(ids)], order_type_key: cle };
}

function lireComposition(brut) {
  let v = brut;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch { v = []; }
  }
  const liste = (Array.isArray(v) ? v : []).filter(estObjet);
  const variante = liste.find((e) => e.__variant) || null;
  return { variante, composee: liste.some((e) => !e.__variant && !e.__guests) };
}

function memeVariante(voulue, ligne) {
  if (!cleVariante(voulue)) return true; // option unique posée d'office par le serveur
  if (!ligne) return false;
  const id = (x) => (x.id === undefined || x.id === null || x.id === '' ? null : String(x.id));
  if (id(voulue) !== null && id(ligne) !== null) return id(voulue) === id(ligne);
  return String(voulue.title || '').trim() === String(ligne.title || '').trim();
}

/**
 * Réponse de cart/add pour l'article affiché :
 * { id } ligne du serveur à la bonne quantité ; { disponible: n } quantité
 * ramenée au stock ; { retraitFerme: true } quand la boutique a fermé le retrait
 * (le serveur accepte l'ajout mais passe la ligne en livraison) ;
 * { introuvable: true } sinon (rien ne doit être commandé).
 */
export function controlerAjout(reponse, it, cle = 2) {
  const mode = cle === 3 ? 'delivery' : 'collect';
  const r = estObjet(reponse) ? reponse : {};
  const voulu = quantite(it && it.qty);
  const retenue = Number(r.quantite_retenue);
  const brut = Array.isArray(r.cart_items) ? r.cart_items : estObjet(r.data) ? r.data.cart_items : null;
  const duProduit = (Array.isArray(brut) ? brut : []).filter((l) => {
    if (!estObjet(l) || l.id == null) return false;
    if (String(l.product_id) !== String(it.productId) || String(l.company_id) !== String(it.companyId)) return false;
    const c = lireComposition(l.selected_customizations);
    return !c.composee && memeVariante(it.variant, c.variante);
  });
  const enMode = (l, m) => String(l.order_type).toLowerCase().includes(m);
  const lignes = duProduit.filter((l) => l.order_type == null || enMode(l, mode));
  if (mode === 'collect' && !lignes.length && duProduit.some((l) => enMode(l, 'delivery'))) return { retraitFerme: true };
  if (r.ajustee === true && Number.isFinite(retenue) && retenue < voulu) return { disponible: Math.max(0, retenue) };
  const juste = lignes.find((l) => Number(l.quantity) === voulu);
  if (juste) return { id: juste.id };
  if (lignes.length === 1 && Number(lignes[0].quantity) < voulu) return { disponible: Math.max(0, Number(lignes[0].quantity) || 0) };
  return { introuvable: true };
}

/**
 * Commande créée, relue sur le serveur avant tout paiement :
 * { lue, payee, conforme, montant }. `conforme` : mêmes articles, mêmes
 * quantités que l'écran (un article offert à 0 € est admis).
 */
export function controlerCommande(detail, items) {
  const d = estObjet(detail) && detail.status !== false && estObjet(detail.data) ? detail.data : null;
  const lignes = d && Array.isArray(d.items) ? d.items.filter((l) => estObjet(l) && l.product_id != null) : [];
  if (!lignes.length) return { lue: false, payee: false, conforme: false, montant: null };
  const compter = (liste, id, q) => liste.reduce((m, x) => m.set(String(x[id]), (m.get(String(x[id])) || 0) + quantite(x[q])), new Map());
  const voulu = compter((Array.isArray(items) ? items : []).filter(estObjet), 'productId', 'qty');
  const offerts = (l) => Number(l.unit_price) === 0 && l.unit_price != null && !voulu.has(String(l.product_id));
  const recu = compter(lignes.filter((l) => !offerts(l)), 'product_id', 'quantity');
  const conforme = voulu.size === recu.size && [...voulu].every(([k, q]) => recu.get(k) === q);
  const du = d.pricing && d.pricing.amount_due;
  const montant = du !== undefined && du !== null && du !== '' && Number.isFinite(Number(du)) ? Number(du) : null;
  return { lue: true, payee: d.is_paid === true, conforme, montant };
}

/**
 * Articles affichés d'une commande en attente, par identifiant, sinon par nom. Panier commun : une
 * commande par boutique, vitrine et catégorie.
 */
export function articlesDeLaBoutique(items, ord) {
  const autre = (a, b) => a != null && b != null && String(a) !== String(b);
  return (Array.isArray(items) ? items : []).filter((it) => it && ord && (ord.companyId != null
    ? String(it.companyId) === String(ord.companyId) && !autre(ord.category, it.category) && !autre(ord.storeId, it.storeId)
    : !!ord.shopName && (it.shop || '') === ord.shopName));
}

/**
 * Commande déjà payée, à partir des lignes lues sur le serveur : { commandes,
 * restants, coches }. `commandes` : les articles payés, pour l'historique.
 * `restants` / `coches` : le panier sans les quantités payées, cochées ou non ;
 * les quantités en plus et les autres articles restent. Le serveur ne rend pas
 * l'option choisie : `ord.options` (gardées à la création) d'abord, sinon les
 * articles au même prix, puis les cochés.
 */
export function separerArticlesPayes(items, coches, ord, lignes) {
  const panier = Array.isArray(items) ? items : [];
  const sel = coches || {};
  const reste = panier.map((it) => quantite(it && it.qty));
  const boutique = new Set(articlesDeLaBoutique(panier, ord));
  const options = (ord && Array.isArray(ord.options) ? ord.options : []).map((o) => ({ ...o }));
  const commandes = [];
  (Array.isArray(lignes) ? lignes : []).filter((l) => estObjet(l) && l.product_id != null).forEach((l) => {
    const prix = Number(l.unit_price) || 0;
    const cadeau = l.unit_price != null && prix === 0;
    const memePrix = (i) => Math.abs((Number(panier[i].price) || 0) - prix) < 0.005;
    const candidats = panier.map((_, i) => i)
      // Panier commun : une ligne encore au panier du compte n'est pas dans cette commande.
      .filter((i) => boutique.has(panier[i]) && !(ord.duCompte && panier[i].cartId != null) && String(panier[i].productId) === String(l.product_id) && (!cadeau || memePrix(i)))
      .sort((a, b) => memePrix(b) - memePrix(a) || !!sel[b] - !!sel[a] || a - b);
    const voulues = options.filter((o) => String(o.productId) === String(l.product_id));
    let aPrendre = quantite(l.quantity);
    const inscrire = (qty, base) => commandes.push({
      ...(base || { name: String(l.name || ''), shop: ord.shopName || '', productId: l.product_id, companyId: ord.companyId, ...(l.category_slug ? { category: l.category_slug } : {}) }),
      qty, price: prix,
    });
    const prendre = (indices, max) => indices.reduce((pris, i) => {
      const n = Math.min(reste[i], max - pris, aPrendre);
      if (n <= 0) return pris;
      reste[i] -= n;
      aPrendre -= n;
      inscrire(n, panier[i]);
      return pris + n;
    }, 0);
    if (voulues.length && !cadeau) voulues.forEach((o) => { o.qty -= prendre(candidats.filter((i) => cleVariante(panier[i].variant) === o.option), o.qty); });
    else prendre(candidats, aPrendre);
    if (aPrendre > 0) inscrire(aPrendre, null);
  });
  const restants = [];
  const suite = {};
  panier.forEach((it, i) => {
    if (reste[i] <= 0) return;
    if (sel[i]) suite[restants.length] = true;
    // Déjà acheté une fois : le reste ne coche plus rien.
    restants.push(reste[i] === quantite(it && it.qty) ? it : { ...sansProvenance(it), qty: reste[i] });
  });
  return { commandes, restants, coches: suite };
}

/** Slug de catégorie de chaque article : le sien, sinon celui de sa boutique dans ce panier. */
export function slugsDuGroupe(group) {
  const connu = (group.find((it) => it && it.category) || {}).category || 'product_purchase';
  return group.map((it) => (it && it.category) || connu);
}

/**
 * Catégorie de la commande d'une boutique : { categoryId } (null si inconnue),
 * ou { aSeparer: [noms] } quand ses articles relèvent de plusieurs catégories
 * (order/create n'en prend qu'une et oublierait les autres). `ids` = { slug: id }.
 */
export function separerCategories(group, ids) {
  const cats = slugsDuGroupe(group).map((s) => (ids ? ids[s] : null) ?? null);
  if (cats.some((c) => c === null)) return { categoryId: null };
  const autres = group.filter((_, i) => String(cats[i]) !== String(cats[0]));
  if (autres.length) return { aSeparer: autres.map((it) => it.name || it.title || '').filter(Boolean) };
  return { categoryId: cats[0] };
}
