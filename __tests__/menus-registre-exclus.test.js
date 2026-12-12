import {
  mergeSync,
  mergeFirstLogin,
  noterRetraitsExclus,
  unirRegistreExclus,
  cleanRegistreExclus,
} from '../lib/menus/sync';
import { normalizeProfile } from '../lib/menus/profile';

const profil = (o) => ({ adults: 2, children: 0, diets: [], excludedIngredients: [], ...o });

describe('registre des ingrédients exclus retirés', () => {
  test('noterRetraitsExclus : retrait daté, remise en négatif', () => {
    const r1 = noterRetraitsExclus(['ail', 'oignon'], ['oignon'], {}, 1000);
    expect(r1).toEqual({ ail: 1000 });
    const r2 = noterRetraitsExclus(['oignon'], ['oignon', 'ail'], r1, 2000);
    expect(r2).toEqual({ ail: -2000 });
    // ajout d'une clé jamais retirée : rien à noter
    expect(noterRetraitsExclus([], ['celeri'], {}, 3000)).toEqual({});
  });

  test("unirRegistreExclus : l'événement le plus récent gagne", () => {
    expect(unirRegistreExclus({ ail: 1000, poivron: 500 }, { ail: -2000 })).toEqual({
      ail: -2000,
      poivron: 500,
    });
    expect(unirRegistreExclus({ ail: 3000 }, { ail: -2000 })).toEqual({ ail: 3000 });
  });

  test('cleanRegistreExclus ignore les formes invalides', () => {
    expect(cleanRegistreExclus({ a: 'x', b: 0, c: 1.5, d: 4, __proto__: 3 })).toEqual({ d: 4 });
    expect(cleanRegistreExclus(null)).toEqual({});
  });

  test('normalizeProfile garde le registre', () => {
    expect(normalizeProfile(profil({ excludedRemoved: { ail: 10 } })).excludedRemoved).toEqual({
      ail: 10,
    });
    expect(normalizeProfile(profil({})).excludedRemoved).toBeUndefined();
  });

  test("un exclu retiré sur un appareil ne revient pas depuis l'autre (conflit)", () => {
    // A a retiré « ail » (t=2000) ; B, pas encore au courant, a changé autre chose et garde « ail ».
    const local = {
      profile: {
        u: 3000,
        v: profil({ excludedIngredients: ['oignon'], excludedRemoved: { ail: 2000 } }),
      },
    };
    const remote = {
      profile: { u: 2500, v: profil({ adults: 3, excludedIngredients: ['ail', 'oignon'] }) },
    };
    const res = mergeSync(local, remote, { dirty: { profile: true }, base: { profile: 1000 } });
    const v = res.data.profile.v;
    expect(v.excludedIngredients).toEqual(['oignon']);
    expect(v.excludedRemoved).toEqual({ ail: 2000 });
  });

  test('un exclu remis après son retrait reste exclu', () => {
    const local = {
      profile: {
        u: 3000,
        v: profil({ excludedIngredients: ['ail'], excludedRemoved: { ail: -2900 } }),
      },
    };
    const remote = {
      profile: { u: 2500, v: profil({ excludedIngredients: [], excludedRemoved: { ail: 2000 } }) },
    };
    const res = mergeSync(local, remote, { dirty: { profile: true }, base: { profile: 1000 } });
    expect(res.data.profile.v.excludedIngredients).toEqual(['ail']);
  });

  test('allergies et régimes restent en union stricte', () => {
    const local = {
      profile: {
        u: 3000,
        v: profil({
          diets: ['vegetarien'],
          excludedIngredients: [],
          excludedRemoved: { arachide: 2000 },
        }),
      },
    };
    const remote = {
      profile: {
        u: 2500,
        v: profil({ diets: ['sans-gluten'], excludedIngredients: ['arachide'] }),
      },
    };
    const res = mergeFirstLogin(local, remote);
    const v = res.data.profile.v;
    expect(v.diets.sort()).toEqual(['sans-gluten', 'vegetarien']);
    // le registre concerne les exclusions (ici une clé retirée volontairement)
    expect(v.excludedIngredients).toEqual([]);
  });

  test('sans registre, union comme avant', () => {
    const local = { profile: { u: 3000, v: profil({ excludedIngredients: ['ail'] }) } };
    const remote = { profile: { u: 2500, v: profil({ excludedIngredients: ['oignon'] }) } };
    const v = mergeFirstLogin(local, remote).data.profile.v;
    expect(v.excludedIngredients.sort()).toEqual(['ail', 'oignon']);
    expect(v.excludedRemoved).toBeUndefined();
  });
});
