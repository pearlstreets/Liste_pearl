// Contrat du tunnel de paiement (services/payment.js) : routes, corps envoyés et
// réponses rendues telles quelles à l'appelant (succès, refus, 3DS, panne réseau).
jest.mock('../services/api', () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPut: jest.fn(),
  apiDelete: jest.fn(),
  apiDeleteWithStatus: jest.fn(),
  apiJsonWithStatus: jest.fn(),
}));

const api = require('../services/api');
const pay = require('../services/payment');

beforeEach(() => jest.clearAllMocks());

describe('services/payment : création du paiement', () => {
  it('crée la commande sur la bonne route et rend son identifiant', async () => {
    api.apiPost.mockResolvedValueOnce({ order_id: '42' });
    const res = await pay.createOrderApi(7, 3, { coupon_code: 'BIENVENUE' });
    expect(api.apiPost).toHaveBeenCalledWith('/users/order/create/7/3/', {
      coupon_code: 'BIENVENUE',
    });
    expect(res).toEqual({ order_id: '42' });
  });

  it('envoie un corps vide par défaut à order/create', async () => {
    api.apiPost.mockResolvedValueOnce({ order_id: '1' });
    await pay.createOrderApi(1, 2);
    expect(api.apiPost).toHaveBeenCalledWith('/users/order/create/1/2/', {});
  });

  it('prépare le client Stripe avant de payer', async () => {
    api.apiPost.mockResolvedValueOnce({ status: true });
    await pay.createStripeCustomerApi();
    expect(api.apiPost).toHaveBeenCalledWith('/payment/user/order/create-stripe-customer/', {});
  });

  it('paiement accepté : rend la réponse du serveur (succeeded)', async () => {
    const corps = { orderId: '42', paymentMode: 'card', payment_method_id: 'pm_123' };
    const reponse = { status: true, data: { status: 'succeeded' } };
    api.apiPost.mockResolvedValueOnce(reponse);
    const res = await pay.payOrderApi(corps);
    expect(api.apiPost).toHaveBeenCalledWith('/payment/user/order/payment/', corps, { timeoutMs: 40000 });
    expect(res).toBe(reponse);
  });

  it('carte refusée : le refus du serveur est rendu sans être masqué', async () => {
    const refus = {
      status: false,
      message: 'Your card was declined.',
      data: { code: 'card_declined' },
    };
    api.apiPost.mockResolvedValueOnce(refus);
    const res = await pay.payOrderApi({
      orderId: '42',
      paymentMode: 'card',
      payment_method_id: 'pm_x',
    });
    expect(res.status).toBe(false);
    expect(res.data.code).toBe('card_declined');
  });

  it('3DS demandé : requires_action et client_secret sont transmis pour la reprise', async () => {
    const action = {
      status: false,
      data: { requires_action: true, client_secret: 'pi_1_secret_2' },
    };
    api.apiPost.mockResolvedValueOnce(action);
    const res = await pay.payOrderApi({
      orderId: '42',
      paymentMode: 'card',
      payment_method_id: 'pm_3ds',
    });
    expect(res.data.requires_action).toBe(true);
    expect(res.data.client_secret).toBe('pi_1_secret_2');
  });

  it('panne réseau ou serveur illisible : l’erreur remonte à l’appelant', async () => {
    const err = Object.assign(new Error('HTTP 502'), { status: 502 });
    api.apiPost.mockRejectedValueOnce(err);
    await expect(pay.payOrderApi({ orderId: '42' })).rejects.toBe(err);
  });

  it('drive refusé : la variante avec statut rend le 400 sans lever', async () => {
    api.apiJsonWithStatus.mockResolvedValueOnce({
      ok: false,
      status: 400,
      data: { code: 'drive_indisponible' },
    });
    const res = await pay.updateCartMetaAvecStatut(7, '2', { address_id: 1 });
    expect(api.apiJsonWithStatus).toHaveBeenCalledWith('PUT', '/users/cart/update-meta/7/2/', {
      address_id: 1,
    });
    expect(res).toEqual({ ok: false, status: 400, data: { code: 'drive_indisponible' } });
  });
});

describe('services/payment : cartes enregistrées', () => {
  it.each([
    ['tableau brut', [{ id: 1 }]],
    ['data', { data: [{ id: 1 }] }],
    ['results', { results: [{ id: 1 }] }],
    ['cards', { cards: [{ id: 1 }] }],
  ])('lit la liste quelle que soit la forme (%s)', async (_nom, reponse) => {
    api.apiGet.mockResolvedValueOnce(reponse);
    await expect(pay.getSavedCardsApi()).resolves.toEqual([{ id: 1 }]);
    expect(api.apiGet).toHaveBeenCalledWith('/payment/user/saved-cards/');
  });

  it('réponse inattendue : liste vide', async () => {
    api.apiGet.mockResolvedValueOnce({ message: 'erreur' });
    await expect(pay.getSavedCardsApi()).resolves.toEqual([]);
    api.apiGet.mockResolvedValueOnce(null);
    await expect(pay.getSavedCardsApi()).resolves.toEqual([]);
  });

  it('enregistre et supprime une carte sur les bonnes routes', async () => {
    api.apiPost.mockResolvedValueOnce({});
    api.apiDeleteWithStatus.mockResolvedValueOnce({ ok: true, status: 200, data: {} });
    await pay.saveCardApi('pm_9');
    await pay.deleteSavedCardApi(5);
    expect(api.apiPost).toHaveBeenCalledWith('/payment/user/save-card/', {
      stripe_payment_method_id: 'pm_9',
    });
    expect(api.apiDeleteWithStatus).toHaveBeenCalledWith('/payment/user/saved-cards/5/');
  });
});
