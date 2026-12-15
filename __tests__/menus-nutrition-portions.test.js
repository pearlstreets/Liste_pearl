// data/menus/nutrition-portions.json : nombre réel de portions, part mangée d'un ingrédient et tolérance des
// boissons presque sans calories, lus par nutritionOf et per100Of (lib/menus/ficheInfos.js) et par rien d'autre.
import fs from 'fs';
import path from 'path';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import { getRecipe, getTexts, getIngredients, resetMenusCache } from '../lib/menus/recipes';
import {
  nutritionOf,
  per100Of,
  ECART_KCAL_MAX,
  TOLERANCE_KCAL_MAX,
  TOLERANCE_BOISSON_KCAL,
} from '../lib/menus/ficheInfos';
import { recipeNeeds } from '../lib/menus/shopping';

const NUT = require('../data/menus/nutrients.json');
const REGISTRE = require('../scripts/menus-gen/monde/registry.json');
const { recettes: REGLAGES } = require('../data/menus/nutrition-portions.json');

let FR;
beforeAll(() => {
  setGenSource(null);
  resetGenSource();
  resetMenusCache();
  FR = getTexts('fr');
});
afterAll(() => resetMenusCache());

const nut = (r) => nutritionOf(r, NUT, FR.recipeSteps(r.id));
const entrees = Object.entries(REGLAGES);

describe('fichier de données', () => {
  test('chaque réglage vise une recette et des ingrédients réels, avec une raison écrite', () => {
    expect(entrees.length).toBeGreaterThan(90);
    for (const [id, e] of entrees) {
      const r = getRecipe(id);
      const cles = new Set(((r && r.ingredients) || []).map((l) => l.key));
      const champs = Object.keys(e).filter(
        (k) =>
          ![
            'recette',
            'portions',
            'portion',
            'consomme',
            'tolerance',
            'raison',
            'estimation',
          ].includes(k)
      );
      expect({ id, trouvee: !!r, champs }).toEqual({ id, trouvee: true, champs: [] });
      // le rendement et les parts sont estimés, jamais mesurés
      expect({ id, estimation: e.estimation }).toEqual({ id, estimation: true });
      expect(e.raison.length).toBeGreaterThan(15);
      expect(!!(e.portions || e.consomme || e.tolerance)).toBe(true);
      if (e.portions !== undefined) {
        expect(Number.isInteger(e.portions) && e.portions >= 1 && e.portions <= 60).toBe(true);
        expect(typeof e.portion).toBe('string');
      }
      for (const [k, c] of Object.entries(e.consomme || {})) {
        expect({ id, k, connu: cles.has(k) }).toEqual({ id, k, connu: true });
        const parts = typeof c === 'number' ? { kcal: c } : c;
        expect(typeof parts.kcal).toBe('number');
        for (const [n, x] of Object.entries(parts)) {
          expect(['kcal', 'lipides', 'glucides', 'proteines', 'fibres', 'sel']).toContain(n);
          expect(x >= 0 && x <= 1).toBe(true);
        }
      }
    }
  });

  test('recettes du monde : le numéro correspond au registre', () => {
    for (const [id, e] of entrees) {
      if (!id.startsWith('w-')) expect(e.recette).toBeUndefined();
      else expect(`w-${REGISTRE[e.recette].toString(36)}`).toBe(id);
    }
  });

  test('tolérance : boissons de 20 kcal au plus seulement', () => {
    const avec = entrees.filter(([, e]) => e.tolerance !== undefined);
    expect(avec.length).toBe(2);
    for (const [id, e] of avec) {
      const r = getRecipe(id);
      expect(r.course).toBe('boisson');
      expect(r.kcal).toBeLessThanOrEqual(TOLERANCE_BOISSON_KCAL);
      expect(e.tolerance).toBeLessThanOrEqual(TOLERANCE_KCAL_MAX);
    }
  });

  test('chaque recette réglée a son tableau, sans réglage elle ne l aurait pas ou il serait faux', () => {
    for (const [id] of entrees)
      expect({ id, tableau: !!nut(getRecipe(id)) }).toEqual({ id, tableau: true });
  });
});

describe('calcul', () => {
  test('le seuil général reste à 25 %', () => {
    expect(ECART_KCAL_MAX).toBe(0.25);
  });

  test('pains au chocolat : 12 pièces, pas 4 portions', () => {
    // 1 000 g x 372 + 120 g x 526,6 + 60 g x 140 = 4 436 kcal / 12 = 370
    const r = getRecipe('pains-au-chocolat-maison');
    expect(r.servings).toBe(4);
    expect(r.kcal).toBe(370);
    const f = nut(r);
    // lipides 200 + 120 g de chocolat + 5,9 d'œuf, divisés par 12
    const choc = NUT.valeurs['chocolat-noir'][NUT._champs.indexOf('lipides')];
    expect(f.perPortion.lipides).toBeCloseTo((200 + 1.2 * choc + 0.6 * 9.83) / 12, 1);
    // pour 100 g : poids de la fournée (1 170 g) divisé par 12 pièces
    expect(per100Of(r, ['Cuire.']).portionG).toBe(100);
  });

  test('part propre à un nutriment : ricotta, le lactose part avec le petit-lait', () => {
    const f = nut(getRecipe('ricotta-maison'));
    expect(f.perPortion.lipides).toBeGreaterThan(20);
    expect(f.perPortion.sucres).toBeLessThan(5);
  });

  test('part non mangée : pas de valeurs pour 100 g, le poids final est inconnu', () => {
    const r = getRecipe('jus-orange-presse-maison');
    expect(per100Of(r, FR.recipeSteps(r.id))).toBeNull();
    expect(nut(r).per100).toBeNull();
  });

  test('tolérance sans effet hors d une boisson presque sans calories', () => {
    const mate = getRecipe('w-2o1');
    expect(nut(mate)).not.toBeNull();
    expect(nut({ ...mate, course: 'dessert' })).toBeNull();
    expect(nut({ ...mate, kcal: 5 })).toBeNull();
    expect(nut({ ...mate, kcal: 21 })).toBeNull();
  });

  test('recette personnelle, recette inconnue ou nom piégé : règle générale, jamais d exception', () => {
    const r = getRecipe('mayonnaise-maison');
    expect(nut({ ...r, custom: true })).toBeNull();
    for (const id of ['inconnue', 'constructor', '__proto__', undefined, 3])
      expect(nutritionOf({ ...r, id }, NUT, [])).toBeNull();
  });
});

describe('le reste de l application ne change pas', () => {
  test('les portions nutritionnelles ne sont lues que par ficheInfos', () => {
    const dir = path.join(__dirname, '..', 'lib', 'menus');
    const lecteurs = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.js'))
      .filter((f) => fs.readFileSync(path.join(dir, f), 'utf8').includes('nutrition-portions'));
    expect(lecteurs).toEqual(['ficheInfos.js']);
  });

  test('servings reste à 4 et la liste de courses suit le nombre de personnes', () => {
    for (const [id] of entrees) expect(getRecipe(id).servings).toBe(4);
    const porchetta = getRecipe('porchetta-maison');
    const courses = (persons) =>
      recipeNeeds(porchetta, persons, getIngredients()).find((n) => n.key === 'poitrine-porc').amt;
    expect(courses(4)).toBe(1600);
    expect(courses(8)).toBe(3200);
  });
});
