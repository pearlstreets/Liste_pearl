// Tunnel du retrait : création d'une commande par boutique, reprise des
// commandes en attente, débit de la carte. Services injectés (testables sans
// écran ni réseau). Règle unique : dans le doute, ni nouvelle commande ni
// nouveau débit.
import { regrouperArticles, corpsAjout, corpsCommande, controlerAjout, controlerCommande, articlesDeLaBoutique } from './commandeRetrait';
import { cleVariante } from './variantes';
import { erreurReseau } from '../screens/cart/parcours/logique';

// Débit tenté sans réponse ni référence de paiement : temps laissé à la banque
// et au serveur pour marquer la commande payée avant d'autoriser un autre débit.
export const DELAI_CONFIRMATION_MS = 10 * 60 * 1000;
// Au-delà, le serveur a annulé la commande impayée et son paiement (24 h) : un
// doute ne bloque plus la boutique.
export const DELAI_PEREMPTION_MS = 25 * 60 * 60 * 1000;

const ANNULEES = ['cancelled', 'canceled', 'refunded', 'rejected', 'declined'];
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const texte = (v) => String(v || '').trim().toLowerCase();
const refuser = (refus, ctx) => Object.assign(new Error(refus.reason || 'refus'), { refus, ctx });

/**
 * Crée une commande par boutique. `groupes` = [{ articles, categoryId,
 * sousTotal, corps }]. Groupe du panier commun : aussi { category, storeId,
 * cartIds, quantites } ; ses lignes sont déjà au panier du compte, relues et au
 * bon mode, rien n'est ajouté. annoncer(cartIds) et reserver(cartIds, orderId)
 * suivent alors ces lignes, que le serveur retire dès la commande créée. Services : ajouter(corps), preparer(companyId),
 * creer(companyId, categoryId, corps), lireDetail(orderId).
 * Rend { orders, erreur } : les commandes créées avant l'échec sont gardées ;
 * `erreur` porte { refus, ctx } quand le serveur a donné sa raison.
 */
export async function creerCommandes({ groupes, cle = 2 }, { ajouter, preparer, creer, lireDetail, annoncer, reserver }) {
  const orders = [];
  try {
    for (const { articles, categoryId, sousTotal, corps, category, storeId, cartIds: duCompte, quantites } of groupes) {
      const group = regrouperArticles(articles);
      const companyId = group[0].companyId;
      const boutique = group[0].shop || '';
      const cartIds = duCompte ? [...duCompte] : [];
      for (const it of duCompte ? [] : group) {
        // Option choisie (fiche à plusieurs options) : `selected_variant`, sinon
        // le serveur refuse la ligne (variant_required).
        const r = await ajouter(corpsAjout(it, cle));
        if (!r || r.status === false) throw refuser(r || {}, { boutique, article: it });
        // Ligne du panier serveur à la quantité affichée, sinon rien n'est commandé.
        const ligne = controlerAjout(r, it, cle);
        if (ligne.retraitFerme) throw refuser({ reason: 'click_collect_unavailable' }, { boutique, article: it });
        if (ligne.disponible !== undefined) throw refuser({ reason: 'out_of_stock', quantite_retenue: ligne.disponible }, { boutique, article: it });
        if (ligne.introuvable) throw refuser({ reason: 'commande_differente' }, { boutique });
        cartIds.push(ligne.id);
      }
      if (duCompte) await annoncer(cartIds);
      else await preparer(companyId);
      const oc = await creer(companyId, categoryId, corpsCommande(cartIds, duCompte ? { ...corps, expected_quantities: quantites } : corps, cle));
      const orderId = (oc && (oc.order_id || (oc.data && oc.data.order_id))) || null;
      if (!oc || oc.status === false || !orderId) throw refuser(oc || {}, { boutique, articles: group });
      // Commande relue avant tout paiement : mêmes articles, mêmes quantités,
      // et montant exact que l'étape de paiement débitera.
      let det = null;
      try { det = await lireDetail(orderId); } catch (_) {}
      const controle = controlerCommande(det, group);
      if (controle.lue && !controle.conforme) throw refuser({ reason: 'commande_differente' }, { boutique });
      const montant = [controle.montant, oc.total, oc.data && oc.data.total, oc.data && oc.data.total_price, oc.data && oc.data.grand_total]
        .find((v) => v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)));
      // Options choisies : le détail serveur ne les rend pas, elles servent à
      // retirer du panier l'article payé et pas une autre option.
      const options = group.filter((it) => cleVariante(it.variant)).map((it) => ({ productId: it.productId, option: cleVariante(it.variant), qty: Number(it.qty) || 1 }));
      if (duCompte) await reserver(cartIds, orderId);
      orders.push({ orderId, shopName: boutique, companyId, sousTotal, ...(duCompte ? { category, storeId, duCompte: true } : {}), ...(montant !== undefined ? { montant: Number(montant) } : {}), ...(options.length ? { options } : {}) });
    }
  } catch (erreur) {
    return { orders, erreur };
  }
  return { orders, erreur: null };
}

// État d'une commande d'après son détail serveur.
export function etatCommande(detail) {
  if (estObjet(detail) && detail.status === false && Number(detail.statusCode) === 404) return 'disparue';
  const d = estObjet(detail) && detail.status !== false && estObjet(detail.data) ? detail.data : null;
  if (!d) return 'illisible';
  const brut = texte(d.raw_status || d.status);
  if (d.is_refunded === true || ANNULEES.includes(brut)) return 'annulee';
  if (d.is_paid === true) return 'payee';
  return d.is_paid === false || brut === 'awaiting_payment' ? 'impayee' : 'illisible';
}

const age = (tentative, maintenant) => Math.abs(maintenant() - Number(tentative.le || 0));

// Issue d'un débit déjà tenté : { issue, reponse }. Avec la référence du
// paiement ET une carte (exigée par le serveur avant de lire la référence ; elle
// n'est pas débitée), le serveur relit le paiement chez Stripe et finalise la
// commande, SANS nouveau débit. `issue` :
//  'payee'     : débité, commande finalisée ;
//  'libre'     : rien n'a été débité (ou tout est rendu), nouvel essai permis ;
//  'perdue'    : commande annulée par le serveur, à recréer ;
//  'valider'   : la banque attend toujours la validation de CE paiement ;
//  'sansCarte' : tentative sans carte et aucune carte connue ici ;
//  'doute'     : on ne sait pas, donc aucun débit.
async function issueTentative(ord, { payer, maintenant }, carteConnue) {
  const { intention, secret, carte, cagnotte, abandonnee } = ord.tentative;
  const duree = age(ord.tentative, maintenant);
  const ancienne = duree >= DELAI_CONFIRMATION_MS;
  if (!intention) return { issue: ancienne ? 'libre' : 'doute' };
  const payment_method_id = carte || carteConnue;
  if (!payment_method_id) return { issue: 'sansCarte' };
  let r = null;
  try { r = await payer({ orderId: ord.orderId, paymentMode: 'card', payment_method_id, payment_intent_id: intention, ...cagnotte }); } catch (_) {}
  if (!estObjet(r)) return { issue: 'doute' };
  const data = estObjet(r.data) ? r.data : {};
  const statut = texte(data.status);
  const raison = data.reason || r.reason;
  const message = texte(r.message);
  const rendre = (issue) => ({ issue, reponse: r });
  if (r.status !== false && statut === 'succeeded') return rendre('payee');
  if (r.refund_initiated === true || data.refund_initiated === true || raison === 'order_cancelled') return rendre('perdue');
  if (['requires_payment_method', 'requires_confirmation', 'canceled'].includes(statut)) return rendre('libre');
  // Paiement précédent non abouti ou déjà remboursé par le serveur.
  if (['card_payment_not_completed', 'wallet_covers_all_on_3ds_resume'].includes(raison) || message.includes('already been refunded')) return rendre('libre');
  // Montant différent : le serveur ne rembourse que si la cagnotte a servi. Sinon
  // la carte a été débitée : jamais un deuxième débit.
  if (message.includes('amount mismatch')) return rendre(estObjet(cagnotte) ? 'libre' : 'doute');
  if (statut === 'requires_action') return rendre(ancienne ? 'libre' : (secret || abandonnee) ? 'valider' : 'doute');
  return rendre(duree >= DELAI_PEREMPTION_MS ? 'libre' : 'doute');
}

/**
 * Commandes en attente relues sur le serveur avant de payer ou de recréer quoi
 * que ce soit : { payees: [{ ord, conforme, lignes }], gardees, aRefaire, aAnnuler, doutes: [{ ord, cause }] }.
 * `aAnnuler` : celles de `aRefaire` encore impayées sur le serveur, où elles gardent stock et code promo.
 * `conforme` : la commande porte exactement les articles affichés ; `lignes` :
 * les articles payés, lus sur le serveur. `cause` : 'illisible' (statut inconnu)
 * ou 'confirmation' (débit en suspens). Une commande gardée avec sa `tentative`
 * est revérifiée par debiterCommande avant tout débit.
 * Services : lireDetail, payer, maintenant, et au choix lireCarte() (carte
 * enregistrée, pour une tentative sans carte) et reprendre(ord) (faux : le mode
 * de retrait a changé, la commande ne peut plus être payée telle quelle).
 */
export async function relireEnAttente(orders, articles, services) {
  const bilan = { payees: [], gardees: [], aRefaire: [], aAnnuler: [], doutes: [] };
  const { lireDetail, lireCarte, reprendre, maintenant } = services;
  await (Array.isArray(orders) ? orders : []).filter((o) => o && o.orderId != null).reduce(async (avant, ord) => {
    await avant;
    let det = null;
    try { det = await lireDetail(ord.orderId); } catch (_) {}
    const etat = etatCommande(det);
    const c = controlerCommande(det, articlesDeLaBoutique(articles, ord));
    const payee = () => bilan.payees.push({ ord, conforme: c.conforme, lignes: Array.isArray(det.data.items) ? det.data.items : [] });
    if (etat === 'payee') { payee(); return; }
    if (etat === 'annulee' || (etat === 'disparue' && !ord.tentative)) { bilan.aRefaire.push(ord); return; }
    if (etat !== 'impayee') {
      if (estObjet(det) && ord.tentative && age(ord.tentative, maintenant) >= DELAI_PEREMPTION_MS) bilan.aRefaire.push(ord);
      else bilan.doutes.push({ ord, cause: 'illisible' });
      return;
    }
    const payable = c.conforme && (typeof reprendre !== 'function' || reprendre(ord));
    let suite = ord;
    if (ord.tentative) {
      let carte = null;
      if (ord.tentative.intention && !ord.tentative.carte && typeof lireCarte === 'function') {
        try { carte = await lireCarte(); } catch (_) {}
      }
      const { issue } = await issueTentative(ord, services, carte);
      if (issue === 'payee') { payee(); return; }
      if (issue === 'perdue') { bilan.aRefaire.push(ord); return; }
      // Validation à terminer, ou carte à choisir : la fenêtre de paiement s'en
      // charge, sur la même commande. Panier changé : attente courte, jamais
      // une deuxième commande pendant que ce paiement peut encore aboutir.
      const ouverte = issue === 'valider' || issue === 'sansCarte';
      const recente = age(ord.tentative, maintenant) < DELAI_CONFIRMATION_MS;
      if (issue === 'doute' || (ouverte && !payable && recente)) { bilan.doutes.push({ ord, cause: 'confirmation' }); return; }
      if (issue === 'libre') { const { tentative, ...reste } = ord; suite = reste; }
    }
    if (!c.lue && !Array.isArray(det.data.items)) bilan.doutes.push({ ord, cause: 'illisible' });
    else if (!payable) { bilan.aRefaire.push(ord); bilan.aAnnuler.push(suite); }
    else bilan.gardees.push(c.montant !== null ? { ...suite, montant: c.montant } : suite);
  }, Promise.resolve());
  return bilan;
}

/**
 * Livraison : commandes d'une course dont un paiement a commencé, relues sur le serveur :
 * { payees, mortes, aPayer, doutes: [{ ord, cause }], lignes }. `mortes` : annulées, plus rien à payer.
 * `lignes` : articles lus sur le serveur, par orderId.
 * Mêmes services que relireEnAttente (lireDetail, payer, maintenant, lireCarte).
 */
export async function relireCourse(orders, services) {
  const bilan = { payees: [], mortes: [], aPayer: [], doutes: [], lignes: {} };
  const { lireDetail, lireCarte, maintenant } = services;
  for (const ord of (Array.isArray(orders) ? orders : []).filter((o) => o && o.orderId != null)) {
    let det = null;
    try { det = await lireDetail(ord.orderId); } catch (_) {}
    if (estObjet(det) && estObjet(det.data) && Array.isArray(det.data.items)) bilan.lignes[ord.orderId] = det.data.items.filter(estObjet);
    const etat = etatCommande(det);
    if (etat === 'payee') bilan.payees.push(ord);
    else if (etat === 'annulee' || (etat === 'disparue' && (!ord.tentative || age(ord.tentative, maintenant) >= DELAI_PEREMPTION_MS))) bilan.mortes.push(ord);
    else if (etat !== 'impayee') bilan.doutes.push({ ord, cause: 'illisible' });
    else if (!ord.tentative) bilan.aPayer.push(ord);
    else {
      let carte = null;
      if (ord.tentative.intention && !ord.tentative.carte && typeof lireCarte === 'function') {
        try { carte = await lireCarte(); } catch (_) {}
      }
      const { issue } = await issueTentative(ord, services, carte);
      if (issue === 'payee') bilan.payees.push(ord);
      else if (issue === 'perdue') bilan.mortes.push(ord);
      else if (issue === 'doute') bilan.doutes.push({ ord, cause: 'confirmation' });
      else if (issue === 'libre') { const { tentative, ...reste } = ord; bilan.aPayer.push(reste); }
      else bilan.aPayer.push(ord);
    }
  }
  return bilan;
}

/**
 * Suite à donner à cette course, sans jamais refaire une part payée :
 *  'attendre'  : un débit peut encore aboutir ;
 *  'terminer'  : une part est payée, il reste à payer les autres commandes de la même course ;
 *  'finaliser' : tout ce qui pouvait l'être est payé ;
 *  'solder'    : panier changé depuis, la part payée est inscrite et le reste redevient libre ;
 *  'refaire'   : rien n'a été débité, une nouvelle commande est permise.
 */
export function suiteDeLaCourse({ payees, aPayer, doutes }, entamee, maintenant, panierChange = false) {
  if (doutes.length) return 'attendre';
  const enSuspens = aPayer.some((o) => o.tentative && age(o.tentative, maintenant) < DELAI_CONFIRMATION_MS);
  if (entamee || payees.length) {
    if (!aPayer.length) return 'finaliser';
    if (!panierChange) return 'terminer';
    return enSuspens ? 'attendre' : 'solder';
  }
  return enSuspens ? 'attendre' : 'refaire';
}

/** Articles des commandes non payées d'une course : par les lignes du serveur, sinon par la boutique. */
export function articlesNonPayes(articles, orders, lignes) {
  return (Array.isArray(articles) ? articles : []).filter((it) => orders.some((o) => {
    const lues = (lignes && lignes[o.orderId]) || [];
    return lues.length ? lues.some((l) => String(l.product_id) === String(it.productId)) : articlesDeLaBoutique([it], o).length > 0;
  }));
}

/** Course gardée par une ancienne version, sans ses articles : reconstruite d'après les commandes payées. */
export function courseDepuisServeur({ payees, lignes }, panier = []) {
  const articles = payees.flatMap((o) => (lignes[o.orderId] || []).filter((l) => l.product_id != null).map((l) => ({
    name: String(l.name || ''), shop: o.shopName || '',
    ...panier.find((it) => it && String(it.productId) === String(l.product_id)),
    productId: l.product_id, qty: Number(l.quantity) || 1, price: Number(l.unit_price) || 0,
  })));
  const paye = payees.reduce((s, o) => s + (Number(o.montant) || 0), 0);
  const frais = Math.max(0, paye - articles.reduce((s, it) => s + it.price * it.qty, 0));
  return { articles, frais: Math.round(frais * 100) / 100, creneau: '', remise: 0, jour: '', adresse: '', adresseId: null };
}

// Réponse du paiement qui ne dit pas si la carte a été débitée.
function reponseIncertaine(r) {
  if (!estObjet(r) || !Object.keys(r).length) return true;
  const data = estObjet(r.data) ? r.data : {};
  return Number(r.statusCode) >= 500
    || ['payment_in_progress', 'card_payment_under_review'].includes(data.reason)
    || ['processing', 'requires_capture'].includes(texte(data.status));
}

/**
 * Débite UNE commande : { issue: 'payee' | 'refus' | 'doute', erreur, cause }.
 * `corps` = carte et cagnotte. Services : payer, lireDetail, finaliser(data)
 * (validation bancaire), marquer(ord, tentative | null) (gardé sur l'appareil),
 * maintenant. La tentative est gardée AVANT le débit : app tuée ou réponse
 * perdue, la reprise vérifie le débit au lieu d'en refaire un.
 * `cause` 'confirmation' : un paiement précédent peut encore aboutir.
 */
export async function debiterCommande(ord, { payment_method_id, ...cagnotte }, services) {
  const { payer, lireDetail, finaliser, marquer, maintenant } = services;
  const etatServeur = async () => {
    try { return etatCommande(await lireDetail(ord.orderId)); } catch (_) { return 'illisible'; }
  };
  const apresSilence = async () => ({ issue: (await etatServeur()) === 'payee' ? 'payee' : 'doute' });
  const partCagnotte = Object.keys(cagnotte).length ? { cagnotte } : {};

  // Validation bancaire d'UN paiement, puis finalisation sur le serveur (il ne
  // sait pas seul qu'elle a réussi quand la cagnotte paie une partie).
  const validerBanque = async (suivi, data) => {
    await marquer(ord, suivi);
    const fin = await finaliser(data);
    const erreur = fin.erreur;
    // Validation annulée ou refusée : nouvel essai possible, après avoir vérifié
    // que ce paiement-ci n'a pas abouti malgré tout.
    if (!fin.ok && erreur && (['canceled', 'failed'].includes(texte(erreur.code)) || erreur.declineCode)) {
      await marquer(ord, { ...suivi, abandonnee: true });
      return { issue: 'refus', erreur };
    }
    const { issue, reponse } = await issueTentative({ ...ord, tentative: suivi }, services, payment_method_id);
    if (issue === 'payee') return { issue };
    if (issue === 'perdue' || issue === 'libre') {
      await marquer(ord, null);
      return { issue: 'refus', erreur: erreur || reponse };
    }
    return apresSilence();
  };

  if (ord.tentative) {
    const etat = await etatServeur();
    if (etat === 'payee') return { issue: 'payee' };
    if (etat === 'illisible') return { issue: 'doute' };
    const { issue, reponse } = await issueTentative(ord, services, payment_method_id);
    if (issue === 'payee') return { issue };
    if (issue === 'perdue') {
      await marquer(ord, null);
      return { issue: 'refus', erreur: reponse };
    }
    if (issue === 'valider') {
      // Même carte, même cagnotte : la même validation est rouverte. Sinon rien
      // n'est débité tant que ce paiement peut aboutir (DELAI_CONFIRMATION_MS).
      const { secret, carte, cagnotte: avant, abandonnee, ...reste } = ord.tentative;
      const meme = secret && carte === payment_method_id && JSON.stringify(avant || {}) === JSON.stringify(cagnotte);
      if (!meme) return { issue: 'doute', cause: 'confirmation' };
      return validerBanque({ ...reste, le: maintenant(), carte, secret, ...partCagnotte }, { requires_action: true, client_secret: secret, payment_intent_id: reste.intention });
    }
    if (issue !== 'libre') return { issue: 'doute', cause: 'confirmation' };
  }
  const tentative = { le: maintenant(), carte: payment_method_id, ...partCagnotte };
  await marquer(ord, tentative);
  let r;
  try {
    r = await payer({ orderId: ord.orderId, paymentMode: 'card', payment_method_id, ...cagnotte });
  } catch (erreur) {
    if (erreurReseau(erreur) || Number(erreur && erreur.status) >= 500) return apresSilence();
    await marquer(ord, null);
    return { issue: 'refus', erreur };
  }
  const data = r && estObjet(r.data) ? r.data : {};
  const banque = !!data.client_secret && (data.requires_action || ['requires_action', 'requires_source_action'].includes(data.status));
  if (!banque) {
    if (reponseIncertaine(r)) {
      if (data.payment_intent_id) await marquer(ord, { ...tentative, intention: data.payment_intent_id });
      return apresSilence();
    }
    if (r.status !== false && data.status === 'succeeded') return { issue: 'payee' };
    await marquer(ord, null);
    return { issue: 'refus', erreur: r.status === false ? r : null };
  }
  return validerBanque({
    ...tentative,
    intention: data.payment_intent_id || String(data.client_secret).split('_secret')[0],
    secret: data.client_secret,
  }, data);
}

/** Historique avec la commande en tête, ou null si elle y est déjà (reprise après une app tuée). */
export function inscrireUneFois(historique, commande) {
  const ids = new Set((commande.marketplaceOrderIds || []).map(String));
  const deja = historique.some((h) => h && Array.isArray(h.marketplaceOrderIds) && h.marketplaceOrderIds.some((id) => ids.has(String(id))));
  return deja ? null : [commande, ...historique];
}
