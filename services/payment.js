// Tunnel commande RÉELLE Marketplace : cart/add → order/create → paiement.
// Une commande payée (is_paid=True) devient visible dans le dashboard du PRO.
// Endpoints IDENTIQUES à ceux d'AppUser (flux prod éprouvé). BASE_URL inclut déjà
// /api/v1, donc les chemins commencent à /users et /payment.
import { apiGet, apiPost, apiPut, apiDeleteWithStatus, apiJsonWithStatus, auChangementDeSession } from './api';

// Message du serveur s'il y en a un, sinon vide (l'écran met le sien).
const texteErreur = (d) => {
  const m = d && (d.message || d.error || d.detail);
  return typeof m === 'string' ? m : '';
};

// ===== Cartes enregistrées (UserSaveCard) — mêmes endpoints qu'AppUser =====
// Une carte = { id, stripe_payment_method_id, brand, last4, exp_month, exp_year }.

// Dernière liste lue, en mémoire seulement (jamais sur le disque) : la feuille de paiement s'affiche
// sans attendre. `generation` : une réponse partie avant un oubli ne réécrit rien.
let cartesConnues = null;
let generation = 0;
function oublierCartes() {
  generation += 1;
  cartesConnues = null;
}
if (typeof auChangementDeSession === 'function') auChangementDeSession(oublierCartes);

/** Cartes déjà lues pour ce compte, ou null. Synchrone, aucun appel réseau. */
export const peekSavedCards = () => cartesConnues;

// Liste les cartes enregistrées du user (pur appel API, marche même en Expo Go).
// Toujours une lecture réseau ; une réponse réussie est gardée pour peekSavedCards.
export async function getSavedCardsApi() {
  const depart = generation;
  const cartes = await lireCartes();
  if (depart === generation) cartesConnues = cartes;
  return cartes;
}

async function lireCartes() {
  const data = await apiGet('/payment/user/saved-cards/');
  if (Array.isArray(data)) return data;
  // Refus du serveur : jamais pris pour « aucune carte ».
  if (data && (data.success === false || data.status === false || data.error || data.detail))
    throw new Error(texteErreur(data));
  if (data && Array.isArray(data.data)) return data.data;
  if (data && Array.isArray(data.results)) return data.results;
  if (data && Array.isArray(data.cards)) return data.cards;
  return [];
}

// Enregistre une carte tokenisée (PaymentMethod) pour réutilisation. Idempotent
// côté serveur sur (user, stripe_payment_method_id).
export async function saveCardApi(stripePaymentMethodId) {
  try {
    return await apiPost('/payment/user/save-card/', { stripe_payment_method_id: stripePaymentMethodId });
  } finally {
    oublierCartes();
  }
}

// Supprime une carte enregistrée (détache de Stripe + retire la ligne).
export async function deleteSavedCardApi(cardId) {
  oublierCartes();
  try {
    const r = await apiDeleteWithStatus(`/payment/user/saved-cards/${cardId}/`);
    if (!r.ok) throw new Error(texteErreur(r.data));
    return r.data;
  } finally {
    oublierCartes();
  }
}

// 1) Ajoute un produit au panier serveur du user.
//    order_type_key = INT (mapping cart/add) : 3=Delivery, 2=Click and Collect.
export function addToCartApi(body) {
  return apiPost('/users/cart/add/', body);
}

// Panier du compte, commun à Pearl Streets (site et app) : groupes par boutique, catégorie et mode.
export function getMyCartsApi() {
  return apiGet('/users/cart/my-carts/');
}

// Panier d'une boutique (société, catégorie) : porte le véhicule drive déjà enregistré (`drive`, sinon null).
export function getCompanyCartApi(companyId, categoryId) {
  return apiGet(`/users/cart/company/${companyId}/?category_id=${encodeURIComponent(categoryId)}`);
}

// 2) (Delivery) fige order_type + adresse avant le checkout.
//    orderType = CLÉ STRING d'URL (ORDER_TYPE_MAP) : '3'=Delivery, '2'=Click and Collect.
//    (Attention : mapping distinct de cart/add.)
export function updateCartMetaApi(companyId, orderType, body) {
  return apiPut(`/users/cart/update-meta/${companyId}/${orderType}/`, body);
}

// Variante qui garde le statut HTTP : le drive peut être refusé en 400
// (`drive_indisponible`) quand la boutique ne le propose pas. Rend { ok, status, data }.
export function updateCartMetaAvecStatut(companyId, orderType, body) {
  return apiJsonWithStatus('PUT', `/users/cart/update-meta/${companyId}/${orderType}/`, body);
}

// 3) Crée la commande depuis le panier. SANS card_id → defer_payment :
//    is_paid=False / orderStatus='awaiting_payment'. Réponse: { order_id: <string> }.
export function createOrderApi(companyId, categoryId, body = {}) {
  return apiPost(`/users/order/create/${companyId}/${categoryId}/`, body);
}

// 4a) S'assure que le Stripe Customer du user existe (à appeler avant de payer).
export function createStripeCustomerApi() {
  return apiPost('/payment/user/order/create-stripe-customer/', {});
}

// 4b) Paie une commande existante via Connect (charge_customer_for_vendor) :
//     body { orderId, paymentMode:'card', payment_method_id }. Passe is_paid=True
//     → la commande atteint le PRO. Renvoie 402/requires_action pour le 3DS.
//     Délai long (40 s) : Stripe + 3DS peuvent dépasser le délai habituel, et couper
//     trop tôt ferait croire à un échec alors que le serveur a peut-être débité.
export const DELAI_PAIEMENT_MS = 40000;
export function payOrderApi(body) {
  return apiPost('/payment/user/order/payment/', body, { timeoutMs: DELAI_PAIEMENT_MS });
}
