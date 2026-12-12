// Contrat des codes promo (services/coupons.js) : routes et corps envoyés, réponses rendues.
jest.mock('../services/api', () => ({ apiGet: jest.fn(), apiPost: jest.fn() }));

const api = require('../services/api');
const { getAvailableCouponsApi, validateCouponApi } = require('../services/coupons');

beforeEach(() => jest.clearAllMocks());

describe('services/coupons', () => {
  it('coupon valide : envoie le panier et rend la remise du serveur', async () => {
    const reponse = {
      status: true,
      data: { valid: true, discount_amount: 5, final_total: 20, couponCode: 'NOEL' },
    };
    api.apiPost.mockResolvedValueOnce(reponse);
    const res = await validateCouponApi({
      couponCode: 'NOEL',
      companyId: 12,
      subtotal: 25,
      quantity: 3,
    });
    expect(api.apiPost).toHaveBeenCalledWith('/users/coupons/validate/', {
      couponCode: 'NOEL',
      company_id: 12,
      subtotal: 25,
      quantity: 3,
    });
    expect(res.data.valid).toBe(true);
    expect(res.data.final_total).toBe(20);
  });

  it('coupon invalide : la réponse de refus est rendue telle quelle', async () => {
    const refus = { status: false, message: 'Code expiré', data: { valid: false } };
    api.apiPost.mockResolvedValueOnce(refus);
    const res = await validateCouponApi({
      couponCode: 'VIEUX',
      companyId: 12,
      subtotal: 25,
      quantity: 1,
    });
    expect(res).toBe(refus);
    expect(res.data.valid).toBe(false);
  });

  it('erreur réseau à la validation : l’erreur remonte', async () => {
    api.apiPost.mockRejectedValueOnce(new Error('timeout'));
    await expect(
      validateCouponApi({ couponCode: 'X', companyId: 1, subtotal: 1, quantity: 1 })
    ).rejects.toThrow('timeout');
  });

  it('liste des codes : encode l’identifiant de boutique et accepte tableau ou { data }', async () => {
    api.apiGet.mockResolvedValueOnce([{ code: 'A' }]);
    await expect(getAvailableCouponsApi('a/b')).resolves.toEqual([{ code: 'A' }]);
    expect(api.apiGet).toHaveBeenCalledWith('/users/coupons/available/a%2Fb/');
    api.apiGet.mockResolvedValueOnce({ data: [{ code: 'B' }] });
    await expect(getAvailableCouponsApi(3)).resolves.toEqual([{ code: 'B' }]);
  });

  it('liste des codes : réponse inattendue = liste vide', async () => {
    api.apiGet.mockResolvedValueOnce({ message: 'non' });
    await expect(getAvailableCouponsApi(3)).resolves.toEqual([]);
    api.apiGet.mockResolvedValueOnce(null);
    await expect(getAvailableCouponsApi(3)).resolves.toEqual([]);
  });
});
