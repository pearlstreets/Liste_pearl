// Tunnel du retrait : création des commandes, reprise de celles en attente et
// débit de la carte. Services injectés, aucun appel réel. Règle : jamais deux débits.
import {
  creerCommandes, relireEnAttente, debiterCommande, inscrireUneFois, DELAI_CONFIRMATION_MS,
} from '../lib/tunnelRetrait';

const MAINTENANT = 1_800_000_000_000;
const pain = { name: 'Pain', shop: 'Chez Léa', productId: 5, companyId: 9, qty: 2, price: 1.5 };
const livre = { name: 'Livre', shop: 'Librairie', productId: 6, companyId: 3, qty: 1, price: 10 };
const ligne = (it, o) => ({ id: it.productId * 10, product_id: it.productId, company_id: it.companyId, order_type: 'Click and Collect', quantity: it.qty, selected_customizations: [], ...o });
const detail = (items, o) => ({ status: true, data: {
  is_paid: false, raw_status: 'awaiting_payment', items: items.map((it) => ({ product_id: it.productId, quantity: it.qty, unit_price: it.price })),
  pricing: { amount_due: 3 }, ...o,
} });

describe('creerCommandes', () => {
  const groupes = [{ articles: [pain], categoryId: 1, sousTotal: 3 }, { articles: [livre], categoryId: 2, sousTotal: 10 }];
  const services = (o) => ({
    ajouter: jest.fn(async (c) => ({ status: true, cart_items: [ligne(c.product_id === 5 ? pain : livre)] })),
    preparer: jest.fn(async () => {}),
    creer: jest.fn(async (companyId) => ({ status: true, order_id: 'C' + companyId })),
    lireDetail: jest.fn(async (id) => detail(id === 'C9' ? [pain] : [livre])),
    ...o,
  });

  test('une commande par boutique, avec ses seules lignes et le montant du serveur', async () => {
    const s = services();
    const r = await creerCommandes({ groupes, cle: 2 }, s);
    expect(r.erreur).toBeNull();
    expect(r.orders).toEqual([
      { orderId: 'C9', shopName: 'Chez Léa', companyId: 9, sousTotal: 3, montant: 3 },
      { orderId: 'C3', shopName: 'Librairie', companyId: 3, sousTotal: 10, montant: 3 },
    ]);
    expect(s.creer.mock.calls[0]).toEqual([9, 1, { cart_ids: [50], order_type_key: 2 }]);
  });
  test('cart/add refusé : rien n est créé pour cette boutique, la raison et l article sont rendus', async () => {
    const refus = { status: false, reason: 'product_unavailable' };
    const s = services({ ajouter: jest.fn(async () => refus) });
    const r = await creerCommandes({ groupes, cle: 2 }, s);
    expect(r.orders).toEqual([]);
    expect(r.erreur).toMatchObject({ refus, ctx: { boutique: 'Chez Léa', article: pain } });
    expect(s.creer).not.toHaveBeenCalled();
  });
  test('ligne passée en livraison : retrait fermé, dit avec l article et la boutique', async () => {
    const s = services({ ajouter: jest.fn(async () => ({ status: true, cart_items: [ligne(pain, { order_type: 'Delivery' })] })) });
    const r = await creerCommandes({ groupes, cle: 2 }, s);
    expect(r.erreur).toMatchObject({ refus: { reason: 'click_collect_unavailable' }, ctx: { boutique: 'Chez Léa', article: pain } });
    expect(s.creer).not.toHaveBeenCalled();
  });
  test('détail non conforme : la commande n est jamais proposée au paiement', async () => {
    const s = services({ lireDetail: jest.fn(async () => detail([pain, livre])) });
    const r = await creerCommandes({ groupes, cle: 2 }, s);
    expect(r.orders).toEqual([]);
    expect(r.erreur).toMatchObject({ refus: { reason: 'commande_differente' }, ctx: { boutique: 'Chez Léa' } });
  });
  test('échec sur la deuxième boutique : la première commande créée est rendue', async () => {
    const s = services({ creer: jest.fn(async (id) => (id === 9 ? { order_id: 'C9' } : { status: false, reason: 'shop_closed' })) });
    const r = await creerCommandes({ groupes, cle: 2 }, s);
    expect(r.orders.map((o) => o.orderId)).toEqual(['C9']);
    expect(r.erreur.refus.reason).toBe('shop_closed');
  });
  test('échec réseau ou drive refusé : l erreur est rendue telle quelle', async () => {
    const e = Object.assign(new Error('drive'), { driveIndispo: true });
    const r = await creerCommandes({ groupes, cle: 2 }, services({ preparer: jest.fn(async () => { throw e; }) }));
    expect(r.erreur).toBe(e);
  });
});

describe('relireEnAttente', () => {
  const A = { orderId: 'C9', shopName: 'Chez Léa', companyId: 9 };
  const B = { orderId: 'C3', shopName: 'Librairie', companyId: 3 };
  const relire = (orders, details, o = {}) => relireEnAttente(orders, [pain, livre], {
    lireDetail: jest.fn(async (id) => { const d = details[id]; if (d instanceof Error) throw d; return d; }),
    payer: jest.fn(async () => { throw new Error('aucun débit attendu'); }),
    maintenant: () => MAINTENANT, ...o,
  });
  const vide = { payees: [], gardees: [], aRefaire: [], doutes: [] };

  test('en partie payée : la payée est à enregistrer, l autre gardée avec son montant', async () => {
    expect(await relire([A, B], { C9: detail([pain], { is_paid: true, raw_status: 'new order' }), C3: detail([livre]) }))
      .toEqual({ ...vide, payees: [{ ord: A, conforme: true }], gardees: [{ ...B, montant: 3 }] });
  });
  test('payée mais au contenu différent : enregistrée, jamais recréée', async () => {
    const r = await relire([A], { C9: detail([livre], { is_paid: true }) });
    expect(r).toEqual({ ...vide, payees: [{ ord: A, conforme: false }] });
  });
  test('seule la boutique non conforme est à refaire', async () => {
    const r = await relire([A, B], { C9: detail([pain, livre]), C3: detail([livre]) });
    expect(r.aRefaire).toEqual([A]);
    expect(r.gardees.map((o) => o.orderId)).toEqual(['C3']);
  });
  test('annulée, remboursée ou disparue du serveur : à refaire', async () => {
    const r = await relire([A, B], { C9: detail([pain], { raw_status: 'cancelled' }), C3: { status: false, statusCode: 404 } });
    expect(r.aRefaire).toEqual([A, B]);
    expect((await relire([A], { C9: detail([pain], { is_paid: true, is_refunded: true }) })).aRefaire).toEqual([A]);
  });
  test('statut illisible : ni recréée ni payable', async () => {
    for (const d of [new Error('réseau'), null, {}, { status: false, statusCode: 500 }, { status: true, data: { items: [] } }]) {
      expect(await relire([A], { C9: d })).toEqual({ ...vide, doutes: [{ ord: A, cause: 'illisible' }] });
    }
  });

  describe('débit tenté, issue inconnue (app tuée, réponse perdue, validation bancaire)', () => {
    const impayee = { C9: detail([pain]) };
    const avec = (t) => ({ ...A, tentative: { le: MAINTENANT - 60000, ...t } });
    test('récent et sans référence de paiement : attente, puis reprise après le délai', async () => {
      expect((await relire([avec()], impayee)).doutes).toEqual([{ ord: avec(), cause: 'confirmation' }]);
      const vieux = avec({ le: MAINTENANT - DELAI_CONFIRMATION_MS - 1 });
      expect((await relire([vieux], impayee)).gardees).toHaveLength(1);
    });
    test('référence connue : demandée au serveur sans nouveau débit', async () => {
      const payer = jest.fn(async () => ({ status: true, data: { status: 'succeeded' } }));
      const o = avec({ intention: 'pi_1', cagnotte: { use_wallet: true, wallet_amount: 1 } });
      expect((await relire([o], impayee, { payer })).payees).toEqual([{ ord: o, conforme: true }]);
      expect(payer).toHaveBeenCalledWith({ orderId: 'C9', paymentMode: 'card', payment_intent_id: 'pi_1', use_wallet: true, wallet_amount: 1 });
    });
    test.each([
      ['carte refusée ensuite', { intention: 'pi_1' }, 'requires_payment_method', 'gardees'],
      ['validation encore ouverte', { intention: 'pi_1' }, 'requires_action', 'doutes'],
      ['validation abandonnée dans l app', { intention: 'pi_1', abandonnee: true }, 'requires_action', 'gardees'],
      ['traitement en cours, même ancien', { intention: 'pi_1', le: MAINTENANT - DELAI_CONFIRMATION_MS * 2 }, 'processing', 'doutes'],
    ])('%s', async (_nom, t, status, ou) => {
      const payer = jest.fn(async () => ({ status: false, statusCode: 402, data: { status } }));
      expect((await relire([avec(t)], impayee, { payer }))[ou]).toHaveLength(1);
    });
    test('serveur muet sur la référence : doute, même après le délai', async () => {
      const o = avec({ intention: 'pi_1', le: MAINTENANT - DELAI_CONFIRMATION_MS * 2 });
      expect((await relire([o], impayee, { payer: jest.fn(async () => { throw new Error('réseau'); }) })).doutes).toHaveLength(1);
    });
  });
});

describe('debiterCommande', () => {
  const ord = { orderId: 'C9', shopName: 'Chez Léa', companyId: 9 };
  const coupure = Object.assign(new Error('Trop long'), { code: 'TIMEOUT' });
  const monter = (o) => {
    const etapes = [];
    const s = {
      payer: jest.fn(async () => { etapes.push('debit'); return { status: true, data: { status: 'succeeded' } }; }),
      lireDetail: jest.fn(async () => detail([pain])),
      finaliser: jest.fn(async (d) => ({ ok: d.status === 'succeeded', erreur: null })),
      marquer: jest.fn(async (_o, t) => { etapes.push(t ? 'marque' : 'efface'); }),
      maintenant: () => MAINTENANT, ...o,
    };
    return { s, etapes };
  };
  const debiter = (o, s) => debiterCommande(o, { payment_method_id: 'pm_1' }, s);

  test('la tentative est gardée AVANT le débit', async () => {
    const { s, etapes } = monter();
    expect(await debiter(ord, s)).toEqual({ issue: 'payee' });
    expect(etapes).toEqual(['marque', 'debit']);
  });
  test('réponse perdue : payée si le serveur le dit, sinon doute, et le nouvel appui ne débite pas', async () => {
    const payer = jest.fn(async () => { throw coupure; });
    const paye = monter({ payer, lireDetail: jest.fn(async () => detail([pain], { is_paid: true })) });
    expect((await debiter(ord, paye.s)).issue).toBe('payee');
    const { s } = monter({ payer: jest.fn(async () => { throw coupure; }) });
    expect((await debiter(ord, s)).issue).toBe('doute');
    const tentative = s.marquer.mock.calls[s.marquer.mock.calls.length - 1][1];
    expect((await debiter({ ...ord, tentative }, s)).issue).toBe('doute');
    expect(s.payer).toHaveBeenCalledTimes(1);
  });
  test('tentative ancienne mais statut illisible : aucun débit', async () => {
    const { s } = monter({ lireDetail: jest.fn(async () => { throw coupure; }) });
    const tentative = { le: MAINTENANT - DELAI_CONFIRMATION_MS * 2 };
    expect((await debiter({ ...ord, tentative }, s)).issue).toBe('doute');
    expect(s.payer).not.toHaveBeenCalled();
  });
  test('erreur du serveur ou paiement déjà en cours : doute, tentative gardée', async () => {
    for (const rep of [{ status: false, statusCode: 502 }, { status: false, statusCode: 409, data: { reason: 'payment_in_progress' } }, {}, null, { status: false, statusCode: 400, data: { status: 'processing' } }]) {
      const { s, etapes } = monter({ payer: jest.fn(async () => rep) });
      expect((await debiter(ord, s)).issue).toBe('doute');
      expect(etapes).not.toContain('efface');
    }
    const { s } = monter({ payer: jest.fn(async () => { throw Object.assign(new Error('HTTP 504'), { status: 504 }); }) });
    expect((await debiter(ord, s)).issue).toBe('doute');
  });
  test('refus net : nouvel essai possible tout de suite', async () => {
    const rep = { status: false, statusCode: 402, message: 'Card declined.', data: { reason: 'card_declined' } };
    const { s, etapes } = monter({ payer: jest.fn(async () => rep) });
    expect(await debiter(ord, s)).toEqual({ issue: 'refus', erreur: rep });
    expect(etapes).toEqual(['marque', 'efface']);
  });
  test('validation bancaire : la référence est gardée avant l ouverture de la banque', async () => {
    const data = { requires_action: true, client_secret: 'pi_7_secret_x', status: 'requires_action' };
    let vue = null;
    const { s } = monter({ payer: jest.fn(async () => ({ status: false, statusCode: 402, data })) });
    s.finaliser = jest.fn(async () => { vue = s.marquer.mock.calls[s.marquer.mock.calls.length - 1][1]; return { ok: true, erreur: null }; });
    expect((await debiter(ord, s)).issue).toBe('payee');
    expect(vue).toEqual({ le: MAINTENANT, intention: 'pi_7' });
  });
  test('validation annulée puis reprise : le paiement précédent est vérifié avant tout nouveau débit', async () => {
    const data = { requires_action: true, client_secret: 'pi_7_secret_x' };
    const erreur = { code: 'Canceled' };
    const { s } = monter({ payer: jest.fn(async () => ({ status: false, data })), finaliser: jest.fn(async () => ({ ok: false, erreur })) });
    expect(await debiter(ord, s)).toEqual({ issue: 'refus', erreur });
    const tentative = s.marquer.mock.calls[s.marquer.mock.calls.length - 1][1];
    expect(tentative).toMatchObject({ intention: 'pi_7', abandonnee: true });
    s.payer = jest.fn(async () => ({ status: true, data: { status: 'succeeded' } }));
    expect((await debiter({ ...ord, tentative }, s)).issue).toBe('payee');
    expect(s.payer.mock.calls).toEqual([[{ orderId: 'C9', paymentMode: 'card', payment_intent_id: 'pi_7' }]]);
  });
  test('validation sans issue connue : doute', async () => {
    const data = { requires_action: true, client_secret: 'pi_7_secret_x' };
    for (const r of [{ ok: false, erreur: null }, { ok: false, erreur: { code: 'Unknown' } }]) {
      const { s } = monter({ payer: jest.fn(async () => ({ status: false, data })), finaliser: jest.fn(async () => r) });
      expect((await debiter(ord, s)).issue).toBe('doute');
    }
  });
});

test('inscrireUneFois : une commande déjà dans l historique n est pas ajoutée deux fois', () => {
  const c = { id: 2, marketplaceOrderIds: ['C9'] };
  expect(inscrireUneFois([{ id: 1 }], c)).toEqual([c, { id: 1 }]);
  expect(inscrireUneFois([{ id: 1, marketplaceOrderIds: ['C9'] }], c)).toBeNull();
});
