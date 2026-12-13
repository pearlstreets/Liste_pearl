// Liens profonds pearl-list:// (screens/accueil/liens.js) : lecture pure des liens et des données de push.
import { analyserLien, analyserDonneesPush } from '../screens/accueil/liens';

describe('analyserLien', () => {
  test('pages avec identifiant', () => {
    expect(analyserLien('pearl-list://recette/abc-12')).toEqual({ type: 'recette', id: 'abc-12' });
    expect(analyserLien('pearl-list://boutique/42')).toEqual({ type: 'boutique', id: '42' });
    expect(analyserLien('pearl-list://commande/1765000000000')).toEqual({
      type: 'commande',
      id: '1765000000000',
    });
  });
  test('pages sans identifiant', () => {
    expect(analyserLien('pearl-list://seance')).toEqual({ type: 'seance' });
    expect(analyserLien('pearl-list://liste')).toEqual({ type: 'liste' });
    expect(analyserLien('pearl-list://accueil')).toEqual({ type: 'accueil' });
  });
  test('variantes tolérées : barres en trop, requête, majuscules, chemin sans schéma', () => {
    expect(analyserLien('pearl-list:///recette/12/')).toEqual({ type: 'recette', id: '12' });
    expect(analyserLien('PEARL-LIST://Boutique/7?utm=x#a')).toEqual({ type: 'boutique', id: '7' });
    expect(analyserLien('recette/12')).toEqual({ type: 'recette', id: '12' });
    expect(analyserLien('/seance')).toEqual({ type: 'seance' });
    expect(analyserLien('pearl-list://recipe/9')).toEqual({ type: 'recette', id: '9' });
    expect(analyserLien('pearl-list://s%C3%A9ance')).toEqual({ type: 'seance' });
  });
  test('liens gérés ailleurs : ignorés', () => {
    expect(analyserLien('pearl-list://partage')).toBeNull();
    expect(analyserLien('pearl-list://connexion-pearlstreets?code=a&state=b')).toBeNull();
    expect(analyserLien('pearl-list://stripe-redirect')).toBeNull();
  });
  test('refusés : autre schéma, identifiant absent ou invalide, chemin en trop', () => {
    expect(analyserLien('https://evil.test/pearl-list://recette/1')).toBeNull();
    expect(analyserLien('https://pearlstreets.com/recette/1')).toBeNull();
    expect(analyserLien('pearl-list://recette')).toBeNull();
    expect(analyserLien('pearl-list://recette/')).toBeNull();
    expect(analyserLien('pearl-list://recette/a b')).toBeNull();
    expect(analyserLien('pearl-list://recette/%E0%A4%A')).toBeNull();
    expect(analyserLien('pearl-list://recette/1/2')).toBeNull();
    expect(analyserLien('pearl-list://seance/3')).toBeNull();
    expect(analyserLien('pearl-list://boutique/' + 'x'.repeat(81))).toBeNull();
    expect(analyserLien('')).toBeNull();
    expect(analyserLien(null)).toBeNull();
    expect(analyserLien(42)).toBeNull();
  });
});

describe('analyserDonneesPush', () => {
  test('data.url prioritaire', () => {
    expect(analyserDonneesPush({ url: 'pearl-list://recette/5', screen: 'liste' })).toEqual({
      type: 'recette',
      id: '5',
    });
  });
  test('data.url invalide : data.screen repris', () => {
    expect(analyserDonneesPush({ url: 'https://x.test', screen: 'seance' })).toEqual({
      type: 'seance',
    });
  });
  test('data.screen et son identifiant', () => {
    expect(analyserDonneesPush({ screen: 'recette', recipe_id: 'r1' })).toEqual({
      type: 'recette',
      id: 'r1',
    });
    expect(analyserDonneesPush({ screen: 'shop', shop_id: 3 })).toEqual({
      type: 'boutique',
      id: '3',
    });
    expect(
      analyserDonneesPush({ screen: 'commande', order_id: '', client_order_id: '99' })
    ).toEqual({ type: 'commande', id: '99' });
    expect(analyserDonneesPush({ screen: 'Liste' })).toEqual({ type: 'liste' });
  });
  test('rien d exploitable : null', () => {
    expect(analyserDonneesPush({ screen: 'recette' })).toBeNull();
    expect(analyserDonneesPush({ screen: 'inconnu', id: '1' })).toBeNull();
    expect(analyserDonneesPush({ route: 'commande' })).toBeNull();
    expect(analyserDonneesPush(null)).toBeNull();
  });
});
