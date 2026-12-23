// La vraie raison d'un refus de commande : article et boutique nommés.
import { messageRefus, stockDuRefus } from '../lib/refusCommande';

const it1 = { name: 'Robe', productId: 5, qty: 3, variant: { id: 'a', title: 'S' } };
const m = (reason, ctx = {}) => messageRefus({ status: false, reason }, { boutique: 'Chez Léa', article: it1, ...ctx });

test.each([
  ['shop_on_vacation', 'refus.boutiqueFermee'], ['shop_suspended', 'refus.boutiqueIndisponible'], ['shop_not_claimed', 'refus.boutiqueIndisponible'],
  ['product_sales_closed', 'refus.boutiqueIndisponible'], ['shop_payments_not_ready', 'refus.boutiqueIndisponible'],
  ['click_collect_unavailable', 'refus.retraitArticle'], ['variant_required', 'refus.option'], ['variant_unavailable', 'refus.option'],
  ['product_unavailable', 'refus.articleIndisponible'], ['on_quote_only', 'refus.articleHorsApp'], ['customization_incomplete', 'refus.articleHorsApp'],
  ['order_minimum_not_reached', 'refus.minimum'], ['alcool_verification_age_requise', 'refus.alcool'], ['slot_unavailable', 'refus.creneau'],
  ['promo_code_refused', 'commande.codeRefuse'], ['onsite_only_no_purchase', 'cart.onsiteOnly'],
])('%s -> %s', (reason, cle) => {
  expect(m(reason).cle).toBe(cle);
  expect(m(reason).params).toEqual({ article: 'Robe (S)', boutique: 'Chez Léa' });
});

test('sans article connu : message de la boutique, jamais un nom vide', () => {
  expect(m('product_unavailable', { article: null }).cle).toBe('refus.autre');
  expect(m('variant_required', { article: null, articles: [it1] }).params.article).toBe('Robe (S)');
});
test('retrait fermé sans article précis : message de la boutique', () => {
  expect(m('click_collect_unavailable', { article: null, articles: [it1, { name: 'Sac' }] }).cle).toBe('refus.retraitIndisponible');
});
test('motif inconnu ou absent', () => {
  expect(m('nouveau_motif').cle).toBe('refus.autre');
  expect(messageRefus(null, {}).cle).toBe('cart.orderCreateFailed');
});

describe('stockDuRefus', () => {
  test('ajout épuisé : article écarté', () => {
    expect(stockDuRefus({ status: false, reason: 'out_of_stock', epuise: true }, { article: it1 })).toEqual({
      epuise: true, manques: [], exclus: [{ productId: '5', name: 'Robe', requested: 3, qty: 0, variant: it1.variant }] });
  });
  test('il en reste : quantité ramenée', () => {
    expect(stockDuRefus({ reason: 'out_of_stock', quantite_retenue: 1 }, { article: it1 })).toEqual({
      epuise: false, exclus: [], manques: [{ productId: '5', available: 1, variant: it1.variant }] });
  });
  test('création : manques du serveur, sinon toute la boutique épuisée', () => {
    expect(stockDuRefus({ reason: 'out_of_stock', shortages: [{ product_id: 5, available: 2 }] }, { articles: [it1] }).manques).toEqual([{ productId: '5', available: 2, variant: null }]);
    expect(stockDuRefus({ reason: 'out_of_stock', epuise: true }, { articles: [it1] }).exclus).toHaveLength(1);
  });
  test('autre motif : null', () => { expect(stockDuRefus({ reason: 'x' }, {})).toBeNull(); expect(stockDuRefus(null, {})).toBeNull(); });
});
