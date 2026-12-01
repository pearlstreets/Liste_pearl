// Groupes de l'écran Découvrir : classement au build (scripts/menus-gen/groupes.js), fichier à jour
// (data/menus/groupes.js), colonne lue par l'application (lib/menus/groups.js), filtre instantané (filterMask,
// filterRecipes, searchCatalog), repli sans données et nouvelle valeur de course « boisson ».
import path from 'path';
import { setGenSource, resetGenSource } from '../lib/menus/genSource';
import { getCore, idFromRow } from '../lib/menus/catalog';
import { getCatalog, getRecipes, getIngredients, resetMenusCache } from '../lib/menus/recipes';
import { filterMask, searchCatalog } from '../lib/menus/searchIndex';
import { filterRecipes } from '../lib/menus/search';
import { eligibleRecipes } from '../lib/menus/planner';
import { eligibleCatalog } from '../lib/menus/pool';
import { cleanMyRecipe } from '../lib/menus/myRecipes';
import { recipePortionScale } from '../lib/menus/needs';
import {
  GROUPS,
  groupColumn,
  groupOfRecipe,
  visibleGroups,
  fallbackGroup,
} from '../lib/menus/groups';

const { GROUPES, groupeDe } = require('../scripts/menus-gen/groupes');
const { construire } = require('../scripts/menus-gen/build-groupes');
const { verifierRecette, COURSES } = require('../scripts/menus-gen/regles-recette');
const INFOS = require('../data/menus/ingredients.json');
const DATA = require('../data/menus/groupes');
const RACINE = path.join(__dirname, '..');

const genReel = () => ({
  meta: require('../data/menus/gen/meta.js'),
  hdr: require('../data/menus/gen/hdr.js'),
  loaders: require('../data/menus/gen/loaders.js'),
  monde: {
    meta: require('../data/menus/monde/meta.js'),
    loaders: require('../data/menus/monde/loaders.js'),
  },
});
const genFixture = (extra = {}) => ({
  meta: require('../data/menus/gen-fixture/meta.js'),
  hdr: require('../data/menus/gen-fixture/hdr.js'),
  loaders: require('../data/menus/gen-fixture/loaders.js'),
  monde: {
    meta: require('../data/menus/monde-fixture/meta.js'),
    loaders: require('../data/menus/monde-fixture/loaders.js'),
  },
  ...extra,
});

function utiliser(src) {
  resetMenusCache();
  setGenSource(src);
}
afterEach(() => {
  setGenSource(null);
  resetGenSource();
  resetMenusCache();
});

const g = (r) => groupeDe(r, INFOS);

describe('classement au build', () => {
  test('meme liste de groupes cote build et cote application', () => {
    expect(GROUPS).toEqual(GROUPES);
    expect(DATA.GROUPES).toEqual(GROUPES);
  });

  test('exemples a la main : chaque recette dans le groupe attendu', () => {
    const cas = [
      [
        {
          course: 'petit-dejeuner',
          sub: 'boissons',
          titre: 'Smoothie fraises et bananes au yaourt',
        },
        'boissons',
      ],
      [
        { course: 'petit-dejeuner', sub: 'boissons', titre: 'Milkshake aux framboises' },
        'boissons',
      ],
      [
        { course: 'boisson', sub: 'boissons', titre: 'Bissap, jus d hibiscus', monde: true },
        'boissons',
      ],
      [
        {
          course: 'petit-dejeuner',
          sub: 'petit_dejeuner',
          titre: "Sinh tố bơ, boisson vietnamienne à l'avocat",
          monde: true,
        },
        'boissons',
      ],
      [
        { course: 'petit-dejeuner', sub: 'petit_dejeuner', titre: 'Pancakes aux myrtilles' },
        'petit-dejeuner',
      ],
      [{ course: 'entree', sub: 'soupes', titre: 'Velouté de courgettes au curry' }, 'soupes'],
      [
        {
          course: 'plat',
          sub: 'viandes',
          titre: 'Bún bò Huế, soupe de nouilles épicée au bœuf',
          monde: true,
          cles: ['boeuf-paleron'],
        },
        'soupes',
      ],
      [
        { course: 'plat', sub: 'viandes', titre: 'Pho bo, bouillon de bœuf', monde: true },
        'soupes',
      ],
      [
        { course: 'plat', sub: 'salades', titre: 'Salade de pâtes au poulet, avocat et maïs' },
        'salades',
      ],
      [
        {
          course: 'entree',
          sub: 'salades',
          titre: 'Kachumber, salade indienne de concombre',
          monde: true,
        },
        'salades',
      ],
      // monde : « salade » en accompagnement ne fait pas une salade, la viande compte
      [
        {
          course: 'plat',
          sub: 'salades',
          titre: 'Khorovats, brochettes de porc grillées et salade de légumes',
          monde: true,
          cles: ['porc-echine'],
        },
        'viandes',
      ],
      // monde : sauce de poisson parmi les ingrédients, poulet en principal
      [
        {
          course: 'plat',
          sub: 'poissons',
          titre: 'Gaeng keow wan, curry vert thaï au poulet',
          monde: true,
          cles: ['poulet-filet'],
        },
        'viandes',
      ],
      [
        { course: 'plat', sub: 'poissons', titre: 'Pavés de saumon au four, sauce vierge' },
        'poissons',
      ],
      [
        { course: 'plat', sub: 'vegetarien', titre: 'Curry jaune de tofu au brocoli' },
        'vegetarien',
      ],
      [
        { course: 'plat', sub: 'oeufs', titre: 'Frittata au chèvre', cles: ['oeuf', 'chevre'] },
        'vegetarien',
      ],
      [
        {
          course: 'plat',
          sub: 'gratins',
          titre: 'Gratin de navets aux lardons',
          cles: ['lardons', 'navet'],
        },
        'viandes',
      ],
      [{ course: 'plat', sub: 'pates_riz', titre: 'Penne alla norma' }, 'pates-riz'],
      [
        {
          course: 'plat',
          sub: 'viandes',
          titre: 'Paella valencienne au poulet',
          monde: true,
          cles: ['poulet-filet'],
        },
        'pates-riz',
      ],
      [
        { course: 'plat', sub: 'pizzas', titre: 'Pizza jambon, olives noires et mozzarella' },
        'tartes-pizzas',
      ],
      [
        {
          course: 'plat',
          sub: 'viandes',
          titre: 'Cornish pasties, chaussons de Cornouailles au bœuf',
          monde: true,
          cles: ['boeuf-paleron'],
        },
        'tartes-pizzas',
      ],
      [{ course: 'entree', sub: 'accompagnements', titre: 'Purée de carottes' }, 'accompagnements'],
      [{ course: 'entree', sub: 'aperitif', titre: 'Houmous à la betterave' }, 'entrees'],
      [
        {
          course: 'entree',
          sub: 'aperitif',
          titre: 'Cóctel de camarón, cocktail de crevettes',
          monde: true,
        },
        'entrees',
      ],
      [{ course: 'dessert', sub: 'desserts', titre: 'Compote de pommes et de poires' }, 'fruits'],
      [
        {
          course: 'dessert',
          sub: 'desserts',
          titre: 'Salade de fraises, kiwis et oranges à la menthe',
        },
        'fruits',
      ],
      [
        { course: 'dessert', sub: 'desserts', titre: 'Ananas frais au gingembre et citron vert' },
        'fruits',
      ],
      [{ course: 'dessert', sub: 'desserts', titre: 'Mousse au chocolat noir' }, 'desserts'],
      [
        { course: 'dessert', sub: 'desserts', titre: 'Crumble aux pommes', cles: ['pomme'] },
        'desserts',
      ],
      [{ course: 'dessert', sub: 'gateaux', titre: 'Gâteau moelleux à la banane' }, 'gateaux'],
      [
        {
          course: 'dessert',
          sub: 'desserts',
          titre: 'Cozonac, brioche roumaine aux noix',
          monde: true,
        },
        'pains',
      ],
      [
        {
          course: 'petit-dejeuner',
          sub: 'petit_dejeuner',
          titre: 'Brötchen, petits pains allemands croustillants du matin',
          monde: true,
        },
        'pains',
      ],
      [
        {
          course: 'entree',
          sub: 'aperitif',
          titre: "Naan à l'ail et à la coriandre cuit à la poêle",
          monde: true,
        },
        'pains',
      ],
      // pains garnis, perdus ou en dessert de pain : pas dans les pains
      [
        { course: 'petit-dejeuner', sub: 'petit_dejeuner', titre: 'Pain perdu à la cannelle' },
        'petit-dejeuner',
      ],
      [
        {
          course: 'plat',
          sub: 'viandes',
          titre: 'Pitas de poulet grillé, sauce tzatziki',
          cles: ['poulet-filet'],
        },
        'viandes',
      ],
      [
        {
          course: 'dessert',
          sub: 'desserts',
          titre: 'Germknödel, brioches vapeur fourrées aux prunes',
          monde: true,
        },
        'gateaux',
      ],
    ];
    for (const [r, attendu] of cas) expect([r.titre, g(r)]).toEqual([r.titre, attendu]);
  });

  test('aucune boisson jamais classee en plat, aucun plat en boisson', () => {
    const plats = ['viandes', 'poissons', 'vegetarien', 'pates-riz', 'tartes-pizzas'];
    expect(plats).not.toContain(g({ course: 'boisson', titre: 'Pain perdu' }));
    expect(g({ course: 'plat', sub: 'viandes', titre: 'Poulet au sirop d érable' })).toBe(
      'viandes'
    );
  });

  test('data/menus/groupes.js et groupes-fixture.js sont a jour (relancer build-groupes.js)', () => {
    expect(construire(RACINE, false)).toEqual(DATA);
    expect(construire(RACINE, true)).toEqual(require('../data/menus/groupes-fixture'));
  });

  test('aucun groupe vide, aucun groupe minuscule ; leger', () => {
    // pains : groupe plus petit par nature (pains, pains plats et brioches seulement)
    for (const [i, n] of DATA.COMPTES.entries())
      expect([GROUPES[i], n >= (GROUPES[i] === 'pains' ? 50 : 100)]).toEqual([GROUPES[i], true]);
    const octets = require('fs').statSync(path.join(RACINE, 'data', 'menus', 'groupes.js')).size;
    expect(octets).toBeLessThan(20 * 1024);
  });
});

describe('colonne et filtre dans l application', () => {
  test('catalogue reel : colonne lue telle quelle (empreintes valides), comptes du build', () => {
    utiliser(genReel());
    getCatalog();
    const c = getCore();
    expect(c.status).toBe('ready');
    expect(c.mondeN).toBeGreaterThan(0);
    const col = groupColumn(c);
    const n = GROUPS.map(() => 0);
    for (let i = 0; i < c.N; i++) if (!(c.cols.flags[i] & 4)) n[col[i]]++;
    const ecrites = GROUPS.map(() => 0);
    for (const ch of DATA.ecrites) ecrites['ABCDEFGHIJKLMNOP'.indexOf(ch)]++;
    expect(n.map((x, i) => x + ecrites[i])).toEqual(DATA.COMPTES);
    expect(visibleGroups()).toEqual(GROUPS);
  });

  test('filtre par groupe : cases du groupe seulement, combinable avec les autres filtres, rapide', () => {
    utiliser(genReel());
    const cat = getCatalog();
    const c = getCore();
    const col = groupColumn(c);
    for (const grp of ['boissons', 'soupes', 'desserts', 'fruits', 'petit-dejeuner']) {
      const t0 = Date.now();
      const m = filterMask(c, { group: grp });
      const dt = Date.now() - t0;
      expect(dt).toBeLessThan(250);
      let k = 0;
      for (let i = 0; i < c.N; i++)
        if (m[i]) {
          k++;
          expect(col[i]).toBe(GROUPS.indexOf(grp));
        }
      expect(k).toBeGreaterThan(50);
      const vegan = filterMask(c, { group: grp, tags: ['vegan'], maxTimeMin: 30 });
      for (let i = 0; i < c.N; i++) if (vegan[i]) expect(m[i]).toBe(1);
    }
    // smoothies générés : dans les boissons
    const boissons = searchCatalog({
      catalog: cat,
      query: 'smoothie',
      filters: { group: 'boissons' },
    });
    expect(boissons.total).toBeGreaterThan(50);
    const sansGroupe = searchCatalog({
      catalog: cat,
      query: 'smoothie',
      filters: { group: 'plats-inconnus' },
    });
    expect(sansGroupe.total).toBe(0);
    // échantillon des résultats : objets du bon groupe (générés, monde et écrits à la main)
    const res = searchCatalog({ catalog: cat, filters: { group: 'soupes' }, limit: 80 });
    expect(res.total).toBeGreaterThan(300);
    for (const v of Array.from(res.refs).slice(0, 80)) {
      const r = v >= 0 ? cat.getRow(v) : res.legacy[-v - 1];
      expect(groupOfRecipe(r)).toBe('soupes');
    }
    expect(idFromRow(0)).toMatch(/^g-/);
  });

  test('recettes ecrites a la main et personnelles : filterRecipes par groupe', () => {
    utiliser(genFixture());
    const recettes = getRecipes();
    const soupes = filterRecipes(recettes, { group: 'soupes' });
    expect(soupes.length).toBeGreaterThan(5);
    for (const r of soupes) expect(groupOfRecipe(r)).toBe('soupes');
    const perso = [
      { id: 'my-a', course: 'plat', ingredients: [{ key: 'saumon' }] },
      { id: 'my-b', course: 'plat', ingredients: [{ key: 'poulet-filet' }] },
      { id: 'my-c', course: 'plat', ingredients: [{ key: 'tofu' }] },
      { id: 'my-d', course: 'boisson', ingredients: [{ key: 'lait' }] },
      { id: 'my-e', course: 'dessert', ingredients: [] },
    ];
    expect(perso.map(groupOfRecipe)).toEqual([
      'poissons',
      'viandes',
      'vegetarien',
      'boissons',
      'desserts',
    ]);
    expect(filterRecipes(perso, { group: 'boissons' }).map((r) => r.id)).toEqual(['my-d']);
  });

  test('donnees absentes ou d un autre catalogue : repli d apres course et sub, jamais d erreur', () => {
    utiliser(genFixture({ groupes: null }));
    getCatalog();
    const c = getCore();
    const col = groupColumn(c);
    for (let i = 0; i < c.N; i++)
      if (!(c.cols.flags[i] & 4))
        expect(GROUPS[col[i]]).toBe(
          fallbackGroup(c.COURSES[c.cols.course[i]], c.SUBS[c.cols.sub[i]])
        );
    // données du catalogue réel sur le jeu de test : empreintes différentes, même repli
    utiliser(genFixture({ groupes: DATA }));
    getCatalog();
    expect(Array.from(groupColumn(getCore()))).toEqual(Array.from(col));
    // données du jeu de test : lues telles quelles
    utiliser(genFixture({ groupes: require('../data/menus/groupes-fixture') }));
    getCatalog();
    const fx = require('../data/menus/groupes-fixture');
    const c2 = getCore();
    const col2 = groupColumn(c2);
    for (let i = 0; i < c2.genN; i++)
      expect(GROUPS[col2[i]]).toBe(GROUPS['ABCDEFGHIJKLMNOP'.indexOf(fx.gen[i])]);
  });
});

describe('course boisson', () => {
  // segment monde du jeu de test dont la premiere recette devient une boisson (code 4)
  function avecBoisson() {
    const base = genFixture({ groupes: null });
    const L = base.monde.loaders;
    const loaders = {
      ...L,
      hdr: (k) => {
        const h = L.hdr(k);
        return k === 0 ? { ...h, course: `E${h.course.slice(1)}` } : h;
      },
    };
    return { ...base, monde: { meta: base.monde.meta, loaders } };
  }

  test('acceptee par le validateur, les recettes personnelles et le catalogue', () => {
    expect(COURSES).toContain('boisson');
    const errs = [];
    verifierRecette({ id: 'x', course: 'boisson' }, { ings: {}, err: (m) => errs.push(m) });
    expect(errs.some((m) => /course inconnue/.test(m))).toBe(false);
    expect(
      cleanMyRecipe({
        id: 'my-1',
        title: 'Thé glacé',
        course: 'boisson',
        ingredients: [{ key: 'citron', qty: 1, unit: 'u' }],
      }).course
    ).toBe('boisson');
    utiliser(avecBoisson());
    const cat = getCatalog();
    const c = getCore();
    expect(c.mondeReason).toBe('');
    expect(c.COURSES).toContain('boisson');
    const r = cat.getRow(c.mondeBase);
    expect(r.course).toBe('boisson');
    expect(groupOfRecipe(r)).toBe('boissons');
    expect(recipePortionScale({}, r)).toBe(1);
  });

  test('jamais proposee comme plat dans les menus de la semaine', () => {
    utiliser(avecBoisson());
    const cat = getCatalog();
    const c = getCore();
    const el = eligibleCatalog(cat, getIngredients(), undefined);
    expect(Array.from(el.gen.rows)).not.toContain(c.mondeBase);
    // repli sans plat : desserts, petits-déjeuners et boissons restent exclus
    const legacy = eligibleRecipes({
      recipes: [
        { id: 'b', course: 'boisson', ingredients: [], tags: [] },
        { id: 'e', course: 'entree', ingredients: [], tags: [] },
      ],
      ingredients: getIngredients(),
    });
    expect(legacy.mains.map((x) => x.id)).not.toContain('b');
  });
});
