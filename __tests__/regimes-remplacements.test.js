// Régimes réglés par un remplacement (« Remplacer ») : alerte levée seulement sans le moindre doute, et prix du tri.
import fs from 'fs';
import path from 'path';
import {
  getIngredients,
  getRecipe,
  getRecipes,
  getTexts,
  resetMenusCache,
} from '../lib/menus/recipes';
import { getCore, idFromRow, rowFromId } from '../lib/menus/catalog';
import { DIET_ALLERGENS, respecteRegime } from '../lib/menus/allergens';
import { REGIMES_ETAPES } from '../lib/menus/regimesEtapes';
import { eligibleCatalog, etiquettesCuisinees, recipeConflicts } from '../lib/menus/pool';
import { eligiblesCuisinees } from '../lib/menus/eligiblesCuisinees';
import { substituerRecette } from '../lib/menus/coursesFoyer';
import { SUBSTITUTIONS } from '../lib/menus/substitutions';
import { estimateRecipeCost } from '../lib/menus/pricing';
import { calculerPrixCatalogue, prixAvecRemplacements } from '../lib/menus/prixCatalogue';

const R = require('../scripts/menus-gen/regimes');

const RACINE = path.join(__dirname, '..');
const FICHIER = path.join(RACINE, 'lib', 'menus', 'regimesEtapes.js');
const REGIMES = Object.keys(DIET_ALLERGENS);
// Mots des étapes qui désignent l'ingrédient remplacé lui-même, en plus de ceux de son nom (designations)
const DESIGNE = {
  farine: ['farine', 'farines', 'ble', 'pate'],
  semoule: ['semoule', 'couscous'],
  creme: ['creme', 'chantilly'],
  lait: ['lait'],
  beurre: ['beurre', 'beurrer', 'beurrez', 'beurree', 'beurrees', 'beurres'],
  oeuf: ['oeuf', 'oeufs'],
  'poulet-filet': ['poulet', 'viande', 'volaille', 'escalope', 'escalopes'],
  'boeuf-hache': ['boeuf', 'viande', 'steak'],
};

const ing = getIngredients();
const POISSON = ['poisson', 'poissons'];
const VIANDE = ['viande', 'viandes'];
const memoDesigne = new Map();
// mots du nom français et de la clé (singulier et pluriel), et « viande », « poisson » ou « fromage » selon la fiche
const designations = (k) => {
  if (!memoDesigne.has(k)) {
    const f = ing[k];
    const mots = `${R.norm(getTexts('fr').ingredientName(k))} ${k.replace(/-/g, ' ')}`
      .split(' ')
      .filter((x) => x.length > 2);
    const famille =
      f.aisle !== 'viandes-poissons'
        ? []
        : /poisson|crustaces/.test(f.allergens || '')
          ? POISSON
          : VIANDE;
    const fromage = traitsFromage.has(k) ? ['fromage', 'fromages'] : [];
    memoDesigne.set(k, [
      ...(DESIGNE[k] || []),
      ...mots.flatMap((x) => [x, `${x}s`, x.replace(/[sx]$/, '')]),
      ...famille,
      ...fromage,
    ]);
  }
  return memoDesigne.get(k);
};
const traitsFromage = new Set(
  SUBSTITUTIONS.filter((x) => x.par === 'fromage-vegetal').map((x) => x.de)
);
afterAll(() => resetMenusCache());

const idsDuCatalogue = () => {
  const c = getCore();
  const ids = getRecipes().map((r) => r.id);
  for (let i = 0; i < c.N; i++) ids.push(idFromRow(i));
  return [...new Set(ids)];
};
// Étapes françaises des recettes du monde (téléchargées à la demande dans l'app) : lues dans leurs sources.
const etapesDuMonde = () => {
  const lots = path.join(RACINE, 'scripts', 'menus-monde', 'lots');
  const registre = JSON.parse(
    fs.readFileSync(path.join(RACINE, 'scripts', 'menus-gen', 'monde', 'registry.json'), 'utf8')
  );
  const out = new Map();
  for (const pays of fs.readdirSync(lots)) {
    for (const f of fs.readdirSync(path.join(lots, pays))) {
      if (!/^recettes-.*\.js$/.test(f)) continue;
      const module = { exports: null };
      // lu tel quel : passer par require ferait transformer 46 Mo par jest
      // eslint-disable-next-line no-new-func
      Function(
        'module',
        'require',
        fs.readFileSync(path.join(lots, pays, f), 'utf8')
      )(module, require);
      for (const x of module.exports) {
        const n = registre[`${pays}/${x.id}`];
        if (n !== undefined) out.set(`w-${n.toString(36)}`, x.t.fr);
      }
    }
  }
  return out;
};
// remplacements qui règlent un régime ({ clé: remplaçant }), null si un ingrédient en cause n'en a pas
const choixPour = (r, d) => {
  const enCause = r.ingredients.filter((i) => !respecteRegime(d, i.key, ing[i.key]));
  if (!enCause.length) return null;
  const choix = {};
  for (const i of enCause) {
    const s = SUBSTITUTIONS.find((x) => x.de === i.key && respecteRegime(d, x.par, ing[x.par]));
    if (!s) return null;
    choix[i.key] = s.par;
  }
  return choix;
};
// Mots absents du lexique des étiquettes : ils ne servent ici qu'à garder l'alerte
const EN_PLUS = {
  gluten:
    'baguette naan naans pita pitas tortilla tortillas toast toasts tartine tartines crouton croutons biscotte biscottes vermicelle vermicelles wrap wraps blini blinis muffin muffins',
  lait: 'beurrer beurrez beurree beurrees beurres glace skyr kefir',
};
const MOTS = Object.fromEntries(
  Object.entries(R.LEX_MOTS).map(([a, mots]) => [
    a,
    new Set([...mots, ...(EN_PLUS[a] || '').split(' ')].filter(Boolean)),
  ])
);
// expressions sans l'allergène (« lait de coco ») ; « moule » et « pâte » : ceux du gâteau, comme pour les étiquettes
const FAUX = new RegExp(` (${[...R.FAUX_AMIS, 'sucre glace', 'glace pilee'].join('|')})(?= )`, 'g');
const IGNORES = new Set(['moule', 'moules', 'pate']);
const lus = new Map();
const motsDe = (texte) => {
  if (!lus.has(texte)) {
    const t = ` ${R.norm(texte)} `
      .replace(FAUX, ' ')
      .replace(/fruits de mer|saint jacques/g, 'crevette');
    lus.set(
      texte,
      [...new Set(t.split(' '))].filter((m) => m && !IGNORES.has(m))
    );
  }
  return lus.get(texte);
};
// une étape cite-t-elle un aliment interdit que l'ingrédient remplacé n'explique pas ?
const etapeDouteuse = (etapes, d, retires) => {
  if (!etapes.length) return true; // étapes inconnues : rien ne se lève
  const explique = new Set(retires.flatMap(designations));
  const vises = [...DIET_ALLERGENS[d], ...(d === 'vegan' ? ['alcool'] : [])];
  const interdit = (m) =>
    vises.some((a) =>
      [m, m.replace(/(es|s|x)$/, ''), m.replace(/[sx]$/, '')].some((v) => MOTS[a].has(v))
    );
  return etapes.some((e) => motsDe(e).some((m) => !explique.has(m) && interdit(m)));
};

describe('étiquettes levées par un remplacement', () => {
  test('mêmes règles, ingrédient par ingrédient, que celles qui posent les étiquettes', () => {
    const derives = R.derivesAllergene(RACINE);
    for (const d of REGIMES) {
      const ecarts = Object.keys(ing).filter(
        (k) =>
          respecteRegime(d, k, ing[k]) !==
          R.regimesDe({ cles: [k], ings: ing, derives }).tags.has(d)
      );
      expect([d, ecarts]).toEqual([d, []]);
    }
  });

  // Après un ajout de recettes : MAJ_REGIMES=1 npx jest __tests__/regimes-remplacements.test.js
  test('recettes dont une étape cite un aliment interdit : liste à jour, alerte gardée', () => {
    const attendu = Object.fromEntries(REGIMES.map((d) => [d, []]));
    const fr = getTexts('fr');
    const monde = etapesDuMonde();
    const premiere = monde.keys().next().value;
    expect(fr.recipeTitle(premiere)).toBe(monde.get(premiere)[0]);
    let leves = 0;
    for (const id of idsDuCatalogue()) {
      const r = getRecipe(id);
      if (!r) continue; // case retirée du catalogue
      const etapes = monde.has(id)
        ? monde.get(id).slice(1)
        : id.startsWith('w-')
          ? []
          : fr.recipeSteps(id);
      const tags = new Set((r.tags || []).map((x) => String(x).toLowerCase()));
      for (const d of REGIMES) {
        const choix = tags.has(d) ? null : choixPour(r, d);
        if (!choix) continue;
        const doute = etapeDouteuse(etapes, d, Object.keys(choix));
        if (doute) attendu[d].push(id);
        if (process.env.MAJ_REGIMES) continue;
        const leve = etiquettesCuisinees(substituerRecette(r, choix), ing).has(d);
        // bouillon resté dans la recette (remplacé par un bouillon de légumes, il n'y a plus de doute)
        const bouillon =
          !choix.bouillon &&
          r.ingredients.some((i) => i.key === 'bouillon') &&
          !tags.has('vegetarien');
        if (bouillon && /^veg/.test(d)) {
          if (leve) throw new Error(`${id} ${d} : bouillon peut-être de viande`);
          continue;
        }
        if (leve === doute) throw new Error(`${id} ${d} : levé ${leve}, étape douteuse ${doute}`);
        if (leve) leves++;
      }
    }
    if (process.env.MAJ_REGIMES) {
      const corps = REGIMES.filter((d) => attendu[d].length)
        .map((d) => `  ${d.includes('-') ? `'${d}'` : d}:\n    '${attendu[d].join(' ')}',\n`)
        .join('');
      const tete = fs.readFileSync(FICHIER, 'utf8').split('export const')[0];
      fs.writeFileSync(FICHIER, `${tete}export const REGIMES_ETAPES = {\n${corps}};\n`);
      return;
    }
    for (const d of REGIMES)
      expect((REGIMES_ETAPES[d] || '').split(' ').filter(Boolean)).toEqual(attendu[d]);
    expect(leves).toBeGreaterThan(1000);
  }, 120000);

  const recette = (cles, tags = []) => ({
    id: 'essai',
    tags,
    ingredients: cles.map((key) => ({ key, qty: 100, unit: 'g' })),
  });
  const profil = { adults: 2, children: 0, diets: ['sans-gluten'] };

  test('bouillon qui peut être de volaille : l’alerte végétarienne reste', () => {
    const levees = (cles) => {
      const r = substituerRecette(recette(cles), { 'poulet-filet': 'tofu' });
      return [...etiquettesCuisinees(r, ing)].filter((t) => /^veg/.test(t));
    };
    expect(levees(['poulet-filet', 'riz'])).toEqual(['vegetarien', 'vegan']);
    expect(levees(['poulet-filet', 'riz', 'bouillon'])).toEqual([]);
  });

  test('farine remplacée par de la farine de riz : plus d’alerte sans gluten', () => {
    const r = recette(['farine', 'sucre']);
    expect(recipeConflicts(r, ing, profil).diets).toEqual(['sans-gluten']);
    expect(recipeConflicts(substituerRecette(r, { farine: 'farine-riz' }), ing, profil)).toBeNull();
  });

  test('allergie au gluten sur une recette du catalogue généré : même règle', () => {
    const r = { ...recette(['farine', 'sucre']), generated: true };
    const allergie = { adults: 2, children: 0, excludedIngredients: ['gluten'] };
    expect(recipeConflicts(r, ing, allergie).allergens).toContain('gluten');
    expect(
      recipeConflicts(substituerRecette(r, { farine: 'farine-riz' }), ing, allergie)
    ).toBeNull();
  });

  test('l’alerte reste : autre ingrédient en cause, ingrédient douteux, inconnu, ou remplacement sans rapport', () => {
    const garde = (cles, choix) =>
      expect(recipeConflicts(substituerRecette(recette(cles), choix), ing, profil).diets).toEqual([
        'sans-gluten',
      ]);
    garde(['farine', 'semoule'], { farine: 'farine-riz' });
    garde(['farine', 'lardons'], { farine: 'farine-riz' });
    garde(['farine', 'levure'], { farine: 'farine-riz' });
    garde(['farine', 'inconnu-xyz'], { farine: 'farine-riz' });
    garde(['farine'], { farine: 'farine-epeautre' });
    // étiquette absente sans ingrédient en cause (doute dans les étapes) : un autre remplacement n'y change rien
    garde(['beurre', 'sucre'], { beurre: 'huile-olive' });
  });

  test('l’alerte reste quand une étape cite l’aliment interdit', () => {
    const id = REGIMES_ETAPES['sans-gluten'].split(' ')[0];
    const r = getRecipe(id);
    const c = substituerRecette(r, choixPour(r, 'sans-gluten'));
    expect(recipeConflicts(c, ing, profil).diets).toEqual(['sans-gluten']);
  });
});

describe('tri et filtre par prix', () => {
  test('prix du remplaçant pour la seule recette concernée, tableau mémorisé intact', async () => {
    const c = getCore();
    const options = { ingredients: ing, persons: 3, pantry: ['sel'] };
    const prix = await calculerPrixCatalogue(options);
    expect(prixAvecRemplacements(prix, options)).toBe(prix);
    expect(prixAvecRemplacements(prix, { ...options, substitutions: {} })).toBe(prix);
    expect(prixAvecRemplacements(null, { ...options, substitutions: {} })).toBeNull();
    let id = null;
    for (let i = 0; i < c.N && !id; i++) {
      const r = getRecipe(idFromRow(i));
      if (r && r.ingredients.some((x) => x.key === 'boeuf-hache')) id = idFromRow(i);
    }
    const v = rowFromId(id);
    const avant = prix[v];
    const substitutions = {
      [id]: { 'boeuf-hache': 'tofu' },
      'recette-a-la-main': { lait: 'boisson-soja' },
    };
    const out = prixAvecRemplacements(prix, { ...options, substitutions });
    const carte = estimateRecipeCost(substituerRecette(getRecipe(id), substitutions[id]), ing, 3, {
      pantry: ['sel'],
    }).perPerson;
    expect(out[v]).toBeCloseTo(carte, 4);
    expect(out[v]).not.toBeCloseTo(avant, 2);
    expect(prix[v]).toBe(avant);
    expect(out.filter((x, i) => x !== prix[i])).toHaveLength(1);
  }, 60000);
});

describe('« Adapté à mon profil »', () => {
  const index = { get: getRecipe, has: (id) => !!getRecipe(id), values: getRecipes };
  const baseDe = (profile) => {
    const el = eligibleCatalog(index, ing, profile);
    return { legacy: el.legacyAll, allowed: el.gen.all };
  };
  const juge = (base, profile, substitutions) =>
    eligiblesCuisinees(base, { substitutions, recipeById: getRecipe, ingredients: ing, profile });

  test('le remplaçant fait revenir ou sortir la recette, comme son alerte', () => {
    const c = getCore();
    const profile = { diets: ['sans-gluten'], excludedIngredients: ['soja'] };
    const base = baseDe(profile);
    const masque = base.allowed.slice();
    const a = getRecipe('crepes-faciles');
    expect(base.legacy).not.toContain(a);
    // cases du catalogue : une qui revient (farine de riz), une qui sort (tofu, soja écarté)
    let entre = null;
    let sort = null;
    for (let i = 0; i < c.N && !(entre && sort); i++) {
      const r = getRecipe(idFromRow(i));
      if (!r) continue;
      const a2 = (k) => r.ingredients.some((x) => x.key === k);
      if (!entre && !masque[i] && a2('farine')) {
        const x = substituerRecette(r, { farine: 'farine-riz' });
        if (!recipeConflicts(x, ing, profile)) entre = r.id;
      }
      if (!sort && masque[i] && a2('poulet-filet')) sort = r.id;
    }
    const legacySort = base.legacy.find((r) => r.ingredients.some((x) => x.key === 'poulet-filet'));
    const out = juge(base, profile, {
      'crepes-faciles': { farine: 'farine-riz' },
      [entre]: { farine: 'farine-riz' },
      [sort]: { 'poulet-filet': 'tofu' },
      [legacySort.id]: { 'poulet-filet': 'tofu' },
      'recette-inconnue': { farine: 'farine-riz' },
    });
    expect(out.legacy).toContain(a);
    expect(out.legacy).not.toContain(legacySort);
    expect(out.legacy).toHaveLength(base.legacy.length);
    expect([out.allowed[rowFromId(entre)], out.allowed[rowFromId(sort)]]).toEqual([1, 0]);
    expect(out.allowed.filter((x, i) => x !== masque[i])).toHaveLength(2);
    expect(base.allowed).toEqual(masque);
  });

  test('rien ne change sans remplacement, ni quand le verdict reste le même', () => {
    const profile = { diets: ['sans-gluten'] };
    const base = baseDe(profile);
    expect(juge(base, profile, {})).toBe(base);
    expect(juge(base, profile, null)).toBe(base);
    expect(juge(base, profile, { 'crepes-faciles': { lait: 'boisson-soja' } })).toBe(base);
  });
});
