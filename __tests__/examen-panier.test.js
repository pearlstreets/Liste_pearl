// Examen du panier : réception changée après « Annuler » au paiement, article retiré puis remis, textes d'échec.
import fs from 'fs';
import path from 'path';

const mockStore = {};
const mockS = { lignes: [], suivant: 100, envois: [], panne: false };
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k) => (k in mockStore ? mockStore[k] : null)),
  setItem: jest.fn(async (k, v) => { mockStore[k] = v; }),
}));
jest.mock('react-native', () => ({ DeviceEventEmitter: { emit: jest.fn() } }));
jest.mock('../services/api', () => ({ getTokens: jest.fn(async () => ({ access: 'x' })) }));
jest.mock('../services/secureStorage', () => ({ getSecureItem: jest.fn(async () => JSON.stringify({ id: '7' })) }));
jest.mock('../services/orders', () => ({ getDetailCommandeServeur: jest.fn(async () => null) }));
jest.mock('../services/payment', () => ({
  getMyCartsApi: jest.fn(async () => (mockS.panne ? { status: false, statusCode: 500 } : { status: true, data: mockS.lignes.length ? [{
    company: { company_id: 9, store_id: 90, company_name: 'Boutique 9' }, category_id: 1, category_slug: 'product_purchase', order_type_key: 2, total_price: 0,
    items: mockS.lignes.map((l) => ({ id: l.id, quantity: l.qty, supplements_total: 0, selected_customizations: l.choix || [], product: { id: l.product, product_name: `Produit ${l.product}`, price: 2 } })),
  }] : [] })),
  addToCartApi: jest.fn(async (c) => {
    if (mockS.panne) throw new Error('network');
    mockS.envois.push(c);
    let l = c.cart_id != null ? mockS.lignes.find((x) => x.id === c.cart_id) : mockS.lignes.find((x) => x.product === c.product_id);
    if (!l) { l = { id: (mockS.suivant += 1), product: c.product_id }; mockS.lignes.push(l); }
    l.qty = c.quantity;
    if (!l.qty) mockS.lignes = mockS.lignes.filter((x) => x !== l);
    return { status: true, statusCode: 200 };
  }),
}));

import { empreinteReception, receptionARefaire, ligneARemettre, ajouterAuPanier, annulerEcartees, courseEcartee } from '../lib/panier';
import { etatCommande, relireEnAttente, relireCourse, suiteDeLaCourse } from '../lib/tunnelRetrait';
import { articlesDeLaBoutique } from '../lib/commandeRetrait';
import { modifierPanier, synchroniser } from '../lib/panierServeur';
import { retirerArticle } from '../screens/cart/parcours/logique';

const lire = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const ecran = lire('screens/cart/CartScreen.js');
const panier = () => JSON.parse(mockStore.KEY_CART || '[]');

describe('réception changée après « Annuler » au paiement', () => {
  const choix = { livraison: true, jour: '2026-12-24', creneau: '10h00 - 10h30', adresseId: 3, adresse: '1 rue A', pourboire: 2, instructions: 'Code 12' };
  const avant = empreinteReception(choix);
  const course = { orders: [{ orderId: 'A' }, { orderId: 'B' }], reception: avant };

  test.each([
    ['jour', { jour: '2026-12-25' }], ['créneau', { creneau: '11h00 - 11h30' }], ['adresse', { adresseId: 4 }],
    ['adresse corrigée', { adresse: '1 bis rue A' }], ['pourboire', { pourboire: 0 }], ['instructions', { instructions: '' }],
  ])('%s : refaite, jamais après un débit tenté ou une part payée', (_nom, change) => {
    const apres = empreinteReception({ ...choix, ...change });
    expect(receptionARefaire(course, apres)).toBe(true);
    expect(receptionARefaire({ ...course, entamee: true }, apres)).toBe(false);
    expect(receptionARefaire({ ...course, orders: [{ orderId: 'A' }, { orderId: 'B', tentative: { le: 1 } }] }, apres)).toBe(false);
    expect(receptionARefaire({ orderId: 'A', reception: avant, tentative: { le: 1 } }, apres)).toBe(false);
  });
  test('rien de changé, ou commande d’une version précédente : la même est reprise', () => {
    expect(receptionARefaire(course, empreinteReception({ ...choix }))).toBe(false);
    expect(receptionARefaire({ orders: course.orders }, avant)).toBe(false);
    expect(receptionARefaire(null, avant)).toBe(false);
  });
  test('retrait : seuls le jour et le créneau comptent', () => {
    const r = { ...choix, livraison: false };
    expect(empreinteReception({ ...r, adresseId: 8, pourboire: 5, instructions: 'x' })).toBe(empreinteReception(r));
    expect(empreinteReception({ ...r, creneau: '11h00 - 11h30' })).not.toBe(empreinteReception(r));
  });
  test('écran : décidé après la relecture du serveur, avant toute nouvelle course', () => {
    const ordre = ['receptionARefaire(p, reception)', 'await relireCourse(p.orders', 'await courseEcartee(p.orderId, cancelDelivery)', 'await reprendreCourse()', "if (etat === 'payee')", 'dres = await createDeliveryOrder('].map((x) => ecran.indexOf(x));
    expect(ordre.every((x) => x > 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
  });
  test('le pourboire ne dépend plus des changements du panier', () => {
    expect(ecran).not.toContain('keepTipRef');
    expect(ecran.match(/setDeliveryTip\(0\)/g).length).toBeGreaterThanOrEqual(4);
  });
});

describe('retrait : commandes écartées annulées avant d’en recréer', () => {
  const detail = (raw_status, is_paid = false) => ({ status: true, data: { raw_status, is_paid } });
  const essai = (annuler, lireDetail = async () => { throw new Error('réseau'); }) => annulerEcartees([{ orderId: 'A' }], { annuler, lireDetail, etat: etatCommande });
  const refus = async () => ({ status: false, reason: 'order_not_cancellable' });

  test('annulation confirmée : oubliée, sans relecture', async () => {
    const lire = jest.fn();
    expect(await essai(async () => ({ status: true }), lire)).toEqual([]);
    expect(lire).not.toHaveBeenCalled();
  });
  test('déjà annulée, inexistante, ou réponse perdue après l’annulation : oubliée', async () => {
    expect(await essai(refus, async () => detail('cancelled'))).toEqual([]);
    expect(await essai(async () => ({ status: false, statusCode: 404 }), async () => ({ status: false, statusCode: 404 }))).toEqual([]);
    expect(await essai(async () => { throw new Error('délai'); }, async () => detail('cancelled'))).toEqual([]);
  });
  test('refus, délai, réponse illisible ou commande payée : gardée', async () => {
    expect(await essai(refus, async () => detail('awaiting_payment'))).toHaveLength(1);
    expect(await essai(refus, async () => detail('paid', true))).toHaveLength(1);
    expect(await essai(async () => { throw new Error('délai'); })).toHaveLength(1);
    expect(await essai(async () => null, async () => null)).toHaveLength(1);
  });
  test('plusieurs boutiques : seule la non confirmée reste', async () => {
    const annuler = async (id) => { if (id === 'B') throw new Error('délai'); return { status: true }; };
    expect(await annulerEcartees([{ orderId: 'A' }, { orderId: 'B' }, { orderId: 'C' }], { annuler, lireDetail: async () => null, etat: etatCommande })).toEqual([{ orderId: 'B' }]);
  });

  // Vraie fonction de l'écran, exécutée avec ses services remplacés.
  const reprendre = async ({ ordre = {}, annulation, creneau = '11h', etatServeur = 'awaiting_payment', payer = null, signature = 'S', attente: posee, deCote = [] }) => {
    const code = ecran.split('const reprendreEnAttente = React.useCallback(')[1].split('\n  }, [enregistrerCommandePayee')[0] + '\n  }';
    const attente = posee || { orders: [{ orderId: 'A', companyId: 9, reception: '10h', ...ordre }], sig: 'S' };
    const ref = { current: attente };
    const vus = { popups: [], annulations: [], ref, suspens: deCote, ecrits: [] };
    const S = {
      lotPayeRef: { current: null }, pendingPaymentRef: ref, cartItemsRef: { current: [{ productId: 5, companyId: 9, qty: 1, price: 2 }] }, selectedCartRef: { current: { 0: true } },
      lireSuspens: async () => vus.suspens, majSuspens: async (l) => { vus.suspens = l; }, signaturePanier: () => signature, modeSignature: 'collect', orderMode: 'collect', reception: creneau,
      relireEnAttente,
      getDetailCommandeServeur: async () => ({ ...detail(etatServeur), data: { ...detail(etatServeur).data, items: [{ product_id: 5, quantity: 1, unit_price: 2 }] } }), payOrderApi: payer, getSavedCardsApi: async () => [],
      receptionARefaire, annulerEcartees, etatCommande,
      annulerCommandeRetrait: async (id) => { vus.annulations.push([id, ref.current.orders.length]); return annulation(id); },
      majEnAttente: (x) => { ref.current = x; }, AsyncStorage: { setItem: async (k, v) => { vus.ecrits.push(v); }, removeItem: async () => {} }, KEY_PENDING_PAYMENT: 'K',
      articlesDeLaBoutique, setSelectedCart: () => {}, loadOrders: () => {}, setPopup: () => {}, t: (k) => k,
      direPanierAVerifier: (c) => vus.popups.push(c), enregistrerCommandePayee: async () => true, onCardPaySuccess: async () => {},
    };
    vus.rendu = await new Function(...Object.keys(S), `return (${code});`)(...Object.values(S))();
    return vus;
  };
  test('écran : annulée, encore en attente pendant l’appel, puis recréation permise', async () => {
    const v = await reprendre({ annulation: async () => ({ status: true }) });
    expect([v.annulations, v.rendu, v.ref.current, v.popups]).toEqual([[['A', 1]], [], null, []]);
  });
  test('écran : annulation en échec, attente gardée et tap arrêté', async () => {
    const v = await reprendre({ annulation: async () => { throw new Error('délai'); } });
    expect([v.rendu, v.popups]).toEqual([null, ['reseau']]);
    expect(v.ref.current.orders.map((o) => o.orderId)).toEqual(['A']);
  });
  test('écran : débit tenté qui peut encore aboutir, le tap s’arrête, rien n’est annulé ni recréé', async () => {
    const tentative = { le: Date.now(), intention: 'pi_1', secret: 's', carte: 'pm_1' };
    const v = await reprendre({ ordre: { tentative }, payer: async () => ({ status: false, data: { status: 'requires_action' } }), annulation: async () => ({ status: true }) });
    expect([v.annulations, v.rendu]).toEqual([[], null]);
  });
  test('écran : débit tenté mais sans suite, l’ancienne est annulée puis refaite au nouveau créneau', async () => {
    const v = await reprendre({ ordre: { tentative: { le: 1, intention: 'pi_1', carte: 'pm_1' } }, payer: async () => ({ status: false, data: { status: 'canceled' } }), annulation: async () => ({ status: true }) });
    expect([v.annulations.length, v.rendu, v.ref.current]).toEqual([1, [], null]);
  });
  test('écran : panier changé, l’ancienne commande impayée est annulée aussi', async () => {
    const v = await reprendre({ creneau: '10h', signature: 'AUTRE', annulation: async () => ({ status: true }) });
    expect([v.annulations.length, v.rendu]).toEqual([1, []]);
  });
  test('écran : annulation jamais confirmée, l’ancienne n’est plus jamais reprise ni débitée', async () => {
    const v = await reprendre({ annulation: async () => { throw new Error('délai'); } });
    expect(v.ref.current.orders[0].aAnnuler).toBe(true);
    // Retour au premier créneau : tout semble exact, mais elle reste à annuler.
    const w = await reprendre({ attente: v.ref.current, creneau: '10h', annulation: async () => ({ status: true }) });
    expect([w.annulations.length, w.rendu, w.ref.current]).toEqual([1, [], null]);
  });
  test('écran : une course en attente n’est jamais remplacée par une commande de retrait', async () => {
    const course = { _delivery: true, orderId: 'C', sig: 'S', orders: [{ orderId: 'C1' }] };
    const deCote = [{ orderId: 'A', companyId: 9, reception: '10h', mode: 'collect' }];
    const v = await reprendre({ attente: course, deCote, annulation: async () => { throw new Error('délai'); } });
    expect([v.ref.current, v.ecrits]).toEqual([course, []]);
    expect(v.suspens).toEqual([{ ...deCote[0], aAnnuler: true }]);
    const w = await reprendre({ attente: course, deCote: v.suspens, annulation: async () => ({ status: true }) });
    expect([w.ref.current, w.suspens, w.rendu]).toEqual([course, [], []]);
  });

  // Vraie reprise de course de l'écran, jusqu'à la décision d'annuler.
  const reprendreLaCourse = async ({ details, creneau = '11h', signature = 'S', annuler = async () => ({ status: 'success' }) }) => {
    const code = ecran.split('const reprendreCourse = React.useCallback(')[1].split('\n  }, [majEnAttente, modeSignature')[0] + '\n  }';
    const ref = { current: { _delivery: true, orderId: 'C', sig: 'S', reception: '10h', orders: Object.keys(details).map((orderId) => ({ orderId })) } };
    const vus = { annulees: [], popups: [], payes: 0, ref };
    const S = {
      pendingPaymentRef: ref, cartItemsRef: { current: [{ productId: 5, companyId: 9 }] }, selectedCartRef: { current: { 0: true } },
      signaturePanier: () => signature, modeSignature: 'delivery', reception: creneau, receptionARefaire, relireCourse, suiteDeLaCourse, courseEcartee,
      getDetailCommandeServeur: async (id) => details[id], payOrderApi: null, getSavedCardsApi: async () => [],
      cancelDelivery: async (id) => { vus.annulees.push(id); return annuler(); }, majEnAttente: (x) => { ref.current = x; },
      direPanierAVerifier: (c) => vus.popups.push(c), setPopup: (p) => vus.popups.push(p.message), t: (k) => k,
      courseDepuisServeur: () => ({ articles: [{ productId: 5 }], frais: 0 }), articlesNonPayes: () => [], fraisLivraison: 0, selectedSlot: '', deliveryAddress: '', selectedAddressId: 1,
      setConfirmVisible: () => {}, planifier: () => {}, setCardModalVisible: () => {}, setSelectedCart: () => {}, setDeliveryTip: () => {}, loadOrders: () => {},
      onCardPaySuccess: async () => { vus.payes += 1; },
    };
    vus.rendu = await new Function(...Object.keys(S), `return (${code});`)(...Object.values(S))();
    return vus;
  };
  test.each([['adresse ou créneau changé', {}], ['panier changé', { creneau: '10h', signature: 'AUTRE' }]])('livraison, %s : impayée, annulée puis refaite', async (_nom, cas) => {
    const v = await reprendreLaCourse({ ...cas, details: { A: detail('awaiting_payment') } });
    expect([v.annulees, v.rendu, v.ref.current]).toEqual([['C'], false, null]);
  });
  test('livraison : payée ailleurs, jamais annulée ; elle est inscrite', async () => {
    const v = await reprendreLaCourse({ details: { A: detail('pending', true) } });
    expect([v.annulees, v.rendu, v.payes]).toEqual([[], true, 1]);
    const deux = await reprendreLaCourse({ details: { A: detail('pending', true), B: detail('awaiting_payment') } });
    expect(deux.annulees).toEqual([]);
  });
  test('livraison : serveur muet ou annulation en échec, rien n’est refait et la course est gardée', async () => {
    const muet = await reprendreLaCourse({ details: { A: null } });
    expect([muet.annulees, muet.rendu, muet.ref.current.orderId, muet.popups]).toEqual([[], true, 'C', ['refus.verification']]);
    const echec = await reprendreLaCourse({ details: { A: detail('awaiting_payment') }, annuler: async () => { throw new Error('délai'); } });
    expect([echec.rendu, echec.ref.current.orderId, echec.popups]).toEqual([true, 'C', ['reseau']]);
  });
  test('livraison : rien de changé, la même course est rouverte sans relecture', async () => {
    const v = await reprendreLaCourse({ creneau: '10h', details: { A: detail('awaiting_payment') } });
    expect([v.annulees, v.rendu, v.ref.current.orderId]).toEqual([[], false, 'C']);
  });
  test('écran : créneau inchangé, rien n’est annulé', async () => {
    const v = await reprendre({ creneau: '10h', annulation: async () => ({ status: true }) });
    expect([v.annulations, v.rendu.length]).toEqual([[], 1]);
  });
});

describe('livraison : course écartée seulement si son annulation est sûre', () => {
  const erreur = (status, body) => async () => { throw Object.assign(new Error('x'), { status, body }); };
  test.each([
    ['annulée', async () => ({ status: 'success' }), true],
    ['déjà annulée', erreur(400, { status: 'error', message: 'Cannot cancel a cancelled order' }), true],
    ['inexistante', erreur(404, { status: 'error', message: 'Order not found' }), true],
    ['404 d’un relais', erreur(404, null), false],
    ['déjà livrée', erreur(400, { status: 'error', message: 'Cannot cancel a delivered order' }), false],
    ['en préparation', erreur(409, { status: 'refused', reason: 'already_in_preparation' }), false],
    ['serveur en panne', erreur(503, null), false],
    ['délai dépassé', erreur(undefined, undefined), false],
    ['réponse vide', async () => null, false],
  ])('%s', async (_nom, annuler, attendu) => { expect(await courseEcartee('1', annuler)).toBe(attendu); });
  test('course payée sans article à inscrire : pourboire remis à 0', () => {
    expect(ecran).toMatch(/if \(!articles\.length\) \{\s*majEnAttente\(null\);\s*setDeliveryTip\(0\);/);
  });
});

describe('article retiré puis « Annuler »', () => {
  beforeEach(() => {
    Object.keys(mockStore).forEach((k) => delete mockStore[k]);
    Object.assign(mockS, { suivant: 100, envois: [], panne: false, lignes: [{ id: 11, product: 1, qty: 3, choix: [{ __variant: true, id: 5, title: 'Rouge' }] }] });
  });
  const retirerEtRemettre = async () => {
    const cible = panier()[0];
    await modifierPanier((p) => retirerArticle(p, cible));
    expect(panier()).toEqual([]);
    await modifierPanier((p) => ajouterAuPanier(p, [ligneARemettre(cible)]));
  };

  test('sans réseau puis réseau revenu : une seule ligne, même quantité et même option', async () => {
    await synchroniser();
    mockS.panne = true;
    await retirerEtRemettre();
    await synchroniser();
    expect(panier()).toHaveLength(1);
    expect(panier()[0]).toMatchObject({ productId: 1, qty: 3, variant: { id: 5, title: 'Rouge' } });
    mockS.panne = false;
    await synchroniser();
    expect(mockS.envois.map((e) => [e.cart_id ?? null, e.quantity])).toEqual([[11, 0], [null, 3]]);
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 3]]);
    expect(panier().map((x) => [x.productId, x.qty, x.cartId])).toEqual([[1, 3, 101]]);
  });
  test('retrait déjà envoyé : la ligne est ajoutée de nouveau', async () => {
    await synchroniser();
    const cible = panier()[0];
    await modifierPanier((p) => retirerArticle(p, cible));
    await synchroniser();
    expect(mockS.lignes).toEqual([]);
    await modifierPanier((p) => ajouterAuPanier(p, [ligneARemettre(cible)]));
    await synchroniser();
    expect(mockS.lignes.map((l) => [l.product, l.qty])).toEqual([[1, 3]]);
    expect(panier()).toHaveLength(1);
  });
  test('plat composé, article bloqué ou déjà commandé : pas d’annulation proposée', () => {
    expect(ligneARemettre({ productId: 1, composition: '[1]' })).toBeNull();
    expect(ligneARemettre({ productId: 1, bloque: 'epuise' })).toBeNull();
    expect(ligneARemettre({ productId: 1, commande: 'A' })).toBeNull();
    expect(ligneARemettre(null)).toBeNull();
  });
});

test('réseau absent : jamais « code refusé » ni « Aucune commande »', () => {
  expect(ecran).toContain("message || t(echecReseau ? 'cart.echecReseau' : 'commande.codeRefuse')");
  expect(lire('screens/cart/orders/useCommandes.js')).toContain('setLectureEchouee(!srv && !!(await compteConnecte()))');
  expect(lire('screens/cart/orders/HistoriqueCommandes.js')).toContain("t(lectureEchouee ? 'cart.echecReseau' : 'profile.noOrders')");
});
