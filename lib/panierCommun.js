// Panier commun avec Pearl Streets : règles pures. Le panier du compte (serveur, my-carts) est relu et
// posé sur le panier de l'appareil (KEY_CART), qui en est la copie affichée. Les gestes du client partent
// sous forme d'intentions (« +1 », « retiré »), jamais d'une copie du panier : deux appareils ne
// s'écrasent pas. Lecture et écriture : lib/panierServeur.js.
//
// Champs ajoutés à une ligne : cartId, storeId, categoryId, orderTypeKey, composition, date, creneau,
// origine ('locale' | 'serveur'), bloque (motif), livraisonAilleurs, compte (ajout pas encore confirmé par
// ce compte), commande (n° de la commande en attente de paiement qui porte la ligne) et ligneAvant (son
// cartId d'avant), enCommande (commande demandée, réponse pas encore connue), achat (listes d'où vient
// l'article, lib/provenanceAchat.js : reste sur l'appareil, jamais envoyé).
import { cleVariante, champsVariantePanier, plafonner } from './variantes';
import { avecProvenance } from './provenanceAchat';

export const MODES_VENDABLES = [2, 3]; // retrait, livraison
const CATEGORIES_VENDABLES = ['product_purchase', 'food_drink'];

const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const liste = (v) => (Array.isArray(v) ? v.filter(estObjet) : []);
const egal = (a, b) => String(a) === String(b);
const nombre = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const quantite = (v) => Math.max(1, Math.round(Number(v) || 1));
const centimes = (n) => Math.round(n * 100) / 100;
const memePrix = (a, b) => Math.abs((Number(a) || 0) - (Number(b) || 0)) < 0.005;

/** Vraie fiche d'une boutique : la seule qui puisse aller dans le panier du compte. */
export const envoyable = (it) => estObjet(it) && it.productId != null && it.companyId != null;

/** Ligne non vendable ici dans ce mode : son motif, sinon null. */
export function blocage(it, mode) {
  if (!it) return null;
  if (it.bloque) return it.bloque;
  return mode === 'delivery' && it.livraisonAilleurs ? 'livraison' : null;
}

/** Texte du motif : [clé, français]. */
export function texteBlocage(motif) {
  return {
    ailleurs: ['commande.aCommanderAilleurs', 'À commander dans Pearl Streets'],
    livraison: ['commande.livraisonAilleurs', 'En livraison, à commander dans Pearl Streets'],
    recomposer: ['commande.aRecomposer', 'À composer de nouveau dans Pearl Streets'],
    epuise: ['commande.articleEpuise', 'Épuisé pour le moment'],
    boutique: ['commande.boutiqueEnPause', 'Boutique fermée pour le moment'],
    option: ['commande.optionAChoisir', 'Option à choisir sur la fiche'],
  }[motif] || ['commande.articleIndisponible', 'Indisponible pour le moment'];
}

const MOTIFS_REFUS = {
  on_quote_only: 'ailleurs', subscription_only: 'ailleurs', customization_incomplete: 'ailleurs', ticket_required: 'ailleurs',
  variant_required: 'option', variant_unavailable: 'option',
  out_of_stock: 'epuise', sold_out_today: 'epuise',
  shop_payments_not_ready: 'boutique', shop_not_claimed: 'boutique', shop_suspended: 'boutique', shop_on_vacation: 'boutique', shop_closed: 'boutique',
};
/** Motif affiché pour un ajout refusé par le serveur. */
export const motifRefus = (reason) => MOTIFS_REFUS[reason] || 'indisponible';

// 403 qui parlent de la session, pas de l'article.
const REFUS_DE_SESSION = ['no_shopper_account', 'impersonation_read_only'];

/**
 * Réponse d'écriture : 'ok', 'refus' (le serveur a tranché, l'intention est terminée) ou 'panne'
 * (session, serveur, réponse illisible : rien n'est conclu, l'intention attend). Un 403 qui donne sa
 * raison (`code` ou `reason` : boutique réservée aux majeurs…) est un refus de l'article.
 */
export function lectureReponse(r) {
  if (!estObjet(r)) return 'panne';
  if (r.status === true) return 'ok';
  if (r.status !== false) return 'panne';
  const raison = [r.reason, r.code].find((v) => typeof v === 'string' && v);
  if (REFUS_DE_SESSION.includes(raison)) return 'panne';
  const code = Number(r.statusCode);
  if ([401, 408, 429].includes(code) || code >= 500 || (code === 403 && !raison)) return 'panne';
  return raison || code >= 400 ? 'refus' : 'panne';
}

// ── Lecture de my-carts ─────────────────────────────────────────────────────

const nomsOptions = (composition) => composition
  .flatMap((e) => (Array.isArray(e.options) ? e.options : []))
  .map((o) => (estObjet(o) ? o.name || o.title || o.label || '' : o))
  .filter((n) => typeof n === 'string' && n.trim())
  .join(', ');

/** Lignes du panier du compte, au format du panier de l'appareil. null : réponse inutilisable (rien ne doit changer). */
export function lignesDuCompte(reponse) {
  if (!estObjet(reponse) || reponse.status !== true || !Array.isArray(reponse.data)) return null;
  return liste(reponse.data).flatMap((g) => {
    const societe = estObjet(g.company) ? g.company : {};
    const companyId = societe.company_id ?? g.company_id;
    const storeId = societe.store_id ?? g.store_id ?? null;
    const orderTypeKey = nombre(g.order_type_key);
    const items = liste(g.items).filter((l) => l.id != null && estObjet(l.product) && l.product.id != null);
    const sigGroupe = items.map((l) => `${l.id}:${l.quantity}`).sort().join(',');
    return items.map((l) => {
      const p = l.product;
      const qty = quantite(l.quantity);
      const choix = liste(l.selected_customizations);
      const v = choix.find((e) => e.__variant);
      const composition = choix.filter((e) => !e.__variant && !e.__offert);
      const prix = centimes((nombre(p.price) || 0) + (nombre(l.supplements_total) || 0) / qty);
      const catalogue = nombre(p.promotionalPrice) || nombre(p.priceDelivery) || nombre(p.priceClickAndCollect) || null;
      const ailleurs = !MODES_VENDABLES.includes(orderTypeKey) || !CATEGORIES_VENDABLES.includes(g.category_slug)
        || p.on_quote === true || p.vente_fermee === true || composition.some((e) => e.__guests);
      const bloque = ailleurs ? 'ailleurs' : societe.shop_unavailable_reason ? 'boutique' : l.epuise === true ? 'epuise' : null;
      const max = nombre(l.stock_max);
      const options = nomsOptions(composition);
      return {
        cartId: l.id,
        productId: p.id,
        companyId,
        storeId,
        categoryId: g.category_id ?? null,
        category: g.category_slug || null,
        orderTypeKey,
        name: p.product_name || p.productname || '',
        shop: societe.company_name || '',
        image: p.image_url || l.image_url || null,
        price: prix,
        qty,
        ...(max !== null && max > 0 ? { maxQty: max } : {}),
        ...(v ? { variant: { id: v.id ?? null, title: String(v.title || '') } } : {}),
        composition: composition.length ? JSON.stringify(composition) : '',
        ...(options ? { detail: options } : {}),
        date: l.date || null,
        creneau: l.time_slot || '',
        totalGroupe: nombre(g.total_price),
        sigGroupe,
        ...(bloque ? { bloque } : {}),
        // La course facture le prix du catalogue : ni suppléments, ni option à un autre prix.
        ...(composition.length || (v && !memePrix(prix, catalogue)) ? { livraisonAilleurs: true } : {}),
      };
    });
  });
}

function memeOption(a, b) {
  if (!cleVariante(a) || !cleVariante(b)) return cleVariante(a) === cleVariante(b);
  const id = (x) => (x.id === undefined || x.id === null || x.id === '' ? null : String(x.id));
  if (id(a) !== null && id(b) !== null) return id(a) === id(b);
  return String(a.title || '').trim() === String(b.title || '').trim();
}

/**
 * Ligne du compte qui porte cet article : son cartId, sinon même fiche, même option, même composition.
 * Sans option choisie ici, la seule ligne simple du produit convient (option unique posée par le serveur).
 */
export function trouverLigne(lignes, it) {
  if (!it) return null;
  if (it.cartId != null) return lignes.find((l) => egal(l.cartId, it.cartId)) || null;
  if (!envoyable(it)) return null;
  const candidates = lignes.filter((l) => egal(l.productId, it.productId) && egal(l.companyId, it.companyId)
    && (l.composition || '') === (it.composition || ''));
  const parOption = candidates.filter((l) => memeOption(l.variant, it.variant));
  const exacte = parOption.find((l) => MODES_VENDABLES.includes(l.orderTypeKey)) || parOption[0];
  if (exacte) return exacte;
  return !cleVariante(it.variant) && candidates.length === 1 ? candidates[0] : null;
}

/** Mode d'un nouvel article : celui des lignes de la même boutique et catégorie, sinon le retrait. */
export function modePourAjout(lignes, it) {
  const voisines = lignes.filter((l) => egal(l.companyId, it.companyId) && MODES_VENDABLES.includes(l.orderTypeKey)
    && (it.storeId == null || egal(l.storeId, it.storeId)));
  const meme = voisines.find((l) => l.category === (it.category || 'product_purchase'));
  return meme ? meme.orderTypeKey : 2;
}

// ── Intentions ──────────────────────────────────────────────────────────────

/** Même fiche, même option, même composition. */
export const cleArticle = (it) => `${it.companyId}|${it.productId}|${cleVariante(it.variant)}|${it.composition || ''}`;
// Ligne suivie par le compte mais pas encore confirmée : elle a une intention d'ajout dans la file.
const enAttenteAjout = (it, compte) => envoyable(it) && it.cartId == null && it.commande == null && !it.bloque && it.compte != null && egal(it.compte, compte);

function sommes(panier, garder) {
  const m = new Map();
  panier.filter(garder).forEach((it) => {
    const k = cleArticle(it);
    const deja = m.get(k);
    m.set(k, { it, qty: (deja ? deja.qty : 0) + quantite(it.qty) });
  });
  return m;
}

const base = (compte, it) => ({
  owner: String(compte), productId: it.productId, companyId: it.companyId, storeId: it.storeId ?? null,
  category: it.category || null, variant: it.variant || null,
  nom: it.name || it.title || '', shop: it.shop || '',
});

/**
 * Ce que le client a voulu en passant du panier `avant` au panier `apres` : { panier, entrees }. Les
 * nouveaux articles sont marqués du compte. Une ligne portée par une commande en attente, bloquée ou
 * jamais versée n'envoie rien.
 */
export function intentions(avant, apres, compte) {
  const entrees = [];
  const suite = apres.map((it) => (envoyable(it) && it.cartId == null && it.commande == null && !it.bloque && it.compte == null
    && !avant.some((a) => a && a.cartId == null && a.commande == null && envoyable(a) && cleArticle(a) === cleArticle(it))
    ? { ...it, compte: String(compte), origine: 'locale' } : it));
  avant.filter((a) => a && a.cartId != null).forEach((a) => {
    const b = suite.find((x) => x && x.cartId != null && egal(x.cartId, a.cartId));
    // Ligne passée dans une commande : le serveur l'a déjà retirée.
    if (!b && suite.some((x) => x && x.ligneAvant != null && egal(x.ligneAvant, a.cartId))) return;
    if (!b) entrees.push({ ...base(compte, a), type: 'retrait', cartId: a.cartId, delta: 0 });
    else if (quantite(b.qty) !== quantite(a.qty)) entrees.push({ ...base(compte, a), type: 'qte', cartId: a.cartId, delta: quantite(b.qty) - quantite(a.qty) });
  });
  const garder = (it) => enAttenteAjout(it, compte);
  const av = sommes(avant, garder);
  const ap = sommes(suite, garder);
  new Set([...av.keys(), ...ap.keys()]).forEach((k) => {
    const delta = (ap.has(k) ? ap.get(k).qty : 0) - (av.has(k) ? av.get(k).qty : 0);
    const { it } = ap.get(k) || av.get(k);
    if (delta) entrees.push({ ...base(compte, it), type: 'ajout', cartId: null, delta, ...(it.note ? { note: it.note } : {}) });
  });
  return { panier: suite, entrees };
}

/** Article d'ici versé au compte : { article, entree }. Suivi par le compte avant l'envoi, donc retirable à tout moment. */
export function versement(it, compte) {
  const { bloque, refuse, ...reste } = it;
  return {
    article: { ...reste, compte: String(compte) },
    entree: { ...base(compte, it), type: 'ajout', cartId: null, delta: quantite(it.qty), ...(it.note ? { note: it.note } : {}) },
  };
}

const memeCible = (a, b) => a.owner === b.owner
  && (a.cartId != null || b.cartId != null ? a.cartId != null && b.cartId != null && egal(a.cartId, b.cartId) : cleArticle(a) === cleArticle(b));

export const fileValide = (v) => liste(v).filter((e) => e.owner != null && e.opId != null && ['qte', 'ajout', 'retrait'].includes(e.type));

/** Ajoute des intentions à la file. Deux gestes sur la même ligne n'en font qu'un, sauf si le premier est déjà parti. */
export function empiler(file, entrees, nouvelId) {
  let f = fileValide(file);
  entrees.forEach((e) => {
    if (e.opId && f.some((x) => x.opId === e.opId)) return;
    const i = f.findIndex((x) => x.cible === undefined && memeCible(x, e));
    if (i < 0) { f = [...f, { ...e, opId: e.opId || nouvelId() }]; return; }
    const x = f[i];
    if (e.type === 'retrait' || x.type === 'retrait') { f = f.map((y, k) => (k === i ? { ...x, type: 'retrait', delta: 0 } : y)); return; }
    const delta = x.delta + e.delta;
    f = delta === 0 ? f.filter((_, k) => k !== i) : f.map((y, k) => (k === i ? { ...x, delta, ...(e.note ? { note: e.note } : {}) } : y));
  });
  return f;
}

/**
 * Que faire d'une intention devant le panier relu : { fini: true }, ou { ligne, depart, cible } à envoyer.
 * Une intention déjà partie n'est renvoyée que si rien n'a bougé depuis ; une ligne disparue n'est jamais recréée.
 */
export function etapeSuivante(entree, lignes) {
  const ligne = trouverLigne(lignes, entree);
  if (!ligne && entree.cartId != null) return { fini: true };
  const actuel = ligne ? quantite(ligne.qty) : 0;
  if (entree.cible !== undefined) {
    if (actuel !== entree.depart || actuel === entree.cible) return { fini: true };
    return { ligne, depart: entree.depart, cible: entree.cible };
  }
  const cible = entree.type === 'retrait' ? 0 : Math.max(0, actuel + entree.delta);
  return cible === actuel ? { fini: true } : { ligne, depart: actuel, cible };
}

/**
 * Corps de cart/add. Ligne existante : repérée par cart_id, sans option ni supplément (elle garde les
 * siens). Nouvelle ligne : article simple, avec l'option choisie.
 */
export function corpsEnvoi(it, ligne, cible, mode) {
  const commun = { product_id: it.productId, company_id: it.companyId, quantity: cible, action: 'set' };
  if (ligne) return { ...commun, order_type_key: ligne.orderTypeKey || 2, cart_id: ligne.cartId };
  return {
    ...commun, order_type_key: mode, selected_customizations: [], ...champsVariantePanier(it.variant),
    ...(it.note ? { notes: it.note } : {}),
  };
}

// ── Panier relu posé sur celui de l'appareil ────────────────────────────────

// Ligne qui quitte sa commande ou dont la commande n'a pas répondu : de nouveau un article d'ici, à
// reverser au compte. Un plat composé ne peut pas être recomposé d'ici.
function redevenirLocale(it) {
  const { cartId, commande, enCommande, compte, orderTypeKey, sigGroupe, totalGroupe, ...reste } = it;
  return {
    ...reste, origine: 'locale', ligneAvant: it.ligneAvant ?? cartId ?? null,
    ...(it.composition ? { bloque: 'recomposer' } : {}),
  };
}

/**
 * Panier de l'appareil après une relecture : lignes du compte à jour, gestes encore en file gardés par-dessus,
 * articles sans fiche, bloqués, pas encore versés ou portés par une commande en attente intacts.
 */
export function fusionner(miroir, lignes, file, compte) {
  const attente = fileValide(file).filter((e) => egal(e.owner, compte));
  const prises = new Set();
  const poser = (l, avant) => {
    prises.add(String(l.cartId));
    const gestes = attente.filter((e) => (trouverLigne(lignes, e) || {}).cartId === l.cartId);
    if (gestes.some((e) => e.type === 'retrait')) return null;
    // Geste déjà parti : la quantité relue le contient dès qu'elle a bougé.
    const qty = gestes.reduce((q, e) => (e.cible !== undefined && q !== e.depart ? q : q + e.delta), l.qty);
    if (qty <= 0) return null;
    const vu = avant || {};
    const { bloque, refuse, livraisonAilleurs, compte: _c, enCommande, ligneAvant, variant, detail, maxQty, ...garde } = vu;
    return {
      ...garde, ...l, qty,
      name: garde.name || garde.title || l.name,
      shop: garde.shop || l.shop,
      image: garde.image || l.image,
      ...(detail || l.detail ? { detail: l.detail || detail } : {}),
      ...(l.maxQty === undefined && maxQty != null ? { maxQty } : {}),
      origine: garde.origine || (avant ? 'locale' : 'serveur'),
    };
  };
  const out = [];
  miroir.filter(Boolean).forEach((it) => {
    if (!envoyable(it) || it.commande != null) { out.push(it); return; }
    const l = trouverLigne(lignes, it);
    if (l && !prises.has(String(l.cartId))) {
      const posee = poser(l, it);
      if (posee) out.push(posee);
      return;
    }
    // Deux lignes d'ici pour une ligne du compte : une seule reste, avec les listes des deux.
    if (l) {
      const j = out.findIndex((x) => x.cartId != null && egal(x.cartId, l.cartId));
      if (j >= 0) out[j] = avecProvenance(out[j], it.achat);
      return;
    }
    if (it.cartId != null) {
      if (it.enCommande) out.push(redevenirLocale(it));
      return;
    }
    // Ajout confirmé puis retiré ailleurs : il ne revient pas.
    if (it.compte != null && !it.bloque && !attente.some((e) => e.cartId == null && cleArticle(e) === cleArticle(it))) return;
    out.push(it);
  });
  const nomDe = (l) => (out.find((x) => x.companyId != null && egal(x.companyId, l.companyId) && x.shop
    && (x.storeId == null || egal(x.storeId, l.storeId))) || {}).shop;
  lignes.filter((l) => !prises.has(String(l.cartId))).forEach((l) => {
    const posee = poser(l, null);
    if (posee) out.push({ ...posee, shop: nomDe(l) || l.shop });
  });
  return out;
}

/** Articles d'ici jamais versés au compte. `reessayer` : aussi ceux que le serveur avait refusés. */
export function aVerser(miroir, compte, reessayer) {
  return miroir.filter((it) => envoyable(it) && it.cartId == null && it.commande == null
    && (it.bloque ? reessayer && it.refuse === true && (it.compte == null || egal(it.compte, compte)) : it.compte == null));
}

/** Un autre compte se connecte : les lignes du précédent partent, celles faites sans compte restent. */
export function changerDeCompte(miroir, compte) {
  return miroir.filter((it) => it && it.cartId == null && it.commande == null && !it.enCommande && it.ligneAvant == null
    && (it.compte == null || egal(it.compte, compte)));
}

/** Lignes passées dans une commande impayée : gardées à l'écran, plus jamais envoyées au panier du compte. */
export function reserver(miroir, cartIds, orderId) {
  const ids = new Set(cartIds.map(String));
  return miroir.map((it) => {
    if (!it || it.cartId == null || !ids.has(String(it.cartId))) return it;
    const { cartId, enCommande, ...reste } = it;
    return { ...reste, commande: orderId, ligneAvant: cartId };
  });
}

/**
 * Commandes abandonnées : leurs lignes redeviennent des articles du panier (le même panier s'il n'y en a pas).
 * `enAttente` : n° encore payables. Article ajouté de nouveau entre-temps : les quantités se rejoignent.
 */
export function liberer(miroir, enAttente) {
  const ids = new Set(enAttente.map(String));
  const rendue = (it) => !!it && it.commande != null && !ids.has(String(it.commande));
  if (!miroir.some(rendue)) return miroir;
  const suite = miroir.map((it) => (rendue(it) ? redevenirLocale(it) : it));
  miroir.forEach((it, i) => {
    if (!rendue(it) || it.composition) return;
    const j = suite.findIndex((x, k) => k !== i && envoyable(x) && x.commande == null && !x.bloque && cleArticle(x) === cleArticle(it));
    if (j < 0) return;
    suite[j] = avecProvenance({ ...suite[j], qty: plafonner(quantite(suite[j].qty) + quantite(it.qty), suite[j].maxQty) }, it.achat);
    suite[i] = null;
  });
  return suite.filter(Boolean);
}

// ── Avant de payer ──────────────────────────────────────────────────────────

/**
 * Articles cochés à l'écran face au panier relu : { ecart, articles }. `articles` : les mêmes, avec leur
 * ligne du compte. `modeChange` : le mode et le créneau viennent d'être posés par l'app, seul le prix compte.
 */
export function comparerAvantPaiement(affiches, lignes, { modeChange = false } = {}) {
  const prises = new Set();
  let ecart = false;
  const articles = affiches.map((it) => {
    const l = trouverLigne(lignes, it);
    if (!l || prises.has(String(l.cartId))) { ecart = true; return it; }
    prises.add(String(l.cartId));
    const connue = it.cartId != null;
    if (!egal(l.productId, it.productId) || quantite(it.qty) !== l.qty || !memePrix(it.price, l.price)
      || (it.composition || '') !== l.composition || l.bloque) ecart = true;
    if (connue && !memeOption(l.variant, it.variant)) ecart = true;
    if (connue && !modeChange) {
      if ((it.date || null) !== l.date || (it.creneau || '') !== l.creneau || it.orderTypeKey !== l.orderTypeKey) ecart = true;
      if (it.sigGroupe === l.sigGroupe && it.totalGroupe != null && !memePrix(it.totalGroupe, l.totalGroupe)) ecart = true;
    }
    return { ...it, ...l, name: it.name || it.title || l.name, shop: it.shop || l.shop, image: it.image || l.image };
  });
  return { ecart, articles };
}

/**
 * Retrait : comment poser jour et créneau d'une boutique (`groupe` = { companyId, storeId }) sans toucher aux
 * lignes que la personne n'achète pas. update-meta écrit sur TOUTES les lignes de la vitrine, cochées ou non.
 *  'entier' : tout est acheté, update-meta convient ;
 *  'lignes' : d'autres lignes restent, chaque ligne achetée reçoit les siennes (cart/add et son cartId) ;
 *  'drive'  : le véhicule vaut pour toute la vitrine, impossible avec d'autres lignes ;
 *  'autres' : le serveur refuserait, ou changerait une ligne pas achetée.
 */
export function poseDuRetrait(lignes, achats, { companyId, storeId }, drive = false) {
  const ici = (l) => egal(l.companyId, companyId) && (storeId == null || egal(l.storeId, storeId));
  const prises = new Set(achats.map((it) => String(it.cartId)));
  const voisines = lignes.filter((l) => ici(l) && !prises.has(String(l.cartId)));
  if (!voisines.length) return 'entier';
  if (drive) return 'drive';
  const siennes = achats.filter(ici);
  // Même catégorie : une ligne dans un autre mode ferait refuser l'écriture, ou serait passée en retrait.
  // Seul un plat sur place (1) est laissé à part par le serveur.
  const compatible = (l) => !siennes.some((it) => egal(it.categoryId, l.categoryId))
    || l.orderTypeKey === 2 || (l.orderTypeKey === 1 && l.category === 'food_drink');
  return siennes.every((it) => it.orderTypeKey === 2) && voisines.every(compatible) ? 'lignes' : 'autres';
}

/** Ce qu'il faut garder des lignes d'une course pour la vérifier avant de rouvrir son paiement. */
export const lignesVues = (articles) => articles.map((it) => ({
  cartId: it.cartId, productId: it.productId, companyId: it.companyId, qty: quantite(it.qty), price: it.price,
  composition: it.composition || '', variant: it.variant || null, date: it.date || null, creneau: it.creneau || '', orderTypeKey: it.orderTypeKey,
}));

/**
 * Course déjà créée, pas payée : vrai si le panier relu porte encore ces lignes. La course a déjà pris son
 * stock : une ligne épuisée, ou ramenée à ce qui reste en stock, n'est pas un changement.
 */
export function courseInchangee(vues, lignes) {
  const relues = lignes.map((l) => {
    const v = vues.find((x) => x.cartId != null && egal(x.cartId, l.cartId));
    if (!v) return l;
    const { bloque, ...libre } = l;
    if (bloque === 'epuise') return { ...libre, qty: quantite(v.qty) };
    return l.maxQty != null && l.qty === l.maxQty && l.qty < quantite(v.qty) ? { ...l, qty: quantite(v.qty) } : l;
  });
  return !comparerAvantPaiement(vues, relues).ecart;
}

/** Une commande par société, vitrine et catégorie, comme le serveur. */
export function grouperPourCommande(articles) {
  const m = new Map();
  articles.forEach((it) => {
    const k = `${it.companyId}|${it.storeId}|${it.categoryId}`;
    m.set(k, [...(m.get(k) || []), it]);
  });
  return [...m.values()].map((lot) => ({
    articles: lot,
    companyId: lot[0].companyId,
    storeId: lot[0].storeId,
    categoryId: lot[0].categoryId,
    category: lot[0].category,
    sousTotal: lot.reduce((s, it) => s + Number(it.price || 0) * quantite(it.qty), 0),
    cartIds: lot.map((it) => it.cartId),
    quantites: Object.fromEntries(lot.map((it) => [String(it.cartId), quantite(it.qty)])),
  }));
}
