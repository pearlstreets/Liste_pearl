const { clesFeuilles, clesManquantes, verifier, LOCALES } = require('../scripts/verifier-locales');

describe('scripts/verifier-locales', () => {
  it('aplatit les clés imbriquées en chemins', () => {
    expect(clesFeuilles({ a: { b: 'x', c: { d: 'y' } }, e: 'z' })).toEqual(['a.b', 'a.c.d', 'e']);
  });

  it('repère une clé de fr absente ailleurs', () => {
    const res = clesManquantes({
      fr: { menus: { ok_one: 'a', ok_other: 'b' } },
      en: { menus: { ok_one: 'a' } },
      de: { menus: { ok_one: 'a', ok_other: 'b', extra: 'c' } },
    });
    expect(res).toEqual({ en: ['menus.ok_other'], de: [] });
  });

  it('couvre bien les 13 locales', () => {
    expect(LOCALES).toHaveLength(13);
  });

  it('aucune clé de fr.json ne manque dans les autres locales', () => {
    const { manquantes } = verifier();
    const nonVides = Object.fromEntries(Object.entries(manquantes).filter(([, l]) => l.length));
    expect(nonVides).toEqual({});
  });
});
