import { majusculeInitiale, fusionnerArticles } from '../lib/fusionListe';
import { creerRayonSecours, rangerParRayon, indexArticle, RAYON_ESSENTIELS } from '../screens/list/logiqueListe';

describe('majuscule initiale à la création', () => {
  test('première lettre en majuscule, le reste intact', () => {
    expect(majusculeInitiale('tomates')).toBe('Tomates');
    expect(majusculeInitiale('  œufs bio')).toBe('  Œufs bio');
    expect(majusculeInitiale('éclairs')).toBe('Éclairs');
  });
  test('laissé tel quel : déjà en majuscule, chiffre, sans casse, iPhone, vide', () => {
    expect(majusculeInitiale('Lait')).toBe('Lait');
    expect(majusculeInitiale('2 pommes')).toBe('2 pommes');
    expect(majusculeInitiale('牛奶')).toBe('牛奶');
    expect(majusculeInitiale('حليب')).toBe('حليب');
    expect(majusculeInitiale('iPhone')).toBe('iPhone');
    expect(majusculeInitiale('ßx')).toBe('ßx');
    expect(majusculeInitiale('')).toBe('');
    expect(majusculeInitiale(null)).toBe('');
  });
  test('fusionnerArticles : nouvel article capitalisé, existants jamais réécrits', () => {
    const prev = [{ id: 'a', name: 'riz', qty: 1, unit: 'u' }];
    const out = fusionnerArticles(prev, [{ name: 'tomates', qty: 2, unit: 'u' }, { name: 'Riz', qty: 1, unit: 'u' }]);
    expect(out[0]).toEqual({ id: 'a', name: 'riz', qty: 2, unit: 'u' });
    expect(out[1]).toMatchObject({ name: 'Tomates', qty: 2, unit: 'u', crossed: false, selected: true });
    expect(prev[0].qty).toBe(1);
  });
});

describe('Par rayon : rayon de secours des articles courants', () => {
  const secours = creerRayonSecours([
    { cle: 'cremerie', nom: 'Crèmerie', noms: ['Lait', 'Oeufs', 'Beurre'] },
    { cle: 'boulangerie', nom: 'Boulangerie', noms: ['Pain'] },
    { cle: 'epicerie', nom: 'Épicerie', noms: ['Pâtes', 'Riz'] },
  ]);
  test('nom exact, accents, œ, ou nom suivi de précisions', () => {
    expect(secours({ name: 'œufs' })).toEqual({ subcategory: 'Crèmerie', subcategorySlug: 'cremerie' });
    expect(secours({ name: 'PATES' }).subcategorySlug).toBe('epicerie');
    expect(secours({ name: 'Lait demi-écrémé' }).subcategorySlug).toBe('cremerie');
    expect(secours({ name: 'Painting' })).toBeNull();
    expect(secours({ name: 'Tomates' })).toBeNull();
    expect(secours(null)).toBeNull();
  });
  test('sans catalogue, la liste est quand même rangée (inconnus en dernier)', () => {
    const items = [{ id: '1', name: 'Tomates' }, { id: '2', name: 'Lait' }, { id: '3', name: 'Pain' }, { id: '4', name: 'Beurre' }];
    const g = rangerParRayon(items, [], new Map(), secours);
    expect(g.map((x) => x.cle)).toEqual(['cremerie', 'boulangerie', '_']);
    expect(g[0].nom).toBe('Crèmerie');
    expect(g[0].items.map((i) => i.id)).toEqual(['2', '4']);
    expect(g[2].items.map((i) => i.id)).toEqual(['1']);
  });
  test('sans secours : comportement inchangé (un seul groupe inconnu)', () => {
    const g = rangerParRayon([{ id: '1', name: 'Lait' }], [], new Map());
    expect(g).toEqual([{ cle: '_', nom: '', items: [{ id: '1', name: 'Lait' }] }]);
  });
  test('table des essentiels : chaque rayon est un rayon de Menus', () => {
    const rayons = ['fruits-legumes', 'boulangerie', 'viandes-poissons', 'cremerie', 'epicerie', 'surgeles', 'boissons'];
    Object.values(RAYON_ESSENTIELS).forEach((r) => expect(rayons).toContain(r));
  });
});

describe('article à montrer après un ajout', () => {
  test('dernier article de ce nom, en-têtes de rayon ignorés', () => {
    const d = [{ __rayon: true, id: 'rayon:x', nom: 'tomates' }, { id: 'a', name: 'Lait' }, { id: 'b', name: 'Tomates ' }];
    expect(indexArticle(d, 'tomates')).toBe(2);
    expect(indexArticle(d, 'pain')).toBe(-1);
    expect(indexArticle(null, 'lait')).toBe(-1);
    expect(indexArticle(d, '')).toBe(-1);
  });
});
