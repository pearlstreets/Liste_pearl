import { apiGet, apiPost, apiJsonWithStatus } from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_CART = 'KEY_CART';
const KEY_ORDER_HISTORY = 'KEY_ORDER_HISTORY';

// Cart is managed locally and synced when placing an order
// This hybrid approach works because the Marketplace backend
// doesn't have dedicated cart endpoints yet

// Get local cart
export async function getCart() {
  const raw = await AsyncStorage.getItem(KEY_CART);
  return raw ? JSON.parse(raw) : [];
}

// Save cart locally
export async function saveCart(cart) {
  await AsyncStorage.setItem(KEY_CART, JSON.stringify(cart));
}

// Add item to cart
export async function addToCart(item) {
  const cart = await getCart();
  const existing = cart.findIndex((c) => c.id === item.id && c.shop === item.shop);
  if (existing >= 0) {
    cart[existing].qty = (cart[existing].qty || 1) + (item.qty || 1);
  } else {
    cart.push({ ...item, qty: item.qty || 1 });
  }
  await saveCart(cart);
  return cart;
}

// Remove item from cart
export async function removeFromCart(itemId, shop) {
  let cart = await getCart();
  cart = cart.filter((c) => !(c.id === itemId && c.shop === shop));
  await saveCart(cart);
  return cart;
}

// Clear cart
export async function clearCart() {
  await AsyncStorage.setItem(KEY_CART, JSON.stringify([]));
}

// Place order - creates order locally and attempts to sync with backend
export async function placeOrder(orderData) {
  const order = {
    id: Date.now(),
    date: new Date().toISOString(),
    ...orderData,
    status: 'confirmed',
  };

  // Save to local order history
  const raw = await AsyncStorage.getItem(KEY_ORDER_HISTORY);
  const orders = raw ? JSON.parse(raw) : [];
  orders.unshift(order);
  await AsyncStorage.setItem(KEY_ORDER_HISTORY, JSON.stringify(orders));

  // ⚠️ NE PAS CÂBLER CE CHEMIN. Cette fonction placeOrder(services) est du code mort :
  // le panier (App.js) utilise son propre placeOrder local. Et l'endpoint ci-dessous
  // (/userprofessional/create-new-orders/) crée une commande ORPHELINE (son serializer
  // n'écrit ni company, ni store, ni user, ni items) → INVISIBLE du dashboard pro (qui
  // filtre is_paid=True + OrderItem→Product de sa company). Pour qu'une commande atteigne
  // réellement le pro : tunnel /users/cart/add/ → /users/order/create/<company>/<cat>/
  // (+ paiement Stripe pour passer is_paid=True). Cf mémoire pearl-list-order-payment.
  try {
    await apiPost('/userprofessional/create-new-orders/', {
      products: orderData.items.map((item) => ({
        product_id: item.id,
        quantity: item.qty,
        price: item.price,
      })),
      delivery_mode: orderData.mode,
      delivery_address: orderData.address,
      total: orderData.total,
    });
  } catch {
    // Backend order endpoint may be commented out - local storage is the fallback
    console.log('Order sync with backend skipped (endpoint may be inactive)');
  }

  // Clear cart after order
  await clearCart();

  return order;
}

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

// Commandes du compte, lues une fois : { commandes, statuts }, ou null si le
// serveur ne répond pas (le repli local reste en place).
export async function getMarketplaceOrdersCompte() {
  try {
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
    return await apiGet('/users/orders-new/');
  } catch (_e) {
    return null;
  }
}
