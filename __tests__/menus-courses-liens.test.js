// Menus, Ma Liste et panier : ce qui est déjà parti (liste, panier, achats) n'est jamais redemandé ni doublé, les
// ingrédients d'un plat remplacé quittent la liste, et seuls les jours à venir comptent dans les courses.
const mockStore = new Map();
jest.mock('../services/ecransUsage', () => ({ noterEtape: jest.fn(), useEcran: jest.fn(), viderEcrans: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (k) => (mockStore.has(k) ? mockStore.get(k) : null)),
    setItem: jest.fn(async (k, v) => void mockStore.set(k, v)),
    removeItem: jest.fn(async (k) => void mockStore.delete(k)),
    multiSet: jest.fn(async (p) => p.forEach(([k, v]) => mockStore.set(k, v))),
    multiRemove: jest.fn(async (ks) => ks.forEach((k) => mockStore.delete(k))),
  },
}));

import * as pont from '../lib/menus/listBridge';
import * as envois from '../lib/menus/envois';
import { acheterIngredients } from '../lib/menus/acheterIngredients';
import { buildShoppingList, cookingMeals, planRecipes, toListItems } from '../lib/menus/shopping';
import { ingredientQueries } from '../lib/menus/pearl';
import { getTexts } from '../lib/menus/recipes';
import donnees from '../data/menus/ingredients.json';
import { fusionnerHistorique } from '../lib/historiqueServeur';
import { retirerArticles, restaurerArticles } from '../screens/list/logiqueListe';
import { creerAchetesEffaces } from '../screens/list/achetesEffaces';
import { depuisAujourdhui } from '../lib/menus/weeks';
import { marquerNonCuisines, reporterMarqueursPlan } from '../lib/menus/reprise';
import { SYNC_KEYS, mergeFirstLogin } from '../lib/menus/sync';
import { loadEnvois, updateEnvois } from '../lib/menus/storage';

const catalogue = Array.isArray(donnees.ingredients || donnees)
  ? donnees.ingredients || donnees
  : Object.entries(donnees.ingredients || donnees).map(([key, v]) => ({ key, ...v }));

const W = '2026-12-21'; // lundi
const L = 'default';
const nom = (l) => l.key;
const lire = (k) => JSON.parse(mockStore.get(k) || 'null');
const liste = () => lire('SG_ITEMS__default') || [];
const ecrire = (items) => mockStore.set('SG_ITEMS__default', JSON.stringify(items));
const article = (k) => liste().find((x) => x.menusKey === k);

const ing = (key, extra = {}) => ({
  key,
  aisle: 'epicerie',
  pack: { qty: 1, unit: 'u', label: '' },
  pricePerUnit: 1,
  ...extra,
});
const INGS = {
  poisson: ing('poisson'),
  oignon: ing('oignon'),
  pates: ing('pates'),
  riz: ing('riz'),
};
const rec = (id, ings) => ({
  id,
  servings: 2,
  ingredients: Object.entries(ings).map(([key, qty]) => ({ key, qty, unit: 'u' })),
});
const RECETTES = [
  rec('A', { poisson: 2, oignon: 1 }),
  rec('B', { pates: 1, oignon: 1 }),
  rec('C', { riz: 1 }),
];
const repas = (day, recipeId, extra = {}) => ({
  key: `${day}-soir`,
  day,
  slot: 'soir',
  recipeId,
  persons: 2,
  ...extra,
});
const planDe = (...meals) => ({ weekStart: W, meals });

const courses = (plan, depuis = 0) =>
  buildShoppingList({ plan, recipes: RECETTES, ingredients: INGS, profile: {}, depuis });
const besoins =
  (plan, depuis = 0) =>
  (garder, facteurs) =>
    envois.besoinsDuPlan({
      plan,
      recipes: RECETTES,
      ingredients: INGS,
      profile: {},
      depuis,
      garder,
      facteurs,
    });
const enAttente = (plan, depuis = 0, lignes = courses(plan, depuis).lines) =>
  pont.pendingLines(L, lignes, nom, W, besoins(plan, depuis));
const compte = (lignes) => Object.fromEntries(lignes.map((l) => [l.key, l.packs]));
const envoyer = (plan, depuis = 0, lignes = courses(plan, depuis).lines) =>
  pont.envoyerSemaine(L, lignes, {
    nameOf: nom,
    week: W,
    besoins: besoins(plan, depuis),
    made: [],
  });
const retirer = (plan, depuis = 0) => pont.retirerInutiles(W, besoins(plan, depuis));

beforeEach(() => mockStore.clear());

describe('liens-1 : « Commander » retient ce qui est au panier', () => {
  const plan = planDe(repas(0, 'A'));
  const offre = (id) => ({
    offer: { shop: { id: 9, name: 'Boutique' }, product: { id, name: `P${id}` }, price: 2 },
    qty: 2,
  });
  const commander = () =>
    acheterIngredients({
      lines: courses(plan).lines,
      chosen: { poisson: offre(1), oignon: offre(2) },
      suivi: pont.suiviSemaine(L, { nameOf: nom, week: W, besoins: besoins(plan) }),
    });
  const panier = () => (lire('KEY_CART') || []).map((x) => [x.productId, x.qty]);

  test('second appui : rien ne double, le panier est signalé', async () => {
    expect(await commander()).toMatchObject({ n: 2, ok: true });
    expect(await commander()).toMatchObject({ n: 0, deja: 2, ok: true });
    expect(panier()).toEqual([
      [1, 2],
      [2, 2],
    ]);
    expect(await enAttente(plan)).toEqual([]);
  });
  test('retiré du panier sans achat : de nouveau proposé, à la liste comme au panier', async () => {
    await commander();
    mockStore.set('KEY_CART', JSON.stringify(lire('KEY_CART').filter((x) => x.productId !== 1)));
    expect(compte(await enAttente(plan))).toEqual({ poisson: 2 });
    expect(await commander()).toMatchObject({ n: 1 });
    expect(panier()).toEqual([
      [2, 2],
      [1, 2],
    ]);
  });
  test('payé (commande enregistrée, panier vidé) : reste acheté, une seule fois compté', async () => {
    await commander();
    const items = lire('KEY_CART');
    mockStore.set('KEY_CART', '[]');
    mockStore.set(
      'KEY_ORDER_HISTORY',
      JSON.stringify([{ id: 'o', date: new Date(Date.now() + 1000).toISOString(), items }])
    );
    await Promise.all([enAttente(plan), enAttente(plan)]);
    expect(await enAttente(plan)).toEqual([]);
    expect(lire('MENUS_ENVOIS').data[`panier@${W}`].p).toEqual({ poisson: 2, oignon: 1 });
    expect(await commander()).toMatchObject({ n: 0 });
  });
  test('article encore à acheter dans la liste : il peut partir au panier', async () => {
    await envoyer(plan);
    expect(await commander()).toMatchObject({ n: 2 });
  });
});

describe('liens-2 : un article acheté ne redevient pas « à ajouter »', () => {
  const plan = planDe(repas(0, 'A'));
  test('coché, puis retiré par « Vider les achetés »', async () => {
    await envoyer(plan);
    ecrire(liste().map((x) => ({ ...x, crossed: true })));
    expect(await enAttente(plan)).toEqual([]);
    await pont.noterAchetes(L, liste());
    ecrire([]);
    expect(await enAttente(plan)).toEqual([]);
  });
  test('supprimé sans être coché : peut être renvoyé, sans doubler ensuite', async () => {
    await envoyer(plan);
    ecrire(liste().filter((x) => x.menusKey !== 'poisson'));
    expect(compte(await enAttente(plan))).toEqual({ poisson: 2 });
    await envoyer(plan);
    expect(article('poisson').qty).toBe(2);
    expect(await enAttente(plan)).toEqual([]);
  });
  test('coché une autre semaine : la nouvelle semaine le redemande', async () => {
    await envoyer(plan);
    ecrire(liste().map((x) => ({ ...x, crossed: true })));
    const r = await pont.pendingLines(L, courses(plan).lines, nom, '2026-12-28', besoins(plan));
    expect(compte(r)).toEqual({ poisson: 2, oignon: 1 });
  });
  test('ancien registre MENUS_SENT_PACKS toujours lu', async () => {
    mockStore.set(
      'MENUS_SENT_PACKS',
      JSON.stringify({ v: 1, data: { [`${L}@${W}`]: { poisson: 2, oignon: 1 } } })
    );
    ecrire([{ id: '1', name: 'poisson', qty: 2, unit: 'u', menusKey: 'poisson', crossed: true }]);
    expect(compte(await enAttente(plan))).toEqual({ oignon: 1 });
    await envoyer(plan);
    expect(await enAttente(plan)).toEqual([]);
    expect(article('poisson').qty).toBe(2);
  });
});

describe('liens-3 : pas de quantités doublées', () => {
  const plan = planDe(repas(0, 'A'), repas(1, 'B'));
  const recette = (id, persons = 2, p = plan) =>
    pont.envoyerRecette(L, courses(planDe(repas(0, id, { persons }))).lines, {
      nameOf: nom,
      week: W,
      besoins: besoins(p),
      prevu: p.meals.some((m) => m.recipeId === id) ? courses(planDe(repas(0, id))).lines : null,
      fingerprint: `recette:${id}:${persons}`,
    });
  test('recette envoyée seule puis la semaine', async () => {
    expect((await recette('A')).status).toBe('ok');
    await envoyer(plan);
    expect(article('poisson').qty).toBe(2);
    expect(article('oignon').qty).toBe(2);
    expect(article('pates').qty).toBe(1);
  });
  test('la semaine puis la recette : déjà ajoutée ; portions en plus : la différence seulement', async () => {
    await envoyer(plan);
    expect((await recette('A')).status).toBe('already');
    expect(article('poisson').qty).toBe(2);
    expect((await recette('A', 4)).status).toBe('ok');
    expect(article('poisson').qty).toBe(4);
  });
  test('recette hors du menu envoyée, puis mise au menu', async () => {
    await recette('C');
    const avec = planDe(repas(0, 'A'), repas(1, 'C'));
    expect(compte(await enAttente(avec))).toEqual({ poisson: 2, oignon: 1 });
  });
  test('autre téléphone : registre sur le compte, et article de la liste suffisant sans lui', async () => {
    await envoyer(plan);
    expect(SYNC_KEYS).toContain('envois');
    mockStore.delete('MENUS_ENVOIS');
    expect(await enAttente(plan)).toEqual([]);
  });
  test('fusion de deux téléphones : le plus grand compte, jamais la somme', () => {
    const a = { 'default@2026-12-21': { n: { riz: 3 }, plats: { u: 1, l: { '0-soir': ['A'] } } } };
    const b = {
      'default@2026-12-21': {
        n: { riz: 2, ail: 1 },
        x: { riz: 1 },
        plats: { u: 2, l: { '0-soir': ['B'] } },
      },
    };
    const r = mergeFirstLogin({ envois: { u: 5, v: a } }, { envois: { u: 6, v: b } }).data.envois.v;
    expect(r['default@2026-12-21']).toMatchObject({
      n: { riz: 3, ail: 1 },
      x: { riz: 1 },
      plats: { u: 2 },
    });
    expect(envois.unirEnvois(b, a)).toEqual(envois.unirEnvois(a, b));
  });
});

describe('liens-5 : un plat remplacé quitte la liste', () => {
  const plan = planDe(repas(0, 'A'), repas(1, 'B'));
  const change = planDe(repas(0, 'C'), repas(1, 'B'));
  test('seule la part du plat remplacé part', async () => {
    await envoyer(plan);
    expect((await retirer(plan)).n).toBe(0);
    expect((await retirer(change)).n).toBe(2);
    expect(article('poisson')).toBeUndefined();
    expect(article('oignon').qty).toBe(1);
    expect(article('pates').qty).toBe(1);
    expect((await retirer(change)).n).toBe(0);
    expect(compte(await enAttente(change))).toEqual({ riz: 1 });
    expect(compte(await enAttente(plan))).toEqual({ poisson: 2, oignon: 1 });
  });
  test('ce que la personne a ajouté reste, coché ou diminué à la main : intact', async () => {
    ecrire([{ id: 'm', name: 'poisson', qty: 3, unit: 'u', crossed: false }]);
    await envoyer(plan);
    expect(article('poisson').qty).toBe(5);
    await retirer(change);
    expect(article('poisson').qty).toBe(3);

    mockStore.clear();
    await envoyer(plan);
    ecrire(liste().map((x) => (x.menusKey === 'poisson' ? { ...x, crossed: true } : x)));
    await retirer(change);
    expect(article('poisson').qty).toBe(2);

    mockStore.clear();
    await envoyer(plan);
    ecrire(liste().map((x) => (x.menusKey === 'poisson' ? { ...x, qty: 1 } : x)));
    await retirer(change);
    expect(article('poisson').qty).toBe(1);
  });
  test('article renommé : intact ; plat déplacé un autre jour : rien ne part', async () => {
    await envoyer(plan);
    ecrire(liste().map((x) => (x.menusKey === 'poisson' ? { ...x, name: 'Cabillaud' } : x)));
    await retirer(change);
    expect(article('poisson')).toBeTruthy();
    mockStore.clear();
    await envoyer(plan);
    expect((await retirer(planDe(repas(0, 'B'), repas(3, 'A')))).n).toBe(0);
  });
  test('jour devenu passé ou repas préparé en lot, sans changement de plat : rien ne part', async () => {
    await envoyer(plan);
    expect((await retirer(plan, 1)).n).toBe(0);
    expect((await retirer(planDe(repas(0, 'A', { batchOf: 'x' }), repas(1, 'B')))).n).toBe(0);
    // plat à venir remplacé : l'oignon du plat passé, acheté, reste
    expect((await retirer(planDe(repas(0, 'A'), repas(1, 'C')), 1)).n).toBe(2);
    expect(article('oignon').qty).toBe(1);
    expect(article('poisson').qty).toBe(2);
  });
});

describe('cas voisins', () => {
  test('repas préparé en lot, jamais parti avec la semaine : pas redemandé en boucle', async () => {
    const p = planDe(repas(0, 'A', { batchOf: 'x' }), repas(1, 'B'));
    await envoyer(p);
    expect(article('oignon').qty).toBe(1);
    expect(await enAttente(p)).toEqual([]);
  });
  test('quantité libre en grammes : différence seule, retirée quand le plat part', async () => {
    const libre = (g) => [
      {
        key: 'libre:viande',
        free: true,
        unit: 'g',
        qty: g,
        packs: 1,
        usedIn: ['A'],
        priceKnown: false,
      },
    ];
    const b = (g, plats) => () => ({ voulu: g ? { 'libre:viande': g } : {}, plats, complet: true });
    const envoi = (g) =>
      pont.envoyerSemaine(L, libre(g), {
        nameOf: nom,
        week: W,
        besoins: b(g, { '0-soir': ['A', ''] }),
        made: [],
      });
    await envoi(200);
    expect((await envoi(200)).status).toBe('already');
    expect((await envoi(300)).status).toBe('ok');
    expect(lire('MENUS_ENVOIS').data[`${L}@${W}`].n).toEqual({ 'libre:viande': 300 });
    expect((await pont.retirerInutiles(W, b(0, {}))).n).toBe(1);
    expect(liste()).toEqual([]);
  });
  test('recette illisible (catalogue pas prêt) : rien n’est retiré', async () => {
    await envoyer(planDe(repas(0, 'A')));
    expect((await retirer(planDe(repas(0, 'Z')))).n).toBe(0);
    expect(article('poisson').qty).toBe(2);
  });
  test('liste partagée avec moi : jamais touchée', async () => {
    await envoyer(planDe(repas(0, 'A')));
    mockStore.set('SG_LISTS', JSON.stringify([{ id: L, name: 'x', shared: true, shareId: 1 }]));
    const avant = liste();
    await retirer(planDe(repas(0, 'B')));
    expect(liste()).toEqual(avant);
  });
});

describe('jours passés : les courses vont d’aujourd’hui à la fin de la semaine', () => {
  const plan = planDe(repas(0, 'A'), repas(3, 'B'));
  test('depuisAujourdhui', () => {
    expect(depuisAujourdhui(W, new Date(2026, 11, 23))).toBe(2);
    expect(depuisAujourdhui(W, new Date(2026, 11, 18))).toBe(0);
    expect(depuisAujourdhui(W, new Date(2026, 11, 28))).toBe(7);
  });
  test('liste, recettes et prix sans les repas passés ; sans l’option, semaine entière', () => {
    expect(
      courses(plan, 2)
        .lines.map((l) => l.key)
        .sort()
    ).toEqual(['oignon', 'pates']);
    expect(courses(plan, 2).totalEur).toBe(2);
    expect(planRecipes(plan, {}, { depuis: 2 }).map((r) => r.recipeId)).toEqual(['B']);
    expect(cookingMeals(plan, {})).toHaveLength(2);
  });
  test('reste d’un plat passé : pas racheté s’il a été cuisiné, acheté si le menu a été composé après', () => {
    const p = planDe(repas(0, 'A', { cookPersons: 4 }), repas(3, 'A', { leftoverOf: '0-soir' }));
    expect(courses(p, 2).lines).toEqual([]);
    const compose = marquerNonCuisines(null, p, new Date(2026, 11, 23));
    expect(compose.nonCuisines).toEqual(['0-soir']);
    expect(compte(courses(compose, 2).lines)).toEqual({ poisson: 2, oignon: 1 });
    // même plat gardé à la recomposition : il avait été cuisiné
    expect(marquerNonCuisines(p, { ...p }, new Date(2026, 11, 23)).nonCuisines).toBeUndefined();
    expect(reporterMarqueursPlan(compose, { ...p }).nonCuisines).toEqual(['0-soir']);
  });
  test('plat à venir changé : ce que le plat passé a consommé n’est pas compté comme disponible', async () => {
    await envoyer(plan);
    const change = planDe(repas(0, 'A'), repas(3, 'B', { persons: 4 }));
    expect(compte(await enAttente(change, 2))).toEqual({ pates: 1, oignon: 1 });
  });
  test('premier envoi en milieu de semaine : complet, rien à redemander', async () => {
    const p = planDe(repas(0, 'A'), repas(3, 'A'));
    await envoyer(p, 2);
    expect(article('poisson').qty).toBe(2);
    expect(await enAttente(p, 2)).toEqual([]);
  });
});

describe('un article saisi à la main n’est jamais supprimé ni diminué', () => {
  const pese = (g, usedIn = ['A']) => ({
    key: 'farine',
    free: true,
    unit: 'g',
    qty: g,
    packs: 1,
    usedIn,
    priceKnown: false,
  });
  const b = (voulu, plats) => () => ({ voulu, plats, complet: true });
  const envoi = (g, plats = { '0-soir': ['A', ''] }, usedIn = ['A']) =>
    pont.envoyerSemaine(L, [pese(g, usedIn)], {
      nameOf: nom,
      week: W,
      besoins: b({ farine: g }, plats),
      made: [],
    });
  const main = (qty, extra = {}) => ({ id: 'm', name: 'farine', qty, unit: 'u', crossed: false, ...extra });

  test.each([1, 3])('ligne pesée fusionnée avec %i à la main, puis plat retiré', async (qty) => {
    ecrire([main(qty)]);
    await envoi(200);
    expect(liste()[0].qty).toBe(qty + 1);
    expect((await pont.retirerInutiles(W, b({}, {}))).n).toBe(1);
    expect(liste()).toHaveLength(1);
    expect(liste()[0]).toMatchObject({ name: 'farine', qty });
  });
  test('plusieurs envois pesés sur le même article', async () => {
    ecrire([main(2)]);
    await envoi(200);
    await envoi(300);
    await pont.retirerInutiles(W, b({}, {}));
    expect(liste()[0].qty).toBe(2);
  });
  test('ajouté à la main après l’envoi pesé', async () => {
    await envoi(200);
    ecrire(liste().map((x) => ({ ...x, qty: x.qty + 1 })));
    await pont.retirerInutiles(W, b({}, {}));
    expect(liste()[0].qty).toBe(1);
  });
  test('saisi à la main, acheté, puis redemandé par le menu : l’article reste', async () => {
    ecrire([main(3, { crossed: true })]);
    await envoi(200);
    await pont.retirerInutiles(W, b({}, {}));
    expect(liste()).toHaveLength(1);

    mockStore.clear();
    ecrire([{ id: 'm', name: 'poisson', qty: 3, unit: 'u', crossed: true }]);
    await envoyer(planDe(repas(0, 'A')));
    await retirer(planDe(repas(0, 'C')));
    expect(article('poisson')).toMatchObject({ id: 'm', qty: 2 });
  });
});

describe('registre, plan et liste reçus dans n’importe quel ordre', () => {
  const plan = planDe(repas(0, 'A'), repas(1, 'B'));
  const change = planDe(repas(0, 'C'), repas(1, 'B'));
  const cle = `${L}@${W}`;
  const registre = () => lire('MENUS_ENVOIS').data;
  const poser = (v) => mockStore.set('MENUS_ENVOIS', JSON.stringify({ v: 1, data: v }));

  test('liste reçue après le plan et le registre : le plat remplacé part quand même', async () => {
    await envoyer(plan);
    const recue = liste();
    ecrire([]);
    expect((await retirer(change)).n).toBe(0);
    ecrire(recue);
    expect((await retirer(change)).n).toBe(2);
    expect(article('poisson')).toBeUndefined();
    expect(article('oignon').qty).toBe(1);
    expect((await retirer(change)).n).toBe(0);
  });
  test('envoi du nouveau menu avant l’arrivée de la liste : toujours retiré ensuite', async () => {
    await envoyer(plan);
    const recue = liste();
    ecrire([]);
    await retirer(change);
    await envoyer(change);
    ecrire([...recue.filter((x) => x.menusKey === 'poisson'), ...liste()]);
    await retirer(change);
    expect(article('poisson')).toBeUndefined();
    expect(article('riz').qty).toBe(1);
    expect(article('oignon').qty).toBe(1);
  });
  test('l’autre téléphone reçoit ce registre : il retire à son tour, une seule fois', async () => {
    await envoyer(plan);
    const avant = registre();
    const recue = liste();
    ecrire([]);
    await retirer(change);
    const apres = registre();
    ecrire(recue);
    poser(envois.unirEnvois(avant, apres));
    expect((await retirer(change)).n).toBe(2);
    const x = { ...registre()[cle].x };
    poser(envois.unirEnvois(registre(), apres));
    await retirer(change);
    expect(registre()[cle].x).toEqual(x);
    expect(article('oignon').qty).toBe(1);
  });
  test('coché par erreur pendant le passage, puis décoché', async () => {
    await envoyer(plan);
    ecrire(liste().map((x) => (x.menusKey === 'poisson' ? { ...x, crossed: true } : x)));
    await retirer(change);
    expect(article('poisson')).toBeTruthy();
    ecrire(liste().map((x) => ({ ...x, crossed: false })));
    await retirer(change);
    expect(article('poisson')).toBeUndefined();
  });
  test('article diminué puis remonté à la main après le retrait du plat : plus touché', async () => {
    await envoyer(plan);
    const avant = registre();
    const mettre = (qty) =>
      ecrire(liste().map((x) => (x.menusKey === 'poisson' ? { ...x, qty } : x)));
    mettre(1);
    await retirer(change);
    mettre(4);
    poser(envois.unirEnvois(avant, registre()));
    await retirer(change);
    expect(article('poisson').qty).toBe(4);
  });
  test('deux envois en même temps : les plats absents du menu gardé partent', async () => {
    await envoyer(plan);
    const a = registre();
    const recue = liste();
    mockStore.clear();
    await envoyer(change);
    const b = registre();
    b[cle].plats.u = a[cle].plats.u + 5;
    expect(envois.unirEnvois(a, b)).toEqual(envois.unirEnvois(b, a));
    poser(envois.unirEnvois(a, b));
    ecrire([...recue.filter((x) => x.menusKey === 'poisson'), ...liste()]);
    await retirer(change);
    expect(article('poisson')).toBeUndefined();
    expect(article('riz').qty).toBe(1);
  });
  test('recette envoyée seule puis reprise par la semaine : un ancien registre ne la fait pas revenir', async () => {
    await pont.envoyerRecette(L, courses(planDe(repas(0, 'A'))).lines, {
      nameOf: nom,
      week: W,
      besoins: besoins(planDe()),
      prevu: null,
      fingerprint: 'r',
    });
    const vieux = registre();
    const double = planDe(repas(0, 'A', { persons: 4 }));
    await envoyer(double);
    expect(article('poisson').qty).toBe(4);
    poser(envois.unirEnvois(vieux, registre()));
    const triple = planDe(repas(0, 'A', { persons: 6 }));
    expect(compte(await enAttente(triple))).toEqual({ poisson: 2, oignon: 1 });
  });
  test('ancien registre repris : une fusion ne le compte pas une seconde fois', () => {
    const vieux = { [cle]: { a: { oignon: 2 } } };
    const l = { key: 'oignon', packs: 4, usedIn: ['A'] };
    const e = envois.noterEnvoi(envois.entreeDe(vieux, L, W), {
      parts: [{ l, deja: 2, ajout: 2 }],
      maintenant: 1,
    });
    const u = envois.unirEnvois(vieux, { [cle]: e })[cle];
    expect(envois.dejaEnListe(u, l, {}, W)).toBe(4);
  });
  test('recette hors du menu effacée de la liste puis renvoyée : comptée une fois', async () => {
    const seule = () =>
      pont.envoyerRecette(L, courses(planDe(repas(0, 'C'))).lines, {
        nameOf: nom,
        week: W,
        besoins: besoins(planDe()),
        prevu: null,
        fingerprint: 'c',
      });
    await seule();
    ecrire([]);
    await seule();
    expect(compte(await enAttente(planDe(repas(0, 'C', { persons: 4 }))))).toEqual({ riz: 1 });
  });
});

describe('panier : quantité réelle et commandes annulées', () => {
  const plan = planDe(repas(0, 'A', { persons: 4 })); // 4 poissons, 2 oignons
  const offre = (id, qty) => ({
    offer: { shop: { id: 9, name: 'Boutique' }, product: { id, name: `P${id}` }, price: 2 },
    qty,
  });
  const commander = (idOignon = 2) =>
    acheterIngredients({
      lines: courses(plan).lines,
      chosen: { poisson: offre(1, 4), oignon: offre(idOignon, 2) },
      suivi: pont.suiviSemaine(L, { nameOf: nom, week: W, besoins: besoins(plan) }),
    });
  const quantite = (id, qty) =>
    mockStore.set(
      'KEY_CART',
      JSON.stringify(lire('KEY_CART').map((x) => (x.productId === id ? { ...x, qty } : x)))
    );
  const qtes = () => Object.fromEntries((lire('KEY_CART') || []).map((x) => [x.productId, x.qty]));
  const payer = (extra = {}) => {
    const items = lire('KEY_CART');
    mockStore.set('KEY_CART', '[]');
    const h = lire('KEY_ORDER_HISTORY') || [];
    const date = new Date(Date.now() + 1000).toISOString();
    mockStore.set('KEY_ORDER_HISTORY', JSON.stringify([{ id: `o${h.length}`, date, items, ...extra }, ...h]));
  };

  test('quantité baissée dans le panier : le reste est de nouveau proposé', async () => {
    await commander();
    quantite(1, 1);
    expect(compte(await enAttente(plan))).toEqual({ poisson: 3 });
    await commander();
    expect(qtes()).toEqual({ 1: 4, 2: 2 });
    expect(await enAttente(plan)).toEqual([]);
  });
  test('payé en partie : seule la quantité payée est achetée', async () => {
    await commander();
    quantite(1, 1);
    payer();
    expect(compte(await enAttente(plan))).toEqual({ poisson: 3 });
    expect(lire('MENUS_ENVOIS').data[`panier@${W}`].p).toEqual({ poisson: 1, oignon: 2 });
    await commander();
    payer();
    expect(await enAttente(plan)).toEqual([]);
    expect(await enAttente(plan)).toEqual([]);
  });
  test('même produit pour deux ingrédients : sa quantité n’est comptée qu’une fois', async () => {
    await commander(1);
    expect(qtes()).toEqual({ 1: 6 });
    quantite(1, 4);
    const r = compte(await enAttente(plan));
    expect((r.poisson || 0) + (r.oignon || 0)).toBe(2);
  });
  test('commande annulée après avoir été comptée : de nouveau à prendre, une seule fois', async () => {
    await commander();
    payer({ mode: 'delivery', deliveryStatus: 'pending' });
    expect(await enAttente(plan)).toEqual([]);
    mockStore.set(
      'KEY_ORDER_HISTORY',
      JSON.stringify(lire('KEY_ORDER_HISTORY').map((o) => ({ ...o, deliveryStatus: 'cancelled' })))
    );
    expect(compte(await enAttente(plan))).toEqual({ poisson: 4, oignon: 2 });
    expect(compte(await enAttente(plan))).toEqual({ poisson: 4, oignon: 2 });
    await commander();
    payer();
    expect(await enAttente(plan)).toEqual([]);
  });
  test('remboursée au serveur : seuls les articles de cette commande', async () => {
    await commander();
    payer({ marketplaceOrderIds: ['X1', 'X2'] });
    expect(await enAttente(plan)).toEqual([]);
    const { liste: h } = fusionnerHistorique(lire('KEY_ORDER_HISTORY'), [
      { order_id: 'X1', status: 'completed', products: [{ product_id: 2, product_name: 'P2' }] },
      { order_id: 'X2', is_refunded: true, products: [{ product_id: 1, product_name: 'P1' }] },
    ]);
    mockStore.set('KEY_ORDER_HISTORY', JSON.stringify(h));
    expect(compte(await enAttente(plan))).toEqual({ poisson: 4 });
  });
  test('retiré du panier une semaine, repris la suivante : ni doublé, ni racheté après paiement', async () => {
    const W2 = '2026-12-28';
    const suivi = (week) =>
      pont.suiviSemaine(L, { nameOf: nom, week, besoins: besoins({ ...plan, weekStart: week }) });
    const acheter = (week) =>
      acheterIngredients({
        lines: courses(plan).lines,
        chosen: { poisson: offre(1, 4), oignon: offre(2, 2) },
        suivi: suivi(week),
      });
    const heure = jest.spyOn(Date, 'now');
    try {
      heure.mockReturnValue(1000);
      await acheter(W);
      mockStore.set('KEY_CART', '[]');
      heure.mockReturnValue(5000);
      await acheter(W2);
      expect(qtes()).toEqual({ 1: 4, 2: 2 });
      await acheter(W2);
      expect(qtes()).toEqual({ 1: 4, 2: 2 });
      payer();
      await acheter(W2);
      expect(qtes()).toEqual({});
      expect(lire('MENUS_ENVOIS').data[`panier@${W2}`].p).toEqual({ poisson: 4, oignon: 2 });
    } finally {
      heure.mockRestore();
    }
  });
  test('commande sortie de l’historique : reste achetée', async () => {
    await commander();
    payer();
    await enAttente(plan);
    mockStore.set('KEY_ORDER_HISTORY', '[]');
    expect(await enAttente(plan)).toEqual([]);
  });
});

describe('« Vider les achetés » puis « Annuler »', () => {
  const plan = planDe(repas(0, 'A'));
  const tour = () => new Promise((r) => setTimeout(r, 20));
  const vider = async (effaces) => {
    const r = retirerArticles(liste(), (x) => x.crossed);
    effaces.effacer(L, r.retires.map((y) => y.item));
    ecrire(r.items);
    await tour();
    return r;
  };
  beforeEach(async () => {
    await envoyer(plan);
    ecrire(liste().map((x) => (x.menusKey === 'poisson' ? { ...x, crossed: true } : x)));
  });

  test('annulé : liste et registre exactement comme avant ; décoché puis supprimé, reproposé', async () => {
    const avant = new Map(mockStore);
    const effaces = creerAchetesEffaces(pont.noterAchetes);
    const { retires } = await vider(effaces);
    effaces.annuler();
    ecrire(restaurerArticles(liste(), retires));
    effaces.confirmer();
    await tour();
    expect(new Map(mockStore)).toEqual(avant);
    ecrire(liste().filter((x) => x.menusKey !== 'poisson'));
    expect(compte(await enAttente(plan))).toEqual({ poisson: 2 });
  });
  test('délai passé, ou nouvelle suppression : l’achat est noté', async () => {
    const effaces = creerAchetesEffaces(pont.noterAchetes);
    await vider(effaces);
    effaces.effacer(L, []);
    await tour();
    expect(await enAttente(plan)).toEqual([]);
  });
});

describe('moins de convives après l’envoi', () => {
  const AVANT = planDe(repas(1, 'A', { persons: 4 }), repas(3, 'B'));
  const APRES = planDe(repas(1, 'A'), repas(3, 'B'));
  const cle = `${L}@${W}`;
  const qtes = () => Object.fromEntries(liste().filter((x) => x.menusKey).map((x) => [x.menusKey, x.qty]));

  test('la part devenue inutile part, une seule fois ; la hausse suivante ajoute la différence', async () => {
    await envoyer(AVANT);
    expect(qtes()).toEqual({ poisson: 4, oignon: 3, pates: 1 });
    expect((await retirer(APRES)).n).toBe(2);
    expect(qtes()).toEqual({ poisson: 2, oignon: 2, pates: 1 });
    expect((await retirer(APRES)).n).toBe(0);
    expect(await enAttente(APRES)).toEqual([]);
    expect(compte(await enAttente(AVANT))).toEqual({ poisson: 2, oignon: 1 });
    await envoyer(AVANT);
    expect(qtes()).toEqual({ poisson: 4, oignon: 3, pates: 1 });
    await retirer(APRES);
    expect(qtes()).toEqual({ poisson: 2, oignon: 2, pates: 1 });
  });
  test('article coché, renommé ou quantité de la personne : jamais touchés', async () => {
    await envoyer(AVANT);
    ecrire(
      liste().map((x) =>
        x.menusKey === 'poisson'
          ? { ...x, crossed: true }
          : x.menusKey === 'oignon'
            ? { ...x, name: 'Oignons rouges' }
            : x
      )
    );
    await retirer(APRES);
    expect(qtes()).toEqual({ poisson: 4, oignon: 3, pates: 1 });
  });
  test('article acheté, décoché plus tard : la baisse ne le reprend pas', async () => {
    await envoyer(AVANT);
    const cocher = (oui) => ecrire(liste().map((x) => (x.menusKey === 'poisson' ? { ...x, crossed: oui } : x)));
    cocher(true);
    await retirer(APRES);
    cocher(false);
    expect((await retirer(APRES)).n).toBe(0);
    expect(qtes().poisson).toBe(4);
  });
  test('portions passées d’un repas à l’autre : notées là où elles vont', async () => {
    await envoyer(planDe(repas(1, 'A', { persons: 4 }), repas(4, 'A', { persons: 4 })));
    await retirer(planDe(repas(1, 'A', { persons: 6 }), repas(4, 'A', { persons: 1 })));
    expect(qtes().poisson).toBe(7);
    expect(Object.values((await loadEnvois())[cle].plats.l).map((x) => x[2])).toEqual([6, 1]);
  });
  test('quantité ajoutée à la main gardée', async () => {
    await envoyer(AVANT);
    ecrire(liste().map((x) => (x.menusKey === 'poisson' ? { ...x, qty: 7 } : x)));
    await retirer(APRES);
    expect(article('poisson').qty).toBe(5);
  });
  test('registre d’avant, sans portions : rien ne part', async () => {
    await envoyer(AVANT);
    await updateEnvois((all) => {
      for (const l of Object.values(all[cle].plats.l)) l.length = 2;
      return all;
    });
    expect(Object.values((await loadEnvois())[cle].plats.l)).toEqual([['A', ''], ['B', '']]);
    expect((await retirer(APRES)).n).toBe(0);
    expect((await retirer(APRES)).n).toBe(0);
    expect(qtes()).toEqual({ poisson: 4, oignon: 3, pates: 1 });
  });
  test('recette illisible : rien ne part', async () => {
    await envoyer(AVANT);
    const b = (g, f) => ({ ...besoins(APRES)(g, f), complet: false });
    expect((await pont.retirerInutiles(W, b)).n).toBe(0);
    expect(qtes().poisson).toBe(4);
  });
  test('repas passé : gardé aux portions achetées', async () => {
    await envoyer(AVANT);
    expect((await retirer(APRES, 2)).n).toBe(0);
    expect(qtes()).toEqual({ poisson: 4, oignon: 3, pates: 1 });
  });
  test('repas préparé en lot : gardé aux portions achetées', async () => {
    await envoyer(AVANT);
    const lot = planDe(repas(1, 'A', { batchOf: 'batch-1' }), repas(3, 'B'));
    expect((await retirer(lot)).n).toBe(0);
    expect(qtes().poisson).toBe(4);
  });
  test('plat déplacé de jour, mêmes convives : rien ne part', async () => {
    await envoyer(AVANT);
    expect((await retirer(planDe(repas(4, 'A', { persons: 4 }), repas(3, 'B')))).n).toBe(0);
    expect(qtes().poisson).toBe(4);
  });
  test('restes : moins de portions à cuisiner, la différence part', async () => {
    await envoyer(planDe(repas(1, 'A', { cookPersons: 6 })));
    expect(qtes()).toEqual({ poisson: 6, oignon: 3 });
    await retirer(planDe(repas(1, 'A', { cookPersons: 4 })));
    expect(qtes()).toEqual({ poisson: 4, oignon: 2 });
  });
  test('fusion : portions effacées par une version d’avant reprises de l’autre appareil, dans les deux sens', async () => {
    await envoyer(AVANT);
    const a = { [cle]: (await loadEnvois())[cle] };
    const b = JSON.parse(JSON.stringify(a));
    for (const k of Object.keys(b[cle].plats.l)) b[cle].plats.l[k].length = 2;
    const ab = envois.unirEnvois(a, b);
    expect(ab).toEqual(envois.unirEnvois(b, a));
    expect(ab[cle].plats).toEqual(a[cle].plats);
    expect(Object.values(ab[cle].plats.l).map((x) => x[2])).toEqual([4, 2]);
  });
});

describe('plafond du serveur : 50 valeurs par article de liste', () => {
  // Même compte que _article_trop_gros (views_shared_lists.py) : chaque clé, valeur et objet.
  const valeurs = (v) => {
    if (Array.isArray(v)) return v.reduce((a, x) => a + valeurs(x), 1);
    if (v && typeof v === 'object')
      return Object.values(v).reduce((a, x) => a + 1 + valeurs(x), 1);
    return 1;
  };
  const fr = getTexts('fr');
  const max = (lignes, existants = () => []) =>
    Math.max(
      ...lignes.map((l) => {
        const nameOf = (x) => (x.free ? x.key : fr.ingredientName(x.key));
        let items = existants(nameOf(l));
        for (let i = 0; i < 2; i++)
          items = toListItems([l], nameOf, items, {
            force: true,
            matchOf: (x) => ingredientQueries(x.key, nameOf(x)),
            suivi: { week: W, deja: {} },
          }).items;
        expect(items).toHaveLength(1);
        return valeurs({ ...items[0], crossedAt: 1 });
      })
    );
  const lignes = catalogue.map((g) => ({
    key: g.key,
    qty: 2,
    unit: 'u',
    packs: 2,
    packQty: (g.pack && g.pack.qty) || 1,
    packUnit: (g.pack && g.pack.unit) || 'u',
    packLabel: (g.pack && g.pack.label) || '',
  }));
  const aLaMain = (name) => [{ id: 'm', name, qty: 1, unit: 'u', crossed: false, selected: true }];

  test('tout le catalogue, nouveaux articles et articles déjà saisis à la main', () => {
    expect(lignes.length).toBeGreaterThan(500);
    expect(max(lignes)).toBeLessThanOrEqual(50);
    expect(max(lignes, aLaMain)).toBeLessThanOrEqual(50);
  });
  test('lignes libres pesées (ingrédients hors catalogue, clés libre:…)', () => {
    const libres = ['viande', 'farine de chataigne bio', 'poudre'].map((n) => ({
      key: `libre:${n}`,
      free: true,
      unit: 'g',
      qty: 200,
      packs: 1,
    }));
    expect(max(libres)).toBeLessThanOrEqual(50);
    expect(max(libres, aLaMain)).toBeLessThanOrEqual(50);
  });
});
