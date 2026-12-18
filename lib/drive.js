// Drive : retrait des courses sans descendre de voiture (option du click &
// collect, activée par la boutique). Fonctions pures, tolérantes aux formats
// absents ou inattendus ; jamais de levée.

export const MAX_PLAQUE = 15;
export const MAX_VEHICULE = 40;
export const MAX_PLACE = 40;

const texte = (v, max) =>
  String(v === null || v === undefined ? '' : v)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/** Boutique qui propose le drive (champ absent = non). */
export function driveActifBoutique(d) {
  const v = d && typeof d === 'object' ? d.drive_active : null;
  return v === true || v === 1 || v === '1' || v === 'true';
}

/** Saisie du client nettoyée : { plaque, vehicule, place } (place facultative). */
export function nettoyerDrive(raw) {
  let v = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return { plaque: '', vehicule: '', place: '' };
    }
  }
  const o = v && typeof v === 'object' ? v : {};
  return {
    plaque: texte(o.plaque, MAX_PLAQUE).toUpperCase(),
    vehicule: texte(o.vehicule, MAX_VEHICULE),
    place: texte(o.place, MAX_PLACE),
  };
}

/** Formulaire complet : plaque et véhicule obligatoires, place facultative. */
export function driveComplet(raw) {
  const d = nettoyerDrive(raw);
  return d.plaque.length > 0 && d.vehicule.length > 0;
}

/** Corps « drive » envoyé à update-cart-meta (place omise si vide). */
export function corpsDrive(raw) {
  const d = nettoyerDrive(raw);
  const out = { plaque: d.plaque, vehicule: d.vehicule };
  if (d.place) out.place = d.place;
  return out;
}

/** « drive » d'une commande (serveur ou local) : { plaque, vehicule, place, arrive_le } ou null. */
export function lireDriveCommande(o) {
  const d = o && typeof o === 'object' ? o.drive : null;
  if (!d || typeof d !== 'object') return null;
  const base = nettoyerDrive(d);
  const arr = d.arrive_le;
  return { ...base, arrive_le: typeof arr === 'string' && arr ? arr : null };
}

const TERMINES = ['cancelled', 'canceled', 'refunded', 'completed', 'fulfilled', 'delivered', 'picked_up', 'served', 'finished', 'awaiting_payment', 'rejected', 'failed'];

/**
 * Bouton « Je suis arrivé » : commande drive créée sur le serveur, client pas
 * encore signalé, commande ni terminée, ni annulée, ni en attente de paiement.
 * statuts = { [order_id]: { status, is_refunded } } (peut être vide : le
 * serveur décide).
 */
export function arriveePossible(order, statuts) {
  const d = lireDriveCommande(order);
  if (!d || d.arrive_le) return false;
  const ids = Array.isArray(order.marketplaceOrderIds) ? order.marketplaceOrderIds : [];
  if (!ids.length) return false;
  const map = statuts && typeof statuts === 'object' ? statuts : {};
  const infos = ids.map((id) => map[String(id)]).filter(Boolean);
  return !infos.some((i) => i.is_refunded || TERMINES.includes(String(i.status || '').toLowerCase()));
}

/** Code d'erreur lu dans un corps de réponse (`code` ou `data.code`). */
export function codeErreur(body) {
  if (!body || typeof body !== 'object') return '';
  const c = body.code || (body.data && body.data.code) || (body.error && body.error.code);
  return typeof c === 'string' ? c : '';
}

// ── Drive proposé par la boutique (vitrines de /users/company/<id>/details) ──
// Le drive se règle par vitrine (`categoryStores[].drive_active`), pas sur la
// société : le serveur retient la vitrine du panier, sinon n'importe laquelle
// de la société (UserApp/drive.py, boutique_drive_active).

const slugNorm = (s) =>
  String(s === null || s === undefined ? '' : s)
    .trim()
    .toLowerCase()
    .replace(/-/g, '_');

/** Vitrines d'une réponse details (`categoryStores`, sous `data` ou non) : [{ slug, drive }]. */
export function vitrinesDrive(res) {
  const r = res && typeof res === 'object' ? res : null;
  const d = r && r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? r.data : r;
  const liste = d && Array.isArray(d.categoryStores) ? d.categoryStores : [];
  return liste
    .filter((v) => v && typeof v === 'object')
    .map((v) => ({ slug: slugNorm(v.storeCategorySlug), drive: driveActifBoutique(v) }));
}

/**
 * Drive proposé pour un article de catégorie `categorie` (slug) : vitrine de
 * cette catégorie, sinon n'importe quelle vitrine de la société. Sans vitrine
 * connue : drapeau de la société (`driveActif`), absent = non.
 */
export function driveActifPourCategorie(info, categorie) {
  if (!info || typeof info !== 'object') return false;
  const l = Array.isArray(info.vitrines) ? info.vitrines : [];
  if (!l.length) return info.driveActif === true;
  const c = slugNorm(categorie);
  const memes = c ? l.filter((v) => v.slug === c) : [];
  return (memes.length ? memes : l).some((v) => v.drive === true);
}

// ── Détail serveur d'une commande (/users/orders/fulfilled/<order_id>/) ──

const donneesDetail = (res) => {
  const r = res && typeof res === 'object' ? res : null;
  return r && r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? r.data : r;
};

/** Identifiant interne (pk numérique) de la commande, ou null. */
export function idInterneCommande(res) {
  const d = donneesDetail(res);
  const v = d ? d.internal_id : null;
  const n = typeof v === 'string' && /^\d+$/.test(v.trim()) ? Number(v.trim()) : v;
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** « drive » du détail serveur : { plaque, vehicule, place, arrive_le } ou null. */
export function driveDetailCommande(res) {
  return lireDriveCommande(donneesDetail(res));
}
