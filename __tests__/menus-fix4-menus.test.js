// Correctifs fix4 des menus : tri par prix sur le prix par personne affiché (pas l'arrondi au dixième de la
// colonne cost), prix exacts du catalogue calculés par tranches et mémorisés, filtre budget cohérent.
import { affinerResultats } from '../lib/menus/filtresRecettes';
import {
  calculerPrixCatalogue,
  prixCatalogueEnMemoire,
  prixParPersonneCase,
  clePrix,
  resetPrixCatalogue,
  TRANCHE_MAX,
  BUDGET_MS,
} from '../lib/menus/prixCatalogue';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import { getCatalog, getIngredients, resetMenusCache } from '../lib/menus/recipes';
import { getCore, idFromRow } from '../lib/menus/catalog';
import { estimateRecipeCost } from '../lib/menus/pricing';

const fixture = () => ({
  meta: require('../data/menus/gen-fixture/meta.js'),
  hdr: require('../data/menus/gen-fixture/hdr.js'),
  loaders: require('../data/menus/gen-fixture/loaders.js'),
});

describe('tri par prix : prix affiché', () => {
  test('cols.prix (exact) prime sur la colonne cost arrondie au dixième', () => {
    // colonne : 0,1 € pour les trois (0,10 / 0,08 / 0,14 arrondis) ; prix exacts différents
    const cols = {
      cost: new Uint16Array([1, 1, 1]),
      time: new Uint8Array([2, 2, 2]),
      prot: new Uint8Array([10, 10, 10]),
      prix: new Float32Array([0.1, 0.08, 0.14]),
    };
    expect(affinerResultats([0, 1, 2], [], { tri: 'prix' }, cols, null)).toEqual([1, 0, 2]);
    // sans prix exacts : ordre d'origine gardé à égalité d'arrondi
    const sans = { ...cols, prix: null };
    expect(affinerResultats([0, 1, 2], [], { tri: 'prix' }, sans, null)).toEqual([0, 1, 2]);
  });

  test('budget par portion sur le prix exact ; prix inconnu jamais écarté, trié en dernier', () => {
    const cols = {
      cost: new Uint16Array([20, 20, 0]),
      prix: new Float32Array([1.96, 2.04, 0]),
    };
    expect(affinerResultats([0, 1, 2], [], { maxCost: 2 }, cols, null)).toEqual([0, 2]);
    expect(affinerResultats([0, 1, 2], [], { tri: 'prix' }, cols, null)).toEqual([0, 1, 2]);
  });

  test('recettes écrites à la main : prix de infoLegacy, mêlées aux cases du catalogue', () => {
    const legacy = [{ id: 'a' }, { id: 'b' }];
    const info = (r) => ({ cout: r.id === 'a' ? 0.09 : 0.2, temps: 10, prot: 5, kcal: 300 });
    const cols = { prix: new Float32Array([0.1, 0.08]) };
    expect(affinerResultats([0, -1, 1, -2], legacy, { tri: 'prix' }, cols, info)).toEqual([1, -1, 0, -2]);
  });
});

describe('prix exacts du catalogue', () => {
  beforeEach(() => {
    resetMenusCache();
    resetPrixCatalogue();
    setGenSource(fixture());
  });
  afterAll(() => {
    setGenSource(null);
    resetGenSource();
    resetMenusCache();
    resetPrixCatalogue();
  });

  test('même prix par personne que la carte (estimateRecipeCost sur la recette matérialisée)', () => {
    const cat = getCatalog();
    const ings = getIngredients();
    const c = getCore();
    expect(c.status).toBe('ready');
    const pantry = ['huile-olive'];
    for (let row = 0; row < Math.min(c.N, 40); row++) {
      const r = cat.get(idFromRow(row));
      const carte = estimateRecipeCost(r, ings, 3, { pantry }).perPerson;
      expect(prixParPersonneCase(c, row, ings, 3, pantry)).toBeCloseTo(carte, 5);
    }
    expect(prixParPersonneCase(c, -1, ings, 3, pantry)).toBe(0);
    expect(prixParPersonneCase(null, 0, ings, 3, pantry)).toBe(0);
  });

  test('calcul par tranches, mémorisé pour le même foyer et placard, refait sinon', async () => {
    getCatalog();
    const ings = getIngredients();
    let pauses = 0;
    const prix = await calculerPrixCatalogue({
      ingredients: ings,
      persons: 2,
      pantry: ['sel'],
      now: () => 0,
      yieldFn: () => {
        pauses++;
        return Promise.resolve();
      },
    });
    expect(prix).toBeInstanceOf(Float32Array);
    expect(prix.length).toBe(getCore().N);
    // horloge figée : une pause toutes les TRANCHE_MAX cases, aucune après la dernière
    expect(pauses).toBe(Math.ceil(getCore().N / TRANCHE_MAX) - 1);
    expect(prixCatalogueEnMemoire(ings, 2, ['sel'])).toBe(prix);
    expect(prixCatalogueEnMemoire(ings, 3, ['sel'])).toBe(null);
    expect(clePrix(2, ['b', 'a'])).toBe(clePrix(2, ['a', 'b']));
  });

  test('annulé en cours : rien de mémorisé', async () => {
    getCatalog();
    const ings = getIngredients();
    if (getCore().N <= 1) return; // fixture trop petite pour une pause
    const prix = await calculerPrixCatalogue({
      ingredients: ings,
      persons: 2,
      pantry: [],
      yieldFn: () => Promise.resolve(),
      cancelled: () => true,
      now: (() => {
        let t = 0;
        return () => (t += BUDGET_MS);
      })(),
    });
    expect(prix).toBe(null);
    expect(prixCatalogueEnMemoire(ings, 2, [])).toBe(null);
  });

  test('tranche coupée par le temps : téléphone lent = pause après chaque case trop longue', async () => {
    getCatalog();
    const ings = getIngredients();
    resetPrixCatalogue();
    const N = getCore().N;
    let t = 0;
    let pauses = 0;
    const prix = await calculerPrixCatalogue({
      ingredients: ings,
      persons: 4,
      pantry: [],
      now: () => (t += BUDGET_MS),
      yieldFn: () => {
        pauses++;
        return Promise.resolve();
      },
    });
    expect(prix.length).toBe(N);
    expect(pauses).toBe(N - 1);
    // mêmes prix qu'un calcul sans pause
    resetPrixCatalogue();
    const sansPause = await calculerPrixCatalogue({ ingredients: ings, persons: 4, pantry: [] });
    expect(Array.from(prix)).toEqual(Array.from(sansPause));
  });
});
