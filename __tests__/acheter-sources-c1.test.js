// Acheter > Panier > À acheter (ancien Comparer) : source Ma liste ou Menus (courses du menu), vue des courses, segment d'ouverture.
import {
  SEGMENT_BOUTIQUES,
  SEGMENT_PANIER,
  SOURCE_LISTE,
  SOURCE_MENUS,
  sourceValable,
  sourceDemandee,
  vueDemandee,
  segmentDOuverture,
  routeDOnglet,
} from '../app/onglets';

describe('sourceDemandee', () => {
  test('source donnée par les paramètres', () => {
    expect(sourceDemandee({ segment: 'comparer', source: 'menus' })).toBe(SOURCE_MENUS);
    expect(sourceDemandee({ source: 'liste' })).toBe(SOURCE_LISTE);
  });
  test('Comparer sans source (ancienne route products) : Ma liste', () => {
    expect(sourceDemandee(routeDOnglet('products').params)).toBe(SOURCE_LISTE);
    expect(sourceDemandee({ segment: 'comparer' })).toBe(SOURCE_LISTE);
  });
  test('autre segment ou rien : ne change pas la source', () => {
    expect(sourceDemandee({ segment: 'panier' })).toBe(null);
    expect(sourceDemandee(undefined)).toBe(null);
    expect(sourceDemandee(null)).toBe(null);
  });
  test('source inconnue ignorée', () => {
    expect(sourceValable('x', null)).toBe(null);
    expect(sourceDemandee({ segment: 'boutiques', source: 'x' })).toBe(null);
  });
});

describe('vueDemandee', () => {
  test('vue Par recette avec son nonce', () => {
    expect(vueDemandee({ vue: 'recette', n: 3 })).toEqual({ vue: 'recette', n: 3 });
  });
  test('vue absente ou inconnue', () => {
    expect(vueDemandee({ segment: 'comparer' })).toBe(null);
    expect(vueDemandee({ vue: 'autre' })).toBe(null);
    expect(vueDemandee(undefined)).toBe(null);
  });
});

describe("segmentDOuverture", () => {
  test('panier vide et aucune sélection : Boutiques', () => {
    expect(segmentDOuverture(null, null)).toBe(SEGMENT_BOUTIQUES);
    expect(segmentDOuverture('[]', '[]')).toBe(SEGMENT_BOUTIQUES);
  });
  test('panier non vide : Panier', () => {
    expect(segmentDOuverture(JSON.stringify([{ id: 1, qty: 2 }]), null)).toBe(SEGMENT_PANIER);
  });
  test('sélection en attente (À acheter) : Panier', () => {
    expect(segmentDOuverture(null, JSON.stringify([{ name: 'lait' }]))).toBe(SEGMENT_PANIER);
  });
  test('valeurs illisibles : vides', () => {
    expect(segmentDOuverture('{oups', '{oups')).toBe(SEGMENT_BOUTIQUES);
    expect(segmentDOuverture('{"a":1}', '"texte"')).toBe(SEGMENT_BOUTIQUES);
  });
});
