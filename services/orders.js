import { apiGet, apiPost, apiJsonWithStatus, getTokens } from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_ORDER_HISTORY = 'KEY_ORDER_HISTORY';

// Get order history
export async function getOrders() {
  const raw = await AsyncStorage.getItem(KEY_ORDER_HISTORY);
  return raw ? JSON.parse(raw) : [];
}

// Commandes de la réponse de /users/orders-new/ : { orders: [...] } (forme
// réelle), ou ses anciennes formes (tableau, { data }, { results }, entrées
// groupées { orders: [...] }). Illisible : [].
export function listeCommandesServeur(data) {
  const racine =
    data && typeof data === 'object' && !Array.isArray(data)
      ? data.orders || data.data || data.results || null
      : data;
  const out = [];
  (Array.isArray(racine) ? racine : []).forEach((e) => {
    if (e && Array.isArray(e.orders)) out.push(...e.orders.filter(Boolean));
    else if (e && e.order_id != null) out.push(e);
  });
  return out;
}

// Lit les VRAIES commandes Marketplace de l'user (statut réel, dont remboursement)
// depuis /users/orders-new/. Retourne une map order_id(STRING) -> {status,
// is_refunded, is_partially_refunded, status_text, refunded_amount}. Sert à refléter
// dans pearl-list le vrai cycle de vie pro (remboursé / annulé / prête / terminée),
// au lieu du statut simulé local. Tolérant : {} si indispo (garde le repli local).
export async function getMarketplaceOrderStatuses() {
  try {
    return statutsDepuisCommandes(listeCommandesServeur(await apiGet('/users/orders-new/')));
  } catch (e) {
    return {};
  }
}

export function statutsDepuisCommandes(list) {
  const map = {};
  (Array.isArray(list) ? list : []).forEach((o) => {
    const oid = o && o.order_id != null ? String(o.order_id) : null;
    if (!oid) return;
    map[oid] = {
      status: String(o.status || o.raw_status || '').toLowerCase(),
      status_text: o.status_text || '',
      is_refunded: !!o.is_refunded,
      is_partially_refunded: !!o.is_partially_refunded,
      refunded_amount: Number(o.refunded_amount || 0),
    };
  });
  return map;
}

// Visiteur sans compte : le serveur refuserait la lecture, inutile de la demander.
async function sansCompte() {
  return typeof getTokens === 'function' && !(await getTokens())?.access;
}

// Commandes du compte, lues une fois : { commandes, statuts }, ou null si le
// serveur ne répond pas (le repli local reste en place).
export async function getMarketplaceOrdersCompte() {
  try {
    if (await sansCompte()) return null;
    const commandes = listeCommandesServeur(await apiGet('/users/orders-new/'));
    return { commandes, statuts: statutsDepuisCommandes(commandes) };
  } catch (_e) {
    return null;
  }
}

// Détail serveur d'une commande par sa référence (ex. I6TLE3SJ4P) : porte
// `internal_id` (pk attendu par drive-arrive) et `drive` ({ ..., arrive_le }).
export function getDetailCommandeServeur(orderId) {
  return apiGet(`/users/orders/fulfilled/${encodeURIComponent(orderId)}/`);
}

// Annulation par le client (retrait / drive), par référence ou pk. HTTP 200 même
// en refus : { status: false, reason } (lu par lib/annulationRetrait.js).
export function annulerCommandeRetrait(orderId) {
  return apiPost(`/users/orders/cancel/${encodeURIComponent(orderId)}/`, {});
}

// Ce que le client récupérerait en annulant maintenant (lecture seule).
export function apercuAnnulation(orderId) {
  return apiGet(`/users/cancellation-preview/order/${encodeURIComponent(orderId)}/`);
}

// Drive : « Je suis arrivé ». orderId = identifiant INTERNE (pk numérique),
// lu par getDetailCommandeServeur. Idempotent côté serveur. Rend { ok, status, data }.
export function driveArrive(orderId) {
  return apiJsonWithStatus('POST', `/users/orders/${encodeURIComponent(orderId)}/drive-arrive/`, {});
}

// Get order by ID
export async function getOrder(orderId) {
  const orders = await getOrders();
  return orders.find((o) => o.id === orderId);
}

// Réponse brute de /users/orders-new/ (commandes réelles du compte, avec leurs
// produits) : sert aux produits habituels de l'écran Rayons. null si indispo.
export async function getMarketplaceOrdersBrut() {
  try {
    if (await sansCompte()) return null;
    return await apiGet('/users/orders-new/');
  } catch (_e) {
    return null;
  }
}
