import {
  SUBSTITUTIONS,
  substitutsDe,
  substituerLigne,
  appliquerSubstitutions,
  cleanSubstitutions,
  choisirSubstitution,
  etiquettesRemplacant,
  quantiteRemplacee,
  equivalence,
} from '../lib/menus/substitutions';
import { scaleIngredients } from '../lib/menus/scaling';
import { remplacantsAcceptes } from '../lib/menus/pool';
import { substituerRecette } from '../lib/menus/coursesFoyer';
import { buildShoppingList } from '../lib/menus/shopping';

const fiches = require('../data/menus/ingredients.json');

describe("équivalences d'ingrédients", () => {
  test('plus de 580 ingrédients couverts, tous connus du catalogue, sans doublon', () => {
    expect(new Set(SUBSTITUTIONS.map((x) => x.de)).size).toBeGreaterThan(580);
    expect(SUBSTITUTIONS.length).toBeGreaterThan(1300);
    const vus = new Set();
    for (const x of SUBSTITUTIONS) {
      expect(fiches[x.de]).toBeTruthy();
      expect(fiches[x.par]).toBeTruthy();
      expect(x.ratio).toBeGreaterThan(0);
      expect(x.de).not.toBe(x.par);
      const k = `${x.de}>${x.par}`;
      expect(vus.has(k)).toBe(false);
      vus.add(k);
    }
  });

  test('substitutsDe', () => {
    expect(substitutsDe('creme-fraiche', fiches).map((x) => x.par)).toEqual([
      'yaourt-grec',
      'fromage-blanc',
      'creme-soja',
      'creme-sans-lactose',
    ]);
    expect(substitutsDe('inconnu', fiches)).toEqual([]);
    expect(substitutsDe('beurre', { 'huile-olive': {} })).toEqual([
      { par: 'huile-olive', ratio: 0.8 },
    ]);
  });

  test('quantité recalculée (ratio, même unité)', () => {
    const recette = {
      servings: 4,
      ingredients: [
        { key: 'beurre', qty: 100, unit: 'g' },
        { key: 'oeuf', qty: 4, unit: 'u' },
      ],
    };
    const lignes = scaleIngredients(recette, 4, { lang: 'fr', ingredients: fiches });
    const b = substituerLigne(lignes[0], 'huile-olive', { lang: 'fr' });
    expect(b.key).toBe('huile-olive');
    expect(b.remplace).toBe('beurre');
    expect(b.qty).toBe(80);
    expect(b.amount).toBe('80');
    expect(b.displayUnit).toBe('g');
    const o = substituerLigne(lignes[1], 'banane', { lang: 'fr' });
    // 4 œufs : 240 g de banane, plus une quantité en pièces
    expect([o.qty, o.displayUnit]).toEqual([240, 'g']);
    expect(!!o.plural).toBe(false);
    // équivalence inconnue : ligne inchangée
    expect(substituerLigne(lignes[0], 'sucre')).toBe(lignes[0]);
  });

  test("appliquer les choix d'une recette", () => {
    const lignes = [
      { key: 'lait', qty: 200, unit: 'ml', amount: '200', displayUnit: 'ml' },
      { key: 'sel', qty: 1, unit: 'cc', amount: '1', displayUnit: 'cc' },
    ];
    const out = appliquerSubstitutions(lignes, { lait: 'boisson-avoine' }, { lang: 'fr' });
    expect(out[0].key).toBe('boisson-avoine');
    expect(out[0].amount).toBe('200');
    expect(out[1]).toBe(lignes[1]);
  });

  test('quantité : pièces, poids et volumes', () => {
    const q = (de, par, qty, unit) => quantiteRemplacee(equivalence(de, par), qty, unit);
    for (const x of SUBSTITUTIONS) {
      const u = fiches[x.de].pack.unit;
      const r = quantiteRemplacee(x, 100, u);
      expect(r.qty).toBeGreaterThan(0);
      // une quantité en pièces ne reste en pièces que si le remplaçant se vend à la pièce
      if (u === 'u' && fiches[x.par].pack.unit !== 'u') expect(r.unit).not.toBe('u');
    }
    expect(q('lait', 'boisson-avoine', 200, 'ml')).toEqual({ qty: 200, unit: 'ml' });
    expect(q('lait', 'boisson-avoine', undefined, 'ml')).toEqual({ qty: undefined, unit: 'ml' });
  });

  test('200 ml de crème remplacés par du yaourt : quelques pots aux courses, pas 200', () => {
    const recette = {
      id: 'essai',
      servings: 4,
      ingredients: [{ key: 'creme', qty: 200, unit: 'ml' }],
    };
    const par = substitutsDe('creme', fiches).find((x) => fiches[x.par].pack.unit === 'u');
    expect(par).toBeTruthy();
    const r = substituerRecette(recette, { creme: par.par });
    expect(r.ingredients[0].unit).toBe('ml');
    const l = buildShoppingList({
      plan: { meals: [{ recipeId: 'essai', servings: 4 }] },
      recipes: new Map([['essai', r]]),
      ingredients: fiches,
      profile: { adults: 4, children: 0 },
    });
    const texte = JSON.stringify(l);
    expect(texte).not.toMatch(/"packs":\s*(\d{3,})/);
  });

  test('étiquettes calculées', () => {
    const e = (de, par) => etiquettesRemplacant(de, par, fiches);
    expect(e('lait', 'boisson-soja')).toEqual(expect.arrayContaining(['vegetal', 'sans-lactose']));
    expect(e('lait', 'lait-sans-lactose')).toContain('sans-lactose');
    expect(e('lait', 'lait-sans-lactose')).not.toContain('vegetal');
    expect(e('farine', 'farine-riz')).toContain('sans-gluten');
    expect(e('lardons', 'dinde-fumee')).toContain('sans-porc');
    expect(e('vin-blanc', 'jus-raisin')).toContain('sans-alcool');
    expect(e('vin-blanc', 'jus-raisin')).not.toContain('vegetal');
    expect(e('sucre', 'miel')).not.toContain('plus-leger');
    expect(e('lait', 'pas-dans-la-table')).toEqual([]);
    for (const x of SUBSTITUTIONS) expect(e(x.de, x.par).length).toBeLessThanOrEqual(3);
  });

  test('seulement ce que le profil accepte', () => {
    const pars = (de, profile, lignes = [{ key: de }]) =>
      remplacantsAcceptes(substitutsDe(de, fiches), {
        de,
        lignes,
        ingredients: fiches,
        profile,
      }).map((x) => x.par);
    const tous = substitutsDe('lait', fiches).map((x) => x.par);
    expect(pars('lait', {})).toEqual(tous);
    expect(pars('lait', { excludedIngredients: ['soja'] })).not.toContain('boisson-soja');
    // allergie au lait : jamais le lait sans lactose, permis au régime « sans lactose »
    expect(pars('lait', { excludedIngredients: ['lait'] })).not.toContain('lait-sans-lactose');
    expect(pars('lait', { diets: ['sans-lactose'] })).toContain('lait-sans-lactose');
    expect(pars('lait', { diets: ['vegan'] })).not.toContain('lait-sans-lactose');
    // casher : pas de laitage à la place de la margarine dans un plat de viande
    const viande = [{ key: 'huile-olive' }, { key: 'boeuf-hache' }];
    expect(pars('huile-olive', { diets: ['casher-possible'] }, viande)).not.toContain('beurre');
  });

  test('mémorisation par recette', () => {
    let s = choisirSubstitution({}, 'r1', 'lait', 'boisson-soja');
    expect(s).toEqual({ r1: { lait: 'boisson-soja' } });
    s = choisirSubstitution(s, 'r1', 'lait', 'pas-dans-la-table');
    expect(s).toEqual({});
    expect(
      cleanSubstitutions({ r: { lait: 'x' }, q: { beurre: 'huile-olive' }, __proto__: {} })
    ).toEqual({
      q: { beurre: 'huile-olive' },
    });
  });
});
