import AsyncStorage from '@react-native-async-storage/async-storage';
import { CONFIG, APP_HEADERS } from './config';
import { champsVariante } from '../lib/variantes';
import { refreshTokens as refreshSharedTokens, getTokens, fetchWithTimeout } from './api';

// Delivery API - connects to the same backend as Livraison-app
// This allows Liste_Pearl orders to be picked up by delivery drivers
const DELIVERY_BASE =
  CONFIG.DELIVERY_API_URL || CONFIG.API_URL.replace('/api/v1', '') + '/api/v1/delivery';

// Jetons lus par la fonction commune (stockage chiffré, migration, repli).
async function getStoredTokens() {
  return getTokens();
}

function authHeaders(tokens, extra = {}) {
  return {
    'Content-Type': 'application/json',
    ...APP_HEADERS,
    ...(tokens?.access ? { Authorization: `Bearer ${tokens.access}` } : {}),
    ...extra,
  };
}

// Rafraîchit MARKETPLACE_TOKENS par la fonction commune de services/api.js
// (route /token/refresh/, rotation du jeton, un seul rafraîchissement à la fois).
async function refreshTokens(tokens) {
  if (!tokens?.refresh) return null;
  return refreshSharedTokens(tokens.refresh);
}

async function deliveryFetch(endpoint, options = {}) {
  const tokens = await getStoredTokens();
  const url = `${DELIVERY_BASE}${endpoint}`;
  let res = await fetchWithTimeout(url, { ...options, headers: authHeaders(tokens, options.headers || {}) });
  // Sur 401 (access token expiré), on rafraîchit une fois et on rejoue —
  // sinon la synchro commande/statut échouerait en silence (perte d'info).
  if (res.status === 401) {
    const refreshed = await refreshTokens(tokens);
    if (refreshed) {
      res = await fetchWithTimeout(url, { ...options, headers: authHeaders(refreshed, options.headers || {}) });
    }
  }
  if (!res.ok) {
    // Statut + corps joints à l'erreur : un 409 de stock (« Épuisé », « Cet
    // article vient d'être vendu. ») est lu par l'appelant (lib/variantes.js).
    const err = new Error(`Delivery API ${res.status} on ${endpoint}`);
    err.status = res.status;
    try {
      err.body = await res.json();
    } catch {
      err.body = null;
    }
    throw err;
  }
  try {
    return await res.json();
  } catch {
    throw new Error(`Delivery API returned invalid JSON on ${endpoint}`);
  }
}

// Create a delivery order - called when customer places an order in delivery mode
// This creates an assignment that drivers in Livraison-app can see and accept
export async function createDeliveryOrder(orderData) {
  return deliveryFetch('/create-order/', {
    method: 'POST',
    body: JSON.stringify({
      order_id: orderData.id,
      pickup_address:
        (orderData.shops || [])
          .map((s) => (typeof s === 'string' ? s : (s && (s.address || s.name)) || ''))
          .filter(Boolean)
          .join(', ') || '',
      pickup_shop_names: orderData.shops || [],
      delivery_address: orderData.address || '',
      address_id: orderData.addressId || null,
      delivery_info: orderData.deliveryInfo || '',
      customer_name: orderData.customerName || '',
      customer_phone: orderData.customerPhone || '',
      // Coords client (dropoff) si l'adresse a été géolocalisée — le serveur
      // sait aussi les résoudre depuis address_id, ceci n'est qu'un fallback.
      dropoff_lat: orderData.dropoffLat ?? null,
      dropoff_lng: orderData.dropoffLng ?? null,
      items: (orderData.items || []).map((item) => ({
        // product_id/company_id → le serveur valide le vrai prix produit et
        // résout les coords boutique (itinéraire). Le prix ci-dessous n'est
        // plus qu'indicatif : le backend impose le prix catalogue réel.
        product_id: item.productId || item.id || null,
        company_id: item.companyId || item.shopId || null,
        name: item.name || item.title,
        qty: item.qty || 1,
        price: item.price || 0,
        shop: item.shop || '',
        // Option choisie (fiche à plusieurs options) : désigne le stock à
        // décompter. Absente pour un produit simple.
        ...champsVariante(item.variant),
      })),
      total: orderData.total || 0,
      delivery_fee: orderData.deliveryFee || 0,
      // Pourboire livreur choisi au checkout (routé plateforme → livreur).
      tip: orderData.tip || 0,
      delivery_slot: orderData.slot || '',
      delivery_date: orderData.deliveryDate || '',
      mode: orderData.mode || 'delivery',
      // Code promo (revalidé par le serveur) : absent sans code.
      ...(orderData.couponCode ? { coupon_code: orderData.couponCode, coupon_company_id: orderData.couponCompanyId ?? null } : {}),
    }),
  });
}

// Pourboire APRÈS livraison : débite la carte enregistrée et crédite le livreur.
// idempotencyKey (stable par action) → un retry réseau ne double pas le débit.
export async function addDeliveryTip(orderId, amount, idempotencyKey) {
  return deliveryFetch(`/tip/${orderId}/`, {
    method: 'POST',
    body: JSON.stringify({ tip: amount, idempotency_key: idempotencyKey }),
  });
}

// Signaler un problème de livraison (non reçu, article manquant, etc.).
export async function reportDeliveryProblem(orderId, category, message = '') {
  return deliveryFetch(`/complaint/${orderId}/`, {
    method: 'POST',
    body: JSON.stringify({ category, message }),
  });
}

// Track delivery status - customer can see where their order is
export async function trackDelivery(orderId) {
  return deliveryFetch(`/track/${orderId}/`);
}

// Get delivery status for an order. Le champ « itineraire » ([[lat, lng], ...]
// ou null) part tel quel jusqu'à la carte (components/LiveDeliveryMap.js).
export async function getDeliveryStatus(orderId) {
  return deliveryFetch(`/status/${orderId}/`);
}

// Cancel a delivery (customer-side)
export async function cancelDelivery(orderId, reason = '') {
  return deliveryFetch(`/customer-cancel/${orderId}/`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
}

// Rate a delivery driver
export async function rateDelivery(orderId, rating, comment = '') {
  return deliveryFetch(`/rate/${orderId}/`, {
    method: 'POST',
    body: JSON.stringify({ rating, comment }),
  });
}

// Get estimated delivery time for an address
// `extra` (facultatif) : pickup_lat/pickup_lng de la boutique, address_id ou
// dropoff_lat/dropoff_lng du client, pour la vraie distance et les vrais frais.
export async function getDeliveryEstimate(address, shopNames = [], extra = {}) {
  return deliveryFetch('/estimate/', {
    method: 'POST',
    body: JSON.stringify({ ...(extra || {}), address, shops: shopNames }),
  });
}

// Get available delivery slots
// `companyId` (facultatif) : créneaux selon les horaires, congés et temps de
// préparation de cette boutique.
export async function getDeliverySlots(date, companyId = null) {
  const boutique =
    companyId !== null && companyId !== undefined
      ? `&company_id=${encodeURIComponent(String(companyId))}`
      : '';
  return deliveryFetch(`/slots/?date=${encodeURIComponent(String(date))}${boutique}`);
}

// === Particulier delivery mode (casual driver) ===
const KEY_DRIVER_MODE = 'PEARL_DRIVER_MODE';
const KEY_DRIVER_EARNINGS = 'PEARL_DRIVER_EARNINGS';
const KEY_DRIVER_COUNTRY = 'PEARL_DRIVER_COUNTRY';

// Earnings limits per country
export const COUNTRY_LIMITS = {
  FR: {
    limit: 3000,
    label: 'France',
    flag: '🇫🇷',
    status: 'ok',
    taxInfo: 'Régime micro-BIC : abattement 50% sur revenus imposables',
    beyondMsg: 'Au-delà de 3 000 € : compte bloqué, statut auto-entrepreneur requis',
  },
  BE: {
    limit: 7700,
    label: 'Belgique',
    flag: '🇧🇪',
    status: 'ok',
    taxInfo: 'Économie collaborative : taux fixe 10,7% prélevé par la plateforme',
    beyondMsg: "Au-delà de 7 700 € : statut d'indépendant requis",
  },
  DE: {
    limit: 0,
    label: 'Allemagne',
    flag: '🇩🇪',
    status: 'gray',
    taxInfo: 'Pas de cadre spécifique. Revenus à déclarer en "revenus divers".',
    beyondMsg: 'Service non disponible : cadre légal non défini',
  },
  IT: {
    limit: 0,
    label: 'Italie',
    flag: '🇮🇹',
    status: 'gray',
    taxInfo: 'Pas de cadre spécifique. Revenus à déclarer.',
    beyondMsg: 'Service non disponible : cadre légal non défini',
  },
  PT: {
    limit: 0,
    label: 'Portugal',
    flag: '🇵🇹',
    status: 'gray',
    taxInfo: 'Pas de cadre spécifique. Revenus à déclarer.',
    beyondMsg: 'Service non disponible : cadre légal non défini',
  },
  NL: {
    limit: 0,
    label: 'Pays-Bas',
    flag: '🇳🇱',
    status: 'strict',
    taxInfo: 'Tendance forte à requalifier en salarié. Risque juridique élevé.',
    beyondMsg: 'Service non disponible : risque de requalification en salarié',
  },
  ES: {
    limit: 0,
    label: 'Espagne',
    flag: '🇪🇸',
    status: 'blocked',
    taxInfo: 'Loi 2021 : statut salarié obligatoire pour la livraison.',
    beyondMsg: 'Service interdit : statut salarié obligatoire (Loi Rider 2021)',
  },
  GB: {
    limit: 1000,
    label: 'Royaume-Uni',
    flag: '🇬🇧',
    status: 'ok',
    currency: '£',
    taxInfo:
      'Trading Allowance : sous 1 000 £/an, rien à déclarer. Au-delà, enregistrement self-employed obligatoire auprès de HMRC.',
    beyondMsg: 'Au-delà de 1 000 £ : enregistrement self-employed + déclaration HMRC obligatoire',
  },
  CH: {
    limit: 0,
    label: 'Suisse',
    flag: '🇨🇭',
    status: 'blocked',
    taxInfo:
      'Depuis mars 2023, les livreurs sont considérés comme salariés en Suisse (gig economy).',
    beyondMsg: 'Service non disponible : statut salarié obligatoire en Suisse',
  },
};

export function getCountryLimit(countryCode) {
  return COUNTRY_LIMITS[countryCode] || COUNTRY_LIMITS['FR'];
}

// Set driver country
export async function setDriverCountry(code) {
  await AsyncStorage.setItem(KEY_DRIVER_COUNTRY, code);
}

// Get driver country
export async function getDriverCountry() {
  const raw = await AsyncStorage.getItem(KEY_DRIVER_COUNTRY);
  return raw || 'FR';
}

// Enable/disable casual driver mode for a regular user
export async function toggleDriverMode(enabled, countryCode) {
  await AsyncStorage.setItem(KEY_DRIVER_MODE, JSON.stringify(enabled));
  if (countryCode) await setDriverCountry(countryCode);
  try {
    await deliveryFetch('/toggle-casual-driver/', {
      method: 'POST',
      body: JSON.stringify({ is_casual_driver: enabled, country: countryCode || 'FR' }),
    });
  } catch {}
  return enabled;
}

// Check if casual driver mode is active
export async function isDriverMode() {
  const raw = await AsyncStorage.getItem(KEY_DRIVER_MODE);
  return raw ? JSON.parse(raw) : false;
}

// Get casual driver earnings for current year
export async function getDriverEarnings() {
  const country = await getDriverCountry();
  const limit = getCountryLimit(country).limit;
  try {
    const data = await deliveryFetch('/casual-earnings/');
    if (data && data.total_year !== undefined) {
      const enriched = {
        ...data,
        limit,
        remaining: Math.max(0, limit - (data.total_year || 0)),
        country,
      };
      await AsyncStorage.setItem(KEY_DRIVER_EARNINGS, JSON.stringify(enriched));
      return enriched;
    }
  } catch {}
  const raw = await AsyncStorage.getItem(KEY_DRIVER_EARNINGS);
  return raw ? JSON.parse(raw) : { total_year: 0, remaining: limit, limit, country };
}

// Check if user can still deliver (under country threshold)
export async function canDeliver() {
  const earnings = await getDriverEarnings();
  return (earnings.total_year || 0) < earnings.limit;
}

// NB : les wrappers côté-livreur (available/accept/status-PATCH) ont été retirés.
// Un client pearl-list (token Users) est rejeté par les endpoints driver
// (IsDeliveryDriver → 403), /accept/{id}/ n'existe pas, et PATCH /status/{id}/
// entrait en collision avec la route client GET status/{id}/. Le mode livreur
// occasionnel se pilote via toggleDriverMode + getDriverEarnings uniquement.

// Delivery status constants (matching Livraison-app flow)
export const DELIVERY_STATUS = {
  PENDING: 'pending', // Order placed, waiting for driver
  ACCEPTED: 'accepted', // Driver accepted the delivery
  PICKUP: 'pickup', // Driver at shop, picking up
  EN_ROUTE: 'en_route', // Driver on the way to customer
  ARRIVED: 'arrived', // Driver arrived at delivery location
  DELIVERED: 'delivered', // Order delivered successfully
  CANCELLED: 'cancelled', // Delivery cancelled
};

// Map delivery status to user-friendly info
export function getDeliveryStatusInfo(status, t) {
  const statusMap = {
    [DELIVERY_STATUS.PENDING]: {
      step: 0,
      label: t ? t('orderStatus.confirmed') : 'Confirmed',
      color: '#059669',
      icon: 'checkmark-circle',
    },
    [DELIVERY_STATUS.ACCEPTED]: {
      step: 1,
      label: t ? t('orderStatus.driverAssigned') : 'Driver assigned',
      color: '#F59E0B',
      icon: 'person',
    },
    [DELIVERY_STATUS.PICKUP]: {
      step: 2,
      label: t ? t('orderStatus.preparing') : 'Preparing',
      color: '#F59E0B',
      icon: 'storefront',
    },
    [DELIVERY_STATUS.EN_ROUTE]: {
      step: 3,
      label: t ? t('orderStatus.onTheWay') : 'On the way',
      color: '#F97316',
      icon: 'bicycle',
    },
    [DELIVERY_STATUS.ARRIVED]: {
      step: 4,
      label: t ? t('orderStatus.almostThere') : 'Almost there',
      color: '#8B5CF6',
      icon: 'location',
    },
    [DELIVERY_STATUS.DELIVERED]: {
      step: 5,
      label: t ? t('orderStatus.delivered') : 'Delivered',
      color: '#059669',
      icon: 'checkmark-done',
    },
    [DELIVERY_STATUS.CANCELLED]: {
      step: -1,
      label: t ? t('orderStatus.cancelled') : 'Cancelled',
      color: '#EF4444',
      icon: 'close-circle',
    },
  };
  return statusMap[status] || statusMap[DELIVERY_STATUS.PENDING];
}
