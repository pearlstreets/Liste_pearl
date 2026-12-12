import { apiGet } from './api';
import { sansMotRepete } from '../lib/adresse';

// Get company/shop details
export async function getShopDetails(companyId) {
  return apiGet(`/users/company/${companyId}/details`);
}

// Get all professional users (vendors/shops)
export async function getAllShops() {
  const data = await apiGet('/admin/all-prousers-list/');
  const users = Array.isArray(data) ? data : data.results || data.data || [];

  // Map professional users to shop-like objects compatible with Liste_Pearl
  return users
    .filter((u) => u.company || u.companyDetails)
    .map((u) => {
      const company = u.company || u.companyDetails || {};
      return {
        id: company.id || u.id,
        name: company.companyName || company.name || u.userName || 'Shop',
        address: sansMotRepete(company.address || ''),
        city: company.city || '',
        phone: u.phone || '',
        email: u.email || '',
        image: company.coverPhoto || company.logo || null,
        rating: company.average_rating || 0,
        totalRatings: company.total_ratings || 0,
        isVerified: u.is_verified || false,
        categories: u.categories || [],
        distance: null, // Can be calculated from coordinates
        travelTime: null,
        deliveryFee: company.deliveryFee || 3.99,
        lat: company.lat || null,
        lng: company.lng || null,
        ...champsOuverture(u, company),
      };
    });
}

// ── Horaires, position et rayon de livraison (contrat 12/12) ────────────────────
// is_open_now, opens_at, closes_at, latitude, longitude, delivery_radius_km : posés sur la
// boutique par les serveurs récents (sur le pro ou sur sa société). Absents ou illisibles :
// null, l'écran n'affiche alors rien.
const HEURE = /^([01]?\d|2[0-3]):[0-5]\d$/;
const nombre = (v) => {
  if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Champs d'ouverture et de position d'une boutique (pro `u`, société `company`), null quand inconnus. */
export function champsOuverture(u, company) {
  const a = u && typeof u === 'object' ? u : {};
  const c = company && typeof company === 'object' ? company : {};
  const lire = (k) => (a[k] !== undefined && a[k] !== null ? a[k] : c[k]);
  const ouvert = lire('is_open_now');
  const heure = (v) => (typeof v === 'string' && HEURE.test(v.trim()) ? v.trim() : null);
  const lat = nombre(lire('latitude'));
  const lng = nombre(lire('longitude'));
  const posOk = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
  const rayon = nombre(lire('delivery_radius_km'));
  return {
    isOpenNow: typeof ouvert === 'boolean' ? ouvert : null,
    opensAt: heure(lire('opens_at')),
    closesAt: heure(lire('closes_at')),
    latitude: posOk ? lat : null,
    longitude: posOk ? lng : null,
    deliveryRadiusKm: rayon !== null && rayon > 0 ? rayon : null,
  };
}

/**
 * Horaires et positions de toutes les boutiques : [{ id, isOpenNow, opensAt, closesAt, latitude,
 * longitude, deliveryRadiusKm }], seulement celles qui portent au moins un champ connu. Pages de
 * 100 lues jusqu'à la fin (20 au plus). Ne lève jamais : [] si le serveur refuse ou ne répond pas.
 */
export async function getShopsInfos({ maxPages = 20 } = {}) {
  const out = [];
  const vus = new Set();
  for (let page = 1; page <= maxPages; page += 1) {
    let data;
    try {
      data = await apiGet(`/admin/all-prousers-list/?page=${page}&page_size=100`);
    } catch {
      break;
    }
    const users = Array.isArray(data) ? data : (data && (data.results || data.data)) || [];
    if (!Array.isArray(users) || !users.length) break;
    users.forEach((u) => {
      if (!u || typeof u !== 'object') return;
      const company = u.company || u.companyDetails;
      if (!company) return;
      const id = company.id || u.id;
      if (id === undefined || id === null || vus.has(String(id))) return;
      const ch = champsOuverture(u, company);
      if (Object.values(ch).every((v) => v === null)) return;
      vus.add(String(id));
      out.push({ id, ...ch });
    });
    // Réponse non paginée (tableau) ou dernière page : arrêt.
    if (Array.isArray(data) || !data || !data.next) break;
  }
  return out;
}

// Get shop media (photos, reels)
export async function getShopMedia(companyId) {
  return apiGet(`/users/company/${companyId}/media/`);
}

// Get shop events
export async function getShopEvents(companyId) {
  return apiGet(`/users/company/${companyId}/event/`);
}

// Get shop reviews
export async function getShopReviews(companyId) {
  return apiGet(`/userprofessional/company/${companyId}/`);
}

// Submit feedback for a shop
export async function submitShopFeedback(companyId, feedback) {
  const { apiPost } = require('./api');
  return apiPost(`/users/company/${companyId}/feedback/`, feedback);
}

// Get home tab data (featured shops, etc.)
export async function getHomeData() {
  return apiGet('/users/home-tab/');
}
