// « Recommander » une commande revenue du serveur : catégorie gardée, option redemandée.
import { commandeDepuisServeur, fusionnerHistorique } from '../lib/historiqueServeur';
import { avecOptions, optionsManquantes, choisirOption } from '../lib/recommander';

const srv = { order_id: 12, status: 'completed', category_slug: 'food_drink', company: { company_id: 9, company_name: 'Léa' }, products: [{ product_id: 5, product_name: 'Soupe', price: 4, quantity: 1 }] };

test('la catégorie du serveur suit chaque article', () => {
  expect(commandeDepuisServeur(srv).items[0].category).toBe('food_drink');
  expect(commandeDepuisServeur({ ...srv, category_slug: null }).items[0]).not.toHaveProperty('category');
});
test('commande déjà enregistrée sans catégorie : complétée, le reste intact', () => {
  const vieux = commandeDepuisServeur({ ...srv, category_slug: undefined });
  const r = fusionnerHistorique([vieux], [srv]);
  expect(r.change).toBe(true);
  expect(r.liste).toEqual([{ ...vieux, items: [{ ...vieux.items[0], category: 'food_drink' }] }]);
  expect(fusionnerHistorique(r.liste, [srv]).change).toBe(false);
});

describe('options à redemander', () => {
  const art = { id: 0, name: 'Robe', productId: 5, companyId: 9, selected: true };
  const o = (id, title, stock = null) => ({ id, title, stock });
  test('une seule option : prise d office ; plusieurs : à choisir', () => {
    expect(avecOptions([art], { 5: { options: [o('a', 'Unique')] } })[0].variant).toEqual({ id: 'a', title: 'Unique' });
    const deux = avecOptions([art], { 5: { options: [o('a', 'S'), o('b', 'M')] } });
    expect(optionsManquantes(deux)).toEqual(['Robe']);
    const choisi = choisirOption(deux, 0, o('b', 'M'));
    expect(choisi[0].variant).toEqual({ id: 'b', title: 'M' });
    expect(optionsManquantes(choisi)).toEqual([]);
  });
  test('sans option, inconnu, non coché ou déjà choisi : rien à demander', () => {
    expect(avecOptions([art], { 5: { options: [] } })).toEqual([art]);
    expect(avecOptions([art], { 5: null })).toEqual([art]);
    const v = { ...art, variant: { id: 'z', title: 'L' } };
    expect(avecOptions([v], { 5: { options: [o('a', 'S'), o('b', 'M')] } })).toEqual([v]);
    expect(optionsManquantes([{ ...art, selected: false, options: [o('a', 'S'), o('b', 'M')] }])).toEqual([]);
  });
});
