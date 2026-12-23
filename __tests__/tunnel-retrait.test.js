// Tunnel du retrait : création des commandes, reprise de celles en attente et
// débit de la carte. Services injectés, aucun appel réel. Règle : jamais deux débits.
import fs from 'fs';
import path from 'path';
import {
  creerCommandes, relireEnAttente, debiterCommande, inscrireUneFois, DELAI_CONFIRMATION_MS, DELAI_PEREMPTION_MS,
} from '../lib/tunnelRetrait';
import { separerArticlesPayes } from '../lib/commandeRetrait';

const MAINTENANT = 1_800_000_000_000;
const pain = { name: 'Pain', shop: 'Chez Léa', productId: 5, companyId: 9, qty: 2, price: 1.5 };
const livre = { name: 'Livre', shop: 'Librairie', productId: 6, companyId: 3, qty: 1, price: 10 };
const ligne = (it, o) => ({ id: it.productId * 10, product_id: it.productId, company_id: it.companyId, order_type: 'Click and Collect', quantity: it.qty, selected_customizations: [], ...o });
const detail = (items, o) => ({ status: true, data: {
  is_paid: false, raw_status: 'awaiting_payment', items: items.map((it) => ({ product_id: it.productId, quantity: it.qty, unit_price: it.price })),
  pricing: { amount_due: 3 }, ...o,
} });

// Contrat réel de POST /payment/user/order/payment/ : carte exigée AVANT la
// lecture de la référence, puis issue du paiement relu chez Stripe. `pi` =
// état du paiement déjà créé ; `s.debits` = nouveaux paiements créés.
const carteExigee = { statusCode: 400, status: false, reason: 'card_required', data: { reason: 'card_required' } };
const nonAbouti = (status, id = 'pi_1') => ({ statusCode: 402, status: false, message: 'Payment authentication not completed.', data: { payment_intent_id: id, status } });
const reussi = { statusCode: 200, status: true, data: { status: 'succeeded' } };
const refusSansDonnee = (message) => ({ statusCode: 400, status: false, message, data: {} });
const serveur = (pi, premier = reussi) => {
  const s = { pi, debits: 0 };
  s.payer = jest.fn(async (corps) => {
    if (!corps.payment_method_id) return carteExigee;
    if (!corps.payment_intent_id) { s.debits += 1; return premier; }
    if (s.pi instanceof Error) throw s.pi;
    if (typeof s.pi === 'object') return s.pi;
    return s.pi === 'succeeded' ? reussi : nonAbouti(s.pi, corps.payment_intent_id);
  });
  return s;
};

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
  test('options choisies gardées avec la commande', async () => {
    const taille = { ...pain, variant: { id: 2, title: 'M' } };
    const s = services({ ajouter: jest.fn(async () => ({ status: true, cart_items: [ligne(taille, { selected_customizations: [{ __variant: true, id: 2, title: 'M' }] })] })) });
    const r = await creerCommandes({ groupes: [{ articles: [taille], categoryId: 1, sousTotal: 3 }], cle: 2 }, s);
    expect(r.orders[0].options).toEqual([{ productId: 5, option: 'id:2', qty: 2 }]);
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
  const vide = { payees: [], gardees: [], aRefaire: [], aAnnuler: [], doutes: [] };

  test('en partie payée : la payée est à enregistrer, l autre gardée avec son montant', async () => {
    expect(await relire([A, B], { C9: detail([pain], { is_paid: true, raw_status: 'new order' }), C3: detail([livre]) }))
      .toEqual({ ...vide, payees: [{ ord: A, conforme: true, lignes: detail([pain]).data.items }], gardees: [{ ...B, montant: 3 }] });
  });
  test('payée mais au contenu différent : enregistrée, jamais recréée', async () => {
    const r = await relire([A], { C9: detail([livre], { is_paid: true }) });
    expect(r).toEqual({ ...vide, payees: [{ ord: A, conforme: false, lignes: detail([livre]).data.items }] });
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
    test('référence connue : demandée au serveur avec la carte, sans nouveau débit', async () => {
      const srv = serveur('succeeded');
      const o = avec({ intention: 'pi_1', carte: 'pm_1', cagnotte: { use_wallet: true, wallet_amount: 1 } });
      expect((await relire([o], impayee, { payer: srv.payer })).payees).toMatchObject([{ ord: o, conforme: true }]);
      expect(srv.payer.mock.calls).toEqual([[{ orderId: 'C9', paymentMode: 'card', payment_method_id: 'pm_1', payment_intent_id: 'pi_1', use_wallet: true, wallet_amount: 1 }]]);
      expect(srv.debits).toBe(0);
    });
    const vieux = MAINTENANT - DELAI_CONFIRMATION_MS * 2;
    const perime = MAINTENANT - DELAI_PEREMPTION_MS - 1;
    test.each([
      ['carte refusée ensuite', {}, 'requires_payment_method', 'gardees'],
      ['paiement annulé chez Stripe', {}, 'canceled', 'gardees'],
      ['validation encore ouverte', {}, 'requires_action', 'doutes'],
      ['validation qui peut être rouverte', { secret: 'pi_1_secret_x' }, 'requires_action', 'gardees'],
      ['validation abandonnée dans l app', { abandonnee: true }, 'requires_action', 'gardees'],
      ['validation jamais terminée, après le délai', { le: vieux }, 'requires_action', 'gardees'],
      ['traitement en cours, même ancien', { le: vieux }, 'processing', 'doutes'],
      ['traitement sans fin : la commande n est pas bloquée pour toujours', { le: perime }, 'processing', 'gardees'],
      ['montant différent sans cagnotte : débité, jamais redébité', { le: perime }, refusSansDonnee('Payment amount mismatch.'), 'doutes'],
      ['montant différent avec cagnotte : remboursé par le serveur', { cagnotte: { use_wallet: true } }, refusSansDonnee('Payment amount mismatch.'), 'gardees'],
      ['déjà remboursé', {}, refusSansDonnee('This payment has already been refunded.'), 'gardees'],
      ['cagnotte qui couvre tout à la reprise : carte remboursée', {}, { statusCode: 400, status: false, data: { reason: 'wallet_covers_all_on_3ds_resume' } }, 'gardees'],
      ['cagnotte qui couvre tout, carte non débitée', {}, { statusCode: 400, status: false, data: { reason: 'card_payment_not_completed' } }, 'gardees'],
      ['paiement à vérifier par le serveur', {}, { statusCode: 409, status: false, data: { reason: 'card_payment_under_review' } }, 'doutes'],
      ['stock épuisé après le débit : commande annulée et remboursée', {}, { statusCode: 409, status: false, refund_initiated: true, data: { reason: 'out_of_stock' } }, 'aRefaire'],
      ['commande annulée', {}, { statusCode: 409, status: false, data: { reason: 'order_cancelled' } }, 'aRefaire'],
    ])('%s', async (_nom, t, pi, ou) => {
      const srv = serveur(pi);
      expect((await relire([avec({ intention: 'pi_1', carte: 'pm_1', ...t })], impayee, { payer: srv.payer }))[ou]).toHaveLength(1);
      expect(srv.debits).toBe(0);
    });
    test('tentative enregistrée sans carte : gardée pour la fenêtre de paiement, jamais bloquée', async () => {
      const srv = serveur('succeeded');
      const o = avec({ intention: 'pi_1' });
      expect((await relire([o], impayee, { payer: srv.payer })).gardees).toMatchObject([o]);
      // Carte enregistrée du compte : l'issue est demandée tout de suite.
      expect((await relire([o], impayee, { payer: srv.payer, lireCarte: async () => 'pm_9' })).payees).toHaveLength(1);
      // Panier modifié : attente courte, puis nouvelle commande.
      const autre = { C9: detail([livre]) };
      expect((await relire([o], autre, { payer: srv.payer })).doutes).toHaveLength(1);
      expect((await relire([avec({ intention: 'pi_1', le: vieux })], autre, { payer: srv.payer })).aRefaire).toHaveLength(1);
      expect(srv.debits).toBe(0);
    });
    test('panier modifié pendant une validation ouverte : pas de deuxième commande avant le délai', async () => {
      const autre = { C9: detail([livre]) };
      const t = { intention: 'pi_1', carte: 'pm_1', secret: 'pi_1_secret_x' };
      const payer = serveur('requires_action').payer;
      expect((await relire([avec(t)], autre, { payer })).doutes).toHaveLength(1);
      expect((await relire([avec(t)], impayee, { payer, reprendre: () => false })).doutes).toHaveLength(1);
      expect((await relire([avec({ ...t, le: vieux })], autre, { payer })).aRefaire).toHaveLength(1);
    });
    test('un doute sur une boutique laisse l autre payable', async () => {
      const r = await relire([avec({ intention: 'pi_1', carte: 'pm_1' }), B], { ...impayee, C3: detail([livre]) }, { payer: serveur('processing').payer });
      expect(r.doutes).toHaveLength(1);
      expect(r.gardees.map((o) => o.orderId)).toEqual(['C3']);
    });
    test('commande disparue du serveur : le doute ne dure pas toujours', async () => {
      const d = { C9: { status: false, statusCode: 404 } };
      expect((await relire([avec()], d)).doutes).toHaveLength(1);
      expect((await relire([avec({ le: perime })], d)).aRefaire).toHaveLength(1);
    });
    test('serveur muet sur la référence : doute, même après le délai', async () => {
      const o = avec({ intention: 'pi_1', carte: 'pm_1', le: MAINTENANT - DELAI_CONFIRMATION_MS * 2 });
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
  const banque = { statusCode: 402, status: false, data: { requires_action: true, client_secret: 'pi_7_secret_x', payment_intent_id: 'pi_7', status: 'requires_action' } };
  const derniere = (s) => s.marquer.mock.calls[s.marquer.mock.calls.length - 1][1];

  test('validation bancaire : carte et référence gardées avant la banque, puis paiement finalisé sur le serveur', async () => {
    let vue = null;
    const srv = serveur('requires_action', banque);
    const { s } = monter({ payer: srv.payer });
    s.finaliser = jest.fn(async () => { vue = derniere(s); srv.pi = 'succeeded'; return { ok: true, erreur: null }; });
    expect((await debiter(ord, s)).issue).toBe('payee');
    expect(vue).toEqual({ le: MAINTENANT, carte: 'pm_1', intention: 'pi_7', secret: 'pi_7_secret_x' });
    expect(srv.payer.mock.calls[1]).toEqual([{ orderId: 'C9', paymentMode: 'card', payment_method_id: 'pm_1', payment_intent_id: 'pi_7' }]);
    expect(srv.debits).toBe(1);
  });
  test('validation réussie mais serveur muet : doute, puis finalisée sans nouveau débit', async () => {
    const srv = serveur(coupure, banque);
    const { s } = monter({ payer: srv.payer, finaliser: jest.fn(async () => ({ ok: true, erreur: null })) });
    expect((await debiter(ord, s)).issue).toBe('doute');
    srv.pi = 'succeeded';
    expect((await debiter({ ...ord, tentative: derniere(s) }, s)).issue).toBe('payee');
    expect(srv.debits).toBe(1);
  });
  test('validation réussie mais article parti : refus, la commande est remboursée', async () => {
    const rep = { statusCode: 409, status: false, refund_initiated: true, data: { reason: 'out_of_stock' } };
    const { s } = monter({ payer: serveur(rep, banque).payer, finaliser: jest.fn(async () => ({ ok: true, erreur: null })) });
    expect(await debiter(ord, s)).toEqual({ issue: 'refus', erreur: rep });
    expect(derniere(s)).toBeNull();
  });
  describe('validation annulée puis reprise', () => {
    const erreur = { code: 'Canceled' };
    const annuler = async () => {
      const srv = serveur('requires_action', banque);
      const { s } = monter({ payer: srv.payer, finaliser: jest.fn(async () => ({ ok: false, erreur })) });
      expect(await debiter(ord, s)).toEqual({ issue: 'refus', erreur });
      const tentative = derniere(s);
      expect(tentative).toMatchObject({ intention: 'pi_7', carte: 'pm_1', abandonnee: true });
      return { srv, s, repris: { ...ord, tentative } };
    };
    test('le paiement avait abouti : payée, sans nouveau débit', async () => {
      const { srv, s, repris } = await annuler();
      srv.pi = 'succeeded';
      expect((await debiter(repris, s)).issue).toBe('payee');
      expect(srv.payer.mock.calls[1]).toEqual([{ orderId: 'C9', paymentMode: 'card', payment_method_id: 'pm_1', payment_intent_id: 'pi_7' }]);
      expect(srv.debits).toBe(1);
    });
    test('le paiement est perdu : nouvel essai, un seul débit possible', async () => {
      const { srv, s, repris } = await annuler();
      srv.pi = 'requires_payment_method';
      await debiter(repris, s);
      expect(srv.debits).toBe(2);
    });
    test('validation encore ouverte : la même est rouverte, jamais un deuxième paiement', async () => {
      const { srv, s, repris } = await annuler();
      s.finaliser = jest.fn(async () => { srv.pi = 'succeeded'; return { ok: true, erreur: null }; });
      expect((await debiter(repris, s)).issue).toBe('payee');
      expect(s.finaliser.mock.calls[0][0]).toMatchObject({ client_secret: 'pi_7_secret_x', requires_action: true });
      expect(srv.debits).toBe(1);
    });
    test('autre carte pendant cette validation : attente claire, puis permise après le délai', async () => {
      const { srv, s, repris } = await annuler();
      const autre = (o) => debiterCommande(o, { payment_method_id: 'pm_2' }, s);
      expect(await autre(repris)).toEqual({ issue: 'doute', cause: 'confirmation' });
      expect(srv.debits).toBe(1);
      await autre({ ...repris, tentative: { ...repris.tentative, le: MAINTENANT - DELAI_CONFIRMATION_MS } });
      expect(srv.debits).toBe(2);
    });
  });
  test('tentative enregistrée sans carte : vérifiée avec la carte choisie', async () => {
    const tentative = { le: MAINTENANT - 60000, intention: 'pi_7' };
    for (const [pi, issue, debits] of [['succeeded', 'payee', 0], ['requires_payment_method', 'payee', 1], ['processing', 'doute', 0]]) {
      const srv = serveur(pi);
      expect((await debiter({ ...ord, tentative }, monter({ payer: srv.payer }).s)).issue).toBe(issue);
      expect(srv.debits).toBe(debits);
    }
  });
  test('validation sans issue connue : relue sur le serveur, sinon doute', async () => {
    for (const r of [{ ok: false, erreur: null }, { ok: false, erreur: { code: 'Unknown' } }]) {
      for (const [pi, issue] of [['requires_action', 'doute'], ['processing', 'doute'], ['succeeded', 'payee'], ['requires_payment_method', 'refus']]) {
        const srv = serveur(pi, banque);
        const { s } = monter({ payer: srv.payer, finaliser: jest.fn(async () => r) });
        expect((await debiter(ord, s)).issue).toBe(issue);
        expect(srv.debits).toBe(1);
      }
    }
  });
});

test('fenêtre de paiement : la tentative est bien transmise à l écran qui l écrit sur l appareil', () => {
  const src = fs.readFileSync(path.join(__dirname, '../components/CardPaymentModal.js'), 'utf8');
  const exporte = src.slice(src.indexOf('export default function CardPaymentModal'));
  expect(exporte.slice(0, exporte.indexOf('})'))).toMatch(/\bonTentative\b/);
  expect(exporte).toMatch(/<CardPaymentInner[^>]*onTentative=\{onTentative\}/);
});

describe('separerArticlesPayes : commande payée puis panier modifié', () => {
  const ord = { orderId: 'C9', shopName: 'Chez Léa', companyId: 9 };
  const lignes = (...l) => l.map(([product_id, quantity, unit_price = 1.5]) => ({ product_id, quantity, unit_price, name: 'Article ' + product_id }));

  test('seules les quantités en plus restent, coches gardées', () => {
    const r = separerArticlesPayes([livre, { ...pain, qty: 5 }], { 0: true, 1: true }, ord, lignes([5, 2]));
    expect(r.commandes).toEqual([{ ...pain, qty: 2 }]);
    expect(r.restants).toEqual([livre, { ...pain, qty: 3 }]);
    expect(r.coches).toEqual({ 0: true, 1: true });
  });
  test('article décoché : retiré aussi', () => {
    const r = separerArticlesPayes([pain, livre], { 0: false, 1: true }, ord, lignes([5, 2]));
    expect(r.restants).toEqual([livre]);
    expect(r.coches).toEqual({ 0: true });
  });
  test('article déjà enlevé du panier : inscrit d après le serveur', () => {
    const r = separerArticlesPayes([livre], { 0: true }, ord, lignes([5, 2], [8, 1, 4]));
    expect(r.commandes).toEqual([
      { name: 'Article 5', shop: 'Chez Léa', productId: 5, companyId: 9, qty: 2, price: 1.5 },
      { name: 'Article 8', shop: 'Chez Léa', productId: 8, companyId: 9, qty: 1, price: 4 },
    ]);
    expect(r.restants).toEqual([livre]);
  });
  test('article ajouté depuis dans la même boutique, ou même produit ailleurs : reste', () => {
    const gateau = { ...pain, name: 'Gâteau', productId: 7 };
    const ailleurs = { ...pain, companyId: 4 };
    const r = separerArticlesPayes([gateau, pain, ailleurs], { 0: true }, ord, lignes([5, 2]));
    expect(r.restants).toEqual([gateau, ailleurs]);
  });
  test('options : celle qui a été payée est retirée, pas l autre', () => {
    const s = { ...pain, qty: 1, variant: { id: 1, title: 'S' } };
    const m = { ...pain, qty: 1, variant: { id: 2, title: 'M' } };
    const paye = { ...ord, options: [{ productId: 5, option: 'id:2', qty: 1 }] };
    expect(separerArticlesPayes([s, m], { 0: true }, paye, lignes([5, 1])).restants).toEqual([s]);
    expect(separerArticlesPayes([s], { 0: true }, paye, lignes([5, 1])).restants).toEqual([s]);
  });
  test('cadeau à 0 € : inscrit, un article acheté du même produit reste', () => {
    const r = separerArticlesPayes([pain], { 0: true }, ord, lignes([5, 1, 0]));
    expect(r.commandes).toHaveLength(1);
    expect(r.restants).toEqual([pain]);
  });
  test('détail sans ligne : rien n est retiré', () => {
    expect(separerArticlesPayes([pain], { 0: true }, ord, null)).toEqual({ commandes: [], restants: [pain], coches: { 0: true } });
  });
});

test('inscrireUneFois : une commande déjà dans l historique n est pas ajoutée deux fois', () => {
  const c = { id: 2, marketplaceOrderIds: ['C9'] };
  expect(inscrireUneFois([{ id: 1 }], c)).toEqual([c, { id: 1 }]);
  expect(inscrireUneFois([{ id: 1, marketplaceOrderIds: ['C9'] }], c)).toBeNull();
});
