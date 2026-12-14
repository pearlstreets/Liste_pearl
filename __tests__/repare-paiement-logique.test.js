import {
  erreurReseau,
  cleEchecPaiement,
  commandePayeeSurServeur,
  listeBoutiquesPaiement,
  retraitsASuivre,
} from '../screens/cart/parcours/logique';

describe('erreurReseau', () => {
  it('reconnaît coupure réseau et délai dépassé', () => {
    expect(erreurReseau(new TypeError('Network request failed'))).toBe(true);
    const abort = new Error('Aborted'); abort.name = 'AbortError';
    expect(erreurReseau(abort)).toBe(true);
    const typee = new Error('Connexion impossible'); typee.code = 'RESEAU';
    expect(erreurReseau(typee)).toBe(true);
    const delai = new Error('Trop long'); delai.code = 'TIMEOUT';
    expect(erreurReseau(delai)).toBe(true);
  });
  it('ne confond pas un message serveur ni un bug de code avec une coupure', () => {
    expect(erreurReseau({ status: false, message: 'Payment aborted by bank' })).toBe(false);
    expect(erreurReseau({ status: false, message: 'Stripe timeout' })).toBe(false);
    expect(erreurReseau(new TypeError('undefined is not a function'))).toBe(false);
  });
  it('ignore une réponse HTTP du serveur', () => {
    const e = new Error('HTTP 502'); e.status = 502;
    expect(erreurReseau(e)).toBe(false);
    expect(erreurReseau(null)).toBe(false);
  });
});

describe('cleEchecPaiement', () => {
  it('rend null quand la validation bancaire est annulée', () => {
    expect(cleEchecPaiement({ code: 'Canceled' })).toBeNull();
  });
  it('distingue les causes Stripe', () => {
    expect(cleEchecPaiement({ code: 'Failed', declineCode: 'insufficient_funds' })).toBe('cart.echecFondsInsuffisants');
    expect(cleEchecPaiement({ decline_code: 'expired_card' })).toBe('cart.echecCarteExpiree');
    expect(cleEchecPaiement({ data: { code: 'incorrect_cvc' } })).toBe('cart.echecCvc');
    expect(cleEchecPaiement({ code: 'card_declined' })).toBe('cart.echecCarteRefusee');
    expect(cleEchecPaiement({ declineCode: 'generic_decline' })).toBe('cart.echecCarteRefusee');
    expect(cleEchecPaiement({ code: 'Failed' })).toBe('cart.echec3ds');
    expect(cleEchecPaiement(new TypeError('Network request failed'))).toBe('cart.echecReseau');
  });
  it('message générique sans cause connue', () => {
    expect(cleEchecPaiement(null)).toBe('cart.paymentFailed');
    expect(cleEchecPaiement({ status: false, message: 'x' })).toBe('cart.paymentFailed');
  });
});

describe('commandePayeeSurServeur', () => {
  const cmds = [
    { order_id: 1, is_paid: true },
    { order_id: '2', payment_status: 'PAID' },
    { order_id: 3, status: 'accepted' },
    { order_id: 4, is_paid: false, status: 'awaiting_payment' },
  ];
  it('payée seulement sur une preuve explicite', () => {
    expect(commandePayeeSurServeur(cmds, '1')).toBe(true);
    expect(commandePayeeSurServeur(cmds, 2)).toBe(true);
    expect(commandePayeeSurServeur(cmds, 3)).toBe(false);
    expect(commandePayeeSurServeur(cmds, 4)).toBe(false);
    expect(commandePayeeSurServeur(cmds, 9)).toBe(false);
    expect(commandePayeeSurServeur(null, 1)).toBe(false);
    expect(commandePayeeSurServeur(cmds, null)).toBe(false);
  });
  it('lit raw_status de /users/orders-new/ (pas de is_paid dans la réponse)', () => {
    const srv = [
      { order_id: 10, raw_status: 'new order', status: 'new order' },
      { order_id: 11, raw_status: 'awaiting_payment', status: 'awaiting_payment' },
      { order_id: 12, raw_status: 'cancelled', status: 'cancelled' },
      { order_id: 13, raw_status: 'new order', status: 'refunded', is_refunded: true },
      { order_id: 14, raw_status: 'Accepted' },
      { order_id: 15, raw_status: 'pending' },
    ];
    expect(commandePayeeSurServeur(srv, 10)).toBe(true);
    expect(commandePayeeSurServeur(srv, 11)).toBe(false);
    expect(commandePayeeSurServeur(srv, 12)).toBe(false);
    expect(commandePayeeSurServeur(srv, 13)).toBe(false);
    expect(commandePayeeSurServeur(srv, 14)).toBe(true);
    expect(commandePayeeSurServeur(srv, 15)).toBe(false);
  });
});

describe('listeBoutiquesPaiement', () => {
  it('liste les boutiques avec leur montant connu', () => {
    const fmt = (n) => `${n.toFixed(2)} €`;
    expect(listeBoutiquesPaiement([{ shopName: 'A', montant: 12 }, { shopName: '' }, null], fmt, 'Boutique')).toBe('A (12.00 €), Boutique');
    expect(listeBoutiquesPaiement(null, fmt, 'B')).toBe('');
  });
});

describe('retraitsASuivre', () => {
  const now = 1_800_000_000_000;
  const h = 3600 * 1000;
  it('suit les retraits récents pas terminés', () => {
    const cmds = [
      { id: now - h, mode: 'collect', marketplaceOrderIds: [10] },
      { id: now - h, mode: 'collect', marketplaceOrderIds: [11] },
      { id: now - 72 * h, mode: 'collect', marketplaceOrderIds: [12] },
      { id: now - h, mode: 'delivery', marketplaceOrderIds: [13] },
      { id: now - h, mode: 'collect', marketplaceOrderIds: [] },
      { id: now - h, mode: 'collect', marketplaceOrderIds: [14] },
      null,
    ];
    const statuts = { 10: { status: 'accepted' }, 11: { status: 'completed' }, 14: { status: 'ready', is_refunded: true } };
    expect(retraitsASuivre(cmds, statuts, now).map((o) => o.marketplaceOrderIds[0])).toEqual([10]);
    expect(retraitsASuivre(cmds, null, now).map((o) => o.marketplaceOrderIds[0])).toEqual([10, 11, 14]);
    expect(retraitsASuivre(null, {}, now)).toEqual([]);
  });
});
