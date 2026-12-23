// Menus, Ma Liste et panier : ce qui est déjà parti (liste, panier, achats) n'est jamais redemandé ni doublé, les
// ingrédients d'un plat remplacé quittent la liste, et seuls les jours à venir comptent dans les courses.
const mockStore = new Map();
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
import { buildShoppingList, cookingMeals, planRecipes } from '../lib/menus/shopping';
import { depuisAujourdhui } from '../lib/menus/weeks';
import { marquerNonCuisines, reporterMarqueursPlan } from '../lib/menus/reprise';
import { SYNC_KEYS, mergeFirstLogin } from '../lib/menus/sync';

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
  (garder) =>
    envois.besoinsDuPlan({
      plan,
      recipes: RECETTES,
      ingredients: INGS,
      profile: {},
      depuis,
      garder,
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
