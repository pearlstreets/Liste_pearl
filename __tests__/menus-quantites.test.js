// Quantités à l'étape : « 2 cuillères d'huile » sur 5 = 2/5, jamais un nombre faux (null dans le doute).
import { lignesAvecParts, quantitesDeRecette } from '../lib/menus/quantites';
import { getCatalog, getIngredients, getRecipes, getTexts } from '../lib/menus/recipes';
import { scaleIngredients } from '../lib/menus/scaling';

const T = getTexts('fr');
const nomFr = (k) => T.ingredientName(k);
const calcul = (r, frSteps = T.recipeSteps(r.id)) =>
  quantitesDeRecette({ frSteps, ingredients: r.ingredients, nomFr });
const recette = (id) => getRecipes().find((r) => r.id === id);
const ing = (...l) => l.map(([key, qty, unit]) => ({ key, qty, unit }));
const parts = (ingredients, ...frSteps) =>
  quantitesDeRecette({ frSteps, ingredients, nomFr }).map((x) => x.parts);
const eau = (...frSteps) =>
  quantitesDeRecette({ frSteps, ingredients: ing(['riz', 200, 'g']), nomFr }).map((x) => x.eau);

describe('recettes du catalogue', () => {
  it('gyros : 2 cuillères sur 5, 2 gousses sur 3, la moitié de l’oignon', () => {
    const q = calcul(recette('gyros-pita-tzatziki'));
    expect(q[0].parts['huile-olive']).toBeCloseTo(2 / 5);
    expect(q[0].parts.ail).toBeCloseTo(2 / 3);
    expect(q[0].parts.oignon).toBeCloseTo(1 / 2);
    expect(q[1].parts.ail).toBeCloseTo(1 / 3);
    expect(q[1].parts['huile-olive']).toBeCloseTo(1 / 5);
    expect(q[3].parts.oignon).toBeCloseTo(1 / 2);
  });

  it.each([
    ['bo-bun', 0, { ail: 1 / 3, 'nuoc-mam': 2 / 7, sucre: 1 / 5 }],
    ['bo-bun', 1, { ail: 2 / 3, 'nuoc-mam': 5 / 7, sucre: 4 / 5 }],
    ['pissaladiere-salade', 3, { 'huile-olive': 1 / 6, vinaigre: 1 }],
    ['couscous-royal', 4, { 'huile-olive': 1 / 6 }],
    ['chachlik-agneau-oignons', 3, { oignon: 1 / 4 }],
    ['pierrade-complete', 3, { citron: 1 / 4 }],
    ['flamiche-poireaux', 2, { oeuf: 1 / 2, 'pate-feuilletee': 1 / 2 }],
    ['gefilte-fish', 1, { oignon: 2 / 3, carotte: 1 / 3 }],
    ['calissons-maison', 2, { 'sucre-glace': 3 / 7 }],
  ])('%s, étape %i', (id, n, attendu) => {
    const p = calcul(recette(id))[n].parts;
    Object.entries(attendu).forEach(([k, v]) => expect([k, p[k]]).toEqual([k, expect.closeTo(v)]));
  });

  it('dose répétée par verre ou par galette : le total', () => {
    expect(calcul(recette('ti-punch-rhum-agricole-citron-vert'))[2].parts.rhum).toBe(1);
    expect(calcul(recette('huevos-rancheros-haricots'))[3].parts.oeuf).toBe(1);
  });
});

describe('partage', () => {
  it('moitié, tiers, quarts, puis le reste', () => {
    const i = ing(['beurre', 60, 'g'], ['oignon', 200, 'g']);
    expect(parts(i, 'Fondre la moitié du beurre.', 'Ajouter le reste du beurre.')).toEqual([
      { beurre: 0.5 },
      { beurre: 0.5 },
    ]);
    const q = parts(i, "Dorer les trois quarts de l'oignon.", "Servir avec l'oignon restant.");
    expect(q.map((x) => x.oignon)).toEqual([0.75, 0.25]);
  });

  it('un tiers de lait dans la tasse n’est pas un tiers de la recette', () => {
    const q = parts(ing(['lait', 400, 'ml']), 'Verser dans la tasse un tiers de lait chaud.');
    expect(q[0].lait).toBeNull();
  });

  it('des quartiers ne sont pas des tiers', () => {
    const q = parts(ing(['citron', 1, 'u']), 'Servir avec des quartiers de citron.');
    expect(q[0].citron).not.toBeCloseTo(1 / 3);
  });

  it('première fois sans quantité, puis une dose dite : le reste, ou rien', () => {
    const i = ing(['beurre', 50, 'g']);
    expect(
      parts(i, "Dorer l'ail dans le beurre.", 'Ajouter 20 g de beurre.')[0].beurre
    ).toBeCloseTo(0.6);
    expect(
      parts(i, 'Fondre le beurre.', 'Ajouter le reste du beurre.').map((x) => x.beurre)
    ).toEqual([null, null]);
  });

  it('pincée, filet, un peu : aucun nombre', () => {
    const i = ing(['huile-olive', 3, 'cs'], ['sel', 1, 'cc'], ['beurre', 30, 'g']);
    expect(
      parts(i, "Ajouter un filet d'huile d'olive, une pincée de sel et un peu de beurre.")
    ).toEqual([{ 'huile-olive': null, sel: null, beurre: null }]);
  });

  it('assaisonnement cité deux fois sans précision : jamais le total répété', () => {
    const q = parts(ing(['sel', 1, 'cc']), 'Ajouter le sel.', 'Rectifier avec le sel.');
    expect(q.map((x) => x.sel)).toEqual([null, null]);
  });

  it('aliment repris : il garde sa part ; coupé en entier : tout', () => {
    const q = parts(
      ing(['poulet', 600, 'g']),
      'Couper le poulet en dés.',
      'Dorer le poulet puis le réserver.',
      'Remettre le poulet dans la sauce.'
    );
    expect(q.map((x) => x.poulet)).toEqual([1, 1, 1]);
  });

  it('plus que le total : aucun nombre', () => {
    expect(parts(ing(['lait', 100, 'ml']), 'Verser 30 cl de lait.')[0].lait).toBeNull();
  });

  it('conversions : cl, cuillères, toutes lettres', () => {
    expect(
      parts(ing(['lait', 400, 'ml']), 'Verser 10 cl de lait.', 'Ajouter le reste du lait.')[0].lait
    ).toBe(0.25);
    expect(
      parts(
        ing(['huile-olive', 60, 'ml']),
        "Chauffer deux cuillères à soupe d'huile d'olive.",
        "Verser le reste d'huile."
      )[0]['huile-olive']
    ).toBeCloseTo(0.5);
  });
});

describe('eau', () => {
  it('en millilitres, avec sa phrase', () => {
    expect(eau("Rincer le riz. Verser 1,5 litre d'eau froide.", "Ajouter 15 cl d'eau.")).toEqual([
      [{ ml: 1500, phrase: 1 }],
      [{ ml: 150, phrase: 0 }],
    ]);
    expect(
      eau("Ajouter 2 cuillères à soupe d'eau.", "Verser un verre d'eau.", "Ajouter 2 dl d'eau.")
    ).toEqual([[{ ml: 30, phrase: 0 }], [{ ml: 200, phrase: 0 }], [{ ml: 200, phrase: 0 }]]);
  });

  it('rien pour l’eau de cuisson, de fleur d’oranger, le bain-marie ou sans quantité', () => {
    expect(
      eau(
        "Garder 10 cl d'eau de cuisson.",
        "Ajouter 1 cuillère à soupe d'eau de fleur d'oranger.",
        "Compléter avec 150 ml d'eau tonique.",
        "Cuire au bain-marie dans 2 cm d'eau.",
        "Rincer à l'eau froide et jeter l'eau."
      )
    ).toEqual([[], [], [], [], []]);
  });
});

describe('lignesAvecParts', () => {
  const ingredients = getIngredients();
  const r = {
    servings: 4,
    ingredients: ing(['huile-olive', 5, 'cs'], ['ail', 3, 'u'], ['oignon', 150, 'g']),
  };
  const opts = { lang: 'fr', ingredients };

  it('même arrondi que la liste, pour les personnes choisies', () => {
    const lignes = scaleIngredients(r, 8, opts);
    const out = lignesAvecParts(lignes, { 'huile-olive': 2 / 5, ail: 2 / 3, oignon: 0.5 }, opts);
    const attendu = scaleIngredients(
      {
        servings: 4,
        ingredients: ing(['huile-olive', 2, 'cs'], ['ail', 2, 'u'], ['oignon', 75, 'g']),
      },
      8,
      opts
    );
    expect(out.map((l) => [l.key, l.amount, l.displayUnit])).toEqual(
      attendu.map((l) => [l.key, l.amount, l.displayUnit])
    );
  });

  it('1 : ligne intacte ; null ou absent : quantité vide ; remplacement gardé', () => {
    const lignes = scaleIngredients(r, 4, opts);
    lignes[2] = { ...lignes[2], key: 'echalote', remplace: 'oignon' };
    const out = lignesAvecParts(lignes, { 'huile-olive': 1, ail: null, oignon: 0.5 }, opts);
    expect(out[0]).toBe(lignes[0]);
    expect(out[1].amount).toBe('');
    expect(out[2]).toMatchObject({ key: 'echalote', remplace: 'oignon' });
    expect(out[2].qty).toBeCloseTo(75);
    expect(lignesAvecParts(lignes, {}, opts).every((l) => l.toTaste || l.amount === '')).toBe(true);
  });
});

describe('solidité', () => {
  it('entrées étranges : ne lève jamais, reste aligné', () => {
    [undefined, null, 3, 'x', [], {}, { frSteps: 'a' }].forEach((x) =>
      expect(quantitesDeRecette(x)).toEqual([])
    );
    const q = quantitesDeRecette({
      frSteps: [null, 5, '', 'Ajouter 2 œufs.'],
      ingredients: [null, {}, { key: 'oeuf' }, { key: 'inconnu', qty: 'x' }],
      nomFr: null,
    });
    expect(q).toHaveLength(4);
    expect(lignesAvecParts(null, null)).toEqual([]);
    expect(lignesAvecParts([null, { key: 'sel' }], 3)).toHaveLength(2);
  });

  it('tout le catalogue : fractions valables, peu d’inconnues, rapide', () => {
    const c = getCatalog();
    const liste = [...getRecipes()];
    for (let n = 0; n < c.size; n += 499) liste.push(c.get(c.idOf(n)));
    let total = 0;
    let inconnues = 0;
    const debut = Date.now();
    liste.filter(Boolean).forEach((r) => {
      const frSteps = T.recipeSteps(r.id);
      const q = calcul(r, frSteps);
      if (q.length !== frSteps.length) throw new Error(r.id);
      q.forEach((e) => {
        Object.entries(e.parts).forEach(([k, v]) => {
          total++;
          if (v === null) inconnues++;
          else if (!(v > 0 && v <= 1)) throw new Error(`${r.id} ${k} ${v}`);
        });
        e.eau.forEach((x) => {
          if (!(x.ml > 0 && x.ml <= 10000 && x.phrase >= 0)) throw new Error(`${r.id} eau ${x.ml}`);
        });
      });
    });
    expect((Date.now() - debut) / liste.length).toBeLessThan(5);
    expect(total).toBeGreaterThan(8000);
    expect(inconnues / total).toBeLessThan(0.1);
  });
});
