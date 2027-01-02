// Ma Liste : suggestions, rangement par rayon, prix estimé, conflit de synchro,
// édition d'une liste partagée, écriture différée et historique.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiPost, apiJsonWithStatus } from '../services/api';
import { syncMyList, editSharedList } from '../services/sharedLists';
import {
  creerPersistanceDifferee,
  loadHistorique,
  saveHistorique,
  KEY_HISTORIQUE,
  clearSyncBase,
  loadSyncBase,
  saveSyncBase,
} from '../lib/listStore';
import {
  nomNormalise,
  decouperSaisie,
  suggestionsSaisie,
  pucesHabituels,
  ajouterAHistorique,
  rangerParRayon,
  rayonsAAcheter,
  estimerPrixListe,
  fusionConflit,
  lireVersion,
  estConflitVersion,
  appliquerOps,
  partageModifiable,
} from '../screens/list/logiqueListe';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  return {
    __store: store,
    getItem: jest.fn(async (k) => (store.has(k) ? store.get(k) : null)),
    setItem: jest.fn(async (k, v) => {
      store.set(k, v);
    }),
    removeItem: jest.fn(async (k) => {
      store.delete(k);
    }),
  };
});
jest.mock('../services/api', () => ({
  apiGet: jest.fn(async () => ({})),
  apiPost: jest.fn(async () => ({ status: true })),
  apiDelete: jest.fn(async () => ({})),
  apiJsonWithStatus: jest.fn(async () => ({
    ok: true,
    status: 200,
    data: { status: true, data: { items: [], version: 5 } },
  })),
}));

describe('saisie et suggestions', () => {
  test('nomNormalise : minuscules et espaces rognés (contrat serveur)', () => {
    expect(nomNormalise('  Pommes ')).toBe('pommes');
    expect(nomNormalise(null)).toBe('');
  });

  test('decouperSaisie : quantité devant et articles déjà tapés', () => {
    expect(decouperSaisie('2 pommes, 3 poi')).toEqual({ avant: '2 pommes', qty: 3, nom: 'poi' });
    expect(decouperSaisie('lait')).toEqual({ avant: '', qty: 1, nom: 'lait' });
    expect(decouperSaisie('2x oeufs')).toEqual({ avant: '', qty: 2, nom: 'oeufs' });
    expect(decouperSaisie('4')).toEqual({ avant: '', qty: 1, nom: '' });
  });

  test('suggestionsSaisie : habituels, puis historique, puis catalogue ; début de mot d abord', () => {
    const r = suggestionsSaisie({
      texte: 'po',
      habituels: ['Pommes', 'Tomates pommes'],
      historique: ['Poireaux', 'pommes'],
      catalogue: [{ name: 'Pomelo' }, { name: 'Compote' }],
      dejaDansListe: [],
    });
    expect(r.map((x) => x.name)).toEqual([
      'Pommes',
      'Tomates pommes',
      'Poireaux',
      'Pomelo',
      'Compote',
    ]);
    expect(r.map((x) => x.source)).toEqual([
      'habituel',
      'habituel',
      'historique',
      'catalogue',
      'catalogue',
    ]);
  });

  test('suggestionsSaisie : articles déjà dans la liste écartés, accents ignorés, plafond', () => {
    const r = suggestionsSaisie({
      texte: '2 cere',
      habituels: ['Céréales', 'Cerises'],
      historique: [],
      catalogue: [],
      dejaDansListe: [{ name: 'cerises' }],
    });
    expect(r.map((x) => x.name)).toEqual(['Céréales']);
    const beaucoup = Array.from({ length: 20 }, (_, i) => `pain ${i}`);
    expect(suggestionsSaisie({ texte: 'pain', historique: beaucoup, max: 8 })).toHaveLength(8);
    expect(suggestionsSaisie({ texte: '  ', habituels: ['a'] })).toEqual([]);
  });

  test('pucesHabituels : habituels absents de la liste, complétés par l historique', () => {
    const r = pucesHabituels({
      habituels: ['Lait', 'Pain'],
      historique: ['Beurre', 'lait', 'Oeufs', 'Riz', 'Pâtes', 'Sel', 'Thé'],
      dejaDansListe: [{ name: 'Pain' }],
    });
    expect(r.map((x) => x.name)).toEqual(['Lait', 'Beurre', 'Oeufs', 'Riz', 'Pâtes', 'Sel']);
    const max = pucesHabituels({ habituels: Array.from({ length: 12 }, (_, i) => `h${i}`) });
    expect(max).toHaveLength(8);
  });

  test('ajouterAHistorique : nouveaux en tête, sans doublon, plafonné', () => {
    expect(ajouterAHistorique(['Lait', 'Pain'], ['pain', 'Riz'])).toEqual(['pain', 'Riz', 'Lait']);
    expect(ajouterAHistorique(['a', 'b', 'c'], 'd', 2)).toEqual(['d', 'a']);
  });
});

describe('rangement par rayon', () => {
  const produits = [
    {
      id: 1,
      name: 'Pommes Gala',
      subcategory: 'Fruits',
      subcategorySlug: 'fruits',
      price: 2,
      shopId: 1,
    },
    {
      id: 2,
      name: 'Lait demi-écrémé',
      subcategory: 'Crèmerie',
      subcategorySlug: 'cremerie',
      price: 1,
      shopId: 1,
    },
  ];
  test('groupes dans l ordre d apparition, sans rayon en dernier', () => {
    const items = [
      { id: 'a', name: 'lait' },
      { id: 'b', name: 'zzqx' },
      { id: 'c', name: 'pommes' },
    ];
    const g = rangerParRayon(items, produits);
    expect(g.map((x) => x.cle)).toEqual(['cremerie', 'fruits', '_']);
    expect(g[2]).toEqual({ cle: '_', nom: '', items: [items[1]] });
    expect(g[0].nom).toBe('Crèmerie');
  });
  test('cocher un article ne change pas l ordre des rayons', () => {
    const items = [
      { id: 'a', name: 'lait' },
      { id: 'b', name: 'pommes' },
      { id: 'c', name: 'lait demi-écrémé' },
    ];
    const cles = (l) => rayonsAAcheter(l, produits).map((x) => [x.cle, x.items.map((i) => i.id)]);
    expect(cles(items)).toEqual([['cremerie', ['a', 'c']], ['fruits', ['b']]]);
    const un = items.map((i) => (i.id === 'a' ? { ...i, crossed: true } : i));
    expect(cles(un)).toEqual([['cremerie', ['c']], ['fruits', ['b']]]);
    const deux = un.map((i) => (i.id === 'c' ? { ...i, crossed: true } : i));
    expect(cles(deux)).toEqual([['fruits', ['b']]]);
  });
  test('sans catalogue : un seul groupe sans rayon ; cache réutilisé', () => {
    const cache = new Map();
    expect(rangerParRayon([{ id: 'a', name: 'lait' }], [], cache).map((x) => x.cle)).toEqual(['_']);
    rangerParRayon([{ id: 'a', name: 'lait' }], produits, new Map());
    expect(cache.size).toBe(1);
  });
});

describe('prix estimé', () => {
  const produits = [
    { name: 'Pommes Gala', price: 3, shopId: 1 },
    { name: 'Lait demi-écrémé', price: 1.2, shopId: 1 },
    { name: 'Pommes', price: 2, shopId: 2 },
    { name: 'Lait entier', price: 1, shopId: 2 },
    { name: 'Pommes rouges', price: 1, shopId: 3 },
  ];
  test('boutique couvrant le plus d articles, puis la moins chère', () => {
    const r = estimerPrixListe(
      [
        { name: 'pommes', qty: 2, unit: 'u' },
        { name: 'lait', qty: 1, unit: 'u' },
        { name: 'beurre', qty: 1, crossed: true },
      ],
      produits
    );
    expect(r).toEqual({ total: 5, couverts: 2, nbArticles: 2, shopId: '2' });
  });
  test('quantité en poids : un produit compté', () => {
    const r = estimerPrixListe([{ name: 'pommes', qty: 500, unit: 'g' }], produits);
    expect(r.total).toBe(1);
  });
  test('rien de reconnu : null', () => {
    expect(estimerPrixListe([{ name: 'zzqx' }], produits)).toBeNull();
    expect(estimerPrixListe([], produits)).toBeNull();
    expect(estimerPrixListe([{ name: 'pommes', crossed: true }], produits)).toBeNull();
  });
  // Produits par boutique et produits trouvés gardés par catalogue : même résultat qu'à neuf.
  test('catalogue déjà lu : coche, quantité et noms venus de Menus toujours pris en compte', () => {
    const neuf = (l) => estimerPrixListe(l, produits.map((p) => ({ ...p })));
    const pommes = { name: 'pommes', qty: 1, unit: 'u' };
    const lait = { name: 'lait', qty: 1, unit: 'u' };
    const listes = [
      [pommes, lait],
      [{ ...pommes, qty: 4 }, lait],
      [pommes, { ...lait, crossed: true }],
      [{ name: 'apples', qty: 1, unit: 'u' }],
      [{ name: 'apples', qty: 1, unit: 'u', matchFor: 'apples', matchNames: ['pommes'] }],
    ];
    for (const l of [...listes, ...listes]) expect(estimerPrixListe(l, produits)).toStrictEqual(neuf(l));
    expect(estimerPrixListe(listes[1], produits).total).toBe(9);
    expect(estimerPrixListe(listes[3], produits)).toBeNull();
    expect(estimerPrixListe(listes[4], produits).total).toBe(1);
    // Nouveau catalogue (prix changés) : rien de l'ancien n'est repris.
    expect(estimerPrixListe([pommes], produits.map((p) => ({ ...p, price: p.price * 10 }))).total).toBe(10);
  });
});

describe('conflit de synchro (409)', () => {
  test('union par nom normalisé, l état barré le plus récent gagne', () => {
    const local = [
      { id: '1', name: 'Pommes', qty: 2, crossed: false, crossedAt: 100 },
      { id: '2', name: 'Lait', qty: 1, crossed: true, crossedAt: 500 },
    ];
    const serveur = [
      { id: 'x', name: ' pommes ', qty: 5, crossed: true, crossedAt: 300 },
      { id: 'y', name: 'lait', qty: 1, crossed: false, crossedAt: 200 },
      { id: 'z', name: 'Pain', qty: 1 },
    ];
    const r = fusionConflit(local, serveur);
    expect(r).toEqual([
      { id: '1', name: 'Pommes', qty: 2, crossed: true, crossedAt: 300, selected: false },
      { id: '2', name: 'Lait', qty: 1, crossed: true, crossedAt: 500 },
      { id: 'z', name: 'Pain', qty: 1 },
    ]);
    expect(local[0].crossed).toBe(false); // entrée non modifiée
  });
  test('lireVersion et estConflitVersion', () => {
    expect(lireVersion({ data: { version: 12 } })).toBe(12);
    expect(lireVersion({ data: {} })).toBeUndefined();
    expect(lireVersion(null)).toBeUndefined();
    expect(estConflitVersion({ status: false, data: { items: [], version: 3 } })).toBe(true);
    expect(estConflitVersion({ status: false, message: 'erreur' })).toBe(false);
    expect(estConflitVersion({ status: true, data: { items: [], version: 3 } })).toBe(false);
  });
});

describe('liste partagée modifiable', () => {
  test('partageModifiable : seulement can_edit === true', () => {
    expect(partageModifiable({ can_edit: true })).toBe(true);
    expect(partageModifiable({})).toBe(false);
    expect(partageModifiable(null)).toBe(false);
  });
  test('appliquerOps : add, toggle, qty, remove par nom normalisé', () => {
    const items = [{ id: '1', name: 'Pommes', qty: 1, unit: 'u', crossed: false, selected: true }];
    let r = appliquerOps(items, [{ op: 'add', item: { name: 'pommes', qty: 2 } }], 1000);
    expect(r[0].qty).toBe(2);
    r = appliquerOps(r, [{ op: 'add', item: { name: ' Lait ', qty: 1, unit: 'l' } }], 1000);
    expect(r[1]).toMatchObject({ name: 'Lait', qty: 1, unit: 'l', crossed: false });
    r = appliquerOps(r, [{ op: 'toggle', name: 'LAIT', crossed: true }], 2000);
    expect(r[1]).toMatchObject({ crossed: true, crossedAt: 2000, selected: false });
    r = appliquerOps(r, [{ op: 'qty', name: 'pommes', qty: 0 }]);
    expect(r[0].qty).toBe(1);
    r = appliquerOps(r, [{ op: 'remove', name: 'pommes' }, { op: 'inconnu' }, null]);
    expect(r.map((x) => x.name)).toEqual(['Lait']);
    expect(items[0].qty).toBe(1);
  });
});

describe('services/sharedLists', () => {
  test('syncMyList : base_version seulement si connue', async () => {
    await syncMyList([{ name: 'a' }], '', 42);
    expect(apiPost).toHaveBeenLastCalledWith('/users/my-list/', {
      items: [{ name: 'a' }],
      title: '',
      base_version: 42,
      gere_assigne: true,
      gere_precision: true,
    });
    await syncMyList([], '');
    expect(apiPost).toHaveBeenLastCalledWith('/users/my-list/', {
      items: [],
      title: '',
      gere_assigne: true,
      gere_precision: true,
    });
  });
  test('editSharedList : POST /users/list-share/edit/ avec owner_id et ops', async () => {
    const ops = [{ op: 'toggle', name: 'lait', crossed: true }];
    const r = await editSharedList(7, ops);
    expect(apiJsonWithStatus).toHaveBeenLastCalledWith('POST', '/users/list-share/edit/', {
      owner_id: 7,
      ops,
    });
    expect(r.ok).toBe(true);
  });
});

describe('écriture différée de la liste', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('une rafale = une écriture, 300 ms après la dernière', () => {
    const ecrire = jest.fn(async () => {});
    const p = creerPersistanceDifferee(300, ecrire);
    p.planifier('default', [1]);
    jest.advanceTimersByTime(200);
    p.planifier('default', [1, 2]);
    jest.advanceTimersByTime(299);
    expect(ecrire).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    return Promise.resolve().then(() => {
      expect(ecrire).toHaveBeenCalledTimes(1);
      expect(ecrire).toHaveBeenCalledWith('default', [1, 2]);
      expect(p.enAttente()).toBeNull();
    });
  });

  test('vider écrit tout de suite ; autre liste : la précédente part d abord', async () => {
    const ecrire = jest.fn(async () => {});
    const p = creerPersistanceDifferee(300, ecrire);
    p.planifier('a', ['x']);
    p.planifier('b', ['y']);
    await Promise.resolve();
    expect(ecrire).toHaveBeenCalledWith('a', ['x']);
    expect(p.enAttente()).toBe('b');
    await p.vider();
    expect(ecrire).toHaveBeenLastCalledWith('b', ['y']);
    jest.advanceTimersByTime(1000);
    expect(ecrire).toHaveBeenCalledTimes(2);
  });

  test('annuler(id) oublie l écriture de cette liste seulement', async () => {
    const ecrire = jest.fn(async () => {});
    const p = creerPersistanceDifferee(300, ecrire);
    p.planifier('a', ['x']);
    p.annuler('b');
    expect(p.enAttente()).toBe('a');
    p.annuler('a');
    expect(p.enAttente()).toBeNull();
    jest.advanceTimersByTime(1000);
    await p.vider();
    expect(ecrire).not.toHaveBeenCalled();
  });

  test('une écriture en échec ne lève pas', async () => {
    const p = creerPersistanceDifferee(300, async () => {
      throw new Error('disque plein');
    });
    p.planifier('a', []);
    await expect(p.vider()).resolves.toBeUndefined();
  });
});

describe('historique des articles', () => {
  test('lecture et écriture (clé effacée à la déconnexion)', async () => {
    expect(KEY_HISTORIQUE.startsWith('SG_ITEMS__')).toBe(true);
    expect(await loadHistorique()).toEqual([]);
    await saveHistorique(['Lait', 'Pain']);
    expect(await loadHistorique()).toEqual(['Lait', 'Pain']);
    AsyncStorage.__store.set(KEY_HISTORIQUE, '{pas du json');
    expect(await loadHistorique()).toEqual([]);
  });
});

describe('base de synchro de Ma Liste', () => {
  test('réécrite seulement si elle change (relue toutes les 15 s)', async () => {
    await clearSyncBase();
    const lait = { id: 'a', name: 'Lait', qty: 1 };
    // Jamais écrite : une liste vide est quand même enregistrée (elle vaut « déjà synchronisée »).
    await saveSyncBase([], await loadSyncBase());
    expect(await loadSyncBase()).toEqual([]);
    await saveSyncBase([lait], await loadSyncBase());
    expect(await loadSyncBase()).toEqual([lait]);
    const espion = jest.spyOn(AsyncStorage, 'setItem');
    const avant = espion.mock.calls.length;
    await saveSyncBase([{ ...lait }], await loadSyncBase());
    expect(espion.mock.calls.length).toBe(avant);
    await saveSyncBase([{ ...lait, crossed: true }], await loadSyncBase());
    expect(espion.mock.calls.length).toBe(avant + 1);
    expect(await loadSyncBase()).toEqual([{ ...lait, crossed: true }]);
  });
});
