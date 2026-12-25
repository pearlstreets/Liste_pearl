// Pâtes + steak haché (écrits ou photographiés) : les premières recettes contiennent exactement les deux,
// et aucune autre viande.
import { getRecipes, getIngredients, getCatalog, getTexts } from '../lib/menus/recipes';
import { defaultProfile } from '../lib/menus/profile';
import { construireLexique, comprendre } from '../lib/menus/demander';
import { repondreRecettes, clesDepuisNoms, recettesAvecIngredients, listerProches } from '../lib/menus/demanderRecettes';
import { rechercheExacte, reponseExacte, estViande, avecMesAliments } from '../lib/menus/ingredientsExacts';
import { searchCatalog } from '../lib/menus/searchIndex';
import { searchRecipes } from '../lib/menus/search';
import fr from '../locales/fr.json';

jest.setTimeout(60000);
const ingredients = getIngredients();
const catalog = getCatalog();
const recipes = getRecipes();
const lire0 = (k) => k.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), fr.menus);
const t = (k) => (typeof lire0(k) === 'string' ? lire0(k) : `menus.${k}`);
const lexique = construireLexique(t);
const texts = getTexts('fr');
const noms = Object.keys(ingredients).map((key) => ({ key, name: texts.ingredientName(key) }));
const ctx = { catalog, recipes, myRecipes: [], ingredients, profile: defaultProfile(), lang: 'fr', fridge: [], plan: null, texts };
const cles = (r) => r.ingredients.map((x) => x.key);
const titre = (r) => texts.recipeTitle(r.id);
const verifier = (liste, min = 5) => {
  expect(liste.length).toBeGreaterThanOrEqual(min);
  for (const r of liste) {
    const c = cles(r);
    expect([titre(r), c.includes('pates'), c.includes('boeuf-hache')]).toEqual([titre(r), true, true]);
    expect([titre(r), c.filter((k) => k !== 'boeuf-hache' && estViande(k, ingredients))]).toEqual([titre(r), []]);
  }
};
const verifierHache = (l) => {
  for (const r of l) {
    expect([titre(r), cles(r).includes('boeuf-hache')]).toEqual([titre(r), true]);
    expect([titre(r), cles(r).filter((k) => k !== 'boeuf-hache' && estViande(k, ingredients))]).toEqual([titre(r), []]);
  }
};
// Les deux ingrédients d'abord, puis des suggestions proches : un seul des deux (dont un burger), jamais d'autre viande.
const verifierSuite = (l) => {
  const deux = (r) => cles(r).includes('pates') && cles(r).includes('boeuf-hache');
  const n = l.findIndex((r) => !deux(r));
  verifier(l.slice(0, n));
  const suite = l.slice(n);
  expect(suite.length).toBeGreaterThanOrEqual(5);
  for (const r of suite) {
    expect([titre(r), deux(r), cles(r).includes('pates') || cles(r).includes('boeuf-hache')]).toEqual([titre(r), false, true]);
    expect([titre(r), cles(r).filter((k) => k !== 'boeuf-hache' && estViande(k, ingredients))]).toEqual([titre(r), []]);
  }
  expect(cles(suite[0])).toContain('pain-burger');
  expect(suite.some((r) => cles(r).includes('pates'))).toBe(true);
};
const recettesDe = (rep) => rep.actions.map((a) => catalog.get(a.recetteId)).filter(Boolean);
const lire = (phrase) => comprendre(phrase, { domaine: 'recettes', lexique, ingredients: noms, mois: 11, aujourdhui: 0 });

test.each([
  'pâtes steak haché', 'steack haché et pates', "j'ai des pâtes et de la viande hachée", 'pate et viande bh',
  'recette avec pâtes et steak haché', 'spaghetti boeuf haché', "j'ai pate et viande bh",
])('écrit : %s', (phrase) => {
  const i = lire(phrase);
  expect(i.groupesIng).toEqual(expect.arrayContaining([['pates'], ['boeuf-hache']]));
  const rep = repondreRecettes(i, ctx);
  if (process.env.VOIR) console.log(phrase, i.mode, recettesDe(rep).map(titre));
  verifierSuite(recettesDe(rep));
  expect(reponseExacte(i, rep)).toBe(true);
});

test('photo : steak haché + pâtes', () => {
  const r = clesDepuisNoms(['Steak haché', 'Pâtes'], { lexique, ingredients: noms });
  expect(r.cles.sort()).toEqual(['boeuf-hache', 'pates']);
  verifierSuite(recettesDe(recettesAvecIngredients(r.cles, ctx, r.groupes)));
});

test('avec un filtre : jamais d autre viande', () => {
  const i = lire('rapide avec pâtes et steak haché');
  const l = recettesDe(repondreRecettes(i, ctx));
  if (process.env.VOIR) console.log('RAPIDE', i.mode, i.filtres, l.map(titre));
  expect(l.length).toBeGreaterThanOrEqual(5);
  for (const r of l) expect(cles(r).filter((k) => k !== 'boeuf-hache' && estViande(k, ingredients))).toEqual([]);
});

test('liste sous la barre : suggestions proches après les exactes', () => {
  const e = rechercheExacte('pâtes steak haché', { lexique, noms, ingredients });
  const l = listerProches(ctx, { filtres: { ...e.filters, requiredIngredients: undefined }, have: e.groupes.flat(), groupes: e.groupes, limite: 40, placard: true }).map((x) => x.recipe);
  expect(l.length).toBeGreaterThanOrEqual(30);
  expect(cles(l[0])).toContain('pain-burger');
  for (const r of l) expect(cles(r).filter((k) => k !== 'boeuf-hache' && estViande(k, ingredients))).toEqual([]);
});

test('négation, question : ni exigé, ni sans IA', () => {
  for (const p of ['pâtes sans jambon', 'poulet sans riz', 'pasta without eggs']) {
    const i = lire(p);
    expect([p, i.negation, i.groupesIng]).toEqual([p, true, []]);
    expect(rechercheExacte(p, { lexique, noms, ingredients })).toBeNull();
    expect(reponseExacte(i, repondreRecettes(i, ctx))).toBe(false);
  }
  const q = lire('combien de temps cuire des pâtes avec un steak haché ?');
  expect(reponseExacte(q, repondreRecettes(q, ctx))).toBe(false);
});

test('photo : noms précis, jamais une viande à la place d une autre', () => {
  const de = (n) => clesDepuisNoms([n], { lexique, ingredients: noms }).cles;
  for (const n of ['鶏ひき肉', 'turkey mince meat', 'viande hachée de porc', 'viande hachée de poulet', 'steak haché de porc'])
    expect([n, de(n).includes('boeuf-hache')]).toEqual([n, false]);
  for (const n of ['steak de soja', 'steak végétal', 'steak de saumon', 'salmon steak', 'pork steak'])
    expect([n, de(n).includes('boeuf-rumsteck')]).toEqual([n, false]);
  expect(de('steak')).toEqual(['boeuf-rumsteck']);
  expect(de('bouillon de poulet')).toEqual(['bouillon']);
  expect(de('chicken stock')).toEqual(['bouillon']);
  expect(de('jambon de parme')).toEqual(['jambon-cru']);
  expect(de('jambon')).toEqual(['jambon-blanc']);
});

test('poulet curry : le curry reste exigé', () => {
  const e = rechercheExacte('poulet curry', { lexique, noms, ingredients });
  expect(e.query).toContain('curry');
  const l = recettesDe(repondreRecettes(lire('poulet curry'), ctx));
  expect(l.length).toBeGreaterThan(0);
  expect(cles(l[0])).toContain('curry');
});

test('titre de plat : recherche habituelle, le bon plat en tête', () => {
  for (const [q, mot] of [['soupe à l\'oignon', /oignon/i], ['riz au lait', /riz au lait/i], ['steak au poivre', /poivre/i],
    ['pâtes au pesto', /pesto/i], ['tarte tomate', /tarte/i]]) {
    const i = lire(q);
    const rep = repondreRecettes(i, ctx);
    const l = recettesDe(rep).map(titre);
    if (process.env.VOIR) console.log(q, i.mode, l);
    expect([q, l.slice(0, 2).some((x) => mot.test(x))]).toEqual([q, true]);
    expect([q, reponseExacte(i, rep)]).toEqual([q, false]);
    expect([q, rechercheExacte(q, { lexique, noms, ingredients })]).toEqual([q, null]);
  }
  expect(lire('pâtes au steak haché').groupesIng).toHaveLength(2);
});

test('un seul aliment ou un plat : la viande écrite est dans les recettes', () => {
  for (const q of ['poulet', 'poulet rôti', 'poulet au curry', 'poulet basquaise', 'soupe poulet', 'tacos poulet', 'dîner rapide poulet']) {
    const rep = repondreRecettes(lire(q), ctx);
    expect([q, rep.cle]).toEqual([q, 'rep.recettes']);
    for (const x of recettesDe(rep))
      expect([q, titre(x), cles(x).some((k) => k.includes('poulet')) || /poulet/i.test(titre(x))]).toEqual([q, titre(x), true]);
  }
});

test('steak haché seul : les steaks hachés d abord, toujours du bœuf haché', () => {
  const l = recettesDe(repondreRecettes(lire('steak haché'), ctx));
  if (process.env.VOIR) console.log('STEAK', l.map(titre));
  expect(l.length).toBeGreaterThanOrEqual(5);
  expect(titre(l[0])).toMatch(/steaks? hach/i);
  verifierHache(l);
});

test('bouton « Recettes avec ce que j ai » : aliments écrits, sinon ceux du frigo', () => {
  const i = lire(fr.menus.demander.sug.recettes1);
  const ecrits = avecMesAliments(i, { saisie: lire('pâtes steak haché'), fridge: ['poulet-filet'] });
  const frigo = avecMesAliments(i, { saisie: null, fridge: ['pates', 'boeuf-hache'] });
  for (const x of [ecrits, frigo]) {
    const rep = repondreRecettes(x, ctx);
    verifierSuite(recettesDe(rep));
    expect(reponseExacte(x, rep)).toBe(true);
  }
  expect(avecMesAliments(i, { saisie: lire('bonjour'), fridge: [] })).toBe(i);
  expect(repondreRecettes(i, ctx).cle).toBe('rep.frigoVide');
});

test('aliment « Toujours » : les suggestions restent ; sans viande citée, aucune viande', () => {
  const pour = (groupes, pantry) =>
    listerProches({ ...ctx, profile: { ...ctx.profile, pantry } }, { filtres: {}, have: groupes.flat(), groupes, limite: 40, placard: true }).map((x) => x.recipe);
  const a = pour([['pates'], ['boeuf-hache']], ['pates', 'boeuf-hache']);
  expect(a.some((r) => cles(r).includes('pates'))).toBe(true);
  expect(a.some((r) => cles(r).includes('boeuf-hache'))).toBe(true);
  const b = pour([['pates'], ['pesto']], []);
  expect(b.length).toBeGreaterThan(5);
  for (const r of b) expect([titre(r), cles(r).filter((k) => estViande(k, ingredients))]).toEqual([titre(r), []]);
});

test('photo d un frigo plein : la viande citée, jamais une autre', () => {
  const r = clesDepuisNoms(['steak haché', 'spaghetti', 'tomates', 'oignon', 'lait', 'carottes', 'yaourt'], { lexique, ingredients: noms });
  const l = recettesDe(recettesAvecIngredients(r.cles, ctx, r.groupes));
  expect(l.length).toBeGreaterThanOrEqual(5);
  for (const x of l) expect(cles(x).filter((k) => k !== 'boeuf-hache' && estViande(k, ingredients))).toEqual([]);
  expect(cles(l[0])).toContain('boeuf-hache');
});

test('liste sous la barre : mêmes règles, catalogue et recettes écrites à la main', () => {
  for (const q of ['pâtes steak haché', 'pates et viande hachée']) {
    const e = rechercheExacte(q, { lexique, noms, ingredients });
    expect(e).toBeTruthy();
    const opts = { ...e, titleOf: (r) => ctx.texts.recipeTitle(r.id), ingredientNameOf: ctx.texts.ingredientName };
    const r = searchCatalog({ ...opts, catalog, lang: 'fr', limit: 40, diversify: true });
    verifier(Array.from(r.refs).map((x) => (x < 0 ? r.legacy[-x - 1] : catalog.getRow(x))).filter(Boolean));
    verifier(searchRecipes(recipes, opts), 1);
  }
});

test('recherches habituelles inchangées', () => {
  for (const q of ['tarte aux pommes', 'spaghetti', 'poulet', 'pâte feuilletée', 'gratin dauphinois', 'steak', ''])
    expect([q, rechercheExacte(q, { lexique, noms, ingredients })]).toEqual([q, null]);
  expect(lire('poulet riz').groupesIng.some((g) => g.includes('poulet-filet') && g.includes('cuisse-poulet'))).toBe(true);
});
