// Codes promo des commandes Marketplace (mêmes routes qu'AppUser et le site).
// Le code validé est envoyé à order/create (`coupon_code`), qui le revalide :
// la remise affichée ici reste indicative.
import { apiGet, apiPost } from './api';

// Codes que l'utilisateur peut essayer dans cette boutique.
export async function getAvailableCouponsApi(companyId) {
  const res = await apiGet(`/users/coupons/available/${encodeURIComponent(String(companyId))}/`);
  if (Array.isArray(res)) return res;
  return res && Array.isArray(res.data) ? res.data : [];
}

// Vérifie un code pour un panier : { status, message, data: { valid,
// discount_amount, final_total, couponCode } }.
export function validateCouponApi({ couponCode, companyId, subtotal, quantity }) {
  return apiPost('/users/coupons/validate/', {
    couponCode,
    company_id: companyId,
    subtotal,
    quantity,
  });
}
