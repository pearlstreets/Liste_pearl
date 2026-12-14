// Correctifs « liste » (14/12) : écriture atomique, échec d'écriture remonté, fusion des
// variantes de nom, renommage, section « Achetés », grands nombres dans le nom.
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  return {
    __store: store,
    getItem: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)),
    setItem: jest.fn(async (k, v) => {
      store.set(k, v);
    }),
    multiSet: jest.fn(async (paires) => {
      paires.forEach(([k, v]) => store.set(k, v));
    }),
    removeItem: jest.fn(async (k) => {
      store.delete(k);
    }),
  };
});
jest.mock('../utils/spellcheck', () => ({ autocorrectName: (n) => n }));
jest.mock('../services/api', () => ({
  apiGet: jest.fn(async () => ({})),
  apiPost: jest.fn(async () => ({ status: true })),
  apiDelete: jest.fn(async () => ({})),
  apiJsonWithStatus: jest.fn(async () => ({ ok: true, status: 200, data: { status: true, data: { items: [] } } })),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { persistActiveItems, creerPersistanceDifferee, listItemsKey, KEY_ITEMS } from '../lib/listStore';
import { fusionnerArticles, nomComparable } from '../lib/fusionListe';
import { parseMulti } from '../lib/parseMulti';
import { renommerArticle, achetesVisibles } from '../screens/list/logiqueListe';

describe('#21 écriture de la liste active', () => {
  test('clé canonique et miroir écrits en une seule fois (multiSet)', async () => {
    await persistActiveItems('l_a', [{ id: '1', name: 'Lait', qty: 1 }]);
    expect(AsyncStorage.multiSet).toHaveBeenCalledTimes(1);
    const [paires] = AsyncStorage.multiSet.mock.calls[0];
    expect(paires.map((p) => p[0])).toEqual([listItemsKey('l_a'), KEY_ITEMS]);
    expect(paires[0][1]).toBe(paires[1][1]);
  });

  test('échec d écriture remonté à surErreur, jamais relancé', async () => {
    const surErreur = jest.fn();
    const p = creerPersistanceDifferee(10, async () => { throw new Error('disque plein'); }, surErreur);
    p.planifier('default', [{ id: '1' }]);
    await expect(p.vider()).resolves.toBeUndefined();
    expect(surErreur).toHaveBeenCalledTimes(1);
    expect(surErreur.mock.calls[0][1]).toBe('default');
  });

  test('sans surErreur : comportement d avant (erreur avalée)', async () => {
    const p = creerPersistanceDifferee(10, async () => { throw new Error('x'); });
    p.planifier('default', []);
    await expect(p.vider()).resolves.toBeUndefined();
  });
});

describe('#28 fusion des articles ajoutés', () => {
  test('accents et pluriel simple : une seule ligne', () => {
    const r = fusionnerArticles([{ id: 'a', name: 'Tomates', qty: 2, unit: 'u' }], [{ name: 'tomate', qty: 1, unit: 'u' }]);
    expect(r).toHaveLength(1);
    expect(r[0].qty).toBe(3);
    const c = fusionnerArticles([{ id: 'b', name: 'Crème', qty: 1, unit: 'u' }], [{ name: 'creme', qty: 1, unit: 'u' }]);
    expect(c).toHaveLength(1);
  });

  test('« Pâté » et « Pâtes » restent deux articles', () => {
    expect(nomComparable('Pâté')).not.toBe(nomComparable('Pâtes'));
    const r = fusionnerArticles([{ id: 'a', name: 'Pâtes', qty: 1, unit: 'u' }], [{ name: 'pâté', qty: 1, unit: 'u' }]);
    expect(r).toHaveLength(2);
  });

  test('article sans nom ou invalide : aucune erreur', () => {
    expect(() => fusionnerArticles([{ id: 'x', qty: 1 }, null], [{ name: 'Lait', qty: 1 }])).not.toThrow();
    expect(() => fusionnerArticles([{ id: 'x', qty: 1 }], [null, { qty: 1 }])).not.toThrow();
  });

  test('mots courts et unités différentes : pas de fusion abusive', () => {
    expect(nomComparable('Jus')).toBe('jus');
    const r = fusionnerArticles([{ id: 'a', name: 'Farine', qty: 1, unit: 'kg' }], [{ name: 'farine', qty: 500, unit: 'g' }]);
    expect(r).toHaveLength(2);
  });
});

describe('#32 renommer un article', () => {
  test('majuscule initiale', () => {
    const r = renommerArticle([{ id: '1', name: 'Pain', qty: 1, unit: 'u' }], '1', '  lait ');
    expect(r[0].name).toBe('Lait');
  });

  test('doublon fusionné, quantités additionnées, place gardée', () => {
    const items = [
      { id: '1', name: 'Lait', qty: 2, unit: 'u' },
      { id: '2', name: 'Pain', qty: 1, unit: 'u' },
      { id: '3', name: 'lai', qty: 1, unit: 'u' },
    ];
    const r = renommerArticle(items, '3', 'lait');
    expect(r).toHaveLength(2);
    expect(r.map((x) => x.id)).toEqual(['2', '3']);
    expect(r[1]).toMatchObject({ name: 'Lait', qty: 3 });
  });

  test('barré et non barré ne sont pas fusionnés ; nom vide : inchangé', () => {
    const items = [
      { id: '1', name: 'Lait', qty: 1, unit: 'u', crossed: true },
      { id: '2', name: 'x', qty: 1, unit: 'u' },
    ];
    expect(renommerArticle(items, '2', 'Lait')).toHaveLength(2);
    expect(renommerArticle(items, '2', '   ')).toBe(items);
  });
});

describe('#33 #93 section « Achetés »', () => {
  const achetes = Array.from({ length: 40 }, (_, k) => ({ id: String(k), name: 'a' + k, crossed: true, crossedAt: 1000 + k }));

  test('au-delà du plafond : les plus récents, dans l ordre de la liste', () => {
    const r = achetesVisibles(achetes, 15, false);
    expect(r.visibles).toHaveLength(15);
    expect(r.caches).toBe(25);
    expect(r.visibles[0].id).toBe('25');
    expect(r.visibles[14].id).toBe('39');
  });

  test('« Voir tout » ou liste courte : tout est montré', () => {
    expect(achetesVisibles(achetes, 15, true).visibles).toHaveLength(40);
    expect(achetesVisibles(achetes.slice(0, 5), 15, false)).toEqual({ visibles: achetes.slice(0, 5), caches: 0 });
  });
});

describe('#23 nombre final sans « x »', () => {
  test('« Coca 33 » reste une quantité (comportement voulu)', () => {
    expect(parseMulti('Coca 33')[0]).toEqual({ name: 'Coca', qty: 33, unit: 'u' });
  });
  test('« Pain 400 » : le nombre reste dans le nom', () => {
    expect(parseMulti('Pain 400')[0]).toEqual({ name: 'Pain 400', qty: 1, unit: 'u' });
  });
  test('avec « x » ou une unité, inchangé', () => {
    expect(parseMulti('pommes 400x')[0]).toEqual({ name: 'pommes', qty: 400, unit: 'u' });
    expect(parseMulti('pain 400 g')[0]).toEqual({ name: 'pain', qty: 400, unit: 'g' });
  });
});
