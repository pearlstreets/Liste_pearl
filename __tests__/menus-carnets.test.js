import {
  carnetsVides,
  cleanCarnets,
  creerCarnet,
  basculerRecette,
  supprimerCarnet,
  listeCarnets,
  carnetsDeRecette,
  favorisDuCarnet,
  unirCarnets,
  CARNETS_MAX,
} from '../lib/menus/carnets';
import { SYNC_KEYS, mergeSync } from '../lib/menus/sync';

describe('carnets de recettes', () => {
  test('création, ajout, retrait, suppression', () => {
    let s = creerCarnet(carnetsVides(), "  Dîners   d'invités ", 'c1', 10);
    expect(s.carnets.c1).toEqual({ name: "Dîners d'invités", ids: [], u: 10 });
    // nom vide ou en double : inchangé
    expect(creerCarnet(s, '   ', 'c2', 11)).toEqual(s);
    expect(creerCarnet(s, "dîners d'invités", 'c2', 11).carnets.c2).toBeUndefined();
    s = basculerRecette(s, 'c1', 'r1', true, 20);
    s = basculerRecette(s, 'c1', 'r2', undefined, 21);
    expect(s.carnets.c1.ids).toEqual(['r1', 'r2']);
    expect(carnetsDeRecette(s, 'r1')).toEqual(['c1']);
    s = basculerRecette(s, 'c1', 'r1', false, 22);
    expect(s.carnets.c1.ids).toEqual(['r2']);
    s = supprimerCarnet(s, 'c1', 30);
    expect(s.carnets).toEqual({});
    expect(s.supprimes).toEqual({ c1: 30 });
  });

  test('nombre maximal de carnets', () => {
    let s = carnetsVides();
    for (let i = 0; i < CARNETS_MAX + 3; i++) s = creerCarnet(s, `C${i}`, `c${i}`, i + 1);
    expect(Object.keys(s.carnets)).toHaveLength(CARNETS_MAX);
  });

  test('liste triée et favoris du carnet', () => {
    let s = creerCarnet(carnetsVides(), 'Zen', 'a', 1);
    s = creerCarnet(s, 'Apéro', 'b', 2);
    s = basculerRecette(s, 'b', 'r3', true, 3);
    s = basculerRecette(s, 'b', 'r9', true, 4);
    expect(listeCarnets(s, 'fr').map((c) => c.name)).toEqual(['Apéro', 'Zen']);
    // seulement les recettes encore en favoris, dans l'ordre des favoris
    expect(favorisDuCarnet(s, 'b', ['r1', 'r3'])).toEqual(['r3']);
    expect(favorisDuCarnet(s, 'inconnu', ['r1'])).toEqual(['r1']);
  });

  test('cleanCarnets tolère tout', () => {
    expect(cleanCarnets(null)).toEqual(carnetsVides());
    const c = cleanCarnets({
      carnets: { ok: { name: 'A', ids: ['x', 'x', 3], u: 5 }, vide: { name: '' }, __proto__: {} },
      supprimes: { old: 2, bad: 'x' },
    });
    expect(c.carnets).toEqual({ ok: { name: 'A', ids: ['x'], u: 5 } });
    expect(c.supprimes).toEqual({ old: 2 });
  });

  test('union : recettes réunies, nom du plus récent, suppression respectée', () => {
    const a = {
      v: 1,
      carnets: { c1: { name: 'Avant', ids: ['r1'], u: 10 }, c2: { name: 'B', ids: [], u: 5 } },
      supprimes: {},
    };
    const b = {
      v: 1,
      carnets: { c1: { name: 'Après', ids: ['r2'], u: 20 } },
      supprimes: { c2: 8 },
    };
    const u = unirCarnets(a, b);
    expect(u.carnets.c1).toEqual({ name: 'Après', ids: ['r2', 'r1'], u: 20 });
    expect(u.carnets.c2).toBeUndefined();
    // modifié après la suppression : gardé
    const a2 = { ...a, carnets: { c2: { name: 'B', ids: ['r5'], u: 50 } } };
    expect(unirCarnets(a2, b).carnets.c2.ids).toEqual(['r5']);
  });

  test('clé de synchro « carnets » avec union en cas de conflit', () => {
    expect(SYNC_KEYS).toContain('carnets');
    const local = {
      carnets: {
        u: 300,
        v: { v: 1, carnets: { c1: { name: 'X', ids: ['r1'], u: 300 } }, supprimes: {} },
      },
    };
    const remote = {
      carnets: {
        u: 250,
        v: { v: 1, carnets: { c1: { name: 'X', ids: ['r2'], u: 250 } }, supprimes: {} },
      },
    };
    const res = mergeSync(local, remote, { dirty: { carnets: true }, base: { carnets: 100 } });
    expect(res.data.carnets.v.carnets.c1.ids.sort()).toEqual(['r1', 'r2']);
  });
});
