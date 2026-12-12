// Ma Liste : règles du bouton « Comparer ma liste » et de l'annulation d'une suppression.
import { articlesCoches, articlesAEnvoyer, retirerArticles, restaurerArticles, libelleQuantite } from '../screens/list/logiqueListe';

const a = { id: 'a', name: 'Pommes', qty: 2, unit: 'u' };
const b = { id: 'b', name: 'Riz', qty: 500, unit: 'g', selected: true };
const c = { id: 'c', name: 'Lait', qty: 1, unit: 'u', crossed: true, selected: true };
const d = { id: 'd', name: 'Pain', qty: 1, unit: 'u', checked: true };

describe('articlesAEnvoyer', () => {
  test('sélection : seul le coché part, jamais le barré', () => {
    expect(articlesAEnvoyer([a, b, c, d]).map((x) => x.id)).toEqual(['b', 'd']);
    expect(articlesCoches([a, b, c, d]).map((x) => x.id)).toEqual(['b', 'd']);
  });
  test('aucune sélection : tous les non barrés', () => {
    expect(articlesAEnvoyer([a, { ...b, selected: false }, c]).map((x) => x.id)).toEqual(['a', 'b']);
  });
  test('données anciennes ou vides : jamais de plantage', () => {
    expect(articlesAEnvoyer(null)).toEqual([]);
    expect(articlesAEnvoyer([null, 3, 'x', c])).toEqual([]);
    expect(articlesCoches(undefined)).toEqual([]);
  });
});

describe('retirer puis annuler', () => {
  test('la suppression puis Annuler rend l\'ordre exact', () => {
    const liste = [a, b, c, d];
    const r = retirerArticles(liste, (it) => it.id === 'b' || it.id === 'd');
    expect(r.items.map((x) => x.id)).toEqual(['a', 'c']);
    expect(r.retires.map((x) => [x.item.id, x.index])).toEqual([['b', 1], ['d', 3]]);
    expect(restaurerArticles(r.items, r.retires).map((x) => x.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  test('ajout fait entre-temps gardé, position bornée, pas de doublon', () => {
    const r = retirerArticles([a, b, c], (it) => it.id === 'c');
    const e = { id: 'e', name: 'Oeufs' };
    expect(restaurerArticles([e], r.retires).map((x) => x.id)).toEqual(['e', 'c']);
    expect(restaurerArticles([a, b, c], r.retires).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
  test('rien à remettre : même tableau', () => {
    const l = [a];
    expect(restaurerArticles(l, [])).toBe(l);
    expect(restaurerArticles(l, null)).toBe(l);
    expect(restaurerArticles(null, [{ item: a, index: 4 }])).toEqual([a]);
  });
});

describe('libelleQuantite', () => {
  test('quantité et unité visibles en texte', () => {
    expect(libelleQuantite(a)).toBe('2');
    expect(libelleQuantite(b)).toBe('500 g');
    expect(libelleQuantite({ name: 'x' })).toBe('1');
    expect(libelleQuantite(null)).toBe('1');
    expect(libelleQuantite({ qty: 'abc', unit: 'kg' })).toBe('1 kg');
  });
});
