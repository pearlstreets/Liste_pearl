// Livraison : une course dont le paiement a commencé n'est jamais refaite, même si le panier a changé depuis.
import fs from 'fs';
import path from 'path';
import { relireCourse, suiteDeLaCourse, DELAI_CONFIRMATION_MS } from '../lib/tunnelRetrait';

const T = 1800000000000;
const maintenant = () => T;
const detail = (o) => ({ status: true, data: { is_paid: false, status: 'awaiting_payment', items: [], ...o } });
const services = (details, reponse) => ({ maintenant, lireDetail: async (id) => details[id], payer: jest.fn(async () => reponse) });
const suite = async (orders, details, { entamee, reponse } = {}) => {
  const bilan = await relireCourse(orders, services(details, reponse));
  return { bilan, suite: suiteDeLaCourse(bilan, entamee, maintenant) };
};
const essai = (o) => ({ le: T - 1000, carte: 'pm', ...o });

test('app fermée juste après le débit : la course est terminée, pas refaite', async () => {
  const r = await suite([{ orderId: 'A', tentative: essai({ intention: 'pi' }) }], { A: detail({ is_paid: true }) });
  expect(r.suite).toBe('finaliser');
});
test('débit réussi chez Stripe mais pas encore noté : relu, puis terminé', async () => {
  const r = await suite([{ orderId: 'A', tentative: essai({ intention: 'pi' }) }], { A: detail() }, { reponse: { status: true, data: { status: 'succeeded' } } });
  expect(r.suite).toBe('finaliser');
});
test('une boutique payée sur deux : seule l’autre reste à payer', async () => {
  const r = await suite([{ orderId: 'B' }], { B: detail() }, { entamee: true });
  expect(r.suite).toBe('terminer');
  expect(r.bilan.aPayer).toEqual([{ orderId: 'B' }]);
  const deux = await suite([{ orderId: 'A', tentative: essai() }, { orderId: 'B' }], { A: detail({ is_paid: true }), B: detail() });
  expect(deux.suite).toBe('terminer');
  expect(deux.bilan.aPayer.map((o) => o.orderId)).toEqual(['B']);
});
test('boutique restante annulée : la part payée est gardée', async () => {
  const r = await suite([{ orderId: 'B' }], { B: detail({ status: 'cancelled' }) }, { entamee: true });
  expect(r.suite).toBe('finaliser');
  expect(r.bilan.mortes).toHaveLength(1);
});
test('issue inconnue ou serveur muet : on attend, rien de nouveau', async () => {
  expect((await suite([{ orderId: 'A', tentative: essai() }], { A: detail() })).suite).toBe('attendre');
  expect((await suite([{ orderId: 'A', tentative: essai() }], {})).suite).toBe('attendre');
  const banque = { reponse: { status: true, data: { status: 'requires_action' } } };
  expect((await suite([{ orderId: 'A', tentative: essai({ intention: 'pi', secret: 's' }) }], { A: detail() }, banque)).suite).toBe('attendre');
});
test('rien n’a été débité : une nouvelle commande est permise', async () => {
  const refus = { reponse: { status: true, data: { status: 'requires_payment_method' } } };
  expect((await suite([{ orderId: 'A', tentative: essai({ intention: 'pi' }) }], { A: detail() }, refus)).suite).toBe('refaire');
  expect((await suite([{ orderId: 'A', tentative: { le: T - DELAI_CONFIRMATION_MS } }], { A: detail() })).suite).toBe('refaire');
});
test('écran : la course est relue avant toute création, avec ses propres articles', () => {
  const src = fs.readFileSync(path.join(__dirname, '../screens/cart/CartScreen.js'), 'utf8');
  const relue = src.indexOf('await reprendreCourse()');
  expect(relue).toBeGreaterThan(0);
  expect(relue).toBeLessThan(src.indexOf('const gardees = await reprendreEnAttente()'));
  expect(relue).toBeLessThan(src.indexOf('dres = await createDeliveryOrder('));
  expect(src).toContain("if (mode === 'delivery' && !course)");
  expect(src).toContain('articles: sel, frais: fraisLivraison || 0');
});
