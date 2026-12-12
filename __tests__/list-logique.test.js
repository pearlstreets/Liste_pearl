// Ma Liste : règles du bouton « Comparer ma liste » et de l'annulation d'une suppression.
import { articlesSelectionnes, articlesAEnvoyer, basculerDansSelection, retirerArticles, restaurerArticles, libelleQuantite, quantiteVisible } from '../screens/list/logiqueListe';

const a = { id: 'a', name: 'Pommes', qty: 2, unit: 'u' };
const b = { id: 'b', name: 'Riz', qty: 500, unit: 'g', selected: true };
const c = { id: 'c', name: 'Lait', qty: 1, unit: 'u', crossed: true, selected: true };
const d = { id: 'd', name: 'Pain', qty: 1, unit: 'u', checked: true };

describe('articlesAEnvoyer', () => {
  test('hors sélection : tous les non barrés, le drapeau selected stocké est ignoré', () => {
    // Bug corrigé : les articles ajoutés arrivent avec selected:true, ce qui
    // ouvrait le mode sélection avec tout coché.
    expect(articlesAEnvoyer([a, b, c, d]).map((x) => x.id)).toEqual(['a', 'b', 'd']);
    expect(articlesAEnvoyer([a, { ...b, selected: false }, c]).map((x) => x.id)).toEqual(['a', 'b']);
  });
  test('mode sélection : seuls les choisis partent, jamais le barré', () => {
    const sel = new Set(['b', 'c']);
    expect(articlesAEnvoyer([a, b, c, d], sel).map((x) => x.id)).toEqual(['b']);
    expect(articlesSelectionnes([a, b, c, d], sel).map((x) => x.id)).toEqual(['b']);
    expect(articlesSelectionnes([a, b, c, d], ['a', 'd']).map((x) => x.id)).toEqual(['a', 'd']);
    expect(articlesAEnvoyer([a, b], new Set())).toEqual([]);
  });
  test('données anciennes ou vides : jamais de plantage', () => {
    expect(articlesAEnvoyer(null)).toEqual([]);
    expect(articlesAEnvoyer([null, 3, 'x', c])).toEqual([]);
    expect(articlesSelectionnes(undefined, new Set(['a']))).toEqual([]);
    expect(articlesSelectionnes([a], null)).toEqual([]);
  });
});

describe('basculerDansSelection', () => {
  test('ajoute puis retire, sans muter la sélection donnée', () => {
    const s0 = new Set(['a']);
    const s1 = basculerDansSelection(s0, 'b');
    expect([...s1].sort()).toEqual(['a', 'b']);
    expect([...s0]).toEqual(['a']);
    expect([...basculerDansSelection(s1, 'a')]).toEqual(['b']);
    expect([...basculerDansSelection(null, 'x')]).toEqual(['x']);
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

describe('quantiteVisible', () => {
  test('rien pour une seule pièce, ×N au delà, unité toujours montrée', () => {
    expect(quantiteVisible({ qty: 1, unit: 'u' })).toBe('');
    expect(quantiteVisible({ name: 'x' })).toBe('');
    expect(quantiteVisible({ qty: 2, unit: 'u' })).toBe('×2');
    expect(quantiteVisible({ qty: 3 })).toBe('×3');
    expect(quantiteVisible({ qty: 500, unit: 'g' })).toBe('500 g');
    expect(quantiteVisible({ qty: 1, unit: 'kg' })).toBe('1 kg');
    expect(quantiteVisible(null)).toBe('');
  });
});
