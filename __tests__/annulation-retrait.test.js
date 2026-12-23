// Annulation d'une commande en retrait / drive par le client.
import { annulationRetraitPossible, lireAnnulationRetrait, bilanAnnulation, lireApercu, etatDetail } from '../lib/annulationRetrait';

jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(() => Promise.resolve()), getItem: jest.fn(() => Promise.resolve(JSON.stringify({ access: 'tok' }))), removeItem: jest.fn(),
}));
jest.mock('../services/config', () => ({ CONFIG: { API_URL: 'https://api.test/api/v1' } }));

const cmd = { id: 1, mode: 'collect', marketplaceOrderIds: ['ABC'] };
const s = (status, o = {}) => ({ ABC: { status, payee: true, mode: 'click_collect', ...o } });

describe('annulationRetraitPossible', () => {
  test('commande payée pas encore préparée', () => {
    expect(annulationRetraitPossible(cmd, s('pending'))).toBe(true);
    expect(annulationRetraitPossible(cmd, s('confirmed'))).toBe(true);
  });
  test('en préparation, finie, remboursée, statut inconnu, livraison, refus déjà reçu : non', () => {
    ['processing', 'ready', 'completed', 'fulfilled', 'cancelled', 'refunded', 'partially_refunded', 'awaiting_payment', 'preparing', ''].forEach((x) =>
      expect(annulationRetraitPossible(cmd, s(x))).toBe(false));
    expect(annulationRetraitPossible(cmd, s('pending', { remboursee: true }))).toBe(false);
    expect(annulationRetraitPossible(cmd, {})).toBe(false);
    expect(annulationRetraitPossible({ ...cmd, mode: 'delivery' }, s('pending'))).toBe(false);
    expect(annulationRetraitPossible({ ...cmd, cancelRefused: true }, s('pending'))).toBe(false);
    expect(annulationRetraitPossible({ ...cmd, annulee: true }, s('pending'))).toBe(false);
    expect(annulationRetraitPossible({ ...cmd, marketplaceOrderIds: [] }, s('pending'))).toBe(false);
    expect(annulationRetraitPossible(null, null)).toBe(false);
  });
  test('seulement si le détail du serveur confirme un retrait ou un drive', () => {
    const lu = (delivery_method, plus) => ({ ABC: etatDetail({ status: true, data: { raw_status: 'new order', is_paid: true, delivery_method, ...plus } }) });
    expect(annulationRetraitPossible(cmd, lu('click_collect'))).toBe(true);
    expect(annulationRetraitPossible(cmd, lu('click_collect', { drive: { plaque: 'AB' } }))).toBe(true);
    ['onsite', 'download', 'delivery_pearl', 'delivery_self', '', null, undefined].forEach((m) =>
      expect(annulationRetraitPossible(cmd, lu(m))).toBe(false));
  });
  test('deux boutiques : chacune doit être un retrait', () => {
    const deux = { ...cmd, marketplaceOrderIds: ['ABC', 'DEF'] };
    expect(annulationRetraitPossible(deux, { ...s('pending'), DEF: { status: 'pending', payee: true, mode: 'click_collect' } })).toBe(true);
    expect(annulationRetraitPossible(deux, { ...s('pending'), DEF: { status: 'pending', payee: true, mode: 'onsite' } })).toBe(false);
  });
});

test('etatDetail : statut réel lu dans le détail serveur', () => {
  expect(etatDetail({ status: true, data: { status: 'Pending', is_paid: true, is_refunded: false, delivery_method: 'Click_Collect' } })).toEqual({ status: 'pending', payee: true, remboursee: false, mode: 'click_collect' });
  expect(etatDetail({ status: false })).toBeNull();
});

describe('réponse du serveur', () => {
  test.each([
    ['preparation_started', 'cancel.tooLate'], ['cancellation_deadline_passed', 'cancel.delaiPasse'],
    ['order_not_cancellable', 'cancel.dejaTerminee'], ['delivery_in_progress', 'cancel.dejaPartie'],
  ])('%s -> %s, sans nouvel essai', (reason, cle) => {
    expect(lireAnnulationRetrait({ status: false, reason })).toEqual({ ok: false, cle, definitif: true });
  });
  test('refus sans motif : nouvel essai possible', () => {
    [{ status: false, statusCode: 404 }, null, {}].forEach((r) => expect(lireAnnulationRetrait(r)).toEqual({ ok: false, cle: 'cancel.failed', definitif: false }));
  });
  test('remboursement : seulement ce qui est vrai', () => {
    const r = (refund) => lireAnnulationRetrait({ status: true, refund });
    expect(r({ attempted: true, ok: true, refunded_amount: '12.50' })).toEqual({ ok: true, cle: 'cancel.rembourse', montant: 12.5 });
    expect(r({ attempted: false, ok: true, refunded_amount: 0 })).toEqual({ ok: true, cle: 'cancel.sansRemboursement', montant: 0 });
    expect(r({ attempted: true, ok: false, error: 'x' }).cle).toBe('cancel.remboursementEnAttente');
    expect(r({ ok: false, admin_review: true }).cle).toBe('cancel.remboursementEnAttente');
    expect(r(undefined).cle).toBe('cancel.annulee');
    expect(r({ ok: true, attempted: true }).cle).toBe('cancel.annulee');
  });
});

test('plusieurs commandes : montants additionnés, le moins bon résultat est annoncé', () => {
  const a = { ok: true, cle: 'cancel.rembourse', montant: 5 };
  expect(bilanAnnulation([a, { ...a, montant: 2 }])).toEqual({ ok: true, cle: 'cancel.rembourse', montant: 7 });
  expect(bilanAnnulation([a, { ok: true, cle: 'cancel.remboursementEnAttente', montant: null }]).cle).toBe('cancel.remboursementEnAttente');
  expect(bilanAnnulation([a, { ok: false, cle: 'cancel.tooLate', definitif: true }])).toEqual({ ok: false, cle: 'cancel.partielle', definitif: false });
  expect(bilanAnnulation([])).toEqual({ ok: false, cle: 'cancel.failed', definitif: false });
});

test('aperçu avant confirmation : montant du serveur, sinon texte neutre', () => {
  const p = (data) => ({ status: true, data });
  expect(lireApercu([p({ refund_amount: '8.00' })])).toEqual({ cle: 'cancel.confirmMontant', montant: 8 });
  expect(lireApercu([p({ refund_amount: '0.00' })])).toEqual({ cle: 'cancel.confirmSans', montant: 0 });
  [[p(null)], [null], [], [p({ refund_amount: 'x' })], [p({ refund_amount: '8' }), null]].forEach((l) => expect(lireApercu(l).cle).toBe('cancel.confirmNeutre'));
});

describe('services', () => {
  const { annulerCommandeRetrait, apercuAnnulation } = require('../services/orders');
  afterEach(() => { delete global.fetch; });
  test('routes appelées', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{"status":true}'), json: () => Promise.resolve({ status: true }) }));
    await annulerCommandeRetrait('AB C');
    expect(global.fetch.mock.calls[0][0]).toBe('https://api.test/api/v1/users/orders/cancel/AB%20C/');
    expect(global.fetch.mock.calls[0][1].method).toBe('POST');
    await apercuAnnulation('ABC');
    expect(global.fetch.mock.calls[1][0]).toBe('https://api.test/api/v1/users/cancellation-preview/order/ABC/');
  });
});
