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

// Jamais payée : ce n'est pas une commande.
const jamaisPayee = (o) => String(o.status || o.raw_status || '').toLowerCase() === 'awaiting_payment';

const categorieServeur = (o) => (typeof o.category_slug === 'string' ? o.category_slug.trim() : '');

/** Commande du serveur au format de l'historique de l'appareil, ou null si inutilisable. */
export function commandeDepuisServeur(o) {
  if (!o || typeof o !== 'object' || o.order_id == null || o.order_id === '') return null;
  if (jamaisPayee(o)) return null;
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

const montantConnu = (v) => (v === null || v === undefined || v === '' ? null : nombre(v));
const centimes = (n) => Math.round(n * 100) / 100;
const COURSE_FINIE = ['delivered', 'cancelled'];
const statutCourse = (c) => (typeof c.status === 'string' ? c.status.trim().toLowerCase() : '');

// Course d'une livraison Pearl List : { cle, course, lignes } par client_order_id. Le serveur rend une
// ligne par boutique ; sans `course_liste` (retrait, serveur plus ancien), une commande reste seule.
function coursesDe(serveur) {
  const courses = new Map();
  serveur.forEach((o) => {
    const c = o.course_liste;
    if (!c || typeof c !== 'object' || c.client_order_id == null || c.client_order_id === '' || jamaisPayee(o)) return;
    const cle = String(c.client_order_id);
    if (!courses.has(cle)) courses.set(cle, { cle, course: c, lignes: [] });
    courses.get(cle).lignes.push(o);
  });
  return [...courses.values()];
}

/**
 * Une course entière (une ligne du serveur par boutique) en UNE commande, avec l'identifiant donné à la
 * course par le téléphone qui l'a passée : suivi, code du livreur et annulation s'en servent.
 * `course.tip` comprend le pourboire ajouté APRÈS la livraison, débité à part et absent des `total_price`.
 * Seul le pourboire payé à la commande entre dans `tip` : `course.tip_order` ; sans lui (serveur plus ancien),
 * pour une course livrée, la part du total qui n'est ni frais ni articles. Frais inconnus : deliveryFee null, jamais 0.
 */
function commandeDeCourse({ cle, course, lignes }) {
  const parts = lignes.map(commandeDepuisServeur).filter(Boolean);
  if (!parts.length) return null;
  const items = parts.flatMap((c) => c.items);
  const annules = parts.flatMap((c) => c.articlesAnnules || []);
  const total = centimes(parts.reduce((s, c) => s + c.total, 0));
  const frais = montantConnu(course.delivery_fee);
  const pourboire = Math.max(0, montantConnu(course.tip) || 0);
  const reste = centimes(total - (frais || 0) - items.reduce((s, it) => s + it.price * it.qty, 0));
  const aLaCommande = montantConnu(course.tip_order);
  const tip = aLaCommande !== null ? Math.max(0, aLaCommande)
    : statutCourse(course) === 'delivered' ? Math.min(pourboire, Math.max(0, reste)) : pourboire;
  const id = Number(cle);
  return {
    ...parts[0],
    id: Number.isSafeInteger(id) && String(id) === cle ? id : cle,
    date: parts.map((c) => c.date).sort((a, b) => ms(a) - ms(b))[0],
    items,
    total,
    shops: [...new Set(parts.flatMap((c) => c.shops))],
    mode: 'delivery',
    address: parts.map((c) => c.address).find(Boolean) || '',
    deliveryStatus: statutCourse(course) || null,
    deliveryFee: frais,
    ...(tip > 0 ? { tip } : {}),
    marketplaceOrderIds: parts.flatMap((c) => c.marketplaceOrderIds),
    ...(annules.length ? { articlesAnnules: annules } : {}),
  };
}

const idsDe = (o) => (Array.isArray(o.marketplaceOrderIds) ? o.marketplaceOrderIds.map(String) : []);

/**
 * Rattache les lignes du serveur à leur course : la commande de l'appareil dont l'id est celui de la course
 * reçoit leurs order_id (son contenu, ses frais et son total restent les siens), sinon la course devient une
 * seule commande. Les copies venues du serveur, une par boutique, sont retirées. Rend la même référence pour
 * toute commande inchangée.
 */
function rattacherCourses(base, serveur) {
  let liste = base;
  coursesDe(serveur).forEach((c) => {
    const memeId = (o) => o.mode === 'delivery' && String(o.id) === c.cle;
    const ancre = liste.find((o) => memeId(o) && !o.depuisServeur) || liste.find(memeId);
    // Déjà portées par une autre commande passée sur ce téléphone : laissées où elles sont.
    const prises = new Set(liste.filter((o) => o !== ancre && !o.depuisServeur).flatMap(idsDe));
    const lignes = c.lignes.filter((o) => !prises.has(String(o.order_id)));
    if (!lignes.length) return;
    const ids = new Set(lignes.map((o) => String(o.order_id)));
    const copie = (o) => {
      if (o === ancre || !o.depuisServeur) return false;
      const siens = idsDe(o);
      return siens.length > 0 && siens.every((id) => ids.has(id));
    };
    const connus = new Set(ancre ? idsDe(ancre) : []);
    const manquent = lignes.filter((o) => !connus.has(String(o.order_id)));
    let suite = ancre;
    if (!ancre || (ancre.depuisServeur && manquent.length)) {
      const reunie = commandeDeCourse({ ...c, lignes });
      suite = reunie && { ...ancre, ...reunie };
    } else if (manquent.length) {
      suite = {
        ...ancre,
        marketplaceOrderIds: [...(Array.isArray(ancre.marketplaceOrderIds) ? ancre.marketplaceOrderIds : []), ...manquent.map((o) => o.order_id)],
      };
    }
    // Course d'un autre téléphone : son statut suit le serveur, jamais en arrière une fois finie.
    const statut = statutCourse(c.course);
    if (suite && suite.depuisServeur && statut && suite.deliveryStatus !== statut && !COURSE_FINIE.includes(suite.deliveryStatus)) {
      suite = { ...suite, deliveryStatus: statut };
    }
    if (suite === ancre && !liste.some(copie)) return;
    liste = liste.filter((o) => !copie(o)).map((o) => (o === ancre ? suite : o));
    if (!ancre && suite) liste = [...liste, suite];
  });
  return liste;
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
 * Les lignes d'une même livraison (course_liste) ne font qu'une commande : rattacherCourses.
 * Tri du plus récent au plus ancien, au plus `max` entrées.
 */
export function fusionnerHistorique(local, serveur, max = MAX_COMMANDES) {
  const base = (Array.isArray(local) ? local : []).filter((o) => o && typeof o === 'object');
  const srv = (Array.isArray(serveur) ? serveur : []).filter((o) => o && o.order_id != null);
  const parId = new Map();
  srv.forEach((o) => parId.set(String(o.order_id), o));
  const connus = new Set();
  const rattachee = rattacherCourses(base, srv);
  let change = rattachee !== base;
  const liste = rattachee.map((locale) => {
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
    // Plusieurs boutiques dans une livraison : la catégorie est celle de la boutique de l'article.
    const categorieDe = (it) => {
      const sienne = lies.length > 1
        ? lies.find((s) => it.companyId != null && s.company && String(s.company.company_id) === String(it.companyId))
        : lies[0];
      return sienne ? categorieServeur(sienne) : '';
    };
    if (o.depuisServeur && lies.length && Array.isArray(o.items) && o.items.some((it) => it && !it.category && categorieDe(it))) {
      change = true;
      o = { ...o, items: o.items.map((it) => (it && !it.category && categorieDe(it) ? { ...it, category: categorieDe(it) } : it)) };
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
