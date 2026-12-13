// Filtres de l'écran Recettes (lib/menus/filtresRecettes.js) : compteur, puces, retrait, bascule, historique.
import {
  FILTRES_VIDES,
  filtresInitiaux,
  pucesActives,
  compterFiltres,
  retirerPuce,
  basculer,
  filtrerHistorique,
} from '../lib/menus/filtresRecettes';

describe('filtres des recettes', () => {
  test('aucun filtre : compteur 0, aucune puce, entrées absentes tolérées', () => {
    expect(compterFiltres(FILTRES_VIDES)).toBe(0);
    expect(pucesActives(undefined)).toEqual([]);
    expect(compterFiltres(null)).toBe(0);
    expect(compterFiltres({ tags: 'pas un tableau' })).toBe(0);
  });

  test('groupe ouvert depuis une sélection : un filtre actif', () => {
    const f = filtresInitiaux('soupes');
    expect(f.group).toBe('soupes');
    expect(compterFiltres(f)).toBe(1);
    expect(filtresInitiaux(undefined).group).toBe(null);
    expect(filtresInitiaux(42).group).toBe(null);
  });

  test('chaque filtre compte et produit une puce dans l ordre de la feuille', () => {
    const f = {
      group: 'desserts',
      tags: ['leger', 'enfants'],
      balanced: true,
      maxTime: 20,
      plentyVeg: true,
      cuisine: 'italie',
    };
    expect(compterFiltres(f)).toBe(7);
    expect(pucesActives(f).map((p) => p.kind)).toEqual([
      'group',
      'balanced',
      'maxTime',
      'plentyVeg',
      'tag',
      'tag',
      'cuisine',
    ]);
    const ids = pucesActives(f).map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('retirer une puce enlève ce filtre seul, les autres gardent leur référence', () => {
    const tags = ['leger', 'enfants'];
    const f = { ...FILTRES_VIDES, group: 'soupes', tags, cuisine: 'asie' };
    const g = retirerPuce(f, { kind: 'group' });
    expect(g.group).toBe(null);
    expect(g.tags).toBe(tags);
    expect(g.cuisine).toBe('asie');
    const h = retirerPuce(f, { kind: 'tag', value: 'leger' });
    expect(h.tags).toEqual(['enfants']);
    expect(f.tags).toEqual(['leger', 'enfants']);
    expect(retirerPuce(f, null)).toBe(f);
    expect(retirerPuce(f, { kind: 'inconnu' })).toBe(f);
  });

  test('basculer : une seule valeur pour groupe, temps, cuisine ; envies additionnées', () => {
    let f = basculer(FILTRES_VIDES, 'maxTime', 20);
    expect(f.maxTime).toBe(20);
    f = basculer(f, 'maxTime', 30);
    expect(f.maxTime).toBe(30);
    f = basculer(f, 'maxTime', 30);
    expect(f.maxTime).toBe(null);
    f = basculer(f, 'tag', 'leger');
    f = basculer(f, 'tag', 'batch');
    expect(f.tags).toEqual(['leger', 'batch']);
    f = basculer(f, 'tag', 'leger');
    expect(f.tags).toEqual(['batch']);
    f = basculer(f, 'balanced');
    expect(f.balanced).toBe(true);
    f = basculer(f, 'cuisine', 'inde');
    f = basculer(f, 'cuisine', 'grece');
    expect(f.cuisine).toBe('grece');
    expect(FILTRES_VIDES.tags).toEqual([]);
  });

  test('historique : recherche sur les titres des plats, accents ignorés, données anciennes tolérées', () => {
    const titres = { a: 'Gratin dauphinois', b: 'Soupe de légumes', c: 'Crêpes' };
    const titreDe = (id) => titres[id];
    const semaines = [
      { weekStart: '2026-11-30', meals: [{ recipeId: 'a' }, { recipeId: null }] },
      { weekStart: '2026-12-07', meals: [{ recipeId: 'b' }, { recipeId: 'c' }] },
      { weekStart: '2026-11-23' },
      null,
    ];
    expect(filtrerHistorique(semaines, '', titreDe)).toBe(semaines);
    expect(filtrerHistorique(semaines, 'LEGUMES', titreDe).map((x) => x.weekStart)).toEqual([
      '2026-12-07',
    ]);
    expect(filtrerHistorique(semaines, 'crepes', titreDe)).toHaveLength(1);
    expect(filtrerHistorique(semaines, 'gratin soupe', titreDe)).toHaveLength(0);
    expect(filtrerHistorique(null, 'x', titreDe)).toEqual([]);
    expect(
      filtrerHistorique(semaines, 'x', () => {
        throw new Error('titre');
      })
    ).toEqual([]);
  });
});
