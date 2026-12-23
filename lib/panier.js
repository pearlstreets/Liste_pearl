// Panier local (KEY_CART) : fusion des ajouts, signature du contenu, état des
// commandes Marketplace en attente de paiement. Fonctions pures.
import { cleVariante, plafonner } from './variantes';
import { avecProvenance } from './provenanceAchat';

const txt = (v) => String(v || '').toLowerCase().trim();

// Ligne du panier du compte (serveur), même une fois passée dans une commande en attente.
export const idLigne = (it) => (it ? it.cartId ?? it.ligneAvant ?? null : null);

// Même ligne du compte quand les deux en ont une ; sinon même article : productId + option quand les deux ont un vrai
// id (comme addToCart de l'onglet Boutiques), sinon nom + boutique. Un plat composé ailleurs reste à part.
export function memeArticle(a, b) {
  if (!a || !b) return false;
  if (idLigne(a) != null && idLigne(b) != null) return String(idLigne(a)) === String(idLigne(b));
  if ((a.composition || '') !== (b.composition || '')) return false;
  if (a.productId != null && b.productId != null) {
    return String(a.productId) === String(b.productId) && cleVariante(a.variant) === cleVariante(b.variant);
  }
  return txt(a.name) === txt(b.name) && txt(a.shop) === txt(b.shop);
}

// Un ajout ne rejoint jamais une ligne portée par une commande en attente de paiement : elle est déjà commandée.
const recoitAjout = (ligne, ajout) => ligne.commande == null && memeArticle(ligne, ajout);

// Position de l'article désigné : à article égal, la ligne en commande et la ligne libre ne se confondent pas.
export function positionArticle(panier, cible) {
  const exacte = panier.findIndex((it) => memeArticle(it, cible) && (it.commande == null) === (cible.commande == null));
  return exacte >= 0 ? exacte : panier.findIndex((it) => memeArticle(it, cible));
}

// Sépare les ajouts déjà présents dans le panier (doublons) des nouveaux.
// `merged` = panier existant + nouveaux articles.
export function separerDoublons(existing, nouveaux) {
  const base = Array.isArray(existing) ? existing.filter(Boolean) : [];
  const merged = [...base];
  const duplicates = [];
  const newOnly = [];
  (Array.isArray(nouveaux) ? nouveaux : []).forEach((newItem) => {
    const existingIndex = base.findIndex((e) => recoitAjout(e, newItem));
    if (existingIndex >= 0) duplicates.push({ newItem, existingIndex });
    else newOnly.push(newItem);
  });
  newOnly.forEach((it) => merged.push(it));
  return { merged, duplicates, newOnly };
}

// Quantité ajoutée à un article du panier, plafonnée au stock connu.
export function cumulerQuantite(item, qty) {
  const cap = item && item.maxQty != null ? item.maxQty : null;
  return { ...item, qty: plafonner(Number((item && item.qty) || 1) + Number(qty || 1), cap) };
}

// Ajoute des articles au panier : un article déjà présent voit sa quantité
// augmenter (plafonnée) et garde les listes d'où il vient, les autres sont ajoutés à la fin.
export function ajouterAuPanier(existing, nouveaux) {
  const out = Array.isArray(existing) ? existing.filter(Boolean).map((it) => ({ ...it })) : [];
  (Array.isArray(nouveaux) ? nouveaux : []).forEach((n) => {
    if (!n) return;
    const i = out.findIndex((e) => recoitAjout(e, n));
    if (i >= 0) out[i] = avecProvenance(cumulerQuantite(out[i], n.qty || 1), n.achat);
    else out.push({ ...n, qty: plafonner(n.qty || 1, n.maxQty != null ? n.maxQty : null) });
  });
  return out;
}

// Champs d'un article du panier qui servent à la commande réelle.
export function champsCommande(src) {
  if (!src) return {};
  const out = {};
  if (src.productId != null) out.productId = src.productId;
  if (src.companyId != null) out.companyId = src.companyId;
  if (src.shopId != null) out.shopId = src.shopId;
  if (src.category) out.category = src.category;
  if (src.variant) out.variant = src.variant;
  if (src.maxQty != null) out.maxQty = src.maxQty;
  return out;
}

// Boutique (liste des boutiques en ligne) d'un groupe du panier { shop, items } : par identifiant,
// sinon par nom exact quand aucun article n'en porte. null si elle n'y est pas.
export function boutiqueDuGroupe(group, boutiques) {
  if (!group || !Array.isArray(boutiques)) return null;
  const fiche = (Array.isArray(group.items) ? group.items : []).find((it) => it && it.companyId != null);
  if (fiche) return boutiques.find((b) => b && b.id != null && String(b.id) === String(fiche.companyId)) || null;
  const nom = txt(group.shop);
  return (nom && boutiques.find((b) => b && b.id != null && txt(b.name) === nom)) || null;
}

// Article sans vraie fiche boutique : il ne peut pas être payé.
export const articleSansFiche = (it) => !it || it.productId == null || it.companyId == null;

// Signature du contenu commandé (articles sélectionnés + mode) : sert à savoir
// si des commandes en attente correspondent encore au panier.
export function signaturePanier(items, mode) {
  const lignes = (Array.isArray(items) ? items : []).map((it) => [
    it && it.productId != null ? String(it.productId) : txt(it && it.name),
    it && it.companyId != null ? String(it.companyId) : txt(it && it.shop),
    cleVariante(it && it.variant),
    Number((it && it.qty) || 1),
  ].join('|'));
  lignes.sort();
  return String(mode || '') + '#' + lignes.join(';');
}

// Réception choisie pour une commande : jour, créneau, et en livraison adresse, pourboire, instructions. À part de
// signaturePanier, qui ne parle que des articles.
export function empreinteReception({ livraison, jour, creneau, adresseId, adresse, pourboire, instructions }) {
  return JSON.stringify([jour || '', creneau || '',
    ...(livraison ? [String(adresseId ?? ''), adresse || '', Number(pourboire) || 0, instructions || ''] : [])]);
}

// Commande ou course en attente à refaire : réception changée depuis, et aucun débit tenté ni part payée (sinon la
// même est reprise, jamais une deuxième). Sans empreinte (version précédente) : reprise comme avant.
export function receptionARefaire(attente, reception) {
  if (!attente || !attente.reception || attente.reception === reception) return false;
  if (attente.entamee || attente.tentative) return false;
  return !(Array.isArray(attente.orders) ? attente.orders : []).some((o) => o && o.tentative);
}

// Retrait : commandes impayées écartées (jour ou créneau changé), annulées sur le serveur, qui rend stock et code promo.
// Rend celles dont l'annulation n'est PAS confirmée, à garder en attente. Refus ou silence : la commande est relue, elle
// n'est oubliée que déjà annulée ou inexistante. Services : annuler(orderId), lireDetail(orderId), etat(detail).
export async function annulerEcartees(orders, { annuler, lireDetail, etat }) {
  const restantes = [];
  for (const ord of orders) {
    let rep = null;
    try { rep = await annuler(ord.orderId); } catch (_) {}
    if (rep && rep.status === true) continue;
    let detail = null;
    try { detail = await lireDetail(ord.orderId); } catch (_) {}
    if (!['annulee', 'disparue'].includes(etat(detail))) restantes.push(ord);
  }
  return restantes;
}

// Livraison : vrai seulement si la course est annulée, l'était déjà (400) ou n'existe plus (404 de la vue, pas d'un
// relais). Délai, 5xx, 409 ou réponse inconnue : faux, aucune autre course ne doit être créée.
export async function courseEcartee(orderId, annuler) {
  if (orderId == null) return true; // ancienne version, sans numéro de course : rien à annuler d'ici
  try {
    const rep = await annuler(orderId);
    return !!rep && rep.status === 'success';
  } catch (e) {
    const corps = (e && e.body) || {};
    if (corps.status !== 'error') return false;
    return e.status === 404 || (e.status === 400 && /cancel a cancelled order/i.test(String(corps.message || '')));
  }
}

// Ligne retirée, prête à revenir comme un nouvel ajout : sans rien de son ancienne ligne du compte. null quand elle
// ne peut pas être refaite d'ici (plat composé, article bloqué ou déjà dans une commande).
export function ligneARemettre(it) {
  if (!it || it.composition || it.bloque || it.commande != null) return null;
  const {
    cartId, ligneAvant, commande, enCommande, compte, origine, orderTypeKey, sigGroupe, totalGroupe, date, creneau,
    livraisonAilleurs, refuse, composition, _addQty, ...ligne
  } = it;
  return ligne;
}

// État des commandes en attente d'après les statuts serveur
// (getMarketplaceOrderStatuses) :
//  'payee'      : toutes connues, aucune en attente de paiement ni annulée ;
//  'abandonnee' : au moins une annulée ou remboursée, aucune payée ;
//  'inconnue'   : sinon (hors ligne, en attente de paiement…).
export function etatCommandesEnAttente(orders, statuts) {
  const ids = (Array.isArray(orders) ? orders : []).map((o) => o && o.orderId).filter((id) => id != null);
  if (!ids.length || !statuts || typeof statuts !== 'object') return 'inconnue';
  const infos = ids.map((id) => statuts[String(id)]);
  const st = (i) => String((i && i.status) || '').toLowerCase();
  const morte = (i) => !!i && (i.is_refunded || ['cancelled', 'canceled', 'refunded'].includes(st(i)));
  const attente = (i) => !i || st(i) === 'awaiting_payment' || st(i) === '';
  if (infos.some(morte)) return infos.some((i) => i && !morte(i) && !attente(i)) ? 'inconnue' : 'abandonnee';
  if (infos.every((i) => !attente(i))) return 'payee';
  return 'inconnue';
}
