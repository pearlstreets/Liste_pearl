// Tunnel du retrait : création d'une commande par boutique, reprise des
// commandes en attente, débit de la carte. Services injectés (testables sans
// écran ni réseau). Règle unique : dans le doute, ni nouvelle commande ni
// nouveau débit.
import { regrouperArticles, corpsAjout, corpsCommande, controlerAjout, controlerCommande, articlesDeLaBoutique } from './commandeRetrait';
import { erreurReseau } from '../screens/cart/parcours/logique';

// Débit tenté sans réponse ni référence de paiement : temps laissé à la banque
// et au serveur pour marquer la commande payée avant d'autoriser un autre débit.
export const DELAI_CONFIRMATION_MS = 10 * 60 * 1000;

const ANNULEES = ['cancelled', 'canceled', 'refunded', 'rejected', 'declined'];
const estObjet = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const texte = (v) => String(v || '').trim().toLowerCase();
const refuser = (refus, ctx) => Object.assign(new Error(refus.reason || 'refus'), { refus, ctx });

/**
 * Crée une commande par boutique. `groupes` = [{ articles, categoryId,
 * sousTotal, corps }]. Services : ajouter(corps), preparer(companyId),
 * creer(companyId, categoryId, corps), lireDetail(orderId).
 * Rend { orders, erreur } : les commandes créées avant l'échec sont gardées ;
 * `erreur` porte { refus, ctx } quand le serveur a donné sa raison.
 */
export async function creerCommandes({ groupes, cle = 2 }, { ajouter, preparer, creer, lireDetail }) {
  const orders = [];
  try {
    for (const { articles, categoryId, sousTotal, corps } of groupes) {
      const group = regrouperArticles(articles);
      const companyId = group[0].companyId;
      const boutique = group[0].shop || '';
      const cartIds = [];
      for (const it of group) {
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
      await preparer(companyId);
      const oc = await creer(companyId, categoryId, corpsCommande(cartIds, corps, cle));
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
      orders.push({ orderId, shopName: boutique, companyId, sousTotal, ...(montant !== undefined ? { montant: Number(montant) } : {}) });
    }
  } catch (erreur) {
    return { orders, erreur };
  }
  return { orders, erreur: null };
}

// État d'une commande d'après son détail serveur.
function etatCommande(detail) {
  if (estObjet(detail) && detail.status === false && Number(detail.statusCode) === 404) return 'disparue';
  const d = estObjet(detail) && detail.status !== false && estObjet(detail.data) ? detail.data : null;
  if (!d) return 'illisible';
  const brut = texte(d.raw_status || d.status);
  if (d.is_refunded === true || ANNULEES.includes(brut)) return 'annulee';
  if (d.is_paid === true) return 'payee';
  return d.is_paid === false || brut === 'awaiting_payment' ? 'impayee' : 'illisible';
}

// Issue d'un débit déjà tenté : 'payee', 'libre' (rien n'a été débité, un nouvel
// essai est permis) ou 'doute'. Avec la référence du paiement, le serveur la
// relit chez Stripe et finalise la commande, SANS nouveau débit.
async function issueTentative(ord, { payer, maintenant }) {
  const { le, intention, cagnotte, abandonnee } = ord.tentative;
  const ancienne = Math.abs(maintenant() - Number(le || 0)) >= DELAI_CONFIRMATION_MS;
  if (!intention) return ancienne ? 'libre' : 'doute';
  let r = null;
  try { r = await payer({ orderId: ord.orderId, paymentMode: 'card', payment_intent_id: intention, ...cagnotte }); } catch (_) {}
  const data = r && estObjet(r.data) ? r.data : {};
  const statut = texte(data.status);
  if (r && r.status !== false && statut === 'succeeded') return 'payee';
  if (['requires_payment_method', 'requires_confirmation', 'canceled'].includes(statut)) return 'libre';
  if (statut === 'requires_action' && (abandonnee || ancienne)) return 'libre';
  // Paiement précédent non abouti ou déjà remboursé par le serveur.
  if (['card_payment_not_completed', 'wallet_covers_all_on_3ds_resume'].includes(data.reason)) return 'libre';
  return 'doute';
}

/**
 * Commandes en attente relues sur le serveur avant de payer ou de recréer quoi
 * que ce soit : { payees: [{ ord, conforme }], gardees, aRefaire, doutes: [{ ord, cause }] }.
 * `conforme` : la commande porte exactement les articles affichés.
 * `cause` : 'illisible' (statut inconnu) ou 'confirmation' (débit en suspens).
 */
export async function relireEnAttente(orders, articles, services) {
  const bilan = { payees: [], gardees: [], aRefaire: [], doutes: [] };
  await (Array.isArray(orders) ? orders : []).filter((o) => o && o.orderId != null).reduce(async (avant, ord) => {
    await avant;
    let det = null;
    try { det = await services.lireDetail(ord.orderId); } catch (_) {}
    const etat = etatCommande(det);
    const c = controlerCommande(det, articlesDeLaBoutique(articles, ord));
    if (etat === 'payee') { bilan.payees.push({ ord, conforme: c.conforme }); return; }
    if (etat === 'annulee' || (etat === 'disparue' && !ord.tentative)) { bilan.aRefaire.push(ord); return; }
    if (etat !== 'impayee') { bilan.doutes.push({ ord, cause: 'illisible' }); return; }
    if (ord.tentative) {
      const issue = await issueTentative(ord, services);
      if (issue === 'payee') { bilan.payees.push({ ord, conforme: c.conforme }); return; }
      if (issue === 'doute') { bilan.doutes.push({ ord, cause: 'confirmation' }); return; }
    }
    if (!c.lue && !Array.isArray(det.data.items)) bilan.doutes.push({ ord, cause: 'illisible' });
    else if (!c.conforme) bilan.aRefaire.push(ord);
    else bilan.gardees.push(c.montant !== null ? { ...ord, montant: c.montant } : ord);
  }, Promise.resolve());
  return bilan;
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
 * Débite UNE commande : { issue: 'payee' | 'refus' | 'doute', erreur }.
 * `corps` = carte et cagnotte. Services : payer, lireDetail, finaliser(data)
 * (validation bancaire), marquer(ord, tentative | null) (gardé sur l'appareil),
 * maintenant. La tentative est gardée AVANT le débit : app tuée ou réponse
 * perdue, la reprise vérifie le débit au lieu d'en refaire un.
 */
export async function debiterCommande(ord, { payment_method_id, ...cagnotte }, services) {
  const { payer, lireDetail, finaliser, marquer, maintenant } = services;
  const etatServeur = async () => {
    try { return etatCommande(await lireDetail(ord.orderId)); } catch (_) { return 'illisible'; }
  };
  const apresSilence = async () => ({ issue: (await etatServeur()) === 'payee' ? 'payee' : 'doute' });
  if (ord.tentative) {
    const etat = await etatServeur();
    if (etat === 'payee') return { issue: 'payee' };
    if (etat === 'illisible') return { issue: 'doute' };
    const issue = await issueTentative(ord, services);
    if (issue !== 'libre') return { issue };
  }
  const tentative = { le: maintenant(), ...(Object.keys(cagnotte).length ? { cagnotte } : {}) };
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
    if (reponseIncertaine(r)) return apresSilence();
    if (r.status !== false && data.status === 'succeeded') return { issue: 'payee' };
    await marquer(ord, null);
    return { issue: 'refus', erreur: r.status === false ? r : null };
  }
  const suivi = { ...tentative, intention: data.payment_intent_id || String(data.client_secret).split('_secret')[0] };
  await marquer(ord, suivi);
  const fin = await finaliser(data);
  if (fin.ok) return { issue: 'payee' };
  const erreur = fin.erreur;
  // Validation annulée ou refusée : nouvel essai possible, après avoir vérifié
  // que ce paiement-ci n'a pas abouti malgré tout.
  if (erreur && (['canceled', 'failed'].includes(texte(erreur.code)) || erreur.declineCode)) {
    await marquer(ord, { ...suivi, abandonnee: true });
    return { issue: 'refus', erreur };
  }
  return { issue: 'doute' };
}

/** Historique avec la commande en tête, ou null si elle y est déjà (reprise après une app tuée). */
export function inscrireUneFois(historique, commande) {
  const ids = new Set((commande.marketplaceOrderIds || []).map(String));
  const deja = historique.some((h) => h && Array.isArray(h.marketplaceOrderIds) && h.marketplaceOrderIds.some((id) => ids.has(String(id))));
  return deja ? null : [commande, ...historique];
}
