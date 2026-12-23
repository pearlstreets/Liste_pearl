// Historique des commandes : fusion de l'historique de l'appareil avec les
// commandes du compte lues sur le serveur (/users/orders-new/), pour que
// l'historique suive le compte sur un autre téléphone. Fonctions pures,
// tolérantes à tout format ; aucune commande locale n'est jamais perdue.
import { lireDriveCommande } from './drive';
import { annuleeAuServeur } from './annulation';

export const MAX_COMMANDES = 200;

const nombre = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const modeDepuis = (o) => (String(o.delivery_method || o.order_type || '').toLowerCase().startsWith('delivery') ? 'delivery' : 'collect');

const referencesDe = (items) =>
  items.map((it) => ({
    name: it.name,
    shop: it.shop,
    ...(it.productId != null ? { productId: it.productId } : {}),
    ...(it.variant ? { variant: it.variant } : {}),
  }));

// Articles d'une commande locale annulés ou remboursés au serveur (`lies` : ses commandes connues du serveur).
// Une commande locale peut en couvrir plusieurs : seuls les produits de celle qui est annulée sont concernés.
function articlesAnnulesDe(o, ids, lies) {
  const mortes = lies.filter(annuleeAuServeur);
  if (!mortes.length) return null;
  const items = (Array.isArray(o.items) ? o.items : []).filter(Boolean);
  if (mortes.length === ids.length) return referencesDe(items);
  const nom = (v) => String(v || '').trim().toLowerCase();
  const produits = mortes.flatMap((s) => (Array.isArray(s.products) ? s.products : []).filter(Boolean));
  return referencesDe(
    items.filter((it) =>
      produits.some((p) =>
        it.productId != null && p.product_id != null
          ? String(it.productId) === String(p.product_id)
          : nom(it.name) !== '' && nom(it.name) === nom(p.product_name)
      )
    )
  );
}

const categorieServeur = (o) => (typeof o.category_slug === 'string' ? o.category_slug.trim() : '');

/** Commande du serveur au format de l'historique de l'appareil, ou null si inutilisable. */
export function commandeDepuisServeur(o) {
  if (!o || typeof o !== 'object' || o.order_id == null || o.order_id === '') return null;
  const statut = String(o.status || o.raw_status || '').toLowerCase();
  // Jamais payée : ce n'est pas une commande.
  if (statut === 'awaiting_payment') return null;
  const idNum = nombre(o.order_id);
  const company = o.company && typeof o.company === 'object' ? o.company : {};
  const boutique = company.company_name ? String(company.company_name) : '';
  const category = categorieServeur(o);
  const items = (Array.isArray(o.products) ? o.products : [])
    .filter(Boolean)
    .map((p) => ({
      name: String(p.product_name || ''),
      price: nombre(p.price) || 0,
      qty: Math.max(1, Math.round(nombre(p.quantity) || 1)),
      shop: boutique,
      ...(p.product_id != null ? { productId: p.product_id } : {}),
      ...(company.company_id != null ? { companyId: company.company_id } : {}),
      // Sert à « Recommander » (order/create se fait par catégorie).
      ...(category ? { category } : {}),
    }));
  const total = nombre(o.total_price);
  const mode = modeDepuis(o);
  const drive = lireDriveCommande(o);
  return {
    id: idNum !== null ? idNum : String(o.order_id),
    date: typeof o.created_at === 'string' && o.created_at ? o.created_at : new Date(0).toISOString(),
    items,
    total: total !== null ? total : items.reduce((s, it) => s + it.price * it.qty, 0),
    shops: boutique ? [boutique] : [],
    mode,
    slot: '',
    deliveryDate: '',
    address: mode === 'delivery' && typeof o.delivery_address === 'string' ? o.delivery_address : '',
    addressId: null,
    deliveryStatus: null,
    marketplaceOrderIds: [o.order_id],
    depuisServeur: true,
    ...(drive ? { drive } : {}),
    ...(annuleeAuServeur(o) ? { articlesAnnules: referencesDe(items) } : {}),
  };
}

const ms = (d) => {
  const t = Date.parse(d);
  return Number.isFinite(t) ? t : 0;
};

/**
 * Fusion : { liste, change }. Les commandes locales sont toutes gardées ; une
 * commande du serveur déjà connue (même order_id dans marketplaceOrderIds)
 * n'est pas ajoutée deux fois et complète seulement le « drive » de la locale
 * et ses articles annulés ou remboursés (articlesAnnules), ainsi que la catégorie
 * des articles d'une commande venue du serveur.
 * Tri du plus récent au plus ancien, au plus `max` entrées.
 */
export function fusionnerHistorique(local, serveur, max = MAX_COMMANDES) {
  const base = (Array.isArray(local) ? local : []).filter((o) => o && typeof o === 'object');
  const srv = (Array.isArray(serveur) ? serveur : []).filter((o) => o && o.order_id != null);
  const parId = new Map();
  srv.forEach((o) => parId.set(String(o.order_id), o));
  const connus = new Set();
  let change = false;
  const liste = base.map((locale) => {
    let o = locale;
    const ids = Array.isArray(o.marketplaceOrderIds) ? o.marketplaceOrderIds.map(String) : [];
    ids.forEach((id) => connus.add(id));
    const lies = ids.map((id) => parId.get(id)).filter(Boolean);
    const annules = articlesAnnulesDe(o, ids, lies);
    if (annules && JSON.stringify(annules) !== JSON.stringify(o.articlesAnnules)) {
      change = true;
      o = { ...o, articlesAnnules: annules };
    }
    // Commandes déjà enregistrées depuis le serveur sans leur catégorie.
    const category = o.depuisServeur && lies.length ? categorieServeur(lies[0]) : '';
    if (category && Array.isArray(o.items) && o.items.some((it) => it && !it.category)) {
      change = true;
      o = { ...o, items: o.items.map((it) => (it && !it.category ? { ...it, category } : it)) };
    }
    const driveSrv = lies.map((s) => lireDriveCommande(s)).find(Boolean);
    if (!driveSrv) return o;
    const driveLoc = lireDriveCommande(o);
    const next = { ...driveSrv, arrive_le: driveSrv.arrive_le || (driveLoc && driveLoc.arrive_le) || null };
    if (driveLoc && JSON.stringify(driveLoc) === JSON.stringify(next)) return o;
    change = true;
    return { ...o, drive: next };
  });
  const nouvelles = [];
  srv.forEach((o) => {
    const id = String(o.order_id);
    if (connus.has(id)) return;
    const c = commandeDepuisServeur(o);
    if (!c) return;
    connus.add(id);
    nouvelles.push(c);
  });
  if (nouvelles.length) change = true;
  const tout = [...liste, ...nouvelles];
  // Tri stable, plus récent d'abord.
  const trie = tout.map((o, i) => ({ o, i })).sort((a, b) => ms(b.o.date) - ms(a.o.date) || a.i - b.i).map((x) => x.o);
  if (!change && trie.length === base.length && trie.every((o, i) => o === base[i])) return { liste: base, change: false };
  if (trie.length > max) change = true;
  return { liste: trie.slice(0, max), change: change || trie.some((o, i) => o !== base[i]) };
}
