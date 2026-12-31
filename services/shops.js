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

/** Plages de la semaine (minutes, lundi d'abord) et décalage de l'heure du lieu ; {} si illisible. */
function semaineOuverture(l) {
  const s = l.semaine;
  const decalage = nombre(l.decalage_min);
  if (!Array.isArray(s) || s.length !== 7 || decalage === null) return {};
  const semaine = s.map((jour) =>
    (Array.isArray(jour) ? jour : []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[1] > p[0])
  );
  return semaine.some((j) => j.length) ? { semaine, decalageMin: decalage } : {};
}

/**
 * Horaires et positions de toutes les boutiques : [{ id, isOpenNow, opensAt, closesAt, latitude,
 * longitude, deliveryRadiusKm, minimum_order_amount?, serviceTypes? }], seulement celles qui portent au moins un champ connu. Route
 * publique /users/list-shops-infos/ (aucune donnée privée du pro, mise en cache 5 min côté serveur).
 * Ne lève jamais : [] si le serveur refuse, ne connaît pas la route ou ne répond pas.
 */
export async function getShopsInfos() {
  let data;
  try {
    data = await apiGet('/users/list-shops-infos/');
  } catch {
    return [];
  }
  const lignes = Array.isArray(data) ? data : data && Array.isArray(data.data) ? data.data : [];
  const out = [];
  const vus = new Set();
  lignes.forEach((l) => {
    if (!l || typeof l !== 'object' || l.id === undefined || l.id === null) return;
    if (vus.has(String(l.id))) return;
    const ch = champsOuverture(l, null);
    // Minimum et modes de réception (serveurs récents) : gardés tels quels pour les cartes (lib/modesBoutiques).
    const cartes = l.serviceTypes && typeof l.serviceTypes === 'object' && l.minimum_order_amount !== undefined
      ? { minimum_order_amount: l.minimum_order_amount, serviceTypes: l.serviceTypes } : null;
    if (!cartes && Object.values(ch).every((v) => v === null)) return;
    vus.add(String(l.id));
    out.push({ id: l.id, ...ch, ...semaineOuverture(l), ...cartes });
  });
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
